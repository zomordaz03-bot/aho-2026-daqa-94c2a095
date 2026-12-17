import { afterEach, expect, test } from "bun:test";
import { onlineManager } from "@tanstack/react-query";
import { auth } from "../src/lib/api";
import { setJSON } from "../src/lib/storage";
import { enqueueAction, flushQueue, queuedActions } from "../src/lib/action-queue";

const savedFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = savedFetch; auth.clear(); });
test("old payment updates are not replayed, but a queued cancellation is", async () => {
  auth.set({ accessToken: `e30.${btoa(JSON.stringify({ sub: "customer", exp: 9999999999 }))}.sig` });
  onlineManager.setOnline(true);
  const requests: { path: string; key: string | null }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ path: new URL(String(input)).pathname, key: new Headers(init?.headers).get("Idempotency-Key") });
    return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
  }) as unknown as typeof fetch;
  const cancel = enqueueAction({ kind: "cancel-order", orderId: "o1", path: "/customer/orders/o1/cancel", method: "POST" });
  setJSON("actions.queue.v1", [
    { ...cancel, id: "old-payment", kind: "payment-update", path: "/customer/orders/o1/pay" },
    cancel,
  ]);
  await flushQueue();
  expect(requests).toEqual([{path: "/api/customer/orders/o1/cancel",key: "cancel-o1"}]);
  expect(queuedActions()).toEqual([]);
});
test("logout discards deferred actions instead of replaying them for the next user", async () => {
  auth.set({ accessToken: "first", refreshToken: "refresh" }, "first-user");
  enqueueAction({ kind: "cancel-order", orderId: "private-order", path: "/customer/orders/private-order/cancel", method: "POST" });
  auth.clear();
  auth.set({ accessToken: "second" }, "second-user");
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return new Response("{}"); }) as unknown as typeof fetch;
  await flushQueue();
  expect(calls).toBe(0);
  expect(queuedActions()).toEqual([]);
});