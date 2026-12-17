import { api } from "./api";
import type { PaymentState } from "./payment-settlement";

/**
 * EasyKash hosted checkout, shared with the website: the AHO web server
 * creates the payment session (keys stay server-side) and returns the
 * gateway page URL. The app opens it and then polls the payment status.
 */
export type EasyKashMethod = "card" | "mobile_wallet" | "kiosk";
export type IntentStatus = "pending" | "paid" | "failed" | "claimed";

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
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

export function fetchPaymentStatus(reference: string, resume = false) {
  return call<PaymentState>(`/api/payments/easykash?reference=${encodeURIComponent(reference)}${resume ? "&resume=1" : ""}`);
}

export function settlePayment(reference: string) {
  return call<PaymentState>("/api/payments/easykash", {
    method: "PUT",
    body: JSON.stringify({ reference }),
  });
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

export function fetchPendingPayments() {
  return call<PaymentState[]>("/api/payments/easykash?pending=1");
}
