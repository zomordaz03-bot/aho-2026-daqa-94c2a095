// صفحة العودة من بوابة الدفع: بتتابع حالة العملية وبتطبّق نتيجتها مرة واحدة.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, Loader2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { formatEGP } from "@/lib/format";
import { settleIntent, fetchIntent, type PaymentIntent } from "@/lib/easykash";
import { matchingResumeUrl } from "../../shared/hosted-payment";
import { settlementMessage } from "@/lib/payment-apply";
import { PLUS_QUERY_KEY } from "@/lib/plus";
import { notifications } from "@/lib/notifications";

type Phase = "checking" | "success" | "failed" | "pending";

export const Route = createFileRoute("/_app/payment-result")({
  validateSearch: (search: Record<string, unknown>) => ({ ref: String(search["ref"] ?? "") }),
  head: () => ({
    meta: [
      { title: "نتيجة الدفع — AHO" },
      { name: "description", content: "تأكيد عملية الدفع الإلكتروني في تطبيق AHO." },
      { property: "og:title", content: "نتيجة الدفع — AHO" },
      { property: "og:description", content: "تأكيد عملية الدفع الإلكتروني في تطبيق AHO." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaymentResultPage,
});

function PaymentResultPage() {
  const { ref } = Route.useSearch();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>("checking");
  const [message, setMessage] = useState("بنأكد عملية الدفع مع البنك…");
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reopenBusy = useRef(false);

  useEffect(() => {
    if (!ref) {
      setPhase("failed");
      setMessage("رابط غير صالح");
      return;
    }
    let stop = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setIntent(null);
    setPhase("checking");
    setMessage("بنراجع حالة عملية الدفع…");
    const tick = async () => {
      if (stop) return;
      tries += 1;
      try {
        let current = await fetchIntent(ref);
        if (stop) return;
        if (current.reference !== ref) throw new Error("Unexpected payment reference");
        setIntent(current);
        if (current.status === "paid") {
          current = await settleIntent(ref);
          if (stop) return;
          if (current.reference !== ref) throw new Error("Unexpected payment reference");
          setIntent(current);
        }
        const text = settlementMessage(current);
        if (text) {
          void qc.invalidateQueries({ queryKey: ["wallet"] });
          void qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
          void qc.invalidateQueries({ queryKey: ["orders"] });
          void qc.invalidateQueries({ queryKey: PLUS_QUERY_KEY });
          if (current.newlySettled) notifications.push({
            kind: "payment", status: "success", title: text, body: formatEGP(current.amountPiasters),
            href: current.purpose === "order" ? "/orders" : "/wallet",
          });
          setMessage(text);
          setPhase("success");
          return;
        }
        if (current.status === "claimed") {
          setMessage("مش قادرين نأكد التسوية دي. احتفظ برقم العملية وتواصل مع الدعم، وما تدفعش تاني.");
          setPhase("pending");
          return;
        }
        if (current.status === "failed") {
          setMessage("الدفع لم يكتمل. لو المبلغ اتخصم، راجع الدعم برقم العملية قبل أي محاولة جديدة.");
          setPhase("failed");
          return;
        }
      } catch {
        // A transient or uncertain result is not a failed charge.
      }
      if (stop) return;
      if (tries >= 9) {
        setMessage("تأكيد الدفع لسه قيد المراجعة. ما تدفعش تاني؛ تقدر تراجع الحالة بنفس رقم العملية.");
        setPhase("pending");
      } else {
        timer = setTimeout(tick, 5000);
      }
    };
    void tick();
    return () => {
      stop = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [ref, qc, attempt]);


  const reopen = async () => {
    if (!ref || !intent || intent.status !== "pending" || reopenBusy.current) return;
    reopenBusy.current = true;
    try {
      const current = await fetchIntent(ref, true);
      const url = matchingResumeUrl(current, {
        reference: ref, purpose: intent.purpose,
        orderId: typeof intent.metadata["orderId"] === "string" ? intent.metadata["orderId"] : undefined,
      });
      if (url) { window.location.assign(url); return; }
      if (current.status === "paid" || current.status === "claimed") setAttempt(v => v + 1);
      else setMessage("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } catch {
      setMessage("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } finally { reopenBusy.current = false; }
  };

  const backTo =
    intent?.purpose === "order" ? "/orders" : intent?.purpose === "plus_subscription" ? "/aho-plus" : "/wallet";

  return (
    <div className="pb-32">
      <PageHeader title="نتيجة الدفع" subtitle="AHO Pay · دفع آمن" />
      <div className="px-5">
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
          {phase === "checking" && <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />}
          {phase === "success" && <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />}
          {phase === "failed" && <XCircle className="mx-auto h-12 w-12 text-destructive" />}
          {phase === "pending" && <Clock3 className="mx-auto h-12 w-12 text-amber-600" />}

          <p className="mt-4 text-base font-black">{message}</p>
          {ref && (
            <p className="mt-1 text-xs font-bold text-muted-foreground">
              {intent && `المبلغ ${formatEGP(intent.amountPiasters)} · `}رقم العملية {ref}
            </p>
          )}

          <div className="mt-6 space-y-2">
            {intent?.status === "pending" && phase === "pending" &&
              <button type="button" className="h-11 w-full rounded-xl border border-border" onClick={() => void reopen()}>افتح نفس جلسة الدفع</button>}
            {phase === "pending" && <button type="button" className="h-11 w-full rounded-xl border border-border" onClick={() => setAttempt(v => v + 1)}>راجع حالة الدفع</button>}
            <button
              type="button"
              onClick={() => nav({ to: backTo })}
              className="h-12 w-full rounded-xl bg-[var(--brand)] font-bold text-white"
            >
              {phase === "success" ? "تمام" : "رجوع"}
            </button>
            <Link
              to="/home"
              className="flex h-11 w-full items-center justify-center rounded-xl border border-border text-sm font-bold"
            >
              الرئيسية
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
