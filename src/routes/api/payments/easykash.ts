// Create and read EasyKash payment intents for the signed-in customer.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { customerSession, ownedOrder } from "@/lib/customer-session";
import { PAYMENT_RETURN_ORIGIN, PRODUCTION_API_URL } from "@/lib/backend-config";
import { paymentSchema as createSchema, paymentTerms } from "@/lib/security-policy";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

type SessionUser = { id: string; name?: string | null; phone?: string | null; email?: string | null };

const claimSchema = z.object({ reference: z.string().min(8).max(64) });

const SELECT =
  "reference, purpose, amount_piasters, status, payment_method, provider_reference, metadata";

type Row = {
  reference: string;
  purpose: string;
  amount_piasters: number;
  status: string;
  payment_method: string | null;
  provider_reference: string | null;
  metadata: Record<string, unknown> | null;
};

const shape = (r: Row) => ({
  reference: r.reference,
  purpose: r.purpose,
  amountPiasters: r.amount_piasters,
  status: r.status,
  paymentMethod: r.payment_method,
  providerReference: r.provider_reference,
  metadata: r.metadata ?? {},
});

// A timeout can follow a successful upstream write. Replay the same key and payload.
async function confirmPayment(request: Request, intent: Pick<Row, "purpose" | "reference" | "amount_piasters" | "payment_method">, orderId: unknown) {
  const wallet = intent.purpose === "wallet_topup";
  if (!wallet && (intent.purpose !== "order" || typeof orderId !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(orderId))) return false;
  const path = wallet ? "/customer/wallet/topup" : `/customer/orders/${orderId}/pay`;
  const method = intent.payment_method === "mobile_wallet" ? "wallet" : intent.payment_method ?? "card";
  const body = wallet
    ? { amount: intent.amount_piasters, method: "easykash", paymentRef: intent.reference }
    : { method, paymentRef: intent.reference };
  const headers = new Headers({
    authorization: request.headers.get("authorization") ?? "",
    "Content-Type": "application/json",
    "Idempotency-Key": wallet ? `topup-${intent.reference}` : `pay-${orderId}`,
  });
  const device = request.headers.get("x-device-id");
  if (device) headers.set("X-Device-Id", device);
  const response = await fetch(PRODUCTION_API_URL + path, {
    method: "POST", headers, body: JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || response.status === 202) return false;
  const result = await response.json();
  if (result?.ok === false) return false;
  const data = result?.data ?? result;
  if (data?.paymentRef && data.paymentRef !== intent.reference) return false;
  if (wallet) {
    if (data?.status && data.status !== "completed") return false;
    return Number.isSafeInteger(data?.wallet?.balance ?? data?.balance) || data?.status === "completed";
  }
  const order = data?.order ?? data;
  return order?.paymentStatus === "paid" && (order._id ?? order.id) === orderId &&
    (!order.paymentRef || order.paymentRef === intent.reference);
}

export const Route = createFileRoute("/api/payments/easykash")({
  server: {
    handlers: {
      // Status of one intent (used by the return page while it waits for the gateway).
      GET: async ({ request }) => {
        const session = await customerSession(request);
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
        return json({ ok: true, data: shape(data as Row) });
      },

      POST: async ({ request }) => {
        const session = await customerSession(request);
        const user = session.user;
        if (!user) return json({ ok: false, error: session.status === 503 ? "الخدمة غير متاحة" : "غير مصرح" }, session.status);

        const parsed = createSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ ok: false, error: "بيانات الدفع غير صالحة" }, 400);
        const p = parsed.data;
        let terms: ReturnType<typeof paymentTerms>;
        try {
          const order = p.purpose === "order" && p.metadata?.orderId
            ? await ownedOrder(request, user.id, p.metadata.orderId) : null;
          terms = paymentTerms(p, order ?? undefined);
        } catch { return json({ ok: false, error: "تعذر التحقق من قيمة الطلب أو الباقة" }, 409); }

        const reference =
          p.reference ?? `aho-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
        const redirectUrl = `${PAYMENT_RETURN_ORIGIN}/payment-result?ref=${encodeURIComponent(reference)}`;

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
        if (insertError) return json({ ok: false, error: "تعذر بدء عملية الدفع" }, 500);

        try {
          const { createEasyKashPayment } = await import("@/lib/easykash.server");
          const result = await createEasyKashPayment({
            amountPiasters: terms.amount,
            method: p.method,
            reference,
            redirectUrl,
            customer: { name: user.name, email: user.email, mobile: user.phone },
          });

          await supabaseAdmin
            .from("payment_intents")
            .update({
              provider_reference: result.providerReference,
              updated_at: new Date().toISOString(),
            })
            .eq("reference", reference);

          return json({ ok: true, data: { reference, redirectUrl: result.redirectUrl } });
        } catch (e) {
          await supabaseAdmin
            .from("payment_intents")
            .update({ status: "failed", updated_at: new Date().toISOString() })
            .eq("reference", reference);
          const message = "تعذر فتح صفحة الدفع";
          return json({ ok: false, error: message }, 502);
        }
      },

      // Consume a paid intent exactly once.
      PUT: async ({ request }) => {
        const session = await customerSession(request);
        const user = session.user;
        if (!user) return json({ ok: false, error: session.status === 503 ? "الخدمة غير متاحة" : "غير مصرح" }, session.status);

        const parsed = claimSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ ok: false, error: "طلب غير صالح" }, 400);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const reference = parsed.data.reference;
        const { data: intent, error: readError } = await supabaseAdmin.from("payment_intents")
          .select("reference,purpose,amount_piasters,status,payment_method,metadata,updated_at")
          .eq("reference", reference).eq("external_user_id", user.id).maybeSingle();
        if (readError) return json({ ok: false, error: "تعذر قراءة حالة الدفع" }, 503);
        if (!intent || intent.status !== "paid") return json({ ok: false, error: "راجع حالة الدفع" }, 409);

        // Reserve this attempt without removing the payment from the retry queue.
        const { settlingUntil, ...metadata } = z.record(z.string(), z.json()).parse(intent.metadata ?? {});
        const waiting = () => json({ ok: false, error: "تأكيد الدفع قيد المعالجة" }, 409);
        if (Number(settlingUntil) > Date.now()) return waiting();
        const attempt = new Date(Math.max(Date.now(), Date.parse(intent.updated_at) + 1)).toISOString();
        const { data: reserved, error: lockError } = await supabaseAdmin.from("payment_intents")
          .update({ updated_at: attempt, metadata: { ...metadata, settlingUntil: Date.now() + 30000 } })
          .eq("reference", reference).eq("external_user_id", user.id)
          .eq("status", "paid").eq("updated_at", intent.updated_at).select("reference").maybeSingle();
        if (lockError || !reserved) return waiting();

        if (intent.purpose === "plus_subscription") {
          const { data: active } = await supabaseAdmin.from("plus_subscriptions")
            .select("current_period_end").eq("external_user_id", user.id)
            .eq("provider_reference", reference).eq("status", "active").maybeSingle();
          if (!active || !(Date.parse(active.current_period_end ?? "") > Date.now())) return waiting();
        } else {
          try {
            const settled = await confirmPayment(request, intent, metadata.orderId);
            if (!settled) return waiting();
          } catch {
            return waiting();
          }
        }

        const { data, error } = await supabaseAdmin.from("payment_intents")
          .update({ status: "claimed", metadata, updated_at: new Date().toISOString() })
          .eq("reference", reference).eq("external_user_id", user.id)
          .eq("status", "paid").eq("updated_at", attempt).select(SELECT).maybeSingle();
        if (error || !data) return waiting();
        return json({ ok: true, data: shape(data as Row) });
      },
    },
  },
});
