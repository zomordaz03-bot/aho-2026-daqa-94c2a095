import { useEffect, useRef, useState } from "react";
import { CHECKOUT_VERIFICATION, VERIFICATION_COPY as copy, egyptMobile, needsPhoneVerification, otpDigits, requireCheckoutVerification, resendSeconds, verificationError, type VerificationApi } from "./checkout-verification";

/** Memory-only OTP draft, discarded on dismissal/unmount. Backend owns verification. */
export function useCheckoutVerification(api: VerificationApi, onVerified: () => void) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [until, setUntil] = useState(0);
  const [expires, setExpires] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const working = useRef(false);
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open]);
  const close = () => {
    generation.current++; working.current = false; setBusy(false); setOpen(false);
    setPhone(""); setCode(""); setChallenge(null); setUntil(0); setExpires(0); setError("");
  };
  const handleError = (e: unknown) => {
    if (!needsPhoneVerification(e)) return false;
    setOpen(true); return true;
  };
  const ensure = () => requireCheckoutVerification(api);
  async function run(action: "send" | "verify") {
    if (working.current) return;
    const number = egyptMobile(phone);
    if (!number) { setError(copy.invalidPhone); return; }
    const digits = otpDigits(code);
    if (action === "send" && resendSeconds(until, Date.now()) > 0) return;
    if (action === "verify" && (!challenge || !/^\d{6}$/.test(digits))) { setError(copy.invalidCode); return; }
    if (action === "verify" && Date.now() >= expires) { setError(copy.expired); return; }
    const current = generation.current;
    working.current = true; setBusy(true); setError("");
    try {
      if (action === "send") {
        const response = await api<{ challengeId: string; resendIn: number; expiresIn: number; sent: boolean }>(CHECKOUT_VERIFICATION.request, { method: "POST", body: JSON.stringify({ phone: number, channel: "whatsapp" }) });
        if (current !== generation.current) return;
        if (response?.sent !== true || typeof response.challengeId !== "string" || !response.challengeId || !Number.isFinite(response.resendIn) || response.resendIn < 0 || !Number.isFinite(response.expiresIn) || response.expiresIn <= 0) throw new Error(copy.unavailable);
        setChallenge(response.challengeId); setCode(""); setNow(Date.now());
        setUntil(Date.now() + response.resendIn * 1000); setExpires(Date.now() + response.expiresIn * 1000);
      } else {
        const response = await api<{ verified?: boolean; phoneVerified?: boolean }>(CHECKOUT_VERIFICATION.verify, { method: "POST", body: JSON.stringify({ challengeId: challenge, phone: number, code: digits }) });
        if (current !== generation.current) return;
        // Some server versions answer 200 without `verified`; the account status is the source of truth.
        if (response?.verified !== true && response?.phoneVerified !== true) {
          const status = await api<{ verified?: boolean }>(CHECKOUT_VERIFICATION.status).catch(() => null);
          if (current !== generation.current) return;
          if (status?.verified !== true) throw new Error(copy.unavailable);
        }
        close(); onVerified();
      }
    } catch (error) {
      if (current !== generation.current) return;
      // Server cooldown: run the countdown (resend re-enables by itself) instead of a red error.
      if (error && typeof error === "object" && "reason" in error && error.reason === "RESEND_COOLDOWN") {
        const wait = "retryAfter" in error && typeof error.retryAfter === "number" && error.retryAfter > 0 ? error.retryAfter : 60;
        setUntil(Date.now() + wait * 1000); setNow(Date.now()); setError("");
        return;
      }
      setError(verificationError(error));
    }
    finally { if (current === generation.current) { working.current = false; setBusy(false); } }
  }
  return { open, phone, code, challenge, busy, error, remaining: resendSeconds(until, now), close, handleError, ensure,
    begin: (value = "") => { close(); setPhone(value); setOpen(true); },
    setPhone: (value: string) => { setPhone(value); setChallenge(null); setCode(""); setError(""); },
    setCode: (value: string) => setCode(otpDigits(value).slice(0, 6)),
    edit: () => { if (!working.current) { setChallenge(null); setCode(""); setError(""); } },
    send: () => run("send"), verify: () => run("verify") };
}
export type CheckoutVerificationFlow = ReturnType<typeof useCheckoutVerification>;
