/**
 * Pure helpers for "Continue with Google" and "Sign in with Apple".
 *
 * The providers are AHO's own Google Cloud / Apple Developer accounts — never a
 * hosted auth proxy — so the consent screen always says "AHO". The app only
 * collects the provider's proof (Google idToken / Apple identityToken) and the
 * official backend verifies it and issues the normal AHO session (U74).
 * Nothing here imports React Native so it stays unit-testable in plain Bun.
 */
import type { AuthTokens } from "./api";

export type SocialProvider = "google" | "apple";

export type SocialConfig = {
  /** Off until the backend endpoint `/auth/oauth/:provider` is live (U74). */
  enabled: boolean;
  googleWebClientId: string;
  googleIosClientId: string;
};

const GOOGLE_CLIENT_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;

export function isGoogleClientId(value: unknown): value is string {
  return typeof value === "string" && GOOGLE_CLIENT_ID.test(value.trim());
}

/** iOS needs the reversed client ID registered as a URL scheme. */
export function googleIosUrlScheme(iosClientId: unknown): string | null {
  if (!isGoogleClientId(iosClientId)) return null;
  return `com.googleusercontent.apps.${iosClientId.trim().replace(/\.apps\.googleusercontent\.com$/, "")}`;
}

export function readSocialConfig(extra: Record<string, unknown> | null | undefined): SocialConfig {
  const e = extra ?? {};
  return {
    enabled: e["socialAuth"] === "on",
    googleWebClientId: isGoogleClientId(e["googleWebClientId"]) ? String(e["googleWebClientId"]).trim() : "",
    googleIosClientId: isGoogleClientId(e["googleIosClientId"]) ? String(e["googleIosClientId"]).trim() : "",
  };
}

/**
 * Which buttons to show. Google needs the server (web) client ID everywhere and
 * the iOS client ID on iPhone. Apple uses the system sheet on iPhone, and on
 * Android Apple's web sign-in — only once AHO's Services ID is set (U78).
 */
export function availableProviders(platform: string, config: SocialConfig, appleSupported: boolean, appleWeb = false): SocialProvider[] {
  if (!config.enabled) return [];
  const out: SocialProvider[] = [];
  const google = Boolean(config.googleWebClientId) && (platform === "android" || (platform === "ios" && Boolean(config.googleIosClientId)));
  if (google) out.push("google");
  if ((platform === "ios" && appleSupported) || (platform === "android" && appleWeb)) out.push("apple");
  return out;
}

export type OAuthPayload =
  | { idToken: string }
  | { identityToken: string; authorizationCode?: string; nonce: string; fullName?: string; flow?: "web" };

/** The role always comes from the server; `app` only picks the customer flow. */
export function oauthRequestBody(payload: OAuthPayload) {
  return { ...payload, app: "customer" as const, client: "mobile" as const };
}

export type OAuthSession = { tokens: AuthTokens; userId?: string; needsPhone: boolean; isNewUser: boolean; needsPassword: boolean };

/** Accepts `{ accessToken }`, `{ tokens: {...} }`, with or without the `data` envelope already removed. */
export function parseOAuthResponse(res: unknown): OAuthSession | null {
  const r = (res ?? {}) as AuthTokens & {
    tokens?: AuthTokens;
    user?: { _id?: string; id?: string; phone?: string | null; hasPassword?: boolean };
    needsPhone?: boolean;
    needsPassword?: boolean;
    isNewUser?: boolean;
  };
  const accessToken = r.accessToken ?? r.tokens?.accessToken;
  if (!accessToken) return null;
  const refreshToken = r.refreshToken ?? r.tokens?.refreshToken;
  const needsPhone = typeof r.needsPhone === "boolean" ? r.needsPhone : Boolean(r.user) && !r.user?.phone;
  // Only an explicit server answer counts: a missing field never nags password users.
  const needsPassword = r.needsPassword === true || r.user?.hasPassword === false;
  return {
    tokens: { accessToken, refreshToken },
    userId: r.user?._id ?? r.user?.id,
    needsPhone,
    isNewUser: r.isNewUser === true,
    needsPassword,
  };
}

const GENERIC: Record<SocialProvider, string> = {
  google: "تعذر الدخول بجوجل. حاول تاني.",
  apple: "تعذر الدخول بـ Apple. حاول تاني.",
};

/** Stable backend reasons (U74) → the customer's next step, in Arabic. */
export function oauthErrorMessage(provider: SocialProvider, reason: string | undefined, status: number, serverMessage?: string): string {
  switch (reason) {
    case "ACCOUNT_EXISTS_LOGIN_REQUIRED":
      return "عندك حساب بنفس الإيميل. ادخل بالإيميل وكلمة المرور الأول.";
    case "OAUTH_EMAIL_UNVERIFIED":
      return "الإيميل ده مش متأكد عند جوجل. ادخل بالإيميل وكلمة المرور.";
    case "OAUTH_TOKEN_INVALID":
      return "تعذر التأكد من حسابك. حاول تاني.";
    case "ACCOUNT_DISABLED":
      return "الحساب ده متوقف. كلّم الدعم.";
    case "ROLE_MISMATCH":
      return "الحساب ده مش حساب عميل.";
  }
  if (status === 0 && serverMessage) return serverMessage;
  if (status === 404 || status === 501) return "الدخول بالطريقة دي لسه مش متاح. ادخل بالإيميل وكلمة المرور.";
  // A bare 401 here is never "wrong password" — the generic api() text would mislead.
  if (status === 401 || status === 403) return GENERIC[provider];
  return serverMessage || GENERIC[provider];
}

/** Apple sends the name on the first sign-in only. */
export function appleFullName(given?: string | null, family?: string | null): string | undefined {
  const name = [given, family].map((p) => (p ?? "").trim()).filter(Boolean).join(" ");
  return name || undefined;
}

/** Set-password answers (U78) → what the customer should do next. */
export function setPasswordErrorMessage(reason: string | undefined, status: number, serverMessage?: string): string {
  if (reason === "PASSWORD_ALREADY_SET" || status === 409) return "حسابك عليه كلمة مرور بالفعل. لو نسيتها استخدم «نسيت كلمة المرور».";
  if (status === 404 || status === 501) return "الخدمة دي لسه مش متاحة. تقدر تكمل وتضيفها بعدين من الإعدادات.";
  if (status === 0 && serverMessage) return serverMessage;
  return serverMessage || "تعذر حفظ كلمة المرور. حاول تاني.";
}

/** Extra form height the login screen reserves for the social row. */
export const SOCIAL_BLOCK_H = 84;
