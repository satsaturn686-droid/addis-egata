import { useState } from "react";

const STORAGE_KEY = "pink-up-onboarding-seen";

const steps = [
  {
    icon: "🎯",
    title: "1. ቁጥር ይምረጡ",
    lines: [
      "የሚፈልጉትን ዕጣ ይክፈቱ፣ ከዚያ «🎯 ዕድለኛ ቁጥርዎን ይምረጡ» ን ይንኩ።",
      "ወይም «⚡ ፈጣን ምርጫ» ን ይንኩ፤ አፑ ራሱ ነፃ ቁጥር ይመርጥልዎታል።",
    ],
  },
  {
    icon: "💳",
    title: "2. ብር ይጨምሩ",
    lines: [
      "ከላይ «💰 ዋሌት» ን ይክፈቱ፣ ወደተሰጠው ቁጥር በTelebirr ብሩን ይላኩ።",
      "ከTelebirr የSMS መልዕክት ላይ «የግብይት ቁጥር»ን እና የላኪውን ስም ያስገቡ።",
      "አስተዳዳሪው ሲያረጋግጥ ቁጥርዎ በራሱ ይገዛል።",
    ],
  },
  {
    icon: "🏆",
    title: "3. ዕጣውን ይጠብቁ",
    lines: [
      "ቁጥሮችዎን ከታች በ«የእኔ ቲኬቶች» ያገኛሉ።",
      "ሁሉም ቁጥሮች ሲሸጡ ዕጣው ይወጣል፤ ውጤቱን በ«የዕጣ ውጤቶች» ያያሉ።",
      "ዕጣ የዕድል ጨዋታ ነው፤ ማሸነፍ ዋስትና የለውም።",
    ],
  },
];

function hasSeenGuide(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markGuideSeen() {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Storage can be blocked; the guide may then show again next time.
  }
}

export default function OnboardingGuide() {
  const [open, setOpen] = useState(() => !hasSeenGuide());
  const [index, setIndex] = useState(0);

  if (!open) {
    return null;
  }

  const step = steps[index];
  const isLast = index === steps.length - 1;

  function close() {
    markGuideSeen();
    setOpen(false);
  }

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="እንዴት መሳተፍ ይቻላል"
      style={{ alignItems: "center", padding: "16px" }}
    >
      <div
        className="sheet"
        style={{
          borderRadius: "22px",
          padding: "22px 18px 18px",
          textAlign: "center",
          gap: "12px",
        }}
      >
        <div style={{ fontSize: "56px", lineHeight: 1 }}>
          {step.icon}
        </div>

        <h3
          style={{
            margin: 0,
            fontSize: "22px",
            color: "var(--gold)",
          }}
        >
          {step.title}
        </h3>

        <div
          style={{
            display: "grid",
            gap: "8px",
            fontSize: "15px",
            lineHeight: 1.6,
          }}
        >
          {step.lines.map((line) => (
            <p key={line} style={{ margin: 0 }}>
              {line}
            </p>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "8px",
            margin: "4px 0",
          }}
          aria-hidden="true"
        >
          {steps.map((_, dotIndex) => (
            <span
              key={dotIndex}
              style={{
                width: dotIndex === index ? "22px" : "8px",
                height: "8px",
                borderRadius: "999px",
                background:
                  dotIndex === index
                    ? "var(--gold)"
                    : "rgba(255,255,255,0.25)",
                transition: "width 0.2s",
              }}
            />
          ))}
        </div>

        <button
          type="button"
          className="gold-button"
          onClick={() => {
            if (isLast) {
              close();
            } else {
              setIndex(index + 1);
            }
          }}
        >
          {isLast ? "ገባኝ፣ ልጀምር" : "ቀጣይ ›"}
        </button>

        {!isLast && (
          <button
            type="button"
            className="ghost-button"
            onClick={close}
          >
            ዝለል
          </button>
        )}
      </div>
    </div>
  );
}
