import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { passwordLogin } from "@/lib/password-login";
import loginLogo from "@/assets/aho-login-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { isSafeRedirect, peekRedirect } from "@/lib/redirect";
import { clearPendingAuth } from "@/lib/otp";
import { Loader2, Mail, ArrowRight, ArrowLeft, Lock, Eye, EyeOff, UserRound } from "lucide-react";
import { PHONE_LOGIN_ENABLED, identifierCopy, identifierError, parseLoginIdentifier } from "../../shared/login-identifier";

const loginSearchSchema = z.object({
  redirect: fallback(z.string().optional(), undefined).optional(),
});

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — AHO" },
      {
        name: "description",
        content: "سجّل دخولك ببريدك الإلكتروني وكلمة المرور واستمتع بالطلب والتوصيل السريع من AHO.",
      },
      { property: "og:title", content: "تسجيل الدخول — AHO" },
      {
        property: "og:description",
        content: "سجّل دخولك ببريدك الإلكتروني وكلمة المرور واستمتع بالطلب والتوصيل السريع من AHO.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
  ssr: false,
  validateSearch: zodValidator(loginSearchSchema),
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  const backTo = isSafeRedirect(redirect) ? redirect : (peekRedirect() ?? undefined);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = identifierCopy();
  const FieldIcon = PHONE_LOGIN_ENABLED ? UserRound : Mail;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    // Email, or an Egyptian mobile once U75 is live (shared rule with the app).
    const id = parseLoginIdentifier(identifier);
    if (!id) {
      setError(identifierError());
      return;
    }
    if (password.length < 6) {
      setError("كلمة المرور لازم تكون 6 حروف أو أرقام على الأقل");
      return;
    }
    setLoading(true);
    try {
      await passwordLogin(id, password);
      clearPendingAuth();
      window.location.replace(backTo || "/home");
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : "تعذر تسجيل الدخول",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-reference login-reference-new">
      <header className="login-reference-header">
        <div className="login-reference-ring" aria-hidden="true" />
        <div className="login-reference-ring login-reference-ring-inner" aria-hidden="true" />
        <Button asChild variant="ghost" size="icon" className="login-reference-back">
          <Link to="/home" aria-label="رجوع"><ArrowRight /></Link>
        </Button>
        <div className="mx-auto max-w-md text-center">
          <div className="login-reference-logo"><img src={loginLogo.url} alt="AHO — All Home Orders" width={236} height={140} fetchPriority="high" /></div>
          <p className="login-reference-slogan">دايما جمبك.. دايما في خدمتك</p>
          <div className="mx-auto mt-2 h-[3px] w-12 bg-brand-accent" />
        </div>
      </header>
      <main className="login-reference-body">
        <form onSubmit={submit}>
          <h1 className="login-reference-title">تسجيل الدخول</h1>
          <p className="login-reference-subtitle">{copy.subtitle}</p>
          <label className="block">
            <span className="login-reference-label">{copy.label}</span>
            <div className="mt-1.5 relative">
              <FieldIcon className="login-reference-field-icon" />
              <input
                type={PHONE_LOGIN_ENABLED ? "text" : "email"}
                dir="ltr"
                inputMode={PHONE_LOGIN_ENABLED ? "text" : "email"}
                autoComplete={PHONE_LOGIN_ENABLED ? "username" : "email"}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={copy.placeholder}
                value={identifier}
                disabled={loading}
                onChange={(e) => setIdentifier(e.target.value)}
                className="login-reference-input"
              />
            </div>
          </label>

          <label className="login-reference-password block">
            <span className="login-reference-label">كلمة المرور</span>
            <div className="mt-1.5 relative">
              <Lock className="login-reference-field-icon" />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                disabled={loading}
                onChange={(e) => setPassword(e.target.value)}
                className="login-reference-input login-reference-secret"
              />
              <Button
                variant="ghost"
                size="icon"
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                className="login-reference-eye absolute left-3 top-1/2 -translate-y-1/2"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </label>

          <Button asChild variant="link" className="login-reference-forgot">
            <Link to="/forgot-password">نسيت كلمة المرور؟</Link>
          </Button>

          {error && <p className="mt-3 text-sm text-destructive font-medium">{error}</p>}

          <Button
            type="submit"
            disabled={loading || !identifier.trim() || !password}
            aria-busy={loading}
            className="login-reference-submit"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
            {!loading && <ArrowLeft className="size-5" />}
          </Button>
          <div className="login-reference-social" role="group" aria-label="طرق الدخول الأخرى" aria-describedby="social-preview-note">
            <p className="login-reference-divider">أو</p>
            <div className="login-reference-social-row">
              <Button type="button" variant="outline" disabled className="login-reference-google">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                الدخول بجوجل
              </Button>
              <Button type="button" variant="outline" disabled className="login-reference-apple">الدخول مع Apple</Button>
            </div>
            <p id="social-preview-note" className="login-reference-social-note">عرض واجهة التطبيق فقط — الدخول بجوجل وأبل غير مفعّل في المتصفح.</p>
          </div>
          <div className="login-reference-register">
            <p className="login-reference-divider">معندكش حساب؟</p>
            <Button asChild variant="outline" className="login-reference-create">
              <Link to="/register" search={{ redirect: backTo }}>إنشاء حساب جديد</Link>
            </Button>
          </div>
          <Button asChild variant="link" className="login-reference-help">
            <Link to="/login-help">مش عارف تدخل؟ اضغط هنا</Link>
          </Button>
        </form>
      </main>
    </div>
  );
}
