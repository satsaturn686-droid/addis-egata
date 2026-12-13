import { pool } from "../db.js";
import type { Entry } from "../types.js";
import { getEntryById, reserveNumber } from "./entries.js";
import { purchaseEntryWithWallet } from "./wallet.js";

/*
 * Reserves a number and pays for it from the wallet in one
 * request.
 *
 * Money is only ever taken inside purchaseEntryWithWallet,
 * which locks the wallet and marks the entry as paid in a
 * single database transaction. If anything fails after the
 * number was reserved, the reservation is released at once so
 * the number does not stay locked for 30 minutes.
 */
export async function reserveAndPurchaseWithWallet(
  drawId: string,
  userId: string,
  number: number,
): Promise<{
  entry: Entry;
  balance: number;
}> {
  const reserved = await reserveNumber(
    drawId,
    userId,
    number,
  );

  try {
    const purchase = await purchaseEntryWithWallet(
      reserved.id,
      userId,
    );

    const paidEntry = await getEntryById(reserved.id);

    return {
      entry: paidEntry ?? {
        ...reserved,
        status: "paid",
        reservedUntil: null,
        paidAt: new Date().toISOString(),
      },
      balance: purchase.balance,
    };
  } catch (error) {
    if (pool) {
      try {
        await pool.query(
          `
            UPDATE entries
            SET
              status = 'expired',
              reserved_until = NULL,
              updated_at = NOW()
            WHERE id = $1
              AND status = 'reserved'
          `,
          [reserved.id],
        );
      } catch (releaseError) {
        console.error(
          "Failed to release reservation:",
          releaseError,
        );
      }
    }

    throw error;
  }
}
