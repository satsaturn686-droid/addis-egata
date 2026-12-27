const TELEGRAM_BOT_TOKEN =
  process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";

const MINI_APP_URL =
  process.env.MINI_APP_URL?.trim() ||
  "https://addis-egata-web.onrender.com";

export type AlertUser = {
  telegramId?: number | null;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
};

function getAdminTelegramIds(): number[] {
  return (process.env.ADMIN_TELEGRAM_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => /^\d+$/.test(value))
    .map(Number);
}

export function describeAlertUser(
  user: AlertUser,
): string {
  const name = [user.firstName, user.lastName]
    .filter((part) => part && part.trim())
    .join(" ")
    .trim();

  const username = user.username
    ? `@${user.username}`
    : "";

  const label = [name, username]
    .filter(Boolean)
    .join(" ");

  return label || "ስም የለውም";
}

function buildButtons(
  user?: AlertUser,
): Array<Array<Record<string, unknown>>> {
  const rows: Array<Array<Record<string, unknown>>> = [
    [
      {
        text: "🛠️ Pink UP ክፈት",
        web_app: { url: MINI_APP_URL },
      },
    ],
  ];

  if (user?.username) {
    rows.push([
      {
        text: "💬 ከተጠቃሚው ጋር ተነጋገር",
        url: `https://t.me/${user.username}`,
      },
    ]);
  } else if (user?.telegramId) {
    rows.push([
      {
        text: "💬 ከተጠቃሚው ጋር ተነጋገር",
        url: `tg://user?id=${user.telegramId}`,
      },
    ]);
  }

  return rows;
}

/*
 * Sends a Telegram message to every admin listed in
 * ADMIN_TELEGRAM_IDS. It never throws: a failed alert
 * must never break a deposit, withdrawal or payment.
 */
export async function notifyAdmins(
  text: string,
  user?: AlertUser,
): Promise<void> {
  try {
    if (!TELEGRAM_BOT_TOKEN) {
      return;
    }

    const adminIds = getAdminTelegramIds();

    if (adminIds.length === 0) {
      return;
    }

    for (const adminId of adminIds) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
            },
            body: JSON.stringify({
              chat_id: adminId,
              text,
              reply_markup: {
                inline_keyboard: buildButtons(user),
              },
            }),
          },
        );

        if (!response.ok) {
          // A button with an invalid link can make Telegram
          // reject the message; retry once without the user button.
          await fetch(
            `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
              },
              body: JSON.stringify({
                chat_id: adminId,
                text,
                reply_markup: {
                  inline_keyboard: buildButtons(),
                },
              }),
            },
          );
        }
      } catch (error) {
        console.error(
          "Admin alert failed for one admin:",
          error,
        );
      }
    }
  } catch (error) {
    console.error("Admin alert failed:", error);
  }
}
