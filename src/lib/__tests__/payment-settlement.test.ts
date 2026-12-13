import { afterEach, describe, expect, it, vi } from "vitest";
import { applyPaymentEffect, settlePayment, type SettlementRow, type SettlementStore } from "../payment-settlement.server";

const base: SettlementRow = {
  reference: "aho-payment-1", purpose: "wallet_topup", amount_piasters: 4000,
  status: "paid", payment_method: "card", provider_reference: "ek-product", metadata: {},
};
function fixture(initial = base) {
  let row = { ...initial };
  const store: SettlementStore = {
    async read() { return { ...row }; },
    async acquire(prior, token, until) {
      if (row.metadata !== prior.metadata || row.status !== "paid") return false;
      row = { ...row, metadata: { ...row.metadata, settlementLease: token, settlementLeaseUntil: until } };
      return true;
    },
    async complete(_prior, token, at) {
      if (row.metadata?.["settlementLease"] !== token) return null;
      row = { ...row, status: "claimed", metadata: { settledAt: at } };
      return row;
    },
    async release(_prior, token) {
      if (row.metadata?.["settlementLease"] === token) row = { ...row, metadata: {} };
    },
  };
  return { store, row: () => row };
}
afterEach(() => vi.unstubAllEnvs());

describe("settlement across clients", () => {
  it("does not apply pending, failed or legacy claimed rows", async () => {
    const apply = vi.fn();
    for (const status of ["pending", "failed", "claimed"]) {
      expect(await settlePayment(fixture({ ...base, status }).store, apply)).toEqual({ status: 409 });
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it("allows only one concurrent settlement across result page and recovery", async () => {
    const f = fixture();
    let resume!: () => void;
    const wait = new Promise<void>(resolve => { resume = resolve; });
    const apply = vi.fn(() => wait);
    const first = settlePayment(f.store, apply);
    await vi.waitFor(() => expect(apply).toHaveBeenCalledOnce());
    expect(await settlePayment(f.store, apply)).toEqual({ status: 409 });
    resume();
    expect(await first).toMatchObject({ status: 200, newlySettled: true });
    expect(await settlePayment(f.store, apply)).toMatchObject({ status: 200, newlySettled: false });
    expect(apply).toHaveBeenCalledOnce();
  });

  it("retries a lost response with the very same key, and doesn't close a paid intent early", async () => {
    vi.stubEnv("EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED", "true");
    const f = fixture();
    const ledger = new Set<string>();
    let n = 0;
    const upstream = vi.fn(async (_url, init: RequestInit) => {
      ledger.add(new Headers(init.headers).get("Idempotency-Key")!);
      if (n++ === 0) throw new Error("lost response");
      return Response.json({ success: true, data: { balance: 4000 } });
    }) as unknown as typeof fetch;
    const effect = (row: SettlementRow) => applyPaymentEffect(row, "Bearer fixture", async () => false, upstream);
    expect(await settlePayment(f.store, effect)).toEqual({ status: 503 });
    expect(f.row().status).toBe("paid");
    expect(await settlePayment(f.store, effect)).toMatchObject({ status: 200 });
    expect([...ledger]).toEqual(["topup-aho-payment-1"]);
  });

  it("requires the exact scope and read-back for order settlement", async () => {
    vi.stubEnv("EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED", "true");
    const row = { ...base, purpose: "order", payment_method: "mobile_wallet", metadata: { orderId: "order-1" } };
    const upstream = vi.fn(async (_url, init: RequestInit) => {
      if (init.method === "POST") {
        expect(JSON.parse(init.body as string)).toEqual({ paymentRef: row.reference, method: "wallet" });
        return Response.json({ success: true });
      }
      return Response.json({ data: { id: "order-1", paymentStatus: "paid", paymentRef: "another-ref" } });
    }) as unknown as typeof fetch;
    await expect(applyPaymentEffect(row, "Bearer fixture", async () => false, upstream)).rejects.toThrow("not verified");
  });

  it("refuses unverified upstream writes and unrelated Plus activation", async () => {
    vi.stubEnv("EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED", "");
    const upstream = vi.fn() as unknown as typeof fetch;
    await expect(applyPaymentEffect(base, "Bearer fixture", async () => false, upstream)).rejects.toThrow();
    await expect(applyPaymentEffect({ ...base, purpose: "plus_subscription" }, "Bearer fixture", async () => false, upstream)).rejects.toThrow();
    expect(upstream).not.toHaveBeenCalled();
  });
});
