// AHO Pay wallet: balance, transactions and top-up.
// Monetary balances, ledger entries and captures are authoritative on the server.
import { api } from "@/lib/api";

export type WalletTxType = "topup" | "payment" | "refund" | "withdraw";
export type WalletTxStatus = "completed" | "pending" | "failed";

export type WalletTransaction = {
  id: string;
  title: string;
  /** integer piasters */
  amount: number;
  type: WalletTxType;
  status: WalletTxStatus;
  createdAt: string; // ISO
  reference?: string;
};

export type WalletState = {
  /** integer piasters */
  balance: number;
  updatedAt: string; // ISO
  source: "server" | "local";
};

function normalizeTx(raw: any, i: number): WalletTransaction {
  const type: WalletTxType = ["topup", "payment", "refund", "withdraw"].includes(raw?.type)
    ? raw.type
    : raw?.direction === "in"
      ? "topup"
      : "payment";
  const status: WalletTxStatus = ["completed", "pending", "failed"].includes(raw?.status)
    ? raw.status
    : "completed";
  return {
    id: String(raw?._id ?? raw?.id ?? `tx-${i}`),
    title: raw?.title ?? raw?.description ?? txTypeLabel(type),
    amount: Number(raw?.amount ?? 0),
    type,
    status,
    createdAt: raw?.createdAt ?? raw?.date ?? new Date().toISOString(),
    reference: raw?.orderId ?? raw?.reference,
  };
}

export function txTypeLabel(t: WalletTxType) {
  return t === "topup"
    ? "شحن رصيد"
    : t === "refund"
      ? "استرداد"
      : t === "withdraw"
        ? "سحب"
        : "دفع طلب";
}

export function txStatusLabel(s: WalletTxStatus) {
  return s === "completed" ? "مكتملة" : s === "pending" ? "قيد التنفيذ" : "فشلت";
}

export function isCredit(t: WalletTxType) {
  return t === "topup" || t === "refund";
}

export async function fetchWallet(): Promise<WalletState> {
  try {
    const res = await api<any>("/customer/wallet");
    const w = res?.data ?? res?.wallet ?? res;
    const balance = w?.balance;
    if (typeof balance === "number" && Number.isSafeInteger(balance) && balance >= 0) {
      return {
        balance,
        updatedAt: w?.updatedAt ?? new Date().toISOString(),
        source: "server",
      };
    }
  } catch {
    // No local balance or demo records for a real wallet.
  }
  throw new Error("الرصيد غير متاح دلوقتي");
}

export type TxFilters = {
  status?: WalletTxStatus | "all";
  type?: WalletTxType | "all";
  from?: string; // yyyy-mm-dd
  to?: string; // yyyy-mm-dd
};

export function filterTransactions(txs: WalletTransaction[], f: TxFilters) {
  const fromTs = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  const toTs = f.to ? new Date(`${f.to}T23:59:59`).getTime() : null;
  return txs.filter((t) => {
    if (f.status && f.status !== "all" && t.status !== f.status) return false;
    if (f.type && f.type !== "all" && t.type !== f.type) return false;
    const ts = new Date(t.createdAt).getTime();
    if (fromTs && ts < fromTs) return false;
    if (toTs && ts > toTs) return false;
    return true;
  });
}

export async function fetchWalletTransactions(): Promise<WalletTransaction[]> {
  try {
    const res = await api<any>("/customer/wallet/transactions");
    const list = res?.data?.transactions ?? res?.transactions ?? res?.data ?? res;
    if (Array.isArray(list)) return list.map(normalizeTx);
  } catch {
    // No local balance or demo records for a real wallet.
  }
  throw new Error("سجل المعاملات غير متاح دلوقتي");
}

/* ------------------------------------------------------------------ */
/* Holds: reserve the amount the moment payment starts so a retry or a  */
/* double click can't deduct the balance twice.                         */
/* ------------------------------------------------------------------ */

const HOLDS_KEY = "aho_wallet_holds_v1";
const HOLD_TTL_MS = 10 * 60 * 1000;

export type WalletHold = {
  id: string;
  amount: number;
  reference: string;
  createdAt: string;
  expiresAt: string;
};

function readHolds(): WalletHold[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HOLDS_KEY);
    const list = raw ? (JSON.parse(raw) as WalletHold[]) : [];
    const now = Date.now();
    return Array.isArray(list) ? list.filter((h) => +new Date(h.expiresAt) > now) : [];
  } catch {
    return [];
  }
}

function writeHolds(list: WalletHold[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HOLDS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function activeHolds(): WalletHold[] {
  return readHolds();
}

/** Balance usable by the customer = balance - amounts on hold. */
export function availableBalance(balance: number) {
  return Math.max(0, balance - readHolds().reduce((s, h) => s + h.amount, 0));
}

/**
 * Reserve `amount` piasters for `reference`. Idempotent: calling twice with the
 * same reference returns the same hold instead of reserving twice.
 */
export async function holdWalletAmount(
  amount: number,
  reference: string,
): Promise<{ hold: WalletHold; duplicate: boolean }> {
  const existing = readHolds().find((h) => h.reference === reference);
  if (existing) return { hold: existing, duplicate: true };

  const now = Date.now();
  let hold: WalletHold = {
    id: "",
    amount,
    reference,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + HOLD_TTL_MS).toISOString(),
  };

  try {
    const res = await api<any>("/customer/wallet/hold", {
      method: "POST",
      headers: { "Idempotency-Key": `hold-${reference}` },
      body: JSON.stringify({ amount, reference }),
    });
    const h = res?.data?.hold ?? res?.data ?? res?.hold ?? res;
    if (h?._id || h?.id) {
      hold = {
        ...hold,
        id: String(h._id ?? h.id),
        expiresAt: h.expiresAt ?? hold.expiresAt,
      };
    }
  } catch {
    throw new Error("مقدرناش نأكد حجز الرصيد");
  }
  if (!hold.id) throw new Error("مقدرناش نأكد حجز الرصيد");

  writeHolds([hold, ...readHolds()]);
  return { hold, duplicate: false };
}

/** Payment succeeded: turn the hold into a real deduction. */
export async function captureHold(hold: WalletHold, title?: string) {
  // The server is the only authority: nothing is recorded locally unless the server confirms the capture.
  void title;
  try {
    const result = await api<{ ok?: boolean; success?: boolean; status?: string }>("/customer/wallet/capture", {
      method: "POST",
      headers: { "Idempotency-Key": `capture-${hold.id}` },
      body: JSON.stringify({ holdId: hold.id, reference: hold.reference }),
    });
    if (result?.ok === false || result?.success === false || (result?.status && !["paid", "captured", "completed", "success", "succeeded"].includes(result.status))) throw new Error("Capture not confirmed");
  } catch {
    throw new Error("تأكيد الخصم لسه قيد المراجعة");
  }
  writeHolds(readHolds().filter((h) => h.id !== hold.id));
}

/** Payment failed or cancelled: give the reserved amount back. */
export async function releaseHold(hold: WalletHold): Promise<boolean> {
  try {
    const result = await api<{ ok?: boolean; success?: boolean }>("/customer/wallet/release", {
      method: "POST",
      headers: { "Idempotency-Key": `release-${hold.id}` },
      body: JSON.stringify({ holdId: hold.id, reference: hold.reference }),
    });
    if (result?.ok === false || result?.success === false) return false;
  } catch {
    return false;
  }
  writeHolds(readHolds().filter((h) => h.id !== hold.id));
  return true;
}

/** One transaction by id (server first, local ledger fallback). */
export async function fetchWalletTransaction(id: string): Promise<WalletTransaction | null> {
  try {
    const res = await api<any>(`/customer/wallet/transactions/${id}`);
    const raw = res?.data?.transaction ?? res?.data ?? res?.transaction ?? res;
    if (raw && (raw._id || raw.id)) return normalizeTx(raw, 0);
  } catch {
    // No local balance or demo records for a real wallet.
  }
  const all = await fetchWalletTransactions();
  return all.find((t) => t.id === id) ?? null;
}
