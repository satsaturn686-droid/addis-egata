import type { ApiError } from "./api";

const API_BASE_URL =
  (
    import.meta.env.VITE_API_URL as
      | string
      | undefined
  )?.replace(/\/+$/, "") ||
  "https://addis-egata-api.onrender.com";

export type ManualSaleInput = {
  drawId: string;
  name: string;
  phone: string;
  reference: string;
  numbers: number[];
};

export type ManualSaleResult = {
  drawId: string;
  participantName: string;
  numbers: number[];
  entryFee: number;
  totalAmount: number;
  drawStatus: string;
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

export async function registerManualSaleRequest(
  input: ManualSaleInput,
): Promise<ManualSaleResult> {
  const response = await fetch(
    `${API_BASE_URL}/admin/draw-numbers/${encodeURIComponent(
      input.drawId,
    )}/manual-sale`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": getTelegramInitData(),
      },
      credentials: "include",
      body: JSON.stringify({
        name: input.name,
        phone: input.phone,
        reference: input.reference,
        numbers: input.numbers,
      }),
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

  return (payload as { sale: ManualSaleResult }).sale;
}

export type ManualWinner = {
  winnerId: string;
  drawId: string;
  drawName: string;
  prizeName: string | null;
  rank: number;
  prizeAmount: number;
  number: number;
  participantName: string;
  contact: string;
  selectedAt: string;
};

export async function getManualWinnersRequest(): Promise<
  ManualWinner[]
> {
  const response = await fetch(
    `${API_BASE_URL}/admin/draw-numbers/manual-winners`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Telegram-Init-Data": getTelegramInitData(),
      },
      credentials: "include",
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

  return (payload as { winners: ManualWinner[] }).winners;
}
