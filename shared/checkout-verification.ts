/** Proposed official-backend contract. No client-side first-order inference. */
export const CHECKOUT_VERIFICATION = {
  status: "/customer/checkout/verification",
  request: "/customer/checkout/request-otp",
  verify: "/customer/checkout/verify-otp",
} as const;
export type VerificationApi = <T>(path: string, options?: RequestInit) => Promise<T>;
export type PhoneVerificationStatus = { required: boolean; verified?: boolean; phone?: string };
/** Checkout exemption is not evidence that a phone was verified. */
export function phoneVerificationState(status: PhoneVerificationStatus | undefined): "verified" | "required" | "unknown" {
  if (status?.verified === true) return "verified";
  return status?.required === true ? "required" : "unknown";
}
export const PROFILE_VERIFICATION_COPY = {
  title: "توثيق رقم الموبايل",
  description: "وثّق رقمك بكود على واتساب علشان تكون جاهز لأول طلب. تقدر تعمل ده في أي وقت من حسابي، من غير ما تعمل طلب.",
  hint: "قبل أول طلب، وثّق رقم موبايلك على واتساب علشان نقدر نتواصل معاك بخصوص الطلب.",
  action: "وثّق رقمك الآن",
  verified: "رقم الموبايل موثّق",
  required: "مطلوب قبل أول طلب",
  cancel: "رجوع لحسابي",
  success: "تم توثيق رقم موبايلك بنجاح",
  retry: "تعذر تحميل حالة التوثيق. حاول تاني.",
  loading: "جاري التحقق من حالة رقمك",
} as const;
export class PhoneVerificationRequired extends Error {
  reason = "PHONE_VERIFICATION_REQUIRED";
}
export function needsPhoneVerification(error: unknown): boolean {
  return !!error && typeof error === "object" && "reason" in error && error.reason === "PHONE_VERIFICATION_REQUIRED";
}
export function otpDigits(value: string): string {
  return value.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0)).replace(/\D/g, "");
}
export function egyptMobile(value: string): string | null {
  if (value.length > 24 || !/^[+\d٠-٩۰-۹()\s.-]+$/.test(value)) return null;
  const digits = otpDigits(value);
  const local = digits.startsWith("0020") ? digits.slice(4) : digits.startsWith("20") ? digits.slice(2) : digits;
  const full = local.startsWith("0") ? local : `0${local}`;
  return /^01[0125]\d{8}$/.test(full) ? `+20${full.slice(1)}` : null;
}
export function resendSeconds(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}
export async function requireCheckoutVerification(api: VerificationApi): Promise<void> {
  let status: { required: boolean };
  try { status = await api(CHECKOUT_VERIFICATION.status); }
  catch (error) {
    // Deployment compatibility only. All other errors fail closed.
    if (error && typeof error === "object" && "status" in error && (error.status === 404 || error.status === 501)) return;
    throw error;
  }
  if (typeof status?.required !== "boolean") throw new Error("تعذر التحقق من جاهزية الطلب");
  if (status.required) throw new PhoneVerificationRequired("أكد رقم موبايلك قبل أول طلب");
}
export const VERIFICATION_COPY = {
  title: "أكد رقم موبايلك قبل أول طلب",
  description: "علشان نقدر نتواصل معاك بخصوص طلبك، أكد رقمك بكود على واتساب. مش هنطلب الكود عند تسجيل الدخول.",
  phone: "رقم الموبايل على واتساب",
  code: "كود التحقق من ٦ أرقام",
  send: "إرسال الكود على واتساب",
  resend: "إعادة إرسال الكود",
  resendIn: "إعادة الإرسال بعد {0} ث",
  confirm: "تأكيد الرقم",
  edit: "تغيير الرقم",
  cancel: "رجوع للطلب",
  sent: "تم طلب إرسال الكود على واتساب. وصوله ممكن ياخد لحظات.",
  success: "تم تأكيد رقمك. اضغط تأكيد الطلب علشان تكمل.",
  invalidPhone: "اكتب رقم موبايل مصري صحيح",
  invalidCode: "اكتب كود التحقق المكون من ٦ أرقام",
  unavailable: "تعذر إكمال تحقق واتساب. حاول تاني بعد شوية.",
  waiting: "انتظر قبل إعادة الإرسال",
  wrong: "الكود غير صحيح. راجع الكود وحاول تاني.",
  attempts: "وصلت للحد المسموح من المحاولات. اطلب كود جديد بعد الانتظار.",
  expired: "الكود انتهت صلاحيته. اطلب كود جديد.",
} as const;

export function verificationError(error: unknown): string {
  const reason = error && typeof error === "object" && "reason" in error ? error.reason : null;
  if (reason === "OTP_INVALID") return VERIFICATION_COPY.wrong;
  if (reason === "OTP_EXPIRED") return VERIFICATION_COPY.expired;
  if (reason === "OTP_ATTEMPTS_EXCEEDED") return VERIFICATION_COPY.attempts;
  if (reason === "RESEND_COOLDOWN") return VERIFICATION_COPY.waiting;
  if (reason === "PHONE_INVALID") return VERIFICATION_COPY.invalidPhone;
  // Unknown failures keep the server's code visible so support can tell what failed.
  const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : null;
  const code = typeof reason === "string" && /^[A-Z0-9_]{2,60}$/.test(reason) ? reason : status ? `HTTP ${status}` : null;
  return code ? `${VERIFICATION_COPY.unavailable} (${code})` : VERIFICATION_COPY.unavailable;
}
