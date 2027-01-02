import { pool } from "../db.js";
import { notifyDrawOccupancyAfterCommit } from "./payment-verification.js";

/*
 * Manual number sale (admin only).
 *
 * A participant who did not use the app sends the money to the
 * admin by Telebirr. The admin then records the person's name
 * and the chosen numbers here. Every number is saved as a normal
 * paid entry, so the draw, the number list, the accounting and
 * the "draw is full" check all work exactly as for app sales.
 *
 * The participant is stored as a user without a Telegram id
 * (users.telegram_id is nullable), so nobody can log in as them
 * and no Telegram message is ever sent to them. If such a
 * participant wins, the admin pays the prize by hand.
 */

export type ManualSaleInput = {
  adminUserId: string;
  drawId: string;
  name: string;
  phone: string;
  reference: string;
  numbers: number[];
};

export type ManualSaleResult = {
  drawId: string;
  participantName: string;
  numbers: number[];
  entryFee: number;
  totalAmount: number;
  drawStatus: string;
};

export const MAX_NUMBERS_PER_MANUAL_SALE = 20;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}

export async function registerManualSale(
  input: ManualSaleInput,
): Promise<ManualSaleResult> {
  if (!pool) {
    throw new Error("DATABASE_URL is not configured");
  }

  const drawId = input.drawId.trim();
  const name = input.name.trim().replace(/\s+/g, " ");
  const phone = input.phone.trim();
  const reference = input.reference.trim();

  if (!drawId) {
    throw new Error("INVALID_DRAW_ID");
  }

  if (name.length < 2 || name.length > 60) {
    throw new Error("INVALID_NAME");
  }

  if (phone && !/^[0-9+\-\s]{5,20}$/.test(phone)) {
    throw new Error("INVALID_PHONE");
  }

  if (reference.length > 40) {
    throw new Error("INVALID_REFERENCE");
  }

  const numbers = Array.from(new Set(input.numbers));

  if (
    numbers.length === 0 ||
    numbers.length > MAX_NUMBERS_PER_MANUAL_SALE ||
    numbers.some(
      (value) =>
        !Number.isInteger(value) || value < 1,
    )
  ) {
    throw new Error("INVALID_NUMBERS");
  }

  numbers.sort((a, b) => a - b);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const drawResult = await client.query<{
      id: string;
      status: string;
      total_numbers: number;
      entry_fee: string | number;
    }>(
      `
        SELECT id, status, total_numbers, entry_fee
        FROM draws
        WHERE id = $1
        FOR UPDATE
      `,
      [drawId],
    );

    if (drawResult.rows.length === 0) {
      throw new Error("DRAW_NOT_FOUND");
    }

    const draw = drawResult.rows[0];

    if (draw.status !== "open") {
      throw new Error("DRAW_NOT_OPEN");
    }

    const totalNumbers = Number(draw.total_numbers);
    const entryFee = Number(draw.entry_fee);

    if (!Number.isFinite(entryFee) || entryFee <= 0) {
      throw new Error("INVALID_ENTRY_FEE");
    }

    if (numbers.some((value) => value > totalNumbers)) {
      throw new Error("NUMBER_OUT_OF_RANGE");
    }

    // Release reservations that already ran out, so those
    // numbers can be sold.
    await client.query(
      `
        UPDATE entries
        SET
          status = 'expired',
          reserved_until = NULL,
          updated_at = NOW()
        WHERE draw_id = $1
          AND status = 'reserved'
          AND reserved_until IS NOT NULL
          AND reserved_until <= NOW()
      `,
      [drawId],
    );

    const takenResult = await client.query<{
      number: number;
    }>(
      `
        SELECT number
        FROM entries
        WHERE draw_id = $1
          AND number = ANY($2::int[])
          AND status IN (
            'reserved',
            'pending_payment',
            'paid'
          )
        ORDER BY number
      `,
      [drawId, numbers],
    );

    if (takenResult.rows.length > 0) {
      throw new Error(
        `NUMBER_TAKEN:${takenResult.rows
          .map((row) => row.number)
          .join(",")}`,
      );
    }

    const userResult = await client.query<{
      id: string;
    }>(
      `
        INSERT INTO users (
          telegram_id,
          username,
          first_name,
          last_name,
          is_admin
        )
        VALUES (NULL, NULL, $1, NULL, false)
        RETURNING id
      `,
      [name],
    );

    const participantId = userResult.rows[0].id;

    const senderName = phone ? `${name} · ${phone}` : name;

    for (const value of numbers) {
      const entryResult = await client.query<{
        id: string;
      }>(
        `
          INSERT INTO entries (
            draw_id,
            user_id,
            number,
            status,
            reserved_until,
            paid_at
          )
          VALUES ($1, $2, $3, 'paid', NULL, NOW())
          RETURNING id
        `,
        [drawId, participantId, value],
      );

      const entryId = entryResult.rows[0].id;

      await client.query(
        `
          INSERT INTO payments (
            entry_id,
            user_id,
            amount,
            payment_method,
            transaction_reference,
            sender_name,
            status,
            verified_by,
            verified_at
          )
          VALUES (
            $1,
            $2,
            $3,
            'telebirr',
            $4,
            $5,
            'approved',
            $6,
            NOW()
          )
        `,
        [
          entryId,
          participantId,
          entryFee,
          `manual:${reference || "-"}:${entryId}`,
          senderName,
          input.adminUserId,
        ],
      );
    }

    const paidCountResult = await client.query<{
      count: string;
    }>(
      `
        SELECT COUNT(*)::text AS count
        FROM entries
        WHERE draw_id = $1
          AND status = 'paid'
      `,
      [drawId],
    );

    const paidCount = Number(
      paidCountResult.rows[0]?.count ?? 0,
    );

    let drawStatus = draw.status;

    if (totalNumbers > 0 && paidCount >= totalNumbers) {
      await client.query(
        `
          UPDATE draws
          SET
            status = 'full',
            updated_at = NOW()
          WHERE id = $1
            AND status = 'open'
        `,
        [drawId],
      );

      drawStatus = "full";
    }

    await client.query("COMMIT");

    /*
     * Same 50% / 70% / 90% / full announcements as app sales.
     * It handles its own errors and never affects the sale.
     */
    void notifyDrawOccupancyAfterCommit(
      drawId,
      drawStatus === "full",
    );

    return {
      drawId,
      participantName: name,
      numbers,
      entryFee,
      totalAmount: entryFee * numbers.length,
      drawStatus,
    };
  } catch (error) {
    await client.query("ROLLBACK");

    if (isUniqueViolation(error)) {
      throw new Error("NUMBER_TAKEN:");
    }

    throw error;
  } finally {
    client.release();
  }
}

export type ManualWinner = {
  winnerId: string;
  drawId: string;
  drawName: string;
  prizeName: string | null;
  rank: number;
  prizeAmount: number;
  number: number;
  participantName: string;
  contact: string;
  selectedAt: string;
};

/*
 * Winners who were registered by the admin (manual sale).
 * The contact (name · phone) is for the admin only and is
 * never part of any public result.
 */
export async function getManualWinners(): Promise<
  ManualWinner[]
> {
  if (!pool) {
    throw new Error("DATABASE_URL is not configured");
  }

  const result = await pool.query<{
    winner_id: string;
    draw_id: string;
    draw_name: string;
    prize_name: string | null;
    rank: number;
    prize_amount: string | number;
    number: number;
    first_name: string | null;
    sender_name: string | null;
    selected_at: string | Date;
  }>(
    `
      SELECT
        w.id AS winner_id,
        d.id AS draw_id,
        d.name AS draw_name,
        d.prize_name,
        w.rank,
        w.prize_amount,
        e.number,
        u.first_name,
        mp.sender_name,
        w.selected_at
      FROM winners w
      INNER JOIN draws d
        ON d.id = w.draw_id
      INNER JOIN entries e
        ON e.id = w.entry_id
      INNER JOIN users u
        ON u.id = w.user_id
      INNER JOIN LATERAL (
        SELECT p.sender_name
        FROM payments p
        WHERE p.entry_id = e.id
          AND p.transaction_reference LIKE 'manual:%'
        LIMIT 1
      ) mp
        ON TRUE
      WHERE u.telegram_id IS NULL
      ORDER BY w.selected_at DESC, w.rank ASC
      LIMIT 60
    `,
  );

  return result.rows.map((row) => ({
    winnerId: row.winner_id,
    drawId: row.draw_id,
    drawName: row.draw_name,
    prizeName: row.prize_name,
    rank: Number(row.rank),
    prizeAmount: Number(row.prize_amount),
    number: Number(row.number),
    participantName: row.first_name ?? "",
    contact: row.sender_name ?? row.first_name ?? "",
    selectedAt: new Date(row.selected_at).toISOString(),
  }));
}
