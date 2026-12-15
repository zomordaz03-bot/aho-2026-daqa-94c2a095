import { expect, it } from "vitest";
import { forgotPasswordBody, normalizeResetCode, parseResetTarget, resetDelay, resetPasswordBody } from "../../../shared/password-reset";

it("normalizes login identifiers and uses WhatsApp only for phones", () => {
  const phone = parseResetTarget("+٢٠ ١٠ ١٢٣٤ ٥٦٧٨")!;
  const payload = { phone: "01012345678", channel: "whatsapp" };
  expect(forgotPasswordBody(phone)).toEqual(payload);
  expect(resetPasswordBody(phone, "123456", "example1")).toEqual({ ...payload, code: "123456", newPassword: "example1" });
  expect(forgotPasswordBody(parseResetTarget(" A@Example.com ")!)).toEqual({ email: "a@example.com" });
  expect(parseResetTarget("01312345678")).toBeNull();
});

it("accepts mixed digits, preserving leading zeroes", () => {
  expect(normalizeResetCode("٠1۲-٣۴۵7")).toBe("012345");
});

it("waits at least a minute and respects longer server delays", () => {
  expect([undefined, 0, 45, 90.1, NaN].map(resetDelay)).toEqual([60, 60, 60, 91, 60]);
});
