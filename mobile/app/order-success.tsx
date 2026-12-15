import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, Text, Vibration, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import { usePushPermission } from "@/lib/push-permission";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { MaterialCommunityIcons } from "@/components/Icon";
import { formatEGP } from "@/lib/format";
import { pickupCode } from "@/lib/fulfillment";
import { useCart } from "@/lib/cart";
import { usePrefs } from "@/lib/prefs";
import { ACCENT, BRAND, shadow, brandTint } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";
import { JourneyBar } from "@/components/OrderTracking";

export default function OrderSuccess() {
  const c = useTheme().colors;
  const router = useRouter();
  const { t } = usePrefs();
  const { status: pushStatus, busy: pushBusy, request: requestPush } = usePushPermission();
  const params = useLocalSearchParams<{ orderId?: string; amount?: string; method?: string; pickup?: string; code?: string; prescription?: string }>();
  const next = useCart();
  const pickup = params.pickup === "1";
  const prescriptionOnly = params.prescription === "1";
  const amount = Number(params.amount ?? 0) || 0;

  useEffect(() => {
    Vibration.vibrate(40);
  }, []);

  const insets = useSafeAreaInsets();
  const methodLabel =
    params.method === "wallet" ? "AHO Pay" : params.method === "card" ? t("بطاقة / دفع أونلاين", "Online payment") : pickup ? t("كاش في الفرع", "Cash at store") : t("كاش عند الاستلام", "Cash on delivery");

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.hero}>
        <SafeAreaView edges={["top"]} style={{ alignItems: "flex-start", paddingHorizontal: 8 }}>
          <BackButton color="#fff" onPress={() => router.replace("/(tabs)/home")} />
        </SafeAreaView>
        {(["star-four-points", "star-four-points-outline", "creation"] as const).map((n, i) => (
          <MaterialCommunityIcons key={n} name={n} size={34 + i * 8} color="rgba(255,255,255,0.18)" style={{ position: "absolute", top: 60 + i * 30, left: 30 + i * 110 }} />
        ))}
        <Animated.View entering={ZoomIn.duration(420)} style={styles.badge}>
          <MaterialCommunityIcons name="check-bold" size={56} color={BRAND} />
        </Animated.View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
        <Animated.View entering={FadeInDown.delay(120).duration(320)} style={[styles.card, { backgroundColor: c.surface }, shadow.card]}>
          <Text style={[styles.title, { color: c.onSurface }]}>{t("تم تقديم طلبك بنجاح!", "Your order is in!")}</Text>
          <Text style={[styles.sub, { color: c.onSurfaceVariant }]}>
            {prescriptionOnly
              ? t("الصيدلي بيراجع الروشتة وهيتواصل معاك لو محتاج توضيح.", "The pharmacist is reviewing your prescription.")
              : t("استلمنا طلبك ✨ المتجر بيراجعه دلوقتي وهنبلغك بكل جديد.", "The store is reviewing it now.")}
          </Text>
          {!prescriptionOnly && !pickup && <JourneyBar phase={0} />}
        </Animated.View>

        <Animated.View entering={FadeIn.delay(260)} style={[styles.card, { backgroundColor: c.surface, gap: 12 }]}>
          {!!params.orderId && <Row label={t("رقم الطلب", "Order number")} value={`#${String(params.orderId).slice(-6)}`} />}
          {prescriptionOnly && <Row label={t("الإجمالي", "Total")} value={t("بعد مراجعة الصيدلي", "After review")} />}
          {amount > 0 && <Row label={t("المبلغ الإجمالي", "Total")} value={formatEGP(amount)} bold />}
          <Row label={t("طريقة الدفع", "Payment")} value={methodLabel} />
          {pickup ? (
            <>
              <Row label={t("طريقة الاستلام", "Fulfillment")} value={t("استلم بنفسك", "Self pickup")} />
              {!!params.orderId && (
                <View style={styles.code}>
                  <Text style={{ color: c.onSurfaceVariant }}>{t("كود الاستلام — قوله للكاشير", "Pickup code")}</Text>
                  <Text style={{ fontSize: 34, fontWeight: "900", letterSpacing: 8, color: BRAND }}>{params.code || pickupCode(String(params.orderId))}</Text>
                </View>
              )}
            </>
          ) : !prescriptionOnly ? (
            <Row label={t("وقت التوصيل المتوقع", "ETA")} value={`25 - 45 ${t("دقيقة", "min")}`} />
          ) : null}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(360)} style={{ gap: 10 }}>
          <Pressable disabled={!params.orderId} onPress={() => router.replace(`/order/${params.orderId}`)} style={[styles.btn, { backgroundColor: BRAND }]} accessibilityRole="button">
            <MaterialCommunityIcons name="map-marker-path" size={20} color="#fff" />
            <Text style={styles.btnText}>{pickup ? t("متابعة تجهيز الطلب", "Follow preparation") : t("تتبّع الطلب", "Track order")}</Text>
          </Pressable>
          {(next.lines.length > 0 || next.prescription) && (
            <Pressable onPress={() => router.replace("/checkout")} style={[styles.btn, { backgroundColor: ACCENT }]} accessibilityRole="button">
              <Text style={[styles.btnText, { color: "#1F1300" }]}>{`كمّل طلب «${next.storeName ?? "المتجر التاني"}»`}</Text>
            </Pressable>
          )}
          {!!params.orderId && (
            <Pressable onPress={() => router.push(`/receipt/${params.orderId}`)} style={[styles.btn, styles.outline, { borderColor: c.outline }]} accessibilityRole="button">
              <Text style={[styles.btnText, { color: c.onSurface }]}>{t("عرض الإيصال", "View receipt")}</Text>
            </Pressable>
          )}
          {pushStatus !== null && pushStatus !== "granted" && <Button mode="outlined" icon="bell-ring-outline" loading={pushBusy} disabled={pushBusy} onPress={() => { void requestPush(); }}>{t("فعّل إشعارات الطلبات", "Turn on order notifications")}</Button>}
          <Pressable onPress={() => router.replace("/(tabs)/home")} style={{ alignItems: "center", padding: 12 }} accessibilityRole="button">
            <Text style={{ fontWeight: "800", color: c.onSurfaceVariant }}>{t("رجوع للرئيسية", "Back to home")}</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={styles.row}>
      <Text style={{ fontSize: 15, color: c.onSurfaceVariant }}>{label}</Text>
      <Text style={{ fontSize: bold ? 18 : 15, fontWeight: "900", color: c.onSurface }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: BRAND, height: 230, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, alignItems: "center", overflow: "hidden" },
  badge: { position: "absolute", bottom: 40, width: 104, height: 104, borderRadius: 52, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 6, borderColor: ACCENT },
  content: { padding: 16, gap: 14, marginTop: -24 },
  card: { borderRadius: 22, padding: 18 },
  title: { fontSize: 22, fontWeight: "900", textAlign: "center" },
  sub: { fontSize: 14, textAlign: "center", marginTop: 6, lineHeight: 22 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  code: { alignItems: "center", gap: 4, borderRadius: 14, padding: 12, backgroundColor: brandTint(0.06) },
  btn: { height: 56, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  outline: { backgroundColor: "transparent", borderWidth: 1 },
});
