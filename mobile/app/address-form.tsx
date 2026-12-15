import { AppSnackbar } from "@/components/AppSnackbar";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Appbar, Button, HelperText, Text, TextInput, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LocationPicker from "@/components/LocationPicker";
import AddressSearch from "@/components/AddressSearch";
import { MaterialCommunityIcons } from "@/components/Icon";
import AreaPicker from "@/components/AreaPicker";
import { sameGovernorate } from "@/lib/egypt-governorates";
import { Skeleton } from "@/components/States";
import {
  addressesApi,
  addressesQuery,
  setSelectedAddressId,
  validateAddress,
  type AddressInput,
} from "@/lib/addresses";
import { zonesQuery } from "@/lib/queries";
import { addressCoverageError, zoneAtPoint } from "@/lib/service-coverage";
import { addressFromPoint, detectLocation, getDetectedLocation } from "@/lib/geo";
import { ACCENT, BRAND } from "@/lib/theme";
import { addressMapHeight } from "@/lib/address-layout";
import { dirIcon } from "@/lib/direction";

/**
 * Full-screen address form (replaces the old pop-up dialog, which could close
 * the app on some phones). New addresses start from the customer's detected
 * location and the nearest area is picked automatically.
 */
export default function AddressForm() {
  const theme = useTheme();
  const { height: winHeight } = useWindowDimensions();
  const c = theme.colors;
  const hintStyle = { fontSize: 12, color: c.onSurfaceVariant, marginBottom: 6 } as const;
  // Keep the map small so the fields below stay visible on the first screen.
  const mapHeight = addressMapHeight(winHeight);
  const router = useRouter();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const list = useQuery(addressesQuery());
  const zones = useQuery(zonesQuery());
  const editing = useMemo(() => (id ? (list.data ?? []).find((a) => a._id === id) ?? null : null), [id, list.data]);

  const [form, setForm] = useState<AddressInput>(() => {
    const geo = getDetectedLocation();
    return {
      label: "",
      line1: geo?.street && geo.street.length >= 8 ? geo.street : "",
      line2: "",
      zoneId: geo?.zoneId ?? "",
      lat: geo?.lat,
      lng: geo?.lng,
    };
  });
  const [touched, setTouched] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** Once the customer taps an area themselves we stop auto-picking it from the pin. */
  const manualZone = useRef(false);
  const [jump, setJump] = useState<{ lat: number; lng: number } | null>(null);
  const loadedEdit = useRef(false);

  useEffect(() => {
    if (!editing || loadedEdit.current) return;
    loadedEdit.current = true;
    manualZone.current = true;
    setForm({
      label: editing.label ?? "",
      line1: editing.line1,
      line2: editing.line2 ?? "",
      zoneId: typeof editing.zoneId === "string" ? editing.zoneId : (editing.zoneId?._id ?? ""),
      isDefault: editing.isDefault,
      lat: editing.lat,
      lng: editing.lng,
    });
  }, [editing]);

  // Brand-new address with no detected location yet → try once now.
  useEffect(() => {
    if (id || getDetectedLocation()) return;
    detectLocation().then((geo) => {
      if (!geo) return;
      setJump({ lat: geo.lat, lng: geo.lng });
      setForm((f) => ({
        ...f,
        lat: geo.lat,
        lng: geo.lng,
        zoneId: f.zoneId || geo.zoneId || "",
        line1: f.line1 || (geo.street && geo.street.length >= 8 ? geo.street : ""),
      }));
    });
  }, [id]);

  const allZones = zones.data ?? [];
  const selectedZone = allZones.find((z) => z._id === form.zoneId);
  const [gov, setGov] = useState<string | null>(() => id ? null : getDetectedLocation()?.governorateAr ?? null);
  const activeGov = gov ?? selectedZone?.governorateAr ?? null;
  useEffect(() => {
    if (id || manualZone.current || !zones.data) return;
    setForm((previous) => {
      if (typeof previous.lat !== "number" || typeof previous.lng !== "number") return previous;
      const match = zoneAtPoint({ lat: previous.lat, lng: previous.lng }, zones.data);
      const zoneId = match?._id ?? "";
      return zoneId === previous.zoneId ? previous : { ...previous, zoneId };
    });
  }, [id, zones.data]);

  // The pin fills the address text, but the customer may type it by hand instead.
  const [locating, setLocating] = useState(false);
  const manualLine = useRef(false);
  const geoSeq = useRef(0);
  useEffect(() => {
    if (typeof form.lat !== "number" || typeof form.lng !== "number") return;
    if (manualLine.current) return;
    if (editing && form.lat === editing.lat && form.lng === editing.lng && form.line1) return;
    const seq = ++geoSeq.current;
    setLocating(true);
    const z = allZones.find((x) => x._id === form.zoneId);
    const t = setTimeout(() => {
      addressFromPoint(form.lat as number, form.lng as number, z)
        .then((line1) => {
          if (seq === geoSeq.current) setForm((f) => ({ ...f, line1 }));
        })
        .catch(() => {})
        .finally(() => seq === geoSeq.current && setLocating(false));
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.lat, form.lng, form.zoneId, allZones.length]);

  const onPin = (p: { lat: number; lng: number }) => {
    // Dragging the map means "use the map", so the pin's address fills the field again.
    manualLine.current = false;
    const z = zoneAtPoint(p, allZones);
    setGov(z?.governorateAr ?? null);
    setForm((f) => {
      const next = { ...f, lat: p.lat, lng: p.lng };
      if (!manualZone.current || !z || z._id !== f.zoneId) {
        next.zoneId = z?._id ?? "";
      }
      return next;
    });
  };

  const errors = useMemo(() => validateAddress(form, list.data ?? [], editing?._id), [form, list.data, editing?._id]);
  const valid = Object.keys(errors).length === 0;

  const save = useMutation({
    mutationFn: async (input: AddressInput) => {
      const fresh = await qc.fetchQuery({ ...zonesQuery(), staleTime: 0 });
      const issue = addressCoverageError(input.zoneId, { lat: input.lat ?? NaN, lng: input.lng ?? NaN }, fresh);
      if (issue) throw new Error(issue);
      return editing ? addressesApi.update(editing._id, input) : addressesApi.create(input);
    },
    onSuccess: async (saved) => {
      if (saved?._id) setSelectedAddressId(saved._id);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["addresses"] }),
        qc.invalidateQueries({ queryKey: ["me"] }),
      ]);
      if (router.canGoBack()) router.back();
      else router.replace("/addresses");
    },
    onError: (e: Error) => setToast(e.message || "تعذّر حفظ العنوان"),
  });

  const submit = async () => {
    setTouched(true);
    const coverageError = addressCoverageError(form.zoneId, { lat: form.lat ?? NaN, lng: form.lng ?? NaN }, allZones);
    if (coverageError) return setToast(coverageError);
    if (!selectedZone || selectedZone.deliverable === false) {
      setToast("اختار منطقة من مناطق الخدمة المتاحة");
      return;
    }
    // Saving while the street name is still resolving used to be blocked
    // ("حرّك الدبوس"), which felt like the add button did nothing.
    if (!form.line1 && typeof form.lat === "number" && typeof form.lng === "number") {
      const z = allZones.find((x) => x._id === form.zoneId);
      const line1 = await addressFromPoint(form.lat, form.lng, z).catch(() => "");
      if (line1) {
        geoSeq.current++;
        setLocating(false);
        setForm((f) => ({ ...f, line1 }));
        const next = { ...form, line1 };
        const errs = validateAddress(next, list.data ?? [], editing?._id);
        if (Object.keys(errs).length) return setToast(Object.values(errs)[0] ?? "راجع بيانات العنوان");
        return save.mutate({ ...next, label: next.label?.trim() || undefined, line2: next.line2?.trim() || undefined });
      }
    }
    if (!valid) {
      setToast(Object.values(errors)[0] ?? "راجع بيانات العنوان");
      return;
    }
    save.mutate({
      ...form,
      label: form.label?.trim() || undefined,
      line1: form.line1.trim(),
      line2: form.line2?.trim() || undefined,
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["bottom"]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع" onPress={() => (router.canGoBack() ? router.back() : router.replace("/addresses"))} />
        <Appbar.Content title={id ? "تعديل العنوان" : "عنوان جديد"} />
      </BrandAppbar>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <AddressSearch point={typeof form.lat === "number" && typeof form.lng === "number" ? { lat: form.lat, lng: form.lng } : null} onSelect={(result) => {
            geoSeq.current++;
            manualLine.current = true;
            manualZone.current = false;
            setLocating(false);
            const point = { lat: result.lat, lng: result.lng };
            const zone = zoneAtPoint(point, allZones);
            setGov(zone?.governorateAr ?? null);
            setForm((previous) => ({ ...previous, ...point, line1: result.label, zoneId: zone?._id ?? "" }));
            setJump(point);
          }} />
          <Text style={styles.label}>المكان على الخريطة</Text>
          <Text style={hintStyle}>حرّك الدبوس على الخريطة، أو اكتب العنوان يدويًا تحت</Text>
          <LocationPicker
            key={editing?._id ?? "new"}
            value={typeof form.lat === "number" && typeof form.lng === "number" ? { lat: form.lat, lng: form.lng } : null}
            onChange={onPin}
            onLocated={setGov}
            zones={allZones}
            jump={jump}
            height={mapHeight}
          />
          <HelperText type="info">الأخضر: التوصيل متاح · الأحمر: خارج مناطق التوصيل</HelperText>
          <HelperText type="error" visible={touched && Boolean(errors.lat)}>
            {errors.lat}
          </HelperText>

          <Text style={styles.label}>المحافظة والمنطقة</Text>
          {zones.isLoading ? (
            <Skeleton height={64} radius={16} />
          ) : (
            <AreaPicker
              zones={allZones}
              governorate={activeGov}
              zoneId={form.zoneId}
              onGovernorate={(g) => {
                setGov(g.nameAr);
                if (typeof g.lat === "number" && typeof g.lng === "number") setJump({ lat: g.lat, lng: g.lng });
                if (selectedZone && !sameGovernorate(selectedZone.governorateAr, g.nameAr)) {
                  manualZone.current = true;
                  setForm((f) => ({ ...f, zoneId: "" }));
                }
              }}
              onZone={(z) => {
                manualZone.current = true;
                if (z.governorateAr) setGov(z.governorateAr);
                setForm((f) => ({ ...f, zoneId: z._id }));
                if (typeof z.lat === "number" && typeof z.lng === "number") {
                  setJump({ lat: z.lat, lng: z.lng });
                  setForm((f) => ({ ...f, lat: z.lat, lng: z.lng }));
                }
              }}
              error={touched ? errors.zoneId : undefined}
            />
          )}

          <TextInput
            mode="outlined"
            label="العنوان"
            placeholder="مثال: 12 شارع التحرير، الدور الثالث"
            value={locating && !form.line1 ? "جاري تحديد العنوان…" : form.line1}
            onChangeText={(v) => {
              manualLine.current = true;
              setLocating(false);
              setForm((f) => ({ ...f, line1: v }));
            }}
            multiline
            maxLength={160}
            right={<TextInput.Icon icon="pencil-outline" />}
            error={touched && Boolean(errors.line1)}
          />
          <Text style={hintStyle}>لو حرّكت الدبوس، العنوان يتكتب لوحده من الخريطة</Text>
          <HelperText type="error" visible={touched && Boolean(errors.line1)}>
            {errors.line1}
          </HelperText>

          <TextInput
            mode="outlined"
            label="الدور والشقة أو علامة مميزة (اختياري)"
            value={form.line2}
            maxLength={160}
            onChangeText={(v) => setForm((f) => ({ ...f, line2: v }))}
          />

          <TextInput
            mode="outlined"
            style={{ marginTop: 12 }}
            label="اسم مختصر (البيت، الشغل)"
            value={form.label}
            maxLength={30}
            onChangeText={(v) => setForm((f) => ({ ...f, label: v }))}
            error={touched && Boolean(errors.label)}
          />
          <View style={[styles.wrap, { marginTop: 8 }]}>
            {[
              { t: "البيت", i: "home-outline" },
              { t: "الشغل", i: "briefcase-outline" },
              { t: "بيت العيلة", i: "account-group-outline" },
            ].map((o) => {
              const active = form.label?.trim() === o.t;
              return (
                <Pressable
                  key={o.t}
                  onPress={() => setForm((f) => ({ ...f, label: o.t }))}
                  style={[styles.chip, { flexDirection: "row", gap: 6, alignItems: "center", borderColor: active ? BRAND : c.outlineVariant, backgroundColor: active ? BRAND : c.surface }]}
                >
                  <MaterialCommunityIcons name={o.i as never} size={16} color={active ? "#fff" : BRAND} />
                  <Text style={{ color: active ? "#fff" : c.onSurface, fontWeight: "700", fontSize: 13 }}>{o.t}</Text>
                </Pressable>
              );
            })}
          </View>
          <HelperText type="error" visible={touched && Boolean(errors.label || errors.duplicate)}>
            {errors.label || errors.duplicate}
          </HelperText>

          <Button
            mode="contained"
            buttonColor={ACCENT}
            textColor="#1F1300"
            loading={save.isPending}
            disabled={save.isPending}
            onPress={submit}
            style={{ marginTop: 8, borderRadius: 14 }}
            contentStyle={{ height: 50 }}
          >
            حفظ العنوان
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppSnackbar visible={Boolean(toast)} onDismiss={() => setToast(null)} duration={3000}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40, gap: 4 },
  label: { fontWeight: "700", marginTop: 8, marginBottom: 6 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
