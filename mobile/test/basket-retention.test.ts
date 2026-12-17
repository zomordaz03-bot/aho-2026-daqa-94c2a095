import { beforeEach, expect, test } from "bun:test";
import { cart, restoreBaskets, totalCount } from "../src/lib/cart";
import { getJSON } from "../src/lib/storage";

const store = { _id: "s1", name: "متجر أول", deliveryFee: 1000 };
const product = { _id: "p1", name: "صنف", price: 2500 } as never;
beforeEach(() => cart.clearAll());

test("an addition appears in subscribers and is persisted before add returns", () => {
  let seen = 0;
  const unsubscribe = cart.subscribe(() => { seen = totalCount(cart.getAll()); });
  cart.add(store, product, 2);
  expect(seen).toBe(2);
  expect(getJSON<{ baskets: { lines: { quantity: number }[] }[] }>("cart.v3")?.baskets[0].lines[0].quantity).toBe(2);
  unsubscribe();
});

test("unfinished checkout restores all store baskets after restart", () => {
  cart.add(store, product, 2);
  cart.add({ _id: "s2", name: "متجر تاني", deliveryFee: 1200 }, product, 3);
  const restored = restoreBaskets(getJSON("cart.v3"));
  expect(restored.baskets.map((b) => [b.storeId, b.lines[0].quantity])).toEqual([["s1", 2], ["s2", 3]]);
  expect(restored.activeStoreId).toBe("s2");
});

test("changing the open basket never deletes another store's products", () => {
  cart.add(store, product, 2);
  cart.add({ _id: "s2", name: "متجر تاني", deliveryFee: 1200 }, product, 3);
  cart.setActive("s1");
  cart.setQuantity(cart.get().lines[0].key, 4);
  expect(restoreBaskets(getJSON("cart.v3")).baskets.find((b) => b.storeId === "s2")?.lines[0].quantity).toBe(3);
  expect(totalCount(cart.getAll())).toBe(7);
});

test("only the completed store is removed while unfinished baskets stay saved", () => {
  cart.add(store, product, 2);
  cart.add({ _id: "s2", name: "متجر تاني", deliveryFee: 1200 }, product, 3);
  cart.clearStore("s1");
  expect(restoreBaskets(getJSON("cart.v3")).baskets.map((b) => b.storeId)).toEqual(["s2"]);
});

test("saved product baskets never include prescription photos", () => {
  cart.add(store, product);
  cart.attachPrescription(store, { image: "private-photo" } as never);
  expect(JSON.stringify(getJSON("cart.v3"))).not.toContain("private-photo");
  expect(cart.get().prescription?.image).toBe("private-photo");
});

test("store quick and configured additions save the product without opening another screen", async () => {
  const source = await Bun.file(new URL("../app/store/[id].tsx", import.meta.url)).text();
  const quick = source.slice(source.indexOf("  const quickAdd ="), source.indexOf("  if (query.isLoading && !seed)"));
  const optionsStart = source.indexOf("              cart.add(store, selected, qty, labels, extra);");
  const options = source.slice(optionsStart, source.indexOf("            })", optionsStart));
  const transpiler = new Bun.Transpiler({ loader: "tsx" });
  for (const type of ["restaurant", "grocery", "pharmacy"]) {
    const navigated: string[] = [];
    const item = { _id: "p1", name: "صنف", price: 2500, isAvailable: true, options: [] };
    const shop = { ...store, type };
    const run = new Function("cart", "store", "router", "withStoreCheck", "setSelected", "isAhoKiosk", "selected", "qty", "labels", "extra",
      transpiler.transformSync(quick + "\nquickAdd(selected);\n" + options));
    run(cart, shop, { push: (p: string) => navigated.push(p) }, (fn: () => void) => fn(), () => {}, () => false, item, 2, [], 0);
    expect(cart.get().lines[0]?.quantity).toBe(3);
    expect(navigated).toEqual([]);
    cart.clearAll();
  }
});


test("product detail addition keeps the detail screen and saves choices and quantity", async () => {
  const source = await Bun.file(new URL("../app/product/[id].tsx", import.meta.url)).text();
  const callback = source.slice(source.indexOf("  const addToCart ="), source.indexOf("  const isFav ="));
  const item = { _id: "p1", name: "صنف", price: 2500 };
  const navigated: string[] = [];
  const run = new Function("cart", "store", "product", "quantity", "choices", "note", "extras", "missingRequired", "setToast", "t", "router", callback + "\naddToCart();");
  run(cart, store, item, 2, { size: "large" }, "", 500, false, () => {}, (ar: string) => ar, { replace: (p: string) => navigated.push(p) });
  expect(cart.get().lines[0]?.quantity).toBe(2);
  expect(cart.get().lines[0]?.options).toEqual(["size: large"]);
  expect(navigated).toEqual([]);
});
