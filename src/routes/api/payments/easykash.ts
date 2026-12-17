// Create and read EasyKash payment intents for the signed-in customer.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { customerSession, ownedOrder } from "@/lib/customer-session";
import { PAYMENT_RETURN_ORIGIN } from "@/lib/backend-config";
import { paymentSchema as createSchema, paymentTerms } from "@/lib/security-policy";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

type SessionUser = { id: string; name?: string | null; phone?: string | null; email?: string | null };

const claimSchema = z.object({ reference: z.string().min(8).max(64) });

const SELECT =
  "reference, purpose, amount_piasters, status, payment_method, provider_reference, metadata, created_at";

type Row = {
  reference: string;
  purpose: string;
  amount_piasters: number;
  status: string;
  payment_method: string | null;
  provider_reference: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

const safelyReopens = (row: Pick<Row, "purpose">) =>
  process.env["EASYKASH_SAFE_SESSION_REOPEN_VERIFIED"] === "true" &&
  (row.purpose === "plus_subscription" || process.env["EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED"] === "true");

const shape = (r: Omit<Row, "created_at">) => ({
  reference: r.reference,
  purpose: r.purpose,
  amountPiasters: r.amount_piasters,
  status: r.status,
  paymentMethod: r.payment_method,
  providerReference: r.provider_reference,
  metadata: Object.fromEntries(Object.entries(r.metadata ?? {}).filter(([k]) => !k.startsWith("settlement") && k !== "settledAt" && k !== "checkoutUrl")),
  settled: r.status === "claimed" && typeof r.metadata?.["settledAt"] === "string",
});

export const Route = createFileRoute("/api/payments/easykash")({
  server: {
    handlers: {
      // Status of one intent (used by the return page while it waits for the gateway).
      GET: async ({ request }) => {
        const { paymentApiUrl } = await import("@/lib/payment-environment.server");
        const session = await customerSession(request, paymentApiUrl());
        const user = session.user;
        if (!user) return json({ ok: false, error: session.status === 503 ? "الخدمة غير متاحة" : "غير مصرح" }, session.status);

        const params = new URL(request.url).searchParams;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Payments confirmed by the gateway that the app hasn't applied yet
        // (e.g. the customer paid inside their wallet app and never came back).
        if (params.get("pending") === "1") {
          const { data, error } = await supabaseAdmin
            .from("payment_intents")
            .select(SELECT)
            .eq("external_user_id", user.id)
            .eq("status", "paid")
            .order("created_at", { ascending: true })
            .limit(10);
          if (error) return json({ ok: false, error: "تعذر قراءة حالة الدفع" }, 500);
          return json({ ok: true, data: ((data ?? []) as Row[]).map(shape) });
        }

        const reference = params.get("reference");
        if (!reference) return json({ ok: false, error: "طلب غير صالح" }, 400);

        const { data, error } = await supabaseAdmin
          .from("payment_intents")
          .select(SELECT)
          .eq("reference", reference)
          .eq("external_user_id", user.id)
          .maybeSingle();

        if (error) return json({ ok: false, error: "تعذر قراءة حالة الدفع" }, 500);
        if (!data) return json({ ok: false, error: "عملية الدفع غير موجودة" }, 404);
        const row = data as Row;
        if (params.get("resume") === "1") {
          const { resumableHostedUrl } = await import("@/lib/payment-resume.server");
          return json({ ok: true, data: {
            ...shape(row),
            resumeUrl: resumableHostedUrl(row, safelyReopens(row)) ?? undefined,
          } });
        }
        return json({ ok: true, data: shape(row) });
      },

      POST: async ({ request }) => {
        const { paymentApiUrl } = await import("@/lib/payment-environment.server");
        const session = await customerSession(request, paymentApiUrl());
        const user = session.user;
        if (!user) return json({ ok: false, error: session.status === 503 ? "الخدمة غير متاحة" : "غير مصرح" }, session.status);

        const parsed = createSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ ok: false, error: "بيانات الدفع غير صالحة" }, 400);
        const p = parsed.data;
        if (p.purpose !== "plus_subscription" && process.env["EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED"] !== "true") {
          return json({ ok: false, error: "الدفع الإلكتروني غير متاح مؤقتًا" }, 503);
        }
        let terms: ReturnType<typeof paymentTerms>;
        try {
          const order = p.purpose === "order" && p.metadata?.orderId
            ? await ownedOrder(request, user.id, p.metadata.orderId, paymentApiUrl()) : null;
          terms = paymentTerms(p, order ?? undefined);
        } catch { return json({ ok: false, error: "تعذر التحقق من قيمة الطلب أو الباقة" }, 409); }

        const reference =
          p.reference ?? `aho-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
        const returnOrigin = process.env["AHO_PAYMENT_STAGING_RETURN_ORIGIN"] ?? PAYMENT_RETURN_ORIGIN;
        const returnUrl = new URL("/payment-result", returnOrigin);
        if (returnUrl.protocol !== "https:" || returnUrl.username || returnUrl.password) return json({ ok: false }, 503);
        returnUrl.searchParams.set("ref", reference);
        const redirectUrl = returnUrl.href;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: insertError } = await supabaseAdmin.from("payment_intents").insert({
          reference,
          external_user_id: user.id,
          purpose: p.purpose,
          amount_piasters: terms.amount,
          payment_method: p.method,
          metadata: terms.metadata as never,
          redirect_url: redirectUrl,
        });
        if (insertError) {
          // Retry an interrupted response without creating a second hosted page.
          if (insertError.code === "23505" && p.reference) {
            const { data: prior } = await supabaseAdmin.from("payment_intents")
              .select(SELECT).eq("reference", reference).eq("external_user_id", user.id).maybeSingle();
            const recorded = prior as Row | null;
            const { resumableHostedUrl } = await import("@/lib/payment-resume.server");
            const link = recorded && resumableHostedUrl(recorded, safelyReopens(recorded));
            if (recorded?.status === "pending" && recorded.purpose === p.purpose &&
                recorded.payment_method === p.method && recorded.amount_piasters === terms.amount &&
                Object.entries(terms.metadata).every(([key, value]) => recorded.metadata?.[key] === value) &&
                recorded.provider_reference && typeof link === "string") {
              return json({ ok: true, data: { reference, redirectUrl: link } });
            }
            return json({ ok: false, error: "العملية موجودة. راجع الحالة بنفس المرجع قبل المحاولة تاني" }, 409);
          }
          return json({ ok: false, error: "تعذر بدء عملية الدفع" }, 503);
        }

        try {
          const { createEasyKashPayment } = await import("@/lib/easykash.server");
          const result = await createEasyKashPayment({
            amountPiasters: terms.amount,
            method: p.method,
            reference,
            redirectUrl,
            customer: { name: user.name, email: user.email, mobile: user.phone },
          });

          const { data: saved, error: saveError } = await supabaseAdmin
            .from("payment_intents")
            .update({
              provider_reference: result.providerReference,
              metadata: { ...terms.metadata, checkoutUrl: result.redirectUrl } as never,
              updated_at: new Date().toISOString(),
            })
            .eq("reference", reference).eq("external_user_id", user.id).eq("status", "pending")
            .select("reference").maybeSingle();
          if (saveError || !saved || !result.providerReference) {
            return json({ ok: false, error: "تعذر حفظ مرجع بوابة الدفع، لم يتم فتح صفحة الدفع" }, 503);
          }

          return json({ ok: true, data: { reference, redirectUrl: result.redirectUrl } });
        } catch (e) {
          await supabaseAdmin
            .from("payment_intents")
            .update({ status: "failed", updated_at: new Date().toISOString() })
            .eq("reference", reference).eq("external_user_id", user.id).eq("status", "pending");
          const message = "تعذر فتح صفحة الدفع";
          return json({ ok: false, error: message }, 502);
        }
      },

      // Browser and native clients request settlement, not an early claim.
      PUT: async ({ request }) => {
        const { paymentApiUrl } = await import("@/lib/payment-environment.server");
        const session = await customerSession(request, paymentApiUrl());
        const user = session.user;
        const authorization = request.headers.get("authorization");
        if (!user || !authorization) return json({ ok: false, error: "تعذر التحقق من الجلسة" }, user ? 401 : session.status);
        const parsed = claimSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ ok: false, error: "طلب غير صالح" }, 400);
        const ref = parsed.data.reference;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { applyPaymentEffect, settlePayment } = await import("@/lib/payment-settlement.server");
        const clean = (r: Omit<Row, "created_at">) => Object.fromEntries(Object.entries(r.metadata ?? {}).filter(([k]) => !k.startsWith("settlement") && k !== "settledAt"));
        let revision = "";
        try {
          const result = await settlePayment({
            async read() {
              const { data, error } = await supabaseAdmin.from("payment_intents")
                .select(`${SELECT},updated_at`).eq("reference", ref).eq("external_user_id", user.id).maybeSingle();
              if (error) throw error;
              revision = data?.updated_at ?? "";
              return data as Row | null;
            },
            async acquire(row, token, until) {
              const write = supabaseAdmin.from("payment_intents").update({
                metadata: { ...clean(row), settlementLease: token, settlementLeaseUntil: until } as never,
                updated_at: new Date().toISOString(),
              }).eq("reference", ref).eq("external_user_id", user.id).eq("status", "paid")
                .eq("updated_at", revision);
              const previous = row.metadata?.["settlementLease"];
              const conditional = typeof previous === "string"
                ? write.eq("metadata->>settlementLease", previous)
                : write.is("metadata->>settlementLease", null);
              const { data, error } = await conditional.select("reference").maybeSingle();
              if (error) throw error;
              return !!data;
            },
            async complete(row, token, at) {
              const { data, error } = await supabaseAdmin.from("payment_intents").update({
                status: "claimed", metadata: { ...clean(row), settledAt: at } as never, updated_at: at,
              }).eq("reference", ref).eq("external_user_id", user.id).eq("status", "paid")
                .eq("metadata->>settlementLease", token).select(SELECT).maybeSingle();
              if (error) throw error;
              return data as Row | null;
            },
            async release(row, token) {
              const { error } = await supabaseAdmin.from("payment_intents").update({
                metadata: clean(row) as never, updated_at: new Date().toISOString(),
              }).eq("reference", ref).eq("external_user_id", user.id).eq("status", "paid")
                .eq("metadata->>settlementLease", token);
              if (error) throw error;
            },
          }, (row) => applyPaymentEffect(row, authorization, async () => {
            const { data, error } = await supabaseAdmin.from("plus_subscriptions")
              .select("provider_reference,status").eq("external_user_id", user.id).maybeSingle();
            if (error) throw error;
            return data?.status === "active" && data.provider_reference === ref;
          }));
          if (result.status === 200) return json({ ok: true, data: { ...shape(result.row), newlySettled: result.newlySettled } });
          return json({ ok: false, error: result.status === 404 ? "عملية الدفع غير موجودة" : "تسوية الدفع لسه قيد التحقق" }, result.status);
        } catch {
          return json({ ok: false, error: "تسوية الدفع لسه قيد التحقق" }, 503);
        }
      },
    },
  },
});
