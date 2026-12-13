import { mockFetch } from "./mock-fetch";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { auth, api } from "../src/lib/api";
import { KEYS, getJSON, setJSON, storage, accountOwner } from "../src/lib/storage";
import { cart } from "../src/lib/cart";
import { favorites } from "../src/lib/favorites";
import { cached } from "../src/lib/cache";
import { setPendingAuth, getPendingAuth } from "../src/lib/otp";

const originalFetch = globalThis.fetch;
const token = (id: string) => `e30.${btoa(JSON.stringify({ sub: id, exp: 9999999999 }))}.sig`;
beforeEach(() => { auth.clear(); auth.set({ accessToken: token("alice"), refreshToken: "alice-refresh" }); });
afterEach(() => { globalThis.fetch = originalFetch; auth.clear(); });

test("logout removes every personal snapshot but retains language/theme", () => {
  for (const key of [KEYS.address, KEYS.addresses, KEYS.favorites, "order.cache.o1", "cache.v1.orders", "actions.queue.v1", "geo.detected.v1", "push.pendingRoute", KEYS.pushToken]) setJSON(key, { private: "alice" });
  storage.set(KEYS.language, "en");
  storage.set(KEYS.theme, "dark");
  setPendingAuth({ email: "alice@example.test", purpose: "register", tokens: { accessToken: "pending-secret" } });
  auth.clear();
  expect(auth.get()).toBeNull();
  expect(getPendingAuth()).toBeNull();
  auth.set({ accessToken: token("bob") });
  for (const key of [KEYS.address, KEYS.addresses, KEYS.favorites, "order.cache.o1", "cache.v1.orders", "actions.queue.v1", "geo.detected.v1", "push.pendingRoute", KEYS.pushToken]) expect(getJSON(key)).toBeNull();
  expect(storage.getString(KEYS.language)).toBe("en");
  expect(storage.getString(KEYS.theme)).toBe("dark");
});
test("switching accounts empties memory baskets and favorites", () => {
  cart.add({ _id: "store", name: "store", deliveryFee: 0 }, { _id: "product", name: "product", price: 100, category: "test", isAvailable: true });
  expect(cart.get().lines).toHaveLength(1);
  auth.set({ accessToken: token("bob") });
  expect(accountOwner()).toBe("bob");
  expect(cart.get().lines).toHaveLength(0);
  expect(favorites.get()).toEqual({ stores: [], products: [] });
});
test("renewing the same account retains its basket", () => {
  cart.add({ _id: "store", name: "store", deliveryFee: 0 }, { _id: "product", name: "product", price: 100, category: "test", isAvailable: true });
  auth.set({ accessToken: token("alice"), refreshToken: "rotated-refresh" });
  expect(cart.get().lines).toHaveLength(1);
});
test("late API data cannot populate the next account", async () => {
  globalThis.fetch = mockFetch(async () => {
    auth.set({ accessToken: token("bob") });
    return new Response(JSON.stringify({ data: { private: "alice" } }), { status: 200 });
  });
  await expect(api("/customer/addresses", { retry: false })).rejects.toThrow();
});
test("late repository result never writes into another account's disk cache", async () => {
  await expect(cached("orders", async () => { auth.set({ accessToken: token("bob") }); return ["alice-order"]; })).rejects.toThrow();
  expect(getJSON("cache.v1.orders")).toBeNull();
});
test("credentials are never stored in general MMKV", () => {
  expect(storage.getString(KEYS.tokens)).toBeUndefined();
  expect(auth.get()?.refreshToken).toBe("alice-refresh");
});