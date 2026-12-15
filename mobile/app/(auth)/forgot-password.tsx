import { useResetCooldown } from "@/lib/use-reset-cooldown";
import { normalizeResetCode } from "../../../shared/password-reset";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, IconButton, Text, TextInput, useTheme } from "react-native-paper";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { FadeInUp } from "react-native-reanimated";
import { usePrefs } from "@/lib/prefs";
import { ACCENT, BRAND } from "@/lib/theme";
import { api, ApiError } from "@/lib/api";
import { forgotPasswordBody, parseResetTarget, resetErrorText, resetPasswordBody, resetSentText, RESET_FIELD, type ResetTarget } from "../../../shared/password-reset";
import { BackButton } from "@/components/BackButton";
import { validNewPassword } from "@/lib/native-security";

type Step = "email" | "code" | "done";

/** Forgot password: email (code by email) or mobile (code on WhatsApp) → 6-digit code + new password → done. */
export default function ForgotPassword() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = usePrefs();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pass, setPass] = useState("");
  const { cooldown, startCooldown } = useResetCooldown(email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [target, setTarget] = useState<ResetTarget | null>(null);
  const fail = (e: unknown, to: ResetTarget | null) => {
    const status = e instanceof ApiError ? e.status : (e as { status?: number })?.status ?? 0;
    const reason = e instanceof ApiError ? e.reason : undefined;
    setError(resetErrorText(to, status, reason, (e as { message?: string })?.message));
  };

  async function send() {
    if (busy || cooldown) return;
    const to = parseResetTarget(email);
    if (!to) return setError(RESET_FIELD.invalid);
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ resendAfterSeconds?: number }>("/auth/forgot-password", { method: "POST", body: JSON.stringify(forgotPasswordBody(to)), authenticated: false, retry: false });
      startCooldown(result?.resendAfterSeconds);
      setCode("");
      setTarget(to);
      setStep("code");
    } catch (e) {
      fail(e, to);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (busy) return;
    if (pass !== confirm) return setError(t("كلمتا المرور غير متطابقتين", "Passwords do not match."));
    if (!target) return setStep("email");
    if (!/^\d{6}$/.test(code.trim())) return setError(t("اكتب الكود اللي وصلك (6 أرقام)", "Enter the 6-digit code"));
    if (!validNewPassword(pass)) return setError(t("الباسورد لازم يكون 8 حروف على الأقل", "Password must be at least 8 characters"));
    setBusy(true);
    setError(null);
    try {
      await api("/auth/reset-password", { method: "POST", body: JSON.stringify(resetPasswordBody(target, code.trim(), pass)), authenticated: false, retry: false });
      setCode(""); setPass(""); setConfirm("");
      setStep("done");
    } catch (e) {
      fail(e, target);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BRAND }}>
      <View style={styles.top}>
        <BackButton color={theme.colors.onPrimary} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Text variant="displaySmall" style={styles.logo}>AHO</Text>
            <Text style={styles.slogan}>All Home Orders</Text>
          </View>

          <Animated.View entering={FadeInUp.duration(320)} style={[styles.card, { backgroundColor: theme.colors.surface }]}>
            {step === "email" && (
              <>
                <Text variant="titleLarge" style={styles.title}>{t("نسيت كلمة المرور؟", "Forgot your password?")}</Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  {RESET_FIELD.intro}
                </Text>
                <TextInput mode="outlined" label={RESET_FIELD.label} placeholder={RESET_FIELD.placeholder} editable={!busy} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" />
                <Button mode="contained" buttonColor={ACCENT} textColor="#1F1300" loading={busy} disabled={busy || cooldown > 0} onPress={send}>{cooldown > 0 && cooldown + " · "}
                  {t("ابعت الكود", "Send code")}
                </Button>
              </>
            )}
            {step === "code" && (
              <>
                <Text variant="titleLarge" style={styles.title}>{t("اكتب الكود والباسورد الجديد", "Enter code and new password")}</Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  {target ? resetSentText(target) : null}
                </Text>
                <TextInput mode="outlined" label={t("الكود", "Code")} value={code} onChangeText={(v) => setCode(normalizeResetCode(v))} keyboardType="number-pad" maxLength={6} />
                <TextInput mode="outlined" label={t("الباسورد الجديد (8 حروف على الأقل)", "New password (8+ chars)")} value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" />
                <TextInput mode="outlined" label={t("تأكيد كلمة المرور", "Confirm password")} value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
                <Button mode="contained" buttonColor={ACCENT} textColor="#1F1300" loading={busy} disabled={busy} onPress={reset}>
                  {t("غيّر الباسورد", "Change password")}
                </Button>
                <Button disabled={busy || cooldown > 0} onPress={send}>{cooldown > 0 && cooldown + " · "}{t("ابعت الكود تاني", "Resend code")}</Button>
                <Button disabled={busy} onPress={() => { setStep("email"); setCode(""); setPass(""); setConfirm(""); setError(null); }}>{t("تعديل الإيميل أو الرقم", "Change email or number")}</Button>
              </>
            )}
            {step === "done" && (
              <>
                <Text variant="titleLarge" style={styles.title}>{t("تم تغيير الباسورد ✅", "Password changed ✅")}</Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t("سجّل دخول دلوقتي بالباسورد الجديد.", "Sign in with your new password.")}
                </Text>
                <Button mode="contained" buttonColor={ACCENT} textColor="#1F1300" onPress={() => router.replace("/(auth)/login")}>
                  {t("تسجيل الدخول", "Sign in")}
                </Button>
              </>
            )}
            {error && <HelperText type="error" visible>{error}</HelperText>}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", paddingHorizontal: 8 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 24 },
  brand: { alignItems: "center", gap: 2 },
  logo: { color: "#fff", fontWeight: "900", letterSpacing: 4 },
  slogan: { color: ACCENT, fontWeight: "700", letterSpacing: 2 },
  title: { fontWeight: "800" },
  card: { borderRadius: 20, padding: 20, gap: 10, maxWidth: 480, width: "100%", alignSelf: "center" },
});
