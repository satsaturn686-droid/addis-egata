import type { ApiError } from "./api";

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(
    /\/+$/,
    "",
  ) || "";

export type ExpenseCategory =
  | "goods"
  | "transport"
  | "ads"
  | "fees"
  | "other";

export type AccountingSummary = {
  paidTickets: number;
  totalRevenue: number;
  totalCashPrizes: number;
  totalExpenses: number;
  generalExpenses: number;
  netResult: number;
  walletBalance: number;
  approvedDeposits: number;
  pendingDeposits: number;
  paidWithdrawals: number;
  pendingWithdrawals: number;
};

export type AccountingDraw = {
  id: string;
  name: string;
  status: string;
  entryFee: number;
  totalNumbers: number;
  paidCount: number;
  revenue: number;
  cashPrizes: number;
  expenses: number;
  net: number;
};

export type AccountingResponse = {
  summary: AccountingSummary;
  expensesByCategory: Array<{
    category: string;
    total: number;
  }>;
  draws: AccountingDraw[];
};

export type Expense = {
  id: string;
  category: string;
  amount: number;
  note: string;
  drawId: string | null;
  drawName: string | null;
  spentOn: string;
  createdAt: string;
};

export type NewExpenseInput = {
  category: ExpenseCategory;
  amount: number;
  note: string;
  drawId: string | null;
  spentOn: string | null;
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

async function accountingRequest<T>(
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
    `${API_BASE_URL}/admin/analytics/accounting${path}`,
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

export function getAccounting(
  signal?: AbortSignal,
): Promise<AccountingResponse> {
  return accountingRequest<AccountingResponse>("/summary", {
    signal,
  });
}

export function getExpenses(
  signal?: AbortSignal,
): Promise<{ expenses: Expense[] }> {
  return accountingRequest<{ expenses: Expense[] }>("/expenses", {
    signal,
  });
}

export function createExpense(
  input: NewExpenseInput,
): Promise<{ id: string }> {
  return accountingRequest<{ id: string }>("/expenses", {
    method: "POST",
    body: input,
  });
}

export function deleteExpense(id: string): Promise<{ ok: boolean }> {
  return accountingRequest<{ ok: boolean }>("/expenses/delete", {
    method: "POST",
    body: { id },
  });
}
