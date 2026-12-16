import { expect, test } from "bun:test";
import { phoneVerificationState, verificationError, VERIFICATION_COPY, egyptMobile, otpDigits, needsPhoneVerification, requireCheckoutVerification, resendSeconds, CHECKOUT_VERIFICATION, type VerificationApi } from "../../shared/checkout-verification";

test("Egyptian WhatsApp numbers normalize to E.164, including Arabic digits", () => {
  expect(egyptMobile("01012345678")).toBe("+201012345678");
  expect(egyptMobile("٠١١١٢٣٤٥٦٧٨")).toBe("+201112345678");
  expect(egyptMobile("+20 12 1234 5678")).toBe("+201212345678");
  expect(egyptMobile("00201512345678")).toBe("+201512345678");
});
test("Invalid and non-Egyptian phones cannot request a code", () => {
  for (const value of ["", "01412345678", "010123", "+15551234567"]) expect(egyptMobile(value)).toBeNull();
});
test("OTP accepts Arabic and Persian digits without interpreting them as numbers", () => {
  expect(otpDigits("٠١۲٣۴٥")).toBe("012345");
});
test("Only the explicit backend reason opens the gate", () => {
  expect(needsPhoneVerification({ reason: "PHONE_VERIFICATION_REQUIRED" })).toBe(true);
  expect(needsPhoneVerification({ status: 403, message: "PHONE_VERIFICATION_REQUIRED" })).toBe(false);
  expect(needsPhoneVerification({ reason: "ROLE_MISMATCH" })).toBe(false);
});
test("Server requires verification before order side effects", async () => {
  const paths: string[] = [];
  const api = (async (path: string) => { paths.push(path); return { required: true }; }) as VerificationApi;
  await expect(requireCheckoutVerification(api)).rejects.toMatchObject({ reason: "PHONE_VERIFICATION_REQUIRED" });
  expect(paths).toEqual([CHECKOUT_VERIFICATION.status]);
});
test("Verified or exempt server decision allows checkout", async () => {
  await expect(requireCheckoutVerification((async () => ({ required: false })) as VerificationApi)).resolves.toBeUndefined();
});
test("Only explicitly unsupported status route preserves predeployment behaviour", async () => {
  for (const status of [404, 501]) await expect(requireCheckoutVerification(async () => { throw { status }; })).resolves.toBeUndefined();
  for (const status of [0, 401, 403, 500]) await expect(requireCheckoutVerification(async () => { throw { status }; })).rejects.toMatchObject({ status });
});
test("Malformed server status does not authorize checkout", async () => {
  await expect(requireCheckoutVerification((async () => ({})) as VerificationApi)).rejects.toThrow();
});
test("Resend timer is deadline based and never negative", () => {
  expect(resendSeconds(45000, 0)).toBe(45);
  expect(resendSeconds(45000, 44200)).toBe(1);
  expect(resendSeconds(45000, 46000)).toBe(0);
});

test("Verification errors never expose provider messages", () => {
  expect(verificationError({ reason: "OTP_INVALID" })).toBe(VERIFICATION_COPY.wrong);
  expect(verificationError({ reason: "OTP_EXPIRED" })).toBe(VERIFICATION_COPY.expired);
  expect(verificationError({ message: "Twilio secret or internal body" })).toBe(VERIFICATION_COPY.unavailable);
  expect(verificationError({ reason: "TWILIO_VERIFY_FAILED", status: 502 })).toBe(`${VERIFICATION_COPY.unavailable} (TWILIO_VERIFY_FAILED)`);
  expect(verificationError({ status: 500, message: "secret" })).toBe(`${VERIFICATION_COPY.unavailable} (HTTP 500)`);
});

test("Checkout exemption or missing status never claims verified phone", () => {
  expect(phoneVerificationState({ required: false })).toBe("unknown");
  expect(phoneVerificationState(undefined)).toBe("unknown");
  expect(phoneVerificationState({ required: false, verified: false })).toBe("unknown");
});
test("Only explicit server verification shows verified and suppresses the reminder", () => {
  expect(phoneVerificationState({ required: false, verified: true })).toBe("verified");
});
test("Server-required verification shows the contextual first-order reminder", () => {
  expect(phoneVerificationState({ required: true })).toBe("required");
});

import { retryAfterSeconds } from "../src/lib/api";
test("reads the server cooldown from Retry-After or the body", () => {
  const res = (v: string | null) => ({ headers: { get: () => v } });
  expect(retryAfterSeconds(res("45"), null)).toBe(45);
  expect(retryAfterSeconds(res(null), { reason: "RESEND_COOLDOWN", retryAfter: 30 })).toBe(30);
  expect(retryAfterSeconds(res(null), { data: { resendIn: 120 } })).toBe(120);
  expect(retryAfterSeconds(res(null), { message: "x" })).toBeUndefined();
});
