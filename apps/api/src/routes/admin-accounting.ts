import { Router } from "express";
import { pool } from "../db.js";

/*
 * Pink UP accounting (admin only).
 *
 * This router is mounted by routes/admin-analytics.ts, which already
 * applies requireTelegramAuth and requireAdmin to every request.
 *
 * Money is read from the existing tables (entries, draws, winners,
 * wallets, wallet_deposits). Only the "expenses" table is new.
 */

const router = Router();

const CATEGORIES = [
  "goods",
  "transport",
  "ads",
  "fees",
  "other",
] as const;

type Category = (typeof CATEGORIES)[number];

function toNumber(value: unknown): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function isCategory(value: unknown): value is Category {
  return (
    typeof value === "string" &&
    (CATEGORIES as readonly string[]).includes(value)
  );
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

function isDateOnly(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

router.get("/summary", async (_req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const drawsResult = await pool.query(`
      WITH paid AS (
        SELECT draw_id, COUNT(*)::int AS paid_count
        FROM entries
        WHERE status = 'paid'
        GROUP BY draw_id
      ),
      cash AS (
        SELECT draw_id,
               COALESCE(SUM(prize_amount), 0) AS cash_prizes
        FROM winners
        GROUP BY draw_id
      ),
      spent AS (
        SELECT draw_id, COALESCE(SUM(amount), 0) AS draw_expenses
        FROM expenses
        WHERE draw_id IS NOT NULL
        GROUP BY draw_id
      )
      SELECT
        d.id,
        d.name,
        d.status,
        d.entry_fee::float8 AS entry_fee,
        d.total_numbers,
        COALESCE(p.paid_count, 0) AS paid_count,
        (COALESCE(p.paid_count, 0) * d.entry_fee)::float8
          AS revenue,
        COALESCE(c.cash_prizes, 0)::float8 AS cash_prizes,
        COALESCE(s.draw_expenses, 0)::float8 AS draw_expenses
      FROM draws d
      LEFT JOIN paid p ON p.draw_id = d.id
      LEFT JOIN cash c ON c.draw_id = d.id
      LEFT JOIN spent s ON s.draw_id = d.id
      WHERE d.status <> 'draft'
      ORDER BY d.created_at DESC
    `);

    const categoriesResult = await pool.query(`
      SELECT category, COALESCE(SUM(amount), 0)::float8 AS total
      FROM expenses
      GROUP BY category
      ORDER BY total DESC
    `);

    const generalResult = await pool.query(`
      SELECT COALESCE(SUM(amount), 0)::float8 AS total
      FROM expenses
      WHERE draw_id IS NULL
    `);

    const walletResult = await pool.query(`
      SELECT
        (SELECT COALESCE(SUM(balance), 0)::float8
         FROM wallets) AS wallet_balance,
        (SELECT COALESCE(SUM(amount), 0)::float8
         FROM wallet_deposits
         WHERE status = 'approved') AS approved_deposits,
        (SELECT COALESCE(SUM(amount), 0)::float8
         FROM wallet_deposits
         WHERE status = 'pending') AS pending_deposits,
        (SELECT COALESCE(SUM(amount), 0)::float8
         FROM withdrawals
         WHERE status = 'paid') AS paid_withdrawals,
        (SELECT COALESCE(SUM(amount), 0)::float8
         FROM withdrawals
         WHERE status = 'pending') AS pending_withdrawals
    `);

    const draws = drawsResult.rows.map((row) => {
      const revenue = toNumber(row.revenue);
      const cashPrizes = toNumber(row.cash_prizes);
      const drawExpenses = toNumber(row.draw_expenses);

      return {
        id: String(row.id),
        name: String(row.name),
        status: String(row.status),
        entryFee: toNumber(row.entry_fee),
        totalNumbers: toNumber(row.total_numbers),
        paidCount: toNumber(row.paid_count),
        revenue,
        cashPrizes,
        expenses: drawExpenses,
        net: revenue - cashPrizes - drawExpenses,
      };
    });

    const generalExpenses = toNumber(generalResult.rows[0]?.total);

    const totalRevenue = draws.reduce(
      (sum, draw) => sum + draw.revenue,
      0,
    );
    const totalCashPrizes = draws.reduce(
      (sum, draw) => sum + draw.cashPrizes,
      0,
    );
    const totalDrawExpenses = draws.reduce(
      (sum, draw) => sum + draw.expenses,
      0,
    );
    const totalExpenses = totalDrawExpenses + generalExpenses;

    const wallet = walletResult.rows[0] ?? {};

    res.status(200).json({
      summary: {
        paidTickets: draws.reduce(
          (sum, draw) => sum + draw.paidCount,
          0,
        ),
        totalRevenue,
        totalCashPrizes,
        totalExpenses,
        generalExpenses,
        netResult:
          totalRevenue - totalCashPrizes - totalExpenses,
        walletBalance: toNumber(wallet.wallet_balance),
        approvedDeposits: toNumber(wallet.approved_deposits),
        pendingDeposits: toNumber(wallet.pending_deposits),
        paidWithdrawals: toNumber(wallet.paid_withdrawals),
        pendingWithdrawals: toNumber(
          wallet.pending_withdrawals,
        ),
      },
      expensesByCategory: categoriesResult.rows.map((row) => ({
        category: String(row.category),
        total: toNumber(row.total),
      })),
      draws,
    });
  } catch (error) {
    console.error("Admin accounting summary error:", error);

    res.status(500).json({
      error: "ADMIN_ACCOUNTING_LOAD_FAILED",
      message: "Accounting data could not be loaded.",
    });
  }
});

router.get("/expenses", async (_req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const result = await pool.query(`
      SELECT
        x.id,
        x.category,
        x.amount::float8 AS amount,
        x.note,
        x.draw_id,
        d.name AS draw_name,
        to_char(x.spent_on, 'YYYY-MM-DD') AS spent_on,
        x.created_at
      FROM expenses x
      LEFT JOIN draws d ON d.id = x.draw_id
      ORDER BY x.spent_on DESC, x.created_at DESC
      LIMIT 300
    `);

    res.status(200).json({
      expenses: result.rows.map((row) => ({
        id: String(row.id),
        category: String(row.category),
        amount: toNumber(row.amount),
        note: row.note ? String(row.note) : "",
        drawId: row.draw_id ? String(row.draw_id) : null,
        drawName: row.draw_name ? String(row.draw_name) : null,
        spentOn: String(row.spent_on),
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error("Admin expenses list error:", error);

    res.status(500).json({
      error: "ADMIN_EXPENSES_LOAD_FAILED",
      message: "Expenses could not be loaded.",
    });
  }
});

router.post("/expenses", async (req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const body = (req.body ?? {}) as Record<string, unknown>;

    const amount = Number(body.amount);
    const note =
      typeof body.note === "string" ? body.note.trim() : "";

    if (!isCategory(body.category)) {
      res.status(400).json({
        error: "INVALID_CATEGORY",
        message: "የወጪ ዓይነት ትክክል አይደለም።",
      });
      return;
    }

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100000000
    ) {
      res.status(400).json({
        error: "INVALID_AMOUNT",
        message: "ትክክለኛ የገንዘብ መጠን ያስገቡ።",
      });
      return;
    }

    if (note.length > 300) {
      res.status(400).json({
        error: "NOTE_TOO_LONG",
        message: "ማስታወሻው በጣም ረጅም ነው።",
      });
      return;
    }

    let drawId: string | null = null;

    if (body.drawId !== undefined && body.drawId !== null && body.drawId !== "") {
      if (!isUuid(body.drawId)) {
        res.status(400).json({
          error: "INVALID_DRAW",
          message: "ዕጣው ትክክል አይደለም።",
        });
        return;
      }

      drawId = body.drawId;
    }

    let spentOn: string | null = null;

    if (body.spentOn !== undefined && body.spentOn !== null && body.spentOn !== "") {
      if (!isDateOnly(body.spentOn)) {
        res.status(400).json({
          error: "INVALID_DATE",
          message: "ቀኑ ትክክል አይደለም።",
        });
        return;
      }

      spentOn = body.spentOn;
    }

    const result = await pool.query(
      `
        INSERT INTO expenses (
          category,
          amount,
          note,
          draw_id,
          spent_on,
          created_by
        )
        VALUES (
          $1,
          $2,
          NULLIF($3, ''),
          $4,
          COALESCE(
            $5::date,
            (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
          ),
          $6
        )
        RETURNING id
      `,
      [
        body.category,
        amount,
        note,
        drawId,
        spentOn,
        req.user?.id ?? null,
      ],
    );

    res.status(201).json({ id: String(result.rows[0].id) });
  } catch (error) {
    console.error("Admin expense create error:", error);

    res.status(500).json({
      error: "ADMIN_EXPENSE_CREATE_FAILED",
      message: "ወጪውን ማስገባት አልተቻለም።",
    });
  }
});

router.post("/expenses/delete", async (req, res) => {
  try {
    if (!pool) {
      throw new Error("DATABASE_URL is not configured");
    }

    const body = (req.body ?? {}) as Record<string, unknown>;

    if (!isUuid(body.id)) {
      res.status(400).json({
        error: "INVALID_EXPENSE",
        message: "ወጪው ትክክል አይደለም።",
      });
      return;
    }

    await pool.query("DELETE FROM expenses WHERE id = $1", [
      body.id,
    ]);

    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Admin expense delete error:", error);

    res.status(500).json({
      error: "ADMIN_EXPENSE_DELETE_FAILED",
      message: "ወጪውን ማጥፋት አልተቻለም።",
    });
  }
});

export default router;
