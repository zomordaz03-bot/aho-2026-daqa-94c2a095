import { SafeModal } from "@/components/SafeModal";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@/components/Icon";
import { BackButton } from "@/components/BackButton";
import { ACCENT, BRAND, ACCENT_CONTAINER } from "@/lib/theme";

/** White page header: round back button, bold title, small subtitle. */
export function PageHeader({ title, subtitle, onBack }: { title: string; subtitle?: string; onBack?: () => void }) {
  const c = useTheme().colors;
  return (
    <SafeAreaView edges={["top"]} style={[s.header, { backgroundColor: c.surface, borderBottomColor: c.outlineVariant }]}>
      <BackButton onPress={onBack} />
      <View style={{ flex: 1 }}>
        <Text style={[s.hTitle, { color: c.onSurface }]}>{title}</Text>
        {!!subtitle && <Text numberOfLines={1} style={[s.hSub, { color: c.onSurfaceVariant }]}>{subtitle}</Text>}
      </View>
    </SafeAreaView>
  );
}

/** Big bold section heading used across checkout, payment and receipt. */
export function BigTitle({ children, action }: { children: string; action?: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={s.bigRow}>
      <Text style={[s.big, { color: c.onSurface }]}>{children}</Text>
      {action}
    </View>
  );
}

/** "لقد وفّرت" strip above the checkout button. */
export function SavedStrip({ amount }: { amount: string }) {
  return (
    <View style={s.saved}>
      <View style={s.savedIcon}>
        <MaterialCommunityIcons name="piggy-bank" size={22} color="#fff" />
      </View>
      <Text style={s.savedText}>
        لقد وفّرت <Text style={s.hl}>{amount}</Text>
      </Text>
    </View>
  );
}

/** "آلية عمل الرسوم" bottom sheet. */
export type FeeBreakdown = {
  itemsCount: number;
  linesCount: number;
  subtotal: string;
  delivery: string;
  discount?: string;
  tax?: string;
  total: string;
  loading?: boolean;
  pickup?: boolean;
};

export function FeesSheet({ visible, onClose, minFee, maxFee, breakdown }: { visible: boolean; onClose: () => void; minFee?: string; maxFee?: string; breakdown?: FeeBreakdown }) {
  const c = useTheme().colors;
  const b = breakdown;
  return (
    <SafeModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="إغلاق" />
      <View style={[s.sheet, { backgroundColor: c.surface }]}>
        <View style={[s.grab, { backgroundColor: c.outlineVariant }]} />
        <Pressable onPress={onClose} style={[s.close, { borderColor: c.outlineVariant }]} accessibilityRole="button" accessibilityLabel="إغلاق">
          <MaterialCommunityIcons name="close" size={20} color={c.onSurface} />
        </Pressable>
        <Text style={[s.big, { color: c.onSurface, marginVertical: 12 }]}>آلية عمل الرسوم</Text>
        {b && (
          <View style={{ borderWidth: 1, borderColor: c.outlineVariant, borderRadius: 14, padding: 14, marginBottom: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: "900", color: c.onSurface, textAlign: "left", marginBottom: 8 }}>
              {`رسوم طلبك الحالي (${b.itemsCount} قطعة · ${b.linesCount} صنف)`}
            </Text>
            <BreakRow label={`المنتجات (${b.itemsCount})`} value={b.subtotal} />
            <BreakRow label="رسوم التوصيل" value={b.pickup ? "مجانًا (استلام بنفسك)" : b.delivery} />
            {!!b.tax && <BreakRow label="ضريبة/خدمة" value={b.tax} />}
            {!!b.discount && <BreakRow label="الخصم" value={`- ${b.discount}`} />}
            <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: c.outline, marginVertical: 8 }} />
            <BreakRow label="الإجمالي قبل الإكرامية" value={b.loading ? "جاري الحساب…" : b.total} bold />
            <Text style={{ fontSize: 12, color: c.onSurfaceVariant, textAlign: "left", marginTop: 6 }}>
              الأرقام دي محسوبة من السيرفر لطلبك بالظبط وبتتحدث مع أي تغيير في الأصناف أو العنوان.
            </Text>
          </View>
        )}
        <FeeItem icon="moped" title="رسوم التوصيل">
          {`بتختلف رسوم التوصيل حسب بُعدك عن المتجر ومنطقتك وعدد الأصناف وحجم الطلب.${minFee && maxFee ? ` بتبدأ من ${minFee} لحد ${maxFee}.` : ""}`}
        </FeeItem>
        <FeeItem icon="storefront-outline" title="استلم بنفسك">
          اختار «استلم بنفسك» ووفّر رسوم التوصيل والإكرامية بالكامل.
        </FeeItem>
        <FeeItem icon="crown-outline" title="AHO Plus">
          مشتركين AHO Plus بيستمتعوا بتوصيل مجاني وعروض حصرية.
        </FeeItem>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
          <Pressable onPress={onClose} style={[s.btn, { backgroundColor: BRAND, flex: 1 }]} accessibilityRole="button">
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>رجوع</Text>
          </Pressable>
        </View>
      </View>
    </SafeModal>
  );
}

function BreakRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
      <Text style={{ fontSize: 14, color: bold ? c.onSurface : c.onSurfaceVariant, fontWeight: bold ? "900" : "500" }}>{label}</Text>
      <Text style={{ fontSize: 14, color: c.onSurface, fontWeight: bold ? "900" : "700" }}>{value}</Text>
    </View>
  );
}

function FeeItem({ icon, title, children }: { icon: string; title: string; children: string }) {
  const c = useTheme().colors;
  return (
    <View style={s.feeRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "800", color: c.onSurface, textAlign: "left" }}>{title}</Text>
        <Text style={{ fontSize: 14, color: c.onSurfaceVariant, textAlign: "left", lineHeight: 22, marginTop: 4 }}>{children}</Text>
      </View>
      <View style={s.feeIcon}>
        <MaterialCommunityIcons name={icon as never} size={30} color={ACCENT} />
      </View>
    </View>
  );
}

/** Dashed tear line for receipt-style cards. */
export function Dashed() {
  const c = useTheme().colors;
  return <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: c.outline, marginVertical: 12 }} />;
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1 },
  hTitle: { fontSize: 20, fontWeight: "900", textAlign: "left" },
  hSub: { fontSize: 13, textAlign: "left" },
  bigRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  big: { fontSize: 22, fontWeight: "900", textAlign: "left" },
  saved: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: ACCENT_CONTAINER, paddingHorizontal: 16, paddingVertical: 10 },
  savedIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center" },
  savedText: { flex: 1, fontSize: 15, fontWeight: "800", color: "#3B2400", textAlign: "left" },
  hl: { backgroundColor: ACCENT_CONTAINER },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 32 },
  grab: { alignSelf: "center", width: 48, height: 5, borderRadius: 99, marginBottom: 8 },
  close: { alignSelf: "flex-end", width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  feeRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, marginBottom: 18 },
  feeIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: "rgba(245,158,11,0.12)", alignItems: "center", justifyContent: "center" },
  btn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
});
