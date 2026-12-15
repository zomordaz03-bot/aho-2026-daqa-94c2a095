import { expect, test } from "bun:test";
import {
  APPLE_WEB_SERVICES_ID,
  androidIntentUrl,
  appReturnUrl,
  appleAuthorizeUrl,
  appleCallbackHtml,
  appleUserName,
  appleWebEnabled,
  isAppleServicesId,
  matchPending,
  readAppReturn,
  readAppleCallback,
} from "../../shared/apple-web-auth";

const TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln";
const STATE = "app.0123456789abcdef0123";

test("uses AHO's real Services ID and rejects malformed ones", () => {
  expect(APPLE_WEB_SERVICES_ID).toBe("com.aho.mohamedessa.web");
  expect(appleWebEnabled()).toBe(true);
  expect(appleWebEnabled("com.mohamedessa.aho.web")).toBe(true);
  for (const bad of ["", "web", "https://evil.test", "com.aho web", "-x.y"]) expect(isAppleServicesId(bad)).toBe(false);
});

test("authorize URL asks Apple for a signed token bound to the hashed nonce", () => {
  const u = new URL(appleAuthorizeUrl({ servicesId: "com.mohamedessa.aho.web", state: STATE, hashedNonce: "abc" }));
  expect(u.origin).toBe("https://appleid.apple.com");
  expect(u.searchParams.get("response_type")).toBe("code id_token");
  expect(u.searchParams.get("response_mode")).toBe("form_post");
  expect(u.searchParams.get("nonce")).toBe("abc");
  expect(u.searchParams.get("state")).toBe(STATE);
  expect(u.searchParams.get("redirect_uri")).toBe("https://www.aho-eg.com/api/auth/apple-callback");
});

test("callback accepts only app states and JWT-shaped tokens", () => {
  expect(readAppleCallback({ state: STATE, id_token: TOKEN })).toEqual({ ok: true, idToken: TOKEN, state: STATE, name: undefined });
  expect(readAppleCallback({ state: "web.x", id_token: TOKEN })).toMatchObject({ ok: false, error: "failed" });
  expect(readAppleCallback({ state: STATE, id_token: "<script>" })).toMatchObject({ ok: false, error: "failed" });
  expect(readAppleCallback({ state: STATE, error: "user_cancelled_authorize" })).toEqual({ ok: false, state: STATE, error: "cancelled" });
});

test("first-time name is read safely", () => {
  expect(appleUserName(JSON.stringify({ name: { firstName: " محمد ", lastName: "عيسى" } }))).toBe("محمد عيسى");
  expect(appleUserName("{bad")).toBeUndefined();
  expect(appleUserName(undefined)).toBeUndefined();
});

test("round trip through the app link keeps token, state and name", () => {
  const url = appReturnUrl({ ok: true, idToken: TOKEN, state: STATE, name: "محمد" });
  expect(url.startsWith("aho://apple-auth?")).toBe(true);
  const params = Object.fromEntries(new URL(url.replace("aho://", "https://x/")).searchParams);
  expect(readAppReturn(params)).toEqual({ ok: true, idToken: TOKEN, state: STATE, name: "محمد" });
  expect(androidIntentUrl(url)).toMatch(/^intent:\/\/apple-auth\?.*#Intent;scheme=aho;package=com\.mohamedessa\.aho;end$/);
});

test("callback page never injects raw input into HTML or script", () => {
  const html = appleCallbackHtml({ ok: true, idToken: TOKEN, state: STATE, name: '"><img src=x onerror=alert(1)></script>' });
  expect(html).not.toContain("<img");
  expect(html).not.toMatch(/<\/script>[^]*<\/script>/);
});

test("the returned token is used only with the matching, fresh pending sign-in", () => {
  const now = 1_000_000;
  const pending = { state: STATE, nonce: "raw-nonce", at: now };
  const result = readAppReturn({ id_token: TOKEN, state: STATE });
  expect(matchPending(pending, result, now + 1000)).toBe("raw-nonce");
  expect(matchPending({ ...pending, state: "app.ffffffffffffffffffff" }, result, now)).toBeNull();
  expect(matchPending(pending, result, now + 11 * 60 * 1000)).toBeNull();
  expect(matchPending(null, result, now)).toBeNull();
});
