import { Router } from "express";
import { pool } from "../db.js";

/*
 * Pink UP bot tools (admin only).
 *
 * Mounted by routes/admin-analytics.ts, which already applies
 * requireTelegramAuth and requireAdmin to every request.
 *
 * - GET  /stats    bot / user statistics
 * - GET  /history  last broadcasts
 * - POST /send     send a text message or a poll to bot users
 */

const router = Router();

const TELEGRAM_BOT_TOKEN =
  process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";

const MINI_APP_URL =
  process.env.MINI_APP_URL?.trim() ||
  "https://addis-egata-web.onrender.com";

const SEND_DELAY_MS = 60;

function toNumber(value: unknown): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type TelegramResult = {
  ok: boolean;
  retryAfter?: number;
};

async function callTelegram(
  method: string,
  body: Record<string, unknown>,
): Promise<TelegramResult> {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );

    const payload = (await response.json()) as {
      ok?: boolean;
      parameters?: { retry_after?: number };
    };

    if (payload.ok) {
      return { ok: true };
    }

    return {
      ok: false,
      retryAfter: payload.parameters?.retry_after,
    };
  } catch {
    return { ok: false };
  }
}

type BroadcastPayload =
  | { kind: "text"; text: string }
  | { kind: "poll"; question: string; options: string[] };

async function sendOne(
  chatId: string,
  payload: BroadcastPayload,
): Promise<boolean> {
  const build = (): [string, Record<string, unknown>] =>
    payload.kind === "text"
      ? [
          "sendMessage",
          {
            chat_id: chatId,
            text: payload.text,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: "🎟️ Pink UP ክፈት",
                    web_app: { url: MINI_APP_URL },
                  },
                ],
              ],
            },
          },
        ]
      : [
          "sendPoll",
          {
            chat_id: chatId,
            question: payload.question,
            options: payload.options,
            is_anonymous: true,
          },
        ];

  const [method, body] = build();
  const first = await callTelegram(method, body);

  if (first.ok) {
    return true;
  }

  if (first.retryAfter && first.retryAfter <= 30) {
    await sleep((first.retryAfter + 1) * 1000);

    const second = await callTelegram(method, body);

    return second.ok;
  }

  return false;
}

async function runBroadcast(
  broadcastId: string,
  recipients: string[],
  payload: BroadcastPayload,
): Promise<void> {
  if (!pool) {
    return;
  }

  let sent = 0;
  let failed = 0;

  try {
    for (const chatId of recipients) {
      const ok = await sendOne(chatId, payload);

      if (ok) {
        sent += 1;
      } else {
        failed += 1;
      }

      if ((sent + failed) % 20 === 0) {
        await pool.query(
          `UPDATE broadcasts SET sent = $2, failed = $3 WHERE id = $1`,
          [broadcastId, sent, failed],
        );
      }

      await sleep(SEND_DELAY_MS);
    }

    await pool.query(
      `
        UPDATE broadcasts
        SET sent = $2, failed = $3,
            status = 'done', finished_at = NOW()
        WHERE id = $1
      `,
      [broadcastId, sent, failed],
    );
  } catch (error) {
    console.error("Broadcast failed:", error);

    await pool
      .query(
        `
          UPDATE broadcasts
          SET sent = $2, failed = $3,
              status = 'failed', finished_at = NOW()
          WHERE id = $1
        `,
        [broadcastId, sent, failed],
      )
      .catch(() => undefined);
  }
}

router.get("/stats", async (_req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const totals = await pool.query(`
      WITH t AS (
        SELECT (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
          AS today
      )
      SELECT
        (SELECT COUNT(*)::int FROM users) AS total_users,
        (SELECT COUNT(*)::int FROM users
          WHERE telegram_id IS NOT NULL) AS telegram_users,
        (SELECT COUNT(DISTINCT telegram_user_id)::int
           FROM telegram_bot_daily_starts) AS bot_starters,
        (SELECT COUNT(*)::int FROM telegram_bot_daily_starts, t
          WHERE local_date = t.today) AS today_starts,
        (SELECT COUNT(*)::int FROM users, t
          WHERE (created_at AT TIME ZONE 'Africa/Addis_Ababa')::date
            = t.today) AS today_new_users,
        (SELECT COUNT(*)::int FROM (
           SELECT telegram_id AS id FROM users
            WHERE telegram_id IS NOT NULL
           UNION
           SELECT telegram_user_id FROM telegram_bot_daily_starts
         ) r) AS recipients
    `);

    const days = await pool.query(`
      WITH t AS (
        SELECT (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
          AS today
      ),
      s AS (
        SELECT local_date, COUNT(*)::int AS c
        FROM telegram_bot_daily_starts
        GROUP BY local_date
      ),
      u AS (
        SELECT (created_at AT TIME ZONE 'Africa/Addis_Ababa')::date
                 AS d,
               COUNT(*)::int AS c
        FROM users
        GROUP BY 1
      )
      SELECT
        to_char(t.today - g, 'YYYY-MM-DD') AS day,
        COALESCE(s.c, 0) AS starts,
        COALESCE(u.c, 0) AS new_users
      FROM t
      CROSS JOIN generate_series(0, 13) AS g
      LEFT JOIN s ON s.local_date = t.today - g
      LEFT JOIN u ON u.d = t.today - g
      ORDER BY day ASC
    `);

    const row = totals.rows[0] ?? {};

    res.status(200).json({
      stats: {
        totalUsers: toNumber(row.total_users),
        telegramUsers: toNumber(row.telegram_users),
        botStarters: toNumber(row.bot_starters),
        todayStarts: toNumber(row.today_starts),
        todayNewUsers: toNumber(row.today_new_users),
        recipients: toNumber(row.recipients),
      },
      days: days.rows.map((item) => ({
        day: String(item.day),
        starts: toNumber(item.starts),
        newUsers: toNumber(item.new_users),
      })),
    });
  } catch (error) {
    console.error("Admin bot stats error:", error);

    res.status(500).json({
      error: "ADMIN_BOT_STATS_FAILED",
      message: "የቦት ስታቲስቲክስ ማምጣት አልተቻለም።",
    });
  }
});

router.get("/history", async (_req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const result = await pool.query(`
      SELECT id, kind, message, test_only, status,
             total, sent, failed, created_at, finished_at
      FROM broadcasts
      ORDER BY created_at DESC
      LIMIT 20
    `);

    res.status(200).json({
      broadcasts: result.rows.map((row) => ({
        id: String(row.id),
        kind: String(row.kind),
        message: String(row.message),
        testOnly: Boolean(row.test_only),
        status: String(row.status),
        total: toNumber(row.total),
        sent: toNumber(row.sent),
        failed: toNumber(row.failed),
        createdAt: row.created_at,
        finishedAt: row.finished_at,
      })),
    });
  } catch (error) {
    console.error("Admin broadcast history error:", error);

    res.status(500).json({
      error: "ADMIN_BROADCAST_HISTORY_FAILED",
      message: "ታሪኩን ማምጣት አልተቻለም።",
    });
  }
});

router.post("/send", async (req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    if (!TELEGRAM_BOT_TOKEN) {
      res.status(500).json({
        error: "BOT_TOKEN_MISSING",
        message: "የቦት ቶክን አልተገኘም።",
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const testOnly = body.testOnly === true;

    let payload: BroadcastPayload;
    let storedMessage: string;
    let pollOptions: string[] | null = null;

    if (body.kind === "poll") {
      const question =
        typeof body.question === "string"
          ? body.question.trim()
          : "";

      const options = Array.isArray(body.options)
        ? body.options
            .filter(
              (item): item is string => typeof item === "string",
            )
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
        : [];

      if (question.length < 1 || question.length > 300) {
        res.status(400).json({
          error: "INVALID_QUESTION",
          message: "ጥያቄው ከ1 እስከ 300 ፊደል መሆን አለበት።",
        });
        return;
      }

      if (
        options.length < 2 ||
        options.length > 10 ||
        options.some((item) => item.length > 100)
      ) {
        res.status(400).json({
          error: "INVALID_OPTIONS",
          message:
            "ከ2 እስከ 10 አማራጮች ያስፈልጋሉ (እያንዳንዱ እስከ 100 ፊደል)።",
        });
        return;
      }

      payload = { kind: "poll", question, options };
      storedMessage = question;
      pollOptions = options;
    } else if (body.kind === "text") {
      const text =
        typeof body.text === "string" ? body.text.trim() : "";

      if (text.length < 1 || text.length > 3500) {
        res.status(400).json({
          error: "INVALID_TEXT",
          message: "መልዕክቱ ከ1 እስከ 3500 ፊደል መሆን አለበት።",
        });
        return;
      }

      payload = { kind: "text", text };
      storedMessage = text;
    } else {
      res.status(400).json({
        error: "INVALID_KIND",
        message: "የመልዕክት ዓይነት ትክክል አይደለም።",
      });
      return;
    }

    const running = await pool.query(`
      SELECT 1 FROM broadcasts
      WHERE status = 'sending'
        AND created_at > NOW() - INTERVAL '30 minutes'
      LIMIT 1
    `);

    if (running.rows.length > 0) {
      res.status(409).json({
        error: "BROADCAST_ALREADY_RUNNING",
        message:
          "ሌላ መልዕክት እየተላከ ነው። እስኪጨርስ ይጠብቁ።",
      });
      return;
    }

    let recipients: string[];

    if (testOnly) {
      if (!req.telegramUser) {
        res.status(400).json({
          error: "TEST_REQUIRES_TELEGRAM",
          message: "ሙከራው የሚሠራው በTelegram ውስጥ ሲገቡ ብቻ ነው።",
        });
        return;
      }

      recipients = [String(req.telegramUser.id)];
    } else {
      const list = await pool.query(`
        SELECT DISTINCT id::text AS id FROM (
          SELECT telegram_id AS id FROM users
           WHERE telegram_id IS NOT NULL
          UNION
          SELECT telegram_user_id FROM telegram_bot_daily_starts
        ) r
      `);

      recipients = list.rows.map((row) => String(row.id));
    }

    if (recipients.length === 0) {
      res.status(400).json({
        error: "NO_RECIPIENTS",
        message: "የሚላክላቸው ተጠቃሚ የለም።",
      });
      return;
    }

    const created = await pool.query(
      `
        INSERT INTO broadcasts (
          kind, message, poll_options, test_only, total, created_by
        )
        VALUES ($1, $2, $3::jsonb, $4, $5, $6)
        RETURNING id
      `,
      [
        payload.kind,
        storedMessage,
        pollOptions ? JSON.stringify(pollOptions) : null,
        testOnly,
        recipients.length,
        req.user?.id ?? null,
      ],
    );

    const broadcastId = String(created.rows[0].id);

    res.status(202).json({
      id: broadcastId,
      total: recipients.length,
    });

    void runBroadcast(broadcastId, recipients, payload);
  } catch (error) {
    console.error("Admin broadcast send error:", error);

    res.status(500).json({
      error: "ADMIN_BROADCAST_FAILED",
      message: "መልዕክቱን መላክ አልተቻለም።",
    });
  }
});

export default router;
