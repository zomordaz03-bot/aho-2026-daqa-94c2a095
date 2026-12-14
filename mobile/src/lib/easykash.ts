import { api, type ApiOptions } from "./api";
import { accountOwner } from "./storage";

/**
 * EasyKash hosted checkout, shared with the website: the AHO web server
 * creates the payment session (keys stay server-side) and returns the
 * gateway page URL. The app opens it and then polls the payment status.
 */
export type EasyKashMethod = "card" | "mobile_wallet" | "kiosk";
export type IntentStatus = "pending" | "paid" | "failed" | "claimed";

async function call<T>(path: string, init: ApiOptions = {}): Promise<T> {
  return api<T>(path, { ...init, destination: "bridge" });
}

export function createOrderPayment(input: {
  orderId: string;
  amountPiasters: number;
  method: EasyKashMethod;
  reference: string;
}) {
  return call<{ reference: string; redirectUrl: string }>("/api/payments/easykash", {
    method: "POST",
    body: JSON.stringify({
      purpose: "order",
      method: input.method,
      reference: input.reference,
      metadata: { orderId: input.orderId, source: "mobile" },
    }),
  });
}

type Payment = {
  reference: string;
  status: IntentStatus;
  purpose: "wallet_topup" | "order" | "plus_subscription";
  amountPiasters: number;
  metadata: { orderId?: string; plan?: string; cycle?: string };
};

export async function fetchPaymentStatus(reference: string) {
  const owner = accountOwner();
  const payment = await call<Payment>(`/api/payments/easykash?reference=${encodeURIComponent(reference)}`);
  if (payment.reference !== reference || owner !== accountOwner()) throw new Error("Payment changed");
  return payment.status === "paid" ? settlePayment(reference) : payment;
}

async function settlePayment(reference: string) {
  const owner = accountOwner();
  const payment = await call<Payment>("/api/payments/easykash", {
    method: "PUT", timeoutMs: 30000, retry: false,
    body: JSON.stringify({ reference }),
  });
  if (owner !== accountOwner() || payment.status !== "claimed" || payment.reference !== reference) throw new Error("Settlement pending");
  return payment;
}

// Recover a gateway return even if the OS closed the checkout screen.
export async function recoverPayments() {
  const owner = accountOwner();
  const pending = await call<Payment[]>("/api/payments/easykash?pending=1");
  for (const payment of pending) {
    if (accountOwner() !== owner) return false;
    if (payment.status === "paid") await settlePayment(payment.reference).catch(() => null);
  }
  return pending.length > 0 && accountOwner() === owner;
}

/** AHO Pay top-up through the same EasyKash gateway the website uses. */
export function createWalletTopup(input: { amountPiasters: number; method: EasyKashMethod; reference: string }) {
  return call<{ reference: string; redirectUrl: string }>("/api/payments/easykash", {
    method: "POST",
    body: JSON.stringify({
      purpose: "wallet_topup",
      amountPiasters: input.amountPiasters,
      method: input.method,
      reference: input.reference,
      metadata: { source: "mobile" },
    }),
  });
}

export function createPlusPayment(input: { plan: "single" | "family"; cycle: "monthly" | "yearly"; method: EasyKashMethod; reference: string }) {
  return call<{ reference: string; redirectUrl: string }>("/api/payments/easykash", {
    method: "POST", body: JSON.stringify({ purpose: "plus_subscription", method: input.method,
      reference: input.reference, metadata: { plan: input.plan, cycle: input.cycle } }),
  });
}
