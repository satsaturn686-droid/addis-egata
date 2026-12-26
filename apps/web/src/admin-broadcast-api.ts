import type { ApiError } from "./api";

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(
    /\/+$/,
    "",
  ) || "";

export type BotStats = {
  totalUsers: number;
  telegramUsers: number;
  botStarters: number;
  todayStarts: number;
  todayNewUsers: number;
  recipients: number;
};

export type BotDay = {
  day: string;
  starts: number;
  newUsers: number;
};

export type BotStatsResponse = {
  stats: BotStats;
  days: BotDay[];
};

export type BroadcastItem = {
  id: string;
  kind: "text" | "poll";
  message: string;
  testOnly: boolean;
  status: "sending" | "done" | "failed";
  total: number;
  sent: number;
  failed: number;
  createdAt: string;
  finishedAt: string | null;
};

export type SendBroadcastInput =
  | { kind: "text"; text: string; testOnly: boolean }
  | {
      kind: "poll";
      question: string;
      options: string[];
      testOnly: boolean;
    };

function getTelegramInitData(): string {
  const webApp = window.Telegram?.WebApp;

  if (webApp?.initData) {
    return webApp.initData;
  }

  const storedInitData = sessionStorage.getItem(
    "addis-egata-telegram-init-data",
  );

  if (storedInitData) {
    return storedInitData;
  }

  throw new Error("Telegram authentication data is unavailable.");
}

async function broadcastRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Telegram-Init-Data": getTelegramInitData(),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(
    `${API_BASE_URL}/admin/analytics/broadcast${path}`,
    {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body:
        options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
      signal: options.signal,
    },
  );

  let payload: unknown = null;

  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    payload = await response.json();
  }

  if (!response.ok) {
    const errorPayload = payload as ApiError | null;

    throw new Error(
      errorPayload?.message ||
        errorPayload?.error ||
        `API request failed with status ${response.status}.`,
    );
  }

  return payload as T;
}

export function getBotStats(
  signal?: AbortSignal,
): Promise<BotStatsResponse> {
  return broadcastRequest<BotStatsResponse>("/stats", { signal });
}

export function getBroadcastHistory(
  signal?: AbortSignal,
): Promise<{ broadcasts: BroadcastItem[] }> {
  return broadcastRequest<{ broadcasts: BroadcastItem[] }>(
    "/history",
    { signal },
  );
}

export function sendBroadcast(
  input: SendBroadcastInput,
): Promise<{ id: string; total: number }> {
  return broadcastRequest<{ id: string; total: number }>("/send", {
    method: "POST",
    body: input,
  });
}
