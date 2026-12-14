import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Mail, ShieldCheck } from "lucide-react";
import { AhoLogo } from "@/components/AhoLogo";
import { Button } from "@/components/ui/button";
import { requestPasswordCode, resetPasswordWithCode } from "@/lib/password-recovery";
import { RESET_FIELD, resetSentText } from "../../shared/password-reset";

export const Route = createFileRoute("/forgot-password")({
  ssr: false,
  component: ForgotPasswordPage,
  head: () => ({ meta: [
    { title: "استعادة كلمة المرور بالإيميل — AHO" },
    { name: "description", content: "استعد حساب AHO بكود تحقق على بريدك الإلكتروني، ثم اختر كلمة مرور جديدة." },
    { property: "og:title", content: "استعادة كلمة المرور بالإيميل — AHO" },
    { property: "og:description", content: "كود تحقق بالإيميل لتعيين كلمة مرور جديدة لحساب AHO." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
});

function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [expires, setExpires] = useState<number>();
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendCode() {
    if (busy || cooldown > 0) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await requestPasswordCode(email);
      setEmail(result.target.kind === "email" ? result.target.email : result.target.phone);
      setCode("");
      setCooldown(Math.max(0, result.resendAfterSeconds));
      setExpires(result.expiresInSeconds);
      setStep("code");
      setNotice(resetSentText(result.target));
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر طلب الكود. حاول مرة أخرى.");
    } finally { setBusy(false); }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (step === "email") return sendCode();
    if (busy) return;
    setError("");
    if (!/^\d{6}$/.test(code)) return setError("اكتب كود التحقق المكوّن من 6 أرقام.");
    if (password.length < 8) return setError("كلمة المرور الجديدة لازم تكون 8 أحرف على الأقل.");
    if (password !== confirm) return setError("تأكيد كلمة المرور مش مطابق.");
    setBusy(true);
    try {
      await resetPasswordWithCode(email, code, password);
      setCode(""); setPassword(""); setConfirm(""); setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تغيير كلمة المرور. حاول مرة أخرى.");
    } finally { setBusy(false); }
  }

  const inputClass = "mt-2 h-12 w-full rounded-lg border border-input bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-lg items-center justify-between px-5 py-6">
        <Button asChild variant="ghost" size="icon"><Link to="/login" aria-label="الرجوع لتسجيل الدخول"><ArrowRight /></Link></Button>
        <AhoLogo size={44} showText={false} />
      </header>
      <main className="mx-auto w-full max-w-md px-5 pt-8 pb-12">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          {step === "done" ? <CheckCircle2 size={26} /> : step === "email" ? <Mail size={26} /> : <ShieldCheck size={26} />}
        </div>
        <h1 className="text-2xl font-black">{step === "done" ? "تم تغيير كلمة المرور" : step === "email" ? "نسيت كلمة المرور؟" : "كود التحقق وكلمة المرور الجديدة"}</h1>
        {step === "done" ? (
          <div className="mt-4 space-y-6">
            <p className="text-sm text-muted-foreground">تقدر دلوقتي تسجّل دخولك بإيميلك أو رقم موبايلك وكلمة المرور الجديدة.</p>
            <Button asChild className="h-12 w-full"><Link to="/login">تسجيل الدخول</Link></Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-5">
            {step === "email" ? (
              <>
                <p className="text-sm leading-7 text-muted-foreground">{RESET_FIELD.intro}</p>
                <label className="block text-sm font-semibold">{RESET_FIELD.label}
                  <input className={inputClass} type="text" dir="ltr" autoComplete="username" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={RESET_FIELD.placeholder} disabled={busy} required />
                </label>
              </>
            ) : (
              <>
                <p dir="ltr" className="break-all text-start text-sm font-semibold text-primary">{email}</p>
                {notice && <p role="status" className="text-sm leading-7 text-muted-foreground">{notice}</p>}
                {expires !== undefined && <p className="text-xs text-muted-foreground">صلاحية الكود: {Math.ceil(expires / 60)} دقائق من وقت طلبه.</p>}
                <label className="block text-sm font-semibold">كود التحقق
                  <input className={`${inputClass} text-center`} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 6))} disabled={busy} required />
                </label>
                <label className="block text-sm font-semibold">كلمة المرور الجديدة
                  <div className="relative">
                    <input className={`${inputClass} pl-12`} type={show ? "text" : "password"} autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} required />
                    <Button type="button" variant="ghost" size="icon" className="absolute bottom-1.5 left-1.5" onClick={() => setShow((v) => !v)} aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>{show ? <EyeOff /> : <Eye />}</Button>
                  </div>
                </label>
                <label className="block text-sm font-semibold">تأكيد كلمة المرور الجديدة
                  <input className={inputClass} type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={busy} required />
                </label>
              </>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="h-12 w-full" type="submit" disabled={busy} aria-busy={busy}>{busy && <Loader2 className="animate-spin" />}{busy ? "جارٍ تنفيذ الطلب..." : step === "email" ? "إرسال كود الاستعادة" : "حفظ كلمة المرور الجديدة"}</Button>
            {step === "code" && (
              <div className="flex flex-wrap justify-between gap-2">
                <Button type="button" variant="link" disabled={busy || cooldown > 0} onClick={sendCode}>{cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ثانية` : "إعادة إرسال الكود"}</Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => { setStep("email"); setCode(""); setError(""); setNotice(""); setPassword(""); setConfirm(""); setCooldown(0); }}>تعديل الإيميل أو الرقم</Button>
              </div>
            )}
          </form>
        )}
      </main>
    </div>
  );
}