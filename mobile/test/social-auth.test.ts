import { expect, test } from "bun:test";
import { readFileSync } from "fs";
import {
  SOCIAL_BLOCK_H,
  appleFullName,
  availableProviders,
  googleIosUrlScheme,
  isGoogleClientId,
  oauthErrorMessage,
  oauthRequestBody,
  parseOAuthResponse,
  readSocialConfig,
} from "../src/lib/social-auth";
import { HERO_MIN, LOGIN_FORM_BASE, fitsExtraForm, loginLayout } from "../src/lib/auth-layout";
import { tr } from "../src/lib/translate-core";

const WEB = "123456789012-abcdef0123456789abcdef.apps.googleusercontent.com";
const IOS = "123456789012-iosclient0123456789.apps.googleusercontent.com";
const on = readSocialConfig({ socialAuth: "on", googleWebClientId: WEB, googleIosClientId: IOS });

test("buttons stay hidden until AHO turns social sign-in on", () => {
  expect(readSocialConfig(undefined)).toEqual({ enabled: false, googleWebClientId: "", googleIosClientId: "" });
  expect(availableProviders("android", readSocialConfig({ googleWebClientId: WEB }), false)).toEqual([]);
});

test("only real Google client IDs are accepted, never secrets or URLs", () => {
  expect(isGoogleClientId(WEB)).toBe(true);
  for (const bad of ["", "GOCSPX-secret", "https://evil.test", "abc.apps.googleusercontent.com", 42, null]) {
    expect(isGoogleClientId(bad)).toBe(false);
  }
  expect(readSocialConfig({ socialAuth: "on", googleWebClientId: "GOCSPX-secret" }).googleWebClientId).toBe("");
});

test("Android shows Google only; iPhone shows Google and Apple", () => {
  expect(availableProviders("android", on, false)).toEqual(["google"]);
  expect(availableProviders("ios", on, true)).toEqual(["google", "apple"]);
  expect(availableProviders("ios", { ...on, googleIosClientId: "" }, true)).toEqual(["apple"]);
  expect(availableProviders("ios", on, false)).toEqual(["google"]);
  expect(availableProviders("web", on, true)).toEqual([]);
});

test("iOS URL scheme is the reversed client ID", () => {
  expect(googleIosUrlScheme(IOS)).toBe("com.googleusercontent.apps.123456789012-iosclient0123456789");
  expect(googleIosUrlScheme("nope")).toBeNull();
});

test("request body asks for the customer flow and never a role", () => {
  const body = oauthRequestBody({ idToken: "t" });
  expect(body).toEqual({ idToken: "t", app: "customer", client: "mobile" });
  expect(Object.keys(body)).not.toContain("role");
});

test("session parsing accepts flat and nested tokens and detects a missing phone", () => {
  expect(parseOAuthResponse({ accessToken: "a", refreshToken: "r", user: { _id: "u1", phone: "01012345678" } }))
    .toEqual({ tokens: { accessToken: "a", refreshToken: "r" }, userId: "u1", needsPhone: false, isNewUser: false });
  expect(parseOAuthResponse({ tokens: { accessToken: "a" }, user: { id: "u2" }, isNewUser: true }))
    .toMatchObject({ userId: "u2", needsPhone: true, isNewUser: true });
  expect(parseOAuthResponse({ accessToken: "a", needsPhone: false, user: { id: "u3" } })?.needsPhone).toBe(false);
  expect(parseOAuthResponse({ user: { id: "x" } })).toBeNull();
  expect(parseOAuthResponse(null)).toBeNull();
});

test("backend reasons become clear next steps, never the password message", () => {
  expect(oauthErrorMessage("google", "ACCOUNT_EXISTS_LOGIN_REQUIRED", 409)).toContain("كلمة المرور");
  expect(oauthErrorMessage("google", undefined, 401, "البريد أو كلمة المرور غير صحيحة")).toBe("تعذر الدخول بجوجل. حاول تاني.");
  expect(oauthErrorMessage("apple", undefined, 401)).toBe("تعذر الدخول بـ Apple. حاول تاني.");
  expect(oauthErrorMessage("google", undefined, 404)).toContain("لسه مش متاح");
  expect(oauthErrorMessage("google", undefined, 0, "تعذّر الاتصال بالإنترنت.")).toBe("تعذّر الاتصال بالإنترنت.");
});

test("Apple name is joined once and empty names are dropped", () => {
  expect(appleFullName(" محمد ", "عيسى")).toBe("محمد عيسى");
  expect(appleFullName(null, "")).toBeUndefined();
});

test("the login screen still fits without scrolling when the social row is shown", () => {
  for (const h of [480, 560, 640, 720, 800, 915, 1100]) {
    const l = loginLayout(h, 0, 0, false, SOCIAL_BLOCK_H);
    expect(l.heroHeight).toBeGreaterThanOrEqual(HERO_MIN);
    if (fitsExtraForm(h, 0, 0, SOCIAL_BLOCK_H)) {
      expect(l.heroHeight + (LOGIN_FORM_BASE + SOCIAL_BLOCK_H) * l.scale).toBeLessThanOrEqual(h + 1);
    }
  }
  expect(fitsExtraForm(480, 0, 0, SOCIAL_BLOCK_H)).toBe(false);
  expect(fitsExtraForm(640, 24, 16, SOCIAL_BLOCK_H)).toBe(true);
  expect(loginLayout(800, 0, 0, false, 0)).toEqual(loginLayout(800, 0, 0));
});

test("no provider secret or hosted-auth domain ships in the app code", () => {
  const files = ["../src/lib/social-auth.ts", "../src/lib/social-login.ts", "../src/components/SocialLoginButtons.tsx", "../app.config.ts"];
  for (const f of files) {
    const src = readFileSync(`${import.meta.dir}/${f}`, "utf8");
    expect(src).not.toMatch(/GOCSPX-|client_secret|lovable|supabase/i);
  }
});

test("social sign-in text has English versions", () => {
  expect(tr("المتابعة بجوجل", "en")).toBe("Continue with Google");
  expect(tr("أكمل رقم موبايلك", "en")).toBe("Add your mobile number");
});
