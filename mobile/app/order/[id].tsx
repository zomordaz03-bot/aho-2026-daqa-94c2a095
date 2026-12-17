import { AppSnackbar } from "@/components/AppSnackbar";
import { SafeModal } from "@/components/SafeModal";
import { orderMapPoints, mergeRiderPatch } from "@/lib/order-map-state";
import { orderPickupCode } from "@/lib/fulfillment";
import { UnavailableItemsCard } from "@/components/UnavailableItemsCard";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text as RNText, View, useWindowDimensions } from "react-native";
import {
  Banner,
  Button,
  Card,
  Divider,
  Portal,
  Text,
  useTheme,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Animated, { FadeIn } from "react-native-reanimated";
import { orderTrackQuery } from "@/lib/queries";
import { ordersRepo } from "@/lib/repository";
import { cacheOrder, getCachedOrder, savedAgo, useNetwork } from "@/lib/offline";
import { enqueueAction, removeAction, retryAction, useQueuedActions } from "@/lib/action-queue";
import { useOrderRealtime } from "@/lib/realtime";
import { estimateEta, useOrderStageAlerts } from "@/lib/live-order";
import { ORDER_STATUS_AR, formatDate, formatEGP } from "@/lib/format";
import { ErrorState, LoadingState } from "@/components/States";
import type { Address, Order, OrderStatus } from "@/lib/types";
import { ACCENT, BRAND, DANGER, shadow, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, BRAND_CONTAINER, BRAND_CONTAINER_ON, brandTint } from "@/lib/theme";
import { fetchDirections } from "@/lib/maps";
import { distanceKm, type LatLng } from "@/lib/tile-math";
import { TileMap, type MapMarker } from "@/components/TileMap";
import { BackButton } from "@/components/BackButton";
import { AppImage } from "@/components/AppImage";
import { FlashSale } from "@/components/FlashSale";
import { SectionTitle, StatusCard, UpdatesSheet } from "@/components/OrderTracking";
import { CANCEL_REASONS } from "@/lib/cancel-reasons";
import { AppDialog as Dialog } from "@/components/AppDialog";
import { dirIcon } from "@/lib/direction";

/** Delivery pipeline shown as a vertical timeline. */
const STEPS: { status: OrderStatus; icon: string }[] = [
  { status: "pending", icon: "clock-outline" },
  { status: "accepted", icon: "check-circle-outline" },
  { status: "preparing", icon: "chef-hat" },
  { status: "ready", icon: "package-variant-closed" },
  { status: "assigned", icon: "account-check-outline" },
  { status: "picked_up", icon: "bag-checked" },
  { status: "on_the_way", icon: "motorbike" },
  { status: "arrived", icon: "map-marker-check-outline" },
  { status: "delivered", icon: "home-check-outline" },
];

export default function OrderDetails() {
  const { id, confirmed } = useLocalSearchParams<{ id: string; confirmed?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const qc = useQueryClient();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [updatesOpen, setUpdatesOpen] = useState(false);

  const { online, wasOffline } = useNetwork();
  const cached = useMemo(() => getCachedOrder(String(id)), [id]);

  const base = orderTrackQuery(String(id));

  // Real-time first: WebSocket, then SSE. Polling only runs while no stream is
  // connected (backend without a stream endpoint, or a flaky network).
  const realtime = useOrderRealtime(String(id), (update) => {
    qc.setQueryData(base.queryKey, (prev) => (prev ? { ...prev, ...update, rider: mergeRiderPatch(prev.rider, update.rider) } : (update as never)));
  });

  const query = useQuery({
    ...base,
    // Last known state renders instantly (and keeps rendering while offline).
    placeholderData: cached?.order ?? qc.getQueryData<Order[]>(["orders"])?.find((item) => item._id === String(id)),
    networkMode: "offlineFirst",
    // Live pipeline: poll fast while the order is active, stop when it ends.
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      if (status === "delivered" || status === "cancelled") return false;
      return realtime.state === "live" ? false : status === "on_the_way" ? 10_000 : 20_000;
    },
    refetchIntervalInBackground: false,
  });

  const order = query.data ?? cached?.order;
  const etaMinutes = estimateEta(order);

  // Native notification on every status change, even outside the app.
  useOrderStageAlerts(String(id), order?.status, etaMinutes);

  // Mirror every fresh payload to disk for the next offline session.
  useEffect(() => {
    if (query.data) cacheOrder(query.data);
  }, [query.data]);

  // Pending offline cancellations for this order.
  const queued = useQueuedActions(String(id));
  const pendingCancel = queued.find((a) => a.kind === "cancel-order") ?? null;

  const cancel = useMutation({
    mutationFn: async () => {
      const body = { reason: reason ?? undefined };
      // Offline: park the cancellation and let the queue send it on reconnect.
      if (!online) {
        enqueueAction({
          kind: "cancel-order",
          orderId: String(id),
          path: `/customer/orders/${id}/cancel`,
          method: "POST",
          body,
        });
        return { queued: true } as const;
      }
      await ordersRepo.cancel(String(id), reason ?? undefined);
      return { queued: false } as const;

    },
    onSuccess: async (res) => {
      setCancelOpen(false);
      if (res.queued) {
        setToast("مفيش نت — طلب الإلغاء اتسجل وهيتبعت أول ما النت يرجع.");
        return;
      }
      setToast("تم إلغاء الطلب.");
      await qc.invalidateQueries({ queryKey: ["orders"] });
      await query.refetch();
    },
    onError: (e: Error) => setToast(e.message || "تعذّر إلغاء الطلب، حاول تاني."),
  });

  // Keep the orders list in sync whenever the tracked status advances.
  useEffect(() => {
    if (order?.status) qc.invalidateQueries({ queryKey: ["orders"] });
  }, [order?.status, qc]);

  if (!order) return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={["top"]}>
    <BackButton />
    {query.isLoading ? <LoadingState label="بنتابع طلبك..." /> : <ErrorState error={query.error} onRetry={() => query.refetch()} />}
  </SafeAreaView>;

  const cancelled = order.status === "cancelled";
  const canCancel = ["pending", "accepted", "preparing"].includes(order.status);
  const currentIndex = STEPS.findIndex((s) => s.status === order.status);
  const storeName = typeof order.storeId === "object" ? order.storeId.name : "متجر AHO";

  const storeObj = typeof order.storeId === "object" ? order.storeId : null;
  const storeId = typeof order.storeId === "object" ? order.storeId._id : order.storeId;
  const showMap = !cancelled && order.status !== "delivered";
  const orderNo = String((order as { orderNumber?: string }).orderNumber ?? order._id ?? "").slice(-10);
  const statusCard = (
    <StatusCard
      status={order.status}
      cancelled={cancelled}
      etaMinutes={etaMinutes}
      logo={storeObj?.logo}
      riderName={order.rider?.name}
      pickup={order.fulfillment === "pickup"}
      onOpenUpdates={() => setUpdatesOpen(true)}
      promisedAt={order.promisedAt}
      deliveredAt={order.deliveredAt}
    />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={["top"]}>
      {confirmed === "1" && (
        <Banner
          visible
          icon="check-decagram"
          style={{ backgroundColor: theme.colors.primaryContainer }}
        >
          تم استلام طلبك بنجاح — هنبدأ التحضير حالاً.
        </Banner>
      )}

      {!online && (
        <Banner visible icon="wifi-off" style={{ backgroundColor: theme.colors.errorContainer }}>
          {`مفيش نت دلوقتي — بنعرضلك آخر حالة محفوظة${
            cached ? ` (${savedAgo(cached.savedAt)})` : ""
          }. هنزامن تلقائي أول ما النت يرجع.`}
        </Banner>
      )}
      {online && wasOffline && (
        <Banner
          visible
          icon="cloud-sync-outline"
          style={{ backgroundColor: theme.colors.primaryContainer }}
        >
          رجع الاتصال — بنزامن حالة الطلب دلوقتي...
        </Banner>
      )}

      {queued.length > 0 && (
        <Banner
          visible
          icon={
            queued.some((a) => a.status === "failed") ? "alert-circle-outline" : "progress-clock"
          }
          style={{
            backgroundColor: queued.some((a) => a.status === "failed")
              ? theme.colors.errorContainer
              : theme.colors.secondaryContainer,
          }}
          actions={queued
            .filter((a) => a.status === "failed")
            .map((a) => ({ label: "إعادة المحاولة", onPress: () => retryAction(a.id, qc) }))}
        >
          {queued
            .map((a) => {
              const name = a.kind === "cancel-order" ? "إلغاء الطلب" : "تأكيد الدفع";
              return a.status === "failed"
                ? `${name}: فشل الإرسال — ${a.lastError ?? "حاول تاني"}`
                : `${name}: معلّقة — هتتبعت أول ما النت يرجع.`;
            })
            .join("\n")}
        </Banner>
      )}

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <View>
            <View style={[styles.hero, cancelled && { backgroundColor: "#B91C1C" }, order.status === "delivered" && { backgroundColor: theme.colors.primaryContainer }]}>
              <View style={styles.heroDeco} pointerEvents="none">
                {(["food", "cart-outline", "pill", "basket-outline", "silverware-fork-knife", "gift-outline"] as const).map((n, i) => (
                  <MaterialCommunityIcons key={n} name={n} size={46} color="rgba(255,255,255,0.12)" style={{ position: "absolute", top: (i % 3) * 52 + 8, left: (i * 67) % 340, transform: [{ rotate: `${i * 25 - 30}deg` }] }} />
                ))}
              </View>
              <BackButton color={order.status === "delivered" ? BRAND : "#fff"} />
            </View>
            <View style={{ paddingHorizontal: 16, marginTop: -84 }}>{statusCard}</View>
          </View>

        <View style={styles.content}>
          {order.fulfillment === "pickup" && !cancelled && order.status !== "delivered" && (
            <Card mode="outlined" style={[styles.card, { borderColor: brandTint(0.35) }]}>
              <Card.Content style={{ alignItems: "center", gap: 4 }}>
                <Text style={{ fontWeight: "700" }}>استلم بنفسك من الفرع</Text>
                <Text style={{ fontSize: 12, opacity: 0.7 }}>قول الكود ده للكاشير علشان تاخد طلبك</Text>
                <Text style={{ fontSize: 34, fontWeight: "900", letterSpacing: 8 }}>{orderPickupCode(order)}</Text>
              </Card.Content>
            </Card>
          )}

          {showMap && (
            <OrderMap
              rider={order.rider}
              address={order.address}
              store={storeLatLng(order.storeId)}
              route={order.route}
              etaMinutes={etaMinutes}
              live={online && realtime.state === "live"}
              online={online}
              pickup={order.fulfillment === "pickup"}
              status={order.status}
              active
              storeName={storeObj?.name}
              storeLogo={storeObj?.logo}
              orderId={order._id}
            />
          )}

          {!!order.rider?.name && (
            <View style={styles.riderRow}>
              <View style={styles.riderIcon}>
                <MaterialCommunityIcons name="moped" size={26} color={BRAND} />
              </View>
              <View style={{ flex: 1 }}>
                <RNText numberOfLines={1} style={{ fontSize: 20, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>{order.rider.name}</RNText>
                <RNText style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, textAlign: "left" }}>
                  {order.status === "delivered" ? "شكرًا إنك طلبت من AHO!" : "هيوصلّك طلبك النهارده!"}
                </RNText>
                {!!order.rider.phone && (
                  <RNText selectable style={{ fontSize: 14, fontWeight: "700", color: theme.colors.onSurface, textAlign: "left", writingDirection: "ltr" }}>{order.rider.phone}</RNText>
                )}
              </View>
              {!!order.rider.phone && (
                <Pressable onPress={() => Linking.openURL(`tel:${order.rider?.phone}`)} style={[styles.roundBtn, { borderColor: theme.colors.outlineVariant }]} accessibilityRole="button" accessibilityLabel="اتصل بالكابتن">
                  <MaterialCommunityIcons name="phone-outline" size={20} color={theme.colors.onSurface} />
                </Pressable>
              )}
              {order.fulfillment !== "pickup" && (
                <Pressable onPress={() => router.push(`/order-chat/${order._id}?with=rider`)} style={[styles.roundBtn, { borderColor: theme.colors.outlineVariant }]} accessibilityRole="button" accessibilityLabel="راسل الكابتن">
                  <MaterialCommunityIcons name="message-text-outline" size={20} color={theme.colors.onSurface} />
                </Pressable>
              )}
            </View>
          )}

          <Pressable onPress={() => router.push("/aho-plus")} style={styles.plusCard} accessibilityRole="button">
            <View style={{ flex: 1, gap: 6 }}>
              <RNText style={{ fontSize: 19, fontWeight: "900", color: BRAND_CONTAINER_ON, textAlign: "left" }}>وفّر أكتر مع AHO Plus</RNText>
              <RNText style={{ fontSize: 14, color: BRAND_CONTAINER_ON, textAlign: "left", lineHeight: 22 }}>توصيل مجاني وعروض حصرية على طلباتك الجاية</RNText>
              <RNText style={{ fontSize: 14, fontWeight: "800", color: BRAND, textDecorationLine: "underline", textAlign: "left" }}>اشترك دلوقتي!</RNText>
            </View>
            <View style={styles.plusBadge}>
              <MaterialCommunityIcons name="crown" size={34} color={ACCENT} />
              <RNText style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}>Plus</RNText>
            </View>
          </Pressable>

          {!!order.address && order.fulfillment !== "pickup" && (
            <View style={{ gap: 4 }}>
              <Text style={{ color: theme.colors.onSurfaceVariant, textAlign: "left" }}>{order.status === "delivered" ? "تم توصيل الطلب إلى" : "سيوصل الطلب إلى"}</Text>
              <RNText style={{ fontSize: 20, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>🏠 {order.address.label || "عنوان التوصيل"}</RNText>
              <Text style={{ color: theme.colors.onSurfaceVariant, textAlign: "left", lineHeight: 22 }}>
                {[order.address.line1, order.address.line2].filter(Boolean).join("، ")}
              </Text>
            </View>
          )}
        </View>

        {!!storeId && <FlashSale storeIds={[String(storeId)]} />}

        <View style={styles.content}>
          <View style={styles.storeRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.onSurfaceVariant, textAlign: "left" }}>طلبك من</Text>
              <RNText style={{ fontSize: 22, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>{storeName}</RNText>
            </View>
            <View style={styles.storeLogo}>
              {storeObj?.logo ? <AppImage uri={storeObj.logo} style={{ width: 60, height: 60 }} /> : <MaterialCommunityIcons name="storefront" size={28} color={BRAND} />}
            </View>
          </View>
          <Button mode="contained" icon="message-text-outline" onPress={() => router.push(`/order-chat/${order._id}`)}>
            محادثة المتجر
          </Button>
          <UnavailableItemsCard order={order} onResolved={() => { void qc.invalidateQueries({ queryKey: ["order", order._id] }); void qc.invalidateQueries({ queryKey: ["orders"] }); void qc.invalidateQueries({ queryKey: ["wallet"] }); }} />
          {order.items?.map((item, i) => (
            <View key={`${item.name}-${i}`} style={styles.itemRow}>
              <View style={[styles.qty, { backgroundColor: theme.colors.surfaceVariant }]}>
                <RNText style={{ fontWeight: "800", color: theme.colors.onSurface }}>{item.quantity}</RNText>
              </View>
              <Text style={{ flex: 1, fontSize: 15, textAlign: "left", textDecorationLine: item.availability === "removed" ? "line-through" : "none" }}>
                {item.availability === "replaced" && item.replacementName ? `${item.name} ← ${item.replacementName}` : item.name}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant }}>{formatEGP((Number(item.price) || 0) * (Number(item.quantity) || 0))}</Text>
            </View>
          ))}

          <SectionTitle>تفاصيل الدفع</SectionTitle>
          <PayRow label="المجموع الفرعي" value={formatEGP(order.subtotal)} />
          {!!order.discount && <PayRow label="خصم" value={`- ${formatEGP(order.discount)}`} highlight />}
          {order.fulfillment !== "pickup" && <PayRow label="رسوم التوصيل" value={formatEGP(order.deliveryFee)} />}
          {!!order.tip && <PayRow label="إكرامية الكابتن" value={formatEGP(order.tip)} />}
          <PayRow label="إجمالي المبلغ" value={formatEGP(order.total)} bold />
          {!!order.discount && (
            <View style={styles.saved}>
              <MaterialCommunityIcons name="piggy-bank-outline" size={22} color={ACCENT} />
              <RNText style={{ fontWeight: "800", color: ACCENT_CONTAINER_ON }}>لقد وفّرت {formatEGP(order.discount)} في الطلب ده</RNText>
            </View>
          )}

          <SectionTitle>الدعم</SectionTitle>
          <Text style={{ textAlign: "left", color: theme.colors.onSurfaceVariant }}>رقم الطلب #{orderNo}</Text>
          <LinkRow label="عرض إيصال الطلب" onPress={() => router.push(`/receipt/${order._id}`)} />
          <LinkRow label="مركز المساعدة" onPress={() => router.push("/support")} />
          {(order.paymentMethod === "card" || order.paymentMethod === "wallet") && !cancelled && (
            <LinkRow
              label="راجع حالة الدفع"
              onPress={() => { void query.refetch(); void qc.invalidateQueries({ queryKey: ["wallet"] }); }}
            />
          )}
          {order.status === "delivered" && <LinkRow label={order.fulfillment === "pickup" ? "قيّم الطلب" : "قيّم الطلب والكابتن"} onPress={() => router.push(`/review/${order._id}`)} />}
          {canCancel && (
            <LinkRow
              danger
              label={
                pendingCancel?.status === "pending"
                  ? "طلب الإلغاء معلّق — هيتبعت أول ما النت يرجع"
                  : online
                    ? "ألغِ الطلب"
                    : "ألغِ الطلب (هيتبعت لما النت يرجع)"
              }
              onPress={() => (pendingCancel?.status === "pending" ? undefined : setCancelOpen(true))}
            />
          )}
          {!!pendingCancel && pendingCancel.status === "pending" && (
            <Button mode="text" onPress={() => removeAction(pendingCancel.id)}>
              تراجع عن طلب الإلغاء المعلّق
            </Button>
          )}
          {!canCancel && !cancelled && order.status !== "delivered" && (
            <Text variant="bodySmall" style={{ textAlign: "center", color: theme.colors.onSurfaceVariant }}>
              {order.fulfillment === "pickup"
                ? "مش هينفع تلغي الطلب بعد ما المتجر جهّزه للاستلام — كلّم الدعم لو محتاج مساعدة."
                : ["picked_up", "on_the_way", "arrived"].includes(order.status)
                  ? "مش هينفع تلغي الطلب بعد ما الكابتن استلمه — كلّم الدعم لو محتاج مساعدة."
                  : "مش هينفع تلغي الطلب بعد ما المتجر جهّزه — كلّم الدعم لو محتاج مساعدة."}
            </Text>
          )}
        </View>
      </ScrollView>

      <Portal>
        <Dialog
          visible={cancelOpen}
          onDismiss={() => !cancel.isPending && setCancelOpen(false)}
          style={styles.dialog}
        >
          <View style={styles.dialogHead}>
            <View style={styles.dialogBadge}>
              <MaterialCommunityIcons name="alert-circle-outline" size={22} color={DANGER} />
            </View>
            <Text style={[styles.dialogTitle, { color: theme.colors.onSurface }]}>تأكيد إلغاء الطلب</Text>
            <Text style={[styles.dialogSub, { color: theme.colors.onSurfaceVariant }]}>
              {online
                ? "متأكد إنك عايز تلغي الطلب؟ الخطوة دي مش هينفع تتراجع فيها."
                : "مفيش نت دلوقتي — هنسجّل طلب الإلغاء ونبعته تلقائي أول ما الاتصال يرجع."}
            </Text>
          </View>

          <Dialog.Content style={styles.dialogBody}>
            <View style={styles.reasonsHead}>
              <Text style={[styles.reasonsLabel, { color: theme.colors.onSurfaceVariant }]}>سبب الإلغاء</Text>
              <Text style={[styles.reasonsHint, { color: theme.colors.onSurfaceVariant }]}>اختياري</Text>
            </View>
            <View style={styles.reasons}>
              {CANCEL_REASONS.map((r) => {
                const active = reason === r.label;
                return (
                  <Pressable
                    key={r.label}
                    onPress={() => setReason(active ? null : r.label)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.reasonRow,
                      active
                        ? styles.reasonRowActive
                        : { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface },
                    ]}
                  >
                    <View
                      style={[
                        styles.reasonIcon,
                        { backgroundColor: active ? brandTint(0.12) : theme.colors.surfaceVariant },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={r.icon}
                        size={17}
                        color={active ? BRAND : theme.colors.onSurfaceVariant}
                      />
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 14,
                        fontWeight: active ? "800" : "700",
                        color: active ? BRAND : theme.colors.onSurface,
                      }}
                    >
                      {r.label}
                    </Text>
                    <MaterialCommunityIcons
                      name={active ? "radiobox-marked" : "radiobox-blank"}
                      size={20}
                      color={active ? BRAND : theme.colors.outline}
                    />
                  </Pressable>
                );
              })}
            </View>
            {cancel.isError && (
              <Text variant="bodySmall" style={{ color: theme.colors.error, marginTop: 10 }}>
                {(cancel.error as Error)?.message || "تعذّر إلغاء الطلب."}
              </Text>
            )}
          </Dialog.Content>

          <Dialog.Actions style={styles.dialogActions}>
            <Button
              mode="contained"
              buttonColor={DANGER}
              textColor="#FFFFFF"
              loading={cancel.isPending}
              disabled={cancel.isPending}
              onPress={() => cancel.mutate()}
              style={styles.confirmBtn}
            >
              تأكيد الإلغاء
            </Button>
            <Button mode="text" disabled={cancel.isPending} onPress={() => setCancelOpen(false)}>
              تراجع
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <UpdatesSheet visible={updatesOpen} onClose={() => setUpdatesOpen(false)} status={order.status} storeName={storeName} createdAt={order.createdAt} pickup={order.fulfillment === "pickup"} />

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const STAGE_TEXT: Partial<Record<OrderStatus, string>> = {
  pending: "بانتظار تأكيد المتجر",
  accepted: "المتجر قبل طلبك",
  preparing: "المتجر بيجهز طلبك",
  ready: "طلبك جاهز وبانتظار الكابتن",
  assigned: "الكابتن رايح للمتجر",
  picked_up: "الكابتن استلم طلبك",
  on_the_way: "الكابتن في الطريق إليك",
  arrived: "الكابتن وصل! استعد للاستلام",
};

/** Blue countdown card like the website tracker: stage text, mm:ss and arrival time. */
function LiveHero({
  status,
  cancelled,
  etaMinutes,
  updatedAt,
  subtitle,
}: {
  status: OrderStatus;
  cancelled: boolean;
  etaMinutes: number | null | undefined;
  updatedAt: number;
  subtitle: string;
}) {
  const done = cancelled || status === "delivered";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [done]);
  const target = etaMinutes != null && !done ? updatedAt + etaMinutes * 60_000 : null;
  const remaining = target != null ? Math.max(0, Math.round((target - now) / 1000)) : null;
  const mm = remaining != null ? Math.floor(remaining / 60) : 0;
  const ss = remaining != null ? remaining % 60 : 0;
  const clock =
    target != null ? new Date(target).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <View style={[styles.hero, cancelled && { backgroundColor: "#B91C1C" }, status === "delivered" && { backgroundColor: "#047857" }, shadow.card]}>
      <RNText style={styles.heroStage}>
        {cancelled ? "الطلب ملغي" : status === "delivered" ? "تم توصيل طلبك 🎉" : (STAGE_TEXT[status] ?? ORDER_STATUS_AR[status] ?? "جاري متابعة طلبك")}
      </RNText>
      {!done && (
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 6 }}>
          {remaining != null && remaining > 0 ? (
            <RNText style={styles.heroTime} accessibilityLiveRegion="polite">
              {String(mm).padStart(2, "0")}
              <RNText style={{ fontSize: 24, opacity: 0.8 }}>:{String(ss).padStart(2, "0")}</RNText>
            </RNText>
          ) : (
            <RNText style={[styles.heroTime, { fontSize: 24 }]}>على وصول</RNText>
          )}
          {!!clock && <RNText style={styles.heroSmall}>الوصول حوالي {clock}</RNText>}
        </View>
      )}
      <RNText style={[styles.heroSmall, { marginTop: 8 }]}>{subtitle}</RNText>
    </View>
  );
}

/** Height of the bottom sheet on the full-screen map (framing keeps the order above it). */
const SHEET_H = 210;

function OrderMap({
  rider,
  address,
  store,
  route,
  etaMinutes,
  live,
  online,
  pickup,
  status,
  active,
  storeName,
  storeLogo,
  orderId,
}: {
  storeName?: string;
  storeLogo?: string;
  orderId?: string;
  rider?: { name?: string; phone?: string; lat?: number; lng?: number };
  address?: Address;
  store?: { lat?: number; lng?: number } | null;
  route?: { lat: number; lng: number }[];
  etaMinutes?: number | null;
  live: boolean;
  online: boolean;
  pickup: boolean;
  status: OrderStatus;
  active: boolean;
}) {
  const safeTop = useSafeAreaInsets().top;
  const theme = useTheme();
  const router = useRouter();
  const { height: winH } = useWindowDimensions();

  const points = orderMapPoints({ pickup, address, store, rider });
  const destination = points.destination;
  const riderPoint = points.rider;
  const storePoint = points.store;
  const shownRider = useGlide(riderPoint);
  const [full, setFull] = useState(false);
  const hasServerRoute = !pickup && Boolean(route && route.length > 1);
  const [mapboxRoute, setMapboxRoute] = useState<LatLng[] | null>(null);
  const [mapboxEta, setMapboxEta] = useState<number | null>(null);

  // Courier → home if moving, otherwise store → home, via the AHO maps proxy.
  const from = riderPoint ?? storePoint;
  useEffect(() => {
    if (pickup || hasServerRoute || !from || !destination || !online) {
      setMapboxRoute(null);
      setMapboxEta(null);
      return;
    }
    const controller = new AbortController();
    fetchDirections(from, destination, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setMapboxRoute(res?.route ?? null);
      setMapboxEta(res?.etaMinutes ?? null);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, online, hasServerRoute, from?.lat, from?.lng, destination?.lat, destination?.lng]);

  const path = useMemo<LatLng[] | null>(() => {
    if (pickup) return null;
    if (route && route.length > 1) return route;
    if (mapboxRoute && mapboxRoute.length > 1) return mapboxRoute;
    return from && destination ? [from, destination] : null;
  }, [pickup, route, mapboxRoute, from, destination]);

  const straightLine = !hasServerRoute && !(mapboxRoute && mapboxRoute.length > 1);
  const shownEta = etaMinutes ?? mapboxEta;
  const km = from && destination ? distanceKm(from, destination) : null;

  const markers: MapMarker[] = [];
  if (destination) markers.push({ id: "home", coord: destination, color: ACCENT, icon: "home", variant: "pin", label: address?.label?.trim() || "موقعك" });
  if (storePoint) markers.push({ id: "store", coord: storePoint, color: BRAND, icon: "storefront", variant: "pin", image: storeLogo, label: storeName });
  if (shownRider) markers.push({ id: "rider", coord: shownRider, color: ACCENT, icon: "motorbike", variant: "rider", label: rider?.name });

  const hint = pickup
    ? "استلام من الفرع — مفيش مندوب توصيل للطلب ده."
    : !online
      ? "الاتصال مقطوع — ده آخر موقع وصلنا من المندوب."
      : riderPoint
        ? live ? "موقع المندوب بيتحدث مباشرة." : "بنجدد موقع المندوب تلقائيًا."
        : status === "ready"
          ? "الطلب جاهز ومستني الكابتن يستلمه."
          : "في انتظار مشاركة موقع المندوب."
  const fitPoints = [destination, storePoint, riderPoint].filter((point): point is LatLng => point !== null);
  const center = riderPoint ?? storePoint ?? destination;
  if (!center) return (
    <View style={[styles.mapWaiting, { backgroundColor: theme.colors.surfaceVariant }]}>
      <MaterialCommunityIcons name="map-marker-outline" size={28} color={BRAND} />
      <Text style={{ textAlign: "center", color: theme.colors.onSurfaceVariant }}>
        {pickup ? "موقع الفرع مش متاح من المتجر حاليًا." : "في انتظار مشاركة موقع المندوب."}
      </Text>
    </View>
  );

  return (
    <Card mode="outlined" style={[styles.card, { overflow: "hidden", borderRadius: 8 }]}>
      <View style={styles.mapHeading}>
        <MaterialCommunityIcons name={pickup ? "storefront-outline" : "motorbike"} size={22} color={BRAND} />
        <Text style={{ flex: 1, fontWeight: "800", color: theme.colors.onSurface }}>{pickup ? "موقع الاستلام" : "متابعة المندوب"}</Text>
      </View>
      <View>
        <TileMap
          height={300}
          markers={markers}
          path={path}
          dashed={straightLine}
          fit={fitPoints}
          center={center}
          dark={theme.dark}
          onPress={() => setFull(true)}
        />
        {riderPoint && live && (
          <View style={styles.livePill} pointerEvents="none">
            <View style={styles.liveDot} />
            <RNText style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>تتبع مباشر</RNText>
          </View>
        )}
        <Pressable onPress={() => setFull(true)} style={styles.expandBtn} accessibilityRole="button" accessibilityLabel="تكبير الخريطة">
          <MaterialCommunityIcons name="arrow-expand" size={20} color={BRAND} />
        </Pressable>
      </View>
      <SafeModal visible={full} animationType="slide" onRequestClose={() => setFull(false)}>
        <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
          {/* Full-screen live map: drag, pinch or double-tap to zoom; the target button brings the order back into view. */}
          <TileMap
            height={winH}
            markers={markers}
            path={path}
            dashed={straightLine}
            fit={fitPoints}
            center={center}
            dark={theme.dark}
            pannable
            showRecenter
            bottomInset={SHEET_H}
          />
          <Pressable onPress={() => setFull(false)} style={[styles.fullClose, { top: 12 + safeTop }]} accessibilityRole="button" accessibilityLabel="إغلاق الخريطة">
            <MaterialCommunityIcons name="close" size={24} color="#111827" />
          </Pressable>
          {riderPoint && live && (
            <View style={[styles.livePill, { top: 20 + safeTop, left: 16 }]} pointerEvents="none">
              <View style={styles.liveDot} />
              <RNText style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>تتبع مباشر</RNText>
            </View>
          )}
          <SafeAreaView edges={["bottom"]} style={[styles.fullSheet, { backgroundColor: theme.colors.surface }]}>
            <View style={styles.sheetGrip} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={styles.sheetLogo}>
                {storeLogo ? <AppImage uri={storeLogo} style={{ width: 48, height: 48 }} /> : <MaterialCommunityIcons name="storefront" size={24} color={BRAND} />}
              </View>
              <View style={{ flex: 1 }}>
                <RNText style={{ fontSize: 20, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>
                  {shownEta != null ? `يوصل خلال ~${shownEta} دقيقة` : riderPoint ? "الكابتن في الطريق" : "متابعة الطلب"}
                </RNText>
                <RNText numberOfLines={2} style={{ color: theme.colors.onSurfaceVariant, textAlign: "left", marginTop: 2 }}>
                  {km != null ? `${km.toFixed(1)} كم منك · ${hint}` : hint}
                </RNText>
              </View>
            </View>
            {!!rider?.name && (
              <View style={[styles.sheetRider, { borderTopColor: theme.colors.outlineVariant }]}>
                <View style={styles.sheetRiderIcon}><MaterialCommunityIcons name="motorbike" size={22} color={ACCENT} /></View>
                <RNText numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>{rider.name}</RNText>
                {!!orderId && (
                  <Pressable onPress={() => { setFull(false); router.push(`/order-chat/${orderId}?with=rider`); }} style={[styles.sheetAction, { borderColor: theme.colors.outlineVariant }]} accessibilityRole="button" accessibilityLabel="راسل الكابتن">
                    <MaterialCommunityIcons name="message-outline" size={20} color={theme.colors.onSurface} />
                  </Pressable>
                )}
                {!!rider.phone && (
                  <Pressable onPress={() => Linking.openURL(`tel:${rider.phone}`)} style={[styles.sheetAction, { borderColor: theme.colors.outlineVariant }]} accessibilityRole="button" accessibilityLabel="اتصل بالكابتن">
                    <MaterialCommunityIcons name="phone-outline" size={20} color={theme.colors.onSurface} />
                  </Pressable>
                )}
              </View>
            )}
          </SafeAreaView>
        </View>
      </SafeModal>

      {active && !pickup && (shownEta != null || riderPoint) && (
        <View style={[styles.etaBar, { backgroundColor: theme.colors.primaryContainer }]}>
          <MaterialCommunityIcons
            name={live ? "access-point" : "clock-outline"}
            size={16}
            color={theme.colors.onPrimaryContainer}
          />
          <Text style={{ fontWeight: "800", color: theme.colors.onPrimaryContainer }}>
            {shownEta != null ? `الوصول خلال ~${shownEta} دقيقة` : "الكابتن في الطريق"}
            {km != null ? ` · ${km.toFixed(1)} كم` : ""}
          </Text>
          {live && (
            <Text
              variant="bodySmall"
              style={{ marginStart: "auto", color: theme.colors.onPrimaryContainer }}
            >
              مباشر
            </Text>
          )}
        </View>
      )}

      <Card.Content style={{ paddingVertical: 10 }}>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {hint}
        </Text>
      </Card.Content>
    </Card>
  );
}

/**
 * Glides the captain's marker between GPS updates (like ride-hailing apps)
 * instead of jumping every few seconds.
 */
function useGlide(target: LatLng | null): LatLng | null {
  const [pos, setPos] = useState<LatLng | null>(target);
  const cur = useRef<LatLng | null>(target);
  useEffect(() => {
    if (!target) {
      cur.current = null;
      setPos(null);
      return;
    }
    const from = cur.current;
    if (!from || distanceKm(from, target) > 3) {
      cur.current = target;
      setPos(target);
      return;
    }
    const start = Date.now();
    const DUR = 2000;
    let raf = 0;
    let last = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / DUR);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const p = { lat: from.lat + (target.lat - from.lat) * e, lng: from.lng + (target.lng - from.lng) * e };
      cur.current = p;
      if (t === 1 || Date.now() - last > 50) {
        last = Date.now();
        setPos(p);
      }
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target?.lat, target?.lng]);
  return pos;
}

function PayRow({ label, value, bold, highlight }: { label: string; value: string; bold?: boolean; highlight?: boolean }) {
  const c = useTheme().colors;
  const t = { fontSize: bold ? 18 : 15, fontWeight: bold ? ("900" as const) : ("500" as const), color: c.onSurface };
  const hl = highlight ? { backgroundColor: ACCENT_CONTAINER, paddingHorizontal: 4, borderRadius: 4 } : null;
  return (
    <View style={styles.row}>
      <RNText style={[t, hl, { textAlign: "left" }]}>{label}</RNText>
      <View style={{ flex: 1 }} />
      <RNText style={[t, hl]}>{value}</RNText>
    </View>
  );
}

function LinkRow({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.linkRow, { borderBottomColor: c.outlineVariant }]}>
      <RNText style={{ flex: 1, fontSize: 16, fontWeight: "700", color: danger ? c.error : c.onSurface, textAlign: "left" }}>{label}</RNText>
      <MaterialCommunityIcons name={dirIcon("chevron-left")} size={24} color={c.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mapHeading: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14 },
  mapWaiting: { minHeight: 120, padding: 20, gap: 12, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  livePill: { position: "absolute", top: 10, left: 10, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(15,23,42,0.75)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#22C55E" },
  expandBtn: { position: "absolute", bottom: 10, right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", elevation: 3 },
  fullSheet: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, borderTopLeftRadius: 24, borderTopRightRadius: 24, elevation: 12, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -2 } },
  fullClose: { position: "absolute", right: 16, width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", elevation: 4, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  sheetGrip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#d1d5db", marginBottom: 14 },
  sheetLogo: { width: 52, height: 52, borderRadius: 14, overflow: "hidden", backgroundColor: brandTint(0.08), alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#e5e7eb" },
  sheetRider: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, paddingTop: 14, borderTopWidth: 1 },
  sheetRiderIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFF4E8", alignItems: "center", justifyContent: "center" },
  sheetAction: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  callBtn: { marginTop: 14, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: BRAND, borderRadius: 14, height: 48 },
  closeAbs: { position: "absolute", top: 8, start: 8, backgroundColor: "#fff", borderRadius: 24 },
  heroDeco: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  riderRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  roundBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  plusCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: BRAND_CONTAINER, borderRadius: 18, padding: 18 },
  plusBadge: { width: 84, height: 84, borderRadius: 42, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  storeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  storeLogo: { width: 60, height: 60, borderRadius: 14, overflow: "hidden", backgroundColor: brandTint(0.08), alignItems: "center", justifyContent: "center" },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  qty: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  saved: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: ACCENT_CONTAINER, borderRadius: 14, padding: 14 },
  linkRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, borderBottomWidth: 1 },
  brandHeader: { backgroundColor: BRAND, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  hero: { backgroundColor: BRAND, height: 210, paddingHorizontal: 8, paddingTop: 8, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden" },
  heroStage: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontWeight: "700", textAlign: "left" },
  heroTime: { color: "#fff", fontSize: 40, fontWeight: "900", writingDirection: "ltr" },
  heroSmall: { color: "rgba(255,255,255,0.9)", fontSize: 11, textAlign: "left" },
  riderCard: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, padding: 10 },
  riderIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: brandTint(0.1), alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 14 },
  card: { borderRadius: 16 },
  map: { width: "100%", height: 210 },
  etaBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  step: { flexDirection: "row", gap: 12 },
  stepIconCol: { alignItems: "center", width: 32 },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  line: { width: 2, flex: 1, minHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  dialog: { borderRadius: 24, maxWidth: 440, overflow: "hidden" },
  dialogHead: { alignItems: "center", gap: 6, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 14 },
  dialogBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(220,38,38,0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  dialogTitle: { fontSize: 18, fontWeight: "900", textAlign: "center" },
  dialogSub: { fontSize: 13, lineHeight: 21, textAlign: "center" },
  dialogBody: { paddingHorizontal: 18, paddingTop: 0, paddingBottom: 2 },
  reasonsHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    marginBottom: 10,
  },
  reasonsLabel: { fontSize: 12, fontWeight: "800" },
  reasonsHint: { fontSize: 11, fontWeight: "700", opacity: 0.75 },
  reasons: { gap: 8 },
  reasonRow: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reasonRowActive: { borderColor: BRAND, backgroundColor: brandTint(0.06) },
  reasonIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  dialogActions: {
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 2,
  },
  confirmBtn: { height: 48, borderRadius: 14 },
});

/** True when the object carries real numeric coordinates (null/""/NaN rejected). */
function okPoint(p?: { lat?: unknown; lng?: unknown } | null): boolean {
  const ok = (v: unknown) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  return Boolean(p && ok(p.lat) && ok(p.lng));
}

/** Store pin: accepts flat lat/lng or the server's GeoJSON `location.coordinates` ([lng, lat]). */
function storeLatLng(s: unknown): { lat?: number; lng?: number } | null {
  if (!s || typeof s !== "object") return null;
  const o = s as { lat?: number; lng?: number; location?: { coordinates?: unknown[] } };
  if (okPoint(o)) return { lat: Number(o.lat), lng: Number(o.lng) };
  const c = o.location?.coordinates;
  if (Array.isArray(c) && c.length >= 2) return { lng: Number(c[0]), lat: Number(c[1]) };
  return null;
}
