import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { BackButton } from "@/components/BackButton";
import { useAuthed } from "@/lib/api";
import { formatEGP } from "@/lib/format";
import { ACCENT, BRAND, BRAND_CONTAINER } from "@/lib/theme";
import { PLUS_PRICES, PLUS_TRIAL_DAYS, isPlusActive, plusApi, plusDate, type PlusCycle, type PlusPlan } from "@/lib/plus";

const BENEFITS: Record<PlusPlan, { icon: string; title: string; body: string }[]> = {
  family: [
    { icon: "moped", title: "توصيل مجاني لكل طلبات العيلة", body: "رسوم التوصيل بصفر على أي طلب من 100 ج.م أو أكتر، من أي مطعم أو ماركت أو صيدلية." },
    { icon: "account-group-outline", title: "اشتراك واحد لـ 4 أفراد", body: "صاحب الاشتراك + 3 أفراد، كل واحد بحسابه وعنوانه، من غير أي تكلفة زيادة." },
    { icon: "wallet-outline", title: "مصروف شهري لكل فرد", body: "تحدد حد صرف لكل فرد من AHO Pay وتتابع طلباتهم من حسابك." },
    { icon: "ticket-percent-outline", title: "خصومات وعروض لأعضاء Plus بس", body: "كوبونات شهرية وأسعار خاصة بتظهر للأعضاء في التطبيق." },
    { icon: "headset", title: "دعم بأولوية", body: "طلباتك ومشاكلك بتترد عليها قبل الطابور العادي." },
  ],
  single: [
    { icon: "moped", title: "توصيل مجاني غير محدود", body: "رسوم التوصيل بصفر على أي طلب من 150 ج.م أو أكتر، مهما كان عدد طلباتك في الشهر." },
    { icon: "ticket-percent-outline", title: "كوبونات شهرية حصرية", body: "خصومات بتنزل لحسابك كل شهر لأعضاء AHO Plus بس." },
    { icon: "gift-outline", title: "كاش باك في AHO Pay", body: "جزء من قيمة طلباتك بيرجعلك رصيد في المحفظة تستخدمه في الطلب الجاي." },
    { icon: "headset", title: "دعم بأولوية", body: "خدمة عملاء أسرع لأي مشكلة في طلبك." },
  ],
};

const HOW = [
  { icon: "gift-open-outline", text: `${PLUS_TRIAL_DAYS} أيام إضافية مع الاشتراك بعد تأكيد الدفع.` },
  { icon: "calendar-sync-outline", text: "الاشتراك بيتفعل بعد تأكيد الدفع من البوابة، والتجديد يحتاج دفع جديد." },
  { icon: "close-circle-outline", text: "تقدر تلغي في أي وقت من نفس الصفحة دي، والمزايا بتفضل لحد آخر المدة." },
  { icon: "check-decagram-outline", text: "الخصم والتوصيل المجاني بيتطبقوا لوحدهم في صفحة الدفع." },
];

export default function AhoPlus() {
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const authed = useAuthed();
  const [plan, setPlan] = useState<PlusPlan>("family");
  const [cycle, setCycle] = useState<PlusCycle>("monthly");
  const [toast, setToast] = useState<string | null>(null);
  const sub = useQuery({ queryKey: ["plus"], queryFn: plusApi.get, enabled: authed, retry: false });
  const done = (msg: string) => (data: unknown) => {
    qc.setQueryData(["plus"], data);
    setToast(msg);
  };
  const cancel = useMutation({ mutationFn: plusApi.cancel, onSuccess: done("تم إلغاء الاشتراك"), onError: (e: Error) => setToast(e.message) });

  const current = sub.data;
  const active = isPlusActive(current);
  const price = PLUS_PRICES[plan][cycle];
  const unit = cycle === "monthly" ? "شهريًا" : "سنويًا";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top"]}>
      <View style={[styles.header, { backgroundColor: BRAND }]}>
        <BackButton color={c.onPrimary} />
        <Text style={styles.headerTitle}>AHO Plus</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={[styles.hero, { backgroundColor: BRAND }]}>
          <MaterialCommunityIcons name="crown" size={44} color={ACCENT} />
          <Text style={styles.heroTitle}>توصيل مجاني وخصومات حصرية</Text>
          <Text style={styles.heroSub}>اشترك في AHO Plus مع {PLUS_TRIAL_DAYS} أيام إضافية</Text>
        </View>

        {sub.isLoading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={BRAND} />
        ) : active && current ? (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <Text style={[styles.cardTitle, { color: c.onSurface }]}>
              اشتراكك {current.plan === "family" ? "العائلي" : "الفردي"} {current.status === "trialing" ? "(تجربة مجانية)" : "مُفعّل"}
            </Text>
            {current.trialEndsAt ? <Row label="التجربة تنتهي" value={plusDate(current.trialEndsAt)} c={c} /> : null}
            <Row label="التجديد القادم" value={plusDate(current.currentPeriodEnd)} c={c} />
            <Row label="سعر التجديد" value={formatEGP(current.renewalPricePiasters)} c={c} />
            <Pressable onPress={() => cancel.mutate()} disabled={cancel.isPending} style={[styles.outlineBtn, { borderColor: c.error }]}>
              <Text style={{ color: c.error, fontWeight: "800" }}>{cancel.isPending ? "جاري الإلغاء…" : "إلغاء الاشتراك"}</Text>
            </Pressable>
          </View>
        ) : null}

        {!active && (
          <>
            <View style={[styles.segment, { backgroundColor: c.surfaceVariant }]}>
              {(["family", "single"] as PlusPlan[]).map((k) => (
                <Pressable key={k} onPress={() => setPlan(k)} style={[styles.segItem, plan === k && { backgroundColor: BRAND }]}>
                  <Text style={{ fontWeight: "800", color: plan === k ? "#fff" : c.onSurface }}>{k === "family" ? "عائلي" : "فردي"}</Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.segment, { backgroundColor: c.surfaceVariant }]}>
              {(["monthly", "yearly"] as PlusCycle[]).map((k) => (
                <Pressable key={k} onPress={() => setCycle(k)} style={[styles.segItem, cycle === k && { backgroundColor: c.surface }]}>
                  <Text style={{ fontWeight: "700", color: c.onSurface }}>{k === "monthly" ? "شهري" : "سنوي"}</Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.card, { backgroundColor: c.surface }]}>
              <Text style={[styles.price, { color: c.onSurface }]}>{price.intro} ج.م <Text style={{ fontSize: 14 }}>{unit}</Text></Text>
              <Text style={{ color: c.onSurfaceVariant, textAlign: "left", marginTop: 4 }}>
                يشمل {PLUS_TRIAL_DAYS} أيام إضافية، والتجديد بـ {price.then} ج.م {unit}
              </Text>
            </View>
          </>
        )}

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          {BENEFITS[active && current ? current.plan : plan].map((b) => (
            <View key={b.title} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <MaterialCommunityIcons name={b.icon} size={22} color={BRAND} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: c.onSurface, textAlign: "left" }}>{b.title}</Text>
                <Text style={{ color: c.onSurfaceVariant, textAlign: "left", marginTop: 2 }}>{b.body}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <Text style={[styles.cardTitle, { color: c.onSurface, marginBottom: 6 }]}>إزاي الاشتراك بيشتغل؟</Text>
          {HOW.map((h) => (
            <View key={h.text} style={[styles.benefit, { paddingVertical: 6 }]}>
              <MaterialCommunityIcons name={h.icon} size={20} color={ACCENT} />
              <Text style={{ flex: 1, color: c.onSurfaceVariant, textAlign: "left" }}>{h.text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {!active && !sub.isLoading && (
        <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.outline }]}>
          <Pressable
            onPress={() => (authed ? router.push({ pathname: "/payment", params: { purpose: "plus_subscription", plan, cycle, amount: String(price.intro * 100) } }) : router.push({ pathname: "/(auth)/login", params: { redirect: "/aho-plus" } } as never))}
            style={styles.cta}
          >
            <Text style={styles.ctaText}>
              {authed ? "متابعة للدفع" : "سجّل دخولك للاشتراك"}
            </Text>
          </Pressable>
        </View>
      )}
      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>{toast}</AppSnackbar>
    </SafeAreaView>
  );
}

function Row({ label, value, c }: { label: string; value: string; c: { onSurface: string; onSurfaceVariant: string } }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
      <Text style={{ color: c.onSurfaceVariant }}>{label}</Text>
      <Text style={{ color: c.onSurface, fontWeight: "800" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "800" },
  hero: { alignItems: "center", paddingBottom: 28, paddingHorizontal: 20, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "900", marginTop: 8, textAlign: "center" },
  heroSub: { color: BRAND_CONTAINER, fontSize: 14, marginTop: 6, textAlign: "center" },
  card: { marginHorizontal: 16, marginTop: 14, borderRadius: 16, padding: 16, elevation: 1 },
  cardTitle: { fontSize: 16, fontWeight: "900", textAlign: "left" },
  segment: { flexDirection: "row", marginHorizontal: 16, marginTop: 14, borderRadius: 12, padding: 4 },
  segItem: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 10 },
  price: { fontSize: 28, fontWeight: "900", textAlign: "left" },
  benefit: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 10 },
  benefitIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: BRAND_CONTAINER, alignItems: "center", justifyContent: "center" },
  outlineBtn: { marginTop: 16, borderWidth: 1.5, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
  cta: { backgroundColor: ACCENT, borderRadius: 14, paddingVertical: 15, alignItems: "center" },
  ctaText: { color: "#1F1300", fontSize: 16, fontWeight: "900" },
});
