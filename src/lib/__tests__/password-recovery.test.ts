import { afterEach, describe, expect, it, vi } from "vitest";
import { requestPasswordCode, resetPasswordWithCode } from "../password-recovery";

afterEach(() => vi.unstubAllGlobals());
function mockResponse(body: object, status = 200) {
  const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
}
describe("email OTP password recovery", () => {
  it("requests a code for the normalized email without saved session credentials", async () => {
    const fetch = mockResponse({ ok: true, data: { resendAfterSeconds: 45, expiresInSeconds: 600 } });
    expect(await requestPasswordCode(" Tester@Example.com ")).toMatchObject({ resendAfterSeconds: 45, expiresInSeconds: 600, target: { kind: "email" } });
    expect(fetch).toHaveBeenCalledWith("/api/proxy/auth/forgot-password", expect.objectContaining({ credentials: "omit", body: JSON.stringify({ email: "tester@example.com" }) }));
  });
  it("sends the email code and new password to the official reset contract", async () => {
    const fetch = mockResponse({ ok: true });
    await resetPasswordWithCode("tester@example.com", "123456", "new-password");
    expect(fetch).toHaveBeenCalledWith("/api/proxy/auth/reset-password", expect.objectContaining({ body: JSON.stringify({ email: "tester@example.com", code: "123456", newPassword: "new-password" }) }));
  });
  it("rejects a password shorter than eight characters before sending", async () => {
    const fetch = mockResponse({ ok: true });
    await expect(resetPasswordWithCode("tester@example.com", "123456", "1234567")).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects a code that is not six digits", async () => {
    const fetch = mockResponse({ ok: true });
    await expect(resetPasswordWithCode("tester@example.com", "12345", "new-password")).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not report success when a 200 envelope reports failure", async () => {
    mockResponse({ ok: false, message: "Code expired" });
    await expect(resetPasswordWithCode("tester@example.com", "123456", "new-password")).rejects.toThrow("Code expired");
  });
  it("sends a mobile number to WhatsApp recovery in the normalized form", async () => {
    const fetch = mockResponse({ ok: true, data: { resendAfterSeconds: 60 } });
    expect(await requestPasswordCode("+20 101 234 5678")).toMatchObject({ target: { kind: "phone", phone: "01012345678" } });
    expect(fetch).toHaveBeenCalledWith("/api/proxy/auth/forgot-password", expect.objectContaining({ body: JSON.stringify({ phone: "01012345678", channel: "whatsapp" }) }));
  });
  it("resets by mobile with the WhatsApp code", async () => {
    const fetch = mockResponse({ ok: true });
    await resetPasswordWithCode("01012345678", "123456", "new-password");
    expect(fetch).toHaveBeenCalledWith("/api/proxy/auth/reset-password", expect.objectContaining({ body: JSON.stringify({ phone: "01012345678", channel: "whatsapp", code: "123456", newPassword: "new-password" }) }));
  });
  it("tells the user to use email when mobile reset is not deployed yet", async () => {
    mockResponse({ ok: false, message: "Validation failed" }, 400);
    await expect(requestPasswordCode("01012345678")).rejects.toThrow("الاستعادة برقم الموبايل لسه بتتفعّل");
  });
  it("rejects input that is neither an email nor an Egyptian mobile", async () => {
    const fetch = mockResponse({ ok: true });
    await expect(requestPasswordCode("12345")).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not report sending success on a server error", async () => {
    mockResponse({ ok: false, message: "Mail unavailable" }, 502);
    await expect(requestPasswordCode("tester@example.com")).rejects.toThrow("Mail unavailable");
  });
});
import { requestRegisterCode } from "../otp";

it.each([{ sent: false }, { ok: true, data: { sent: false } }, { success: false }, { ok: true, data: { success: false } }, {}])("rejects an unconfirmed dispatch %j", async body => {
  mockResponse(body);
  await expect(requestRegisterCode("test@example.com")).rejects.toThrow();
  mockResponse(body);
  await expect(requestPasswordCode("test@example.com")).rejects.toThrow();
});
it("requests registration without cookies or automatic replays", async () => {
  const send = mockResponse({ ok: true, data: { sent: true } });
  await requestRegisterCode(" Test@Example.com ");
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("/api/proxy/auth/request-otp", expect.objectContaining({
    credentials: "omit", body: JSON.stringify({ email: "test@example.com", purpose: "register" }),
  }));
});
