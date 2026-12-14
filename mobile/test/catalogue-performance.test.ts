import { mockFetch } from "./mock-fetch";
import { afterEach, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { storeQuery, storesQuery, findCachedStore } from "../src/lib/queries";
import { storesRepo, storesCacheKey } from "../src/lib/repository";
import { clearCache, writeCache } from "../src/lib/cache";
import { auth } from "../src/lib/api";
import type { Store } from "../src/lib/types";

const store: Store = { _id: "speed-store", name: "Store", type: "restaurant", isOpen: true, deliveryFee: 1500 };
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; clearCache(); auth.clear(); });

test("saved catalogue is available immediately and retains its real timestamp", () => {
  const value = { store, products: [] };
  writeCache(`store.${store._id}`, value);
  const qc = new QueryClient();
  const options = storeQuery(store._id);
  const query = qc.getQueryCache().build(qc, qc.defaultQueryOptions(options));
  expect(query.state.data).toEqual(value);
  expect(query.state.dataUpdatedAt).toBeGreaterThan(Date.now() - 1000);
  qc.clear();
});

test("store lists reuse only the snapshot matching the selected service zone", () => {
  writeCache(storesCacheKey({ zoneId: "zone-a" }), [store]);
  const qc = new QueryClient();
  expect(qc.getQueryCache().build(qc, qc.defaultQueryOptions(storesQuery({ zoneId: "zone-a" }))).state.data).toEqual([store]);
  expect(qc.getQueryCache().build(qc, qc.defaultQueryOptions(storesQuery({ zoneId: "zone-b" }))).state.data).toBeUndefined();
  qc.clear();
});

test("card preview uses paginated stores without traversing unrelated private data", () => {
  const qc = new QueryClient();
  qc.setQueryData(["orders"], [{ store }]);
  expect(findCachedStore(qc, store._id)).toBeUndefined();
  qc.setQueryData(["stores", "paged"], { pages: [{ items: [store] }] });
  expect(findCachedStore(qc, store._id)).toEqual(store);
  qc.clear();
});

test("explicit empty menu makes one request rather than waiting for a fallback endpoint", async () => {
  let calls = 0;
  globalThis.fetch = mockFetch(async () => {
    calls++;
    return new Response(JSON.stringify({ data: { store, menu: {} } }), { status: 200 });
  });
  expect((await storesRepo.detail(store._id)).products).toEqual([]);
  expect(calls).toBe(1);
});

test("press prefetch and opening the same store share one in-flight request", async () => {
  let calls = 0;
  globalThis.fetch = mockFetch(async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(JSON.stringify({ data: { store, menu: {} } }), { status: 200 });
  });
  const qc = new QueryClient();
  const options = storeQuery(store._id);
  await Promise.all([qc.prefetchQuery(options), qc.fetchQuery(options)]);
  expect(calls).toBe(1);
  expect(qc.getQueryData<unknown>(options.queryKey)).toEqual({ store, products: [] });
  qc.clear();
});