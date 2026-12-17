/**
 * What the main button on a payment screen does at each stage.
 *
 * - choose:  start (or safely re-send, same reference) the hosted payment.
 * - waiting: reopen the same gateway page — never a second charge. When the
 *            screen was resumed without the page link, check the status instead.
 * - failed:  the gateway said the payment did not go through — start a fresh
 *            attempt with a NEW reference so it can't collide with the old one.
 * - review:  money may have moved but the effect isn't confirmed — no retry,
 *            send the customer to support with the reference.
 */
export type PayStage = "choose" | "opening" | "waiting" | "review" | "failed";
export type PayAction = "pay" | "busy" | "reopen" | "check" | "retry" | "support";

export function primaryPayAction(stage: PayStage, hasGatewayLink: boolean): PayAction {
  switch (stage) {
    case "choose": return "pay";
    case "opening": return "busy";
    case "waiting": return hasGatewayLink ? "reopen" : "check";
    case "failed": return "retry";
    case "review": return "support";
  }
}

export const PAY_ACTION_LABEL: Record<Exclude<PayAction, "pay" | "busy">, string> = {
  reopen: "افتح صفحة الدفع تاني",
  check: "راجع حالة الدفع",
  retry: "جرّب تاني بوسيلة دفع تانية",
  support: "تواصل مع الدعم",
};
