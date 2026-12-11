import { useEffect, useRef, useState } from "react";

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

function WinnerBall({
  winner,
  total,
}: {
  winner: PublicWinner;
  total: number;
}) {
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
      <style>
        {`
          @keyframes liveBallReveal {
            0% {
              opacity: 0;
              transform: scale(0.55) rotate(-12deg);
            }
            65% {
              opacity: 1;
              transform: scale(1.08) rotate(3deg);
            }
            100% {
              opacity: 1;
              transform: scale(1) rotate(0deg);
            }
          }

          @keyframes liveBallDrop {
            0% {
              opacity: 0;
              transform: translateY(-150px) scale(0.5) rotate(-120deg);
            }
            55% {
              opacity: 1;
              transform: translateY(14px) scale(1.04) rotate(8deg);
            }
            75% {
              opacity: 1;
              transform: translateY(-8px) scale(1) rotate(-3deg);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
          }

          @keyframes liveBallGlow {
            0%, 100% {
              opacity: 0.45;
              transform: scale(0.92);
            }
            50% {
              opacity: 0.85;
              transform: scale(1.08);
            }
          }
        `}
      </style>

      <div
        className="live-ball-glow"
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "8px",
          width: "230px",
          height: "230px",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(214,166,59,0.32), transparent 68%)",
          filter: "blur(8px)",
          animation:
            "liveBallGlow 2s ease-in-out infinite",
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
        🎱 {winner.rank}ኛ ዕጣ
        {total > 0 ? ` ከ${total}` : ""}
      </div>

      <div
        className="live-ball"
        aria-label={`የ${winner.rank}ኛ ዕጣ ቁጥር ${winner.number}`}
        style={{
          position: "relative",
          zIndex: 1,
          width: "clamp(170px, 48vw, 230px)",
          height: "clamp(170px, 48vw, 230px)",
          display: "grid",
          placeItems: "center",
          borderRadius: "50%",
          border:
            "8px solid rgba(255,255,255,0.9)",
          background:
            "radial-gradient(circle at 34% 25%, #ffffff 0%, #f7f7f7 13%, #dddddd 40%, #9b9b9b 69%, #444444 100%)",
          boxShadow:
            "inset -18px -22px 35px rgba(0,0,0,0.25), inset 14px 12px 24px rgba(255,255,255,0.72), 0 18px 45px rgba(0,0,0,0.25)",
          animation:
            "liveBallDrop 900ms cubic-bezier(.2,.8,.2,1)",
        }}
      >
        <strong
          style={{
            fontSize:
              "clamp(70px, 20vw, 110px)",
            lineHeight: 1,
            fontWeight: 950,
            color: "#17191c",
            textShadow:
              "0 3px 0 rgba(255,255,255,0.55)",
          }}
        >
          {winner.number}
        </strong>
      </div>

      <span
        className="live-ball-label"
        style={{
          fontWeight: 900,
          fontSize: "14px",
          textAlign: "center",
        }}
      >
        አሸናፊ ቁጥር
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
    </div>
  );
}

function BingoMachine({
  nextRank,
  total,
}: {
  nextRank: number;
  total: number;
}) {
  const colors = [
    "#e74c3c",
    "#f1c40f",
    "#3498db",
    "#2ecc71",
    "#9b59b6",
    "#e67e22",
    "#1abc9c",
    "#ecf0f1",
    "#fd79a8",
    "#00cec9",
  ];

  const balls = Array.from(
    { length: 12 },
    (_, index) => {
      const angle =
        (index / 12) * Math.PI * 2;
      const radius = 28 + (index % 3) * 9;

      return {
        left:
          50 + Math.cos(angle) * radius,
        top:
          50 + Math.sin(angle) * radius,
        color:
          colors[index % colors.length],
        delay: (index % 6) * 0.09,
      };
    },
  );

  return (
    <div
      className="live-machine"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
        padding: "18px 0 12px",
      }}
    >
      <style>
        {`
          @keyframes liveDrumSpin {
            to { transform: rotate(360deg); }
          }

          @keyframes liveDrumBall {
            0% { transform: translate(0, 0); }
            25% { transform: translate(10px, -14px); }
            50% { transform: translate(-9px, 8px); }
            75% { transform: translate(12px, 12px); }
            100% { transform: translate(0, 0); }
          }

          @keyframes liveDrumShake {
            0%, 100% { transform: translateX(0); }
            25% { transform: translateX(-2px); }
            75% { transform: translateX(2px); }
          }
        `}
      </style>

      <div
        style={{
          padding: "6px 16px",
          borderRadius: "999px",
          background: "rgba(214,166,59,0.2)",
          border:
            "1px solid rgba(214,166,59,0.6)",
          fontWeight: 900,
          fontSize: "18px",
        }}
      >
        🎱 {nextRank}ኛ ዕጣ
        {total > 0 ? ` ከ${total}` : ""}
        {" "}እየተቀላቀለ ነው
      </div>

      <div
        aria-hidden="true"
        style={{
          position: "relative",
          width: "clamp(170px, 48vw, 220px)",
          height: "clamp(170px, 48vw, 220px)",
          borderRadius: "50%",
          border:
            "6px solid rgba(255,255,255,0.4)",
          background:
            "radial-gradient(circle at 32% 25%, rgba(255,255,255,0.35), rgba(255,255,255,0.06) 60%, rgba(0,0,0,0.25) 100%)",
          boxShadow:
            "inset 0 0 30px rgba(255,255,255,0.18), 0 14px 36px rgba(0,0,0,0.3)",
          overflow: "hidden",
          animation:
            "liveDrumShake 0.18s linear infinite",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            animation:
              "liveDrumSpin 1.1s linear infinite",
          }}
        >
          {balls.map((ball, index) => (
            <span
              key={index}
              style={{
                position: "absolute",
                left: `${ball.left}%`,
                top: `${ball.top}%`,
                width: "30px",
                height: "30px",
                marginLeft: "-15px",
                marginTop: "-15px",
                borderRadius: "50%",
                background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${ball.color} 55%, rgba(0,0,0,0.45) 100%)`,
                boxShadow:
                  "0 2px 6px rgba(0,0,0,0.35)",
                animation: `liveDrumBall 0.45s ease-in-out ${ball.delay}s infinite`,
              }}
            />
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        style={{
          width: "46px",
          height: "14px",
          marginTop: "-6px",
          borderRadius: "0 0 10px 10px",
          background:
            "rgba(255,255,255,0.28)",
        }}
      />

      <strong style={{ fontSize: "16px" }}>
        ዕጣው ሲወጣ ይጠብቁ...
      </strong>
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
        የሽልማት ጥያቄው በAddis ዕጣ Bot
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

  const latestWinner =
    visibleCount > 0
      ? result.winners[
          Math.min(
            visibleCount - 1,
            result.winners.length - 1,
          )
        ]
      : null;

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
          (winner, index) => (
            <WinnerRow
              key={winner.id}
              winner={winner}
              revealed={
                index < visibleCount
              }
              current={
                index ===
                visibleCount - 1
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

  const currentWinner =
    live.winners.length > 0
      ? live.winners[
          live.winners.length - 1
        ]
      : null;

  const progressPercent =
    live.totalWinnerCount > 0
      ? Math.min(
          100,
          (live.revealedWinnerCount /
            live.totalWinnerCount) *
            100,
        )
      : 0;

  const nextRevealAtMs =
    new Date(live.executedAt).getTime() +
    5000 +
    live.revealedWinnerCount * 8000;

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
      msToNext <= 3500);

  const statusText =
    live.revealedWinnerCount === 0
      ? countdownSeconds > 0
        ? `የመጀመሪያው ዕጣ በ${countdownSeconds} ሰከንድ ውስጥ...`
        : "የመጀመሪያው ዕጣ እየወጣ ነው..."
      : live.revealedWinnerCount <
          live.totalWinnerCount
        ? `ቀጣዩ (${live.revealedWinnerCount + 1}ኛ) ዕጣ በ${nextSeconds} ሰከንድ ውስጥ...`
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

  useEffect(() => {
    if (showMachine && !muted) {
      soundRef.current?.tumbleStart();
    } else {
      soundRef.current?.tumbleStop();
    }
  }, [showMachine, muted]);

  useEffect(() => {
    if (
      live.revealedWinnerCount >
      previousCountRef.current
    ) {
      soundRef.current?.drop();

      if (
        live.revealedWinnerCount >=
        live.totalWinnerCount
      ) {
        const timer = window.setTimeout(
          () => soundRef.current?.fanfare(),
          1200,
        );

        previousCountRef.current =
          live.revealedWinnerCount;

        return () =>
          window.clearTimeout(timer);
      }
    }

    previousCountRef.current =
      live.revealedWinnerCount;
  }, [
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
            {live.revealedWinnerCount}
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
          {live.revealedWinnerCount}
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
          nextRank={
            live.revealedWinnerCount + 1
          }
          total={live.totalWinnerCount}
        />
      ) : currentWinner ? (
        <WinnerBall
          winner={currentWinner}
          total={live.totalWinnerCount}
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
            live.winners[index];

          if (winner) {
            return (
              <WinnerRow
                key={winner.id}
                winner={winner}
                revealed
                current={
                  index ===
                  live.winners.length - 1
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

    const timer = window.setTimeout(() => {
      setReleasedId(drawId);
    }, 8000);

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
