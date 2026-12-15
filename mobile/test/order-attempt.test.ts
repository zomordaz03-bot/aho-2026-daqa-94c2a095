import { expect, it } from "vitest";
import { createOrderSubmitGuard, orderAttempt } from "../src/lib/order-submit";

it("reuses a card reference after a lost response and rotates it after success", () => {
  let n = 0;
  const guard = createOrderSubmitGuard(() => "aho-" + ++n);
  const payload = { paymentMethod: "card", notes: "door", tip: 10 };
  expect(guard.tryLock()).toBe(true);
  expect(guard.tryLock()).toBe(false);
  const first = orderAttempt(guard, payload, 110);
  expect(first.paymentRef).toBe(first.idempotencyKey);
  guard.unlock();
  expect(orderAttempt(guard, { ...payload }, 110)).toEqual(first);
  guard.reset();
  expect(orderAttempt(guard, payload, 110).paymentRef).not.toBe(first.paymentRef);
});

it("distinguishes changes to the request or total and omits non-card references", () => {
  let n = 0;
  const guard = createOrderSubmitGuard(() => String(++n));
  const payload = { paymentMethod: "wallet", couponCode: "A" };
  const first = orderAttempt(guard, payload, 100);
  expect(first.paymentRef).toBeUndefined();
  const changed = orderAttempt(guard, { ...payload, couponCode: "B" }, 100);
  expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
  expect(orderAttempt(guard, { ...payload, couponCode: "B" }, 101)).not.toEqual(changed);
  expect(orderAttempt(guard, { paymentMethod: "cash" }, 100).paymentRef).toBeUndefined();
});
