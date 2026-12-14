import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import { Button, IconButton } from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { ApiError } from "@/lib/api";
import { setFirstPassword, skipSetPassword } from "@/lib/after-sign-in";
import { setPasswordErrorMessage } from "@/lib/social-auth";
import { validNewPassword } from "@/lib/native-security";
import { BRAND, LOGIN_COLORS as C } from "@/lib/brand-colors";
import { BRAND_ON } from "@/lib/theme";

/**
 * Offered once after a Google/Apple sign-in on an account without a password,
 * and from Settings: with a password the customer can sign in with their mobile
 * number or email on any phone (e.g. moving from iPhone to Android).
 */
export default function SetPassword() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { redirect, from } = useLocalSearchParams<{ redirect?: string; from?: string }>();
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [hidden, setHidden] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const leave = () => {
    if (from === "settings") return router.canGoBack() ? router.back() : router.replace("/settings");
    router.replace("/(tabs)/home");
    if (redirect && !redirect.startsWith("/(tabs)/home")) router.push(redirect as never);
  };

  const save = async () => {
    setError(null);
    if (!validNewPassword(pass)) return setError("الباسورد لازم يكون 8 حروف على الأقل");
    if (pass !== confirm) return setError("الباسوردين مش زي بعض");
    setSaving(true);
    try {
      await setFirstPassword(pass);
      await qc.invalidateQueries({ queryKey: ["me"] });
      setDone(true);
    } catch (e) {
      const err = e as ApiError;
      setError(setPasswordErrorMessage(err?.reason, err?.status ?? -1, err?.message));
    } finally {
      setSaving(false);
    }
  };

  const skip = () => {
    skipSetPassword();
    leave();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: from === "settings" }} />
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.body}>
          <View style={styles.icon}>
            <MaterialCommunityIcons name={done ? "check-circle-outline" : "lock-outline"} size={32} color={BRAND} />
          </View>
          {done ? (
            <>
              <Text style={styles.h1}>تم حفظ كلمة المرور ✅</Text>
              <Text style={styles.sub}>تقدر دلوقتي تدخل برقم موبايلك أو إيميلك وكلمة المرور من أي جهاز.</Text>
              <Button mode="contained" onPress={leave} buttonColor={BRAND} textColor={BRAND_ON} style={styles.submit} contentStyle={{ minHeight: 52 }} labelStyle={styles.submitLabel}>
                متابعة
              </Button>
            </>
          ) : (
            <>
              <Text style={styles.h1}>ضيف كلمة مرور لحسابك</Text>
              <Text style={styles.sub}>عشان تقدر تدخل برقم موبايلك أو إيميلك من أي موبايل، حتى لو مش معاك حساب Apple أو جوجل.</Text>
              <Text style={styles.label}>كلمة المرور</Text>
              <View style={styles.field}>
                <MaterialCommunityIcons name="lock-outline" size={22} color={C.muted} />
                <TextInput accessibilityLabel="كلمة المرور" value={pass} onChangeText={setPass} editable={!saving} secureTextEntry={hidden} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} placeholder="8 حروف على الأقل" placeholderTextColor={C.muted} style={styles.input} />
                <IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} accessibilityLabel={hidden ? "إظهار كلمة المرور" : "إخفاء كلمة المرور"} iconColor={C.muted} size={22} onPress={() => setHidden((v) => !v)} style={{ margin: 0 }} />
              </View>
              <Text style={[styles.label, { marginTop: 12 }]}>تأكيد كلمة المرور</Text>
              <View style={styles.field}>
                <MaterialCommunityIcons name="lock-check-outline" size={22} color={C.muted} />
                <TextInput accessibilityLabel="تأكيد كلمة المرور" value={confirm} onChangeText={setConfirm} editable={!saving} secureTextEntry={hidden} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} placeholder="اكتبها تاني" placeholderTextColor={C.muted} style={styles.input} />
              </View>
              {error && <Text style={styles.error}>{error}</Text>}
              <Button mode="contained" onPress={save} loading={saving} disabled={saving} buttonColor={BRAND} textColor={BRAND_ON} style={styles.submit} contentStyle={{ minHeight: 52 }} labelStyle={styles.submitLabel}>
                حفظ كلمة المرور
              </Button>
              <Button mode="text" onPress={skip} disabled={saving} textColor={C.muted}>
                {from === "settings" ? "رجوع" : "مش دلوقتي"}
              </Button>
            </>
          )}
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
  error: { color: C.danger, fontSize: 13, textAlign: "left", marginTop: 4 },
  submit: { borderRadius: 16, marginTop: 12 },
  submitLabel: { fontSize: 17, lineHeight: 28, fontWeight: "700" },
});
