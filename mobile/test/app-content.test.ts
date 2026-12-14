import { mockFetch } from "./mock-fetch";
import { expect, test } from "bun:test";
import { APP_CONTENT_URL, PRODUCTION_API_URL, contentFlashDeals, createLaunchAdGate, fetchAppContent, parseAppContent } from "../src/lib/app-content-contract";

const row = { id: "deal1", section: "flash_deal", title: "عرض", imageUrl: "https://www.aho-eg.com/deal.jpg", storeId: "store1", storeName: "متجر", pricePiasters: 10000, oldPricePiasters: 12500, sortOrder: 2 };
const envelope = (items: unknown[]) => ({ ok: true, data: { items } });

test("customer API and public feed use the official production domain", async () => {
  expect(PRODUCTION_API_URL).toBe("https://www.aho-eg.com/api");
  expect(APP_CONTENT_URL).toBe("https://www.aho-eg.com/api/customer/app-content");
  let requested = "";
  let authorization: string | null = "not-called";
  const fetcher = mockFetch(async (input, init) => {
    requested = String(input);
    authorization = new Headers(init?.headers).get("Authorization");
    expect(init?.credentials).toBe("omit");
    return Response.json(envelope([row]));
  });
  expect((await fetchAppContent(fetcher)).length).toBe(1);
  expect(requested).toBe(APP_CONTENT_URL);
  expect(authorization).toBeNull();
});

test("public price fields stay integer piasters without multiplication", () => {
  const [deal] = contentFlashDeals(parseAppContent(envelope([row])));
  expect(deal.price).toBe(10000);
  expect(deal.oldPrice).toBe(12500);
  expect(deal.discount).toBe(20);
  expect(deal.id).toBe("cms-deal1");
  expect(deal.storeId).toBe("store1");
  expect(deal.endsAt).toBeUndefined();
});

test("all four sections accept nullable public titles and sort deterministically", () => {
  const result = parseAppContent(envelope([
    { ...row, id: "b", section: "discover", title: null, sortOrder: 0 },
    { ...row, id: "a", section: "launch_ad", sortOrder: 0 },
    { ...row, id: "c", section: "featured_store", imageUrl: null, sortOrder: 1 }, row,
  ]));
  expect(result.map((i) => i.id)).toEqual(["a", "b", "c", "deal1"]);
  expect(result[1].title).toBe("متجر");
  expect(result[2].storeId).toBe("store1");
});

test("invalid images, fractional piasters, missing stores and inverted prices are rejected", () => {
  for (const patch of [{ imageUrl: "http://example.com/a.jpg" }, { pricePiasters: 1.5 }, { storeId: null }, { oldPricePiasters: 9999 }]) {
    expect(parseAppContent(envelope([{ ...row, ...patch }]))).toEqual([]);
  }
});

test("successful empty feed remains empty and failure triggers fallback", async () => {
  expect(parseAppContent(envelope([]))).toEqual([]);
  expect(() => parseAppContent({ ok: false })).toThrow();
  expect(() => parseAppContent({ ok: true, data: {} })).toThrow();
  const failed = mockFetch(async () => Response.json({ ok: false }, { status: 503 }));
  await expect(fetchAppContent(failed)).rejects.toThrow();
});

test("launch ads only claim once after the video, not while empty or loading", () => {
  const gate = createLaunchAdGate();
  expect(gate.claim(false, 1)).toBe(false);
  expect(gate.claim(true, 0)).toBe(false);
  expect(gate.claim(true, 2)).toBe(true);
  expect(gate.claim(true, 2)).toBe(false);
  expect(createLaunchAdGate().claim(true, 1)).toBe(true);
});