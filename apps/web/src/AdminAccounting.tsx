import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  createExpense,
  deleteExpense,
  getAccounting,
  getExpenses,
  type AccountingResponse,
  type Expense,
  type ExpenseCategory,
} from "./admin-accounting-api";

const CATEGORY_LABELS: Record<string, string> = {
  goods: "🛍️ ዕቃ ግዢ",
  transport: "🚚 መጓጓዣ",
  ads: "📣 ማስታወቂያ",
  fees: "🏦 የባንክ/አገልግሎት ክፍያ",
  other: "📦 ሌላ",
};

const CATEGORY_KEYS = Object.keys(
  CATEGORY_LABELS,
) as ExpenseCategory[];

const STATUS_LABELS: Record<string, string> = {
  open: "ክፍት",
  full: "ሙሉ",
  closed: "ተዘግቷል",
  drawing: "በመውጣት ላይ",
  completed: "ተጠናቋል",
  cancelled: "ተሰርዟል",
};

function money(value: number): string {
  return `${value.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })} ብር`;
}

function categoryLabel(key: string): string {
  return CATEGORY_LABELS[key] ?? key;
}

function toTsv(rows: Array<Array<string | number>>): string {
  return rows
    .map((row) =>
      row
        .map((cell) =>
          String(cell).replace(/[\t\r\n]+/g, " "),
        )
        .join("\t"),
    )
    .join("\n");
}

export default function AdminAccounting() {
  const [data, setData] = useState<AccountingResponse | null>(
    null,
  );
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [category, setCategory] =
    useState<ExpenseCategory>("goods");
  const [amount, setAmount] = useState("");
  const [drawId, setDrawId] = useState("");
  const [spentOn, setSpentOn] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [accounting, expenseList] = await Promise.all([
        getAccounting(),
        getExpenses(),
      ]);

      setData(accounting);
      setExpenses(expenseList.expenses);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "መረጃውን መጫን አልተቻለም።",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = Number(amount);

    if (!Number.isFinite(value) || value <= 0) {
      setError("ትክክለኛ የገንዘብ መጠን ያስገቡ።");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      await createExpense({
        category,
        amount: value,
        note: note.trim(),
        drawId: drawId || null,
        spentOn: spentOn || null,
      });

      setAmount("");
      setNote("");
      setNotice("✓ ወጪው ተመዝግቧል።");
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "ወጪውን ማስገባት አልተቻለም።",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(expense: Expense) {
    const ok = window.confirm(
      `ይህን ወጪ ልሰርዘው? ${categoryLabel(expense.category)} — ${money(expense.amount)}`,
    );

    if (!ok) {
      return;
    }

    setError(null);
    setNotice(null);

    try {
      await deleteExpense(expense.id);
      setNotice("ወጪው ተሰርዟል።");
      await load();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "ወጪውን ማጥፋት አልተቻለም።",
      );
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(
        `📋 ${label} ተቀድቷል። Google Sheets ውስጥ ይለጥፉት (Paste)።`,
      );
    } catch {
      setError("መቅዳት አልተቻለም።");
    }
  }

  function copyDraws() {
    if (!data) {
      return;
    }

    copyText(
      toTsv([
        [
          "ዕጣ",
          "ሁኔታ",
          "የቲኬት ዋጋ",
          "የተሸጡ",
          "ገቢ",
          "የገንዘብ ሽልማት",
          "ወጪ",
          "ውጤት",
        ],
        ...data.draws.map((draw) => [
          draw.name,
          STATUS_LABELS[draw.status] ?? draw.status,
          draw.entryFee,
          draw.paidCount,
          draw.revenue,
          draw.cashPrizes,
          draw.expenses,
          draw.net,
        ]),
      ]),
      "የዕጣ ሂሳብ",
    ).catch(() => undefined);
  }

  function copyExpenses() {
    copyText(
      toTsv([
        ["ቀን", "ዓይነት", "መጠን", "ዕጣ", "ማስታወሻ"],
        ...expenses.map((expense) => [
          expense.spentOn,
          categoryLabel(expense.category),
          expense.amount,
          expense.drawName ?? "",
          expense.note,
        ]),
      ]),
      "የወጪ ዝርዝር",
    ).catch(() => undefined);
  }

  const summary = data?.summary;

  return (
    <section className="acc">
      <style>
        {`
          .acc {
            max-width: 900px;
            margin: 0 auto;
            padding: 16px;
            color: #f4f7fb;
          }
          .acc h2 { margin: 0 0 4px; font-size: 20px; }
          .acc h3 { margin: 22px 0 10px; font-size: 16px; }
          .acc p.sub { margin: 0 0 14px; color: #8b97a5; font-size: 13px; line-height: 1.5; }
          .acc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
          .acc-card { padding: 12px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .acc-card span { display: block; color: #8b97a5; font-size: 12px; }
          .acc-card strong { display: block; margin-top: 4px; font-size: 18px; word-break: break-word; }
          .acc-card.good strong { color: #5fd69a; }
          .acc-card.bad strong { color: #ff8da1; }
          .acc-row { padding: 12px; margin-bottom: 8px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .acc-row-top { display: flex; justify-content: space-between; gap: 10px; }
          .acc-row small { color: #8b97a5; }
          .acc-lines { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; margin-top: 8px; font-size: 13px; }
          .acc-lines div { display: flex; justify-content: space-between; gap: 8px; }
          .acc form { display: grid; gap: 10px; padding: 14px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .acc input, .acc select { width: 100%; min-height: 44px; padding: 10px; border: 1px solid #293442; border-radius: 10px; background: #0b0f14; color: #f4f7fb; font: inherit; font-size: 16px; }
          .acc button { min-height: 44px; padding: 8px 14px; border: 1px solid #3a4658; border-radius: 10px; background: #1a2330; color: #f4f7fb; font: inherit; font-weight: 700; cursor: pointer; }
          .acc button.primary { border: 0; background: #e8be58; color: #10261b; }
          .acc button:disabled { opacity: 0.5; cursor: not-allowed; }
          .acc button.small { min-height: 34px; padding: 4px 10px; font-size: 12px; }
          .acc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
          .acc-msg { margin: 10px 0; padding: 10px; border-radius: 10px; font-size: 14px; font-weight: 700; }
          .acc-msg.ok { background: rgba(31,184,102,0.14); color: #7ae8ae; }
          .acc-msg.bad { background: rgba(255,107,138,0.14); color: #ffb3c2; }
          @media (max-width: 420px) { .acc-lines { grid-template-columns: 1fr; } }
        `}
      </style>

      <h2>📊 የሂሳብ አያያዝ</h2>
      <p className="sub">
        ገቢው እና የገንዘብ ሽልማቱ በራሱ ይሰላሉ። የዕቃ ግዢ፣ የመጓጓዣ እና ሌሎች
        ወጪዎችን እዚህ ያስገቡ።
      </p>

      <div className="acc-actions" style={{ marginTop: 0 }}>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? "በመጫን ላይ..." : "🔄 አድስ"}
        </button>
      </div>

      {notice && <div className="acc-msg ok">{notice}</div>}
      {error && (
        <div className="acc-msg bad" role="alert">
          {error}
        </div>
      )}

      {summary && (
        <>
          <h3>ጠቅላላ ማጠቃለያ</h3>

          <div className="acc-grid">
            <div className="acc-card">
              <span>🎟️ የተሸጡ ቲኬቶች</span>
              <strong>{summary.paidTickets}</strong>
            </div>
            <div className="acc-card">
              <span>💵 ጠቅላላ ገቢ</span>
              <strong>{money(summary.totalRevenue)}</strong>
            </div>
            <div className="acc-card">
              <span>🏆 የገንዘብ ሽልማት</span>
              <strong>{money(summary.totalCashPrizes)}</strong>
            </div>
            <div className="acc-card">
              <span>🧾 ጠቅላላ ወጪ</span>
              <strong>{money(summary.totalExpenses)}</strong>
            </div>
            <div
              className={
                summary.netResult >= 0
                  ? "acc-card good"
                  : "acc-card bad"
              }
              style={{ gridColumn: "1 / -1" }}
            >
              <span>
                {summary.netResult >= 0 ? "✅ ትርፍ" : "⚠️ ኪሳራ"}{" "}
                (ገቢ − ሽልማት − ወጪ)
              </span>
              <strong>{money(summary.netResult)}</strong>
            </div>
          </div>

          <h3>Wallet</h3>

          <div className="acc-grid">
            <div className="acc-card">
              <span>👛 የተጠቃሚዎች Wallet ቀሪ (የእነሱ ገንዘብ)</span>
              <strong>{money(summary.walletBalance)}</strong>
            </div>
            <div className="acc-card">
              <span>⏳ ያልተረጋገጠ Deposit</span>
              <strong>{money(summary.pendingDeposits)}</strong>
            </div>
            <div className="acc-card">
              <span>✅ የተረጋገጠ Deposit (ጠቅላላ)</span>
              <strong>{money(summary.approvedDeposits)}</strong>
            </div>
            <div className="acc-card">
              <span>💸 የተከፈለ ወጪ ገንዘብ (Withdraw)</span>
              <strong>{money(summary.paidWithdrawals)}</strong>
            </div>
          </div>
        </>
      )}

      {data && (
        <>
          <h3>በዕጣ</h3>

          {data.draws.length === 0 ? (
            <p className="sub">ገና ዕጣ የለም።</p>
          ) : (
            data.draws.map((draw) => (
              <div className="acc-row" key={draw.id}>
                <div className="acc-row-top">
                  <strong>{draw.name}</strong>
                  <small>
                    {STATUS_LABELS[draw.status] ?? draw.status}
                  </small>
                </div>

                <div className="acc-lines">
                  <div>
                    <span>ተሽጧል</span>
                    <b>
                      {draw.paidCount}/{draw.totalNumbers}
                    </b>
                  </div>
                  <div>
                    <span>ገቢ</span>
                    <b>{money(draw.revenue)}</b>
                  </div>
                  <div>
                    <span>ሽልማት</span>
                    <b>{money(draw.cashPrizes)}</b>
                  </div>
                  <div>
                    <span>ወጪ</span>
                    <b>{money(draw.expenses)}</b>
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <span>ውጤት</span>
                    <b
                      style={{
                        color:
                          draw.net >= 0 ? "#5fd69a" : "#ff8da1",
                      }}
                    >
                      {money(draw.net)}
                    </b>
                  </div>
                </div>
              </div>
            ))
          )}

          <div className="acc-actions">
            <button type="button" onClick={copyDraws}>
              📋 ለGoogle Sheets ቅዳ
            </button>
          </div>

          <h3>ወጪዎች በዓይነት</h3>

          {data.expensesByCategory.length === 0 ? (
            <p className="sub">ገና ወጪ አልገባም።</p>
          ) : (
            <div className="acc-grid">
              {data.expensesByCategory.map((item) => (
                <div className="acc-card" key={item.category}>
                  <span>{categoryLabel(item.category)}</span>
                  <strong>{money(item.total)}</strong>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <h3>➕ አዲስ ወጪ አስገባ</h3>

      <form onSubmit={handleAdd}>
        <select
          value={category}
          onChange={(event) =>
            setCategory(event.target.value as ExpenseCategory)
          }
        >
          {CATEGORY_KEYS.map((key) => (
            <option key={key} value={key}>
              {CATEGORY_LABELS[key]}
            </option>
          ))}
        </select>

        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          placeholder="መጠን (ብር)"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
        />

        <select
          value={drawId}
          onChange={(event) => setDrawId(event.target.value)}
        >
          <option value="">ለሁሉም (የተወሰነ ዕጣ የለውም)</option>
          {data?.draws.map((draw) => (
            <option key={draw.id} value={draw.id}>
              {draw.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={spentOn}
          onChange={(event) => setSpentOn(event.target.value)}
        />

        <input
          type="text"
          placeholder="ማስታወሻ (ለምሳሌ፦ HOMSUN ማብሰያ)"
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        <button type="submit" className="primary" disabled={saving}>
          {saving ? "በማስገባት ላይ..." : "ወጪውን መዝግብ"}
        </button>
      </form>

      <h3>የወጪ ዝርዝር</h3>

      {expenses.length === 0 ? (
        <p className="sub">ገና ወጪ አልገባም።</p>
      ) : (
        <>
          {expenses.map((expense) => (
            <div className="acc-row" key={expense.id}>
              <div className="acc-row-top">
                <strong>{categoryLabel(expense.category)}</strong>
                <strong>{money(expense.amount)}</strong>
              </div>

              <small>
                {expense.spentOn}
                {expense.drawName ? ` · ${expense.drawName}` : ""}
                {expense.note ? ` · ${expense.note}` : ""}
              </small>

              <div className="acc-actions">
                <button
                  type="button"
                  className="small"
                  onClick={() => void handleDelete(expense)}
                >
                  🗑️ ሰርዝ
                </button>
              </div>
            </div>
          ))}

          <div className="acc-actions">
            <button type="button" onClick={copyExpenses}>
              📋 ለGoogle Sheets ቅዳ
            </button>
          </div>
        </>
      )}
    </section>
  );
}
