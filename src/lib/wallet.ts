// AHO Pay wallet: balance, transactions and top-up.
// Talks to the backend first (/customer/wallet*) and falls back to a local
// ledger so the wallet stays usable until the endpoints ship.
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

const LS_KEY = "aho_wallet_v1";

type LocalWallet = { balance: number; updatedAt: string; txs: WalletTransaction[] };

const SEED: LocalWallet = {
  balance: 124_750,
  updatedAt: new Date().toISOString(),
  txs: [
    {
      id: "t1",
      title: "استرداد نقدي — طلب #1024",
      amount: 12_500,
      type: "refund",
      status: "completed",
      createdAt: new Date(Date.now() - 2 * 3600e3).toISOString(),
    },
    {
      id: "t2",
      title: "دفع — طلب #1020",
      amount: 89_000,
      type: "payment",
      status: "completed",
      createdAt: new Date(Date.now() - 26 * 3600e3).toISOString(),
    },
    {
      id: "t3",
      title: "شحن رصيد",
      amount: 200_000,
      type: "topup",
      status: "completed",
      createdAt: new Date(Date.now() - 8 * 86400e3).toISOString(),
    },
    {
      id: "t4",
      title: "سحب إلى محفظة موبايل",
      amount: 44_500,
      type: "withdraw",
      status: "pending",
      createdAt: new Date(Date.now() - 13 * 86400e3).toISOString(),
    },
  ],
};

function readLocal(): LocalWallet {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return SEED;
    const parsed = JSON.parse(raw) as LocalWallet;
    if (typeof parsed?.balance !== "number" || !Array.isArray(parsed.txs)) return SEED;
    return parsed;
  } catch {
    return SEED;
  }
}

function writeLocal(next: LocalWallet) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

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
    const balance = Number(w?.balance);
    if (Number.isFinite(balance)) {
      return {
        balance,
        updatedAt: w?.updatedAt ?? new Date().toISOString(),
        source: "server",
      };
    }
  } catch {
    /* fall back */
  }
  const local = readLocal();
  return { balance: local.balance, updatedAt: local.updatedAt, source: "local" };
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
    /* fall back */
  }
  return readLocal()
    .txs.slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

/**
 * Top up the wallet. amount is integer piasters.
 * paymentRef (optional) is the gateway reference — when sent, an
 * Idempotency-Key is attached so the backend can never apply it twice.
 */
export async function topUpWallet(
  amount: number,
  method = "card",
  paymentRef?: string,
): Promise<WalletState> {
  const headers: Record<string, string> =
    paymentRef ? { "Idempotency-Key": `topup-${paymentRef}` } : {};
  try {
    const res = await api<any>("/customer/wallet/topup", {
      method: "POST",
      headers,
      body: JSON.stringify({ amount, method, paymentRef }),
    });
    const w = res?.data ?? res?.wallet ?? res;
    const balance = Number(w?.balance);
    if (Number.isFinite(balance)) {
      return { balance, updatedAt: w?.updatedAt ?? new Date().toISOString(), source: "server" };
    }
  } catch {
    /* fall back to local ledger */
  }
  const local = readLocal();
  const now = new Date().toISOString();
  const next: LocalWallet = {
    balance: local.balance + amount,
    updatedAt: now,
    txs: [
      {
        id: `tx-${Date.now()}`,
        title: "شحن رصيد AHO Pay",
        amount,
        type: "topup",
        status: "completed",
        createdAt: now,
      },
      ...local.txs,
    ],
  };
  writeLocal(next);
  return { balance: next.balance, updatedAt: now, source: "local" };
}

/** Record a wallet payment locally (used when the backend has no wallet endpoint). */
export function recordLocalPayment(amount: number, title: string) {
  const local = readLocal();
  const now = new Date().toISOString();
  writeLocal({
    balance: Math.max(0, local.balance - amount),
    updatedAt: now,
    txs: [
      {
        id: `tx-${Date.now()}`,
        title,
        amount,
        type: "payment",
        status: "completed",
        createdAt: now,
      },
      ...local.txs,
    ],
  });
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
    id: `hold-${now}`,
    amount,
    reference,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + HOLD_TTL_MS).toISOString(),
  };

  try {
    const res = await api<any>("/customer/wallet/hold", {
      method: "POST",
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
    /* local hold is enough until the endpoint ships */
  }

  writeHolds([hold, ...readHolds()]);
  return { hold, duplicate: false };
}

/** Payment succeeded: turn the hold into a real deduction. */
export async function captureHold(hold: WalletHold, title: string) {
  // The server is the only authority: on failure the error propagates and no
  // local deduction is recorded, so a failed capture never shows as paid.
  void title;
  await api("/customer/wallet/capture", {
    method: "POST",
    body: JSON.stringify({ holdId: hold.id, reference: hold.reference }),
  });
  writeHolds(readHolds().filter((h) => h.id !== hold.id));
}

/** Payment failed or cancelled: give the reserved amount back. */
export async function releaseHold(hold: WalletHold) {
  try {
    await api("/customer/wallet/release", {
      method: "POST",
      body: JSON.stringify({ holdId: hold.id, reference: hold.reference }),
    });
  } catch {
    /* ignore */
  }
  writeHolds(readHolds().filter((h) => h.id !== hold.id));
}

/** One transaction by id (server first, local ledger fallback). */
export async function fetchWalletTransaction(id: string): Promise<WalletTransaction | null> {
  try {
    const res = await api<any>(`/customer/wallet/transactions/${id}`);
    const raw = res?.data?.transaction ?? res?.data ?? res?.transaction ?? res;
    if (raw && (raw._id || raw.id)) return normalizeTx(raw, 0);
  } catch {
    /* fall back */
  }
  const all = await fetchWalletTransactions();
  return all.find((t) => t.id === id) ?? null;
}
