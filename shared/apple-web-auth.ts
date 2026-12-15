/**
 * "Sign in with Apple" outside the iPhone (Android app + website).
 *
 * Apple has no native SDK there, so both use Apple's web sign-in with AHO's
 * own **Services ID**. Nothing secret lives here: the Services ID is a public
 * identifier, and the backend verifies Apple's signed `id_token` against it
 * (U78). The id_token carries SHA-256(nonce); only the device that started the
 * sign-in knows the raw nonce, so a token caught on the way back is useless.
 *
 * Services ID "AHO Web" created in Apple Developer (team 9F3634R8J9) with the
 * return URL below. The backend must accept it as an audience (B10); until
 * then Apple sign-in on Android shows the "not available yet" message.
 */
export const APPLE_WEB_SERVICES_ID = "com.aho.mohamedessa.web";

/** Apple posts the Android sign-in result here (registered as Return URL). */
export const APPLE_WEB_REDIRECT_URI = "https://www.aho-eg.com/api/auth/apple-callback";

/** Where the callback page sends the result inside the Android app. */
export const APPLE_APP_RETURN = "aho://apple-auth";
export const ANDROID_PACKAGE = "com.mohamedessa.aho";

const SERVICES_ID = /^[A-Za-z0-9][A-Za-z0-9.-]{2,126}[A-Za-z0-9]$/;
const STATE = /^app\.[A-Za-z0-9_-]{16,128}$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export function isAppleServicesId(value: unknown): value is string {
  return typeof value === "string" && SERVICES_ID.test(value) && value.includes(".");
}

export function appleWebEnabled(servicesId: string = APPLE_WEB_SERVICES_ID): boolean {
  return isAppleServicesId(servicesId);
}

/** Only states minted by the Android app are sent back into the app. */
export function isAppState(value: unknown): value is string {
  return typeof value === "string" && STATE.test(value);
}

export function looksLikeIdToken(value: unknown): value is string {
  return typeof value === "string" && value.length < 8192 && JWT.test(value);
}

/** Apple's hosted sign-in page for the Android app (form_post back to AHO). */
export function appleAuthorizeUrl(input: { servicesId: string; state: string; hashedNonce: string; redirectUri?: string }): string {
  const q = new URLSearchParams({
    response_type: "code id_token",
    response_mode: "form_post",
    scope: "name email",
    client_id: input.servicesId,
    redirect_uri: input.redirectUri ?? APPLE_WEB_REDIRECT_URI,
    state: input.state,
    nonce: input.hashedNonce,
  });
  return `https://appleid.apple.com/auth/authorize?${q.toString()}`;
}

/** Apple sends `user` (JSON with the name) on the very first sign-in only. */
export function appleUserName(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length > 2000) return undefined;
  try {
    const u = JSON.parse(raw) as { name?: { firstName?: unknown; lastName?: unknown } };
    const parts = [u?.name?.firstName, u?.name?.lastName]
      .map((p) => (typeof p === "string" ? p.trim().slice(0, 60) : ""))
      .filter(Boolean);
    return parts.length ? parts.join(" ") : undefined;
  } catch {
    return undefined;
  }
}

export type AppleReturn =
  | { ok: true; idToken: string; state: string; name?: string }
  | { ok: false; state?: string; error: "cancelled" | "failed" };

/** Validates what Apple posted to the callback. */
export function readAppleCallback(fields: { state?: unknown; id_token?: unknown; user?: unknown; error?: unknown }): AppleReturn {
  const state = isAppState(fields.state) ? fields.state : undefined;
  if (fields.error === "user_cancelled_authorize") return { ok: false, state, error: "cancelled" };
  if (!state || !looksLikeIdToken(fields.id_token)) return { ok: false, state, error: "failed" };
  return { ok: true, idToken: fields.id_token, state, name: appleUserName(fields.user) };
}

/** aho://apple-auth?... — what the Android app receives. */
export function appReturnUrl(result: AppleReturn): string {
  const q = new URLSearchParams();
  if (result.state) q.set("state", result.state);
  if (result.ok) {
    q.set("id_token", result.idToken);
    if (result.name) q.set("name", result.name);
  } else {
    q.set("error", result.error);
  }
  return `${APPLE_APP_RETURN}?${q.toString()}`;
}

/** Chrome on Android opens apps most reliably through an intent:// link. */
export function androidIntentUrl(appUrl: string): string {
  const rest = appUrl.replace(/^aho:\/\//, "");
  return `intent://${rest}#Intent;scheme=aho;package=${ANDROID_PACKAGE};end`;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Small page that hands the result to the app (auto + a visible button). */
export function appleCallbackHtml(result: AppleReturn): string {
  const appUrl = appReturnUrl(result);
  const intent = androidIntentUrl(appUrl);
  const title = result.ok ? "ارجع لتطبيق أهوه" : result.error === "cancelled" ? "تم إلغاء الدخول" : "تعذر الدخول بـ Apple";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>AHO</title>
<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f7ff;color:#111}main{text-align:center;padding:24px;max-width:360px}a{display:block;margin-top:16px;padding:14px 18px;border-radius:14px;background:#003CDD;color:#fff;text-decoration:none;font-weight:700}p{color:#555;line-height:1.6}</style></head>
<body><main><h1 style="font-size:20px">${escapeHtml(title)}</h1><p>لو التطبيق ما اتفتحش لوحده، اضغط الزرار.</p><a id="go" href="${escapeHtml(intent)}">افتح تطبيق أهوه</a></main>
<script>setTimeout(function(){location.replace(${JSON.stringify(intent).replace(/</g, "\\u003c")});},50);</script></body></html>`;
}

/** Parses aho://apple-auth params inside the app. */
export function readAppReturn(params: { id_token?: unknown; state?: unknown; name?: unknown; error?: unknown }): AppleReturn {
  const state = isAppState(params.state) ? params.state : undefined;
  if (params.error === "cancelled") return { ok: false, state, error: "cancelled" };
  if (params.error || !state || !looksLikeIdToken(params.id_token)) return { ok: false, state, error: "failed" };
  const name = typeof params.name === "string" && params.name.trim() ? params.name.trim().slice(0, 120) : undefined;
  return { ok: true, idToken: params.id_token, state, name };
}

/** One-time pending sign-in kept on the device for 10 minutes. */
export type ApplePending = { state: string; nonce: string; at: number };
export const APPLE_PENDING_TTL = 10 * 60 * 1000;

export function matchPending(pending: ApplePending | null, result: AppleReturn, now = Date.now()): string | null {
  if (!pending || !result.ok) return null;
  if (now - pending.at > APPLE_PENDING_TTL || now < pending.at) return null;
  return pending.state === result.state ? pending.nonce : null;
}
