import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { primaryPayAction } from "../src/lib/payment-actions";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the payment button never dead-ends and never starts a second charge while waiting", () => {
  expect(primaryPayAction("choose", false)).toBe("pay");
  expect(primaryPayAction("opening", false)).toBe("busy");
  // Waiting: reopen the SAME page; resumed without a link → just check.
  expect(primaryPayAction("waiting", true)).toBe("reopen");
  expect(primaryPayAction("waiting", false)).toBe("check");
  // Only a gateway-confirmed failure allows a new attempt.
  expect(primaryPayAction("failed", true)).toBe("retry");
  // Unconfirmed money movement: support, never a retry.
  expect(primaryPayAction("review", true)).toBe("support");
});

test("a new reference is minted only on retry after failure", () => {
  const src = read("app/payment.tsx");
  const retry = src.slice(src.indexOf("const retry = () =>"), src.indexOf("const action ="));
  expect(retry).toContain('if (stage !== "failed") return;');
  expect(retry).toContain("paymentRef.current = newPaymentRef()");
  expect(src.match(/paymentRef\.current = newPaymentRef\(\)/g)?.length).toBe(1);
  const wallet = read("app/(tabs)/wallet.tsx");
  expect(wallet.match(/ref\.current = newPaymentRef\(\)/g)?.length).toBe(1);
});

test("screens show success only from a settled receipt", () => {
  for (const file of ["app/payment.tsx", "app/(tabs)/wallet.tsx"]) {
    const src = read(file);
    expect(src).toContain("checkPaymentSettlement");
    expect(src).not.toContain("claimPayment");
    expect(src).not.toMatch(/status === "paid"\s*\|\|\s*status === "claimed"/);
  }
});
