const SUPPORT_URL = "https://t.me/ADDIS_draw_help";

type TelegramWindow = Window & {
  Telegram?: {
    WebApp?: {
      openTelegramLink?: (url: string) => void;
    };
  };
};

function openSupport(): void {
  const telegram = (window as TelegramWindow)
    .Telegram?.WebApp;

  if (telegram?.openTelegramLink) {
    telegram.openTelegramLink(SUPPORT_URL);
    return;
  }

  window.open(
    SUPPORT_URL,
    "_blank",
    "noopener,noreferrer",
  );
}

/*
 * A small floating support button that stays
 * visible on every screen of the app.
 */
export default function SupportFab() {
  return (
    <button
      type="button"
      onClick={openSupport}
      aria-label="ጥያቄና ቅሬታ"
      style={{
        position: "fixed",
        right: "14px",
        bottom:
          "calc(16px + env(safe-area-inset-bottom))",
        zIndex: 900,
        display: "flex",
        alignItems: "center",
        gap: "6px",
        padding: "10px 16px",
        borderRadius: "999px",
        background: "linear-gradient(135deg, #14402d, #0c281c)",
        border: "1px solid rgba(232,190,88,0.7)",
        color: "#f0cf75",
        fontWeight: 700,
        fontSize: "14px",
        cursor: "pointer",
        boxShadow: "0 6px 18px rgba(0,0,0,0.28)",
      }}
    >
      <span aria-hidden="true">💬</span>
      <span>ድጋፍ</span>
    </button>
  );
}
