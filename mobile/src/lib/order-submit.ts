/** Double-tap guard + stable idempotency key for "place order".
 *  The lock flips synchronously on the first tap (before React re-renders the disabled state);
 *  the key stays the same for retries of the same basket so the server can reject duplicates. */
export function createOrderSubmitGuard(makeKey: () => string) {
  let busy = false;
  let key: string | null = null;
  let signature = "";
  return {
    /** Returns false when a submission is already in flight. */
    tryLock(): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    unlock() { busy = false; },
    /** Same basket → same key (safe retry); changed basket → new key. */
    keyFor(basketSignature: string): string {
      if (!key || basketSignature !== signature) { key = makeKey(); signature = basketSignature; }
      return key;
    },
    /** After the server accepted the order, a new order must use a new key. */
    reset() { key = null; signature = ""; busy = false; },
    get busy() { return busy; },
  };
}
export function basketSignature(storeId: string | null | undefined, lines: { productId: string; quantity: number; options?: string[] }[], extra = ""): string {
  return [storeId ?? "", ...lines.map((l) => `${l.productId}x${l.quantity}:${(l.options ?? []).join("|")}`), extra].join(";");
}

// Sign the actual request, including options, prescription, coupon and tip.
// Keep the reference in memory until this checkout succeeds or changes.
export function orderAttempt<T extends { paymentMethod: string }>(
  guard: ReturnType<typeof createOrderSubmitGuard>, payload: T, amount: number,
) {
  const idempotencyKey = guard.keyFor(JSON.stringify([payload, amount]));
  return { idempotencyKey, paymentRef: payload.paymentMethod === "card" ? idempotencyKey : undefined };
}
