import { AppSnackbar } from "@/components/AppSnackbar";
import { SafeModal } from "@/components/SafeModal";
import { CheckoutVerificationDialog } from "@/components/CheckoutVerificationDialog";
import { PhoneVerificationHint } from "@/components/ProfilePhoneVerification";
import { useCheckoutVerification } from "../../shared/use-checkout-verification";
import { VERIFICATION_COPY } from "../../shared/checkout-verification";
import { orderAttempt, createOrderSubmitGuard } from "@/lib/order-submit";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { BackButton } from "@/components/BackButton";
import { addressesQuery, useSelectedAddress } from "@/lib/addresses";
import { walletQuery } from "@/lib/queries";
import { cart, cartCount, cartSubtotal, useCart } from "@/lib/cart";
import { api } from "@/lib/api";
import { PrescriptionScan } from "@/components/PrescriptionScan";
import { prescriptionRequestOnly, prescriptionOrderFields } from "@/lib/prescription-attachment";
import { orderQuoteQuery } from "@/lib/order-quote";
import { orderAvailabilityReason, requireFreshOrderQuote } from "../../shared/order-availability";
import { formatEGP } from "@/lib/format";
import { checkoutTotal, newPaymentRef } from "@/lib/checkout-total";
import { needsDeliveryAddress, orderPickupCode, pickupReadyMinutes, type Fulfillment } from "@/lib/fulfillment";
import { orderTrackQuery, storeQuery } from "@/lib/queries";
import { Skeleton } from "@/components/States";
import { LastLook } from "@/components/LastLook";
import { BigTitle, FeesSheet, PageHeader, SavedStrip } from "@/components/CheckoutUI";
import { TERMS_URL } from "@/lib/legal";
import { ACCENT, BRAND, shadow, brandTint } from "@/lib/theme";
import { ACCENT_ON } from "@/lib/brand-colors";
import type { Order } from "@/lib/types";
import { dirIcon } from "@/lib/direction";

// Same sections and order as the website checkout: brand header, address,
// items recap, payment method, notes, tip, summary and the confirm button.
type PaymentMethod = "cash" | "wallet" | "card";
const GREEN = "#059669";

export default function Checkout() {
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ code?: string; discount?: string }>();

  const state = useCart();
  const completedStore = useRef<string | null>(null);
  // Clear only after replacement unmounts this screen, never during its exit.
  useEffect(() => () => {
    if (completedStore.current) cart.clearStore(completedStore.current);
  }, []);
  const addresses = useQuery(addressesQuery());
  const wallet = useQuery(walletQuery());
  const { address, select } = useSelectedAddress(addresses.data);

  const [mode, setMode] = useState<Fulfillment>("delivery");
  const storeQ = useQuery({ ...storeQuery(state.storeId ?? ""), enabled: Boolean(state.storeId) });
  const store = storeQ.data?.store;
  // The server only accepts pickup from branches that switched it on.
  const pickupAllowed = store?.pickupEnabled !== false;
  const isPickup = mode === "pickup" && pickupAllowed;
  const needsAddress = needsDeliveryAddress(isPickup);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const verification = useCheckoutVerification(api, () => setToast(VERIFICATION_COPY.success));
  const [gateway, setGateway] = useState(false);
  const [feesOpen, setFeesOpen] = useState(false);
  const [tipPreset, setTipPreset] = useState<number | "custom">(0);
  const [customTip, setCustomTip] = useState("");

  const requestOnly = prescriptionRequestOnly(state.lines.length, state.prescription);
  const prescriptionUpload = useRef<{ image: string; id: string } | null>(null);
  const subtotal = cartSubtotal(state);
  const delivery = state.lines.length ? state.deliveryFee : 0;
  const discount = Number(params.discount ?? 0) || 0;

  // Tip is entered in EGP but stored/sent in piasters like every other amount.
  const customTipValue = Number(customTip.replace(/[^\d.]/g, ""));
  const customTipValid = customTip.trim() !== "" && Number.isFinite(customTipValue) && customTipValue > 0 && customTipValue <= 500;
  const tipError = tipPreset === "custom" && customTip.trim() !== "" && !customTipValid ? "اكتب مبلغ صحيح بين ١ و ٥٠٠ جنيه" : null;
  // Pickup has no captain, so no tip (same as the website).
  const tip = isPickup || requestOnly ? 0 : tipPreset === "custom" ? (customTipValid ? Math.round(customTipValue * 100) : 0) : tipPreset;

  // Server-authoritative pricing; the local sum is only a fallback. Shared with the basket.
  const quote = useQuery(orderQuoteQuery({ state, addressId: address?._id, fulfillment: mode, couponCode: params.code, paymentMethod: method }));

  const quoteSubtotal = quote.data?.subtotal ?? subtotal;
  const quoteDelivery = isPickup ? 0 : (quote.data?.deliveryFee ?? delivery);
  const quoteDiscount = quote.data?.discount ?? discount;
  const quoteTax = isPickup ? 0 : (quote.data?.tax ?? quote.data?.vat ?? 0);
  const total = checkoutTotal({ quoteTotal: quote.data?.total, subtotal: quoteSubtotal, delivery: quoteDelivery, discount: quoteDiscount, tip, pickup: isPickup });
  const balance = wallet.data?.balance ?? 0;
  const walletEnough = balance >= total;
  const unavailable = quote.data?.unavailableItems ?? [];

  const localEta = useMemo(() => (state.lines.length ? 25 + Math.min(20, state.lines.length * 3) : 0), [state.lines.length]);
  const eta = quote.data?.etaMinutes ?? localEta;
  const readyMinutes = pickupReadyMinutes(store?.etaMinutes ?? eta);

  const submitGuard = useRef(createOrderSubmitGuard(newPaymentRef)).current;
  const place = useMutation({
    mutationFn: async () => {
      if (!submitGuard.tryLock()) throw new Error("طلبك بيتبعت دلوقتي…");
      try {
      if (blockReason) throw new Error(blockReason);
      await verification.ensure();
      if (!requestOnly) {
        await requireFreshOrderQuote(() => quote.refetch());
      }
      if (requestOnly && method !== "cash") throw new Error("طلب الروشتة يتسعر بعد مراجعة الصيدلي، اختار كاش");
      let prescriptionId: string | undefined;
      if (state.prescription) {
        if (prescriptionUpload.current?.image === state.prescription.image) prescriptionId = prescriptionUpload.current.id;
        else {
          const result = await api<{ id?: string }>("/api/prescription", { destination: "bridge", retry: false, method: "POST", body: JSON.stringify({ storeId: state.storeId, image: state.prescription.image }) });
          if (!result?.id) throw new Error("تعذر رفع الروشتة، لم يتم إرسال الطلب");
          prescriptionId = result.id;
          prescriptionUpload.current = { image: state.prescription.image, id: prescriptionId };
        }
      }
      const payload = {
        storeId: state.storeId,
        items: state.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, selectedOptions: l.options ?? [] })),
        addressId: isPickup ? undefined : address?._id,
        fulfillment: mode,
        paymentMethod: method,
        ...prescriptionOrderFields(prescriptionId),
        couponCode: params.code || undefined,
        tip: tip || undefined,
        notes: notes.trim() || undefined,
      };
      const { idempotencyKey, paymentRef } = orderAttempt(submitGuard, payload, total);
      const order = await api<Order>("/customer/orders", {
        method: "POST",
        body: JSON.stringify({ ...payload, paymentRef, idempotencyKey }),
        headers: { "Idempotency-Key": idempotencyKey },
      });
      return { order, paymentRef, amount: total, method, isPickup, requestOnly, storeId: state.storeId };
      } catch (e) { submitGuard.unlock(); throw e; }
    },
    onSuccess: ({ order, paymentRef, amount, method, isPickup, requestOnly, storeId }) => {
      submitGuard.reset();
      // One replacement: no intermediate home/empty-cart frame.
      completedStore.current = storeId;
      qc.setQueryData(orderTrackQuery(order._id).queryKey, order);
      if (method === "card" && paymentRef) {
        router.replace({ pathname: "/payment", params: { orderId: order._id, amount: String(amount), reference: paymentRef, pickup: isPickup ? "1" : "" } });
      } else {
        router.replace({ pathname: "/order-success", params: { orderId: order._id, amount: requestOnly ? "" : String(amount), method, pickup: isPickup ? "1" : "", code: isPickup ? orderPickupCode(order) : "", prescription: requestOnly ? "1" : "" } });
      }
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["wallet"] });
    },
    onError: (e: Error) => { if (!verification.handleError(e)) setToast(e.message || "تعذّر تنفيذ الطلب"); },
  });

  // A clear reason why the order can't be placed yet, shown above the button.
  const availabilityReason = orderAvailabilityReason({ required: !requestOnly, fetching: quote.isFetching, verified: quote.isSuccess, error: quote.error });
  const blockReason = needsAddress && !address
    ? "اختار عنوان التوصيل الأول"
    : availabilityReason
      ? availabilityReason
    : requestOnly && method !== "cash"
      ? "طلب الروشتة يتسعر بعد مراجعة الصيدلي، اختار كاش"
    : tipError
      ? tipError
      : unavailable.length
        ? "شيل الأصناف غير المتاحة من السلة علشان تكمل"
        : method === "wallet" && !walletEnough
          ? "رصيد AHO Pay مش كفاية"
          : null;

  const [lastLook, setLastLook] = useState(false);
  const submit = () => {
    if (blockReason) {
      setToast(blockReason);
      return;
    }
    if (method === "card") {
      setGateway(true);
      return;
    }
    setLastLook(true);
  };

  if (!state.lines.length && !state.prescription) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <BackButton />
        <View style={styles.empty}>
        <Text style={{ fontSize: 18, fontWeight: "700", color: c.onSurface }}>لا يوجد ما يمكن إتمامه</Text>
        <Pressable onPress={() => router.replace("/(tabs)/home")} style={[styles.primaryBtn, { marginTop: 24, paddingHorizontal: 24 }]} accessibilityRole="button">
          <Text style={styles.primaryText}>تصفح المتاجر</Text>
        </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const list = addresses.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <PageHeader title="تنفيذ الطلب" subtitle={`${state.storeName ?? "المتجر"} · ${cartCount(state)} صنف`} />
        <PhoneVerificationHint />

        {/* Delivery vs. self pickup — same switch as the website */}
        <View style={styles.section}>
          <View accessibilityRole="radiogroup" style={[styles.switch, shadow.card, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
            {(
              [
                ["delivery", "moped", "توصيل لحد عندك"],
                ["pickup", "storefront-outline", "استلم بنفسك"],
              ] as const
            ).map(([value, icon, label]) => {
              const active = mode === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => {
                    if (value === "pickup" && !pickupAllowed) {
                      setToast("الاستلام بنفسك مش متاح من الفرع ده حاليًا — اختار التوصيل.");
                      return;
                    }
                    setMode(value);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[styles.switchBtn, active && { backgroundColor: BRAND }, value === "pickup" && !pickupAllowed && { opacity: 0.45 }]}
                >
                  <MaterialCommunityIcons name={icon} size={16} color={active ? "#fff" : c.onSurfaceVariant} />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: active ? "#fff" : c.onSurfaceVariant }}>{label}</Text>
                  {value === "pickup" && !active && pickupAllowed && delivery > 0 && <Text style={styles.freeBadge}>بدون رسوم</Text>}
                </Pressable>
              );
            })}
          </View>
          <Text style={{ marginTop: 8, fontSize: 11, color: c.onSurfaceVariant, textAlign: "left" }}>
            {!pickupAllowed ? "الفرع ده بيوصّل بس — الاستلام بنفسك مش مفعّل عنده." : isPickup ? `اطلب دلوقتي، والمتجر يجهزلك خلال ~${readyMinutes} دقيقة وتعدي تاخده بنفسك.` : "المندوب هيوصل طلبك لحد باب البيت."}
          </Text>
        </View>

        {isPickup && (
          <View style={styles.section}>
            <SectionTitle icon="storefront-outline" iconColor={ACCENT} title="مكان الاستلام" />
            <View style={[styles.box, { borderColor: brandTint(0.3), backgroundColor: brandTint(0.05), padding: 16 }]}>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <View style={styles.pickupIcon}>
                  <MaterialCommunityIcons name="package-variant-closed-check" size={20} color={BRAND} />
                </View>
                <View style={{ flex: 1, alignItems: "flex-start" }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>{store?.name ?? state.storeName ?? "المتجر"}</Text>
                  <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 2, textAlign: "left" }}>
                    {store?.address || "هتلاقي عنوان الفرع في تفاصيل الطلب بعد التأكيد"}
                  </Text>
                  <View style={[styles.rowGap, { marginTop: 8 }]}>
                    <MaterialCommunityIcons name="clock-outline" size={14} color={GREEN} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: GREEN }}>جاهز للاستلام خلال ~{readyMinutes} دقيقة</Text>
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <Pressable
                  onPress={() => {
                    const q = store?.lat != null && store?.lng != null ? `${store.lat},${store.lng}` : encodeURIComponent(`${store?.name ?? state.storeName ?? ""} ${store?.address ?? ""}`);
                    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${q}`).catch(() => {});
                  }}
                  style={[styles.smallBtn, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="navigation-variant-outline" size={16} color={BRAND} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: BRAND }}>اتجاهات الوصول</Text>
                </Pressable>
                {!!store?.phone && (
                  <Pressable onPress={() => Linking.openURL(`tel:${store.phone}`).catch(() => {})} style={[styles.smallBtn, { backgroundColor: c.surface, borderColor: c.outlineVariant }]} accessibilityRole="button">
                    <MaterialCommunityIcons name="phone-outline" size={16} color={BRAND} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: BRAND }}>اتصل بالفرع</Text>
                  </Pressable>
                )}
              </View>
              <Text style={{ marginTop: 12, fontSize: 11, color: c.onSurfaceVariant, textAlign: "left" }}>
                هيوصلك إشعار أول ما الطلب يجهز، وقول كود الاستلام للكاشير علشان تاخد طلبك فورًا.
              </Text>
            </View>
          </View>
        )}

        {/* Address */}
        {needsAddress && (
        <View style={styles.section}>
          <SectionTitle icon="map-marker" iconColor={ACCENT} title="عنوان التوصيل" action="إدارة" onAction={() => router.push("/addresses")} />
          {addresses.isLoading && !addresses.data ? (
            <Skeleton height={70} radius={14} />
          ) : list.length === 0 ? (
            <Pressable onPress={() => router.push("/address-form")} style={[styles.dashed, { borderColor: c.outlineVariant }]} accessibilityRole="button">
              <Text style={{ fontSize: 14, color: c.onSurfaceVariant, textAlign: "center" }}>أضف عنوان توصيل</Text>
            </Pressable>
          ) : (
            <View style={{ gap: 8 }}>
              {list.map((a) => {
                const active = a._id === address?._id;
                const zoneName = typeof a.zoneId === "object" ? a.zoneId.nameAr : "";
                return (
                  <Pressable
                    key={a._id}
                    onPress={() => select(a._id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[styles.option, active ? styles.optionActive : { borderColor: c.outlineVariant, backgroundColor: c.surface }]}
                  >
                    <View style={{ flex: 1, alignItems: "flex-start" }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>
                        {a.label || "عنوان"}
                        {!!zoneName && <Text style={{ fontWeight: "400", color: c.onSurfaceVariant }}> · {zoneName}</Text>}
                      </Text>
                      <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 2 }}>{a.line1}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          {list.length > 0 && (
            <Button icon="map-marker-plus" mode="outlined" onPress={() => router.push("/address-form")} style={{ marginTop: 12 }}>
              أضف عنوان توصيل
            </Button>
          )}
        </View>
        )}

        {store?.type === "pharmacy" && <View style={styles.section}><PrescriptionScan store={store} disabled={place.isPending} /></View>}
        {requestOnly && <View style={styles.section}><Text style={{ color: c.onSurfaceVariant }}>الأصناف والسعر بعد مراجعة الصيدلي. لو الروشتة مش واضحة، الصيدلية هتتواصل معاك على رقم حسابك.</Text></View>}

        {/* Items recap */}
        <View style={styles.section}>
          <SectionTitle title="أصناف الطلب" />
          <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
            {state.lines.map((l, i) => (
              <View key={l.key} style={[styles.recapRow, i > 0 && { borderTopWidth: 1, borderColor: c.outlineVariant }]}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: c.onSurface, textAlign: "left" }}>
                  <Text style={{ fontWeight: "700" }}>{l.quantity}×</Text> {l.name}
                </Text>
                <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND }}>{formatEGP(l.price * l.quantity)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Group order — same entry as the website */}
        <View style={styles.section}>
          <Pressable onPress={() => router.push("/group-order")} style={[styles.option, { borderRadius: 16, borderColor: c.outlineVariant, backgroundColor: c.surface }]} accessibilityRole="button">
            <View style={styles.groupIcon}>
              <MaterialCommunityIcons name="account-group-outline" size={20} color={ACCENT} />
            </View>
            <View style={{ flex: 1, alignItems: "flex-start" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>اطلب مع أصحابك</Text>
              <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 2 }}>ابدأ طلب جماعي وكل واحد يضيف أصنافه</Text>
            </View>
            <MaterialCommunityIcons name={dirIcon("chevron-left")} size={20} color={c.onSurfaceVariant} />
          </Pressable>
        </View>

        {/* Payment */}
        <View style={styles.section}>
          <SectionTitle title="طريقة الدفع" />
          <View style={{ gap: 8 }}>
            <PayOption icon="cash" title={isPickup ? "الدفع في الفرع (كاش)" : "الدفع عند الاستلام (كاش)"} active={method === "cash"} onPress={() => setMethod("cash")} />
            <PayOption
              icon="wallet-outline"
              iconColor={ACCENT}
              title="AHO Pay"
              subtitle={`الرصيد المتاح ${wallet.isLoading ? "..." : formatEGP(balance)}${!walletEnough ? " · الرصيد غير كافٍ" : ""}`}
              active={method === "wallet"}
              onPress={() => { if (!requestOnly) setMethod("wallet"); }}
              action={!walletEnough ? { label: "اشحن", onPress: () => router.push("/(tabs)/wallet") } : undefined}
            />
            <PayOption icon="credit-card-outline" title="بطاقة / محفظة موبايل / فوري" subtitle="دفع آمن أونلاين قبل توصيل الطلب" active={method === "card"} onPress={() => { if (!requestOnly) setMethod("card"); }} />
          </View>
          <View style={styles.secure}>
            <MaterialCommunityIcons name="shield-check" size={18} color={BRAND} />
            <Text style={{ flex: 1, fontSize: 13, fontWeight: "700", color: BRAND, textAlign: "left" }}>مدفوعاتك مؤمّنة ومشفّرة بالكامل</Text>
          </View>
          {method === "wallet" && walletEnough && (
            <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: GREEN, textAlign: "left" }}>
              هيتخصم {formatEGP(total)} من رصيد AHO Pay · المتبقي {formatEGP(Math.max(0, balance - total))}
            </Text>
          )}
        </View>

        {/* Notes */}
        <View style={styles.section}>
          <SectionTitle title="ملاحظات (اختياري)" />
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="اكتب ملاحظاتك عن الطلب أو التوصيل..."
            placeholderTextColor={c.onSurfaceVariant}
            multiline
            style={[styles.textarea, { backgroundColor: c.surface, borderColor: c.outlineVariant, color: c.onSurface }]}
          />
        </View>

        {/* Tip */}
        {!isPickup && (
        <View style={styles.section}>
          <SectionTitle title="إكرامية الكابتن" />
          <Text style={{ fontSize: 11, color: c.onSurfaceVariant, marginTop: -4, marginBottom: 8, textAlign: "left" }}>اختياري — بتروح للكابتن بالكامل</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[0, 500, 1000, 2000].map((v) => (
              <TipPill key={v} label={v === 0 ? "بدون" : formatEGP(v)} active={tipPreset === v} onPress={() => { setTipPreset(v); setCustomTip(""); }} />
            ))}
            <TipPill label="مبلغ آخر" active={tipPreset === "custom"} onPress={() => setTipPreset("custom")} />
          </View>
          {tipPreset === "custom" && (
            <TextInput
              value={customTip}
              onChangeText={setCustomTip}
              keyboardType="numeric"
              placeholder="المبلغ بالجنيه"
              placeholderTextColor={c.onSurfaceVariant}
              style={[styles.input, { marginTop: 8, backgroundColor: c.surface, borderColor: tipError ? c.error : c.outlineVariant, color: c.onSurface }]}
            />
          )}
          {!!tipError && <Text style={{ marginTop: 6, fontSize: 12, color: c.error, textAlign: "left" }}>{tipError}</Text>}
        </View>
        )}

        {/* Summary */}
        <View style={styles.section}>
          {unavailable.length > 0 && (
            <View style={[styles.alert, { borderColor: c.error }]}>
              <MaterialCommunityIcons name="alert-circle-outline" size={16} color={c.error} />
              <Text style={{ flex: 1, fontSize: 12, color: c.error, textAlign: "left" }}>
                أصناف مش متاحة دلوقتي: {unavailable.map((u) => u.name ?? u.productId).join("، ")} — شيلها من السلة علشان تكمل الطلب.
              </Text>
            </View>
          )}
          <BigTitle>ملخّص الدفع</BigTitle>
          <View style={{ gap: 12 }}>
            <Row label="المجموع الفرعي" value={formatEGP(quoteSubtotal)} />
            {quoteDiscount > 0 && <Row label={params.code ? `خصم الأصناف (${params.code})` : "خصم العروض"} value={`- ${formatEGP(quoteDiscount)}`} color={GREEN} bold />}
            {isPickup ? (
              <Row label="رسوم التوصيل" value={delivery > 0 ? `مجاناً (وفّرت ${formatEGP(delivery)})` : "مجاناً"} color={GREEN} bold />
            ) : (
              <Row label="رسوم التوصيل" value={formatEGP(quoteDelivery)} onInfo={() => setFeesOpen(true)} />
            )}
            {quoteTax > 0 && <Row label="ضريبة القيمة المضافة (14% على التوصيل)" value={formatEGP(quoteTax)} />}
            {tip > 0 && <Row label="إكرامية الكابتن" value={formatEGP(tip)} />}
            <Row label={isPickup ? "جاهز للاستلام خلال" : "وقت التوصيل المتوقع"} value={`${isPickup ? readyMinutes : eta} دقيقة`} icon="clock-outline" />
            <View style={{ height: 1, backgroundColor: c.outlineVariant, marginVertical: 4 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "900", color: c.onSurface }}>المبلغ الإجمالي</Text>
              {quote.isFetching ? (
                <ActivityIndicator size="small" color={BRAND} />
              ) : (
                <Text style={{ fontSize: 18, fontWeight: "900", color: c.onSurface }}>{requestOnly ? "بعد مراجعة الصيدلي" : formatEGP(total)}</Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={{ fontSize: 13, color: c.onSurfaceVariant, textAlign: "left", lineHeight: 21 }}>
            بتنفيذك للطلب انت موافق على{" "}
            <Text onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} style={{ fontWeight: "800", color: c.onSurface, textDecorationLine: "underline" }}>الشروط والأحكام</Text>
          </Text>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <SafeAreaView edges={["bottom"]} style={[styles.bottomBar, { backgroundColor: c.surface, borderTopColor: c.outlineVariant }]}>
        {quote.isError && !requestOnly && <Button icon="refresh" onPress={() => { void quote.refetch(); }} disabled={quote.isFetching}>إعادة المحاولة</Button>}
        {quoteDiscount > 0 && <SavedStrip amount={formatEGP(quoteDiscount)} />}
        {!!blockReason && (
          <View style={[styles.rowGap, { justifyContent: "center", paddingTop: 8 }]}>
            <MaterialCommunityIcons name="information-outline" size={14} color={c.onSurfaceVariant} />
            <Text style={{ fontSize: 12, color: c.onSurfaceVariant, flexShrink: 1, textAlign: "center" }}>{blockReason}</Text>
          </View>
        )}
        {needsAddress && !address && (
          <Button icon="map-marker-plus" mode="outlined" onPress={() => router.push("/address-form")} style={{ marginHorizontal: 12, marginTop: 8 }}>
            أضف عنوان توصيل
          </Button>
        )}
        <View style={{ padding: 12 }}>
          <Pressable
            onPress={submit}
            disabled={place.isPending || Boolean(blockReason)}
            style={[styles.ctaBtn, { opacity: place.isPending || blockReason ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: place.isPending || !!blockReason }}
          >
            {place.isPending ? (
              <ActivityIndicator color={ACCENT_ON} />
            ) : requestOnly ? (
              <Text style={styles.ctaText}>إرسال طلب الروشتة للصيدلية</Text>
            ) : (
              <>
                <Text style={styles.ctaText}>تنفيذ الطلب</Text>
                <Text style={[styles.ctaText, { fontSize: 18 }]}>{formatEGP(total)}</Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>

      <FeesSheet
        visible={feesOpen}
        onClose={() => setFeesOpen(false)}
        breakdown={{
          itemsCount: state.lines.reduce((n, l) => n + l.quantity, 0),
          linesCount: state.lines.length,
          subtotal: formatEGP(quoteSubtotal),
          delivery: formatEGP(quoteDelivery),
          tax: quoteTax > 0 ? formatEGP(quoteTax) : undefined,
          discount: quoteDiscount > 0 ? formatEGP(quoteDiscount) : undefined,
          total: formatEGP(total - tip),
          loading: quote.isFetching,
          pickup: isPickup,
        }}
      />

      <LastLook
        visible={lastLook}
        addressTitle={isPickup ? "استلام من الفرع" : address ? `${address.label || "العنوان"}${typeof address.zoneId === "object" ? ` (${address.zoneId.nameAr})` : ""}` : undefined}
        addressLine={isPickup ? (state.storeName ?? "") : address ? [address.line1, address.line2].filter(Boolean).join("، ") : undefined}
        items={state.lines.length
          ? state.lines.map((l, i) => ({ key: `${l.productId}-${i}`, name: l.name, quantity: l.quantity }))
          : [{ key: "rx", name: "صورة الروشتة", quantity: 1 }]}
        paymentLabel={method === "wallet" ? "AHO Pay" : "كاش عند الاستلام"}
        paymentIcon={method === "wallet" ? "wallet" : "cash"}
        total={requestOnly ? undefined : formatEGP(total)}
        onEdit={() => setLastLook(false)}
        onConfirm={() => { if (place.isPending || submitGuard.busy) return; setLastLook(false); place.mutate(); }}
      />

      {/* Online payment confirm */}
      <SafeModal visible={gateway} transparent animationType="fade" onRequestClose={() => setGateway(false)}>
        <View style={styles.dialogBackdrop}>
          <View style={[styles.dialog, { backgroundColor: c.surface }]}>
            <Text style={{ fontSize: 18, fontWeight: "900", color: c.onSurface, textAlign: "left" }}>الدفع الإلكتروني</Text>
            <Text style={{ fontSize: 14, color: c.onSurfaceVariant, marginTop: 8, textAlign: "left" }}>
              هيتم تحويلك لبوابة الدفع لإتمام العملية بمبلغ <Text style={{ fontWeight: "900", color: c.onSurface }}>{formatEGP(total)}</Text>
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 20 }}>
              <Pressable onPress={() => setGateway(false)} style={[styles.outlineBtn, { borderColor: c.outlineVariant }]} accessibilityRole="button">
                <Text style={{ fontWeight: "700", color: c.onSurface }}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setGateway(false);
                  if (!place.isPending && !submitGuard.busy) place.mutate();
                }}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: ACCENT }]}
                accessibilityRole="button"
              >
                <Text style={[styles.primaryText, { color: ACCENT_ON }]}>ادفع الآن</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeModal>

      <CheckoutVerificationDialog flow={verification} />
      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>
        {toast ?? ""}
      </AppSnackbar>
    </View>
  );
}

function SectionTitle({ title, icon, iconColor, action, onAction }: { title: string; icon?: string; iconColor?: string; action?: string; onAction?: () => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
      <View style={styles.rowGap}>
        {icon && <MaterialCommunityIcons name={icon as never} size={16} color={iconColor ?? BRAND} />}
        <Text style={{ fontSize: 20, fontWeight: "900", color: c.onSurface }}>{title}</Text>
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontSize: 12, fontWeight: "700", color: BRAND }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

function PayOption({
  icon,
  iconColor = BRAND,
  title,
  subtitle,
  active,
  onPress,
  action,
}: {
  icon: string;
  iconColor?: string;
  title: string;
  subtitle?: string;
  active: boolean;
  onPress: () => void;
  action?: { label: string; onPress: () => void };
}) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={[styles.option, { borderRadius: 16 }, active ? styles.optionActive : { borderColor: c.outlineVariant, backgroundColor: c.surface }]}
    >
      <MaterialCommunityIcons name={icon as never} size={22} color={iconColor} />
      <View style={{ flex: 1, alignItems: "flex-start" }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>{title}</Text>
        {!!subtitle && <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 2 }}>{subtitle}</Text>}
      </View>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: BRAND }}>{action.label}</Text>
        </Pressable>
      ) : (
        <MaterialCommunityIcons name={active ? "radiobox-marked" : "radiobox-blank"} size={20} color={active ? BRAND : c.onSurfaceVariant} />
      )}
    </Pressable>
  );
}

function TipPill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.pill, active ? { backgroundColor: BRAND, borderColor: BRAND } : { backgroundColor: c.surface, borderColor: c.outlineVariant }]}
    >
      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#fff" : c.onSurface }}>{label}</Text>
    </Pressable>
  );
}

function Row({ label, value, color, bold, icon, onInfo }: { label: string; value: string; color?: string; bold?: boolean; icon?: string; onInfo?: () => void }) {
  const c = useTheme().colors;
  const col = color ?? c.onSurfaceVariant;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
      <View style={[styles.rowGap, { flex: 1 }]}>
        {icon && <MaterialCommunityIcons name={icon as never} size={14} color={col} />}
        <Text style={{ fontSize: 15, color: col, fontWeight: bold ? "700" : "400", textAlign: "left", flexShrink: 1 }}>{label}</Text>
        {onInfo && (
          <Pressable onPress={onInfo} hitSlop={10} accessibilityRole="button" accessibilityLabel="آلية عمل الرسوم">
            <MaterialCommunityIcons name="information-outline" size={16} color={c.onSurfaceVariant} />
          </Pressable>
        )}
      </View>
      <Text style={{ fontSize: 14, color: col, fontWeight: bold ? "700" : "400" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  header: { backgroundColor: BRAND, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  section: { paddingHorizontal: 20, marginTop: 24 },
  secure: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: brandTint(0.06) },
  bottomBar: { borderTopWidth: 1 },
  ctaBtn: { height: 58, borderRadius: 16, backgroundColor: ACCENT, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 },
  ctaText: { color: ACCENT_ON, fontSize: 16, fontWeight: "900" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  dashed: { padding: 16, borderRadius: 16, borderWidth: 2, borderStyle: "dashed" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, borderWidth: 1, padding: 12 },
  optionActive: { borderColor: BRAND, borderWidth: 2, backgroundColor: brandTint(0.05) },
  box: { borderRadius: 16, borderWidth: 1 },
  recapRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12 },
  textarea: { minHeight: 70, borderRadius: 12, borderWidth: 1, padding: 12, fontSize: 14, textAlignVertical: "top", textAlign: "left" },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14, textAlign: "left" },
  switch: { flexDirection: "row", gap: 6, borderRadius: 16, borderWidth: 1, padding: 6 },
  switchBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, paddingVertical: 12 },
  freeBadge: { position: "absolute", top: -8, start: 6, backgroundColor: "#10B981", color: "#fff", fontSize: 10, fontWeight: "900", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99, overflow: "hidden" },
  pickupIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: brandTint(0.1), alignItems: "center", justifyContent: "center" },
  smallBtn: { flex: 1, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, borderWidth: 1 },
  groupIcon: { width: 40, height: 40, borderRadius: 16, backgroundColor: "rgba(245,158,11,0.15)", alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  alert: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 16, borderWidth: 1, backgroundColor: "rgba(220,38,38,0.05)", padding: 12, marginBottom: 12 },
  primaryBtn: { height: 48, borderRadius: 12, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  outlineBtn: { height: 48, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dialogBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 },
  dialog: { width: "100%", maxWidth: 400, borderRadius: 24, padding: 20 },
});
