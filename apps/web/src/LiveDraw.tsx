import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import {
  getMyWinnerIds,
  getWinnerClaimLink,
  type LiveDrawState,
  type PublicDrawResult,
  type PublicWinner,
} from "./api";

type LiveDrawProps =
  | { live: LiveDrawState; result?: never }
  | { result: PublicDrawResult; live?: never };

function formatMoney(value: number): string {
  if (value <= 0) {
    return "የዕቃ ሽልማት";
  }

  return `${value.toLocaleString("en-US")} ብር`;
}

function getWinnerName(
  firstName: string | null,
  lastName: string | null,
  username: string | null,
): string {
  const fullName = [firstName, lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (fullName) {
    return fullName;
  }

  if (username) {
    return `@${username}`;
  }

  return "ተሳታፊ";
}

type DrawSound = {
  unlock: () => void;
  setMuted: (value: boolean) => void;
  tumbleStart: () => void;
  tumbleStop: () => void;
  drop: () => void;
  fanfare: () => void;
  dispose: () => void;
};

/*
 * Draw sounds are synthesized with the Web Audio
 * API (no audio files). If the phone blocks audio,
 * everything simply stays silent.
 */
function createDrawSound(): DrawSound {
  let ctx: AudioContext | null = null;
  let muted = false;
  let timer: number | null = null;

  function getContext(): AudioContext | null {
    try {
      if (!ctx) {
        const Ctor =
          window.AudioContext ??
          (
            window as unknown as {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;

        if (!Ctor) {
          return null;
        }

        ctx = new Ctor();
      }

      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }

      return ctx;
    } catch {
      return null;
    }
  }

  function tone(
    frequency: number,
    start: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    endFrequency?: number,
  ): void {
    if (muted) {
      return;
    }

    const c = getContext();

    if (!c) {
      return;
    }

    try {
      const at = c.currentTime + start;
      const osc = c.createOscillator();
      const amp = c.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(frequency, at);

      if (endFrequency) {
        osc.frequency.exponentialRampToValueAtTime(
          endFrequency,
          at + duration,
        );
      }

      amp.gain.setValueAtTime(gain, at);
      amp.gain.exponentialRampToValueAtTime(
        0.0001,
        at + duration,
      );

      osc.connect(amp);
      amp.connect(c.destination);
      osc.start(at);
      osc.stop(at + duration + 0.03);
    } catch {
      // Sound is optional.
    }
  }

  function stopTumble(): void {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  return {
    unlock() {
      getContext();
    },
    setMuted(value: boolean) {
      muted = value;

      if (value) {
        stopTumble();
      }
    },
    tumbleStart() {
      if (timer !== null || muted) {
        return;
      }

      timer = window.setInterval(() => {
        tone(
          650 + Math.random() * 900,
          0,
          0.05,
          "triangle",
          0.05,
        );

        if (Math.random() < 0.3) {
          tone(160, 0, 0.08, "sine", 0.08);
        }
      }, 75);
    },
    tumbleStop: stopTumble,
    drop() {
      tone(900, 0, 0.35, "sine", 0.12, 180);
      tone(1318, 0.35, 0.5, "sine", 0.12);
      tone(1760, 0.42, 0.6, "sine", 0.08);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach(
        (note, index) => {
          tone(
            note,
            index * 0.15,
            0.5,
            "triangle",
            0.12,
          );
        },
      );
    },
    dispose() {
      stopTumble();

      if (ctx) {
        void ctx.close().catch(() => undefined);
        ctx = null;
      }
    },
  };
}

/*
 * Number "slot machine" animation.
 *
 * The numbers that flip by are only decoration. The winner
 * number is always the real result that the server already
 * published; the animation never decides anything.
 */
function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  } catch {
    return false;
  }
}

function randomShownNumber(
  max: number,
  avoid: number,
): number {
  const limit = Math.max(
    2,
    Number.isFinite(max) ? Math.floor(max) : 100,
  );

  let value =
    1 + Math.floor(Math.random() * limit);

  if (value === avoid) {
    value = (value % limit) + 1;
  }

  return value;
}

/*
 * Roll time of the big number: up to 100 numbers = 4 s,
 * 1000+ numbers = 7 s, smooth in between. This is the
 * same formula as the server (apps/api/src/services/
 * results.ts) - keep both in sync.
 */
function getRollMs(numberCount: number): number {
  const count = Number.isFinite(numberCount)
    ? numberCount
    : 100;

  if (count <= 100) {
    return 4000;
  }

  if (count >= 1000) {
    return 7000;
  }

  return (
    Math.round(
      (4000 + ((count - 100) / 900) * 3000) / 100,
    ) * 100
  );
}

/* roll time + 2.5 s machine lead + 3 s to show the winner */
function getRevealIntervalMs(
  numberCount: number,
): number {
  return getRollMs(numberCount) + 5500;
}

const LIVE_NUMBER_CSS = `
  @keyframes liveNumTick {
    0% { transform: translateY(-9px); opacity: 0.55; }
    100% { transform: translateY(0); opacity: 1; }
  }

  @keyframes liveNumLand {
    0% { transform: scale(0.82); }
    55% { transform: scale(1.14); }
    100% { transform: scale(1); }
  }

  @keyframes liveNumGlow {
    0%, 100% { opacity: 0.45; transform: scale(0.92); }
    50% { opacity: 0.9; transform: scale(1.08); }
  }

  @keyframes liveNumConfetti {
    0% {
      opacity: 1;
      transform: translate(0, 0) rotate(0deg);
    }
    100% {
      opacity: 0;
      transform: translate(var(--dx), var(--dy)) rotate(var(--rot));
    }
  }
`;

const CONFETTI_COLORS = [
  "#ff4f87",
  "#f5c542",
  "#ffffff",
  "#2ecc71",
  "#ff9ec0",
];

function NumberTile({
  value,
  landed,
  rolling,
}: {
  value: number;
  landed: boolean;
  rolling: boolean;
}) {
  return (
    <div
      style={{
        position: "relative",
        zIndex: 1,
        minWidth: "clamp(150px, 42vw, 200px)",
        padding: "18px 22px",
        display: "grid",
        placeItems: "center",
        borderRadius: "28px",
        border: "3px solid rgba(245,197,66,0.95)",
        background:
          "linear-gradient(180deg, #ff8fb4 0%, #f0457c 55%, #c9255f 100%)",
        boxShadow: landed
          ? "0 0 38px rgba(245,197,66,0.55), 0 16px 40px rgba(0,0,0,0.35), inset 0 2px 0 rgba(255,255,255,0.45)"
          : "0 0 22px rgba(245,197,66,0.3), 0 12px 30px rgba(0,0,0,0.3), inset 0 2px 0 rgba(255,255,255,0.35)",
        animation: landed
          ? "liveNumLand 520ms cubic-bezier(.2,.9,.3,1.2)"
          : undefined,
      }}
    >
      <strong
        key={rolling ? value : "final"}
        style={{
          fontSize: "clamp(72px, 22vw, 112px)",
          lineHeight: 1,
          fontWeight: 950,
          color: "#ffffff",
          textShadow: "0 4px 0 rgba(120,10,50,0.35)",
          fontVariantNumeric: "tabular-nums",
          animation: rolling
            ? "liveNumTick 70ms ease-out"
            : undefined,
        }}
      >
        {value}
      </strong>
    </div>
  );
}

function WinnerBall({
  winner,
  total,
  maxNumber = 100,
  instant = false,
  onLanded,
}: {
  winner: PublicWinner;
  total: number;
  maxNumber?: number;
  /* show the final number at once, without rolling */
  instant?: boolean;
  /* called when the number has landed on the real result */
  onLanded?: (winnerId: string) => void;
}) {
  /*
   * The rolling numbers always stay inside the real
   * number range of the draw (never above the highest
   * number that exists).
   */
  const range = Math.max(maxNumber, winner.number);

  const rollMs = getRollMs(maxNumber);

  const [shown, setShown] = useState<number>(() =>
    prefersReducedMotion() || instant
      ? winner.number
      : randomShownNumber(range, winner.number),
  );

  const [landed, setLanded] = useState<boolean>(
    () => prefersReducedMotion() || instant,
  );

  useEffect(() => {
    if (landed) {
      onLanded?.(winner.id);
    }
  }, [landed, winner.id]);

  useEffect(() => {
    if (prefersReducedMotion() || instant) {
      setShown(winner.number);
      setLanded(true);
      return;
    }

    setLanded(false);

    const timers: number[] = [];

    /*
     * The ticks start fast (55 ms) and slow down to
     * 420 ms; the number of ticks is chosen so the whole
     * roll lasts about rollMs.
     */
    const steps = Math.max(
      12,
      Math.round((2 * (rollMs - 160)) / 475),
    );
    let at = 0;

    for (let i = 0; i < steps; i += 1) {
      at += 55 + ((420 - 55) * i) / (steps - 1);

      timers.push(
        window.setTimeout(() => {
          setShown(
            randomShownNumber(
              range,
              winner.number,
            ),
          );
        }, at),
      );
    }

    timers.push(
      window.setTimeout(() => {
        setShown(winner.number);
        setLanded(true);
      }, at + 160),
    );

    return () => {
      timers.forEach((timer) =>
        window.clearTimeout(timer),
      );
    };
  }, [winner.id, winner.number, range, instant, rollMs]);

  const particles = Array.from(
    { length: 26 },
    (_value, index) => {
      const angle =
        (index / 26) * Math.PI * 2 +
        (index % 3) * 0.2;
      const distance = 110 + (index % 5) * 22;

      return {
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance - 20,
        rot: 180 + index * 47,
        color:
          CONFETTI_COLORS[
            index % CONFETTI_COLORS.length
          ],
        delay: (index % 4) * 0.05,
      };
    },
  );

  return (
    <div
      className="live-ball-stage"
      key={winner.id}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
        padding: "18px 0 12px",
      }}
    >
      <style>{LIVE_NUMBER_CSS}</style>

      <div
        className="live-ball-glow"
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "40px",
          width: "250px",
          height: "250px",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(214,166,59,0.32), transparent 68%)",
          filter: "blur(8px)",
          animation:
            "liveNumGlow 2s ease-in-out infinite",
        }}
      />

      <div
        className="live-ball-badge"
        style={{
          position: "relative",
          zIndex: 1,
          padding: "6px 16px",
          borderRadius: "999px",
          background: "rgba(214,166,59,0.2)",
          border: "1px solid rgba(214,166,59,0.6)",
          fontWeight: 900,
          fontSize: "18px",
        }}
      >
        🎯 {winner.rank}ኛ ዕጣ
        {total > 0 ? ` ከ${total}` : ""}
      </div>

      {!landed && (
        <strong
          style={{
            position: "relative",
            zIndex: 1,
            fontSize: "17px",
          }}
        >
          ዕጣው እየወጣ ነው...
        </strong>
      )}

      <div
        className="live-ball"
        aria-label={`የ${winner.rank}ኛ ዕጣ ቁጥር ${winner.number}`}
        style={{ position: "relative" }}
      >
        <NumberTile
          value={shown}
          landed={landed}
          rolling={!landed}
        />

        {landed && !instant && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: 0,
              height: 0,
              zIndex: 2,
              pointerEvents: "none",
            }}
          >
            {particles.map((particle, index) => (
              <span
                key={index}
                style={
                  {
                    position: "absolute",
                    left: "-4px",
                    top: "-4px",
                    width: "8px",
                    height: "14px",
                    borderRadius: "2px",
                    background: particle.color,
                    "--dx": `${particle.dx}px`,
                    "--dy": `${particle.dy}px`,
                    "--rot": `${particle.rot}deg`,
                    animation: `liveNumConfetti 1500ms ease-out ${particle.delay}s forwards`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>

      {landed && (
        <>
          <span
            className="live-ball-label"
            style={{
              fontWeight: 900,
              fontSize: "14px",
              textAlign: "center",
            }}
          >
            🎉 አሸናፊ ቁጥር
          </span>

          <strong
            className="live-ball-name"
            style={{
              fontSize: "20px",
              textAlign: "center",
            }}
          >
            {getWinnerName(
              winner.firstName,
              winner.lastName,
              winner.username,
            )}
          </strong>

          <span
            className="live-ball-prize"
            style={{
              fontSize: "17px",
              fontWeight: 900,
            }}
          >
            🏆 {formatMoney(winner.prizeAmount)}
          </span>
        </>
      )}
    </div>
  );
}

function BingoMachine({
  nextRank,
  total,
  maxNumber = 100,
}: {
  nextRank: number;
  total: number;
  maxNumber?: number;
}) {
  const [shown, setShown] = useState<number>(() =>
    randomShownNumber(maxNumber, 0),
  );

  useEffect(() => {
    if (prefersReducedMotion()) {
      return;
    }

    const timer = window.setInterval(() => {
      setShown((current) =>
        randomShownNumber(maxNumber, current),
      );
    }, 80);

    return () => window.clearInterval(timer);
  }, [maxNumber]);

  return (
    <div
      className="live-machine"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "12px",
        padding: "18px 0 12px",
      }}
    >
      <style>{LIVE_NUMBER_CSS}</style>

      <div
        style={{
          padding: "6px 16px",
          borderRadius: "999px",
          background: "rgba(214,166,59,0.2)",
          border: "1px solid rgba(214,166,59,0.6)",
          fontWeight: 900,
          fontSize: "18px",
        }}
      >
        🎯 {nextRank}ኛ ዕጣ
        {total > 0 ? ` ከ${total}` : ""}
      </div>

      <strong style={{ fontSize: "19px" }}>
        ዕጣው እየወጣ ነው...
      </strong>

      <div
        aria-hidden="true"
        style={{ position: "relative" }}
      >
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "250px",
            height: "250px",
            marginLeft: "-125px",
            marginTop: "-125px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(214,166,59,0.32), transparent 68%)",
            filter: "blur(8px)",
            animation:
              "liveNumGlow 1.4s ease-in-out infinite",
          }}
        />

        <NumberTile
          value={shown}
          landed={false}
          rolling
        />
      </div>

      <span style={{ fontSize: "15px", fontWeight: 800 }}>
        ዕጣው ሲወጣ ይጠብቁ...
      </span>
    </div>
  );
}

function WinnerRow({
  winner,
  revealed,
  current,
}: {
  winner: PublicWinner;
  revealed: boolean;
  current: boolean;
}) {
  return (
    <article
      className={[
        "live-winner-row",
        revealed ? "revealed" : "hidden",
        current ? "current" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "3px",
        padding: "10px 14px",
        borderRadius: "12px",
        textAlign: "left",
        opacity: revealed ? 1 : 0.65,
        border: current
          ? "1px solid rgba(214,166,59,0.7)"
          : "1px solid rgba(128,128,128,0.25)",
        background: current
          ? "rgba(214,166,59,0.12)"
          : "rgba(128,128,128,0.06)",
      }}
    >
      <div
        className="live-winner-rank"
        style={{
          fontWeight: 900,
          fontSize: "15px",
        }}
      >
        #{winner.rank}ኛ ዕጣ አሸናፊ
      </div>

      <div className="live-winner-number">
        <span>ቁጥር </span>

        <strong>
          {revealed
            ? `#${winner.number}`
            : "•••"}
        </strong>
      </div>

      <div className="live-winner-user">
        <small style={{ opacity: 0.75 }}>
          የዕጣ አሸናፊ ስም
        </small>

        <br />

        <strong>
          {revealed
            ? getWinnerName(
                winner.firstName,
                winner.lastName,
                winner.username,
              )
            : "አሸናፊው እየተጠበቀ ነው"}
        </strong>

        <br />

        <small>
          {revealed
            ? formatMoney(winner.prizeAmount)
            : "በቅርቡ..."}
        </small>
      </div>
    </article>
  );
}

function WinnerClaimButton({
  winner,
}: {
  winner: PublicWinner;
}) {
  const [loading, setLoading] =
    useState(false);
  const [error, setError] =
    useState<string | null>(null);

  async function handleClaim() {
    if (loading) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response =
        await getWinnerClaimLink(
          winner.id,
        );

      const opened = window.open(
        response.claimUrl,
        "_blank",
        "noopener,noreferrer",
      );

      if (!opened) {
        window.location.href =
          response.claimUrl;
      }
    } catch (claimError) {
      setError(
        claimError instanceof Error
          ? claimError.message
          : "የሽልማት ጥያቄውን ማስጀመር አልተቻለም።",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "8px",
        marginTop: "4px",
        padding: "12px 0",
      }}
    >
      <div
        style={{
          width: "min(100%, 340px)",
          textAlign: "center",
          fontSize: "13px",
          fontWeight: 900,
          opacity: 0.82,
        }}
      >
        🏆 {winner.rank}ኛ አሸናፊ —{" "}
        {winner.number}
        <br />
        💰 {formatMoney(winner.prizeAmount)}
      </div>

      <button
        type="button"
        onClick={handleClaim}
        disabled={loading}
        style={{
          width: "min(100%, 340px)",
          border: "0",
          borderRadius: "14px",
          padding: "13px 18px",
          fontSize: "15px",
          fontWeight: 900,
          cursor: loading
            ? "wait"
            : "pointer",
          opacity: loading ? 0.7 : 1,
        }}
      >
        {loading
          ? "⏳ በማስጀመር ላይ..."
          : "🏆 የሽልማት ጥያቄ አስጀምር"}
      </button>

      {error ? (
        <span
          role="alert"
          style={{
            width: "min(100%, 340px)",
            fontSize: "12px",
            lineHeight: 1.5,
            textAlign: "center",
          }}
        >
          ⚠️ {error}
        </span>
      ) : null}

      <small
        style={{
          maxWidth: "340px",
          textAlign: "center",
          lineHeight: 1.5,
          opacity: 0.72,
        }}
      >
        የሽልማት ጥያቄው በPink UP Bot
        በኩል በግል ይቀጥላል።
      </small>
    </div>
  );
}

function CompletedDraw({
  result,
  instant = false,
}: {
  result: PublicDrawResult;
  instant?: boolean;
}) {
  const [visibleCount, setVisibleCount] =
    useState(
      instant ? result.winners.length : 0,
    );

  const [myWinnerIds, setMyWinnerIds] =
    useState<string[]>([]);

  useEffect(() => {
    if (result.prizeType !== "physical") {
      setMyWinnerIds([]);
      return;
    }

    let cancelled = false;

    void getMyWinnerIds(result.drawId)
      .then((ids) => {
        if (!cancelled) {
          setMyWinnerIds(ids);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMyWinnerIds([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [result.drawId, result.prizeType]);

  useEffect(() => {
    if (instant) {
      setVisibleCount(
        result.winners.length,
      );
      return;
    }

    setVisibleCount(0);

    if (result.winners.length === 0) {
      return;
    }

    const firstTimer =
      window.setTimeout(() => {
        setVisibleCount(1);
      }, 700);

    const interval =
      window.setInterval(() => {
        setVisibleCount((current) => {
          if (
            current >=
            result.winners.length
          ) {
            window.clearInterval(interval);
            return current;
          }

          return current + 1;
        });
      }, 700);

    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(interval);
    };
  }, [
    result.drawId,
    result.winners.length,
    instant,
  ]);

  /*
   * Winners are shown from the last place up to the
   * first place, so the 1st place always comes last and
   * stays on the big number tile at the end.
   */
  const revealOrder = [...result.winners].sort(
    (a, b) => b.rank - a.rank,
  );

  const latestWinner =
    visibleCount > 0
      ? revealOrder[
          Math.min(
            visibleCount - 1,
            revealOrder.length - 1,
          )
        ]
      : null;

  const visibleIds = new Set(
    revealOrder
      .slice(0, visibleCount)
      .map((item) => item.id),
  );

  return (
    <section
      className="live-draw-card"
      aria-live="polite"
    >
      <div className="live-draw-header">
        <div>
          <span className="live-draw-kicker completed">
            ✓ ዕጣው ተጠናቋል
          </span>

          <h2>{result.drawName}</h2>

          <p>
            ሁሉም አሸናፊዎች ተገልጠዋል።
          </p>
        </div>

        <div className="live-draw-counter">
          <strong>
            {result.winners.length}
          </strong>

          <span>
            {" / "}
            {result.winnerCount}
          </span>
        </div>
      </div>

      {latestWinner ? (
        <WinnerBall
          winner={latestWinner}
          total={result.winners.length}
          maxNumber={result.eligibleEntryCount}
          instant={instant}
        />
      ) : (
        <div className="live-draw-waiting">
          <div className="live-draw-spinner">
            🏆
          </div>

          <strong>
            ውጤቱ እየተጫነ ነው...
          </strong>
        </div>
      )}

      {visibleCount >=
      result.winners.length &&
      result.winners.length > 0 ? (
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            marginTop: "8px",
          }}
        >
          <div
            style={{
              width: "100%",
              textAlign: "center",
              fontSize: "14px",
              fontWeight: 900,
              marginBottom: "2px",
            }}
          >
            🎉 ሁሉም አሸናፊዎች ተገልጠዋል
          </div>

          {result.prizeType ===
          "physical"
            ? result.winners
                .filter((winner) =>
                  myWinnerIds.includes(
                    winner.id,
                  ),
                )
                .map(
                (winner) => (
                  <WinnerClaimButton
                    key={`claim-${winner.id}`}
                    winner={winner}
                  />
                ),
              )
            : null}
        </div>
      ) : null}

      <div className="live-winners-list">
        {result.winners.map(
          (winner) => (
            <WinnerRow
              key={winner.id}
              winner={winner}
              revealed={visibleIds.has(
                winner.id,
              )}
              current={
                winner.id ===
                latestWinner?.id
              }
            />
          ),
        )}
      </div>

      <div className="live-draw-footer">
        🔐 የአሸናፊ ምርጫው በbackend
        በsecure random ተወስኗል።
      </div>
    </section>
  );
}

function LiveDrawing({
  live,
}: {
  live: LiveDrawState;
}) {
  const [now, setNow] =
    useState(Date.now());

  useEffect(() => {
    const timer =
      window.setInterval(() => {
        setNow(Date.now());
      }, 250);

    return () =>
      window.clearInterval(timer);
  }, []);

  const elapsedMs = Math.max(
    0,
    now -
      new Date(
        live.executedAt,
      ).getTime(),
  );

  const countdownSeconds =
    Math.max(
      0,
      Math.ceil(
        (5000 - elapsedMs) /
          1000,
      ),
    );

  /*
   * The newest revealed winner is always the one with the
   * lowest rank so far (winners are revealed from the last
   * place up to the 1st). This also holds once the draw is
   * completed and the list arrives sorted 1st -> last.
   */
  const currentWinner =
    live.winners.length > 0
      ? live.winners.reduce((best, item) =>
          item.rank < best.rank
            ? item
            : best,
        )
      : null;

  /*
   * A winner's name and number appear in the list only
   * after the big number has landed (no spoilers).
   */
  const [landedId, setLandedId] =
    useState<string | null>(null);

  /*
   * The newest winner counts as "revealed" for the
   * counters and texts only after the big number has
   * landed on the real result.
   */
  const waitingForLanding =
    currentWinner !== null &&
    landedId !== currentWinner.id;

  const shownWinnerCount = Math.max(
    0,
    live.revealedWinnerCount -
      (waitingForLanding ? 1 : 0),
  );

  const progressPercent =
    live.totalWinnerCount > 0
      ? Math.min(
          100,
          (shownWinnerCount /
            live.totalWinnerCount) *
            100,
        )
      : 0;

  const nextRevealAtMs =
    new Date(live.executedAt).getTime() +
    5000 +
    live.revealedWinnerCount *
      getRevealIntervalMs(
        live.eligibleEntryCount,
      );

  const msToNext = nextRevealAtMs - now;

  const nextSeconds = Math.max(
    0,
    Math.ceil(msToNext / 1000),
  );

  const showMachine =
    live.status === "drawing" &&
    live.revealedWinnerCount <
      live.totalWinnerCount &&
    (live.revealedWinnerCount === 0 ||
      msToNext <= 2500);

  /*
   * The server reveals winners from the last place up
   * to the first place (1st comes last).
   */
  const nextRank = Math.max(
    1,
    live.totalWinnerCount -
      live.revealedWinnerCount,
  );

  const statusText =
    live.revealedWinnerCount === 0
      ? countdownSeconds > 0
        ? `የመጀመሪያው ዕጣ በ${countdownSeconds} ሰከንድ ውስጥ...`
        : "የመጀመሪያው ዕጣ እየወጣ ነው..."
      : live.revealedWinnerCount <
          live.totalWinnerCount
        ? `ቀጣዩ (${nextRank}ኛ) ዕጣ በ${nextSeconds} ሰከንድ ውስጥ...`
        : waitingForLanding
          ? "የመጨረሻው ዕጣ እየወጣ ነው..."
          : "ሁሉም አሸናፊዎች ተገልጠዋል።";

  const soundRef =
    useRef<DrawSound | null>(null);

  if (soundRef.current === null) {
    soundRef.current = createDrawSound();
  }

  const previousCountRef = useRef(
    live.revealedWinnerCount,
  );

  const [muted, setMuted] =
    useState(false);

  useEffect(() => {
    soundRef.current?.setMuted(muted);
  }, [muted]);

  const ballRolling =
    !showMachine && waitingForLanding;

  useEffect(() => {
    if ((showMachine || ballRolling) && !muted) {
      soundRef.current?.tumbleStart();
    } else {
      soundRef.current?.tumbleStop();
    }
  }, [showMachine, ballRolling, muted]);

  useEffect(() => {
    if (
      live.revealedWinnerCount >
      previousCountRef.current
    ) {
      soundRef.current?.drop();
    }

    previousCountRef.current =
      live.revealedWinnerCount;
  }, [
    live.revealedWinnerCount,
    live.totalWinnerCount,
  ]);

  /* the fanfare plays when the 1st place number lands */
  useEffect(() => {
    if (
      currentWinner !== null &&
      landedId === currentWinner.id &&
      live.revealedWinnerCount >=
        live.totalWinnerCount
    ) {
      soundRef.current?.fanfare();
    }
  }, [
    landedId,
    live.revealedWinnerCount,
    live.totalWinnerCount,
  ]);

  useEffect(() => {
    return () => {
      soundRef.current?.dispose();
    };
  }, []);

  return (
    <section
      className="live-draw-card"
      aria-live="polite"
    >
      <div className="live-draw-header">
        <div>
          <span className="live-draw-kicker">
            🔴 ቀጥታ ዕጣ
          </span>

          <h2>{live.drawName}</h2>

          <p>
            አሸናፊዎቹ በቅደም ተከተል
            በቀጥታ እየተገለጹ ነው።
          </p>
        </div>

        <div className="live-draw-counter">
          <strong>
            {shownWinnerCount}
          </strong>

          <span>
            {" / "}
            {live.totalWinnerCount}
          </span>
        </div>
      </div>

      <div className="live-progress">
        <div className="live-progress-track">
          <div
            className="live-progress-fill"
            style={{
              width: `${progressPercent}%`,
            }}
          />
        </div>

        <span>
          {shownWinnerCount}
          {" / "}
          {live.totalWinnerCount}
          {" አሸናፊ"}
        </span>
      </div>

      <button
        type="button"
        onClick={() => {
          soundRef.current?.unlock();
          setMuted((value) => !value);
        }}
        aria-label="ድምጽ"
        style={{
          alignSelf: "flex-end",
          padding: "4px 12px",
          borderRadius: "999px",
          fontSize: "13px",
        }}
      >
        {muted ? "🔇 ድምጽ ዝግ" : "🔊 ድምጽ"}
      </button>

      {showMachine ? (
        <BingoMachine
          nextRank={nextRank}
          total={live.totalWinnerCount}
          maxNumber={live.eligibleEntryCount}
        />
      ) : currentWinner ? (
        <WinnerBall
          winner={currentWinner}
          total={live.totalWinnerCount}
          maxNumber={live.eligibleEntryCount}
          onLanded={setLandedId}
        />
      ) : (
        <div className="live-draw-waiting">
          <div className="live-draw-spinner">
            🎱
          </div>

          <strong>
            ዕጣው ተጀምሯል
          </strong>

          <span>{statusText}</span>
        </div>
      )}

      {currentWinner || showMachine ? (
        <div className="live-current-status">
          <span>{statusText}</span>
        </div>
      ) : null}

      <div className="live-winners-list">
        {Array.from({
          length:
            live.totalWinnerCount,
        }).map((_, index) => {
          const winner =
            live.winners.find(
              (item) =>
                item.rank === index + 1,
            );

          const waitingForBall =
            winner !== undefined &&
            winner.id === currentWinner?.id &&
            landedId !== winner.id;

          if (winner && !waitingForBall) {
            return (
              <WinnerRow
                key={winner.id}
                winner={winner}
                revealed
                current={
                  winner.id ===
                  currentWinner?.id
                }
              />
            );
          }

          return (
            <article
              key={`hidden-${index}`}
              className="live-winner-row hidden"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "3px",
                padding: "10px 14px",
                borderRadius: "12px",
                textAlign: "left",
                opacity: 0.65,
                border:
                  "1px solid rgba(128,128,128,0.25)",
                background:
                  "rgba(128,128,128,0.06)",
              }}
            >
              <div
                className="live-winner-rank"
                style={{
                  fontWeight: 900,
                  fontSize: "15px",
                }}
              >
                #{index + 1}ኛ ዕጣ አሸናፊ
              </div>

              <div className="live-winner-number">
                <span>ቁጥር </span>

                <strong>•••</strong>
              </div>

              <div className="live-winner-user">
                <small style={{ opacity: 0.75 }}>
                  የዕጣ አሸናፊ ስም
                </small>

                <br />

                <strong>
                  አሸናፊው እየተጠበቀ ነው
                </strong>

                <br />

                <small>በቅርቡ...</small>
              </div>
            </article>
          );
        })}
      </div>

      <div className="live-draw-footer">
        🔐 የአሸናፊ ምርጫው በbackend
        በsecure random ተወስኗል።
        <br />
        📡 ማሳያው ከሰርቨሩ በቀጥታ
        ይዘምናል።
      </div>
    </section>
  );
}

export default function LiveDraw(
  props: LiveDrawProps,
) {
  const liveState = props.live;

  const [seenDrawingId, setSeenDrawingId] =
    useState<string | null>(null);
  const [releasedId, setReleasedId] =
    useState<string | null>(null);

  useEffect(() => {
    if (
      liveState &&
      liveState.status === "drawing"
    ) {
      setSeenDrawingId(liveState.drawId);
    }
  }, [liveState?.drawId, liveState?.status]);

  /*
   * When a draw that was watched live
   * becomes "completed", keep showing the
   * last ball for a few seconds before
   * switching to the final results list.
   */
  useEffect(() => {
    if (
      !liveState ||
      liveState.status !== "completed" ||
      seenDrawingId !== liveState.drawId
    ) {
      return;
    }

    const drawId = liveState.drawId;

    /* let the last number roll, land and be seen */
    const timer = window.setTimeout(() => {
      setReleasedId(drawId);
    }, getRollMs(liveState.eligibleEntryCount) + 4500);

    return () => window.clearTimeout(timer);
  }, [
    liveState?.drawId,
    liveState?.status,
    seenDrawingId,
  ]);

  if (props.live) {
    const live = props.live;

    if (live.status === "completed") {
      const cameFromLive =
        seenDrawingId === live.drawId;

      if (
        cameFromLive &&
        releasedId !== live.drawId
      ) {
        return <LiveDrawing live={live} />;
      }

      return (
        <CompletedDraw
          instant={cameFromLive}
          result={{
            drawId: live.drawId,
            drawName: live.drawName,
            prizeType: live.prizeType,
            prizeName: live.prizeName,
            prizeImageUrl:
              live.prizeImageUrl,
            displayedPrizeValue:
              live.displayedPrizeValue,
            winnerCount: live.winnerCount,
            eligibleEntryCount:
              live.eligibleEntryCount,
            executedAt: live.executedAt,
            publishedAt:
              live.publishedAt ??
              live.executedAt,
            winners: live.winners,
          }}
        />
      );
    }

    return <LiveDrawing live={live} />;
  }

  return (
    <CompletedDraw
      result={props.result}
    />
  );
}
