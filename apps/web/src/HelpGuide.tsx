
import { useState } from "react";

const sections = [
  {
    icon: "💰",
    title: "1. Wallet መሙላት (Deposit)",
    content: [
      "በዕጣ ለመሳተፍ በWallet ውስጥ ከአንድ ቁጥር ዋጋ ጋር እኩል ወይም ከዚያ በላይ ቀሪ ሂሳብ ሊኖርዎት ይገባል።",
      "ከላይ ያለውን «💰 ዋሌት» ይክፈቱ፣ Deposit ይምረጡ፣ ገንዘቡን በTelebirr ወደተሰጠው ቁጥር ይላኩ። ከዚያ የገንዘቡን መጠን፣ የTelebirr የግብይት ቁጥር (Transaction Reference) እና የላኪውን ስም ያስገቡ። ሦስቱም ያስፈልጋሉ።",
      "ጥያቄዎ በአስተዳዳሪ እስኪረጋገጥ ገንዘቡ በWallet ላይ አይጨመርም። ማረጋገጫው በሥራ ሰዓት ውስጥ ይደረጋል፤ ከተረጋገጠ በኋላ ቀሪ ሂሳብዎ ይጨምራል። የያዙት ቁጥር ካለ ደግሞ ከWallet በራሱ ይገዛል።",
      "ጥያቄ ላክን ማለት ገንዘቡ ተረጋግጧል ማለት አይደለም። የግብይት ማስረጃዎን ይያዙ፤ ገንዘቡ በተገቢው ጊዜ ካልታየ ተመሳሳይ ክፍያ ደጋግመው ከመላክ ይልቅ ድጋፍ ይጠይቁ።",
    ],
  },
  {
    icon: "🔢",
    title: "2. ቁጥር መምረጥና መግዛት",
    content: [
      "መጀመሪያ መሳተፍ የሚፈልጉትን ዕጣ ይምረጡ (ዋና ገጽ ላይ «ቲኬት ግዛ»)። ከዚያ «🎯 ዕድለኛ ቁጥርዎን ይምረጡ» ን ነክተው ነፃ ቁጥር ይምረጡ፤ ወይም «⚡ ፈጣን ምርጫ» ን ከነኩ አፑ በዘፈቀደ ነፃ ቁጥር ይመርጥልዎታል። በሌላ ተሳታፊ የተያዘ ወይም የተገዛ ቁጥር ሊመረጥ አይችልም።",
      "በWallet ላይ በቂ ገንዘብ ካለ ቁጥር ሲነኩ የማረጋገጫ መስኮት ይወጣል፦ የቁጥሩ ዋጋ ከWallet እንደሚቀነስ ያሳያል። \"አዎ ክፈል\" ሲነኩ ቁጥሩ ወዲያው ይገዛል፤ \"ተው\" ካሉ ምንም አይቆረጥም።",
      "ቁጥሩ አንዴ ከተገዛ በኋላ ክፍያው አይመለስም። ከማረጋገጥዎ በፊት ቁጥሩንና ዋጋውን በደንብ ይመልከቱ።",
      "Wallet በቂ ካልሆነ ቁጥሩ ለ30 ደቂቃ ይያዛል። በዚህ ጊዜ ውስጥ በ3 ደረጃ (ዝርዝር፣ ክፍያ፣ ማረጋገጫ) Deposit ይላኩ። Deposit ከላኩ በኋላ ቁጥሩ ለ2 ሰዓት ይቆለፋል (ለገንዘብዎ መጠን የሚበቁ ቁጥሮች ብቻ)። አስተዳዳሪው Deposit ሲያረጋግጥ ቁጥሩ ከWallet በራሱ ይገዛል፤ በ«የእኔ ቲኬቶች» ውስጥ ያዩታል። ጊዜው ካለፈ ቁጥሩ እንደገና ነፃ ይሆናል፤ ብርዎ ግን Wallet ውስጥ ይቆያል።",
      "አንድ ሰው በአንድ ዕጣ ከአንድ በላይ ቁጥር መግዛት ይችላል። ብዙ ቁጥር ሲይዙ የማሸነፍ ዕድልዎ ይጨምራል፤ ዋስትና ግን የለም።",
    ],
  },
  {
    icon: "🎱",
    title: "3. ዕጣው እንዴት ይወጣል?",
    content: [
      "የዕጣውን ስም፣ ሽልማት፣ የአንድ ቁጥር ዋጋ፣ ጠቅላላ የቁጥር ብዛትና የአሸናፊዎች ብዛት በዕጣው ገጽ ላይ ይታያል።",
      "ሁሉም ቁጥሮች ሲሸጡ ዕጣው ይሞላል፤ ከዚያ አስተዳዳሪው ዕጣውን ወዲያው ያወጣል ወይም የሚወጣበትን ሰዓት ይወስናል። ሰዓት ከተወሰነ በዕጣው ላይ የቀረው ጊዜ ይታያል፤ በTelegram ደግሞ ከ10 ደቂቃና ከ1 ደቂቃ በፊት ማሳሰቢያ ሊደርስዎት ይችላል።",
      "ዕጣው በሚወጣበት ጊዜ App ውስጥ በቀጥታ ማየት ይችላሉ፤ ከወጣ በኋላ ደግሞ በዋና ገጽ ታች ባለው «የዕጣ ውጤቶች» ክፍል አሸናፊ ቁጥሮችና ሽልማቶች ይታያሉ።",
      "ዕጣው ሳይሞላ ሲቀር የሚወጣበት ቀን አይታወቅም፤ ዕጣው ክፍት እስከሆነ ድረስ ቁጥሮች መገዛት ይቀጥላሉ።",
    ],
  },
  {
    icon: "🏆",
    title: "4. ሽልማት መቀበል",
    content: [
      "በዕጣው ላይ እያንዳንዱ ደረጃ (1ኛ፣ 2ኛ…) ምን እንደሚሸልም ይታያል። ሽልማቱ ገንዘብ ወይም ዕቃ ሊሆን ይችላል።",
      "የገንዘብ ሽልማት ካሸነፉ መጠኑ በራሱ ወደ Wallet ይገባል፤ ምንም ማመልከት አያስፈልግም። ከዚያ Withdraw በማድረግ ወደ Telebirr ማውጣት ይችላሉ።",
      "የዕቃ ሽልማት ካሸነፉ በTelegram (Pink UP bot) መልዕክት ይደርስዎታል። ቦቱ በሚጠይቀው መሰረት በዚያው private chat ውስጥ ሙሉ ስምዎንና ስልክ ቁጥርዎን በአንድ መልዕክት ይላኩ (ለምሳሌ፦ ሙሉ ስም ስልክ ቁጥር)፤ ከዚያ አስተዳዳሪው ያነጋግርዎታል።",
      "አንዳንድ ደረጃዎች እንደ \"ተመላሽ ብር\" ያለ ሽልማት ሊኖራቸው ይችላል፤ እንዲህ ያለው በአስተዳዳሪ በTelebirr ይላካል።",
      "ውጤትዎን በApp ውስጥ ካለው ይፋዊ ክፍል ብቻ ያረጋግጡ። ሽልማት ለመቀበል ተጨማሪ ክፍያ የሚጠይቁ ሰዎችን አትመኑ።",
    ],
  },
  {
    icon: "🔄",
    title: "5. ገንዘብ ማውጣት (Withdraw)",
    content: [
      "Wallet ይክፈቱ፣ Withdraw ይምረጡ፣ የሚያወጡትን መጠንና የሚቀበሉበትን Telebirr ቁጥር ያስገቡ።",
      "ጥያቄው ከተላከ በኋላ በአስተዳዳሪ ተረጋግጦ ይላካል። የጥያቄውን ሁኔታ በWallet ታሪክ ውስጥ ይከታተሉ።",
      "ከWallet የተገዛ ቁጥር ዋጋ አይመለስም፤ የሚወጣው በWallet ላይ የቀረው ቀሪ ሂሳብ ብቻ ነው።",
    ],
  },
  {
    icon: "🛡️",
    title: "6. የተሳታፊ መብትና ግዴታ",
    content: [
      "መብት፦ ስለ ዕጣው ዋጋ፣ ሽልማት፣ ደንብ፣ የWallet ቀሪ ሂሳብና የውጤት መረጃ ማግኘት።",
      "መብት፦ የክፍያ፣ የቁጥር ወይም የሽልማት ችግር ሲኖር ድጋፍ መጠየቅ።",
      "ግዴታ፦ ትክክለኛ መረጃ መስጠት፣ የክፍያ ማስረጃን አለመቀየርና የሌላ ሰውን መለያ ያለፈቃድ አለመጠቀም።",
      "ግዴታ፦ የመለያዎን መረጃ መጠበቅና Wallet መረጃን ከማያምኑት ሰው ጋር አለማጋራት።",
      "ዕጣ የዕድል ጨዋታ ነው፤ ማሸነፍ ዋስትና የለውም። ማጣት የሚችሉትን ገንዘብ ብቻ ይጠቀሙ።",
      "ችግር ሲያጋጥምዎ የግብይት ማስረጃ፣ ቀንና የጥያቄውን ሁኔታ ይያዙ፤ ከታች በቀኝ በኩል ባለው \"💬 ድጋፍ\" ቁልፍ ያሳውቁ።",
    ],
  },
  {
    icon: "🎁",
    title: "7. ጓደኛ መጋበዝ",
    content: [
      "ታች ባለው ምናሌ «መለያ» ውስጥ የግብዣ ኮድዎንና «የግብዣ ሊንክ ቅዳ» ቁልፍን ያገኛሉ። ሊንኩን ለጓደኞችዎ ይላኩ።",
      "የጋበዙት ሰው የመጀመሪያ ክፍያው ከተረጋገጠ በኋላ ብቻ ይቆጠራል፤ ለእያንዳንዱ የተረጋገጠ ግብዣ 10 ብር ቦነስ ያገኛሉ።",
      "በወር እስከ 5 ግብዣዎች ቦነስ ያስገኛሉ። ቦነሱ በአስተዳዳሪ ከተረጋገጠ በኋላ ወደ Wallet ይገባል።",
    ],
  },
];

export default function HelpGuide() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<number[]>([0]);

  function toggleSection(index: number) {
    setExpanded((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index],
    );
  }

  return (
    <>
      <button
        type="button"
        className="profile-button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="መመሪያና ህጎች"
      >
        <span aria-hidden="true">📘</span>
      </button>

      {open && (
        <div
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            background: "rgba(4,18,38,0.78)",
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="addis-help-title"
            style={{
              width: "100%",
              maxWidth: 560,
              maxHeight: "92dvh",
              overflowY: "auto",
              borderRadius: 20,
              background: "#0e271b",
              color: "#f3efe0",
            }}
          >
            <header
              style={{
                position: "sticky",
                top: 0,
                zIndex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: 18,
                color: "#f7f0dc",
                background: "linear-gradient(135deg, #0c281c, #14402d)",
                borderBottom: "2px solid #e8be58",
              }}
            >
              <div>
                <p style={{ margin: "0 0 5px", fontSize: 11, color: "#e8be58", fontWeight: 800 }}>
                  Pink UP
                </p>
                <h2
                  id="addis-help-title"
                  style={{ margin: 0, fontSize: 19 }}
                >
                  የአጠቃቀም መመሪያና ህጎች
                </h2>
              </div>
              <button
                type="button"
                aria-label="ዝጋ"
                onClick={() => setOpen(false)}
                style={{
                  width: 40,
                  height: 40,
                  border: "1px solid rgba(232, 190, 88, 0.7)",
                  borderRadius: 10,
                  color: "#e8be58",
                  background: "transparent",
                  fontSize: 24,
                }}
              >
                ×
              </button>
            </header>

            <div style={{ padding: 14 }}>
              <div
                style={{
                  marginBottom: 14,
                  padding: 13,
                  border: "1px solid rgba(232, 190, 88, 0.45)",
                  borderRadius: 12,
                  background: "rgba(232,190,88,0.12)",
                  color: "#f3efe0",
                  fontSize: 13,
                  lineHeight: 1.8,
                }}
              >
                ከመሳተፍዎ በፊት መመሪያዎቹን ያንብቡ።
                የWallet እና የቁጥር ሁኔታዎን በApp ውስጥ ያረጋግጡ።
              </div>

              {sections.map((section, index) => {
                const isExpanded = expanded.includes(index);

                return (
                  <section
                    key={section.title}
                    style={{
                      marginBottom: 10,
                      overflow: "hidden",
                      border: "1px solid rgba(232, 190, 88, 0.35)",
                      borderRadius: 14,
                    }}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleSection(index)}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: 14,
                        border: 0,
                        color: "#f3efe0",
                        background: isExpanded ? "rgba(232,190,88,0.14)" : "rgba(255,255,255,0.05)",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ fontSize: 21 }}>{section.icon}</span>
                      <strong style={{ flex: 1, fontSize: 13, lineHeight: 1.6 }}>
                        {section.title}
                      </strong>
                      <span>{isExpanded ? "−" : "+"}</span>
                    </button>

                    {isExpanded && (
                      <div
                        style={{
                          display: "grid",
                          gap: 12,
                          padding: "0 14px 15px",
                        }}
                      >
                        {section.content.map((paragraph, paragraphIndex) => (
                          <p
                            key={paragraphIndex}
                            style={{
                              margin: 0,
                              color: "#c3d3c8",
                              fontSize: 13,
                              lineHeight: 1.9,
                            }}
                          >
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}

              <p
                style={{
                  color: "#9db3a5",
                  fontSize: 11,
                  lineHeight: 1.8,
                }}
              >
                ማስታወሻ፦ ይህ አጠቃላይ የአጠቃቀም መመሪያ ነው። ለእያንዳንዱ ዕጣ በዕጣው ገጽ ላይ የተገለጹትን ሁኔታዎች ይመልከቱ።
              </p>

              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  width: "100%",
                  minHeight: 44,
                  marginTop: 8,
                  padding: 12,
                  border: 0,
                  borderRadius: 12,
                  color: "#10261b",
                  background: "linear-gradient(135deg, #e8be58, #c8942e)",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                ተረድቻለሁ — ዝጋ
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
