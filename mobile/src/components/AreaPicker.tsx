import { SafeModal } from "@/components/SafeModal";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@/components/Icon";
import { serviceGovernorates, normAr, sameGovernorate, type Governorate } from "@/lib/egypt-governorates";
import { ACCENT, BRAND, brandTint } from "@/lib/theme";
import type { Zone } from "@/lib/types";
import { dirIcon } from "@/lib/direction";

type Props = {
  zones: Zone[];
  governorate: string | null;
  zoneId: string;
  onGovernorate: (g: Governorate) => void;
  onZone: (z: Zone) => void;
  error?: string;
};

/**
 * Two clear fields (governorate → area) that open a searchable full-screen list.
 * Only governorates with server-listed service areas are selectable.
 */
export default function AreaPicker({ zones, governorate, zoneId, onGovernorate, onZone, error }: Props) {
  const c = useTheme().colors;
  const [open, setOpen] = useState<null | "gov" | "zone">(null);
  const [q, setQ] = useState("");

  const serviceZones = useMemo(() => zones.filter((z) => z.deliverable !== false), [zones]);
  const served = (name: string) => serviceZones.some((z) => sameGovernorate(z.governorateAr, name));
  const govZones = useMemo(
    () => governorate ? serviceZones.filter((z) => sameGovernorate(z.governorateAr, governorate)) : serviceZones,
    [serviceZones, governorate],
  );
  const zone = serviceZones.find((z) => z._id === zoneId);

  const govList = useMemo(() => {
    const n = normAr(q);
    return serviceGovernorates(serviceZones).filter((g) => !n || normAr(g.nameAr).includes(n) || g.nameEn.toLowerCase().includes(n));
  }, [q, serviceZones]);
  const zoneList = useMemo(() => {
    const n = normAr(q);
    // While searching, look across all served areas so typing "أجا" works from anywhere.
    const src = n ? serviceZones : govZones;
    return src.filter((z) => !n || normAr(z.nameAr).includes(n));
  }, [q, serviceZones, govZones]);

  const close = () => {
    setOpen(null);
    setQ("");
  };
  const govServed = governorate ? served(governorate) : true;

  const Field = ({ icon, label, value, placeholder, onPress, disabled }: { icon: string; label: string; value?: string; placeholder: string; onPress: () => void; disabled?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.field, { borderColor: value ? BRAND : c.outlineVariant, backgroundColor: c.surface, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.iconBox, { backgroundColor: value ? BRAND : c.surfaceVariant }]}>
        <MaterialCommunityIcons name={icon as never} size={20} color={value ? "#fff" : c.onSurfaceVariant} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 11, color: c.onSurfaceVariant }}>{label}</Text>
        <Text style={{ fontSize: 15, fontWeight: value ? "800" : "500", color: value ? c.onSurface : c.onSurfaceVariant }} numberOfLines={1}>
          {value || placeholder}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-down" size={22} color={c.onSurfaceVariant} />
    </Pressable>
  );

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field icon="map-outline" label="المحافظة" value={governorate ?? undefined} placeholder="اختار المحافظة" onPress={() => setOpen("gov")} />
        </View>
        <View style={{ flex: 1 }}>
          <Field icon="map-marker-radius-outline" label="المنطقة" value={zone?.nameAr} placeholder="اختار المنطقة" onPress={() => setOpen("zone")} disabled={!govServed && !zone} />
        </View>
      </View>
      {!govServed && (
        <View style={[styles.note, { backgroundColor: "rgba(245,158,11,0.12)" }]}>
          <MaterialCommunityIcons name="clock-outline" size={18} color={ACCENT} />
          <Text style={{ flex: 1, fontSize: 12, color: c.onSurface }}>
            المنطقة دي مش متاحة للتوصيل حاليًا. اختار منطقة من مناطق الخدمة المتاحة.
          </Text>
        </View>
      )}
      {!!error && <Text style={{ color: c.error, fontSize: 12 }}>{error}</Text>}

      <SafeModal visible={open !== null} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top", "bottom"]}>
          <View style={styles.sheetHead}>
            <Pressable onPress={close} hitSlop={12} accessibilityLabel="رجوع" accessibilityRole="button">
              <MaterialCommunityIcons name={dirIcon("arrow-right")} size={24} color={c.onSurface} />
            </Pressable>
            <Text style={{ fontSize: 18, fontWeight: "800", flex: 1 }}>
              {open === "gov" ? "اختار المحافظة" : `مناطق ${governorate ?? ""}`}
            </Text>
          </View>
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <TextInput
              mode="outlined"
              placeholder={open === "gov" ? "ابحث عن محافظة…" : "ابحث عن منطقة…"}
              value={q}
              onChangeText={setQ}
              left={<TextInput.Icon icon="magnify" />}
              right={q ? <TextInput.Icon icon="close" onPress={() => setQ("")} /> : undefined}
              outlineStyle={{ borderRadius: 14 }}
              autoFocus={false}
            />
          </View>

          {open === "gov" ? (
            <FlatList
              data={govList}
              keyExtractor={(g) => g.nameAr}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 8 }}
              ListEmptyComponent={<Text style={{ textAlign: "center", color: c.onSurfaceVariant, marginTop: 24 }}>مفيش محافظات متاحة مطابقة</Text>}
              renderItem={({ item: g }) => {
                const active = sameGovernorate(g.nameAr, governorate);
                return (
                  <Pressable
                    onPress={() => {
                      onGovernorate(g);
                      setQ("");
                      setOpen("zone");
                    }}
                    style={[styles.row, { borderColor: active ? BRAND : c.outlineVariant, backgroundColor: active ? brandTint(0.08) : c.surface }]}
                  >
                    <MaterialCommunityIcons name="check-decagram" size={20} color={BRAND} />
                    <Text style={{ flex: 1, fontSize: 15, fontWeight: active ? "800" : "600" }}>{g.nameAr}</Text>
                    <View style={[styles.badge, { backgroundColor: brandTint(0.1) }]}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: BRAND }}>متاح</Text>
                    </View>
                  </Pressable>
                );
              }}
            />
          ) : (
            <FlatList
              data={zoneList}
              keyExtractor={(z) => z._id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 8 }}
              ListEmptyComponent={<Text style={{ textAlign: "center", color: c.onSurfaceVariant, marginTop: 24 }}>مفيش مناطق مطابقة</Text>}
              renderItem={({ item: z }) => {
                const active = z._id === zoneId;
                return (
                  <Pressable
                    onPress={() => {
                      onZone(z);
                      close();
                    }}
                    style={[styles.row, { borderColor: active ? ACCENT : c.outlineVariant, backgroundColor: active ? "rgba(245,158,11,0.12)" : c.surface }]}
                  >
                    <MaterialCommunityIcons name="map-marker" size={20} color={active ? ACCENT : BRAND} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: active ? "800" : "600" }}>{z.nameAr}</Text>
                      {q && z.governorateAr ? <Text style={{ fontSize: 11, color: c.onSurfaceVariant }}>{z.governorateAr}</Text> : null}
                    </View>
                    {active && <MaterialCommunityIcons name="check-circle" size={22} color={ACCENT} />}
                  </Pressable>
                );
              }}
            />
          )}
        </SafeAreaView>
      </SafeModal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 16, borderWidth: 1.5, minHeight: 64 },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 8, padding: 10, borderRadius: 12, alignItems: "center" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
});
