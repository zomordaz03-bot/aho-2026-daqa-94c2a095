import { useEffect, useMemo, useState } from "react";
import {
  Image,
  Keyboard,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { passwordLogin } from "@/lib/password-login";
import { ACCENT, BRAND_ON } from "@/lib/theme";
import { BRAND, LOGIN_COLORS as C } from "@/lib/brand-colors";
import { Button, IconButton } from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { fitsExtraForm, loginLayout } from "@/lib/auth-layout";
import { takePushRoute } from "@/lib/deep-links";
import { clearPendingAuth } from "@/lib/otp";
import { BackButton } from "@/components/BackButton";
import { dirIcon } from "@/lib/direction";
import { SocialLoginButtons, useSocialProviders } from "@/components/SocialLoginButtons";
import { SOCIAL_BLOCK_H } from "@/lib/social-auth";
import { routeAfterSocial } from "@/lib/after-sign-in";
import type { SocialResult } from "@/lib/social-login";
import { PHONE_LOGIN_ENABLED, identifierCopy, identifierError, parseLoginIdentifier } from "../../../shared/login-identifier";

/**
 * Same flow as the website: email (or, once U75 is live, Egyptian mobile) + password,
 * without a login OTP. Google/Apple when AHO enables them (U74, Apple on Android: U78).
 */
export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { redirect, expired } = useLocalSearchParams<{ redirect?: string; expired?: string }>();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const copy = identifierCopy();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(expired ? "الجلسة انتهت — سجّل دخولك تاني عشان تكمل." : null);
  const [loading, setLoading] = useState(false);
  const [typing, setTyping] = useState(false);
  const [hidden, setHidden] = useState(true);
  const allProviders = useSocialProviders();
  // Very short screens keep the fixed, non-scrolling layout and drop the optional row.
  const providers = fitsExtraForm(height, insets.top, insets.bottom, SOCIAL_BLOCK_H) ? allProviders : [];

  // The keyboard takes the bottom of the screen, so the hero steps back while
  // the customer is typing and comes back once the keyboard is gone.
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const layout = useMemo(
    () => loginLayout(height, insets.top, insets.bottom, typing, providers.length ? SOCIAL_BLOCK_H : 0),
    [height, insets.top, insets.bottom, typing, providers.length],
  );

  /** Same landing for every sign-in method: home, then the screen that sent us here. */
  const enterApp = async () => {
    clearPendingAuth();
    await qc.invalidateQueries();
    const target = redirect ?? takePushRoute()?.path;
    router.replace("/(tabs)/home");
    if (target && !target.startsWith("/(tabs)/home")) router.push(target as never);
  };

  const submit = async () => {
    setError(null);
    const id = parseLoginIdentifier(email);
    if (!id) return setError(identifierError());
    if (password.length < 6) return setError("كلمة المرور لازم تكون 6 حروف أو أرقام على الأقل");
    setLoading(true);
    try {
      await passwordLogin(id, password);
      await enterApp();
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "تعذر تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  /** Phone first, then (once) a password for social-only accounts, then home. */
  const afterSocial = async (result: SocialResult) => {
    clearPendingAuth();
    await qc.invalidateQueries();
    routeAfterSocial(router, result, redirect ?? takePushRoute()?.path);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.header }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <View style={[styles.hero, { height: layout.heroHeight, gap: 12 }]}>
            {!typing && <><View pointerEvents="none" style={[styles.orbit, { width: width * 0.94, height: width * 0.94 }]} /><View pointerEvents="none" style={[styles.orbit, styles.innerOrbit, { width: width * 0.62, height: width * 0.62 }]} /></>}
            <View style={styles.backBtn}>
              <BackButton color={BRAND_ON} />
            </View>
            <View style={[styles.logoBox, { width: typing ? 86 : Math.min(width * 0.58, layout.heroHeight * 1.08), height: typing ? 44 : Math.min(width * 0.34, layout.heroHeight * 0.59) }]}>
              <Image source={require("../../assets/logo-tight.png")} resizeMode="contain" accessibilityLabel="AHO — All Home Orders" style={{ width: "100%", height: "180%" }} />
            </View>
            {layout.slogan && (
              <View style={{ alignItems: "center", gap: 8 }}>
                <Text style={styles.sloganAr}>دايما جمبك.. دايما في خدمتك</Text>
                <View style={styles.brandLine} />
              </View>
            )}
          </View>

          <View style={[styles.body, { paddingTop: layout.bodyPad / 2, paddingBottom: 12 + insets.bottom }]}>
            <Text style={styles.h2}>تسجيل الدخول</Text>
            <Text style={[styles.sub, { marginBottom: layout.subGap / 2 }]}>{copy.subtitle}</Text>
            <Text style={styles.label}>{copy.label}</Text>
            <View style={[styles.field, { height: Math.max(40, 52 * layout.scale) }]}>
              <MaterialCommunityIcons name={PHONE_LOGIN_ENABLED ? "account-outline" : "email-outline"} size={22} color={C.muted} />
              <TextInput accessibilityLabel={copy.label} value={email} onChangeText={setEmail} editable={!loading} placeholder={copy.placeholder} placeholderTextColor={C.muted} keyboardType={PHONE_LOGIN_ENABLED ? "default" : "email-address"} autoComplete={PHONE_LOGIN_ENABLED ? "username" : "email"} textContentType={PHONE_LOGIN_ENABLED ? "username" : "emailAddress"} autoCapitalize="none" autoCorrect={false} style={styles.input} />
            </View>
            <Text style={[styles.label, { marginTop: typing ? 10 : 16 * layout.scale }]}>كلمة المرور</Text>
            <View style={[styles.field, { height: Math.max(40, 52 * layout.scale) }]}>
              <MaterialCommunityIcons name="lock-outline" size={22} color={C.muted} />
              <TextInput accessibilityLabel="كلمة المرور" value={password} onChangeText={setPassword} editable={!loading} placeholder="••••••••" placeholderTextColor={C.muted} secureTextEntry={hidden} autoComplete="current-password" autoCapitalize="none" autoCorrect={false} style={styles.input} />
              <IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} accessibilityLabel={hidden ? "إظهار كلمة المرور" : "إخفاء كلمة المرور"} iconColor={C.muted} size={22} onPress={() => setHidden((v) => !v)} style={{ margin: 0 }} />
            </View>
            <Button mode="text" onPress={() => router.push("/(auth)/forgot-password")} textColor={C.text} style={styles.forgot} labelStyle={styles.forgotLabel}>نسيت كلمة المرور؟</Button>
            {error && <Text style={styles.error}>{error}</Text>}
            <Button mode="contained" icon={dirIcon("arrow-left")} onPress={submit} loading={loading} disabled={loading} buttonColor={BRAND} textColor={BRAND_ON} style={styles.submit} contentStyle={{ minHeight: typing ? 48 : Math.max(52, 54 * layout.scale), flexDirection: "row-reverse" }} labelStyle={styles.submitLabel}>{loading ? "جارٍ الدخول..." : "تسجيل الدخول"}</Button>
            {!typing && (
              <SocialLoginButtons
                providers={providers}
                disabled={loading}
                onBusy={setLoading}
                onError={setError}
                onDone={(result) => {
                  setError(null);
                  void afterSocial(result);
                }}
              />
            )}
            {layout.showRegister && (
              <View
                style={[
                  styles.registerSection,
                  { marginTop: layout.registerTop / 2, gap: layout.registerGap / 2 },
                ]}
              >
                <View style={styles.divider}><View style={styles.dividerLine} /><Text style={styles.registerPrompt}>معندكش حساب؟</Text><View style={styles.dividerLine} /></View>
                <Button mode="outlined" textColor={C.text} onPress={() => router.push("/(auth)/register")} style={styles.registerButton} contentStyle={{ height: Math.max(44, 50 * layout.scale) }} labelStyle={styles.registerLabel}>إنشاء حساب جديد</Button>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: "column" },
  backBtn: { position: "absolute", start: 16, top: 8, zIndex: 2, backgroundColor: C.back, borderRadius: 28 },
  hero: { paddingHorizontal: 24, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  orbit: { position: "absolute", borderWidth: 1, borderColor: C.ring, borderRadius: 500, top: 12 },
  innerOrbit: { borderColor: C.warmRing, top: 90 },
  logoBox: { backgroundColor: C.surface, borderRadius: 24, padding: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  sloganAr: { color: BRAND_ON, fontSize: 15, lineHeight: 24, textAlign: "center", fontWeight: "700" },
  brandLine: { width: 48, height: 3, borderRadius: 1, backgroundColor: ACCENT },
  body: { flex: 1, justifyContent: "center", paddingHorizontal: 24, width: "100%", backgroundColor: C.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  h2: { fontSize: 28, lineHeight: 48, paddingVertical: 4, flexShrink: 0, includeFontPadding: true, fontWeight: "800", color: C.text, textAlign: "left" },
  sub: { fontSize: 14, color: C.muted, textAlign: "left", lineHeight: 22 },
  label: { fontSize: 14, lineHeight: 20, color: C.text, textAlign: "left", marginBottom: 6 },
  field: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1.5, borderColor: C.outline, backgroundColor: C.field, paddingHorizontal: 14 },
  input: { flex: 1, minWidth: 0, color: C.text, fontSize: 16, textAlign: "left", writingDirection: "ltr", paddingVertical: 0 },
  error: { color: C.danger, fontSize: 13, textAlign: "left", marginBottom: 4 },
  forgot: { alignSelf: "flex-start", marginLeft: -8 },
  forgotLabel: { fontSize: 13, marginHorizontal: 8, marginVertical: 7 },
  submit: { borderRadius: 16, elevation: 5, shadowColor: BRAND, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  submitLabel: { fontSize: 18, lineHeight: 30, marginVertical: 8, includeFontPadding: true, fontWeight: "700" },
  registerSection: {},
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.field },
  registerPrompt: { color: C.muted, fontSize: 14, textAlign: "center", lineHeight: 22 },
  registerButton: { borderRadius: 16, borderWidth: 1.5, borderColor: C.text },
  registerLabel: { fontSize: 16, lineHeight: 28, marginVertical: 8, includeFontPadding: true, fontWeight: "700" },
});
