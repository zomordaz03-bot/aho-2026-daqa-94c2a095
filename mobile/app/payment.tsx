import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Snackbar, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { settlePayment, createOrderPayment, createPlusPayment, fetchPaymentStatus, type EasyKashMethod } from "@/lib/easykash";
import { matchingResumeUrl, isHostedEasyKashUrl } from "../../shared/hosted-payment";
import { checkPaymentSettlement } from "@/lib/payment-settlement";
import { PLUS_PRICES } from "@/lib/plus";
import { newPaymentRef } from "@/lib/checkout-total";
import { formatEGP } from "@/lib/format";
import { BRAND, brandTint } from "@/lib/theme";
import { ACCENT, ACCENT_ON } from "@/lib/brand-colors";
import { BigTitle, PageHeader } from "@/components/CheckoutUI";

type Stage = "choose" | "opening" | "waiting" | "review" | "failed";

const METHODS: { id: EasyKashMethod; title: string; subtitle: string; icon: string }[] = [
  { id: "card", title: "بطاقة بنكية", subtitle: "فيزا / ماستركارد / ميزة", icon: "credit-card-outline" },
  { id: "mobile_wallet", title: "محفظة موبايل", subtitle: "فودافون كاش، اتصالات كاش، أورانج، وي باي", icon: "cellphone" },
  { id: "kiosk", title: "فوري / أمان", subtitle: "ادفع كاش في أقرب منفذ بكود الدفع", icon: "store-outline" },
];

/**
 * Online payment for a just-created order: opens the secure EasyKash page
 * (same gateway as the website), then waits for the confirmation and moves
 * to the success screen only after the payment is really completed.
 */
export default function Payment() {
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ orderId?: string; amount?: string; reference?: string; pickup?: string; purpose?: string; plan?: string; cycle?: string }>();
  const isPlus = params.purpose === "plus_subscription";
  const plan = params.plan === "family" ? "family" : "single";
  const cycle = params.cycle === "yearly" ? "yearly" : "monthly";
  const orderId = String(params.orderId ?? "");
  const amount = isPlus ? PLUS_PRICES[plan][cycle].intro * 100 : Number(params.amount ?? 0) || 0;
  const reference = useRef(params.reference || newPaymentRef()).current;

  const [method, setMethod] = useState<EasyKashMethod>("card");
  const [stage, setStage] = useState<Stage>("choose");
  const [checking, setChecking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const gatewayUrl = useRef<string | null>(null);
  const finished = useRef(false);
  const checkingPayment = useRef(false);
  const opening = useRef(false);

  const done = useCallback((confirmedAmount: number) => {
    if (finished.current) return;
    finished.current = true;
    if (isPlus) {
      void qc.invalidateQueries({ queryKey: ["plus"] });
      router.replace("/aho-plus");
      return;
    }
    void qc.invalidateQueries({ queryKey: ["orders"] });
    router.replace({ pathname: "/order-success", params: { orderId, amount: String(confirmedAmount), method: "card", pickup: params.pickup ?? "" } });
  }, [isPlus, orderId, params.pickup, qc, router]);

  const check = useCallback(async (manual = false) => {
    if ((!gatewayUrl.current && !params.reference && !manual) ||
        finished.current || checkingPayment.current || opening.current) return;
    checkingPayment.current = true;
    setChecking(true);
    try {
      const result = await checkPaymentSettlement({
        reference, purpose: isPlus ? "plus_subscription" : "order", orderId: isPlus ? undefined : orderId,
        read: () => fetchPaymentStatus(reference), settle: () => settlePayment(reference),
      });
      if (result.state === "settled") return done(result.amountPiasters);
      if (result.state === "review") {
        setStage("review");
        setToast("الدفع محتاج مراجعة. ما تدفعش تاني وتواصل مع الدعم برقم العملية.");
      } else if (result.state === "failed") {
        setStage("failed");
        setToast("الدفع لم يكتمل. لو المبلغ اتخصم، راجع الدعم قبل ما تحاول تاني.");
      } else if (manual) {
        setToast("الدفع لسه قيد التحقق. ما تبدأش دفعة جديدة.");
      }
    } catch {
      if (manual) setToast("تعذر تأكيد حالة الدفع دلوقتي. جرّب تراجع الحالة بنفس المرجع.");
    } finally {
      checkingPayment.current = false;
      setChecking(false);
    }
  }, [done, isPlus, orderId, params.reference, reference]);

  // Back from the browser → check right away, then keep polling while waiting.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    return () => sub.remove();
  }, [check]);
  useEffect(() => {
    if (stage !== "waiting") return;
    const t = setInterval(() => check(), 5000);
    return () => clearInterval(t);
  }, [stage, check]);

  const pay = async () => {
    if (!orderId && !isPlus) return setToast("رقم الطلب غير موجود");
    if (opening.current || checkingPayment.current || finished.current || stage !== "choose") return;
    opening.current = true;
    try {
      setStage("opening");
      if (!gatewayUrl.current) {
        const res = isPlus ? await createPlusPayment({ plan, cycle, method, reference }) : await createOrderPayment({ orderId, amountPiasters: amount, method, reference });
        if (res.reference !== reference || !isHostedEasyKashUrl(res.redirectUrl)) throw Error("Unexpected hosted payment");
        gatewayUrl.current = res.redirectUrl;
      }
      setStage("waiting");
      await Linking.openURL(gatewayUrl.current);
    } catch (e) {
      setStage("waiting");
      setToast("تعذر فتح صفحة الدفع. راجع الحالة قبل أي محاولة جديدة.");
    } finally {
      opening.current = false;
    }
  };

  const reopen = async () => {
    if (opening.current || checkingPayment.current || finished.current || stage !== "waiting") return;
    opening.current = true;
    try {
      const intent = await fetchPaymentStatus(reference, true);
      const url = matchingResumeUrl(intent, { reference, purpose: isPlus ? "plus_subscription" : "order", orderId: isPlus ? undefined : orderId });
      if (url) await Linking.openURL(url);
      else setToast("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } catch {
      setToast("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } finally {
      opening.current = false;
    }
    void check();
  };

  const later = () => isPlus ? router.replace("/aho-plus") : orderId ? router.replace(`/order/${orderId}`) : router.replace("/(tabs)/orders");
  const locked = stage !== "choose";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["bottom"]}>
      <PageHeader title="إتمام الدفع" subtitle={isPlus ? "AHO Plus" : orderId ? `طلب #${orderId.slice(-6)}` : undefined} onBack={later} />
      <View style={[styles.amountCard, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
        <Text style={{ fontSize: 14, color: c.onSurfaceVariant, textAlign: "left" }}>المبلغ المطلوب</Text>
        <Text style={[styles.amount, { color: c.onSurface }]}>{formatEGP(amount)}</Text>
        <View style={styles.steps}>
          {(isPlus ? ["اختيار الباقة", "الدفع", "تأكيد الاشتراك"] : ["تأكيد الطلب", "الدفع", "تتبّع الطلب"]).map((t, i) => (
            <View key={t} style={styles.stepItem}>
              <View style={[styles.stepDot, { backgroundColor: i <= 1 ? BRAND : c.outlineVariant }]}>
                <MaterialCommunityIcons name={i === 0 ? "check" : i === 1 ? "credit-card-outline" : "moped"} size={14} color="#fff" />
              </View>
              <Text style={{ fontSize: 12, fontWeight: i === 1 ? "900" : "600", color: i <= 1 ? c.onSurface : c.onSurfaceVariant }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
        <BigTitle>اختار وسيلة الدفع</BigTitle>
        {METHODS.map((m) => {
          const active = method === m.id;
          return (
            <Pressable
              key={m.id}
              disabled={locked}
              onPress={() => setMethod(m.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: locked }}
              style={[
                styles.option,
                active ? styles.optionActive : { borderColor: c.outlineVariant, backgroundColor: c.surface },
                locked && !active && { opacity: 0.5 },
              ]}
            >
              <MaterialCommunityIcons name={m.icon} size={22} color={BRAND} />
              <View style={{ flex: 1, alignItems: "flex-start" }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>{m.title}</Text>
                <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 2 }}>{m.subtitle}</Text>
              </View>
              <MaterialCommunityIcons name={active ? "radiobox-marked" : "radiobox-blank"} size={20} color={active ? BRAND : c.onSurfaceVariant} />
            </Pressable>
          );
        })}

        <View style={[styles.note, { borderColor: c.outlineVariant }]}>
          <MaterialCommunityIcons name="shield-lock-outline" size={16} color="#059669" />
          <Text style={{ flex: 1, fontSize: 12, color: c.onSurfaceVariant, textAlign: "left" }}>
            هيتم تحويلك لصفحة الدفع الآمنة EasyKash. بعد الدفع ارجع للتطبيق وهنأكد طلبك تلقائيًا.
          </Text>
        </View>

        {stage === "waiting" && (
          <View style={[styles.note, { borderColor: BRAND, backgroundColor: brandTint(0.05) }]}>
            <ActivityIndicator size="small" color={BRAND} />
            <Text style={{ flex: 1, fontSize: 12, color: c.onSurface, textAlign: "left" }}>
              مستنيين تأكيد الدفع من البوابة…
            </Text>
          </View>
        )}

        <Pressable
          onPress={stage === "waiting" ? reopen : pay}
          disabled={stage !== "choose" && stage !== "waiting"}
          style={[styles.primary, { opacity: stage === "opening" ? 0.6 : 1 }]}
          accessibilityRole="button"
        >
          {stage === "opening" ? (
            <ActivityIndicator color={ACCENT_ON} />
          ) : (
            <Text style={styles.primaryText}>
              {stage === "waiting" ? "افتح نفس جلسة الدفع" : locked ? "راجع حالة الدفع" : `ادفع الآن · ${formatEGP(amount)}`}
            </Text>
          )}
        </Pressable>

        {(locked || params.reference) && (
          <Pressable onPress={() => check(true)} disabled={checking} style={[styles.outline, { borderColor: c.outlineVariant }]} accessibilityRole="button">
            {checking ? <ActivityIndicator size="small" color={BRAND} /> : <Text style={{ fontWeight: "700", color: c.onSurface }}>دفعت؟ تأكيد الدفع</Text>}
          </Pressable>
        )}

        {locked && <Text selectable style={{ textAlign: "center", color: c.onSurfaceVariant }}>رقم العملية: {reference}</Text>}
        <Pressable onPress={later} style={{ alignItems: "center", paddingVertical: 12 }} accessibilityRole="button">
          <Text style={{ color: c.onSurfaceVariant, fontSize: 13, fontWeight: "700" }}>{isPlus ? "رجوع للاشتراك" : "ادفع لاحقًا وتابع الطلب"}</Text>
        </Pressable>
      </ScrollView>

      <Snackbar visible={!!toast} onDismiss={() => setToast(null)} duration={4000}>
        {toast ?? ""}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  amountCard: { margin: 16, marginBottom: 0, borderRadius: 20, borderWidth: 1, padding: 18 },
  amount: { fontSize: 34, fontWeight: "900", textAlign: "left", marginTop: 4 },
  steps: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  stepItem: { alignItems: "center", gap: 6, flex: 1 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, padding: 12 },
  optionActive: { borderColor: BRAND, borderWidth: 2, backgroundColor: brandTint(0.05) },
  note: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, padding: 12 },
  primary: { height: 56, borderRadius: 16, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center", marginTop: 6 },
  primaryText: { color: ACCENT_ON, fontSize: 15, fontWeight: "800" },
  outline: { height: 48, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
