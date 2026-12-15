import { SafeModal } from "@/components/SafeModal";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { AppImage } from "@/components/AppImage";
import { ACCENT, BRAND, shadow, brandTint } from "@/lib/theme";
import type { OrderStatus } from "@/lib/types";
import { dirIcon } from "@/lib/direction";

/** Four-stop journey: received → store → on the road → delivered. */
export function orderPhase(status: OrderStatus): number {
  if (status === "delivered") return 3;
  if (["picked_up", "on_the_way", "arrived"].includes(status)) return 2;
  if (["preparing", "ready", "assigned"].includes(status)) return 1;
  return 0;
}

const STAGE: Partial<Record<OrderStatus, [string, string]>> = {
  pending: ["تم تقديم الطلب", "استلمنا طلبك ✨ هنتابع مع المتجر ونبلغك بأي جديد"],
  accepted: ["المتجر أكّد طلبك", "هيبدأ التحضير حالًا"],
  preparing: ["بيتم تحضير طلبك", "المتجر بيجهز طلبك دلوقتي"],
  ready: ["طلبك جاهز", "بندوّر على أقرب كابتن يستلمه"],
  assigned: ["بيتم تحضير طلبك", "الكابتن في طريقه لاستلام طلبك"],
  picked_up: ["الكابتن استلم طلبك", "خارج من المتجر ليك"],
  on_the_way: ["طلبك في الطريق إليك", "الكابتن في طريقه إليك الآن"],
  arrived: ["الكابتن وصل!", "استعد لاستلام طلبك"],
  delivered: ["تم التوصيل في الوقت المحدد 🙌", "استمتع بطلبك!"],
};

/** Self-pickup orders have no driver, so no stage may mention one. */
const PICKUP_STAGE: Partial<Record<OrderStatus, [string, string]>> = {
  ready: ["طلبك جاهز للاستلام", "تعالى الفرع وقول كود الاستلام للكاشير"],
  assigned: ["طلبك جاهز للاستلام", "تعالى الفرع وقول كود الاستلام للكاشير"],
  picked_up: ["استلمت طلبك من الفرع", "بالهنا والشفا!"],
  on_the_way: ["استلمت طلبك من الفرع", "بالهنا والشفا!"],
  arrived: ["استلمت طلبك من الفرع", "بالهنا والشفا!"],
  delivered: ["استلمت طلبك من الفرع 🙌", "بالهنا والشفا!"],
};

export function stageText(status: OrderStatus, rider?: string, pickup = false): [string, string] {
  const [t, s] = (pickup ? PICKUP_STAGE[status] : undefined) ?? STAGE[status] ?? ["جاري متابعة طلبك", ""];
  return [t, rider ? s.replace("الكابتن", rider) : s];
}

const NODES = ["check", "storefront-outline", "moped", "map-marker"] as const;

/** Horizontal 4-stop progress (RTL: starts from the right). */
export function JourneyBar({ phase }: { phase: number }) {
  const c = useTheme().colors;
  const off = c.outlineVariant;
  return (
    <View style={s.bar}>
      {NODES.map((icon, i) => {
        const reached = i <= phase;
        const isCheck = i === 0;
        return (
          <View key={icon} style={[s.barSeg, i === NODES.length - 1 && { flex: 0 }]}>
            {isCheck ? (
              <View style={[s.checkDot, { backgroundColor: ACCENT }]}>
                <MaterialCommunityIcons name="check" size={13} color="#fff" />
              </View>
            ) : (
              <MaterialCommunityIcons name={icon as never} size={20} color={reached ? ACCENT : off} />
            )}
            {i < NODES.length - 1 && (
              <View style={[s.track, { backgroundColor: off }]}>
                <View style={{ height: "100%", borderRadius: 99, backgroundColor: ACCENT, width: i < phase ? "100%" : i === phase && phase < 3 ? "18%" : "0%" }} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** White status card that floats over the blue hero (or the map). */
export function StatusCard({
  status,
  cancelled,
  etaMinutes,
  logo,
  riderName,
  pickup = false,
  onOpenUpdates,
}: {
  pickup?: boolean;
  status: OrderStatus;
  cancelled: boolean;
  etaMinutes?: number | null;
  logo?: string;
  riderName?: string;
  onOpenUpdates: () => void;
}) {
  const c = useTheme().colors;
  const delivered = status === "delivered";
  const [title, sub] = cancelled ? ["الطلب اتلغى", "لو اتخصم منك فلوس هترجع لمحفظتك"] : stageText(status, riderName, pickup);
  const heading = cancelled
    ? "تم إلغاء الطلب"
    : delivered
      ? title
      : etaMinutes != null
        ? pickup ? `جاهز خلال ${Math.max(1, etaMinutes)} - ${Math.max(1, etaMinutes) + 10} دقيقة` : `يصل خلال ${Math.max(1, etaMinutes)} - ${Math.max(1, etaMinutes) + 10} دقيقة`
        : pickup ? "بنحسب وقت التجهيز" : "بنحسب وقت الوصول";
  return (
    <Pressable onPress={onOpenUpdates} accessibilityRole="button" accessibilityLabel="آخر تحديثات طلبك" style={[s.card, { backgroundColor: c.surface }, shadow.card]}>
      <View style={s.cardTop}>
        <View style={s.logoBox}>
          {logo ? <AppImage uri={logo} style={s.logo} /> : <MaterialCommunityIcons name="storefront" size={24} color={BRAND} />}
        </View>
        <Text style={[s.eta, { color: c.onSurface }]}>{heading}</Text>
        {!cancelled && !delivered && (
          <View style={s.onTime}>
            <Text style={s.onTimeText}>في الموعد</Text>
          </View>
        )}
      </View>
      {!cancelled && <JourneyBar phase={orderPhase(status)} />}
      <View style={s.cardBottom}>
        <View style={{ flex: 1 }}>
          <Text style={[s.stage, { color: c.onSurface }]}>{delivered ? sub : title}</Text>
          {!delivered && !!sub && <Text style={[s.sub, { color: c.onSurfaceVariant }]}>{sub}</Text>}
        </View>
        <MaterialCommunityIcons name={dirIcon("chevron-left")} size={26} color={c.onSurface} />
      </View>
    </Pressable>
  );
}

const TIMELINE: { status: OrderStatus; label: (store: string) => string }[] = [
  { status: "pending", label: () => "استلمنا الطلب" },
  { status: "accepted", label: (st) => `${st} أكّد طلبك` },
  { status: "assigned", label: () => "تم العثور على كابتن" },
  { status: "preparing", label: () => "جاري تجهيز طلبك" },
  { status: "picked_up", label: (st) => `الكابتن استلم الطلب من ${st}` },
  { status: "on_the_way", label: () => "الطلب في الطريق" },
  { status: "delivered", label: () => "الكابتن سلّم طلبك" },
];
const PICKUP_TIMELINE: typeof TIMELINE = [
  { status: "pending", label: () => "استلمنا الطلب" },
  { status: "accepted", label: (st) => `${st} أكّد طلبك` },
  { status: "preparing", label: () => "جاري تجهيز طلبك" },
  { status: "ready", label: () => "طلبك جاهز للاستلام من الفرع" },
  { status: "delivered", label: (st) => `استلمت طلبك من ${st}` },
];
const PICKUP_RANK: Record<string, number> = { pending: 0, accepted: 1, preparing: 2, ready: 3, assigned: 3, picked_up: 4, on_the_way: 4, arrived: 4, delivered: 4 };
const RANK: Record<string, number> = { pending: 0, accepted: 1, preparing: 3, ready: 3, assigned: 2, picked_up: 4, on_the_way: 5, arrived: 5, delivered: 6 };

/** Bottom sheet "إليك آخر تحديثات طلبك" with a vertical timeline. */
export function UpdatesSheet({ visible, onClose, status, storeName, createdAt, pickup = false }: { visible: boolean; onClose: () => void; status: OrderStatus; storeName: string; createdAt?: string; pickup?: boolean }) {
  const steps = pickup ? PICKUP_TIMELINE : TIMELINE;
  const c = useTheme().colors;
  const cur = (pickup ? PICKUP_RANK : RANK)[status] ?? 0;
  const time = createdAt ? new Date(createdAt).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : "";
  return (
    <SafeModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="إغلاق" />
      <View style={[s.sheet, { backgroundColor: c.surface }]}>
        <View style={[s.grab, { backgroundColor: c.outlineVariant }]} />
        <Pressable onPress={onClose} style={[s.close, { borderColor: c.outlineVariant }]} accessibilityRole="button" accessibilityLabel="إغلاق">
          <MaterialCommunityIcons name="close" size={20} color={c.onSurface} />
        </Pressable>
        <Text style={[s.sheetTitle, { color: c.onSurface }]}>إليك آخر تحديثات طلبك</Text>
        {steps.map((t, i) => {
          const done = i < cur || (i === cur && status === "delivered");
          const active = i === cur && status !== "delivered";
          const next = i === cur + 1;
          return (
            <View key={t.status} style={s.tlRow}>
              <View style={s.tlCol}>
                <View style={[s.tlDot, done ? { backgroundColor: BRAND, borderColor: BRAND } : active ? { borderColor: ACCENT, borderWidth: 3 } : next ? { borderColor: c.onSurface, borderWidth: 2 } : { borderColor: c.outlineVariant, width: 10, height: 10 }]}>
                  {done && <MaterialCommunityIcons name="check" size={13} color="#fff" />}
                </View>
                {i < steps.length - 1 && <View style={[s.tlLine, { backgroundColor: done ? BRAND : c.outlineVariant }]} />}
              </View>
              <Text style={[s.tlText, { color: done || active || next ? c.onSurface : c.onSurfaceVariant, fontWeight: done || active ? "800" : next ? "700" : "500" }]}>{t.label(storeName)}</Text>
              {i === 0 && !!time && <Text style={{ color: c.onSurfaceVariant, fontSize: 13 }}>{time}</Text>}
            </View>
          );
        })}
      </View>
    </SafeModal>
  );
}

/** Light "section" title used down the tracking page. */
export function SectionTitle({ children }: { children: string }) {
  const c = useTheme().colors;
  return <Text style={{ fontSize: 22, fontWeight: "900", color: c.onSurface, textAlign: "left", marginTop: 8 }}>{children}</Text>;
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", marginTop: 16, marginBottom: 6 },
  barSeg: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  track: { flex: 1, height: 4, borderRadius: 99, overflow: "hidden", marginEnd: 6 },
  checkDot: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: 22, padding: 16 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoBox: { width: 46, height: 46, borderRadius: 12, backgroundColor: brandTint(0.08), alignItems: "center", justifyContent: "center", overflow: "hidden" },
  logo: { width: 46, height: 46 },
  eta: { flex: 1, fontSize: 20, fontWeight: "900", textAlign: "left", lineHeight: 28 },
  onTime: { backgroundColor: "#DCFCE7", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  onTimeText: { color: "#047857", fontSize: 12, fontWeight: "800" },
  cardBottom: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  stage: { fontSize: 18, fontWeight: "900", textAlign: "left" },
  sub: { fontSize: 14, marginTop: 4, textAlign: "left", lineHeight: 22 },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36 },
  grab: { alignSelf: "center", width: 48, height: 5, borderRadius: 99, marginBottom: 8 },
  close: { alignSelf: "flex-end", width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  sheetTitle: { fontSize: 22, fontWeight: "900", textAlign: "left", marginVertical: 12 },
  tlRow: { flexDirection: "row", gap: 12, minHeight: 56 },
  tlCol: { alignItems: "center", width: 24 },
  tlDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center", marginTop: 2 },
  tlLine: { width: 2, flex: 1 },
  tlText: { flex: 1, fontSize: 15, textAlign: "left", marginTop: 2 },
});
