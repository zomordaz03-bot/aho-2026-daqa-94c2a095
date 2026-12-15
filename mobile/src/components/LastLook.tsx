import { SafeModal } from "@/components/SafeModal";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@/components/Icon";
import { AhoLogo } from "@/components/AhoLogo";
import { ACCENT, BRAND, brandTint } from "@/lib/theme";

// "Last look" before an order is sent: the customer sees address, items and
// payment, and the order goes out automatically when the countdown ends
// unless they tap "edit". Nothing is sent to the server until confirm.
export const LAST_LOOK_SECONDS = 5;

export type LastLookItem = { key: string; name: string; quantity: number };

export function LastLook({
  visible, addressTitle, addressLine, items, paymentLabel, paymentIcon, total, onEdit, onConfirm,
}: {
  visible: boolean;
  addressTitle?: string;
  addressLine?: string;
  items: LastLookItem[];
  paymentLabel: string;
  paymentIcon: string;
  total?: string;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  const c = useTheme().colors;
  const [left, setLeft] = useState(LAST_LOOK_SECONDS);
  const progress = useRef(new Animated.Value(0)).current;
  const done = useRef(false);

  useEffect(() => {
    if (!visible) return;
    done.current = false;
    setLeft(LAST_LOOK_SECONDS);
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: LAST_LOOK_SECONDS * 1000, easing: Easing.linear, useNativeDriver: false }).start();
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => { clearInterval(t); progress.stopAnimation(); };
  }, [visible, progress]);

  useEffect(() => {
    if (visible && left === 0 && !done.current) { done.current = true; onConfirm(); }
  }, [left, visible, onConfirm]);

  const confirm = () => { if (done.current) return; done.current = true; onConfirm(); };
  const edit = () => { if (done.current) return; done.current = true; onEdit(); };
  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <SafeModal visible={visible} animationType="slide" onRequestClose={edit} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: brandTint(0.08) }}>
        <View style={styles.hero}>
          <View style={styles.heroAccent} />
          <SafeAreaView edges={["top"]} style={{ alignItems: "center", paddingTop: 18 }}>
            <AhoLogo size={64} />
          </SafeAreaView>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0 }} style={{ marginTop: -56 }}>
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <Text style={[styles.title, { color: c.onSurface }]}>نظرة أخيرة...</Text>
            {!!addressTitle && (
              <Row icon="map-marker" bg={brandTint(0.1)} color={BRAND}>
                <Text style={[styles.strong, { color: c.onSurface }]}>{addressTitle}</Text>
                {!!addressLine && <Text style={[styles.sub, { color: c.onSurfaceVariant }]}>{addressLine}</Text>}
              </Row>
            )}
            {items.map((it) => (
              <View key={it.key} style={[styles.row, styles.divider, { borderTopColor: c.outlineVariant }]}>
                <View style={[styles.iconBox, { backgroundColor: brandTint(0.1) }]}>
                  <Text style={{ fontWeight: "900", color: BRAND }}>{it.quantity}</Text>
                </View>
                <Text style={[styles.strong, { color: c.onSurface, flex: 1, textAlign: "left" }]} numberOfLines={2}>{it.name}</Text>
              </View>
            ))}
            <Row icon={paymentIcon} bg="rgba(255,149,0,0.14)" color={ACCENT} divider>
              <Text style={[styles.strong, { color: c.onSurface }]}>{paymentLabel}</Text>
              {!!total && <Text style={[styles.sub, { color: c.onSurfaceVariant }]}>الإجمالي {total}</Text>}
            </Row>
          </View>
        </ScrollView>
        <SafeAreaView edges={["bottom"]} style={[styles.bottom, { backgroundColor: c.surface }]}>
          <View style={[styles.track, { backgroundColor: c.surfaceVariant }]}>
            <Animated.View style={[styles.bar, { width }]} />
          </View>
          <Pressable onPress={edit} style={[styles.outline, { borderColor: c.outlineVariant }]} accessibilityRole="button">
            <Text style={{ fontSize: 16, fontWeight: "800", color: c.onSurface }}>{`تعديل الطلب (00:0${left})`}</Text>
          </Pressable>
          <Pressable onPress={confirm} style={styles.primary} accessibilityRole="button">
            <Text style={{ fontSize: 17, fontWeight: "900", color: "#fff" }}>كل شيء تمام</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </SafeModal>
  );
}

function Row({ icon, bg, color, divider, children }: { icon: string; bg: string; color: string; divider?: boolean; children: React.ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={[styles.row, divider && [styles.divider, { borderTopColor: c.outlineVariant }]]}>
      <View style={[styles.iconBox, { backgroundColor: bg }]}>
        <MaterialCommunityIcons name={icon as never} size={22} color={color} />
      </View>
      <View style={{ flex: 1, alignItems: "flex-start" }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 200, backgroundColor: BRAND, overflow: "hidden" },
  heroAccent: { position: "absolute", bottom: 0, left: 0, right: 0, height: 4, backgroundColor: ACCENT },
  card: { borderRadius: 28, padding: 20, elevation: 4, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  title: { fontSize: 24, fontWeight: "900", textAlign: "left", marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  iconBox: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  strong: { fontSize: 16, fontWeight: "800", textAlign: "left" },
  sub: { fontSize: 13, marginTop: 4, textAlign: "left" },
  bottom: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 12, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  track: { height: 5, borderRadius: 3, overflow: "hidden", marginBottom: 4 },
  bar: { height: 5, borderRadius: 3, backgroundColor: BRAND },
  outline: { height: 54, borderRadius: 27, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  primary: { height: 56, borderRadius: 28, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center" },
});
