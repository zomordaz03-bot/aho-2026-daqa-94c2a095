import { mockFetch } from "./mock-fetch";
import { afterEach, expect, test } from "bun:test";
import { onlineManager } from "@tanstack/react-query";
import { auth } from "../src/lib/api";
import { ordersRepo } from "../src/lib/repository";
import { enqueueAction, flushQueue, queuedActions } from "../src/lib/action-queue";

const savedFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = savedFetch; auth.clear(); });
test("deferred payment replays the same route, body and key as online payment", async () => {
  auth.set({ accessToken: `e30.${btoa(JSON.stringify({ sub: "customer", exp: 9999999999 }))}.sig` });
  onlineManager.setOnline(true);
  const requests: { path: string; body: string; key: string | null }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ path: new URL(String(input)).pathname, body: String(init?.body), key: new Headers(init?.headers).get("Idempotency-Key") });
    return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
  }) as typeof fetch;
  await ordersRepo.pay("o1", { status: "paid", method: "wallet" });
  enqueueAction({ kind: "payment-update", orderId: "o1", path: "/customer/orders/o1/payment", method: "POST", body: { status: "paid", method: "wallet" } });
  await flushQueue();
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual(requests[1]);
  expect(requests[0]?.path).toBe("/api/customer/orders/o1/pay");
  expect(requests[0]?.key).toBe("pay-o1");
  expect(queuedActions()).toEqual([]);
});
test("logout discards deferred actions instead of replaying them for the next user", async () => {
  auth.set({ accessToken: "first", refreshToken: "refresh" }, "first-user");
  enqueueAction({ kind: "cancel-order", orderId: "private-order", path: "/customer/orders/private-order/cancel", method: "POST" });
  auth.clear();
  auth.set({ accessToken: "second" }, "second-user");
  let calls = 0;
  globalThis.fetch = mockFetch(async () => { calls++; return new Response("{}"); });
  await flushQueue();
  expect(calls).toBe(0);
  expect(queuedActions()).toEqual([]);
});