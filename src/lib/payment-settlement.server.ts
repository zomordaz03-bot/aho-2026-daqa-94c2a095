// Settle only confirmed intents. A database-backed lease coordinates web/native
// callers; a stable upstream idempotency key protects retries after uncertain
// network outcomes, including a crash between the wallet/order write and the CAS.
import { paymentApiUrl } from "./payment-environment.server";

export type SettlementRow = {
  reference: string;
  purpose: string;
  amount_piasters: number;
  status: string;
  payment_method: string | null;
  provider_reference: string | null;
  metadata: Record<string, unknown> | null;
};

export type SettlementStore = {
  read(): Promise<SettlementRow | null>;
  acquire(row: SettlementRow, token: string, until: number): Promise<boolean>;
  complete(row: SettlementRow, token: string, at: string): Promise<SettlementRow | null>;
  release(row: SettlementRow, token: string): Promise<void>;
};
export type SettlementResult =
  | { status: 200; row: SettlementRow; newlySettled: boolean }
  | { status: 404 | 409 | 503 };

export function isSettled(row: SettlementRow) {
  return row.status === "claimed" && typeof row.metadata?.["settledAt"] === "string";
}

export async function settlePayment(
  store: SettlementStore,
  apply: (row: SettlementRow) => Promise<void>,
  now = Date.now,
  token = crypto.randomUUID(),
): Promise<SettlementResult> {
  const row = await store.read();
  if (!row) return { status: 404 };
  if (isSettled(row)) return { status: 200, row, newlySettled: false };
  // Old "claimed" rows are ambiguous: never replay them from a browser.
  if (row.status !== "paid" || !row.provider_reference) return { status: 409 };
  const time = now();
  if (Number(row.metadata?.["settlementLeaseUntil"] ?? 0) > time) return { status: 409 };
  if (!(await store.acquire(row, token, time + 60_000))) return { status: 409 };
  try {
    await apply(row);
    const settled = await store.complete(row, token, new Date(now()).toISOString());
    return settled ? { status: 200, row: settled, newlySettled: true } : { status: 503 };
  } catch {
    // A lost/ambiguous response may mean the effect already happened. Recovery
    // always uses exactly the same upstream key and never a fresh payment.
    await store.release(row, token).catch(() => {});
    return { status: 503 };
  }
}

type RecordValue = Record<string, unknown>;
const record = (x: unknown): RecordValue | undefined =>
  x && typeof x === "object" && !Array.isArray(x) ? x as RecordValue : undefined;

export async function applyPaymentEffect(
  row: SettlementRow,
  authorization: string,
  plusConfirmed: () => Promise<boolean>,
  fetcher: typeof fetch = fetch,
) {
  if (row.purpose === "plus_subscription") {
    // The verified callback activates Plus in the database; never activate from
    // a client request or accept an unrelated, already-active subscription.
    if (!(await plusConfirmed())) throw new Error("Subscription not verified");
    return;
  }
  // Do not enable financial writes until the isolated upstream has proved
  // idempotency for both documented endpoints, including ambiguous timeouts.
  if (process.env["EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED"] !== "true") throw new Error("Settlement integration not enabled");

  const orderId = row.metadata?.["orderId"];
  const order = row.purpose === "order";
  if (order && (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(orderId))) throw new Error("Order missing");
  if (!order && row.purpose !== "wallet_topup") throw new Error("Unknown payment purpose");
  if (!row.provider_reference || !Number.isSafeInteger(row.amount_piasters) || row.amount_piasters <= 0) throw new Error("Invalid intent");
  const method = row.payment_method === "mobile_wallet" ? "wallet" : row.payment_method;
  if (order && method !== "card" && method !== "wallet" && method !== "kiosk") throw new Error("Invalid payment method");
  const path = order ? `/customer/orders/${orderId}/pay` : "/customer/wallet/topup";
  // Keep the established keys, including for migrated clients. Do not generate
  // new keys on errors or retry with another endpoint.
  const key = order ? `pay-${orderId}` : `topup-${row.reference}`;
  const headers = { authorization, accept: "application/json", "content-type": "application/json", "Idempotency-Key": key };
  const res = await fetcher(paymentApiUrl() + path, {
    method: "POST", headers, redirect: "manual", signal: AbortSignal.timeout(12_000),
    body: JSON.stringify(order
      ? { paymentRef: row.reference, method }
      : { amount: row.amount_piasters, method: "easykash", paymentRef: row.reference }),
  });
  const box = record(await res.json().catch(() => null));
  const data = record(box?.["data"]) ?? box;
  if (!res.ok || !box || box["ok"] === false || box["success"] === false || data?.["ok"] === false || data?.["success"] === false) throw new Error("Effect unconfirmed");
  if (order) {
    // An HTTP 200 or generic successful JSON can still represent a queued or
    // unpaid order. Verify the same order and payment reference by readback.
    const read = await fetcher(`${paymentApiUrl()}/customer/orders/${orderId}`, {
      headers: { authorization, accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(8_000),
    });
    const result = record(await read.json().catch(() => null));
    const actual = record(result?.["data"]) ?? result;
    if (!read.ok || (actual?.["_id"] ?? actual?.["id"]) !== orderId ||
        actual?.["paymentRef"] !== row.reference || actual?.["paymentStatus"] !== "paid") throw new Error("Order payment not verified");
  } else {
    const wallet = record(data?.["wallet"]) ?? data;
    const balance = wallet?.["balance"];
    const receipt = record(data?.["transaction"]) ?? data;
    const reference = receipt?.["paymentRef"] ?? receipt?.["reference"];
    if (reference != null && reference !== row.reference) throw new Error("Wrong wallet payment reference");
    const status = receipt?.["status"];
    if (status != null && !["completed", "paid", "succeeded", "success"].includes(String(status))) throw new Error("Wallet posting not confirmed");
    if (!((typeof balance === "number" && Number.isSafeInteger(balance) && balance >= 0) ||
        (reference === row.reference && status != null))) throw new Error("Wallet posting not confirmed");
  }
}
