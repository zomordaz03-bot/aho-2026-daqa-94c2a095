import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import * as Linking from "expo-linking";
import { useRootNavigationState, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { KEYS, storage } from "./storage";
import { auth } from "./api";
import { applyDirection } from "./prefs";
import { notificationsApi } from "./notifications-api";
import { createLogger } from "./logger";

const log = createLogger("deep-links");

/**
 * Notification payload contract agreed with the backend.
 * `data.type` decides the destination; ids are always strings.
 */
export type PushData = {
  type?:
    | "order"
    | "order_confirmation"
    | "order_status"
    | "order_chat"
    | "wallet"
    | "transaction"
    | "promo"
    | "offer"
    | "coupon"
    | "store"
    | "product"
    | "review"
    | "referral"
    | "support"
    | "system"
    | "notification";
  orderId?: string;
  transactionId?: string;
  storeId?: string;
  productId?: string;
  notificationId?: string;
  url?: string;
};

const PENDING_KEY = "push.pendingRoute";
const PENDING_NOTIFICATION_KEY = "push.pendingNotificationId";
const PENDING_AT_KEY = "push.pendingAt";
/** Notification ids already acted on — survives restarts so a cold start never replays an old tap. */
const HANDLED_KEY = "push.handledIds";
/** A queued route older than this is stale (e.g. left over from a past session). */
const PENDING_TTL_MS = 2 * 60_000;

function wasHandled(id: string) {
  try {
    const list = JSON.parse(storage.getString(HANDLED_KEY) ?? "[]") as string[];
    return list.includes(id);
  } catch {
    return false;
  }
}

function markHandled(id: string) {
  try {
    const list = JSON.parse(storage.getString(HANDLED_KEY) ?? "[]") as string[];
    storage.set(HANDLED_KEY, JSON.stringify([id, ...list.filter((x) => x !== id)].slice(0, 50)));
  } catch {
    storage.set(HANDLED_KEY, JSON.stringify([id]));
  }
}

/** Routes that require a session — deep link is held until the user logs in. */
const PROTECTED = [
  "/order-chat/",
  "/order/",
  "/(tabs)/orders",
  "/(tabs)/wallet",
  "/notifications",
  "/notification-settings",
  "/favorites",
  "/coupons",
  "/referral",
  "/review/",
  "/addresses",
  "/checkout",
  "/receipt/",
  "/(tabs)/profile",
];

export function isProtectedRoute(path: string) {
  return PROTECTED.some((p) => path === p || path.startsWith(p));
}

/** Maps a push payload to an in-app route. Returns null when unroutable. */
export function routeForPush(data: PushData | undefined | null): string | null {
  if (!data) return null;
  if (typeof data.url === "string" && data.url.startsWith("/")) return data.url;
  if (typeof data.url === "string" && data.url.includes("://")) {
    const parsed = parseUrlToRoute(data.url);
    if (parsed) return parsed;
  }
  switch (data.type) {
    case "order_chat":
      return data.orderId && /^[A-Za-z0-9_-]{1,64}$/.test(data.orderId) ? `/order-chat/${data.orderId}` : "/(tabs)/orders";
    case "order":
    case "order_status":
      return data.orderId ? `/order/${data.orderId}` : "/(tabs)/orders";
    case "order_confirmation":
      return data.orderId ? `/order/${data.orderId}?confirmed=1` : "/(tabs)/orders";
    case "wallet":
    case "transaction":
      return "/(tabs)/wallet";
    case "coupon":
      return "/coupons";
    case "referral":
      return "/referral";
    case "review":
      return data.orderId ? `/review/${data.orderId}` : "/(tabs)/orders";
    case "support":
      return "/contact";
    case "store":
      return data.storeId ? `/store/${data.storeId}` : "/(tabs)/home";
    case "product":
      return data.productId
        ? `/product/${data.productId}${data.storeId ? `?storeId=${data.storeId}` : ""}`
        : "/(tabs)/home";
    case "promo":
    case "offer":
      if (data.storeId) return `/store/${data.storeId}`;
      return "/(tabs)/home";
    // Generic/system messages have no specific destination → the inbox.
    case "system":
    case "notification":
      return "/notifications";
    default:
      if (data.orderId) return `/order/${data.orderId}`;
      if (data.storeId) return `/store/${data.storeId}`;
      // Unknown payloads just open the app normally (home), never an inbox.
      return null;
  }
}

/** `aho://order/123?x=1` or `https://aho.app/order/123` → `/order/123?x=1`. */
export function parseUrlToRoute(url: string): string | null {
  try {
    const { path, queryParams } = Linking.parse(url);
    if (!path) return null;
    const entries = Object.entries(queryParams ?? {}).map(([k, v]) => [k, String(v)]);
    const query = new URLSearchParams(entries as [string, string][]).toString();
    return `/${path.replace(/^\//, "")}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

/** Stores a route that arrived before navigation was mounted (cold start). */
export function queuePushRoute(path: string, notificationId?: string) {
  storage.set(PENDING_KEY, path);
  storage.set(PENDING_AT_KEY, Date.now());
  if (notificationId) storage.set(PENDING_NOTIFICATION_KEY, notificationId);
}

export function takePushRoute(): { path: string; notificationId?: string } | null {
  const path = storage.getString(PENDING_KEY) ?? null;
  if (!path) return null;
  const notificationId = storage.getString(PENDING_NOTIFICATION_KEY) ?? undefined;
  storage.delete(PENDING_KEY);
  storage.delete(PENDING_NOTIFICATION_KEY);
  storage.delete(PENDING_AT_KEY);
  return { path, notificationId };
}

export function peekPushRoute(): string | null {
  const path = storage.getString(PENDING_KEY) ?? null;
  if (!path) return null;
  const at = storage.getNumber(PENDING_AT_KEY) ?? 0;
  if (Date.now() - at > PENDING_TTL_MS) {
    storage.delete(PENDING_KEY);
    storage.delete(PENDING_NOTIFICATION_KEY);
    storage.delete(PENDING_AT_KEY);
    return null;
  }
  return path;
}

/**
 * Wires notification taps to navigation for every launch state:
 *  - app killed and opened *by* the notification (cold start)
 *  - app in background/foreground when the notification is tapped
 * Routes that arrive before the navigator mounts are queued in MMKV and
 * replayed as soon as the root navigation state is ready. Protected targets
 * are parked behind the login screen and resumed after a successful sign-in.
 */
export function useNotificationDeepLinks() {
  const router = useRouter();
  const qc = useQueryClient();
  const navState = useRootNavigationState();
  const navReady = Boolean(navState?.key);
  const handled = useRef<Set<string>>(new Set());

  // Collect taps at any time — even before the navigator exists.
  useEffect(() => {
    let cancelled = false;

    const collect = (response: Notifications.NotificationResponse | null) => {
      if (!response || cancelled) return;
      const id = response.notification.request.identifier;
      if (handled.current.has(id) || wasHandled(id)) return;
      handled.current.add(id);
      markHandled(id);
      const data = response.notification.request.content.data as PushData | undefined;
      const path = routeForPush(data);
      if (!path) return;
      queuePushRoute(path, data?.notificationId);
    };

    // Cold start: the notification that launched the app.
    Notifications.getLastNotificationResponseAsync()
      .then(collect)
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(collect);

    // Universal / deep links (aho://order/123, https://…/order/123).
    const fromUrl = (url: string | null) => {
      if (!url) return;
      const path = parseUrlToRoute(url);
      // Ignore the bare app link / dev-client URLs: only real destinations count.
      // The Apple sign-in return carries a one-time token: expo-router opens it once and it is never stored.
      if (!path || path === "/" || path.startsWith("/--") || path.startsWith("/expo-development-client") || path.startsWith("/apple-auth")) return;
      queuePushRoute(path);
    };
    Linking.getInitialURL()
      .then(fromUrl)
      .catch(() => {});
    const linkSub = Linking.addEventListener("url", (e) => fromUrl(e.url));

    return () => {
      cancelled = true;
      sub.remove();
      linkSub.remove();
    };
  }, []);

  // Drain the queue once navigation is ready (and again on resume/login).
  useEffect(() => {
    if (!navReady) return;

    const drain = () => {
      const pending = peekPushRoute();
      if (!pending) return;

      // Unauthenticated + protected target → keep it queued, park at login.
      if (isProtectedRoute(pending) && !auth.isAuthenticated) {
        router.push({ pathname: "/(auth)/login", params: { redirect: pending } } as never);
        return;
      }

      const taken = takePushRoute();
      if (!taken) return;

      // The layout direction must match the saved language *before* the
      // target screen mounts, otherwise a cold-start deep link renders LTR.
      applyDirection();

      // Preserve navigation state: a cold start has no history, so seed the
      // tabs root first — the back gesture then lands inside the app, not out.
      const isTabRoute = taken.path.startsWith("/(tabs)");
      if (!router.canGoBack() && !isTabRoute) {
        router.replace("/(tabs)/home");
      }
      if (isTabRoute) router.replace(taken.path as never);
      else router.push(taken.path as never);

      if (taken.notificationId) {
        notificationsApi
          .markRead(taken.notificationId)
          .then(() => qc.invalidateQueries({ queryKey: ["notifications"] }))
          .catch((e) => log.warn("deep-link.markRead failed", e));
      }
    };

    drain();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setTimeout(drain, 120);
    });
    return () => sub.remove();
  }, [navReady, router, qc]);
}
