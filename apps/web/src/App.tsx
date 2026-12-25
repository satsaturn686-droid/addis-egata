import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  clearAppSessionToken,
  getAppCurrentUser,
  getAppSessionToken,
  getCurrentUser,
  getDraw,
  getDraws,
  getMyEntries,
  getPaymentSettings,
  loginAppUser,
  registerAppUser,
  reserveNumber,
  type AppUser,
  type Draw,
  type DrawPrize,
  type Entry,
  type TelegramAuthResponse,
} from "./api";
import PublicResults from "./PublicResults";
import HelpGuide from "./HelpGuide";
import BottomNav from "./components/BottomNav";
import MyTickets from "./components/MyTickets";
import UserWalletButton from "./UserWalletButton";
import WalletPanel from "./WalletPanel";
import {
  getWallet,
  reserveAndPurchaseNumber,
} from "./Wallet-api";
import ProfilePanel from "./ProfilePanel";

type TelegramWebApp = {
  ready: () => void;
  expand: () => void;
  close: () => void;
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

type DrawFilter = "all" | "popular" | "new";

function formatMoney(value: number): string {
  return `${value.toLocaleString("en-US")} ብር`;
}

function formatDrawNumber(
  number: number,
  totalNumbers: number,
): string {
  const width = Math.max(
    2,
    String(Math.max(1, totalNumbers)).length,
  );

  return `#${String(number).padStart(width, "0")}`;
}

function padNumber(number: number, totalNumbers: number): string {
  const width = Math.max(
    2,
    String(Math.max(1, totalNumbers)).length,
  );

  return String(number).padStart(width, "0");
}

function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getEntryLabel(entry: Entry): string {
  switch (entry.status) {
    case "reserved":
      return "ተይዟል";
    case "pending_payment":
      return "ክፍያ በመጠባበቅ ላይ";
    case "paid":
      return "ተከፍሏል";
    case "rejected":
      return "ተቀባይነት አላገኘም";
    case "expired":
      return "ጊዜው አልፏል";
    default:
      return entry.status;
  }
}

function getSoldPercent(draw: {
  filledNumbers: number;
  totalNumbers: number;
}): number {
  if (!draw.totalNumbers || draw.totalNumbers <= 0) {
    return 0;
  }

  return Math.min(
    100,
    Math.max(
      0,
      Math.round(
        (draw.filledNumbers / draw.totalNumbers) * 100,
      ),
    ),
  );
}

function getRemainingParts(
  target: string | null,
  now: number,
): { days: number; hours: number; minutes: number; seconds: number } | null {
  if (!target) {
    return null;
  }

  const targetTime = new Date(target).getTime();

  if (!Number.isFinite(targetTime)) {
    return null;
  }

  const diff = Math.floor((targetTime - now) / 1000);

  if (diff <= 0) {
    return null;
  }

  return {
    days: Math.floor(diff / 86400),
    hours: Math.floor((diff % 86400) / 3600),
    minutes: Math.floor((diff % 3600) / 60),
    seconds: diff % 60,
  };
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

function SlowLoadHint() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSlow(true);
    }, 6000);

    return () => window.clearTimeout(timer);
  }, []);

  if (!slow) {
    return null;
  }

  return (
    <p role="status" className="notice warn">
      ⏳ እባክህ እስከ 30 ሰከንድ ጠብቅ፣ እየተጫነ ነው።
      አገልግሎቱ ከእንቅልፍ እየነቃ ነው፤ ከዚያ በኋላ ፈጣን ይሆናል።
    </p>
  );
}

function Brand() {
  return (
    <div className="brand-wrap">
      <span className="brand-logo" aria-hidden="true">
        🏆
      </span>

      <div>
        <p className="brand">Pink UP</p>
        <p className="tagline">እድልህን ዲጂታል አድርግ</p>
      </div>
    </div>
  );
}

function Countdown({
  target,
  now,
}: {
  target: string | null;
  now: number;
}) {
  const parts = getRemainingParts(target, now);

  if (!parts) {
    return null;
  }

  return (
    <>
      <p className="countdown-label">⏱ የቀረው ጊዜ</p>

      <div className="countdown">
        <div>
          <strong>{two(parts.days)}</strong>
          <small>ቀን</small>
        </div>
        <div>
          <strong>{two(parts.hours)}</strong>
          <small>ሰዓት</small>
        </div>
        <div>
          <strong>{two(parts.minutes)}</strong>
          <small>ደቂቃ</small>
        </div>
        <div>
          <strong>{two(parts.seconds)}</strong>
          <small>ሰከንድ</small>
        </div>
      </div>
    </>
  );
}

function App() {
  const [user, setUser] = useState<
    AppUser | TelegramAuthResponse["user"] | null
  >(null);
  const [draws, setDraws] = useState<Draw[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [drawPrizes, setDrawPrizes] = useState<DrawPrize[]>([]);
  const [selectedDrawId, setSelectedDrawId] = useState<
    string | null
  >(null);
  const [telebirrNumber, setTelebirrNumber] = useState("");

  const [loading, setLoading] = useState(true);
  const [showProfile, setShowProfile] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [reservingNumber, setReservingNumber] = useState<
    number | null
  >(null);

  const [confirmPurchase, setConfirmPurchase] = useState<{
    number: number;
    balance: number;
  } | null>(null);

  const [confirmPurchasing, setConfirmPurchasing] =
    useState(false);

  const [buyNotice, setBuyNotice] = useState<string | null>(
    null,
  );

  const [error, setError] = useState<string | null>(null);
  const [reservationError, setReservationError] = useState<
    string | null
  >(null);

  const [telegramReady, setTelegramReady] = useState(false);

  const [selectedEntry, setSelectedEntry] =
    useState<Entry | null>(null);

  const [now, setNow] = useState(Date.now());
  const [needsLogin, setNeedsLogin] = useState(false);
  const [authMode, setAuthMode] = useState<
    "login" | "register"
  >("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authFirstName, setAuthFirstName] = useState("");
  const [authLastName, setAuthLastName] = useState("");
  const [authError, setAuthError] = useState<string | null>(
    null,
  );
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [homeTab, setHomeTab] = useState<"home" | "tickets">(
    "home",
  );
  const [filter, setFilter] = useState<DrawFilter>("all");

  function resetDrawMessages() {
    setSelectedEntry(null);
    setReservationError(null);
    setBuyNotice(null);
    setShowPicker(false);
  }

  const goToList = (tab: "home" | "tickets") => {
    setSelectedDrawId(null);
    resetDrawMessages();
    setHomeTab(tab);
    window.scrollTo({ top: 0 });
  };

  function openDraw(drawId: string) {
    resetDrawMessages();
    setHomeTab("home");
    setSelectedDrawId(drawId);
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    const appToken = getAppSessionToken();
    const storedInitData = sessionStorage.getItem(
      "addis-egata-telegram-init-data",
    );

    const hasTelegramAuth = Boolean(
      webApp?.initData || storedInitData,
    );

    if (webApp && hasTelegramAuth) {
      if (webApp.initData) {
        sessionStorage.setItem(
          "addis-egata-telegram-init-data",
          webApp.initData,
        );
      }

      webApp.ready();
      webApp.expand();
      setTelegramReady(true);
    } else if (!appToken) {
      setNeedsLogin(true);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadApp() {
      try {
        setLoading(true);
        setError(null);

        const [userResponse, drawsResponse] = await Promise.all([
          appToken && !hasTelegramAuth
            ? getAppCurrentUser()
            : getCurrentUser(controller.signal),
          getDraws(controller.signal),
        ]);

        setUser(userResponse.user);
        setDraws(drawsResponse.draws);

        try {
          const paymentSettingsResponse =
            await getPaymentSettings(controller.signal);
          setTelebirrNumber(
            paymentSettingsResponse.settings.telebirrNumber,
          );
        } catch {
          setTelebirrNumber("");
        }

        try {
          const entriesResponse = await getMyEntries(
            controller.signal,
          );
          setEntries(entriesResponse.entries);
        } catch {
          setEntries([]);
        }
      } catch (loadError) {
        if (
          loadError instanceof DOMException &&
          loadError.name === "AbortError"
        ) {
          return;
        }

        if (!hasTelegramAuth) {
          clearAppSessionToken();
          setNeedsLogin(true);
          setAuthError(
            loadError instanceof Error
              ? loadError.message
              : "መግባት አልተቻለም። እንደገና ይሞክሩ።",
          );
        } else {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "መረጃውን መጫን አልተቻለም።",
          );
        }
      } finally {
        setLoading(false);
      }
    }

    void loadApp();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!telegramReady && !getAppSessionToken()) {
      return;
    }

    let active = true;

    const refreshPublicState = async () => {
      try {
        const [drawsResponse, entriesResponse] =
          await Promise.all([getDraws(), getMyEntries()]);

        if (!active) {
          return;
        }

        setDraws(drawsResponse.draws);
        setEntries(entriesResponse.entries);
      } catch {
        // Keep the current UI state when a background refresh fails.
      }
    };

    const timer = window.setInterval(() => {
      void refreshPublicState();
    }, 10000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [telegramReady]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!selectedEntry) {
      return;
    }

    if (
      selectedEntry.status === "reserved" &&
      selectedEntry.reservedUntil &&
      new Date(selectedEntry.reservedUntil).getTime() <= now
    ) {
      setSelectedEntry(null);
      setReservationError(null);
    }
  }, [selectedEntry, now]);

  const activeDraw = useMemo(() => {
    if (!selectedDrawId) {
      return null;
    }

    return (
      draws.find(
        (draw) =>
          draw.id === selectedDrawId &&
          (draw.status === "open" || draw.status === "full"),
      ) ?? null
    );
  }, [draws, selectedDrawId]);

  useEffect(() => {
    if (!activeDraw) {
      setDrawPrizes([]);
      return;
    }

    const controller = new AbortController();

    getDraw(activeDraw.id, controller.signal)
      .then((response) => {
        setDrawPrizes(
          [...response.prizes].sort((a, b) => a.rank - b.rank),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDrawPrizes([]);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeDraw?.id]);

  const myActiveEntries = useMemo(() => {
    if (!activeDraw) {
      return [];
    }

    const currentTime = Date.now();

    return entries.filter((entry) => {
      if (entry.drawId !== activeDraw.id) {
        return false;
      }

      if (
        entry.status === "pending_payment" ||
        entry.status === "paid"
      ) {
        return true;
      }

      if (entry.status === "reserved") {
        return (
          !!entry.reservedUntil &&
          new Date(entry.reservedUntil).getTime() > currentTime
        );
      }

      return false;
    });
  }, [activeDraw, entries, now]);

  const myEntryByNumber = useMemo(() => {
    const map = new Map<number, Entry>();

    for (const entry of myActiveEntries) {
      map.set(entry.number, entry);
    }

    return map;
  }, [myActiveEntries]);

  const occupiedNumbers = useMemo(() => {
    if (!activeDraw) {
      return new Set<number>();
    }

    return new Set(activeDraw.occupiedNumbers ?? []);
  }, [activeDraw]);

  const visibleDraws = useMemo(() => {
    const open = draws.filter(
      (draw) => draw.status === "open" || draw.status === "full",
    );

    if (filter === "popular") {
      return [...open].sort(
        (a, b) => getSoldPercent(b) - getSoldPercent(a),
      );
    }

    if (filter === "new") {
      const startTime = (draw: Draw) =>
        draw.startsAt ? new Date(draw.startsAt).getTime() || 0 : 0;

      return [...open].sort((a, b) => startTime(b) - startTime(a));
    }

    return open;
  }, [draws, filter]);

  const displayName =
    user?.firstName || user?.username || "ተጫዋች";

  const selectedSecondsRemaining = selectedEntry?.reservedUntil
    ? Math.max(
        0,
        Math.ceil(
          (new Date(selectedEntry.reservedUntil).getTime() -
            now) /
            1000,
        ),
      )
    : 0;

  const selectedReservationExpired =
    selectedEntry?.status === "reserved" &&
    selectedSecondsRemaining <= 0;

  function selectEntry(entry: Entry) {
    setSelectedEntry(entry);
    setReservationError(null);
  }

  async function refreshEntries() {
    try {
      const response = await getMyEntries();
      setEntries(response.entries);
    } catch {
      // Keep current state if refresh fails.
    }
  }

  async function handleReserveNumber(number: number) {
    if (!activeDraw) {
      return;
    }

    const existingEntry = myEntryByNumber.get(number);

    if (existingEntry) {
      selectEntry(existingEntry);
      return;
    }

    if (occupiedNumbers.has(number)) {
      return;
    }

    if (activeDraw.status === "full") {
      return;
    }

    setReservingNumber(number);
    setReservationError(null);
    setBuyNotice(null);

    /*
     * If the wallet already holds enough money, ask the
     * player to confirm and pay directly from the wallet.
     * Otherwise (or if the wallet cannot be read) keep the
     * existing flow: reserve the number for 30 minutes.
     */
    try {
      const walletResponse = await getWallet();

      if (walletResponse.wallet.balance >= activeDraw.entryFee) {
        setConfirmPurchase({
          number,
          balance: walletResponse.wallet.balance,
        });
        setReservingNumber(null);
        return;
      }
    } catch {
      /* fall back to the normal reservation flow */
    }

    try {
      const response = await reserveNumber(activeDraw.id, number);

      setEntries((current) => [
        ...current.filter(
          (entry) => entry.id !== response.entry.id,
        ),
        response.entry,
      ]);

      selectEntry(response.entry);
    } catch (reserveError) {
      setReservationError(
        reserveError instanceof Error
          ? reserveError.message
          : "ይህን ቁጥር መያዝ አልተቻለም።",
      );
    } finally {
      setReservingNumber(null);
    }
  }

  function handlePickNumber(number: number) {
    setShowPicker(false);
    void handleReserveNumber(number);
  }

  function handleQuickPick() {
    if (!activeDraw) {
      return;
    }

    const free: number[] = [];

    for (let number = 1; number <= activeDraw.totalNumbers; number++) {
      if (!occupiedNumbers.has(number) && !myEntryByNumber.has(number)) {
        free.push(number);
      }
    }

    if (free.length === 0) {
      setReservationError("ነፃ ቁጥር የለም።");
      return;
    }

    const pick = free[Math.floor(Math.random() * free.length)];

    void handleReserveNumber(pick);
  }

  async function handleConfirmPurchase() {
    if (!activeDraw || !confirmPurchase) {
      return;
    }

    const { number } = confirmPurchase;

    setConfirmPurchasing(true);
    setReservationError(null);

    try {
      const response = await reserveAndPurchaseNumber(
        activeDraw.id,
        number,
      );

      const paidEntry = response.result.entry;

      setEntries((current) => [
        ...current.filter((entry) => entry.id !== paidEntry.id),
        paidEntry,
      ]);

      selectEntry(paidEntry);

      setBuyNotice(
        `✓ ቁጥር ${formatDrawNumber(
          number,
          activeDraw.totalNumbers,
        )} ተገዝቷል። በWallet የቀረ፦ ${formatMoney(
          response.result.balance,
        )}`,
      );

      setConfirmPurchase(null);
    } catch (purchaseError) {
      setConfirmPurchase(null);
      setReservationError(
        purchaseError instanceof Error
          ? purchaseError.message
          : "ቁጥሩን መግዛት አልተቻለም።",
      );
      void refreshEntries();
    } finally {
      setConfirmPurchasing(false);
    }
  }

  async function handleAppAuth(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);

    const identifier = loginIdentifier.trim();

    try {
      if (authMode === "register") {
        await registerAppUser({
          loginIdentifier: identifier,
          password: authPassword,
          firstName: authFirstName.trim() || undefined,
          lastName: authLastName.trim() || undefined,
        });
      }

      await loginAppUser(identifier, authPassword);
      window.location.reload();
    } catch (authSubmitError) {
      setAuthError(
        authSubmitError instanceof Error
          ? authSubmitError.message
          : "መግባት አልተቻለም። እንደገና ይሞክሩ።",
      );
    } finally {
      setAuthSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="app-shell">
        <header className="topbar">
          <Brand />
        </header>

        <section className="draw-card">
          <div className="prize-placeholder">🎁</div>

          <div className="draw-info">
            <p className="eyebrow">Pink UP</p>
            <h2>እባክዎ ትንሽ ይጠብቁ</h2>
            <p className="hero-description">
              የዕጣ መረጃዎን በመጫን ላይ...
            </p>
            <SlowLoadHint />
          </div>
        </section>
      </main>
    );
  }

  if (needsLogin) {
    return (
      <main className="app-shell">
        <header className="topbar">
          <Brand />
        </header>

        <section className="hero">
          <span className="status-badge">
            {authMode === "login" ? "መግቢያ" : "መመዝገቢያ"}
          </span>

          <h1>
            {authMode === "login"
              ? "ወደ መለያዎ ይግቡ"
              : "አዲስ መለያ ይፍጠሩ"}
          </h1>

          <p className="hero-description">
            በUsername ወይም በስልክ ቁጥር ይግቡ።
          </p>
        </section>

        <section className="draw-card">
          <form
            onSubmit={handleAppAuth}
            style={{ display: "grid", gap: "12px" }}
          >
            {authMode === "register" && (
              <>
                <input
                  type="text"
                  placeholder="ስም"
                  autoComplete="given-name"
                  value={authFirstName}
                  onChange={(event) =>
                    setAuthFirstName(event.target.value)
                  }
                />

                <input
                  type="text"
                  placeholder="የአባት ስም (ካለ)"
                  autoComplete="family-name"
                  value={authLastName}
                  onChange={(event) =>
                    setAuthLastName(event.target.value)
                  }
                />
              </>
            )}

            <input
              type="text"
              placeholder="Username ወይም ስልክ ቁጥር"
              autoComplete="username"
              required
              value={loginIdentifier}
              onChange={(event) =>
                setLoginIdentifier(event.target.value)
              }
            />

            <input
              type="password"
              placeholder="Password (ቢያንስ 8 ቁምፊ)"
              autoComplete={
                authMode === "login"
                  ? "current-password"
                  : "new-password"
              }
              minLength={8}
              maxLength={128}
              required
              value={authPassword}
              onChange={(event) =>
                setAuthPassword(event.target.value)
              }
            />

            {authError && (
              <p role="alert" className="error-message">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="gold-button"
              disabled={authSubmitting}
            >
              {authSubmitting
                ? "እባክዎ ይጠብቁ..."
                : authMode === "login"
                  ? "ግባ"
                  : "መለያ ፍጠር"}
            </button>
          </form>

          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setAuthMode((current) =>
                current === "login" ? "register" : "login",
              );
              setAuthError(null);
            }}
            style={{ marginTop: "12px" }}
          >
            {authMode === "login"
              ? "መለያ የለዎትም? ይመዝገቡ"
              : "መለያ አለዎት? ይግቡ"}
          </button>
        </section>
      </main>
    );
  }

  if (error) {
    return (
      <main className="app-shell">
        <header className="topbar">
          <Brand />
        </header>

        <section className="hero">
          <span className="status-badge">ማስጠንቀቂያ</span>

          <h1>መረጃው አልተገኘም</h1>

          <p className="hero-description">{error}</p>
        </section>

        <section className="draw-card">
          <div className="draw-info">
            <p className="eyebrow">እባክዎ</p>

            <h2>App ውስጥ እንደገና ይክፈቱ</h2>

            <p className="hero-description">
              Telegram ላይ ወደ Pink UP Mini App ተመልሰው በመግባት
              እንደገና ይሞክሩ።
            </p>
          </div>
        </section>
      </main>
    );
  }

  /* ---------- shared pieces of the main screens ---------- */

  const header = (
    <header className="topbar">
      <Brand />

      <div className="topbar-actions">
        <UserWalletButton />
        <HelpGuide />

        {user?.isAdmin && (
          <button
            type="button"
            className="profile-button"
            aria-label="Admin"
            onClick={() => {
              const initData = window.Telegram?.WebApp?.initData;

              if (initData) {
                sessionStorage.setItem(
                  "addis-egata-telegram-init-data",
                  initData,
                );
              }

              window.location.href = "/admin.html";
            }}
          >
            🔐
          </button>
        )}
      </div>
    </header>
  );

  const profileModal = showProfile ? (
    <ProfilePanel
      displayName={displayName}
      entries={entries}
      draws={draws}
      onClose={() => setShowProfile(false)}
      onLogout={() => {
        clearAppSessionToken();
        sessionStorage.removeItem(
          "addis-egata-telegram-init-data",
        );
        window.location.reload();
      }}
    />
  ) : null;

  /* ---------- list screen ---------- */

  if (!activeDraw) {
    return (
      <main className="app-shell">
        {header}
        {profileModal}

        {homeTab === "tickets" ? (
          <MyTickets
            entries={entries}
            draws={draws}
            onOpenDraw={openDraw}
          />
        ) : (
          <>
            <div className="chips" role="tablist">
              {(
                [
                  ["all", "✨ ሁሉም"],
                  ["popular", "🔥 ተመራጭ"],
                  ["new", "📈 አዲስ"],
                ] as Array<[DrawFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  className={
                    filter === key ? "chip active" : "chip"
                  }
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {visibleDraws.length === 0 ? (
              <section className="draw-card">
                <div className="prize-placeholder">🎟️</div>
                <div className="draw-info">
                  <p className="eyebrow">Pink UP</p>
                  <h2>አሁን ክፍት ዕጣ የለም</h2>
                  <p className="hero-description">
                    አዲስ ዕጣ ሲከፈት እዚህ ይታያል።
                  </p>
                </div>
              </section>
            ) : (
              visibleDraws.map((draw) => {
                const percent = getSoldPercent(draw);
                const parts = getRemainingParts(draw.drawAt, now);

                return (
                  <section className="draw-card" key={draw.id}>
                    <div className="draw-media">
                      {draw.prizeImageUrl ? (
                        <img
                          src={draw.prizeImageUrl}
                          alt={draw.prizeName}
                        />
                      ) : (
                        <div className="prize-placeholder">🎁</div>
                      )}

                      <span className="draw-badge">
                        {draw.status === "full"
                          ? "ሙሉ"
                          : percent >= 50
                            ? "🔥 ተመራጭ"
                            : "ክፍት"}
                      </span>

                      {parts && (
                        <span className="draw-badge right">
                          ⏱ {parts.days}d {two(parts.hours)}:
                          {two(parts.minutes)}:{two(parts.seconds)}
                        </span>
                      )}
                    </div>

                    <div className="draw-info">
                      <h2>{draw.name}</h2>
                      <p className="sub-title">{draw.prizeName}</p>

                      <div className="progress-label">
                        <span>
                          {draw.filledNumbers.toLocaleString("en-US")}{" "}
                          ተሸጧል
                        </span>
                        <strong>{percent}% ሞልቷል</strong>
                      </div>

                      <div
                        className="progress-track"
                        aria-label={`የተሞሉ ቁጥሮች ${percent}%`}
                      >
                        <div
                          className="progress-value"
                          style={{ width: `${percent}%` }}
                        />
                      </div>

                      <div className="stats">
                        <div>
                          <span>🎟️ የቲኬት ዋጋ</span>
                          <strong>{formatMoney(draw.entryFee)}</strong>
                        </div>
                        <div>
                          <span>🏆 አሸናፊዎች</span>
                          <strong>{draw.winnerCount}</strong>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="gold-button"
                      onClick={() => openDraw(draw.id)}
                    >
                      {draw.status === "full"
                        ? "ዕጣውን ይመልከቱ ›"
                        : "ቲኬት ግዛ ›"}
                    </button>
                  </section>
                );
              })
            )}

            <PublicResults />
          </>
        )}

        <BottomNav
          active={
            showProfile
              ? "profile"
              : homeTab === "tickets"
                ? "tickets"
                : "home"
          }
          onHome={() => {
            setShowProfile(false);
            goToList("home");
          }}
          onTickets={() => {
            setShowProfile(false);
            goToList("tickets");
          }}
          onProfile={() => setShowProfile(true)}
        />
      </main>
    );
  }

  /* ---------- draw detail screen ---------- */

  const detailPercent = getSoldPercent(activeDraw);
  const availableCount = Math.max(
    0,
    activeDraw.totalNumbers - activeDraw.filledNumbers,
  );
  const isFull = activeDraw.status === "full";

  return (
    <main className="app-shell">
      {header}
      {profileModal}

      <button
        type="button"
        className="back-button"
        onClick={() => goToList("home")}
      >
        ‹ ተመለስ
      </button>

      <section className="draw-card">
        <div className="draw-media">
          {activeDraw.prizeImageUrl ? (
            <img
              src={activeDraw.prizeImageUrl}
              alt={activeDraw.prizeName}
            />
          ) : (
            <div
              className="prize-placeholder"
              aria-label="የሽልማት ምስል"
            >
              🎁
            </div>
          )}

          <span className="draw-badge">
            {isFull
              ? "ሙሉ"
              : detailPercent >= 50
                ? "🔥 ተመራጭ"
                : "ክፍት"}
          </span>
        </div>

        <div className="draw-info">
          <h2>{activeDraw.name}</h2>
          <p className="sub-title">{activeDraw.prizeName}</p>

          {activeDraw.prizeDescription && (
            <p
              className="hero-description"
              style={{ marginTop: "8px" }}
            >
              {activeDraw.prizeDescription}
            </p>
          )}

          <Countdown target={activeDraw.drawAt} now={now} />

          <div className="progress-label">
            <span>
              {activeDraw.filledNumbers.toLocaleString("en-US")}{" "}
              ተሸጧል · {availableCount.toLocaleString("en-US")} ቀሪ
            </span>
            <strong>{detailPercent}% ሞልቷል</strong>
          </div>

          <div
            className="progress-track"
            aria-label={`የተሞሉ ቁጥሮች ${detailPercent}%`}
          >
            <div
              className="progress-value"
              style={{ width: `${detailPercent}%` }}
            />
          </div>

          <div className="stats">
            <div>
              <span>🎟️ የቲኬት ዋጋ</span>
              <strong>{formatMoney(activeDraw.entryFee)}</strong>
            </div>

            <div>
              <span>🏆 አሸናፊዎች</span>
              <strong>{activeDraw.winnerCount}</strong>
            </div>

            {activeDraw.displayedPrizeValue != null && (
              <div style={{ gridColumn: "1 / -1" }}>
                <span>🎁 የሽልማት ዋጋ</span>
                <strong>
                  {formatMoney(activeDraw.displayedPrizeValue)}
                </strong>
              </div>
            )}
          </div>

          {drawPrizes.length > 0 && (
            <div className="stats" style={{ gridTemplateColumns: "1fr" }}>
              {drawPrizes.map((prize) => (
                <div key={prize.id}>
                  <span>
                    {prize.rank === 1
                      ? "🥇 1ኛ ደረጃ"
                      : prize.rank === 2
                        ? "🥈 2ኛ ደረጃ"
                        : prize.rank === 3
                          ? "🥉 3ኛ ደረጃ"
                          : `${prize.rank}ኛ ደረጃ`}
                  </span>
                  <strong>
                    {activeDraw.prizeType === "physical" &&
                    prize.label
                      ? prize.label
                      : formatMoney(prize.amount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="ghost-button"
          disabled={isFull}
          onClick={() => setShowPicker(true)}
        >
          🎯 ዕድለኛ ቁጥርዎን ይምረጡ
        </button>

        <div className="button-row">
          <button
            type="button"
            className="gold-button"
            disabled={isFull || reservingNumber !== null}
            onClick={handleQuickPick}
          >
            ⚡ ፈጣን ምርጫ
          </button>

          <button
            type="button"
            className="green-button"
            disabled={isFull}
            onClick={() => setShowPicker(true)}
          >
            ቲኬት ግዛ
          </button>
        </div>

        {isFull && (
          <p className="notice warn">
            ሁሉም ቁጥሮች ተሽጠዋል። ዕጣው በቅርቡ ይወጣል።
          </p>
        )}

        {buyNotice && (
          <p role="status" className="notice ok">
            {buyNotice}
          </p>
        )}

        {reservationError && (
          <p role="alert" className="notice bad">
            {reservationError}
          </p>
        )}

        {myActiveEntries.length > 0 && (
          <>
            <p className="countdown-label">🎟️ የእኔ ቁጥሮች</p>

            <div className="my-numbers">
              {myActiveEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="my-number"
                  onClick={() => selectEntry(entry)}
                >
                  {formatDrawNumber(
                    entry.number,
                    activeDraw.totalNumbers,
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      {selectedEntry && (
        <section className="draw-card">
          <div className="draw-info">
            <p className="eyebrow">የእኔ ቁጥር</p>

            <h2>
              {formatDrawNumber(
                selectedEntry.number,
                activeDraw.totalNumbers,
              )}{" "}
              · {getEntryLabel(selectedEntry)}
            </h2>
          </div>

          {selectedEntry.status === "reserved" &&
            selectedEntry.reservedUntil && (
              <div
                className="countdown"
                style={{ gridTemplateColumns: "1fr" }}
              >
                <div>
                  <strong>
                    {formatTime(selectedSecondsRemaining)}
                  </strong>
                  <small>
                    {selectedReservationExpired
                      ? "የreservation ጊዜ አልፏል"
                      : "ክፍያ ለመፈጸም የቀረ ጊዜ"}
                  </small>
                </div>
              </div>
            )}

          {selectedEntry.status === "reserved" &&
            !selectedReservationExpired && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px",
                  borderRadius: "16px",
                  background: "#fffdf7",
                  color: "#10261b",
                }}
              >
                <WalletPanel
                  entryId={selectedEntry.id}
                  entryFee={activeDraw.entryFee}
                  telebirrNumber={telebirrNumber}
                  onPurchased={() => {
                    const updatedEntry: Entry = {
                      ...selectedEntry,
                      status: "paid",
                      reservedUntil: null,
                      paidAt: new Date().toISOString(),
                    };

                    setEntries((current) =>
                      current.map((entry) =>
                        entry.id === selectedEntry.id
                          ? updatedEntry
                          : entry,
                      ),
                    );

                    setSelectedEntry(updatedEntry);
                  }}
                />
              </div>
            )}

          {selectedEntry.status === "pending_payment" && (
            <p className="notice warn">
              ⏳ ክፍያህ ተልኳል። Admin እስኪያረጋግጥ ድረስ ቁጥሩ የተቆለፈ ነው።
            </p>
          )}

          {selectedEntry.status === "paid" && (
            <p className="notice ok">
              ✓ ክፍያ ተረጋግጧል። ይህ ቁጥር ለዕጣው ተመዝግቧል።
            </p>
          )}

          {selectedEntry.status === "reserved" &&
            selectedReservationExpired && (
              <p className="notice bad">
                የReservation ጊዜ አልፏል። እባክዎ ሌላ ቁጥር ይምረጡ።
              </p>
            )}
        </section>
      )}

      {showPicker && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ቁጥር ምርጫ"
          onClick={() => setShowPicker(false)}
        >
          <div
            className="sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet-head">
              <div>
                <h3>ዕድለኛ ቁጥርዎን ይምረጡ</h3>
                <p>
                  {formatMoney(activeDraw.entryFee)} ·{" "}
                  {availableCount} ነፃ ቁጥሮች
                </p>
              </div>

              <button
                type="button"
                className="sheet-close"
                aria-label="ዝጋ"
                onClick={() => setShowPicker(false)}
              >
                ✕
              </button>
            </div>

            <div className="legend">
              <span>
                <i style={{ background: "#e8be58" }} />
                የእኔ
              </span>
              <span>
                <i style={{ background: "#ff6b8a" }} />
                የተያዘ
              </span>
              <span>
                <i
                  style={{
                    background: "#000",
                    border: "1px solid #555",
                  }}
                />
                ነፃ
              </span>
            </div>

            <div className="num-grid">
              {Array.from(
                { length: activeDraw.totalNumbers },
                (_, index) => index + 1,
              ).map((number) => {
                const mine = myEntryByNumber.get(number);
                const taken =
                  occupiedNumbers.has(number) && !mine;

                return (
                  <button
                    key={number}
                    type="button"
                    className={
                      mine ? "num mine" : taken ? "num taken" : "num"
                    }
                    disabled={taken || reservingNumber !== null}
                    aria-label={
                      mine
                        ? `ቁጥር ${number} ${getEntryLabel(mine)}`
                        : taken
                          ? `ቁጥር ${number} ተይዟል`
                          : `ቁጥር ${number}`
                    }
                    onClick={() => {
                      if (mine) {
                        setShowPicker(false);
                        selectEntry(mine);
                        return;
                      }

                      handlePickNumber(number);
                    }}
                  >
                    {padNumber(number, activeDraw.totalNumbers)}
                  </button>
                );
              })}
            </div>

            <p
              className="hero-description"
              style={{ marginTop: "10px", fontSize: "12px" }}
            >
              ቁጥር ሲነኩ በWallet ወይም ለ30 ደቂቃ በመያዝ ይቀጥላል።
            </p>
          </div>
        </div>
      )}

      {confirmPurchase && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ግዢ ማረጋገጫ"
        >
          <div className="sheet">
            <div className="sheet-head">
              <div>
                <h3>
                  ቁጥር{" "}
                  {formatDrawNumber(
                    confirmPurchase.number,
                    activeDraw.totalNumbers,
                  )}{" "}
                  ልግዛ?
                </h3>
                <p>
                  {formatMoney(activeDraw.entryFee)} ከWallet
                  ይቀነሳል።
                </p>
              </div>
            </div>

            <p className="notice ok" style={{ marginTop: 0 }}>
              Wallet፦ {formatMoney(confirmPurchase.balance)} →{" "}
              {formatMoney(
                confirmPurchase.balance - activeDraw.entryFee,
              )}
            </p>

            <p
              className="hero-description"
              style={{ margin: "10px 0 14px", fontSize: "12px" }}
            >
              ከተገዛ በኋላ ገንዘቡ አይመለስም።
            </p>

            <div className="button-row" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="ghost-button"
                disabled={confirmPurchasing}
                onClick={() => setConfirmPurchase(null)}
              >
                ተው
              </button>

              <button
                type="button"
                className="gold-button"
                disabled={confirmPurchasing}
                onClick={() => void handleConfirmPurchase()}
              >
                {confirmPurchasing ? "በመክፈል ላይ..." : "አዎ ክፈል"}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav
        active={showProfile ? "profile" : "home"}
        onHome={() => {
          setShowProfile(false);
          goToList("home");
        }}
        onTickets={() => {
          setShowProfile(false);
          goToList("tickets");
        }}
        onProfile={() => setShowProfile(true)}
      />
    </main>
  );
}

export default App;
