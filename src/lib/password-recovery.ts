import { codeRequestAccepted } from "../../shared/code-delivery";
import { z } from "zod";
import { forgotPasswordBody, parseResetTarget, resetErrorText, resetPasswordBody, RESET_FIELD, type ResetTarget } from "../../shared/password-reset";

export const recoveryCodeSchema = z.string().trim().regex(/^\d{6}$/);
export const recoveryPasswordSchema = z.string().min(8);

function targetOf(identifier: string): ResetTarget {
  const target = parseResetTarget(identifier);
  if (!target) throw new Error(RESET_FIELD.invalid);
  return target;
}

async function recoveryRequest(path: string, payload: object, target: ResetTarget) {
  // Recovery is public: do not attach or refresh a saved account's credentials.
  const response = await fetch(`/api/proxy/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "omit",
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length || body.ok === false || body.success === false) {
    const message = body?.message || (typeof body?.error === "string" ? body.error : null) || undefined;
    const reason = typeof body?.reason === "string" ? body.reason : typeof body?.code === "string" ? body.code : undefined;
    throw new Error(resetErrorText(target, response.ok ? 400 : response.status, reason, message));
  }
  if (path === "forgot-password" && !codeRequestAccepted(body)) {
    throw new Error(resetErrorText(target, response.status, body.reason ?? body.code, "تعذر إرسال الكود"));
  }
  return body.data ?? body;
}

/** Email gets the code by email, an Egyptian mobile gets it on WhatsApp. */
export async function requestPasswordCode(identifier: string) {
  const target = targetOf(identifier);
  const result = await recoveryRequest("forgot-password", forgotPasswordBody(target), target);
  return {
    target,
    expiresInSeconds: typeof result.expiresInSeconds === "number" ? result.expiresInSeconds : undefined,
    resendAfterSeconds: typeof result.resendAfterSeconds === "number" ? result.resendAfterSeconds : 45,
  };
}

export async function resetPasswordWithCode(identifier: string, code: string, newPassword: string) {
  const target = targetOf(identifier);
  await recoveryRequest("reset-password", resetPasswordBody(target, recoveryCodeSchema.parse(code), recoveryPasswordSchema.parse(newPassword)), target);
}
