import { expect, test } from "bun:test";
import { forgotPasswordBody, parseResetTarget, resetErrorText, resetPasswordBody, resetSentText } from "../../shared/password-reset";

test("an email asks for the code by email", () => {
  const target = parseResetTarget(" Name@Example.com ");
  expect(target).toEqual({ kind: "email", email: "name@example.com" });
  expect(forgotPasswordBody(target!)).toEqual({ email: "name@example.com" });
  expect(resetPasswordBody(target!, "123456", "new-password")).toEqual({ email: "name@example.com", code: "123456", newPassword: "new-password" });
  expect(resetSentText(target!)).toContain("name@example.com");
});

test("an Egyptian mobile in any common format asks for the code on WhatsApp", () => {
  for (const raw of ["01012345678", "+20 101 234 5678", "00201012345678", "٠١٠١٢٣٤٥٦٧٨"]) {
    const target = parseResetTarget(raw);
    expect(target).toEqual({ kind: "phone", phone: "01012345678" });
    expect(forgotPasswordBody(target!)).toEqual({ phone: "01012345678", channel: "whatsapp" });
  }
  const target = parseResetTarget("01012345678")!;
  expect(resetPasswordBody(target, "123456", "new-password")).toEqual({ phone: "01012345678", channel: "whatsapp", code: "123456", newPassword: "new-password" });
  expect(resetSentText(target)).toContain("واتساب");
});

test("anything else is rejected before any request", () => {
  expect(parseResetTarget("12345")).toBeNull();
  expect(parseResetTarget("not-an-email@")).toBeNull();
  expect(parseResetTarget("")).toBeNull();
});

test("a mobile reset on a server without the feature points the user to email", () => {
  const phone = parseResetTarget("01012345678");
  expect(resetErrorText(phone, 404)).toContain("الإيميل");
  expect(resetErrorText(phone, 400)).toContain("الإيميل");
  expect(resetErrorText(phone, 502, "WHATSAPP_PROVIDER_UNAVAILABLE")).toContain("واتساب");
  expect(resetErrorText(parseResetTarget("a@b.com"), 400, undefined, "Server says no")).toBe("Server says no");
});
