// صفحة العودة من بوابة الدفع: بتتابع حالة العملية وبتطبّق نتيجتها مرة واحدة.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { formatEGP } from "@/lib/format";
import { fetchIntent, type PaymentIntent } from "@/lib/easykash";
import { applyIntent } from "@/lib/payment-apply";
import { PLUS_QUERY_KEY } from "@/lib/plus";
import { notifications } from "@/lib/notifications";

type Phase = "checking" | "success" | "failed";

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


  useEffect(() => {
    if (!ref) {
      setPhase("failed");
      setMessage("رابط غير صالح");
      return;
    }
    setPhase("checking");
    setIntent(null);
    setMessage("بنأكد عملية الدفع مع البنك…");
    let stop = false;
    let tries = 0;

    const tick = async () => {
      if (stop) return;
      tries += 1;
      try {
        const current = await fetchIntent(ref);
        if (stop) return;
        setIntent(current);

        if (current.status === "paid") {
          const text = await applyIntent(current);
          if (stop) return;
          qc.invalidateQueries({ queryKey: ["orders"] });
          qc.invalidateQueries({ queryKey: ["wallet"] });
          qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
          qc.invalidateQueries({ queryKey: PLUS_QUERY_KEY });
          notifications.push({
            kind: "payment",
            status: "success",
            title: text,
            body: formatEGP(current.amountPiasters),
            href: current.purpose === "order" ? "/orders" : "/wallet",
          });
          setMessage(text);
          setPhase("success");
          return;
        }

        if (current.status === "claimed") {
          setMessage("تم تنفيذ العملية بالفعل");
          setPhase("success");
          return;
        }

        if (current.status === "failed") {
          setMessage("لم يكتمل الدفع.");
          setPhase("failed");
          return;
        }
      } catch {
        /* keep polling */
      }

      if (tries > 40) {
        setMessage("لسه مستنيين تأكيد البنك. هنحدّث حالتك أول ما يوصل التأكيد.");
        setPhase("failed");
        return;
      }
      if (!stop) window.setTimeout(tick, 3000);
    };

    void tick();
    return () => {
      stop = true;
    };
  }, [ref, qc]);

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

          <p className="mt-4 text-base font-black">{message}</p>
          {intent && (
            <p className="mt-1 text-xs font-bold text-muted-foreground">
              المبلغ {formatEGP(intent.amountPiasters)} · رقم العملية {intent.reference}
            </p>
          )}

          <div className="mt-6 space-y-2">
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
