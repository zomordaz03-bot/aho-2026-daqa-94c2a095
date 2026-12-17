// Shared by the payment result screen and the foreground recovery watcher.
import { settleIntent, fetchPendingIntents, type PaymentIntent } from "@/lib/easykash";

export function settlementMessage(intent: PaymentIntent): string | null {
  if (intent.status !== "claimed" || intent.settled !== true) return null;
  switch (intent.purpose) {
    case "wallet_topup": return "تم شحن رصيد AHO Pay";
    case "plus_subscription": return "تم تفعيل اشتراك AHO Plus";
    case "order": return "تم دفع طلبك بنجاح";
  }
}

export async function settlePendingPayments(): Promise<
  { reference: string; text: string; intent: PaymentIntent }[]
> {
  const pending = await fetchPendingIntents();
  const done: { reference: string; text: string; intent: PaymentIntent }[] = [];
  for (const intent of pending) {
    const settled = await settleIntent(intent.reference).catch(() => null);
    if (!settled || settled.reference !== intent.reference || settled.newlySettled !== true) continue;
    const text = settlementMessage(settled);
    if (text) done.push({ reference: settled.reference, text, intent: settled });
  }
  return done;
}
