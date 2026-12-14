import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { completeAppleWebReturn, SocialCancelled } from "@/lib/social-login";
import { routeAfterSocial } from "@/lib/after-sign-in";
import { clearPendingAuth } from "@/lib/otp";
import { BRAND, LOGIN_COLORS as C } from "@/lib/brand-colors";
import { BRAND_ON } from "@/lib/theme";

/**
 * Android "Sign in with Apple" lands here (aho://apple-auth) after Apple's page.
 * The token is exchanged once with AHO; nothing from the link is stored.
 */
export default function AppleAuthReturn() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    completeAppleWebReturn(params as Record<string, unknown>)
      .then(async (result) => {
        clearPendingAuth();
        await qc.invalidateQueries();
        routeAfterSocial(router, result);
      })
      .catch((e) => {
        if (e instanceof SocialCancelled) return router.replace("/(auth)/login");
        setError(e instanceof Error ? e.message : "تعذر الدخول بـ Apple. حاول تاني.");
      });
    // The link params are read once; a re-render must never re-use the token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      {error ? (
        <View style={styles.box}>
          <Text style={styles.error}>{error}</Text>
          <Button mode="contained" buttonColor={BRAND} textColor={BRAND_ON} onPress={() => router.replace("/(auth)/login")}>
            رجوع لتسجيل الدخول
          </Button>
        </View>
      ) : (
        <View style={styles.box}>
          <ActivityIndicator color={BRAND} size="large" />
          <Text style={styles.wait}>بنكمّل الدخول بـ Apple…</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.surface, justifyContent: "center", padding: 24 },
  box: { alignItems: "center", gap: 16 },
  wait: { color: C.text, fontSize: 15 },
  error: { color: C.danger, fontSize: 15, textAlign: "center", lineHeight: 24 },
});
