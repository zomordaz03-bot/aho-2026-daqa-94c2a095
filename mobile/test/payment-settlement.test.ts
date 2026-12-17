import { expect, test } from "bun:test";
import { checkPaymentSettlement, type PaymentState } from "../src/lib/payment-settlement";
const paid: PaymentState = { reference: "aho-test-123", purpose: "order", status: "paid", amountPiasters: 3400, metadata: { orderId: "order-1" } };
const base = { reference: paid.reference, purpose: paid.purpose, orderId: "order-1" };
test("gateway paid waits for confirmed settlement and uses the server amount", async () => {
  let writes = 0;
  const settle = async () => { writes++; return { ...paid, status: "claimed", settled: true, amountPiasters: 3200 } as const; };
  expect(await checkPaymentSettlement({ ...base, read: async () => paid, settle })).toEqual({ state: "settled", amountPiasters: 3200 });
  expect(writes).toBe(1);
});
test("legacy claim and mismatched order never cause a write or success", async () => {
  const settle = async () => { throw Error("unexpected write"); };
  expect(await checkPaymentSettlement({ ...base, read: async () => ({ ...paid, status: "claimed" }), settle })).toEqual({ state: "review" });
  expect(await checkPaymentSettlement({ ...base, read: async () => ({ ...paid, metadata: { orderId: "other" } }), settle })).toEqual({ state: "review" });
});
test("a transient write failure doesn't imply payment failure or success", async () => {
  await expect(checkPaymentSettlement({ ...base, read: async () => paid, settle: async () => { throw Error("temporarily unavailable"); } })).rejects.toThrow("temporarily unavailable");
});
