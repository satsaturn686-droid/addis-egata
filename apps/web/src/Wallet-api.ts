
import { type ApiError, type Entry } from "./api";

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(
    /\/+$/,
    "",
  ) || "https://addis-egata-api.onrender.com";

const APP_SESSION_TOKEN_KEY =
  "addis-egata-app-session-token";

function getInitData(): string {
  const webApp = window.Telegram?.WebApp;

  if (webApp?.initData) {
    return webApp.initData;
  }

  const stored = sessionStorage.getItem(
    "addis-egata-telegram-init-data",
  );

  if (stored) {
    return stored;
  }

  throw new Error(
    "Telegram authentication data is unavailable.",
  );
}

function getAppSessionToken(): string | null {
  try {
    return localStorage.getItem(APP_SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
  } = {},
): Promise<T> {
  const token = getAppSessionToken();
  const initData = token ? null : getInitData();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : { "X-Telegram-Init-Data": initData! }),
    },
    credentials: "include",
    body:
      options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const payload = (await response.json()) as T | ApiError;

  if (!response.ok) {
    const error = payload as ApiError;
    throw new Error(
      error.message ||
        error.error ||
        `API request failed with status ${response.status}.`,
    );
  }

  return payload as T;
}

export type Wallet = {
  id: string;
  userId: string;
  balance: number;
  createdAt: string;
  updatedAt: string;
};

export type WalletDeposit = {
  id: string;
  userId: string;
  amount: number;
  paymentMethod: "telebirr";
  transactionReference: string;
  senderName: string | null;
  status: "pending" | "approved" | "rejected";
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WalletWithdrawal = {
  id: string;
  userId: string;
  amount: number;
  telebirrNumber: string;
  status: "pending" | "paid" | "rejected";
  rejectionReason: string | null;
  processedBy: string | null;
  processedAt: string | null;
  paymentReference: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WalletTransaction = {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  reference: string | null;
  description: string | null;
  createdAt: string;
};

export type WalletHistoryDeposit = {
  id: string;
  amount: number;
  transactionReference: string;
  senderName: string | null;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WalletHistoryWithdrawal = {
  id: string;
  amount: number;
  telebirrNumber: string;
  status: "pending" | "paid" | "rejected";
  rejectionReason: string | null;
  paymentReference: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WalletHistory = {
  transactions: WalletTransaction[];
  deposits: WalletHistoryDeposit[];
  withdrawals: WalletHistoryWithdrawal[];
};

export type WalletResponse = {
  wallet: Wallet;
};

export type WalletDepositResponse = {
  deposit: WalletDeposit;
};

export type WalletWithdrawalResponse = {
  withdrawal: WalletWithdrawal;
};

export type WalletPurchaseResponse = {
  result: {
    entryId: string;
    balance: number;
  };
};

export type WalletHistoryResponse = {
  history: WalletHistory;
};

export async function getWallet(): Promise<WalletResponse> {
  return request<WalletResponse>("/payments/wallet");
}

export async function createWalletDeposit(
  amount: number,
  transactionReference: string,
  senderName?: string,
): Promise<WalletDepositResponse> {
  return request<WalletDepositResponse>(
    "/payments/wallet/deposit/telebirr",
    {
      method: "POST",
      body: {
        amount,
        transactionReference,
        senderName,
      },
    },
  );
}

export async function createWalletWithdrawal(
  amount: number,
  telebirrNumber: string,
): Promise<WalletWithdrawalResponse> {
  return request<WalletWithdrawalResponse>(
    "/payments/wallet/withdraw",
    {
      method: "POST",
      body: {
        amount,
        telebirrNumber,
      },
    },
  );
}

export type ReserveAndPurchaseResponse = {
  result: {
    entry: Entry;
    balance: number;
  };
};

export async function reserveAndPurchaseNumber(
  drawId: string,
  number: number,
): Promise<ReserveAndPurchaseResponse> {
  return request<ReserveAndPurchaseResponse>(
    "/payments/wallet/reserve-and-purchase",
    {
      method: "POST",
      body: { drawId, number },
    },
  );
}

export async function getWalletHistory(): Promise<WalletHistoryResponse> {
  return request<WalletHistoryResponse>(
    "/payments/wallet/history",
  );
}

export async function getPendingWalletWithdrawals(): Promise<{
  withdrawals: WalletWithdrawal[];
}> {
  return request("/payments/wallet/withdrawals/pending");
}

export async function purchaseEntryWithWallet(
  entryId: string,
): Promise<WalletPurchaseResponse> {
  return request<WalletPurchaseResponse>(
    "/payments/wallet/purchase",
    {
      method: "POST",
      body: {
        entryId,
      },
    },
  );
}
