import { toLatinDigits } from "./login-identifier";
/**
 * "Forgot password" by email or Egyptian mobile, shared by the mobile app and
 * the website (the rider app keeps an identical copy).
 *
 * - Email  -> 6-digit code by email:    { email }                       / { email, code, newPassword }
 * - Mobile -> 6-digit code on WhatsApp: { phone, channel: "whatsapp" } / { phone, channel: "whatsapp", code, newPassword }
 *
 * Same endpoints for both: POST /auth/forgot-password and POST /auth/reset-password.
 * The mobile path needs the backend item "password reset by mobile" (B42);
 * until it is live the server answers 400/404 and the user is told to use email.
 */
import { parseLoginIdentifier, type LoginIdentifier } from "./login-identifier";

export type ResetTarget = LoginIdentifier;

/** Always accepts a phone here, even if phone login were switched off. */
export function parseResetTarget(raw: string): ResetTarget | null {
  return parseLoginIdentifier(raw, true);
}

export function forgotPasswordBody(target: ResetTarget) {
  return target.kind === "email" ? { email: target.email } : { phone: target.phone, channel: "whatsapp" as const };
}

export function resetPasswordBody(target: ResetTarget, code: string, newPassword: string) {
  return target.kind === "email"
    ? { email: target.email, code, newPassword }
    : { phone: target.phone, channel: "whatsapp" as const, code, newPassword };
}

export function resetTargetText(target: ResetTarget): string {
  return target.kind === "email" ? target.email : target.phone;
}

export const RESET_FIELD = {
  label: "البريد الإلكتروني أو رقم الموبايل",
  placeholder: "name@example.com / 01xxxxxxxxx",
  intro: "اكتب إيميلك أو رقم موبايلك. لو كتبت الإيميل هيوصلك الكود على الإيميل، ولو كتبت الموبايل هيوصلك على واتساب.",
  invalid: "اكتب بريد إلكتروني صحيح أو رقم موبايل مصري (01xxxxxxxxx).",
};

/** What to tell the user after asking for a code (never reveals whether the account exists). */
export function resetSentText(target: ResetTarget): string {
  return target.kind === "email"
    ? `لو فيه حساب بالإيميل ده، هيوصلك كود من 6 أرقام على ${target.email}. راجع الوارد والرسائل غير المرغوب فيها.`
    : `لو فيه حساب بالرقم ده، هيوصلك كود من 6 أرقام على واتساب ${target.phone}.`;
}

/** Stable backend reasons -> Arabic next step. Falls back to the server message. */
export function resetErrorText(target: ResetTarget | null, status: number, reason?: string, serverMessage?: string): string {
  switch (reason) {
    case "OTP_INVALID":
    case "INVALID_CODE":
      return "الكود غلط. راجعه واكتبه تاني.";
    case "OTP_EXPIRED":
    case "CODE_EXPIRED":
      return "الكود خلصت صلاحيته. اطلب كود جديد.";
    case "OTP_ATTEMPTS_EXCEEDED":
      return "محاولات كتير غلط. اطلب كود جديد.";
    case "RESEND_COOLDOWN":
      return "استنى شوية قبل ما تطلب كود تاني.";
    case "PHONE_INVALID":
      return RESET_FIELD.invalid;
    case "WHATSAPP_PROVIDER_UNAVAILABLE":
      return "إرسال واتساب واقف دلوقتي. جرّب بعد شوية، أو استخدم الإيميل.";
  }
  if (target?.kind === "phone" && (status === 404 || status === 405 || status === 501 || (status === 400 && !reason))) {
    return "الاستعادة برقم الموبايل لسه بتتفعّل. استخدم الإيميل اللي سجّلت بيه دلوقتي.";
  }
  if (status === 429) return "محاولات كتير. استنى شوية وجرّب تاني.";
  return serverMessage || "تعذر إكمال الطلب. حاول مرة أخرى.";
}

export function normalizeResetCode(value: string) {
  return toLatinDigits(value).replace(/\D/g, "").slice(0, 6);
}

export function resetDelay(seconds?: number) {
  return typeof seconds === "number" && Number.isFinite(seconds) ? Math.max(60, Math.ceil(seconds)) : 60;
}
