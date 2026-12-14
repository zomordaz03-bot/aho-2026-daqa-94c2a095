import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import * as AppleAuthentication from "expo-apple-authentication";
import { LOGIN_COLORS as C } from "@/lib/brand-colors";
import { SocialCancelled, SocialContinuesInBrowser, socialLogin, socialProviders, type SocialResult } from "@/lib/social-login";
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
      <Path fill="#34A853" d="M24 48c6.48 0 11.930-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/** Apple logo for the Android button (Apple's guidelines: black button, white mark). */
function AppleMark() {
  return (
    <Svg width={18} height={20} viewBox="0 0 384 512" accessibilityElementsHidden importantForAccessibility="no">
      <Path fill="#FFFFFF" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </Svg>
  );
}

type Props = {
  providers: SocialProvider[];
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
  onDone: (result: SocialResult) => void;
  onError: (message: string) => void;
};

/** "أو" divider + Google and Apple side by side, one row tall. */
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
      // Android Apple continues in the browser; app/apple-auth finishes it.
      if (!(e instanceof SocialCancelled) && !(e instanceof SocialContinuesInBrowser)) {
        onError(e instanceof Error ? e.message : "تعذر تسجيل الدخول");
      }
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
        {providers.includes("apple") && Platform.OS === "ios" && (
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
        {providers.includes("apple") && Platform.OS !== "ios" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="المتابعة بـ Apple"
            accessibilityState={{ disabled: locked, busy: busy === "apple" }}
            disabled={locked}
            onPress={() => run("apple")}
            style={({ pressed }) => [styles.appleWeb, pressed && styles.pressed, locked && styles.dim]}
          >
            {busy === "apple" ? <ActivityIndicator color="#FFFFFF" /> : <AppleMark />}
            <Text style={styles.appleLabel} numberOfLines={1}>المتابعة بـ Apple</Text>
          </Pressable>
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
  appleWeb: {
    flex: 1,
    height: BUTTON_H,
    borderRadius: 16,
    backgroundColor: "#000000",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  appleLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.85 },
  dim: { opacity: 0.6 },
});
