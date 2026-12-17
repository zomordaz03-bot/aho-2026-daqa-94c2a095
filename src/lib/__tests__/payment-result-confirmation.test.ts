import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "src/routes/_app.payment-result.tsx"), "utf8");

describe("payment result page", () => {
  it("settles on the server before showing success", () => {
    const settle = page.indexOf("current = await settleIntent(ref)");
    expect(settle).toBeGreaterThan(-1);
    expect(page.indexOf('setPhase("success")')).toBeGreaterThan(settle);
    expect(page).not.toContain("applyIntent(claimed ?? current)");
  });
  it("shows a pending state instead of success when confirmation is uncertain", () => {
    expect(page).toContain('setPhase("pending")');
  });
});
