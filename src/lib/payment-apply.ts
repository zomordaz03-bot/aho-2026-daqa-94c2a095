import { claimIntent, fetchPendingIntents, type PaymentIntent } from "@/lib/easykash";

export async function applyIntent(intent: PaymentIntent): Promise<string> {
  const settled = await claimIntent(intent.reference);
  if (settled.status !== "claimed" || settled.reference !== intent.reference) {
    throw new Error("تأكيد الدفع قيد المعالجة");
  }
  if (settled.purpose === "wallet_topup") return "تم شحن رصيد AHO Pay";
  if (settled.purpose === "plus_subscription") return "تم تفعيل اشتراك AHO Plus";
  return "تم دفع طلبك بنجاح";
}

/**
 * بيلقط أي عملية اتأكّد دفعها من البوابة والعميل لسه مرجعش لصفحة النتيجة
 * (زي الدفع من تطبيق المحفظة) وبيطبّقها. بيرجّع رسائل النجاح.
 */
export async function settlePendingPayments(): Promise<
  { reference: string; text: string; intent: PaymentIntent }[]
> {
  const pending = await fetchPendingIntents().catch(() => []);
  const done: { reference: string; text: string; intent: PaymentIntent }[] = [];
  for (const intent of pending) {
    const text = await applyIntent(intent).catch(() => null);
    if (text) done.push({ reference: intent.reference, text, intent });
  }
  return done;
}
