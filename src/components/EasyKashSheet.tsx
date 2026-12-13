// اختيار وسيلة الدفع ثم التحويل لصفحة الدفع الآمنة (EasyKash).
import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CreditCard, Smartphone, Store, ShieldCheck, Loader2, X } from "lucide-react";
import { formatEGP } from "@/lib/format";
import {
  startEasyKashPayment,
  METHOD_LABEL,
  type EasyKashMethod,
  type PaymentPurpose,
} from "@/lib/easykash";

const METHODS: { id: EasyKashMethod; hint: string; icon: typeof CreditCard }[] = [
  { id: "card", hint: "كارت ميزة (Meeza)", icon: CreditCard },
  { id: "mobile_wallet", hint: "فودافون كاش · إتصالات كاش · أورنج · وي", icon: Smartphone },
  { id: "kiosk", hint: "أمان / فوري — ادفع كاش من أقرب منفذ", icon: Store },
];

export function EasyKashSheet({
  amount,
  purpose,
  metadata,
  reference,
  title = "الدفع الإلكتروني",
  onClose,
}: {
  /** المبلغ بالقروش */
  amount: number;
  purpose: PaymentPurpose;
  metadata?: Record<string, unknown>;
  /** مرجع الدفع المسجّل في الطلب (لازم يفضل ثابت لربط العملية بالطلب) */
  reference?: string;
  title?: string;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<EasyKashMethod>("mobile_wallet");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const paymentRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    if (submitting.current) return;
    submitting.current = true;
    paymentRef.current ??= reference ?? `aho-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
    setLoading(true);
    setError(null);
    try {
      await startEasyKashPayment({ purpose, amountPiasters: amount, method, metadata, reference: paymentRef.current });
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر فتح صفحة الدفع");
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center">
      <div className="w-full max-w-md rounded-t-3xl bg-background p-5 sm:rounded-3xl">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-base font-black">{title}</h3>
          <button onClick={onClose} aria-label="إغلاق" className="p-1" disabled={loading}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs font-bold text-muted-foreground">
          المبلغ المستحق {formatEGP(amount)}
        </p>

        <div className="space-y-2">
          {METHODS.map((m) => {
            const Icon = m.icon;
            const selected = method === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-start transition ${
                  selected ? "border-[var(--brand)] bg-[var(--brand)]/5" : "border-border bg-card"
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-black">{METHOD_LABEL[m.id]}</span>
                  <span className="block text-[11px] text-muted-foreground">{m.hint}</span>
                </span>
                <span
                  className={`h-4 w-4 rounded-full border-2 ${
                    selected ? "border-[var(--brand)] bg-[var(--brand)]" : "border-border"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {error && <p className="mt-3 text-xs font-bold text-destructive">{error}</p>}
        {error && paymentRef.current && <Link to="/payment-result" search={{ ref: paymentRef.current }}
          className="mt-2 block text-sm font-bold text-primary">راجع حالة نفس عملية الدفع</Link>}

        <button
          type="button"
          onClick={pay}
          disabled={loading}
          className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] font-bold text-white shadow-brand disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "جاري تحويلك للدفع…" : `ادفع ${formatEGP(amount)}`}
        </button>

        <p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          دفع آمن عبر بوابة EasyKash — بياناتك لا تُحفظ في التطبيق
        </p>
      </div>
    </div>
  );
}
