import { useMemo } from "react";
import type { Draw, Entry } from "../api";

type MyTicketsProps = {
  entries: Entry[];
  draws: Draw[];
  onOpenDraw: (drawId: string) => void;
};

const drawStatusLabels: Record<string, string> = {
  draft: "ዝግጅት",
  open: "ክፍት",
  full: "ሙሉ",
  closed: "ተዘግቷል",
  drawing: "ዕጣ እየወጣ ነው",
  completed: "ተጠናቋል",
  cancelled: "ተሰርዟል",
};

function formatTicketNumber(
  number: number,
  totalNumbers: number,
): string {
  const width = Math.max(
    2,
    String(Math.max(1, totalNumbers)).length,
  );

  return `#${String(number).padStart(width, "0")}`;
}

/*
 * "My tickets" tab: the user's numbers grouped by draw,
 * with a clear empty state.
 */
export default function MyTickets({
  entries,
  draws,
  onOpenDraw,
}: MyTicketsProps) {
  const groups = useMemo(() => {
    const map = new Map<
      string,
      { drawId: string; paid: number[]; held: number[] }
    >();

    for (const entry of entries) {
      const isPaid = entry.status === "paid";
      const isHeld =
        entry.status === "reserved" ||
        entry.status === "pending_payment";

      if (!isPaid && !isHeld) {
        continue;
      }

      if (!map.has(entry.drawId)) {
        map.set(entry.drawId, {
          drawId: entry.drawId,
          paid: [],
          held: [],
        });
      }

      const group = map.get(entry.drawId)!;

      if (isPaid) {
        group.paid.push(entry.number);
      } else {
        group.held.push(entry.number);
      }
    }

    return Array.from(map.values()).map((group) => ({
      drawId: group.drawId,
      paid: [...new Set(group.paid)].sort((a, b) => a - b),
      held: [...new Set(group.held)].sort((a, b) => a - b),
    }));
  }, [entries]);

  const totalPaid = groups.reduce(
    (sum, group) => sum + group.paid.length,
    0,
  );

  return (
    <>
      <section className="hero">
        <span className="status-badge">🎟️ ትኬቶቼ</span>

        <h1>የእኔ ቁጥሮች</h1>

        <p className="hero-description">
          በPink UP የገዛሃቸው ቁጥሮችና የያዝካቸው
          ቁጥሮች እዚህ ይታያሉ።
        </p>
      </section>

      {groups.length === 0 ? (
        <section className="draw-card">
          <div className="prize-placeholder">🎟️</div>

          <div className="draw-info">
            <p className="eyebrow">ባዶ</p>
            <h2>እስካሁን ትኬት የለህም</h2>
            <p className="hero-description">
              ወደ ዋና ገጽ ሂድ፣ ዕጣ ምረጥና ቁጥርህን
              ግዛ። የገዛሃቸው ቁጥሮች እዚህ ይታያሉ።
            </p>
          </div>
        </section>
      ) : (
        <>
          <div className="stats">
            <div>
              <span>የገዛኋቸው ቁጥሮች</span>
              <strong>{totalPaid}</strong>
            </div>

            <div>
              <span>የተሳተፍኩባቸው ዕጣዎች</span>
              <strong>{groups.length}</strong>
            </div>
          </div>

          {groups.map((group) => {
            const draw = draws.find(
              (item) => item.id === group.drawId,
            );
            const total = draw?.totalNumbers ?? 0;

            return (
              <section
                className="draw-card"
                key={group.drawId}
                style={{ marginTop: "14px" }}
              >
                <div className="draw-info">
                  <p className="eyebrow">
                    {draw
                      ? (drawStatusLabels[draw.status] ??
                        draw.status)
                      : "ዕጣው አልተገኘም"}
                  </p>

                  <h2>{draw?.name ?? "ዕጣው አልተገኘም"}</h2>

                  {draw && (
                    <p className="hero-description">
                      {draw.prizeName}
                    </p>
                  )}
                </div>

                {group.paid.length > 0 && (
                  <>
                    <p
                      className="hero-description"
                      style={{ margin: "12px 0 6px" }}
                    >
                      ✅ የተገዙ ({group.paid.length})
                    </p>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      {group.paid.map((number) => (
                        <span
                          key={number}
                          style={{
                            padding: "7px 11px",
                            borderRadius: "10px",
                            background: "#14402d",
                            color: "#f0cf75",
                            fontWeight: 800,
                            border:
                              "1px solid rgba(232,190,88,0.7)",
                          }}
                        >
                          {formatTicketNumber(number, total)}
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {group.held.length > 0 && (
                  <>
                    <p
                      className="hero-description"
                      style={{ margin: "12px 0 6px" }}
                    >
                      ⏳ የተያዙ፣ ክፍያ ይጠብቃሉ (
                      {group.held.length})
                    </p>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      {group.held.map((number) => (
                        <span
                          key={number}
                          style={{
                            padding: "7px 11px",
                            borderRadius: "10px",
                            background: "#faf3dc",
                            color: "#10261b",
                            fontWeight: 700,
                            border:
                              "1px dashed rgba(200,148,46,0.7)",
                          }}
                        >
                          {formatTicketNumber(number, total)}
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {draw && (
                  <button
                    type="button"
                    onClick={() => onOpenDraw(draw.id)}
                    style={{
                      width: "100%",
                      marginTop: "14px",
                      padding: "12px",
                      borderRadius: "12px",
                      fontWeight: 700,
                    }}
                  >
                    ዕጣውን ክፈት
                  </button>
                )}
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
