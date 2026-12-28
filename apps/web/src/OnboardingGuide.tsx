import { useState } from "react";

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

/*
 * The guide is shown every time the app is opened, so new users
 * always see it. This flag lives only in memory: it stops the
 * guide from popping up again when the user moves between screens
 * during the same visit, and resets when the app is opened again.
 */
let dismissedThisVisit = false;

const HIDE_KEY = "pink-up-onboarding-hidden";

function isHiddenForever(): boolean {
  try {
    return window.localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberHidden() {
  try {
    window.localStorage.setItem(HIDE_KEY, "1");
  } catch {
    // Storage can be blocked; the guide then simply shows again.
  }
}

export default function OnboardingGuide() {
  const [open, setOpen] = useState(
    () => !dismissedThisVisit && !isHiddenForever(),
  );
  const [index, setIndex] = useState(0);
  const [hideForever, setHideForever] = useState(false);

  if (!open) {
    return null;
  }

  const step = steps[index];
  const isLast = index === steps.length - 1;

  function close() {
    dismissedThisVisit = true;

    if (hideForever) {
      rememberHidden();
    }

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

        <label
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            fontSize: "14px",
            color: "#cdbf94",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={hideForever}
            onChange={(event) =>
              setHideForever(event.target.checked)
            }
            style={{ width: "18px", height: "18px" }}
          />
          ዳግም አታሳየኝ
        </label>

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
