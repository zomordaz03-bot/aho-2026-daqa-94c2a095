/**
 * AHO Payment Lab — no provider credentials, production requests, or real
 * money. Run with: bun --no-env-file qa/payment-lab.ts [--verify]
 */
import { applyPaymentEffect, isSettled, settlePayment, type SettlementRow, type SettlementStore } from "../src/lib/payment-settlement.server";
import { validPaidCallback } from "../src/lib/security-policy";
import { settlementMessage } from "../src/lib/payment-apply";
import type { PaymentIntent } from "../src/lib/easykash";
import { checkPaymentSettlement, type PaymentState } from "../mobile/src/lib/payment-settlement";

type Purpose = PaymentState["purpose"];
type Scenario = "success" | "pending" | "decline" | "wrong-amount" | "lost-reply" | "concurrent";
type Fixture = {
  owner: string;
  orderId: string;
  row: SettlementRow;
  mode: Scenario;
  ledger: Set<string>;
  balance: number;
  orderPaid: boolean;
  plusActive: boolean;
  lost: boolean;
};
const purposes: Purpose[] = ["order", "wallet_topup", "plus_subscription"];
const scenarios: Scenario[] = ["success", "pending", "decline", "wrong-amount", "lost-reply", "concurrent"];
const account = "lab-customer";
const amount = 12_500;
const json = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
});
function receipt(f: Fixture): PaymentState & { newlySettled?: boolean } {
  return {
    reference: f.row.reference,
    purpose: f.row.purpose as Purpose,
    status: f.row.status as PaymentState["status"],
    amountPiasters: f.row.amount_piasters,
    metadata: f.row.purpose === "order" ? { orderId: f.orderId } : {},
    settled: isSettled(f.row),
  };
}

function makeStore(f: Fixture): SettlementStore {
  return {
    async read() { return f.row; },
    async acquire(previous, token, until) {
      if (f.row !== previous || f.row.status !== "paid") return false;
      f.row = { ...f.row, metadata: { ...f.row.metadata, settlementLease: token, settlementLeaseUntil: until } };
      return true;
    },
    async complete(previous, token, at) {
      if (f.row.metadata?.["settlementLease"] !== token) return null;
      return f.row = { ...f.row, status: "claimed", metadata: { ...previous.metadata, settledAt: at } };
    },
    async release(previous, token) {
      if (f.row.metadata?.["settlementLease"] === token) f.row = { ...f.row, metadata: previous.metadata };
    },
  };
}

// Inject and emulate only the two known downstream writes and order readback.
// Even a misconfigured URL is never used as a network destination.
function fakeUpstream(f: Fixture): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    const path = url.pathname;
    if (new Headers(init?.headers).get("authorization") !== "Bearer lab-fixture") throw Error("Wrong fixture");
    if (init?.method !== "POST" && path === `/api/customer/orders/${f.orderId}`) {
      return json({ data: { id: f.orderId, paymentRef: f.row.reference, paymentStatus: f.orderPaid ? "paid" : "pending" } });
    }
    const order = path === `/api/customer/orders/${f.orderId}/pay`;
    const wallet = path === "/api/customer/wallet/topup";
    if (init?.method !== "POST" || (!order && !wallet)) throw Error("Test lab: attempted unexpected operation");
    const data = JSON.parse(String(init.body)) as Record<string, unknown>;
    const key = new Headers(init.headers).get("idempotency-key");
    if (data["paymentRef"] !== f.row.reference ||
        key !== (order ? `pay-${f.orderId}` : `topup-${f.row.reference}`) ||
        (wallet && data["amount"] !== f.row.amount_piasters)) return json({ ok: false }, 409);
    if (!f.ledger.has(key)) {
      f.ledger.add(key);
      if (order) f.orderPaid = true;
      else f.balance += f.row.amount_piasters;
    }
    if (f.mode === "lost-reply" && !f.lost) { f.lost = true; throw Error("Simulated reply lost after commit"); }
    if (f.mode === "concurrent") await new Promise(resolve => setTimeout(resolve, 20));
    return order ? json({ ok: true }) : json({ ok: true, data: { balance: f.balance } });
  }) as typeof fetch;
}

const demo = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AHO Payment Lab</title><style>body{font:18px system-ui;background:#f6f8f5;color:#173822;max-width:680px;margin:50px auto;padding:24px}select,button{font:inherit;margin:4px;padding:10px}pre{background:white;padding:18px;white-space:pre-wrap}button{background:#174f39;color:white;border:0;border-radius:6px}</style>
<h1>AHO Payment Lab</h1><p>بيئة محلية بمحاكاة الدفع. من غير بطاقات أو حسابات عملاء أو خصم.</p>
<label>المسار <select id="purpose"><option value="order">دفع طلب</option><option value="wallet_topup">شحن المحفظة</option><option value="plus_subscription">AHO Plus</option></select></label>
<label>الحالة <select id="mode"><option>success</option><option>pending</option><option>decline</option><option>wrong-amount</option><option>lost-reply</option><option>concurrent</option></select></label>
<button id="run">شغّل تجربة</button><pre id="report" aria-live="polite"></pre>
<script>
const req = async (path, method='GET', data) => (await fetch(path, {method, headers:{'content-type':'application/json'},body:data&&JSON.stringify(data)})).json();
run.onclick = async () => {
  run.disabled=true; report.textContent='جاري المحاكاة…';
  try {
    const s=await req('/fixtures','POST',{purpose:purpose.value, mode:mode.value});
    const path='/api/payments/easykash?reference='+encodeURIComponent(s.reference);
    const callback=await req('/callbacks','POST',{reference:s.reference});
    const before=await req(path);
    const put=()=>req(path,'PUT');
    const attempts=mode.value==='concurrent' ? await Promise.all([put(),put(),put()]) : mode.value==='lost-reply' ? [await put(),await put()] : [await put()];
    report.textContent=JSON.stringify({callback,before,attempts,after:await req(path)},null,2);
  } catch(e) { report.textContent=String(e); } finally { run.disabled=false; }
};
</script>`;

export function startLab() {
  const fixtures = new Map<string, Fixture>();
  // Only this isolated script turns the gate on. The payment effect receives
  // an injected in-memory fake; starting the lab cannot deploy or charge.
  process.env.EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED = "true";
  delete process.env.AHO_PAYMENT_STAGING_API_URL;
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, server) {
      const url = new URL(request.url);
      const origin = `http://127.0.0.1:${server.port}`;
      if (url.origin !== origin || (request.headers.has("origin") && request.headers.get("origin") !== origin)) return json({ error: "Local fixtures only" }, 403);
      const method = request.method;
      if (url.pathname === "/" && method === "GET") return new Response(demo, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        },
      });
      const owner = request.headers.get("x-lab-owner") ?? account;
      if (method === "POST" && url.pathname === "/fixtures") {
        const input = await request.json().catch(() => ({})) as { purpose?: Purpose; mode?: Scenario };
        if (!input || !purposes.includes(input.purpose as Purpose) || !scenarios.includes(input.mode as Scenario)) return json({ error: "Choose a fixture" }, 400);
        if (fixtures.size >= 1000) return json({ error: "Restart the local lab to clear fixtures" }, 429);
        const orderId = `order-${crypto.randomUUID().slice(0, 8)}`;
        const reference = `aho-lab-${crypto.randomUUID()}`;
        const row: SettlementRow = { reference, purpose: input.purpose!, status: "pending", payment_method: "card", amount_piasters: amount, provider_reference: "lab-only", metadata: { orderId } };
        const f: Fixture = { owner, orderId, row, mode: input.mode!, ledger: new Set(), balance: 0, orderPaid: false, plusActive: false, lost: false };
        fixtures.set(reference, f);
        return json({ ...receipt(f), orderId }, 201);
      }
      if (method === "POST" && url.pathname === "/callbacks") {
        const body = await request.json().catch(() => ({})) as { reference?: string };
        const f = fixtures.get(body?.reference ?? "");
        if (!f || f.owner !== owner) return json({ error: "Unknown fixture" }, 404);
        if (f.row.status !== "pending") return json({ status: "duplicate_ignored" });
        if (f.mode === "pending") return json({ status: "waiting_for_callback" }, 202);
        if (f.mode === "decline") {
          f.row = { ...f.row, status: "failed" };
          return json({ status: "declined" });
        }
        const valid = validPaidCallback({ amount: (f.row.amount_piasters + (f.mode === "wrong-amount" ? 100 : 0)) / 100, currency: "EGP", easykashRef: "lab-only" }, { ...f.row, currency: "EGP" });
        if (!valid) return json({ error: "Payment mismatch" }, 409);
        if (f.row.purpose === "plus_subscription") {
          f.plusActive = true;
          f.ledger.add(`plus-${f.row.reference}`);
        }
        f.row = { ...f.row, status: "paid" };
        return json({ status: "provider_paid" });
      }
      if (url.pathname !== "/api/payments/easykash") return json({ error: "Not found" }, 404);
      const f = fixtures.get(url.searchParams.get("reference") ?? "");
      if (!f || f.owner !== owner) return json({ error: "Unknown fixture" }, 404);
      if (method === "GET") return json({ ...receipt(f), ledgerEntries: f.ledger.size, walletBalance: f.balance, orderPaid: f.orderPaid });
      if (method !== "PUT") return json({ error: "Not allowed" }, 405);
      const result = await settlePayment(makeStore(f), row => applyPaymentEffect(row, "Bearer lab-fixture", async () => f.plusActive, fakeUpstream(f)));
      return result.status === 200
        ? json({ ...receipt(f), newlySettled: result.newlySettled })
        : json({ error: "Not settled" }, result.status);
    },
  });
}

function assert(test: unknown, msg: string): asserts test {
  if (!test) throw Error(msg);
}

async function verify(origin: string) {
  let runs = 0;
  for (const platform of ["web", "android", "ios"] as const) {
    for (const purpose of purposes) {
      const modes = purpose === "plus_subscription"
        ? scenarios.filter(s => s !== "lost-reply") : scenarios;
      for (const mode of modes) {
        const call = (path: string, method = "GET", data?: unknown, headers?: Record<string, string>) =>
          fetch(origin + path, { method, headers: { "content-type": "application/json", ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
        const fixture = await (await call("/fixtures", "POST", { purpose, mode })).json() as { reference: string; orderId: string };
        const path = `/api/payments/easykash?reference=${encodeURIComponent(fixture.reference)}`;
        async function transfer(method: string) {
          const response = await call(path, method);
          if (!response.ok) throw Error(String(response.status));
          return await response.json() as PaymentState;
        }
        const check = async () => {
          if (platform !== "web") {
            return checkPaymentSettlement({ reference: fixture.reference, purpose,
              orderId: purpose === "order" ? fixture.orderId : undefined, read: () => transfer("GET"), settle: () => transfer("PUT") });
          }
          let state = await transfer("GET");
          if (state.status === "paid") state = await transfer("PUT");
          if (settlementMessage(state as PaymentIntent)) return { state: "settled", amountPiasters: state.amountPiasters };
          return { state: state.status === "failed" ? "failed" : "waiting" };
        };
        assert((await call(path, "GET", undefined, { "x-lab-owner": "other" })).status === 404, "Other account could read an intent");
        assert((await call(path, "PUT", undefined, { "x-lab-owner": "other" })).status === 404, "Other account could settle an intent");
        assert((await check()).state === "waiting", "Before callback must be pending");
        const cb = await call("/callbacks", "POST", { reference: fixture.reference });
        const shouldSettle = !["pending", "decline", "wrong-amount"].includes(mode);
        const before = await transfer("GET");
        assert(before.settled !== true, "Provider-only status must not appear settled");
        if (mode === "lost-reply") {
          assert(await check().then(() => false, e => String(e).includes("503")), "Lost reply should be pending recovery");
          assert((await transfer("GET")).status === "paid", "Lost reply must not close the intent");
        }
        if (mode === "concurrent") await Promise.allSettled([check(),check(),check()]);
        const outcome = await check();
        assert(outcome.state === (shouldSettle ? "settled" : mode === "decline" ? "failed" : "waiting"), `Incorrect outcome: ${platform}/${purpose}/${mode}`);
        if (shouldSettle) {
          assert("amountPiasters" in outcome && outcome.amountPiasters === amount, "Wrong settled amount");
          assert((await call("/callbacks", "POST", { reference: fixture.reference })).ok, "Duplicate callback not acknowledged");
          assert((await check()).state === "settled", "Recovery should return same receipt");
        }
        const final = await (await call(path)).json() as { ledgerEntries: number; walletBalance: number; orderPaid: boolean };
        assert(final.ledgerEntries === Number(shouldSettle), "Incorrect ledger count");
        assert(final.walletBalance === (shouldSettle && purpose === "wallet_topup" ? amount : 0), "Wrong wallet credit");
        assert(final.orderPaid === (shouldSettle && purpose === "order"), "Wrong order effect");
        assert(cb.status === (mode === "wrong-amount" ? 409 : mode === "pending" ? 202 : 200), "Unexpected callback status");
        runs++;
        console.log(`PASS ${platform.padEnd(7)} ${purpose.padEnd(17)} ${mode}`);
      }
    }
  }
  console.log(`Passed ${runs} isolated HTTP journeys. Android/iOS run their common app adapter, not a device runtime.`);
}

if (import.meta.main) {
  const server = startLab();
  const url = `http://127.0.0.1:${server.port}`;
  console.log(`AHO Payment Lab: ${url} (loopback, simulated payments only)`);
  if (process.argv.includes("--verify")) {
    try { await verify(url); } finally { server.stop(true); }
  }
}
