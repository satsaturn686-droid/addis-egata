import { useCallback, useEffect, useState } from "react";
import {
  getBotStats,
  getBroadcastHistory,
  sendBroadcast,
  type BotStatsResponse,
  type BroadcastItem,
} from "./admin-broadcast-api";

const STATUS_LABELS: Record<string, string> = {
  sending: "⏳ በመላክ ላይ",
  done: "✅ ተጠናቋል",
  failed: "⚠️ አልተሳካም",
};

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-GB", {
    timeZone: "Africa/Addis_Ababa",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminBroadcast() {
  const [data, setData] = useState<BotStatsResponse | null>(null);
  const [history, setHistory] = useState<BroadcastItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [mode, setMode] = useState<"text" | "poll">("text");
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);

  const load = useCallback(async () => {
    setError(null);

    try {
      const [stats, list] = await Promise.all([
        getBotStats(),
        getBroadcastHistory(),
      ]);

      setData(stats);
      setHistory(list.broadcasts);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "መረጃውን መጫን አልተቻለም።",
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasRunning = history.some(
    (item) => item.status === "sending",
  );

  useEffect(() => {
    if (!hasRunning) {
      return;
    }

    const timer = window.setInterval(() => {
      void getBroadcastHistory()
        .then((list) => setHistory(list.broadcasts))
        .catch(() => undefined);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [hasRunning]);

  function cleanOptions(): string[] {
    return options.map((item) => item.trim()).filter(Boolean);
  }

  async function handleSend(testOnly: boolean) {
    setError(null);
    setNotice(null);

    const recipients = data?.stats.recipients ?? 0;

    if (mode === "text" && !text.trim()) {
      setError("መልዕክት ይጻፉ።");
      return;
    }

    if (mode === "poll") {
      if (!question.trim()) {
        setError("የPoll ጥያቄ ይጻፉ።");
        return;
      }

      if (cleanOptions().length < 2) {
        setError("ቢያንስ 2 አማራጮች ያስፈልጋሉ።");
        return;
      }
    }

    if (!testOnly) {
      const ok = window.confirm(
        `ይህን መልዕክት ለ${recipients} ሰዎች ልላክ? ከተላከ በኋላ ማስቆም አይቻልም።`,
      );

      if (!ok) {
        return;
      }
    }

    setSending(true);

    try {
      const result =
        mode === "text"
          ? await sendBroadcast({
              kind: "text",
              text: text.trim(),
              testOnly,
            })
          : await sendBroadcast({
              kind: "poll",
              question: question.trim(),
              options: cleanOptions(),
              testOnly,
            });

      setNotice(
        testOnly
          ? "✓ ሙከራው ወደ እርስዎ Telegram ተልኳል።"
          : `✓ መላክ ተጀምሯል (${result.total} ሰዎች)። ከታች ሁኔታውን ይመልከቱ።`,
      );

      if (!testOnly) {
        setText("");
        setQuestion("");
        setOptions(["", ""]);
      }

      await load();
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "መላክ አልተቻለም።",
      );
    } finally {
      setSending(false);
    }
  }

  const maxBar = Math.max(
    1,
    ...(data?.days.map((day) => Math.max(day.starts, day.newUsers)) ??
      [1]),
  );

  return (
    <section className="bot">
      <style>
        {`
          .bot { max-width: 900px; margin: 0 auto; padding: 16px; color: #f4f7fb; }
          .bot h2 { margin: 0 0 4px; font-size: 20px; }
          .bot h3 { margin: 22px 0 10px; font-size: 16px; }
          .bot p.sub { margin: 0 0 14px; color: #8b97a5; font-size: 13px; line-height: 1.5; }
          .bot-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
          .bot-card { padding: 12px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .bot-card span { display: block; color: #8b97a5; font-size: 12px; }
          .bot-card strong { display: block; margin-top: 4px; font-size: 20px; }
          .bot-days { padding: 12px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .bot-day { display: grid; grid-template-columns: 62px 1fr 56px; align-items: center; gap: 8px; margin: 5px 0; font-size: 12px; color: #aeb9c5; }
          .bot-bar { height: 8px; border-radius: 99px; background: #e8be58; min-width: 2px; }
          .bot-bar.users { background: #5fd69a; margin-top: 3px; }
          .bot-legend { display: flex; gap: 14px; margin-bottom: 8px; font-size: 12px; color: #8b97a5; }
          .bot form, .bot-box { display: grid; gap: 10px; padding: 14px; border: 1px solid #293442; border-radius: 12px; background: #111720; }
          .bot input, .bot textarea { width: 100%; padding: 10px; border: 1px solid #293442; border-radius: 10px; background: #0b0f14; color: #f4f7fb; font: inherit; font-size: 16px; box-sizing: border-box; }
          .bot textarea { min-height: 130px; resize: vertical; }
          .bot button { min-height: 44px; padding: 8px 14px; border: 1px solid #3a4658; border-radius: 10px; background: #1a2330; color: #f4f7fb; font: inherit; font-weight: 700; cursor: pointer; }
          .bot button.primary { border: 0; background: #e8be58; color: #10261b; }
          .bot button.active { background: #e7edf5; color: #0b0f14; }
          .bot button:disabled { opacity: 0.5; cursor: not-allowed; }
          .bot-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
          .bot-msg { margin: 10px 0; padding: 10px; border-radius: 10px; font-size: 14px; font-weight: 700; }
          .bot-msg.ok { background: rgba(31,184,102,0.14); color: #7ae8ae; }
          .bot-msg.bad { background: rgba(255,107,138,0.14); color: #ffb3c2; }
          .bot-hist { padding: 12px; margin-bottom: 8px; border: 1px solid #293442; border-radius: 12px; background: #111720; font-size: 13px; }
          .bot-hist small { color: #8b97a5; }
        `}
      </style>

      <h2>📢 ቦት — ስታቲስቲክስና ማስታወቂያ</h2>
      <p className="sub">
        ቦቱን የጀመሩ እና አፑን የተጠቀሙ ሰዎችን ማየት፣ ለእነሱ ጽሑፍ ወይም Poll
        መላክ ይችላሉ።
      </p>

      <button type="button" onClick={() => void load()}>
        🔄 አድስ
      </button>

      {notice && <div className="bot-msg ok">{notice}</div>}
      {error && (
        <div className="bot-msg bad" role="alert">
          {error}
        </div>
      )}

      {data && (
        <>
          <h3>📊 ተጠቃሚዎች</h3>

          <div className="bot-grid">
            <div className="bot-card">
              <span>👥 ጠቅላላ ተጠቃሚዎች</span>
              <strong>{data.stats.totalUsers}</strong>
            </div>
            <div className="bot-card">
              <span>📨 መልዕክት የሚደርሳቸው</span>
              <strong>{data.stats.recipients}</strong>
            </div>
            <div className="bot-card">
              <span>▶️ ዛሬ ቦቱን የጀመሩ</span>
              <strong>{data.stats.todayStarts}</strong>
            </div>
            <div className="bot-card">
              <span>🆕 ዛሬ አዲስ ተመዝጋቢ</span>
              <strong>{data.stats.todayNewUsers}</strong>
            </div>
            <div className="bot-card">
              <span>🤖 ቦቱን የጀመሩ (ሁሉም ጊዜ)</span>
              <strong>{data.stats.botStarters}</strong>
            </div>
            <div className="bot-card">
              <span>✈️ በTelegram የገቡ</span>
              <strong>{data.stats.telegramUsers}</strong>
            </div>
          </div>

          <h3>ያለፉት 14 ቀናት</h3>

          <div className="bot-days">
            <div className="bot-legend">
              <span>🟡 ቦቱን የጀመሩ</span>
              <span>🟢 አዲስ ተመዝጋቢ</span>
            </div>

            {data.days.map((day) => (
              <div className="bot-day" key={day.day}>
                <span>{day.day.slice(5)}</span>
                <div>
                  <div
                    className="bot-bar"
                    style={{
                      width: `${(day.starts / maxBar) * 100}%`,
                    }}
                  />
                  <div
                    className="bot-bar users"
                    style={{
                      width: `${(day.newUsers / maxBar) * 100}%`,
                    }}
                  />
                </div>
                <span>
                  {day.starts} / {day.newUsers}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <h3>✍️ አዲስ መልዕክት</h3>

      <div className="bot-box">
        <div className="bot-row">
          <button
            type="button"
            className={mode === "text" ? "active" : ""}
            onClick={() => setMode("text")}
          >
            💬 ጽሑፍ
          </button>
          <button
            type="button"
            className={mode === "poll" ? "active" : ""}
            onClick={() => setMode("poll")}
          >
            📊 Poll
          </button>
        </div>

        {mode === "text" ? (
          <textarea
            placeholder="ለተሳታፊዎች የሚላክ መልዕክት ይጻፉ..."
            maxLength={3500}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        ) : (
          <>
            <input
              type="text"
              placeholder="የPoll ጥያቄ"
              maxLength={300}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
            />

            {options.map((option, index) => (
              <input
                key={index}
                type="text"
                placeholder={`አማራጭ ${index + 1}`}
                maxLength={100}
                value={option}
                onChange={(event) =>
                  setOptions((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? event.target.value
                        : item,
                    ),
                  )
                }
              />
            ))}

            {options.length < 10 && (
              <button
                type="button"
                onClick={() =>
                  setOptions((current) => [...current, ""])
                }
              >
                ➕ አማራጭ ጨምር
              </button>
            )}
          </>
        )}

        <div className="bot-row">
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSend(true)}
          >
            🧪 ለራሴ ብቻ ላክ (ሙከራ)
          </button>

          <button
            type="button"
            className="primary"
            disabled={sending || hasRunning}
            onClick={() => void handleSend(false)}
          >
            {sending ? "በመላክ ላይ..." : "📤 ለሁሉም ላክ"}
          </button>
        </div>

        <p className="sub" style={{ margin: 0 }}>
          ሙከራው ወደ እርስዎ ብቻ ይሄዳል (ቦቱን አስቀድመው Start ያድርጉ)።
          «ለሁሉም ላክ» ከተነካ ማስቆም አይቻልም።
        </p>
      </div>

      <h3>የተላኩ መልዕክቶች</h3>

      {history.length === 0 ? (
        <p className="sub">ገና ምንም አልተላከም።</p>
      ) : (
        history.map((item) => (
          <div className="bot-hist" key={item.id}>
            <div>
              <strong>
                {item.kind === "poll" ? "📊" : "💬"}{" "}
                {item.message.length > 80
                  ? `${item.message.slice(0, 80)}…`
                  : item.message}
              </strong>
            </div>
            <small>
              {formatDate(item.createdAt)}
              {item.testOnly ? " · ሙከራ" : ""} ·{" "}
              {STATUS_LABELS[item.status] ?? item.status} · ✓{" "}
              {item.sent}/{item.total}
              {item.failed > 0 ? ` · ✗ ${item.failed}` : ""}
            </small>
          </div>
        ))
      )}
    </section>
  );
}
