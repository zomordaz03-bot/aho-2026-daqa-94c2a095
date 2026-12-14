import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { passwordLogin } from "@/lib/password-login";
import loginLogo from "@/assets/aho-login-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { AppleWebButton } from "@/components/AppleWebButton";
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
    <div className="login-reference">
      <header className="login-reference-header">
        <div className="login-reference-ring" aria-hidden="true" />
        <div className="login-reference-ring login-reference-ring-inner" aria-hidden="true" />
        <Button asChild variant="ghost" size="icon" className="login-reference-back">
          <Link to="/home" aria-label="رجوع"><ArrowRight /></Link>
        </Button>
        <div className="mx-auto max-w-md text-center">
          <div className="login-reference-logo"><img src={loginLogo.url} alt="AHO — All Home Orders" /></div>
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
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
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
          <AppleWebButton
            disabled={loading}
            onError={setError}
            onDone={({ needsPhone }) => {
              clearPendingAuth();
              // The store and the rider need a number: a new Apple account adds it in the profile first.
              window.location.replace(needsPhone ? "/profile" : backTo || "/home");
            }}
          />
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
