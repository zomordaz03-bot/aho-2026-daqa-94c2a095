import { codeRequestAccepted } from "../../shared/code-delivery";
// Client helpers for the email OTP step (code is sent by email via Resend).
import type { User } from "@/lib/types";

export type OtpPurpose = "login" | "register";

const ENDPOINT = "/api/auth/otp";
const PENDING_KEY = "aho_pending_auth";

export type PendingAuth = {
  email: string;
  purpose: OtpPurpose;
  user?: User;
  accessToken?: string;
  refreshToken?: string;
  redirect?: string;
  /** Short-lived registration details, sent with the emailed code (sessionStorage only). */
  registration?: { name: string; phone: string; password: string };
};

async function call(method: "POST" | "PUT", body: Record<string, unknown>) {
  const res = await fetch(ENDPOINT, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; error?: string }
    | null;
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "حصلت مشكلة، حاول تاني");
  }
  return data;
}

export function sendOtp(email: string, purpose: OtpPurpose = "login") {
  return call("POST", { email, purpose });
}

export function verifyOtp(email: string, code: string, purpose: OtpPurpose = "login") {
  return call("PUT", { email, code, purpose });
}

export function setPendingAuth(pending: PendingAuth) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

export function getPendingAuth(): PendingAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingAuth) : null;
  } catch {
    return null;
  }
}

export function clearPendingAuth() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PENDING_KEY);
}

/** The official backend issues and checks the registration code; it must precede /auth/register. */
export async function requestRegisterCode(email: string) {
  const res = await fetch("/api/proxy/auth/request-otp", {
    method: "POST", credentials: "omit",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), purpose: "register" }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !codeRequestAccepted(body)) {
    throw new Error(typeof body?.message === "string" && body.message ? body.message : "تعذر إرسال الكود");
  }
  return body.data ?? body;
}
