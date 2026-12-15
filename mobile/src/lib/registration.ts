import { api, ApiError, type AuthTokens } from "./api";
import { errorMessage } from "./errors";
import { extractTokens } from "./otp";
import { secureGetJSON, secureRemove, secureSetJSON } from "./secure-storage";
import { onAccountChange } from "./storage";

export type RegistrationDetails = { name: string; email: string; phone: string; password: string };
type RegistrationDraft = RegistrationDetails & { expiresAt: number; resendAt: number; codeRequested: boolean };
const KEY = "auth.registration-draft";
export const REGISTRATION_DRAFT_MS = 10 * 60 * 1000;
export const REGISTRATION_RESEND_SECONDS = 45;
let epoch = 0;
let requesting = false;
let submitting = false;

export function clearRegistrationDraft() {
  epoch++;
  secureRemove(KEY);
}
onAccountChange(clearRegistrationDraft);

/** Short-lived credentials stay in Keychain/Keystore, never params or MMKV. */
export function getRegistrationDraft(): RegistrationDraft | null {
  const draft = secureGetJSON<RegistrationDraft>(KEY);
  if (!draft) return null;
  if (draft.expiresAt <= Date.now()) { clearRegistrationDraft(); return null; }
  return draft;
}

export function registrationResendSeconds() {
  return Math.max(0, Math.ceil(((getRegistrationDraft()?.resendAt ?? 0) - Date.now()) / 1000));
}

export async function requestRegistrationCode(details?: RegistrationDetails) {
  if (requesting || submitting) throw new Error("جارٍ الإرسال...");
  const previous = getRegistrationDraft();
  const input = details ?? previous;
  if (!input) throw new Error("اكتب بياناتك مرة تانية لإكمال التسجيل");
  const email = input.email.trim().toLowerCase();
  if (previous?.email === email && registrationResendSeconds() > 0) {
    throw new Error("استنى شوية قبل ما تطلب كود تاني.");
  }
  const draft: RegistrationDraft = {
    name: input.name.trim(), email, phone: input.phone.trim(), password: input.password,
    expiresAt: Date.now() + REGISTRATION_DRAFT_MS,
    resendAt: Date.now() + REGISTRATION_RESEND_SECONDS * 1000,
    codeRequested: previous?.email === email && previous.codeRequested,
  };
  secureSetJSON(KEY, draft);
  const generation = epoch;
  requesting = true;
  try {
    // Official backend owns delivery and code validation; no local OTP bridge.
    const receipt = await api<{ resendAfterSeconds?: number }>("/auth/request-otp", {
      method: "POST", authenticated: false, retry: false,
      body: JSON.stringify({ email, purpose: "register" }),
    });
    if (generation !== epoch) throw new Error("اكتب بياناتك مرة تانية لإكمال التسجيل");
    const delay = receipt?.resendAfterSeconds;
    const seconds = typeof delay === "number" && Number.isFinite(delay)
      ? Math.max(REGISTRATION_RESEND_SECONDS, Math.ceil(delay)) : REGISTRATION_RESEND_SECONDS;
    secureSetJSON(KEY, { ...draft, resendAt: Date.now() + seconds * 1000, codeRequested: true });
  } catch (error) {
    // A rejected send did not issue a code. Keep the draft available for retry.
    if (generation === epoch && error instanceof ApiError && error.status > 0 && error.status < 500 && error.status !== 429 && error.reason !== "RESEND_COOLDOWN") {
      secureSetJSON(KEY, { ...draft, resendAt: previous?.email === email ? previous.resendAt : 0 });
    }
    throw error;
  } finally { requesting = false; }
}

export async function completeRegistration(code: string): Promise<AuthTokens | undefined> {
  if (!/^\d{6}$/.test(code)) throw new Error("اكتب الكود المكوّن من 6 أرقام");
  if (submitting || requesting) throw new Error("جارٍ التأكيد...");
  const draft = getRegistrationDraft();
  if (!draft?.codeRequested) throw new Error("اكتب بياناتك مرة تانية لإكمال التسجيل");
  const generation = epoch;
  submitting = true;
  try {
    const result = await api("/auth/register", {
      method: "POST", authenticated: false, retry: false,
      // client: "mobile" gives the new session the mobile idle policy (365 days), same as password login.
      body: JSON.stringify({ name: draft.name, email: draft.email, phone: draft.phone, password: draft.password, code, client: "mobile" }),
    });
    if (generation !== epoch) throw new Error("اكتب بياناتك مرة تانية لإكمال التسجيل");
    const tokens = extractTokens(result);
    clearRegistrationDraft();
    return tokens;
  } finally { submitting = false; }
}

export function registrationError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return "البريد الإلكتروني أو رقم الموبايل مستخدم قبل كده. سجّل دخولك أو استخدم نسيت كلمة المرور.";
  }
  return errorMessage(error);
}