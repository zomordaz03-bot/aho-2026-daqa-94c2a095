import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState, InteractionManager } from "react-native";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Stack, usePathname, useRouter } from "expo-router";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { BackHandler, Platform, ToastAndroid } from "react-native";
import { api, auth, onSessionExpired, renewSavedSession } from "@/lib/api";
import NetInfo from "@react-native-community/netinfo";
import { startSessionMaintenance } from "@/lib/session-maintenance";
import { LocationBootstrap } from "@/lib/geo";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Font from "expo-font";
import ExpoMaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { MaterialCommunityIcons } from "@/components/Icon";
import { darkTheme, lightTheme } from "@/lib/theme";
import { CAIRO } from "@/lib/typography";
import { usePrefs } from "@/lib/prefs";
import { requestPushPermission } from "@/lib/push-permission";
import { registerForPush } from "@/lib/notifications";
import { recoverPayments } from "@/lib/easykash";
import { onAccountChange } from "@/lib/storage";
import { useNotificationDeepLinks } from "@/lib/deep-links";
import { useActiveOrderAlerts } from "@/lib/live-order";
import { startAppStateSync, startNetworkSync } from "@/lib/offline";
import { pruneCache } from "@/lib/cache";
import { syncFavorites } from "@/lib/favorites";
import { startActionQueue } from "@/lib/action-queue";
import { migrateLegacySecrets } from "@/lib/secure-storage";
import { ensureStartupDirection } from "@/lib/direction";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { installCrashReporter } from "@/lib/crash-reporter";
import { installAndroidTextFix } from "@/lib/text-fix";
import { installLiveTranslation } from "@/lib/translate";
import { cart } from "@/lib/cart";
import { goBackSafely } from "@/lib/back-navigation";
import { LaunchSplash } from "@/components/LaunchSplash";
import { LaunchAds } from "@/components/LaunchAds";
import { enableFreeze } from "react-native-screens";

enableFreeze(true);
installCrashReporter();
installAndroidTextFix();
installLiveTranslation();
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const scheme = useColorScheme();
  const { theme: mode, isRTL } = usePrefs();
  const [ready, setReady] = useState(false);
  const [launchDone, setLaunchDone] = useState(false);
  const finishLaunch = useCallback(() => setLaunchDone(true), []);

  const client = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 30 * 60_000,
            retry: (count, error) => {
              const status = (error as { status?: number } | null)?.status;
              if (typeof status === "number" && status >= 400 && status < 500) return false;
              return count < 2;
            },
            refetchOnReconnect: true,
          },
          mutations: { retry: 0 },
        },
      }),
    [],
  );

  const isDark = mode === "system" ? scheme === "dark" : mode === "dark";
  const theme = isDark ? darkTheme : lightTheme;
  const navigationTheme = useMemo(() => ({
    ...(isDark ? DarkTheme : DefaultTheme),
    fonts: {
      regular: { fontFamily: CAIRO.regular, fontWeight: "normal" as const },
      medium: { fontFamily: CAIRO.medium, fontWeight: "normal" as const },
      bold: { fontFamily: CAIRO.bold, fontWeight: "normal" as const },
      heavy: { fontFamily: CAIRO.heavy, fontWeight: "normal" as const },
    },
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.onSurface,
      border: theme.colors.outline,
      primary: theme.colors.primary,
      notification: theme.colors.secondary,
    },
  }), [isDark, theme]);

  // Pause queries while offline and auto-resync order data on reconnect.
  useEffect(() => startNetworkSync(client), [client]);
  // Offline write actions (cancel / payment) are sent as soon as the net is back.
  useEffect(() => startActionQueue(client), [client]);
  // Background/foreground awareness: no refetching while the app is hidden.
  useEffect(() => startAppStateSync(), []);

  useEffect(() => {
    // Blocking work only: tokens must be readable and the direction correct
    // before the first frame. Everything else runs after the UI is on screen.
    migrateLegacySecrets();
    ensureStartupDirection();
    // Icons are a font: load it before the first frame or every icon is blank.
    Font.loadAsync({
      ...ExpoMaterialCommunityIcons.font,
      Cairo_400Regular: require("../assets/fonts/Cairo_400Regular.ttf"),
      Cairo_500Medium: require("../assets/fonts/Cairo_500Medium.ttf"),
      Cairo_600SemiBold: require("../assets/fonts/Cairo_600SemiBold.ttf"),
      Cairo_700Bold: require("../assets/fonts/Cairo_700Bold.ttf"),
      Cairo_800ExtraBold: require("../assets/fonts/Cairo_800ExtraBold.ttf"),
      Cairo_900Black: require("../assets/fonts/Cairo_900Black.ttf"),
    })
      .catch(() => {})
      .finally(() => {
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (!launchDone) return;
    const task = InteractionManager.runAfterInteractions(() => {
      pruneCache();
      syncFavorites().catch(() => {});
      // Ask once per install; the settings screen handles manual re-enabling.
      registerForPush(false).catch(() => {});
    });
    return () => task.cancel();
  }, [launchDone]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.background, direction: isRTL ? "rtl" : "ltr" }}>
      <SafeAreaProvider>
        <QueryClientProvider client={client}>
          <PaperProvider
            theme={theme}
            settings={{ icon: (p) => <MaterialCommunityIcons name={p.name as string} size={p.size} color={p.color} /> }}
          >
            <ThemeProvider value={navigationTheme}>
            <ErrorBoundary>
              <NotificationDeepLinks />
              <SessionWatcher />
              <SessionBootstrap />
              <AuthCacheSync />
              <AndroidBack />
              {launchDone && <LocationBootstrap />}
              <ActiveOrderAlerts />
              <StatusBar style={isDark ? "light" : "dark"} />
              <AppStack background={theme.colors.background}>
                <Stack.Screen name="index" options={{ animation: "fade" }} />
                <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
                <Stack.Screen name="(auth)/login" />
                <Stack.Screen name="(auth)/register" />
                <Stack.Screen name="(auth)/forgot-password" />
                <Stack.Screen name="(auth)/verify" />
                <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
                <Stack.Screen name="categories" />
                <Stack.Screen name="restaurants" />
                <Stack.Screen name="store/[id]" />
                <Stack.Screen name="product/[id]" />
                <Stack.Screen name="cart" options={{ presentation: "card" }} />
                <Stack.Screen name="checkout" />
                <Stack.Screen name="payment" />
                <Stack.Screen name="order-success" options={{ animation: "fade" }} />
                <Stack.Screen name="order/[id]" />
                <Stack.Screen name="receipt/[id]" />
                <Stack.Screen name="favorites" />
                <Stack.Screen name="coupons" />
                <Stack.Screen name="addresses" />
                <Stack.Screen name="address-form" />
                <Stack.Screen name="notifications" />
                <Stack.Screen name="settings" />
                <Stack.Screen name="notification-settings" />
                <Stack.Screen name="support" />
                <Stack.Screen name="partner" />
                <Stack.Screen name="contact" />
                <Stack.Screen name="about" />
                <Stack.Screen name="privacy" />
                <Stack.Screen name="terms" />
                <Stack.Screen name="referral" />
                <Stack.Screen name="review/[id]" />
              </AppStack>
              {!launchDone && <LaunchSplash onFinished={finishLaunch} />}
              <LaunchAds videoDone={launchDone} />
            </ErrorBoundary>
            </ThemeProvider>
          </PaperProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Keeps a live stream open on the newest active order for the whole session so
 * status changes reach the device as OS notifications, even off-screen.
 */
function ActiveOrderAlerts() {
  useActiveOrderAlerts();
  return null;
}

/** Must live inside QueryClientProvider — it uses the query client. */
function NotificationDeepLinks() {
  useNotificationDeepLinks();
  return null;
}

/**
 * On cold start, validate a stored session once. A definitive rejection makes
 * SessionWatcher route to login immediately, instead of every screen showing
 * "الجلسة انتهت" while the splash thought the user was signed in.
 */
function SessionBootstrap() {
  useEffect(() => startSessionMaintenance({
    renew: renewSavedSession,
    isActive: () => AppState.currentState === "active",
    onActivity: (listener) => {
      const subscription = AppState.addEventListener("change", (state) => listener(state === "active"));
      return () => subscription.remove();
    },
    onReconnect: (listener) => {
      let wasOnline = false;
      return NetInfo.addEventListener((state) => {
        const online = Boolean(state.isConnected && state.isInternetReachable !== false);
        if (online && !wasOnline) listener();
        wasOnline = online;
      });
    },
  }), []);
  useEffect(() => {
    if (!auth.isAuthenticated) return;
    api("/auth/me", { retry: false }).catch(() => {
      /* network errors keep the session; a rejected refresh fires onSessionExpired */
    });
  }, []);
  return null;
}

/**
 * Whenever the customer signs in (or switches account) every cached screen —
 * profile, addresses, orders, wallet — is thrown away and fetched fresh, so
 * data from before login (empty / "سجّل دخولك") never sticks around.
 */
function AuthCacheSync() {
  const qc = useQueryClient();
  useEffect(() => {
    let recovering = false;
    const recover = async () => {
      if (!auth.isAuthenticated || recovering || AppState.currentState !== "active") return;
      recovering = true;
      try {
        if (await recoverPayments()) {
          for (const key of ["orders", "wallet", "plus"]) void qc.invalidateQueries({ queryKey: [key] });
        }
      } catch {
        // Offline payments remain available for the next foreground check.
      } finally {
        recovering = false;
      }
    };
    void recover();
    const resume = AppState.addEventListener("change", state => {
      if (state === "active") void recover();
    });
    const stopAccount = onAccountChange(() => { void qc.cancelQueries(); qc.clear(); });
    let wasAuthed = auth.isAuthenticated;
    const stopAuth = auth.subscribe(() => {
      const authed = auth.isAuthenticated;
      // A routine token renewal keeps the same signed-in state — don't refetch everything for it.
      const newLogin = authed && !wasAuthed;
      wasAuthed = authed;
      if (newLogin) void recover();
      if (newLogin) qc.resetQueries().catch(() => {});
      if (newLogin) registerForPush(false).catch(() => {});
      if (!authed) qc.removeQueries();
    });
    return () => { resume.remove(); stopAccount(); stopAuth(); };
  }, [qc]);
  return null;
}

/** Expired/missing session → clear cached data and go to login (no dead screens). */
function SessionWatcher() {
  const qc = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    let busy = false;
    return onSessionExpired(() => {
      if (busy) return;
      busy = true;
      qc.cancelQueries();
      qc.clear();
      router.replace({ pathname: "/(auth)/login", params: { expired: "1" } });
      setTimeout(() => (busy = false), 3000);
    });
  }, [qc, router]);
  return null;
}

/**
 * Android back button / swipe: go to the previous screen; from a tab other
 * than home go home; on home press twice to leave. Screens opened with
 * replace() have no history, so they fall back to home instead of closing.
 */
function AndroidBack() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (Platform.OS !== "android") return;
    let lastPress = 0;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const atRoot = ["/", "/home"].includes(pathname);
      if (!atRoot) {
        goBackSafely(router, pathname, cart.get().storeId);
        return true;
      }
      const now = Date.now();
      if (now - lastPress < 2000) return false;
      lastPress = now;
      ToastAndroid.show("اضغط رجوع مرة تانية للخروج", ToastAndroid.SHORT);
      return true;
    });
    return () => sub.remove();
  }, [router, pathname]);
  return null;
}

/**
 * Android 15+ draws the app behind the system navigation bar (edge-to-edge is
 * enforced at targetSdk 35+). Every screen gets bottom padding equal to the
 * bar height, except screens that already place their own bottom bar above it.
 */
const OWN_BOTTOM_INSET = new Set([
  "index",
  "onboarding",
  "(tabs)",
  "(auth)/login",
  "address-form",
  "partner",
  "group/[id]",
  "product/[id]",
  "receipt/[id]",
  "store/[id]",
]);

function AppStack({ background, children }: { background: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Stack
      screenOptions={({ route }) => ({
        headerShown: false,
        gestureEnabled: route.name !== "order-success",
        animation: "slide_from_right",
        freezeOnBlur: true,
        contentStyle: {
          backgroundColor: background,
          paddingBottom: OWN_BOTTOM_INSET.has(route.name) ? 0 : insets.bottom,
        },
      })}
    >
      {children}
    </Stack>
  );
}
