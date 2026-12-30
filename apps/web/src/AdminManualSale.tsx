import { useCallback, useEffect, useState } from "react";

import type { Draw } from "./api";
import {
  getAdminDrawNumbers,
  getAdminOpenDraws,
  type AdminDrawNumbersResponse,
} from "./admin-draw-manage-api";
import {
  getManualWinnersRequest,
  registerManualSaleRequest,
  type ManualSaleResult,
  type ManualWinner,
} from "./admin-manual-sale-api";

const MAX_PER_SALE = 20;

const card: React.CSSProperties = {
  background: "#111720",
  border: "1px solid #293442",
  borderRadius: 12,
  padding: 14,
  marginBottom: 12,
};

const input: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 44,
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #293442",
  background: "#0b0f14",
  color: "#f4f7fb",
  font: "inherit",
  fontSize: 15,
  marginBottom: 10,
};

const label: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  color: "#aeb9c5",
  marginBottom: 4,
  fontWeight: 700,
};

export default function AdminManualSale() {
  const [draws, setDraws] = useState<Draw[]>([]);
  const [drawId, setDrawId] = useState("");
  const [data, setData] = useState<AdminDrawNumbersResponse | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ManualSaleResult | null>(null);
  const [winners, setWinners] = useState<ManualWinner[]>([]);

  const loadNumbers = useCallback(async (id: string) => {
    if (!id) {
      setData(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await getAdminDrawNumbers(id);
      setData(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ቁጥሮችን መጫን አልተቻለም።",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    getAdminOpenDraws()
      .then((response) => {
        if (!active) {
          return;
        }

        const open = response.draws.filter(
          (draw) => draw.status === "open",
        );

        setDraws(open);

        if (open.length > 0) {
          setDrawId(open[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "ዕጣዎችን መጫን አልተቻለም።",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    getManualWinnersRequest()
      .then((list) => {
        if (active) {
          setWinners(list);
        }
      })
      .catch(() => {
        /* the winners list is optional; ignore load errors */
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSelected([]);
    void loadNumbers(drawId);
  }, [drawId, loadNumbers]);

  function toggle(number: number) {
    setDone(null);
    setSelected((current) => {
      if (current.includes(number)) {
        return current.filter((value) => value !== number);
      }

      if (current.length >= MAX_PER_SALE) {
        return current;
      }

      return [...current, number].sort((a, b) => a - b);
    });
  }

  const fee = data?.draw.entryFee ?? 0;
  const total = fee * selected.length;
  const canSave =
    !saving && drawId !== "" && name.trim().length >= 2 && selected.length > 0;

  async function save() {
    if (!canSave) {
      return;
    }

    const ok = window.confirm(
      `${name.trim()} — ቁጥር ${selected.join(", ")} — ጠቅላላ ${total} ብር\n\nይህን ሰው አስመዝግበው ቴሌብር መቀበልዎን አረጋግጠዋል?`,
    );

    if (!ok) {
      return;
    }

    setSaving(true);
    setError(null);
    setDone(null);

    try {
      const result = await registerManualSaleRequest({
        drawId,
        name: name.trim(),
        phone: phone.trim(),
        reference: reference.trim(),
        numbers: selected,
      });

      setDone(result);
      setSelected([]);
      setName("");
      setPhone("");
      setReference("");
      await loadNumbers(drawId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "መመዝገብ አልተቻለም።",
      );
      await loadNumbers(drawId);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      style={{
        width: "100%",
        maxWidth: 900,
        margin: "0 auto",
        padding: "14px 16px 40px",
        boxSizing: "border-box",
        color: "#f4f7fb",
      }}
    >
      <h2 style={{ fontSize: 18, margin: "0 0 6px" }}>🧾 ቁጥር መዝግብ</h2>
      <p style={{ margin: "0 0 14px", fontSize: 13, color: "#aeb9c5", lineHeight: 1.6 }}>
        ተሳታፊው ቀጥታ ለእርስዎ ቴሌብር ከላከ፣ ስሙንና የመረጠውን ቁጥር እዚህ ይመዝግቡ።
        ቁጥሩ ወዲያው እንደተከፈለ ይያዛል። ክፍያው እንደደረሰዎ በእርግጠኝነት ካረጋገጡ በኋላ ብቻ ይመዝግቡ።
      </p>

      {draws.length === 0 && !error ? (
        <div style={card}>ክፍት ዕጣ የለም።</div>
      ) : null}

      {error ? (
        <div
          style={{
            ...card,
            borderColor: "#7a2b35",
            background: "#2a1318",
            color: "#ffb4bd",
          }}
        >
          {error}
        </div>
      ) : null}

      {done ? (
        <div
          style={{
            ...card,
            borderColor: "#2f6b45",
            background: "#10231a",
            color: "#9fe3b8",
            lineHeight: 1.7,
          }}
        >
          ✅ ተመዝግቧል — {done.participantName}፣ ቁጥር {done.numbers.join(", ")}፣
          ጠቅላላ {done.totalAmount} ብር።
          {done.drawStatus === "full"
            ? " ሁሉም ቁጥሮች ተሸጠዋል፤ ዕጣው ለመውጣት ዝግጁ ነው።"
            : ""}
        </div>
      ) : null}

      {draws.length > 0 ? (
        <div style={card}>
          <label style={label}>ዕጣ</label>
          <select
            style={input}
            value={drawId}
            onChange={(event) => {
              setDone(null);
              setDrawId(event.target.value);
            }}
          >
            {draws.map((draw) => (
              <option key={draw.id} value={draw.id}>
                {draw.name} — {draw.entryFee} ብር
              </option>
            ))}
          </select>

          <label style={label}>
            ቁጥር ይምረጡ (ከፍተኛ {MAX_PER_SALE})
            {data
              ? ` · ነጻ ${data.summary.availableNumbers} ከ ${data.summary.totalNumbers}`
              : ""}
          </label>

          {loading ? (
            <div style={{ color: "#aeb9c5", padding: "8px 0" }}>በመጫን ላይ...</div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(46px, 1fr))",
                gap: 6,
                marginBottom: 12,
              }}
            >
              {(data?.numbers ?? []).map((item) => {
                const free = item.status === "available";
                const on = selected.includes(item.number);

                return (
                  <button
                    key={item.number}
                    type="button"
                    disabled={!free}
                    onClick={() => toggle(item.number)}
                    style={{
                      minHeight: 40,
                      borderRadius: 8,
                      border: on ? "2px solid #f5c542" : "1px solid #293442",
                      background: on
                        ? "#d6336c"
                        : free
                          ? "#0b0f14"
                          : "#1a1f27",
                      color: free ? "#f4f7fb" : "#4b5663",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: free ? "pointer" : "not-allowed",
                      textDecoration: free ? "none" : "line-through",
                    }}
                  >
                    {item.number}
                  </button>
                );
              })}
            </div>
          )}

          <label style={label}>የተሳታፊው ስም *</label>
          <input
            style={input}
            value={name}
            maxLength={60}
            placeholder="ለምሳሌ፦ አበበ ከበደ"
            onChange={(event) => setName(event.target.value)}
          />

          <label style={label}>ስልክ (አማራጭ)</label>
          <input
            style={input}
            value={phone}
            maxLength={20}
            inputMode="tel"
            placeholder="09..."
            onChange={(event) => setPhone(event.target.value)}
          />

          <label style={label}>የቴሌብር ደረሰኝ ቁጥር (አማራጭ)</label>
          <input
            style={input}
            value={reference}
            maxLength={40}
            placeholder="ለመዝገብ ብቻ"
            onChange={(event) => setReference(event.target.value)}
          />

          <div style={{ margin: "4px 0 12px", fontSize: 14, lineHeight: 1.7 }}>
            የተመረጡ፦ {selected.length > 0 ? selected.join(", ") : "—"}
            <br />
            ጠቅላላ፦ <strong>{total} ብር</strong>
          </div>

          <button
            type="button"
            disabled={!canSave}
            onClick={() => void save()}
            style={{
              width: "100%",
              minHeight: 48,
              borderRadius: 10,
              border: "none",
              background: canSave ? "#f5c542" : "#3a4350",
              color: canSave ? "#0b0f14" : "#7f8b98",
              fontWeight: 800,
              fontSize: 15,
              cursor: canSave ? "pointer" : "not-allowed",
            }}
          >
            {saving ? "በመመዝገብ ላይ..." : "✅ መዝግብ"}
          </button>
        </div>
      ) : null}

      <div style={{ ...card, marginTop: 16 }}>
        <h3 style={{ fontSize: 16, margin: "0 0 4px" }}>
          🏆 በእጅ የተመዘገቡ አሸናፊዎች
        </h3>
        <p style={{ margin: "0 0 10px", fontSize: 12, color: "#7f8b98", lineHeight: 1.6 }}>
          ይህ ዝርዝር ለአስተዳዳሪው ብቻ ነው። ስልክ ቁጥር በህዝብ ውጤት ላይ አይታይም። ሽልማቱን በእጅ ይላኩ።
        </p>

        {winners.length === 0 ? (
          <div style={{ color: "#aeb9c5", fontSize: 14 }}>
            እስካሁን በእጅ የተመዘገበ አሸናፊ የለም።
          </div>
        ) : (
          winners.map((winner) => (
            <div
              key={winner.winnerId}
              style={{
                borderTop: "1px solid #293442",
                padding: "10px 0",
                fontSize: 14,
                lineHeight: 1.7,
              }}
            >
              <strong>
                {winner.rank}ኛ · ቁጥር {winner.number}
              </strong>{" "}
              — {winner.prizeAmount > 0 ? `${winner.prizeAmount} ብር` : winner.prizeName ?? "ሽልማት"}
              <br />
              <span style={{ color: "#f5c542" }}>🧾 {winner.contact}</span>
              <br />
              <span style={{ color: "#7f8b98", fontSize: 12 }}>
                {winner.drawName}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
