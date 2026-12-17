import { mockFetch } from "./mock-fetch";
import { afterEach, expect, test } from "bun:test";
import { clearRegistrationDraft, completeRegistration, getRegistrationDraft, REGISTRATION_DRAFT_MS, registrationResendSeconds, requestRegistrationCode } from "../src/lib/registration";
import { secureGetJSON } from "../src/lib/secure-storage";

const originalFetch = globalThis.fetch;
const realNow = Date.now;
const details = { name: "Registration Test", email: "test@example.com", phone: "01012345678", password: "test-only-password" };
afterEach(() => { globalThis.fetch = originalFetch; Date.now = realNow; clearRegistrationDraft(); });

test("registration requests an official code before creating the account with six digits", async () => {
  const requests: { url: string; body: Record<string, unknown>; authorization: string | null }[] = [];
  globalThis.fetch = (async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(String(init?.body)), authorization: new Headers(init?.headers).get("Authorization") });
    return new Response(JSON.stringify({ ok: true, data: String(url).endsWith("/register") ? { tokens: { accessToken: "test-token", refreshToken: "test-refresh" } } : {} }));
  }) as typeof fetch;
  await requestRegistrationCode(details);
  expect(requests).toHaveLength(1);
  expect(requests[0]?.url).toBe("https://www.aho-eg.com/api/auth/request-otp");
  expect(requests[0]?.body).toEqual({ email: "test@example.com", purpose: "register" });
  expect(requests[0]?.authorization).toBeNull();
  expect(getRegistrationDraft()?.codeRequested).toBe(true);
  expect(await completeRegistration("123456")).toEqual({ accessToken: "test-token", refreshToken: "test-refresh" });
  expect(requests[1]?.url).toBe("https://www.aho-eg.com/api/auth/register");
  expect(requests[1]?.body).toEqual({ ...details, code: "123456", client: "mobile" });
  expect(requests[1]?.authorization).toBeNull();
  expect(requests).toHaveLength(2);
  expect(requests.some((request) => request.url.includes("/customer/addresses"))).toBe(false);
  expect(requests[1]?.body).not.toHaveProperty("addresses");
  expect(getRegistrationDraft()).toBeNull();
  expect(secureGetJSON("auth.registration-draft")).toBeNull();
});

test("delivery failure keeps a recoverable draft without claiming account creation", async () => {
  let calls = 0;
  globalThis.fetch = mockFetch(async () => { calls++; return new Response(JSON.stringify({ ok: false, message: "EMAIL_PROVIDER_ERROR" }), { status: 500 }); });
  await expect(requestRegistrationCode(details)).rejects.toThrow("EMAIL_PROVIDER_ERROR");
  expect(calls).toBe(1);
  expect(getRegistrationDraft()?.codeRequested).toBe(false);
  await expect(completeRegistration("123456")).rejects.toThrow();
  expect(calls).toBe(1);
});

test("resend waits 45 seconds and never creates another account", async () => {
  let now = realNow(); Date.now = () => now;
  let calls = 0;
  globalThis.fetch = mockFetch(async () => { calls++; return new Response(JSON.stringify({ ok: true })); });
  await requestRegistrationCode(details);
  expect(registrationResendSeconds()).toBe(45);
  await expect(requestRegistrationCode()).rejects.toThrow();
  expect(calls).toBe(1);
  now += 45000;
  await requestRegistrationCode();
  expect(calls).toBe(2);
});

test("invalid codes retain the draft and allow a corrected registration", async () => {
  let calls = 0;
  globalThis.fetch = (async (url) => {
    calls++;
    return String(url).endsWith("/register")
      ? new Response(JSON.stringify({ ok: false, message: "INVALID_CODE" }), { status: 400 })
      : new Response(JSON.stringify({ ok: true }));
  }) as typeof fetch;
  await requestRegistrationCode(details);
  await expect(completeRegistration("12345")).rejects.toThrow();
  expect(calls).toBe(1);
  await expect(completeRegistration("123456")).rejects.toThrow("INVALID_CODE");
  expect(getRegistrationDraft()?.password).toBe(details.password);
});

test("expired registration credentials are deleted after ten minutes", async () => {
  let now = realNow(); Date.now = () => now;
  globalThis.fetch = mockFetch(async () => new Response(JSON.stringify({ ok: true })));
  await requestRegistrationCode(details);
  expect(REGISTRATION_DRAFT_MS).toBe(600000);
  now += 600000;
  expect(getRegistrationDraft()).toBeNull();
  expect(secureGetJSON("auth.registration-draft")).toBeNull();
});

test("double confirmation submits once and cannot restore a cleared draft", async () => {
  let resolve: ((value: Response) => void) | undefined;
  let writes = 0;
  globalThis.fetch = (async (url) => {
    if (!String(url).endsWith("/register")) return new Response(JSON.stringify({ ok: true }));
    writes++;
    return new Promise<Response>((done) => { resolve = done; });
  }) as typeof fetch;
  await requestRegistrationCode(details);
  const first = completeRegistration("123456");
  await expect(completeRegistration("123456")).rejects.toThrow();
  expect(writes).toBe(1);
  clearRegistrationDraft();
  resolve?.(new Response(JSON.stringify({ ok: true, accessToken: "late-token" })));
  await expect(first).rejects.toThrow();
  expect(getRegistrationDraft()).toBeNull();
});
test("a failed dispatch can be retried and a longer provider cooldown is honored", async () => {
  let calls = 0;
  globalThis.fetch = (async () => Response.json({ ok: true, data: { sent: ++calls > 1, resendAfterSeconds: 90 } })) as typeof fetch;
  await expect(requestRegistrationCode(details)).rejects.toThrow();
  expect(getRegistrationDraft()?.codeRequested).toBe(false);
  expect(registrationResendSeconds()).toBe(0);
  await requestRegistrationCode();
  expect(getRegistrationDraft()?.codeRequested).toBe(true);
  expect(registrationResendSeconds()).toBe(90);
});
