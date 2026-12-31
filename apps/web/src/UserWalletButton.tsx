import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  getDraws,
  getMyEntries,
  getPaymentSettings,
} from "./api";

import {
  createWalletDeposit,
  createWalletWithdrawal,
  getWallet,
  getWalletHistory,
  type WalletHistory,
} from "./Wallet-api";

type HistoryTab =
  | "transactions"
  | "deposits"
  | "withdrawals";

type WalletActionTab = "deposit" | "withdraw";

type WalletPaymentSettings = {
  telebirrNumber: string;
  serviceEnabled?: boolean;
  serviceOpenTime?: string;
  serviceCloseTime?: string;
  timezone?: string;
  localTime?: string;
  isOpen?: boolean;
};

function formatEthiopianClock(value: string | undefined): string {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return value ?? "—";

  const [hour, minute] = value.split(":").map(Number);
  const ethiopianHour = (hour + 18) % 24;
  const shownHour = ethiopianHour % 12 || 12;

  const period =
    hour >= 6 && hour < 12
      ? "ጠዋት"
      : hour >= 12 && hour < 18
        ? "ቀን"
        : hour >= 18
          ? "ምሽት"
          : "ሌሊት";

  return `${period} ${shownHour}:${String(minute).padStart(2, "0")}`;
}

function formatMoney(value: number): string {
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ብር`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("am-ET", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: "በመጠባበቅ ላይ",
    approved: "ጸድቋል",
    paid: "ተከፍሏል",
    rejected: "ውድቅ ተደርጓል",
    completed: "ተጠናቋል",
    success: "ተሳክቷል",
    failed: "አልተሳካም",
  };

  return labels[status.toLowerCase()] ?? status;
}

function statusColor(status: string): string {
  const value = status.toLowerCase();

  if (
    ["approved", "paid", "completed", "success"].includes(value)
  ) {
    return "#5fd69a";
  }

  if (["rejected", "failed"].includes(value)) {
    return "#ff8da1";
  }

  return "#f0cf75";
}

const fieldStyle: React.CSSProperties = {
  width: "100%",
  minHeight: "48px",
  boxSizing: "border-box",
  borderRadius: "12px",
  border: "1px solid rgba(232,190,88,0.3)",
  background: "rgba(0,0,0,0.3)",
  color: "inherit",
  padding: "12px",
  fontSize: "16px",
};

const panelStyle: React.CSSProperties = {
  display: "grid",
  gap: "10px",
  marginTop: "14px",
  padding: "14px",
  borderRadius: "14px",
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(232,190,88,0.35)",
};

const secondaryButtonStyle: React.CSSProperties = {
  minHeight: "40px",
  borderRadius: "10px",
  border: "1px solid rgba(232,190,88,0.35)",
  background: "rgba(255,255,255,0.06)",
  color: "inherit",
  padding: "8px 12px",
  cursor: "pointer",
};

export default function UserWalletButton() {
  const [open, setOpen] = useState(false);

  const [balance, setBalance] = useState<number | null>(null);
  const [telebirrNumber, setTelebirrNumber] = useState("");
  const [telebirrCopied, setTelebirrCopied] = useState(false);
  const [paymentSettings, setPaymentSettings] =
    useState<WalletPaymentSettings | null>(null);

  const [amount, setAmount] = useState("");

  /* numbers the user is holding (reserved, not yet paid) */
  const [held, setHeld] = useState<{
    count: number;
    total: number;
    fee: number | null;
  } | null>(null);
  const [reference, setReference] = useState("");
  const [senderName, setSenderName] = useState("");

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawTelebirr, setWithdrawTelebirr] = useState("");

  const [loading, setLoading] = useState(false);
  const [depositing, setDepositing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<WalletHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [historyTab, setHistoryTab] =
    useState<HistoryTab>("transactions");
  const [walletActionTab, setWalletActionTab] =
    useState<WalletActionTab>("deposit");

  async function loadWallet() {
    setLoading(true);
    setError(null);

    try {
      const [walletResponse, settingsResponse] = await Promise.all([
        getWallet(),
        getPaymentSettings(),
      ]);

      setBalance(walletResponse.wallet.balance);

      const settings =
        settingsResponse.settings as WalletPaymentSettings;

      setTelebirrNumber(settings.telebirrNumber);
      setPaymentSettings(settings);

      /*
       * Work out how much the held numbers cost, so the
       * user knows the exact amount to send. A failure
       * here only hides the hint.
       */
      try {
        const [entriesResponse, drawsResponse] =
          await Promise.all([getMyEntries(), getDraws()]);

        const nowMs = Date.now();
        const feeByDraw = new Map<string, number>();

        drawsResponse.draws.forEach((draw) => {
          if (draw.status === "open") {
            feeByDraw.set(draw.id, Number(draw.entryFee));
          }
        });

        const fees: number[] = [];

        entriesResponse.entries.forEach((entry) => {
          if (
            entry.status === "reserved" &&
            (!entry.reservedUntil ||
              new Date(entry.reservedUntil).getTime() > nowMs)
          ) {
            const fee = feeByDraw.get(entry.drawId);

            if (fee !== undefined && Number.isFinite(fee)) {
              fees.push(fee);
            }
          }
        });

        setHeld(
          fees.length > 0
            ? {
                count: fees.length,
                total: fees.reduce((sum, fee) => sum + fee, 0),
                fee: fees.every((fee) => fee === fees[0])
                  ? fees[0]
                  : null,
              }
            : null,
        );
      } catch {
        setHeld(null);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "የዋሌት መረጃ መጫን አልተቻለም።",
      );
    } finally {
      setLoading(false);
    }

    await loadHistory();
  }

  async function copyTelebirrNumber() {
    if (!telebirrNumber) {
      setError("የTelebirr ቁጥር አልተገኘም።");
      return;
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(telebirrNumber);
      } else {
        const textArea = document.createElement("textarea");

        textArea.value = telebirrNumber;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";

        document.body.appendChild(textArea);
        textArea.select();

        const copied = document.execCommand("copy");

        textArea.remove();

        if (!copied) {
          throw new Error("copy failed");
        }
      }

      setError(null);
      setTelebirrCopied(true);
      window.setTimeout(() => setTelebirrCopied(false), 1800);
      setMessage("✓ Telebirr ቁጥሩ ተኮፒ ተደርጓል።");
    } catch {
      setError(
        "ኮፒ ማድረግ አልተቻለም፤ ቁጥሩን በእጅ ይቅዱ።",
      );
    }
  }

  async function loadHistory() {
    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const response = await getWalletHistory();
      setHistory(response.history);
    } catch (loadError) {
      setHistoryError(
        loadError instanceof Error
          ? loadError.message
          : "የግብይት ታሪክ መጫን አልተቻለም።",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      void loadWallet();
    }
  }, [open]);

  async function handleDeposit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const numericAmount = Number(amount);
    const trimmedReference = reference.trim();

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("ትክክለኛ የሚጨምሩትን የብር መጠን ያስገቡ።");
      return;
    }

    if (!trimmedReference) {
      setError("የTelebirr ደረሰኝ ቁጥር (የግብይት ቁጥር) ያስገቡ።");
      return;
    }

    if (senderName.trim().length < 2) {
      setError("ክፍያውን የላኩበትን ስም (በTelebirr እንደሚታየው) ያስገቡ።");
      return;
    }

    setDepositing(true);
    setError(null);
    setMessage(null);

    try {
      await createWalletDeposit(
        numericAmount,
        trimmedReference,
        senderName.trim() || undefined,
      );

      setReference("");
      setSenderName("");
      setAmount("");

      setMessage(
        "✓ የብር መጨመር ጥያቄዎ ተልኳል። አስተዳዳሪው ካረጋገጠ በኋላ ዋሌትዎ ይጨምራል።",
      );

      await loadWallet();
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

  async function handleWithdraw(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const numericAmount = Number(withdrawAmount);
    const number = withdrawTelebirr.trim();

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("ትክክለኛ የሚያወጡትን የብር መጠን ያስገቡ።");
      return;
    }

    if (balance !== null && numericAmount > balance) {
      setError(
        "በዋሌት ውስጥ ካለው ብር በላይ ማውጣት አይችሉም።",
      );
      return;
    }

    if (!number) {
      setError("የሚቀበሉበት Telebirr ቁጥር ያስገቡ።");
      return;
    }

    setWithdrawing(true);
    setError(null);
    setMessage(null);

    try {
      await createWalletWithdrawal(numericAmount, number);

      setWithdrawAmount("");
      setWithdrawTelebirr("");

      setMessage(
        "✓ ብር የማውጣት ጥያቄዎ ተልኳል። አስተዳዳሪው ክፍያውን ካጠናቀቀ በኋላ ይረጋገጣል።",
      );

      await loadWallet();
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : "ብር ማውጣት አልተቻለም።",
      );
    } finally {
      setWithdrawing(false);
    }
  }

  function openWallet() {
    setOpen(true);
    setMessage(null);
    setError(null);
  }

  function closeWallet() {
    setOpen(false);
    setMessage(null);
    setError(null);
  }

  const transactions = history?.transactions ?? [];
  const deposits = history?.deposits ?? [];
  const withdrawals = history?.withdrawals ?? [];

  const serviceIsClosed =
    paymentSettings?.serviceEnabled === false ||
    paymentSettings?.isOpen === false;

  return (
    <>
      <button
        type="button"
        className="profile-button"
        aria-label="ዋሌት"
        onClick={openWallet}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "6px",
          whiteSpace: "nowrap",
          width: "auto",
          padding: "0 14px",
          borderRadius: "999px",
          fontWeight: 800,
        }}
      >
        <span aria-hidden="true">💰</span>
        <span>ዋሌት</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="የእኔ ዋሌት"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            background: "rgba(0,0,0,0.68)",
            padding:
              "12px 12px calc(12px + env(safe-area-inset-bottom))",
          }}
          onClick={closeWallet}
        >
          <section
            className="draw-card"
            style={{
              width: "100%",
              maxWidth: "560px",
              maxHeight: "92vh",
              overflowY: "auto",
              margin: 0,
              padding: "16px",
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div className="draw-info">
                <p className="eyebrow">Pink UP · WALLET</p>
                <h2 style={{ marginBottom: 0 }}>💰 የእኔ ዋሌት</h2>
              </div>

              <button
                type="button"
                className="profile-button"
                aria-label="ዋሌት ዝጋ"
                onClick={closeWallet}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                marginTop: "16px",
                padding: "20px",
                borderRadius: "16px",
                background:
                  "linear-gradient(135deg, rgba(232,190,88,0.22), rgba(20,64,45,0.08))",
                border: "1px solid rgba(232,190,88,0.40)",
              }}
            >
              <span
                style={{
                  display: "block",
                  fontSize: "12px",
                  opacity: 0.78,
                }}
              >
                አሁን ያለዎት ቀሪ ሂሳብ
              </span>

              <strong
                style={{
                  display: "block",
                  marginTop: "8px",
                  fontSize: "clamp(26px, 7vw, 36px)",
                  overflowWrap: "anywhere",
                }}
              >
                {loading ? "በመጫን ላይ..." : formatMoney(balance ?? 0)}
              </strong>

              <button
                type="button"
                style={{ ...secondaryButtonStyle, marginTop: "12px" }}
                disabled={loading || historyLoading}
                onClick={() => void loadWallet()}
              >
                ↻ መረጃ አድስ
              </button>
            </div>

            {/* Deposit / Withdraw service hours */}
            <div
              role="status"
              style={{
                marginTop: "14px",
                padding: "13px 14px",
                borderRadius: "12px",
                background: serviceIsClosed
                  ? "rgba(248,113,113,0.10)"
                  : "rgba(52,211,153,0.10)",
                border: `1px solid ${
                  serviceIsClosed
                    ? "rgba(248,113,113,0.35)"
                    : "rgba(232,190,88,0.40)"
                }`,
              }}
            >
              <strong style={{ display: "block", marginBottom: "5px" }}>
                ⏰ ብር የመጨመርና የማውጣት አገልግሎት ሰዓት
              </strong>

              <div style={{ lineHeight: 1.6 }}>
                በኢትዮጵያ ሰዓት{" "}
                <strong>
                  {formatEthiopianClock(
                    paymentSettings?.serviceOpenTime ?? "09:00",
                  )}
                  {" – "}
                  {formatEthiopianClock(
                    paymentSettings?.serviceCloseTime ?? "22:00",
                  )}
                </strong>{" "}
                ብቻ ይገኛሉ።
              </div>

              <div style={{ marginTop: "5px", fontWeight: 700 }}>
                {paymentSettings === null
                  ? "ሁኔታው በመጫን ላይ ነው..."
                  : serviceIsClosed
                    ? "🔴 አሁን ዝግ ነው"
                    : "🟢 አሁን ክፍት ነው"}
              </div>
            </div>

            <div
              role="tablist"
              aria-label="ብር መጨመርና ማውጣት"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "8px",
                marginTop: "14px",
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={walletActionTab === "deposit"}
                onClick={() => {
                  setWalletActionTab("deposit");
                  setError(null);
                  setMessage(null);
                }}
                style={{
                  ...secondaryButtonStyle,
                  minHeight: "46px",
                  background:
                    walletActionTab === "deposit"
                      ? "rgba(16,185,129,0.18)"
                      : "rgba(255,255,255,0.06)",
                  borderColor:
                    walletActionTab === "deposit"
                      ? "rgba(52,211,153,0.55)"
                      : "rgba(232,190,88,0.35)",
                  fontWeight: 700,
                }}
              >
                💳 ብር ጨምር
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={walletActionTab === "withdraw"}
                onClick={() => {
                  setWalletActionTab("withdraw");
                  setError(null);
                  setMessage(null);
                }}
                style={{
                  ...secondaryButtonStyle,
                  minHeight: "46px",
                  background:
                    walletActionTab === "withdraw"
                      ? "rgba(16,185,129,0.18)"
                      : "rgba(255,255,255,0.06)",
                  borderColor:
                    walletActionTab === "withdraw"
                      ? "rgba(52,211,153,0.55)"
                      : "rgba(232,190,88,0.35)",
                  fontWeight: 700,
                }}
              >
                💸 ብር አውጣ
              </button>
            </div>

            {walletActionTab === "deposit" && (
              <form onSubmit={handleDeposit} style={panelStyle}>
                <strong>💳 ዋሌት ላይ ገንዘብ ጨምር</strong>

                <p className="hero-description" style={{ margin: 0 }}>
                  በTelebirr ወደዚህ ቁጥር ገንዘብ ይላኩ፦
                </p>

                {/* Telebirr number and copy button */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                    padding: "10px",
                    borderRadius: "10px",
                    background: "rgba(16,185,129,0.10)",
                    border: "1px solid rgba(52,211,153,0.22)",
                  }}
                >
                  <strong
                    style={{
                      flex: "1 1 150px",
                      minWidth: 0,
                      fontSize: "17px",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {telebirrNumber || "Admin የTelebirr ቁጥር አላስገባም"}
                  </strong>

                  <button
                    type="button"
                    style={{ ...secondaryButtonStyle, minHeight: "38px" }}
                    disabled={!telebirrNumber}
                    onClick={() => void copyTelebirrNumber()}
                  >
                    {telebirrCopied ? "✅ ተቀድቷል" : "📋 ኮፒ"}
                  </button>
                </div>

                <p className="hero-description" style={{ margin: 0 }}>
                  ክፍያውን ከፈጸሙ በኋላ ከTelebirr የSMS መልዕክት ወይም ደረሰኝ ላይ «የግብይት ቁጥር» (Transaction No) ያስገቡ።
                  አስተዳዳሪው ካረጋገጠ በኋላ ቀሪ ሂሳብዎ ይጨምራል።
                </p>

                {held ? (
                  <div
                    style={{
                      padding: "10px",
                      borderRadius: "10px",
                      background: "rgba(232,190,88,0.12)",
                      border: "1px solid rgba(232,190,88,0.4)",
                      lineHeight: 1.7,
                      fontSize: "14px",
                    }}
                  >
                    🎟️ የያዟቸው ቁጥሮች፦{" "}
                    <strong>
                      {held.fee !== null
                        ? `${held.count} ቁጥር × ${held.fee.toLocaleString("en-US")} ብር = ${held.total.toLocaleString("en-US")} ብር`
                        : `${held.count} ቁጥር = ${held.total.toLocaleString("en-US")} ብር`}
                    </strong>
                    <br />
                    {balance !== null && balance >= held.total ? (
                      <span>
                        ✅ በዋሌትዎ ያለው ገንዘብ ለሁሉም ይበቃል፤ ተጨማሪ
                        መጨመር አያስፈልግም።
                      </span>
                    ) : (
                      <>
                        {(() => {
                          const needed = Math.max(
                            0,
                            held.total - (balance ?? 0),
                          );

                          return (
                            <>
                              👉 ሁሉንም ለመግዛት{" "}
                              <strong>
                                {needed.toLocaleString("en-US")} ብር
                              </strong>{" "}
                              በአንድ ጊዜ ያስገቡ።
                              <br />
                              <button
                                type="button"
                                style={{
                                  ...secondaryButtonStyle,
                                  minHeight: "36px",
                                  marginTop: "6px",
                                }}
                                onClick={() =>
                                  setAmount(String(needed))
                                }
                              >
                                {needed.toLocaleString("en-US")} ብር
                                አስገባ
                              </button>
                            </>
                          );
                        })()}
                      </>
                    )}
                  </div>
                ) : null}

                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="የሚጨምሩት መጠን (ብር)"
                  style={fieldStyle}
                />

                <input
                  type="text"
                  required
                  maxLength={200}
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="የTelebirr ደረሰኝ ቁጥር (የግብይት ቁጥር)"
                  style={fieldStyle}
                />

                <input
                  type="text"
                  required
                  maxLength={200}
                  value={senderName}
                  onChange={(event) => setSenderName(event.target.value)}
                  placeholder="ክፍያውን የላከው ሰው ስም (በTelebirr እንደሚታየው)"
                  style={fieldStyle}
                />

                <button
                  className="primary-button"
                  type="submit"
                  disabled={depositing}
                >
                  {depositing
                    ? "በመላክ ላይ..."
                    : "የብር መጨመር ጥያቄ ላክ"}
                </button>
              </form>
            )}

            {walletActionTab === "withdraw" && (
              <form onSubmit={handleWithdraw} style={panelStyle}>
                <strong>💸 ከዋሌት ገንዘብ አውጣ</strong>

                <p className="hero-description" style={{ margin: 0 }}>
                  የሚቀበሉበትን Telebirr ቁጥር ያስገቡ።
                  ጥያቄው Admin ዘንድ ይሄዳል፤ ክፍያው በእጅ ይፈጸማል።
                </p>

                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={withdrawAmount}
                  onChange={(event) => setWithdrawAmount(event.target.value)}
                  placeholder="የሚያወጡት መጠን (ብር)"
                  style={fieldStyle}
                />

                <input
                  type="text"
                  required
                  maxLength={100}
                  value={withdrawTelebirr}
                  onChange={(event) =>
                    setWithdrawTelebirr(event.target.value)
                  }
                  placeholder="የሚቀበሉበት Telebirr ቁጥር"
                  style={fieldStyle}
                />

                <button
                  className="primary-button"
                  type="submit"
                  disabled={withdrawing}
                >
                  {withdrawing
                    ? "በመላክ ላይ..."
                    : "💸 ብር አውጣ ጠይቅ"}
                </button>
              </form>
            )}

            <section style={{ ...panelStyle, gap: "12px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  flexWrap: "wrap",
                }}
              >
                <strong>📜 የግብይት ታሪክ</strong>

                <button
                  type="button"
                  style={secondaryButtonStyle}
                  disabled={historyLoading}
                  onClick={() => void loadHistory()}
                >
                  {historyLoading ? "በመጫን ላይ..." : "↻ ታሪክ አድስ"}
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: "6px",
                }}
              >
                {([
                  ["transactions", "ሁሉም"],
                  ["deposits", "ብር የጨመርኩባቸው"],
                  ["withdrawals", "ብር ያወጣሁባቸው"],
                ] as const).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={historyTab === tab}
                    onClick={() => setHistoryTab(tab)}
                    style={{
                      ...secondaryButtonStyle,
                      padding: "8px 4px",
                      fontSize: "12px",
                      background:
                        historyTab === tab
                          ? "rgba(16,185,129,0.18)"
                          : "rgba(255,255,255,0.06)",
                      borderColor:
                        historyTab === tab
                          ? "rgba(52,211,153,0.55)"
                          : "rgba(232,190,88,0.35)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {historyLoading && !history && (
                <p className="hero-description">
                  የግብይት ታሪክ በመጫን ላይ...
                </p>
              )}

              {historyError && (
                <div
                  role="alert"
                  style={{
                    padding: "10px",
                    borderRadius: "10px",
                    color: "#ffb3c2",
                    background: "rgba(248,113,113,0.08)",
                    overflowWrap: "anywhere",
                  }}
                >
                  {historyError}
                </div>
              )}

              {!historyLoading && !historyError && history && (
                <>
                  {historyTab === "transactions" &&
                    (transactions.length === 0 ? (
                      <p className="hero-description">
                        እስካሁን የግብይት ታሪክ የለም።
                      </p>
                    ) : (
                      transactions.map((item) => (
                        <article
                          key={item.id}
                          style={{
                            padding: "12px",
                            borderRadius: "12px",
                            border: "1px solid rgba(232,190,88,0.30)",
                            background: "rgba(255,255,255,0.06)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "10px",
                              alignItems: "flex-start",
                            }}
                          >
                            <strong style={{ overflowWrap: "anywhere" }}>
                              {item.description ||
                                item.type ||
                                "የዋሌት ግብይት"}
                            </strong>

                            <strong style={{ whiteSpace: "nowrap" }}>
                              {formatMoney(item.amount)}
                            </strong>
                          </div>

                          <p
                            className="hero-description"
                            style={{ margin: "6px 0 0", fontSize: "12px" }}
                          >
                            ቀሪ ሂሳብ፦ {formatMoney(item.balanceAfter)}
                          </p>

                          {item.reference && (
                            <p
                              className="hero-description"
                              style={{
                                margin: "4px 0 0",
                                fontSize: "12px",
                                overflowWrap: "anywhere",
                              }}
                            >
                              ማጣቀሻ፦ {item.reference}
                            </p>
                          )}

                          <p
                            className="hero-description"
                            style={{ margin: "4px 0 0", fontSize: "12px" }}
                          >
                            {formatDate(item.createdAt)}
                          </p>
                        </article>
                      )))
                    )}

                  {historyTab === "deposits" &&
                    (deposits.length === 0 ? (
                      <p className="hero-description">
                        ብር የጨመሩበት ታሪክ የለም።
                      </p>
                    ) : (
                      deposits.map((item) => (
                        <article
                          key={item.id}
                          style={{
                            padding: "12px",
                            borderRadius: "12px",
                            border: "1px solid rgba(232,190,88,0.30)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "10px",
                              alignItems: "center",
                            }}
                          >
                            <strong>
                              ብር መጨመር · {formatMoney(item.amount)}
                            </strong>

                            <span
                              style={{
                                color: statusColor(item.status),
                                fontSize: "12px",
                                fontWeight: 700,
                              }}
                            >
                              {statusLabel(item.status)}
                            </span>
                          </div>

                          <p
                            className="hero-description"
                            style={{
                              margin: "6px 0 0",
                              fontSize: "12px",
                              overflowWrap: "anywhere",
                            }}
                          >
                            የደረሰኝ ቁጥር፦ {item.transactionReference}
                          </p>

                          {item.rejectionReason && (
                            <p
                              style={{
                                margin: "6px 0 0",
                                color: "#ffb3c2",
                                fontSize: "12px",
                              }}
                            >
                              ምክንያት፦ {item.rejectionReason}
                            </p>
                          )}

                          <p
                            className="hero-description"
                            style={{ margin: "6px 0 0", fontSize: "12px" }}
                          >
                            {formatDate(item.createdAt)}
                          </p>
                        </article>
                      )))
                    )}

                  {historyTab === "withdrawals" &&
                    (withdrawals.length === 0 ? (
                      <p className="hero-description">
                        ብር ያወጡበት ታሪክ የለም።
                      </p>
                    ) : (
                      withdrawals.map((item) => (
                        <article
                          key={item.id}
                          style={{
                            padding: "12px",
                            borderRadius: "12px",
                            border: "1px solid rgba(232,190,88,0.30)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "10px",
                              alignItems: "center",
                            }}
                          >
                            <strong>
                              ብር ማውጣት · {formatMoney(item.amount)}
                            </strong>

                            <span
                              style={{
                                color: statusColor(item.status),
                                fontSize: "12px",
                                fontWeight: 700,
                              }}
                            >
                              {statusLabel(item.status)}
                            </span>
                          </div>

                          <p
                            className="hero-description"
                            style={{
                              margin: "6px 0 0",
                              fontSize: "12px",
                              overflowWrap: "anywhere",
                            }}
                          >
                            Telebirr፦ {item.telebirrNumber}
                          </p>

                          {item.paymentReference && (
                            <p
                              className="hero-description"
                              style={{
                                margin: "4px 0 0",
                                fontSize: "12px",
                                overflowWrap: "anywhere",
                              }}
                            >
                              የክፍያ ማጣቀሻ፦ {item.paymentReference}
                            </p>
                          )}

                          {item.rejectionReason && (
                            <p
                              style={{
                                margin: "6px 0 0",
                                color: "#ffb3c2",
                                fontSize: "12px",
                              }}
                            >
                              ምክንያት፦ {item.rejectionReason}
                            </p>
                          )}

                          <p
                            className="hero-description"
                            style={{ margin: "6px 0 0", fontSize: "12px" }}
                          >
                            {formatDate(item.createdAt)}
                          </p>
                        </article>
                      )))
                    )}
                </>
              )}
            </section>

            {message && (
              <div
                role="status"
                style={{
                  marginTop: "12px",
                  padding: "12px",
                  borderRadius: "12px",
                  background: "rgba(52,211,153,0.10)",
                  border: "1px solid rgba(52,211,153,0.25)",
                }}
              >
                {message}
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  marginTop: "12px",
                  padding: "12px",
                  borderRadius: "12px",
                  background: "rgba(255,80,80,0.10)",
                  border: "1px solid rgba(255,80,80,0.25)",
                  color: "#ffb3c2",
                  overflowWrap: "anywhere",
                }}
              >
                {error}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
