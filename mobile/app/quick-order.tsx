import { AppSnackbar } from "@/components/AppSnackbar";
import { api } from "@/lib/api";
import { CheckoutVerificationDialog } from "@/components/CheckoutVerificationDialog";
import { PhoneVerificationHint } from "@/components/ProfilePhoneVerification";
import { useCheckoutVerification } from "../../shared/use-checkout-verification";
import { VERIFICATION_COPY } from "../../shared/checkout-verification";
import { newPaymentRef } from "@/lib/checkout-total";
import { basketSignature, createOrderSubmitGuard } from "@/lib/order-submit";
import { useEffect, useMemo, useRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MaterialCommunityIcons } from "@/components/Icon";
import { BackButton } from "@/components/BackButton";
import { productPhoto } from "@/lib/pharmacy-images";
import { AppImage } from "@/components/AppImage";
import { addressesQuery, useSelectedAddress } from "@/lib/addresses";
import { cart, cartCount, cartSubtotal, useCart } from "@/lib/cart";
import { formatEGP } from "@/lib/format";
import { checkoutTotal } from "@/lib/checkout-total";
import { placeQuickOrder, quickOrderBlocker, quickQuote } from "@/lib/quick-order";
import { orderAvailabilityReason, requireFreshOrderQuote } from "../../shared/order-availability";
import { Button } from "react-native-paper";
import { ACCENT, BRAND, shadow } from "@/lib/theme";
import type { Order } from "@/lib/types";
import { orderTrackQuery } from "@/lib/queries";
import { dirIcon } from "@/lib/direction";

const GREEN = "#059669";

/**
 * طلب سريع — one screen, one tap. The customer reviews the basket, the
 * delivery address and the server total, then sends the order immediately
 * (cash on delivery). No payment-method, tip or notes steps.
 */
export default function QuickOrder() {
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const state = useCart();
  const completedStore = useRef<string | null>(null);
  useEffect(() => () => {
    if (completedStore.current) cart.clearStore(completedStore.current);
  }, []);
  const addresses = useQuery(addressesQuery());
  const { address } = useSelectedAddress(addresses.data);
  const [toast, setToast] = useState<string | null>(null);

  const verification = useCheckoutVerification(api, () => setToast(VERIFICATION_COPY.success));

  const subtotal = cartSubtotal(state);
  const count = cartCount(state);
  const hasPrescription = Boolean(state.prescription);

  const quote = useQuery({
    queryKey: ["quick-quote", state.storeId, address?._id, subtotal, state.lines],
    queryFn: () => {
      if (!state.storeId || !address) throw new Error("مفيش عنوان توصيل محفوظ — ضيف عنوان الأول");
      return quickQuote({ storeId: state.storeId, address, lines: state.lines });
    },
    enabled: Boolean(state.storeId && address?._id) && state.lines.length > 0,
    staleTime: 20_000,
    retry: 1,
  });

  const total = checkoutTotal({
    quoteTotal: quote.data?.total,
    subtotal: quote.data?.subtotal ?? subtotal,
    delivery: state.deliveryFee,
    discount: quote.data?.discount ?? 0,
    tip: 0,
  });
  const unavailable = quote.data?.unavailableItems ?? [];
  const eta = quote.data?.etaMinutes ?? (state.lines.length ? 25 + Math.min(20, state.lines.length * 3) : 0);

  const blocker =
    quickOrderBlocker({
      linesCount: state.lines.length,
      address,
      addressesLoaded: !addresses.isLoading || Boolean(addresses.data),
      hasPrescription,
    }) ?? orderAvailabilityReason({ required: true, fetching: quote.isFetching, verified: quote.isSuccess, error: quote.error }) ?? (unavailable.length ? "شيل الأصناف غير المتاحة من السلة علشان تكمل" : null);

  const submitGuard = useRef(createOrderSubmitGuard(newPaymentRef)).current;
  const place = useMutation({
    mutationFn: async () => {
      if (!submitGuard.tryLock()) throw new Error("طلبك بيتبعت دلوقتي…");
      try {
      if (blocker) throw new Error(blocker);
      await verification.ensure();
      if (!state.storeId || !address) throw new Error("مفيش عنوان توصيل محفوظ — ضيف عنوان الأول");
      await requireFreshOrderQuote(() => quote.refetch());
      return await placeQuickOrder({ storeId: state.storeId, address, lines: state.lines,
        idempotencyKey: submitGuard.keyFor(basketSignature(state.storeId, state.lines, address._id)) });
      } catch (e) { submitGuard.unlock(); throw e; }
    },
    onSuccess: (order: Order) => {
      submitGuard.reset();
      // Replace directly and retain the basket until the outgoing screen unmounts.
      completedStore.current = state.storeId;
      qc.setQueryData(orderTrackQuery(order._id).queryKey, order);
      router.replace({ pathname: "/order-success", params: { orderId: order._id, amount: String(total), method: "cash" } });
      void qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e: Error) => { if (!verification.handleError(e)) setToast(e.message || "تعذّر إرسال الطلب"); },
  });

  const missingAddress = !address && (addresses.data?.length ?? 0) === 0 && !addresses.isLoading;

  const addressLine = useMemo(() => {
    if (!address) return "";
    const zone = typeof address.zoneId === "object" ? address.zoneId.nameAr : "";
    return [address.label || "عنوان", zone, address.line1].filter(Boolean).join(" · ");
  }, [address]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <SafeAreaView edges={["top"]} style={styles.header}>
          <BackButton />
          <View style={{ flex: 1, alignItems: "flex-start" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.flashBadge}>
                <MaterialCommunityIcons name="lightning-bolt" size={16} color="#fff" />
              </View>
              <Text style={{ fontSize: 20, fontWeight: "900", color: c.onSurface }}>طلب سريع</Text>
            </View>
            <Text style={{ marginTop: 4, fontSize: 12, color: c.onSurfaceVariant, textAlign: "left" }}>
              {state.storeName ?? "المتجر"} · {count} صنف · كاش عند الاستلام
            </Text>
          </View>
        </SafeAreaView>

        <PhoneVerificationHint />

        {/* Items — editable quantities so the customer fixes the basket here */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.onSurface }]}>منتجاتك</Text>
          <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
            {state.lines.map((l, i) => (
              <View key={l.key} style={[styles.line, i > 0 && { borderTopWidth: 1, borderColor: c.outlineVariant }]}>
                <View style={[styles.thumb, { backgroundColor: c.surfaceVariant }]}>
                  <AppImage {...productPhoto({ name: l.name, image: l.image })} style={StyleSheet.absoluteFill} decorative />
                </View>
                <View style={{ flex: 1, alignItems: "flex-start" }}>
                  <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>{l.name}</Text>
                  <Text style={{ marginTop: 2, fontSize: 13, fontWeight: "900", color: BRAND }}>{formatEGP(l.price * l.quantity)}</Text>
                </View>
                <View style={[styles.qty, { backgroundColor: c.surfaceVariant }]}>
                  <Pressable onPress={() => cart.setQuantity(l.key, l.quantity + 1)} style={styles.qtyBtn} accessibilityLabel={`زيادة ${l.name}`}>
                    <MaterialCommunityIcons name="plus" size={16} color={BRAND} />
                  </Pressable>
                  <Text style={{ minWidth: 22, textAlign: "center", fontWeight: "900", color: c.onSurface }}>{l.quantity}</Text>
                  <Pressable onPress={() => cart.setQuantity(l.key, l.quantity - 1)} style={styles.qtyBtn} accessibilityLabel={`تقليل ${l.name}`}>
                    <MaterialCommunityIcons name={l.quantity === 1 ? "delete-outline" : "minus"} size={16} color={l.quantity === 1 ? c.error : c.onSurface} />
                  </Pressable>
                </View>
              </View>
            ))}
            {state.lines.length === 0 && (
              <Text style={{ padding: 20, textAlign: "center", color: c.onSurfaceVariant }}>السلة فاضية — ارجع للمتجر وضيف منتجات.</Text>
            )}
          </View>
        </View>

        {/* Address */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.onSurface }]}>عنوان التوصيل</Text>
          {missingAddress ? (
            <Pressable onPress={() => router.push("/address-form")} style={[styles.dashed, { borderColor: c.outlineVariant }]} accessibilityRole="button">
              <MaterialCommunityIcons name="map-marker-plus-outline" size={20} color={BRAND} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND }}>ضيف عنوان توصيل</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push("/addresses")}
              style={[styles.box, styles.row, { backgroundColor: c.surface, borderColor: c.outlineVariant, padding: 14 }]}
              accessibilityRole="button"
              accessibilityLabel="تغيير عنوان التوصيل"
            >
              <View style={styles.addrIcon}>
                <MaterialCommunityIcons name="map-marker" size={20} color={ACCENT} />
              </View>
              <View style={{ flex: 1, alignItems: "flex-start" }}>
                <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: "700", color: c.onSurface, textAlign: "left" }}>
                  {address ? addressLine : "جارِ تحميل عناوينك..."}
                </Text>
                <Text style={{ marginTop: 2, fontSize: 11, color: c.onSurfaceVariant }}>اضغط لتغيير العنوان</Text>
              </View>
              <MaterialCommunityIcons name={dirIcon("chevron-left")} size={20} color={c.onSurfaceVariant} />
            </Pressable>
          )}
        </View>

        {/* Summary */}
        <View style={styles.section}>
          {unavailable.length > 0 && (
            <View style={[styles.alert, { borderColor: c.error }]}>
              <MaterialCommunityIcons name="alert-circle-outline" size={16} color={c.error} />
              <Text style={{ flex: 1, fontSize: 12, color: c.error, textAlign: "left" }}>
                أصناف مش متاحة دلوقتي: {unavailable.map((u) => u.name ?? u.productId).join("، ")} — شيلها علشان تكمل.
              </Text>
            </View>
          )}
          <Text style={[styles.sectionTitle, { color: c.onSurface }]}>الملخّص</Text>
          <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.outlineVariant, padding: 16, gap: 10 }]}>
            <Row label="المجموع الفرعي" value={formatEGP(quote.data?.subtotal ?? subtotal)} />
            {(quote.data?.discount ?? 0) > 0 && <Row label="خصم العروض" value={`- ${formatEGP(quote.data!.discount!)}`} color={GREEN} />}
            <Row label="رسوم التوصيل" value={formatEGP(quote.data?.deliveryFee ?? state.deliveryFee)} />
            {(quote.data?.tax ?? quote.data?.vat ?? 0) > 0 && <Row label="الضريبة" value={formatEGP(quote.data!.tax ?? quote.data!.vat!)} />}
            <Row label="وقت التوصيل المتوقع" value={`${eta} دقيقة`} />
            <View style={{ height: 1, backgroundColor: c.outlineVariant, marginVertical: 2 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 17, fontWeight: "900", color: c.onSurface }}>الإجمالي (كاش)</Text>
              {quote.isFetching ? (
                <ActivityIndicator size="small" color={BRAND} />
              ) : (
                <Text style={{ fontSize: 17, fontWeight: "900", color: c.onSurface }}>{formatEGP(total)}</Text>
              )}
            </View>
          </View>
          <Text style={{ marginTop: 10, fontSize: 11, color: c.onSurfaceVariant, textAlign: "left", lineHeight: 18 }}>
            الطلب السريع بيتبعت فورًا بالدفع كاش عند الاستلام. لو عايز تدفع أونلاين أو تضيف كوبون أو ملاحظات، استخدم{" "}
            <Text onPress={() => router.replace("/checkout")} style={{ fontWeight: "800", color: BRAND }}>تنفيذ الطلب العادي</Text>.
          </Text>
        </View>
      </ScrollView>

      <SafeAreaView edges={["bottom"]} style={[styles.bottomBar, { backgroundColor: c.surface, borderTopColor: c.outlineVariant }]}>
        {!!blocker && (
          <View style={{ flexDirection: "row", gap: 6, justifyContent: "center", paddingTop: 8 }}>
            <MaterialCommunityIcons name="information-outline" size={14} color={c.onSurfaceVariant} />
            <Text style={{ fontSize: 12, color: c.onSurfaceVariant, flexShrink: 1, textAlign: "center" }}>{blocker}</Text>
          </View>
        )}
        <View style={{ padding: 12 }}>
          {quote.isError && <Button icon="refresh" onPress={() => { void quote.refetch(); }} disabled={quote.isFetching}>إعادة المحاولة</Button>}
          <Pressable
            onPress={() => (blocker ? setToast(blocker) : place.isPending || submitGuard.busy ? undefined : place.mutate())}
            disabled={place.isPending || Boolean(blocker)}
            style={[styles.cta, { opacity: place.isPending || blocker ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: place.isPending || !!blocker }}
          >
            {place.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="lightning-bolt" size={18} color="#fff" />
                <Text style={styles.ctaText}>أرسل الطلب فورًا</Text>
                <Text style={[styles.ctaText, { fontSize: 17 }]}>{formatEGP(total)}</Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>

      <CheckoutVerificationDialog flow={verification} />
      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>{toast}</AppSnackbar>
    </View>
  );
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={{ fontSize: 13, color: c.onSurfaceVariant }}>{label}</Text>
      <Text style={{ fontSize: 13, fontWeight: "700", color: color ?? c.onSurface }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  flashBadge: { width: 30, height: 30, borderRadius: 10, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center" },
  section: { paddingHorizontal: 16, marginTop: 20 },
  sectionTitle: { fontSize: 15, fontWeight: "900", marginBottom: 10, textAlign: "left" },
  box: { borderRadius: 18, borderWidth: 1, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
  thumb: { width: 48, height: 48, borderRadius: 12, overflow: "hidden" },
  qty: { flexDirection: "row", alignItems: "center", borderRadius: 999, padding: 2 },
  qtyBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  addrIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(245,158,11,0.14)", alignItems: "center", justifyContent: "center" },
  dashed: { borderWidth: 1.5, borderStyle: "dashed", borderRadius: 18, paddingVertical: 20, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  alert: { flexDirection: "row", gap: 8, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12, alignItems: "flex-start" },
  bottomBar: { borderTopWidth: 1, ...shadow.card },
  cta: { height: 52, borderRadius: 16, backgroundColor: BRAND, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaText: { color: "#fff", fontWeight: "900", fontSize: 15 },
});
