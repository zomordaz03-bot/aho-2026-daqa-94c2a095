// API client for AHO backend.
import { clearBrowserAccountData, browserAccountGeneration } from "./account-data";
// Always route through the same-origin proxy to preserve auth cookies and avoid CORS issues.
const BASE_URL = "/api/proxy";
const AUTH_STORAGE_KEY = "aho_auth_tokens";

export type ApiEnvelope<T> = { data?: T; ok?: boolean; message?: string };
export type AuthTokens = { accessToken?: string; refreshToken?: string };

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
  reason?: string;
  retryAfter?: number;
  constructor(message: string, status: number, reason?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
}

function getStoredTokens(): AuthTokens | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthTokens) : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return getStoredTokens()?.accessToken ?? null;
}

function subject(token?: string) {
  try {
    const encoded = token?.split(".")[1];
    if (!encoded) return null;
    const data = JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
    return data["sub"] ?? data["userId"] ?? data["id"] ?? data["_id"] ?? null;
  } catch { return null; }
}
export function setAuthTokens(tokens: AuthTokens, renewal = false) {
  if (typeof window === "undefined") return;
  if (!tokens.accessToken && !tokens.refreshToken) return;
  const previous = getStoredTokens();
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(tokens));
  if (!renewal && previous?.accessToken && (subject(previous.accessToken) !== subject(tokens.accessToken) || (!subject(tokens.accessToken) && previous.refreshToken !== tokens.refreshToken))) clearBrowserAccountData();
}

export function clearAuthTokens() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  clearBrowserAccountData();
}

function buildHeaders(opts: RequestInit) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json",
  });
  new Headers(opts.headers || {}).forEach((value, key) => headers.set(key, value));

  const token = getStoredTokens()?.accessToken;
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return headers;
}

let refreshing: Promise<boolean> | null = null;

/** Single-flight refresh; only a confirmed dead session clears the login. */
function refreshAccessToken(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const saved = getStoredTokens();
    const refreshToken = saved?.refreshToken;
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        // Busy server / rate limit: keep the session.
        if (res.status !== 400 && res.status !== 401 && res.status !== 403) return false;
        // Rotated by another tab/request meanwhile.
        if (getStoredTokens()?.refreshToken !== refreshToken || getStoredTokens()?.accessToken !== saved?.accessToken) return false;
        const token = getStoredTokens()?.accessToken;
        const probe = token
          ? await fetch(`${BASE_URL}/auth/me`, {
              headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
            }).catch(() => null)
          : null;
        if (getStoredTokens()?.accessToken === saved?.accessToken && getStoredTokens()?.refreshToken === refreshToken && (!token || probe?.status === 401)) clearAuthTokens();
        return false;
      }
      const body = (await res.json().catch(() => null)) as ApiEnvelope<
        AuthTokens & { tokens?: AuthTokens }
      > | null;
      const accessToken = body?.data?.accessToken ?? body?.data?.tokens?.accessToken;
      const next = body?.data?.refreshToken ?? body?.data?.tokens?.refreshToken;
      if (getStoredTokens()?.refreshToken !== refreshToken || getStoredTokens()?.accessToken !== saved?.accessToken) return false;
      if (accessToken) {
        setAuthTokens({ ...getStoredTokens(), accessToken, ...(next ? { refreshToken: next } : {}) }, true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: RequestInit = {}): Promise<T> {
  const generation = browserAccountGeneration();
  const makeRequest = () =>
    fetch(`${BASE_URL}${path}`, {
      ...opts,
      credentials: "include",
      headers: buildHeaders(opts),
    });

  const sentToken = getStoredTokens()?.accessToken;
  let res = await makeRequest();
  if (generation !== browserAccountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);
  if (res.status === 401 && getStoredTokens()?.accessToken && getStoredTokens()?.accessToken !== sentToken) {
    res = await makeRequest();
  } else if (res.status === 401 && !["/auth/refresh", "/auth/logout", "/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password"].includes(path)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await makeRequest();
  }

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    // ignore
  }

  if (generation !== browserAccountGeneration()) throw new ApiError("تعذّر تنفيذ الطلب", 0);
  if (!res.ok) {
    const reason = body && typeof body === "object" && "reason" in body && typeof body.reason === "string" ? body.reason : undefined;
    throw new ApiError(body?.message || `فشل الاتصال بالخادم (${res.status})`, res.status, reason, retryAfterSeconds(res, body));
  }
  return (body?.data ?? (body as unknown)) as T;
}

export const apiBaseUrl = BASE_URL;
