import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import * as AppleAuthentication from "expo-apple-authentication";
import { LOGIN_COLORS as C } from "@/lib/brand-colors";
import { SocialCancelled, socialLogin, socialProviders } from "@/lib/social-login";
import type { SocialProvider } from "@/lib/social-auth";

/** Loads the buttons this phone can show; empty until AHO turns the feature on. */
export function useSocialProviders() {
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  useEffect(() => {
    let alive = true;
    socialProviders()
      .then((list) => {
        if (alive) setProviders(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return providers;
}

/** Official multicolour Google "G" (required by Google's branding rules). */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

type Props = {
  providers: SocialProvider[];
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
  onDone: (result: { needsPhone: boolean; isNewUser: boolean }) => void;
  onError: (message: string) => void;
};

/** "أو" divider + Google (and Apple on iPhone) side by side, one row tall. */
export function SocialLoginButtons({ providers, disabled, onBusy, onDone, onError }: Props) {
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  if (!providers.length) return null;

  const locked = Boolean(disabled || busy);
  const run = async (provider: SocialProvider) => {
    if (locked) return;
    setBusy(provider);
    onBusy?.(true);
    try {
      onDone(await socialLogin(provider));
    } catch (e) {
      if (!(e instanceof SocialCancelled)) onError(e instanceof Error ? e.message : "تعذر تسجيل الدخول");
    } finally {
      setBusy(null);
      onBusy?.(false);
    }
  };

  return (
    <View style={styles.block}>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.or}>أو</Text>
        <View style={styles.line} />
      </View>
      <View style={styles.row}>
        {providers.includes("google") && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="المتابعة بجوجل"
            accessibilityState={{ disabled: locked, busy: busy === "google" }}
            disabled={locked}
            onPress={() => run("google")}
            style={({ pressed }) => [styles.google, pressed && styles.pressed, locked && styles.dim]}
          >
            {busy === "google" ? <ActivityIndicator color={C.text} /> : <GoogleMark />}
            <Text style={styles.googleLabel} numberOfLines={1}>المتابعة بجوجل</Text>
          </Pressable>
        )}
        {providers.includes("apple") && (
          <View style={[styles.appleWrap, locked && styles.dim]} pointerEvents={locked ? "none" : "auto"}>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={16}
              style={styles.apple}
              onPress={() => run("apple")}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const BUTTON_H = 48;

const styles = StyleSheet.create({
  block: { gap: 8, marginTop: 8 },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, height: 20 },
  line: { flex: 1, height: 1, backgroundColor: C.field },
  or: { color: C.muted, fontSize: 13, lineHeight: 20 },
  row: { flexDirection: "row", gap: 10 },
  google: {
    flex: 1,
    height: BUTTON_H,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: C.outline,
    backgroundColor: C.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  googleLabel: { color: C.text, fontSize: 15, fontWeight: "700" },
  appleWrap: { flex: 1, height: BUTTON_H },
  apple: { width: "100%", height: BUTTON_H },
  pressed: { opacity: 0.85 },
  dim: { opacity: 0.6 },
});
