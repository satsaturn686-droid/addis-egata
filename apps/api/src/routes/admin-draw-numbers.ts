import { Router } from "express";

import {
  requireAdmin,
  requireTelegramAuth,
} from "../middleware/auth.js";

import {
  getAdminDrawNumbers,
} from "../services/admin-draw-numbers.js";

import {
  getManualWinners,
  registerManualSale,
} from "../services/admin-manual-sale.js";

const router = Router();

/*
 * This endpoint returns every participant's name
 * and Telegram handle, so it is admin-only,
 * exactly like the other /admin/* routers.
 */
router.use(
  requireTelegramAuth,
  requireAdmin,
);

router.get(
  "/:drawId/numbers",
  async (req, res) => {
    try {
      const drawId =
        typeof req.params.drawId === "string"
          ? req.params.drawId.trim()
          : "";

      if (!drawId) {
        res.status(400).json({
          error: "INVALID_DRAW_ID",
          message:
            "Draw ID is required.",
        });

        return;
      }

      const result =
        await getAdminDrawNumbers(
          drawId,
        );

      res.status(200).json(result);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message ===
          "DRAW_NOT_FOUND"
      ) {
        res.status(404).json({
          error: "DRAW_NOT_FOUND",
          message:
            "The requested draw was not found.",
        });

        return;
      }

      if (
        error instanceof Error &&
        error.message ===
          "INVALID_DRAW_ID"
      ) {
        res.status(400).json({
          error: "INVALID_DRAW_ID",
          message:
            "Draw ID is required.",
        });

        return;
      }

      console.error(
        "Failed to load admin draw numbers:",
        error,
      );

      res.status(500).json({
        error:
          "ADMIN_DRAW_NUMBERS_FAILED",
        message:
          "የቁጥሮችን ዝርዝር መጫን አልተቻለም።",
      });
    }
  },
);

/*
 * Manual number sale: the admin records a participant's
 * name and numbers after receiving the money by Telebirr.
 *
 * POST /admin/draw-numbers/:drawId/manual-sale
 * body: { name, phone?, reference?, numbers: number[] }
 */
router.post(
  "/:drawId/manual-sale",
  async (req, res) => {
    try {
      const drawId =
        typeof req.params.drawId === "string"
          ? req.params.drawId.trim()
          : "";

      const body = (req.body ?? {}) as {
        name?: unknown;
        phone?: unknown;
        reference?: unknown;
        numbers?: unknown;
      };

      const numbers = Array.isArray(body.numbers)
        ? body.numbers.map((value) => Number(value))
        : [];

      if (!req.user) {
        res.status(401).json({
          error: "AUTH_REQUIRED",
          message: "Authentication is required.",
        });

        return;
      }

      const result = await registerManualSale({
        adminUserId: req.user.id,
        drawId,
        name:
          typeof body.name === "string"
            ? body.name
            : "",
        phone:
          typeof body.phone === "string"
            ? body.phone
            : "",
        reference:
          typeof body.reference === "string"
            ? body.reference
            : "",
        numbers,
      });

      res.status(201).json({ sale: result });
    } catch (error) {
      const code =
        error instanceof Error
          ? error.message
          : "";

      const messages: Record<
        string,
        { status: number; message: string }
      > = {
        INVALID_DRAW_ID: {
          status: 400,
          message: "ዕጣውን ይምረጡ።",
        },
        INVALID_NAME: {
          status: 400,
          message:
            "የተሳታፊውን ስም ያስገቡ (ከ2 እስከ 60 ፊደል)።",
        },
        INVALID_PHONE: {
          status: 400,
          message:
            "ስልክ ቁጥሩ ትክክል አይደለም።",
        },
        INVALID_REFERENCE: {
          status: 400,
          message:
            "የደረሰኝ ቁጥሩ በጣም ረጅም ነው።",
        },
        INVALID_NUMBERS: {
          status: 400,
          message:
            "ቢያንስ አንድ ቁጥር ይምረጡ (ከፍተኛው 20)።",
        },
        DRAW_NOT_FOUND: {
          status: 404,
          message: "ዕጣው አልተገኘም።",
        },
        DRAW_NOT_OPEN: {
          status: 409,
          message:
            "ዕጣው ክፍት አይደለም፤ ቁጥር መመዝገብ አይቻልም።",
        },
        NUMBER_OUT_OF_RANGE: {
          status: 400,
          message:
            "ከዕጣው የቁጥር ብዛት በላይ የሆነ ቁጥር አለ።",
        },
        INVALID_ENTRY_FEE: {
          status: 500,
          message: "የቁጥር ዋጋው ትክክል አይደለም።",
        },
      };

      if (code.startsWith("NUMBER_TAKEN")) {
        const list = code.split(":")[1] ?? "";

        res.status(409).json({
          error: "NUMBER_TAKEN",
          message: list
            ? `ቁጥር ${list} ቀድሞ ተይዟል ወይም ተሽጧል። ሌላ ቁጥር ይምረጡ።`
            : "የመረጡት ቁጥር ቀድሞ ተይዟል። ዝርዝሩን አድሰው እንደገና ይሞክሩ።",
        });

        return;
      }

      const known = messages[code];

      if (known) {
        res.status(known.status).json({
          error: code,
          message: known.message,
        });

        return;
      }

      console.error(
        "Failed to register manual sale:",
        error,
      );

      res.status(500).json({
        error: "MANUAL_SALE_FAILED",
        message:
          "ቁጥሩን መመዝገብ አልተቻለም። እንደገና ይሞክሩ።",
      });
    }
  },
);

/*
 * Winners who were registered manually by the admin,
 * with their contact (admin only).
 *
 * GET /admin/draw-numbers/manual-winners
 */
router.get("/manual-winners", async (_req, res) => {
  try {
    const winners = await getManualWinners();

    res.json({ winners });
  } catch (error) {
    console.error(
      "Failed to load manual winners:",
      error,
    );

    res.status(500).json({
      error: "MANUAL_WINNERS_FAILED",
      message: "አሸናፊዎችን መጫን አልተቻለም።",
    });
  }
});

export default router;
