import { AppSnackbar } from "@/components/AppSnackbar";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { settlePayment, createOrderPayment, createPlusPayment, fetchPaymentStatus, type EasyKashMethod } from "@/lib/easykash";
import { isHostedEasyKashUrl, matchingResumeUrl } from "../../shared/hosted-payment";
import { checkPaymentSettlement } from "@/lib/payment-settlement";
import { PAY_ACTION_LABEL, primaryPayAction, type PayStage } from "@/lib/payment-actions";
import { PLUS_PRICES } from "@/lib/plus";
import { newPaymentRef } from "@/lib/checkout-total";
import { formatEGP } from "@/lib/format";
import { BRAND, brandTint } from "@/lib/theme";
import { ACCENT, ACCENT_ON } from "@/lib/brand-colors";
import { BigTitle, PageHeader } from "@/components/CheckoutUI";

const METHODS: { id: EasyKashMethod; title: string; subtitle: string; icon: string }[] = [
  { id: "card", title: "بطاقة بنكية", subtitle: "فيزا / ماستركارد / ميزة", icon: "credit-card-outline" },
  { id: "mobile_wallet", title: "محفظة موبايل", subtitle: "فودافون كاش، اتصالات كاش، أورانج، وي باي", icon: "cellphone" },
  { id: "kiosk", title: "فوري / أمان", subtitle: "ادفع كاش في أقرب منفذ بكود الدفع", icon: "store-outline" },
];

/**
 * Online payment for a just-created order: opens the secure EasyKash page
 * (same gateway as the website), then waits for the confirmation and moves
 * to the success screen only after the payment is really settled.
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
  // One reference per attempt. It only changes after the gateway reports a
  // failure, so a retry can never charge twice under the same intent.
  const paymentRef = useRef(params.reference || newPaymentRef());

  const [method, setMethod] = useState<EasyKashMethod>("card");
  const [stage, setStage] = useState<PayStage>("choose");
  // Once an intent may exist on the server, its method is fixed for that reference.
  const [attempted, setAttempted] = useState(false);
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
    const reference = paymentRef.current;
    try {
      const result = await checkPaymentSettlement({
        reference, purpose: isPlus ? "plus_subscription" : "order", orderId: isPlus ? undefined : orderId,
        read: () => fetchPaymentStatus(reference), settle: () => settlePayment(reference),
      });
      if (reference !== paymentRef.current) return; // a newer attempt started meanwhile
      if (result.state === "settled") return done(result.amountPiasters);
      if (result.state === "review") {
        setStage("review");
        setToast("الدفع محتاج مراجعة. ما تدفعش تاني وتواصل مع الدعم برقم العملية.");
      } else if (result.state === "failed") {
        // Order retries must retain their server-owned payment reference.
        // A fresh local reference cannot replace it without a backend contract.
        setStage(isPlus ? "failed" : "review");
        setToast(isPlus ? "الدفع ما اكتملش. تقدر تجرّب تاني أو تختار وسيلة دفع تانية." : "الدفع محتاج مراجعة. ما تدفعش تاني وتواصل مع الدعم برقم العملية.");
      } else if (manual) {
        setToast("الدفع لسه قيد التحقق. ما تبدأش دفعة جديدة.");
      }
    } catch {
      if (manual) setToast("تعذر تأكيد حالة الدفع دلوقتي. جرّب تراجع الحالة بنفس المرجع.");
    } finally {
      checkingPayment.current = false;
      setChecking(false);
    }
  }, [done, isPlus, orderId, params.reference]);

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

  /** Starts the hosted payment, or re-sends the same reference after a lost reply. */
  const pay = async () => {
    if (!orderId && !isPlus) return setToast("رقم الطلب غير موجود");
    if (opening.current || checkingPayment.current || finished.current || stage !== "choose") return;
    opening.current = true;
    setAttempted(true);
    const reference = paymentRef.current;
    try {
      setStage("opening");
      if (!gatewayUrl.current) {
        // Same reference + same method: the server returns the existing page instead of a new charge.
        const res = isPlus ? await createPlusPayment({ plan, cycle, method, reference }) : await createOrderPayment({ orderId, amountPiasters: amount, method, reference });
        if (res.reference !== reference || !isHostedEasyKashUrl(res.redirectUrl)) throw Error("Unexpected hosted payment");
        gatewayUrl.current = res.redirectUrl;
      }
    } catch (e) {
      // No page link yet: stay on this screen with the same reference so "ادفع" is a safe retry.
      setStage("choose");
      setToast((e as Error)?.message || "تعذر فتح صفحة الدفع. جرّب تاني.");
      opening.current = false;
      return;
    }
    setStage("waiting");
    try {
      await Linking.openURL(gatewayUrl.current);
    } catch {
      setToast("تعذر فتح صفحة الدفع. اضغط «افتح صفحة الدفع تاني».");
    } finally {
      opening.current = false;
    }
  };

  /** Open only the same still-pending session after a fresh bridge check. */
  const reopen = async () => {
    if (opening.current || checkingPayment.current || finished.current || stage !== "waiting") return;
    const reference = paymentRef.current;
    opening.current = true;
    try {
      const intent = await fetchPaymentStatus(reference, true);
      const url = matchingResumeUrl(intent, { reference, purpose: isPlus ? "plus_subscription" : "order", orderId: isPlus ? undefined : orderId });
      if (reference === paymentRef.current && url) await Linking.openURL(url);
      else setToast("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } catch {
      setToast("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } finally { opening.current = false; }
    void check();
  };

  /** After a gateway-confirmed failure only: fresh reference, choose a method again. */
  const retry = () => {
    if (stage !== "failed") return;
    if (!isPlus || opening.current || checkingPayment.current) return;
    paymentRef.current = newPaymentRef();
    gatewayUrl.current = null;
    finished.current = false;
    setAttempted(false);
    setStage("choose");
  };

  const action = primaryPayAction(stage, Boolean(gatewayUrl.current));
  const onPrimary = () => {
    if (action === "pay") return void pay();
    if (action === "reopen") return void reopen();
    if (action === "check") return void check(true);
    if (action === "retry") return retry();
    if (action === "support") return router.push("/support");
  };

  const later = () => isPlus ? router.replace("/aho-plus") : orderId ? router.replace(`/order/${orderId}`) : router.replace("/(tabs)/orders");
  const methodLocked = stage !== "choose" || attempted;
  const showReference = stage !== "choose" || attempted;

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
              disabled={methodLocked}
              onPress={() => setMethod(m.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: methodLocked }}
              style={[
                styles.option,
                active ? styles.optionActive : { borderColor: c.outlineVariant, backgroundColor: c.surface },
                methodLocked && !active && { opacity: 0.5 },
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

        {stage === "review" && (
          <View style={[styles.note, { borderColor: "#D97706", backgroundColor: "rgba(217,119,6,0.08)" }]}>
            <MaterialCommunityIcons name="alert-outline" size={16} color="#D97706" />
            <Text style={{ flex: 1, fontSize: 12, color: c.onSurface, textAlign: "left" }}>
              الدفع محتاج مراجعة من فريق الدعم. ما تدفعش تاني — ابعتلهم رقم العملية اللي تحت.
            </Text>
          </View>
        )}

        <Pressable
          onPress={onPrimary}
          disabled={action === "busy"}
          style={[styles.primary, { opacity: action === "busy" ? 0.6 : 1 }]}
          accessibilityRole="button"
        >
          {action === "busy" ? (
            <ActivityIndicator color={ACCENT_ON} />
          ) : (
            <Text style={styles.primaryText}>
              {action === "pay" ? `ادفع الآن · ${formatEGP(amount)}` : PAY_ACTION_LABEL[action]}
            </Text>
          )}
        </Pressable>

        {(stage === "waiting" || stage === "review" || (stage === "choose" && params.reference)) && (
          <Pressable onPress={() => check(true)} disabled={checking} style={[styles.outline, { borderColor: c.outlineVariant }]} accessibilityRole="button">
            {checking ? <ActivityIndicator size="small" color={BRAND} /> : <Text style={{ fontWeight: "700", color: c.onSurface }}>دفعت؟ تأكيد الدفع</Text>}
          </Pressable>
        )}

        {showReference && <Text selectable style={{ textAlign: "center", color: c.onSurfaceVariant }}>رقم العملية: {paymentRef.current}</Text>}
        <Pressable onPress={later} style={{ alignItems: "center", paddingVertical: 12 }} accessibilityRole="button">
          <Text style={{ color: c.onSurfaceVariant, fontSize: 13, fontWeight: "700" }}>{isPlus ? "رجوع للاشتراك" : "ادفع لاحقًا وتابع الطلب"}</Text>
        </Pressable>
      </ScrollView>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={4000}>
        {toast ?? ""}
      </AppSnackbar>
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
