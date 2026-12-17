import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const wallet = readFileSync(join(import.meta.dir, "../app/(tabs)/wallet.tsx"), "utf8");

describe("wallet top-up confirmation", () => {
  test("says the amount was added only after the server settles it", () => {
    const settled = wallet.indexOf('result.state === "settled"');
    expect(settled).toBeGreaterThan(-1);
    expect(wallet.indexOf("لمحفظتك ✅")).toBeGreaterThan(settled);
    expect(wallet).toContain("settle: () => settlePayment(reference)");
  });
  test("uncertain settlement asks the customer not to pay again", () => {
    expect(wallet).toContain('result.state === "review"');
    expect(wallet).toContain("ما تدفعش تاني");
  });
});
