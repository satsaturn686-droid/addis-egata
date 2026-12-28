import {
  useCallback,
  useEffect,
  useState,
} from "react";
import type { FormEvent } from "react";

import {
  createWalletDeposit,
  getWallet,
  purchaseEntryWithWallet,
} from "./Wallet-api";

type WalletPanelProps = {
  entryId: string;
  entryFee: number;
  telebirrNumber: string;
  onPurchased: (balance: number) => void;
};

type CheckoutStep = 1 | 2 | 3;

const INK = "#f3efe0";
const ON_GOLD = "#10261b";
const CREAM = "rgba(255, 255, 255, 0.06)";
const FIELD = "rgba(0, 0, 0, 0.3)";
const GOLD_BORDER = "rgba(232, 190, 88, 0.3)";

const STEP_LABELS: Record<CheckoutStep, string> = {
  1: "ዝርዝር",
  2: "ክፍያ",
  3: "ማረጋገጫ",
};

const inputStyle = {
  minHeight: "48px",
  borderRadius: "12px",
  border: `1px solid ${GOLD_BORDER}`,
  background: FIELD,
  color: INK,
  padding: "12px",
  fontSize: "16px",
  boxSizing: "border-box" as const,
  width: "100%",
};

const secondaryButtonStyle = {
  padding: "12px",
  borderRadius: "12px",
  border: `1px solid ${GOLD_BORDER}`,
  background: CREAM,
  color: INK,
  fontWeight: 700,
  cursor: "pointer",
};

function formatMoney(value: number): string {
  return `${value.toLocaleString("en-US")} ብር`;
}

function StepIndicator({
  step,
}: {
  step: CheckoutStep;
}) {
  const steps: CheckoutStep[] = [1, 2, 3];

  return (
    <div
      aria-label={`ደረጃ ${step} ከ3`}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: "6px",
      }}
    >
      {steps.map((item) => {
        const done = item < step;
        const active = item === step;

        return (
          <div
            key={item}
            style={{ textAlign: "center" }}
          >
            <div
              style={{
                margin: "0 auto 4px",
                width: "30px",
                height: "30px",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: "14px",
                background: active
                  ? "linear-gradient(135deg, #e8be58, #c8942e)"
                  : done
                    ? "#1fb866"
                    : "rgba(255, 255, 255, 0.12)",
                color: active
                  ? ON_GOLD
                  : done
                    ? "#04170d"
                    : "#9db3a5",
              }}
            >
              {done ? "✓" : item}
            </div>

            <span
              style={{
                fontSize: "12px",
                fontWeight: active ? 800 : 600,
                color: active ? INK : "#9db3a5",
              }}
            >
              {STEP_LABELS[item]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function WalletPanel({
  entryId,
  entryFee,
  telebirrNumber,
  onPurchased,
}: WalletPanelProps) {
  const [step, setStep] =
    useState<CheckoutStep>(1);

  const [balance, setBalance] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [depositAmount, setDepositAmount] =
    useState(String(entryFee));

  const [reference, setReference] =
    useState("");

  const [senderName, setSenderName] =
    useState("");

  const [depositing, setDepositing] =
    useState(false);

  const [purchasing, setPurchasing] =
    useState(false);

  const [copied, setCopied] =
    useState(false);

  const [message, setMessage] =
    useState<string | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  const loadWallet =
    useCallback(async () => {
      try {
        setLoading(true);

        const response =
          await getWallet();

        setBalance(
          response.wallet.balance,
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "የዋሌት መረጃ መጫን አልተቻለም።",
        );
      } finally {
        setLoading(false);
      }
    }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const enough = balance >= entryFee;
  const shortfall = Math.max(
    0,
    entryFee - balance,
  );

  function goToStep(next: CheckoutStep) {
    setError(null);
    setMessage(null);
    setStep(next);
  }

  async function copyAccount() {
    if (!telebirrNumber) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        telebirrNumber,
      );

      setCopied(true);

      window.setTimeout(
        () => setCopied(false),
        2000,
      );
    } catch {
      setError(
        "ቁጥሩን መቅዳት አልተቻለም፤ እባክዎ በእጅ ይቅዱት።",
      );
    }
  }

  async function handleDeposit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const amount =
      Number(depositAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError(
        "ትክክለኛ የሚጨምሩትን የብር መጠን ያስገቡ።",
      );
      return;
    }

    if (!reference.trim()) {
      setError(
        "የTelebirr ደረሰኝ ቁጥር (የግብይት ቁጥር) ያስገቡ።",
      );
      return;
    }

    if (senderName.trim().length < 2) {
      setError(
        "ክፍያውን የላኩበትን ስም (በTelebirr እንደሚታየው) ያስገቡ።",
      );
      return;
    }

    setDepositing(true);
    setError(null);
    setMessage(null);

    try {
      await createWalletDeposit(
        amount,
        reference.trim(),
        senderName.trim() ||
          undefined,
      );

      setReference("");
      setSenderName("");

      setMessage(
        "✓ የብር መጨመር ጥያቄዎ ተልኳል። ቁጥርዎ ለ2 ሰዓት ተይዟል። አስተዳዳሪው ካረጋገጠ በኋላ ቁጥርዎ ከዋሌትዎ በራሱ ይገዛል፤ በ«የእኔ ቲኬቶች» ውስጥ ያዩታል።",
      );
    } catch (depositError) {
      setError(
        depositError instanceof Error
          ? depositError.message
          : "ብር መጨመር አልተቻለም።",
      );
    } finally {
      setDepositing(false);
    }
  }

  async function handlePurchase() {
    if (balance < entryFee) {
      setError(
        `በዋሌትዎ ላይ ${formatMoney(entryFee)} ያስፈልጋል።`,
      );
      return;
    }

    setPurchasing(true);
    setError(null);
    setMessage(null);

    try {
      const response =
        await purchaseEntryWithWallet(
          entryId,
        );

      setBalance(
        response.result.balance,
      );

      setMessage(
        "✓ ቁጥሩ ከዋሌትዎ ተገዝቷል።",
      );

      onPurchased(
        response.result.balance,
      );
    } catch (purchaseError) {
      setError(
        purchaseError instanceof Error
          ? purchaseError.message
          : "ቁጥሩን ከዋሌት መግዛት አልተቻለም።",
      );

      await loadWallet();
    } finally {
      setPurchasing(false);
    }
  }

  const infoBox = (
    background: string,
    border: string,
  ) => ({
    padding: "14px",
    borderRadius: "14px",
    background,
    border: `1px solid ${border}`,
    color: INK,
  });

  return (
    <div
      style={{
        marginTop: "16px",
        display: "grid",
        gap: "12px",
        color: INK,
      }}
    >
      <StepIndicator step={step} />

      {step === 1 && (
        <>
          <div
            style={infoBox(
              "rgba(232, 190, 88, 0.12)",
              GOLD_BORDER,
            )}
          >
            <strong>ደረጃ 1 ከ3 — የግዢ ዝርዝር</strong>

            <div
              style={{
                marginTop: "10px",
                display: "grid",
                gap: "6px",
                fontSize: "14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>የአንድ ቁጥር ዋጋ</span>
                <strong>{formatMoney(entryFee)}</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>የቁጥር ብዛት</span>
                <strong>1</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: `1px solid ${GOLD_BORDER}`,
                  paddingTop: "6px",
                }}
              >
                <span>ጠቅላላ</span>
                <strong>{formatMoney(entryFee)}</strong>
              </div>
            </div>
          </div>

          <div
            style={infoBox(
              CREAM,
              GOLD_BORDER,
            )}
          >
            <span
              style={{
                display: "block",
                fontSize: "12px",
                opacity: 0.72,
              }}
            >
              💰 የዋሌት ቀሪ ሂሳብ
            </span>

            <strong
              style={{
                display: "block",
                marginTop: "5px",
                fontSize: "26px",
              }}
            >
              {loading
                ? "..."
                : formatMoney(balance)}
            </strong>

            {!loading && !enough && (
              <p
                className="hero-description"
                style={{
                  margin: "8px 0 0",
                }}
              >
                ለዚህ ቁጥር{" "}
                <strong>
                  {formatMoney(shortfall)}
                </strong>{" "}
                ተጨማሪ ያስፈልጋል።
              </p>
            )}
          </div>

          <button
            className="primary-button"
            type="button"
            disabled={loading}
            onClick={() => goToStep(2)}
          >
            ቀጥል →
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <div
            style={infoBox(
              "rgba(232, 190, 88, 0.12)",
              GOLD_BORDER,
            )}
          >
            <strong>ደረጃ 2 ከ3 — ክፍያ</strong>

            <p
              className="hero-description"
              style={{ margin: "6px 0 0" }}
            >
              💰 ዋሌት፦{" "}
              <strong>
                {loading
                  ? "..."
                  : formatMoney(balance)}
              </strong>
            </p>
          </div>

          {enough ? (
            <div
              style={infoBox(
                "rgba(31, 184, 102, 0.12)",
                "rgba(31, 184, 102, 0.4)",
              )}
            >
              <strong>
                ✅ በዋሌትዎ ላይ በቂ ብር አለ
              </strong>

              <p
                className="hero-description"
                style={{ margin: "6px 0 0" }}
              >
                ተጨማሪ ክፍያ አያስፈልግም። ወደ
                ማረጋገጫ ይቀጥሉ።
              </p>
            </div>
          ) : (
            <>
              <div
                style={infoBox(
                  "rgba(232, 190, 88, 0.12)",
                  GOLD_BORDER,
                )}
              >
                <strong>
                  💳 ዋሌት መሙላት ያስፈልጋል
                </strong>

                <p
                  className="hero-description"
                  style={{
                    margin: "6px 0 0",
                  }}
                >
                  ቢያንስ{" "}
                  <strong>
                    {formatMoney(shortfall)}
                  </strong>{" "}
                  መላክ አለብዎት።
                </p>
              </div>

              <div
                style={{
                  ...infoBox(CREAM, GOLD_BORDER),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: "block",
                      fontSize: "12px",
                      opacity: 0.72,
                    }}
                  >
                    TeleBirr
                  </span>

                  <strong
                    style={{
                      display: "block",
                      marginTop: "3px",
                      fontSize: "20px",
                      wordBreak: "break-all",
                    }}
                  >
                    {telebirrNumber ||
                      "አስተዳዳሪው የTelebirr ቁጥር አላስገባም"}
                  </strong>
                </div>

                <button
                  type="button"
                  onClick={() => void copyAccount()}
                  disabled={!telebirrNumber}
                  style={{
                    ...secondaryButtonStyle,
                    flexShrink: 0,
                  }}
                >
                  {copied ? "✓ ተቀድቷል" : "📋 ቅዳ"}
                </button>
              </div>

              <form
                onSubmit={handleDeposit}
                style={{
                  display: "grid",
                  gap: "10px",
                  padding: "14px",
                  borderRadius: "14px",
                  background: CREAM,
                  border: `1px solid ${GOLD_BORDER}`,
                }}
              >
                <p
                  className="hero-description"
                  style={{ margin: 0 }}
                >
                  1. ከላይ ወዳለው ቁጥር በTelebirr ይላኩ።
                  <br />
                  2. ከTelebirr የSMS መልዕክት ወይም ደረሰኝ ላይ «የግብይት ቁጥር» (Transaction No) ን እና የላኪውን ስም ያስገቡ።
                  <br />
                  3. አስተዳዳሪው ካረጋገጠ ዋሌትዎ ይጨምራል።
                </p>

                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={depositAmount}
                  onChange={(event) =>
                    setDepositAmount(
                      event.target.value,
                    )
                  }
                  placeholder="የላኩት የገንዘብ መጠን"
                  style={inputStyle}
                />

                <input
                  type="text"
                  value={reference}
                  onChange={(event) =>
                    setReference(
                      event.target.value,
                    )
                  }
                  placeholder="የTelebirr ደረሰኝ ቁጥር (የግብይት ቁጥር)"
                  maxLength={200}
                  style={inputStyle}
                />

                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(event) =>
                    setSenderName(
                      event.target.value,
                    )
                  }
                  placeholder="ክፍያውን የላከው ሰው ስም (በTelebirr እንደሚታየው)"
                  maxLength={200}
                  style={inputStyle}
                />

                <button
                  className="primary-button"
                  type="submit"
                  disabled={depositing}
                >
                  {depositing
                    ? "በመላክ ላይ..."
                    : "ዋሌት ላይ ገንዘብ ጨምር"}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadWallet()}
                  style={secondaryButtonStyle}
                >
                  {loading
                    ? "በመመርመር ላይ..."
                    : "🔄 መረጃ አድስ"}
                </button>
              </form>
            </>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={() => goToStep(1)}
              style={secondaryButtonStyle}
            >
              ← ተመለስ
            </button>

            <button
              className="primary-button"
              type="button"
              disabled={!enough}
              onClick={() => goToStep(3)}
            >
              ቀጥል →
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div
            style={infoBox(
              "rgba(232, 190, 88, 0.12)",
              GOLD_BORDER,
            )}
          >
            <strong>ደረጃ 3 ከ3 — የመጨረሻ ማረጋገጫ</strong>

            <div
              style={{
                marginTop: "10px",
                display: "grid",
                gap: "6px",
                fontSize: "14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>ጠቅላላ ክፍያ</span>
                <strong>{formatMoney(entryFee)}</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>ዋሌት፦ አሁን</span>
                <strong>{formatMoney(balance)}</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: `1px solid ${GOLD_BORDER}`,
                  paddingTop: "6px",
                }}
              >
                <span>ከክፍያ በኋላ</span>
                <strong>
                  {formatMoney(balance - entryFee)}
                </strong>
              </div>
            </div>

            <p
              className="hero-description"
              style={{
                margin: "10px 0 0",
                fontSize: "12px",
              }}
            >
              ከተገዛ በኋላ ገንዘቡ አይመለስም።
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px",
            }}
          >
            <button
              type="button"
              disabled={purchasing}
              onClick={() => goToStep(2)}
              style={secondaryButtonStyle}
            >
              ← ተመለስ
            </button>

            <button
              className="primary-button"
              type="button"
              disabled={purchasing || !enough}
              onClick={() =>
                void handlePurchase()
              }
            >
              {purchasing
                ? "በመክፈል ላይ..."
                : `${formatMoney(entryFee)} ክፈል`}
            </button>
          </div>
        </>
      )}

      {message && (
        <div
          role="status"
          style={{
            padding: "12px",
            borderRadius: "12px",
            background:
              "rgba(31, 184, 102, 0.12)",
            border:
              "1px solid rgba(31, 184, 102, 0.4)",
            color: "#7ae8ae",
            fontWeight: 700,
          }}
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px",
            borderRadius: "12px",
            background:
              "rgba(255, 107, 138, 0.1)",
            border:
              "1px solid rgba(255, 107, 138, 0.4)",
            color: "#ffb3c2",
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}
