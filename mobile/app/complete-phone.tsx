import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { ApiError, auth } from "@/lib/api";
import { updateMyPhone } from "@/lib/profile-phone";
import { normalizePhone, validatePhone } from "@/lib/validation";
import { BRAND, LOGIN_COLORS as C } from "@/lib/brand-colors";
import { BRAND_ON } from "@/lib/theme";

/**
 * Shown once after a first Google/Apple sign-in when the account has no mobile
 * number: the store and the rider need it to reach the customer about an order.
 * A social-only account then gets one chance to add a password (set-password).
 */
export default function CompletePhone() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { redirect, then } = useLocalSearchParams<{ redirect?: string; then?: string }>();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError(null);
    const invalid = validatePhone(phone);
    if (invalid) return setError(invalid.ar);
    setSaving(true);
    try {
      await updateMyPhone(normalizePhone(phone));
      await qc.invalidateQueries();
      if (then === "set-password") {
        router.replace({ pathname: "/set-password", params: redirect ? { redirect } : {} } as never);
        return;
      }
      router.replace("/(tabs)/home");
      if (redirect && !redirect.startsWith("/(tabs)/home")) router.push(redirect as never);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "تعذر حفظ الرقم. حاول تاني.");
    } finally {
      setSaving(false);
    }
  };

  const signOut = () => {
    auth.clear();
    router.replace("/(auth)/login");
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.body}>
          <View style={styles.icon}>
            <MaterialCommunityIcons name="cellphone-check" size={32} color={BRAND} />
          </View>
          <Text style={styles.h1}>أكمل رقم موبايلك</Text>
          <Text style={styles.sub}>محتاجين رقمك علشان المتجر والكابتن يقدروا يكلموك بخصوص طلبك.</Text>
          <Text style={styles.label}>رقم الموبايل</Text>
          <View style={styles.field}>
            <MaterialCommunityIcons name="phone-outline" size={22} color={C.muted} />
            <TextInput
              accessibilityLabel="رقم الموبايل"
              value={phone}
              onChangeText={setPhone}
              editable={!saving}
              placeholder="01xxxxxxxxx"
              placeholderTextColor={C.muted}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={14}
              style={styles.input}
            />
          </View>
          {error && <Text style={styles.error}>{error}</Text>}
          <Button
            mode="contained"
            onPress={save}
            loading={saving}
            disabled={saving}
            buttonColor={BRAND}
            textColor={BRAND_ON}
            style={styles.submit}
            contentStyle={{ minHeight: 52 }}
            labelStyle={styles.submitLabel}
          >
            حفظ والمتابعة
          </Button>
          <Button mode="text" onPress={signOut} disabled={saving} textColor={C.muted}>
            مش حسابي؟ تسجيل الخروج
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.surface, paddingHorizontal: 24 },
  body: { flex: 1, justifyContent: "center", gap: 6 },
  icon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.field, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  h1: { fontSize: 26, lineHeight: 40, fontWeight: "800", color: C.text, textAlign: "left" },
  sub: { fontSize: 14, lineHeight: 22, color: C.muted, textAlign: "left", marginBottom: 16 },
  label: { fontSize: 14, lineHeight: 20, color: C.text, textAlign: "left" },
  field: { flexDirection: "row", alignItems: "center", gap: 10, height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: C.outline, backgroundColor: C.field, paddingHorizontal: 14 },
  input: { flex: 1, minWidth: 0, color: C.text, fontSize: 16, textAlign: "left", writingDirection: "ltr", paddingVertical: 0 },
  error: { color: C.danger, fontSize: 13, textAlign: "left" },
  submit: { borderRadius: 16, marginTop: 12 },
  submitLabel: { fontSize: 17, lineHeight: 28, fontWeight: "700" },
});
