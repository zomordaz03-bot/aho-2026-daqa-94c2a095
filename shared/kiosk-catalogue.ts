const norm = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const KIOSK_NAMES = new Set(["aho كشك", "aho kiosk", "أهو كشك", "اهو كشك", "أهوه كشك", "اهوه كشك"]);
const MART_NAMES = new Set(["aho مارت", "aho mart", "أهو مارت", "اهو مارت", "أهوه مارت", "اهوه مارت"]);

/**
 * AHO's own stores, one of each per zone (owner decision): the server type
 * ("kiosk" / "mart") first, then the exact reserved names. Never matches an
 * unrelated grocery storefront.
 */
export function isAhoKiosk(store: { name: string; type?: string | null }): boolean {
  return store.type === "kiosk" || KIOSK_NAMES.has(norm(store.name));
}

export function isAhoMart(store: { name: string; type?: string | null }): boolean {
  return store.type === "mart" || MART_NAMES.has(norm(store.name));
}

export function kioskGroups<T extends { category: string }>(products: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const product of products) {
    const items = groups.get(product.category) ?? [];
    items.push(product);
    groups.set(product.category, items);
  }
  return Array.from(groups, ([name, items]) => ({ name, items }));
}