import { codeRequestAccepted } from "../../../shared/code-delivery";
import { useSyncExternalStore } from "react";
import { getDeviceId } from "./device-id";
import { KEYS, accountGeneration, accountOwner, bindAccount, clearAccountData } from "./storage";
import { secureGetJSON, secureRemove, secureSetJSON } from "./secure-storage";
import { createLogger } from "./logger";
import { OFFICIAL_API_URL, WEB_BRIDGE_URL } from "./connection-config";

/**
 * Direct backend client. The native app talks to the AHO REST API itself —
 * there is no web proxy and no shared browser session.
 *
 * Responsibilities kept in this one place:
 *  - secure token storage + single-flight refresh on 401
 *  - request timeout (AbortController)
 *  - retry with exponential backoff for idempotent calls
 *  - envelope unwrapping + typed ApiError
 *  - structured logging with redacted headers
 */
export const API_URL = OFFICIAL_API_URL;

const logger = createLogger("api");

const TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

export type AuthTokens = { accessToken?: string; refreshToken?: string };
export type Envelope<T> = { ok?: boolean; success?: boolean; data?: T; message?: unknown; error?: unknown };

/** Turns any server error shape (string, {message}, {code}) into readable Arabic text. */
export function errorText(body: unknown, fallback: string): string {
  const pick = (v: unknown): string | null => {
    if (typeof v === "string" && v.trim() && v !== "[object Object]") return v.trim();
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      return pick(o["message"]) ?? pick(o["error"]) ?? pick(o["msg"]) ?? null;
    }
    return null;
  };
  return pick(body) ?? fallback;
}

/** Machine-readable reason the backend sends next to the human message. */
export function errorReason(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const o = body as Record<string, unknown>;
  const nested = [o, o["error"], o["data"]]
    .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object");
  for (const v of nested) {
    const r = v["reason"] ?? v["code"];
    if (typeof r === "string" && r.trim()) return r.trim();
  }
  return undefined;
}

/** Seconds to wait, from Retry-After or a body hint (retryAfter / resendIn / data.resendIn). */
export function retryAfterSeconds(res: { headers: { get(name: string): string | null } } | null, body: unknown): number | undefined {
  const header = Number(res?.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return Math.min(Math.ceil(header), 3600);
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const data = b?.data && typeof b.data === "object" ? (b.data as Record<string, unknown>) : null;
  for (const v of [b?.retryAfter, b?.resendIn, data?.retryAfter, data?.resendIn]) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return Math.min(Math.ceil(v), 3600);
  }
  return undefined;
}

export class ApiError extends Error {
  status: number;
  /** Machine reason the backend sends beside the human message, e.g. "ROLE_MISMATCH". */
  reason?: string;
  /** Seconds the server asks us to wait (429 / RESEND_COOLDOWN), when it says. */
  retryAfter?: number;
  /** 0 = network/timeout, i.e. worth retrying. */
  constructor(message: string, status: number, reason?: string, retryAfter?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
  get isNetwork() {
    return this.status === 0;
  }
  get isAuth() {
    return this.status === 401 || this.status === 403;
  }
}

const authListeners = new Set<() => void>();
function tokenOwner(token?: string): string | null {
  try {
    const encoded = token?.split(".")[1];
    if (!encoded) return null;
    const data = JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
    const id = data["sub"] ?? data["userId"] ?? data["id"] ?? data["_id"];
    return typeof id === "string" && id ? id : null;
  } catch { return null; }
}
function notifyAuth() {
  authListeners.forEach((l) => l());
}

export const auth = {
  get(): AuthTokens | null {
    return secureGetJSON<AuthTokens>(KEYS.tokens);
  },
  set(tokens: AuthTokens, userId?: string) {
    if (!tokens.accessToken && !tokens.refreshToken) return;
    const nextOwner = tokenOwner(tokens.accessToken) ?? userId ?? accountOwner();
    secureSetJSON(KEYS.tokens, tokens);
    bindAccount(nextOwner);
    notifyAuth();
  },
  clear() {
    secureRemove(KEYS.tokens);
    secureRemove("auth.pending");
    secureRemove("auth.email-verified");
    clearAccountData();
    notifyAuth();
  },
  get isAuthenticated() {
    return Boolean(secureGetJSON<AuthTokens>(KEYS.tokens)?.accessToken);
  },
  subscribe(listener: () => void) {
    authListeners.add(listener);
    return () => {
      authListeners.delete(listener);
    };
  },
};
// Legacy unscoped snapshots are inaccessible. Never display a past account
// on cold launch when its credentials have been retired by the security upgrade.
if (!auth.get() && accountOwner() !== "guest") clearAccountData();

/** Reactive auth flag: re-renders the screen when login/logout happens. */
export function useAuthed() {
  return useSyncExternalStore(
    (cb) => auth.subscribe(cb),
    () => auth.isAuthenticated,
    () => auth.isAuthenticated,
  );
}

/**
 * Fired once when the server rejects the session and refreshing failed, so the
 * app can send the customer back to login instead of showing dead screens.
 */
const expiredListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void) {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}
function emitSessionExpired() {
  expiredListeners.forEach((l) => l());
}

/**
 * Refresh outcomes matter: "rejected" means the server killed the session
 * (safe to sign out), while "offline" means we simply couldn't ask — the
 * session must survive a flaky network.
 */
export type RefreshResult = "ok" | "rejected" | "offline";

/** Concurrent 401s must trigger exactly one refresh round-trip. */
let refreshing: Promise<RefreshResult> | null = null;

function refresh(): Promise<RefreshResult> {
  if (refreshing) return refreshing;
  refreshing = (async (): Promise<RefreshResult> => {
    const originalSession = auth.get();
    const refreshToken = originalSession?.refreshToken;
    if (!refreshToken) return auth.get()?.accessToken ? "offline" : "rejected";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
      if (!res.ok) {
        // Only a definitive "no" from the server ends the session. A busy
        // server (5xx), a rate limit (429 — several phones on one Wi-Fi) or a
        // gateway hiccup must never sign the customer out.
        if (res.status !== 400 && res.status !== 401 && res.status !== 403) {
          logger.warn("refresh unavailable — keeping session", { status: res.status });
          return "offline";
        }
        // Another refresh may have already rotated the token while this one
        // was in flight — then the session is fine, just retry with it.
        if (auth.get()?.refreshToken !== refreshToken || auth.get()?.accessToken !== originalSession?.accessToken) return "offline";
        // Don't wipe the session here — the caller confirms with /auth/me first.
        logger.warn("refresh rejected", { status: res.status });
        return "rejected";
      }
      const body = (await res.json().catch(() => null)) as Envelope<AuthTokens & { tokens?: AuthTokens }> | null;
      const data = body?.data;
      const accessToken = data?.accessToken ?? data?.tokens?.accessToken;
      const nextRefresh = data?.refreshToken ?? data?.tokens?.refreshToken;
      // A late response must not revive an explicitly signed-out session or
      // overwrite a different customer's newer login.
      if (auth.get()?.refreshToken !== refreshToken || auth.get()?.accessToken !== originalSession?.accessToken) return "offline";
      if (accessToken) {
        auth.set({ ...auth.get(), accessToken, ...(nextRefresh ? { refreshToken: nextRefresh } : {}) });
        return "ok";
      }
      // 200 with an unexpected body: don't throw the session away over it.
      return "offline";
    } catch {
      /* offline — keep tokens, surface the network error to the caller */
      return "offline";
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Asks /auth/me with the current token: true only on a definitive 401. */
async function sessionIsDead(): Promise<boolean> {
  const token = auth.get()?.accessToken;
  if (!token) return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/auth/me`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    // Token renewed by someone else meanwhile → session alive.
    if (auth.get()?.accessToken !== token) return false;
    return res.status === 401;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const RENEW_BEFORE_EXPIRY_MS = 10 * 60_000;

/** True when the JWT expires within 10 minutes, or its expiry can't be read. */
export function accessExpiresSoon(token: string | undefined, now = Date.now()): boolean {
  if (!token) return true;
  try {
    const part = token.split(".")[1];
    if (!part) return true;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const exp = (JSON.parse(atob(b64)) as { exp?: number }).exp;
    if (typeof exp !== "number") return true;
    return exp * 1000 - now < RENEW_BEFORE_EXPIRY_MS;
  } catch {
    return true;
  }
}

/** Renew a saved login without requiring the customer to enter a password. */
export async function renewSavedSession(): Promise<RefreshResult> {
  const saved = auth.get();
  if (!saved?.refreshToken) return "offline";
  // Each server refresh rotates the token; a lost response then burns the
  // session. Only rotate when the access token is actually close to expiry.
  if (!accessExpiresSoon(saved.accessToken)) return "ok";
  const outcome = await refresh();
  if (outcome === "rejected" && await sessionIsDead()) {
    // Re-check after the probe: logout/account switches win over old requests.
    if (auth.get()?.refreshToken === saved.refreshToken && auth.get()?.accessToken === saved.accessToken) {
      auth.clear();
      emitSessionExpired();
    }
  }
  return outcome;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isIdempotent(method: string) {
  return method === "GET" || method === "HEAD";
}

const NO_REFRESH_PATHS = ["/auth/refresh", "/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password"];

export type ApiOptions = RequestInit & { retry?: boolean; timeoutMs?: number; destination?: "official" | "bridge"; authenticated?: boolean };

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const generation = accountGeneration();
  const { retry, timeoutMs = TIMEOUT_MS, destination = "official", authenticated = true, ...init } = opts;
  const origin = destination === "bridge" ? WEB_BRIDGE_URL : API_URL;
  const method = (init.method ?? "GET").toUpperCase();
  const retryable = retry ?? isIdempotent(method);
  const started = Date.now();
  // After days closed, renew before the first protected read/write, not after
  // sending an expired token. Share the same in-flight refresh with bootstrap.
  if (authenticated && !path.startsWith("/auth/") && auth.get()?.refreshToken && accessExpiresSoon(auth.get()?.accessToken)) {
    const outcome = await renewSavedSession();
    if (outcome === "offline") throw new ApiError("تعذّر الاتصال بالإنترنت. تأكد من الشبكة وحاول تاني.", 0);
    if (!auth.isAuthenticated) throw new ApiError("محتاج تسجّل دخول لتأكيد حسابك.", 401);
  }

  // Token the last attempt was sent with — lets a late 401 tell "my token was
  // already renewed by another request" apart from "the session is dead".
  let sentToken: string | undefined;
  const call = async () => {
    if (generation !== accountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);
    const headers = new Headers({
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Device-Id": getDeviceId(),
    });
    new Headers(init.headers ?? {}).forEach((value: string, key: string) => headers.set(key, value));
    const token = auth.get()?.accessToken;
    sentToken = token;
    if (authenticated && token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(`${origin}${path}`, { ...init, headers, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  let res: Response | null = null;
  let lastError: ApiError | null = null;

  for (let attempt = 1; attempt <= (retryable ? MAX_ATTEMPTS : 1); attempt++) {
    try {
      res = await call();
    } catch {
      lastError = new ApiError("تعذّر الاتصال بالإنترنت. تأكد من الشبكة وحاول تاني.", 0);
      res = null;
    }

    if (generation !== accountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);

    // 401 → refresh once, then replay the same request.
    // Sign-in/sign-up/password endpoints answer 401 for a wrong password —
    // that must never touch (or rotate) the stored session.
    if (authenticated && res && (res.status === 401 || res.status === 403) && !NO_REFRESH_PATHS.some((p) => path.startsWith(p))) {
      const rejectedSession = auth.get();
      const current = auth.get()?.accessToken;
      // Another request already renewed the token while this one was in flight:
      // just replay with the new token instead of rotating the session again.
      const outcome: RefreshResult = current && current !== sentToken ? "ok" : await refresh();
      if (outcome === "ok") {
        try {
          res = await call();
        } catch {
          lastError = new ApiError("تعذّر الاتصال بالإنترنت. تأكد من الشبكة وحاول تاني.", 0);
          res = null;
        }
      } else if (outcome === "rejected") {
        // Only sign out when the server confirms the session itself is dead —
        // a single endpoint answering 401 must never throw the customer out
        // right after login.
        if (await sessionIsDead() && auth.get()?.accessToken === rejectedSession?.accessToken && auth.get()?.refreshToken === rejectedSession?.refreshToken) {
          auth.clear();
          if (!path.startsWith("/auth/")) emitSessionExpired();
          throw new ApiError("الجلسة انتهت. سجّل دخولك تاني عشان تكمل.", 401);
        }
        // Session confirmed alive: replay once with whatever token is current
        // (another request may have renewed it meanwhile).
        try {
          res = await call();
        } catch {
          lastError = new ApiError("تعذّر الاتصال بالإنترنت. تأكد من الشبكة وحاول تاني.", 0);
          res = null;
        }
        break;
      } else {
        // Offline: the 401 might be a stale access token we couldn't renew.
        // Keep the session and report a network problem instead.
        lastError = new ApiError("تعذّر الاتصال بالإنترنت. تأكد من الشبكة وحاول تاني.", 0);
        res = null;
      }
    }

    const worthRetrying = !res || res.status >= 500 || res.status === 429;
    if (!worthRetrying || attempt === MAX_ATTEMPTS || !retryable) break;

    const backoff = 400 * 2 ** (attempt - 1) + Math.floor(Math.random() * 200);
    logger.debug(`retrying ${method} ${path}`, { attempt, backoff, status: res?.status ?? 0 });
    await sleep(backoff);
  }

  if (generation !== accountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);
  if (!res) throw lastError ?? new ApiError("تعذّر تنفيذ الطلب", 0);

  let body: Envelope<T> | null = null;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    body = null;
  }

  if (generation !== accountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);
  const requestingCode = path === "/auth/request-otp" || path === "/auth/forgot-password";
  if (requestingCode && res.ok && !codeRequestAccepted(body)) {
    throw new ApiError("تعذر إرسال الكود", res.status, errorReason(body));
  }
  const recovery = path === "/auth/forgot-password" || path === "/auth/reset-password";
  if (!res.ok || body?.ok === false || body?.success === false || (recovery && res.status !== 204 && (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length))) {
    const error = new ApiError(
      errorText(body, res.status === 401 ? "البريد أو كلمة المرور غير صحيحة" : `فشل الطلب (${res.status})`),
      res.status,
      errorReason(body),
      retryAfterSeconds(res, body),
    );
    logger.warn(`${method} ${path} failed`, { status: res.status, ms: Date.now() - started });
    throw error;
  }

  logger.debug(`${method} ${path}`, { status: res.status, ms: Date.now() - started });
  return (body && Object.prototype.hasOwnProperty.call(body, "data") ? body.data : body) as T;
}
