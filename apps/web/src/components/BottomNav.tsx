type BottomNavTab = "home" | "tickets" | "profile";

type BottomNavProps = {
  active: BottomNavTab;
  onHome: () => void;
  onTickets: () => void;
  onProfile: () => void;
};

const items: Array<{
  key: BottomNavTab;
  icon: string;
  label: string;
}> = [
  { key: "home", icon: "🏠", label: "ዋና ገጽ" },
  { key: "tickets", icon: "🎟️", label: "ትኬቶቼ" },
  { key: "profile", icon: "👤", label: "መለያ" },
];

/*
 * Fixed bottom navigation with three tabs:
 * Home, Tickets and Profile.
 */
export default function BottomNav({
  active,
  onHome,
  onTickets,
  onProfile,
}: BottomNavProps) {
  const handlers: Record<BottomNavTab, () => void> = {
    home: onHome,
    tickets: onTickets,
    profile: onProfile,
  };

  return (
    <nav
      aria-label="ዋና ምናሌ"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 950,
        display: "flex",
        justifyContent: "center",
        padding:
          "0 12px calc(10px + env(safe-area-inset-bottom))",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "496px",
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: "6px",
          padding: "6px",
          borderRadius: "22px",
          background:
            "linear-gradient(135deg, #14402d, #0c281c)",
          border: "1px solid rgba(232,190,88,0.7)",
          boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
          pointerEvents: "auto",
        }}
      >
        {items.map((item) => {
          const isActive = item.key === active;

          return (
            <button
              key={item.key}
              type="button"
              onClick={handlers[item.key]}
              aria-current={isActive ? "page" : undefined}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
                padding: "8px 4px",
                borderRadius: "16px",
                border: "none",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "12px",
                background: isActive
                  ? "linear-gradient(135deg, #e8be58, #c8942e)"
                  : "transparent",
                color: isActive ? "#10261b" : "#f0cf75",
              }}
            >
              <span
                aria-hidden="true"
                style={{ fontSize: "20px", lineHeight: 1 }}
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
