import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(n) ? [p] : []; });
describe("safe modal", () => {
  test("screens never open a raw native Modal that loses notch insets", () => {
    const bad = [...files("app"), ...files("src/components")].filter((f) => !f.endsWith("SafeModal.tsx") && /<Modal[\s>]/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
