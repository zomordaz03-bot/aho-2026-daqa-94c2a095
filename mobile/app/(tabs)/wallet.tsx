import { AppSnackbar } from "@/components/AppSnackbar";
import { SafeModal } from "@/components/SafeModal";
import { useTabBarSpace } from "@/lib/tab-bar-space";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { meQuery, walletQuery, walletTxQuery } from "@/lib/queries";
import { formatEGP } from "@/lib/format";
import { Skeleton } from "@/components/States";
import { createWalletTopup, fetchPaymentStatus, settlePayment, type EasyKashMethod } from "@/lib/easykash";
import { isHostedEasyKashUrl, matchingResumeUrl } from "../../../shared/hosted-payment";
import { checkPaymentSettlement } from "@/lib/payment-settlement";
import { newPaymentRef } from "@/lib/checkout-total";
import { ACCENT, BRAND, brandTint } from "@/lib/theme";
import type { WalletTransaction } from "@/lib/types";
import { BackButton } from "@/components/BackButton";
import { BasketHeader } from "@/components/BasketHeader";

const QUICK = [50, 100, 200, 500];
const GREEN = "#059669";
const RED = "#E11D48";
type Status = "all" | "completed" | "pending" | "failed";
type Kind = "all" | "topup" | "payment" | "refund";

const normStatus = (s: string): Exclude<Status, "all"> => (s === "success" || s === "completed" ? "completed" : s === "pending" ? "pending" : "failed");
const TYPE_LABEL: Record<string, string> = { topup: "إيداع", payment: "مدفوعات", refund: "استرداد", withdraw: "سحب" };
const STATUS_LABEL = { completed: "مكتملة", pending: "قيد التنفيذ", failed: "فشلت" };

// Same sections as the website AHO Pay page.
export default function Wallet() {
  const tabSpace = useTabBarSpace();
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const me = useQuery(meQuery());
  const wallet = useQuery(walletQuery());
  const txs = useQuery(walletTxQuery());
  const [status, setStatus] = useState<Status>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [topup, setTopup] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const [txY, setTxY] = useState(0);

  const list = useMemo(
    () =>
      (txs.data ?? []).filter(
        (t) => (status === "all" || normStatus(t.status) === status) && (kind === "all" || t.type === kind),
      ),
    [txs.data, status, kind],
  );

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["wallet"] });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <BasketHeader title="AHO Pay" subtitle="محفظتك ورصيدك" />

      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: tabSpace }} refreshControl={<RefreshControl refreshing={wallet.isRefetching || txs.isRefetching} onRefresh={refresh} />}>
        {/* Balance */}
        <View style={styles.balance}>
          <View style={[styles.bubble, { bottom: -24, left: -24, width: 128, height: 128 }]} />
          <View style={[styles.bubble, { top: -32, right: -32, width: 160, height: 160 }]} />
          <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 14, textAlign: "left" }}>الرصيد المتاح</Text>
          {wallet.isLoading ? (
            <View style={{ marginTop: 6, height: 36, width: 160, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)" }} />
          ) : (
            <Text style={{ color: "#fff", fontSize: 34, fontWeight: "900", marginTop: 4, textAlign: "left" }}>{formatEGP(wallet.data?.balance ?? 0)}</Text>
          )}
          <View style={[styles.row, { marginTop: 8 }]}>
            <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 12 }}>
              آخر تحديث: {wallet.dataUpdatedAt ? new Date(wallet.dataUpdatedAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—"}
            </Text>
            <Pressable onPress={refresh} style={styles.refresh} accessibilityLabel="تحديث الرصيد">
              {wallet.isFetching ? <ActivityIndicator size={10} color="#fff" /> : <MaterialCommunityIcons name="refresh" size={12} color="#fff" />}
              <Text style={{ color: "#fff", fontSize: 12 }}>تحديث</Text>
            </Pressable>
          </View>
          <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 8, textAlign: "left" }}>
            {me.data?.name ? `مرحباً ${me.data.name}` : "مرحباً بك في AHO Pay"}
          </Text>
        </View>

        {/* Quick actions */}
        <View style={[styles.row, { paddingHorizontal: 16, marginTop: 16, gap: 12 }]}>
          <Action icon="plus" label="شحن رصيد" onPress={() => setTopup(true)} />
          <Action icon="history" label="سجل المعاملات" onPress={() => scroll.current?.scrollTo({ y: txY, animated: true })} />
          <Action icon="gift-outline" label="المكافآت" onPress={() => router.push("/referral")} />
        </View>

        {/* Payment methods */}
        <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
          <Text style={[styles.h2, { color: c.onSurface }]}>طرق الدفع</Text>
          <View style={[styles.box, styles.row, { backgroundColor: c.surface, borderColor: c.outlineVariant, gap: 12 }]}>
            <View style={styles.methodIcon}>
              <MaterialCommunityIcons name="credit-card-outline" size={20} color={BRAND} />
            </View>
            <View style={{ flex: 1, alignItems: "flex-start" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>AHO Pay</Text>
              <Text style={{ fontSize: 12, color: c.onSurfaceVariant }}>ادفع من رصيدك مباشرة عند إتمام الطلب</Text>
            </View>
            <View style={styles.row}>
              <MaterialCommunityIcons name="shield-check-outline" size={16} color={ACCENT} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: ACCENT }}>مفعّلة</Text>
            </View>
          </View>
        </View>

        {/* Transactions */}
        <View style={{ paddingHorizontal: 16, marginTop: 24 }} onLayout={(e) => setTxY(e.nativeEvent.layout.y)}>
          <Text style={[styles.h2, { color: c.onSurface }]}>سجل المعاملات</Text>
          <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.outlineVariant, gap: 10 }]}>
            <View style={styles.wrap}>
              {(["all", "completed", "pending", "failed"] as Status[]).map((v) => (
                <Chip key={v} label={v === "all" ? "الكل" : STATUS_LABEL[v]} active={status === v} color={BRAND} onPress={() => setStatus(v)} />
              ))}
            </View>
            <View style={styles.wrap}>
              {(["all", "topup", "payment", "refund"] as Kind[]).map((v) => (
                <Chip key={v} label={v === "all" ? "كل الأنواع" : TYPE_LABEL[v]} active={kind === v} color={ACCENT} onPress={() => setKind(v)} />
              ))}
            </View>
            {(status !== "all" || kind !== "all") && (
              <Pressable onPress={() => { setStatus("all"); setKind("all"); }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: BRAND, textAlign: "left" }}>مسح الفلاتر</Text>
              </Pressable>
            )}
          </View>

          <View style={{ marginTop: 12, gap: 8 }}>
            {txs.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} height={64} radius={16} />)}
            {!txs.isLoading && list.length === 0 && (
              <View style={[styles.empty, { borderColor: c.outlineVariant }]}>
                <Text style={{ fontSize: 14, color: c.onSurfaceVariant, textAlign: "center" }}>لا توجد معاملات مطابقة للفلاتر</Text>
              </View>
            )}
            {list.map((t) => <TxRow key={t._id} tx={t} />)}
          </View>
        </View>
      </ScrollView>

      {topup && <TopUpSheet onClose={() => setTopup(false)} onDone={(msg) => { setToast(msg); refresh(); }} />}
      <AppSnackbar tab visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>{toast ?? ""}</AppSnackbar>
    </View>
  );
}

function TxRow({ tx }: { tx: WalletTransaction }) {
  const c = useTheme().colors;
  const credit = tx.type !== "payment";
  const st = normStatus(tx.status);
  return (
    <View style={[styles.box, styles.row, { backgroundColor: c.surface, borderColor: c.outlineVariant, gap: 12 }]}>
      <View style={[styles.methodIcon, { backgroundColor: credit ? "rgba(16,185,129,0.1)" : "rgba(244,63,94,0.1)" }]}>
        <MaterialCommunityIcons name="wallet-outline" size={20} color={credit ? GREEN : RED} />
      </View>
      <View style={{ flex: 1, alignItems: "flex-start" }}>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: c.onSurface }}>
          {tx.type === "topup" ? "شحن رصيد" : tx.type === "refund" ? "استرداد" : "دفع طلب"}
        </Text>
        <Text style={{ fontSize: 12, color: c.onSurfaceVariant }}>
          {new Date(tx.createdAt).toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" })} · {TYPE_LABEL[tx.type] ?? tx.type}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ fontSize: 14, fontWeight: "900", color: credit ? GREEN : RED }}>{credit ? "+" : "-"} {formatEGP(tx.amount)}</Text>
        <Text style={{ fontSize: 10, fontWeight: "700", color: st === "completed" ? GREEN : st === "pending" ? "#D97706" : RED }}>{STATUS_LABEL[st]}</Text>
      </View>
    </View>
  );
}

function TopUpSheet({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const c = useTheme().colors;
  const [pounds, setPounds] = useState("");
  const [method, setMethod] = useState<EasyKashMethod>("card");
  const [stage, setStage] = useState<"form" | "opening" | "waiting" | "failed" | "review">("form");
  const [error, setError] = useState<string | null>(null);
  // One reference per attempt; replaced only after the gateway reports a failure.
  const ref = useRef(newPaymentRef());
  const gatewayUrl = useRef<string | null>(null);
  const checking = useRef(false);
  const opening = useRef(false);
  const finished = useRef(false);
  const [attempted, setAttempted] = useState(false);
  const amount = Math.round((Number(pounds) || 0) * 100);

  const check = async () => {
    if (checking.current || opening.current || finished.current) return;
    checking.current = true;
    const reference = ref.current;
    try {
      const result = await checkPaymentSettlement({
        reference, purpose: "wallet_topup",
        read: () => fetchPaymentStatus(reference), settle: () => settlePayment(reference),
      });
      if (reference !== ref.current) return;
      if (result.state === "settled") {
        finished.current = true;
        onDone(`اتضاف ${formatEGP(result.amountPiasters)} لمحفظتك ✅`);
        onClose();
      } else if (result.state === "failed") {
        setStage("failed");
        setError("الدفع ما اكتملش. تقدر تجرّب تاني.");
      } else if (result.state === "review") {
        setStage("review");
        setError("مقدرناش نأكد الشحن. ما تدفعش تاني وراجع الدعم برقم العملية.");
      }
    } catch {
      // Retain the same reference while settlement is uncertain.
    } finally {
      checking.current = false;
    }
  };

  useEffect(() => {
    if (stage !== "waiting") return;
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    const t = setInterval(check, 5000);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  });

  const start = async () => {
    if (opening.current || finished.current || stage !== "form" || amount < 1000 || amount > 2_000_000) return;
    opening.current = true;
    setAttempted(true);
    setError(null);
    setStage("opening");
    try {
      if (!gatewayUrl.current) {
        const result = await createWalletTopup({ amountPiasters: amount, method, reference: ref.current });
        if (result.reference !== ref.current || !isHostedEasyKashUrl(result.redirectUrl)) throw Error("Unexpected hosted payment");
        gatewayUrl.current = result.redirectUrl;
      }
    } catch (e) {
      // No page yet: back to the form, same reference, so pressing again is a safe retry.
      setStage("form");
      setError((e as Error)?.message || "تعذر فتح صفحة الدفع. جرّب تاني.");
      opening.current = false;
      return;
    }
    setStage("waiting");
    try {
      await Linking.openURL(gatewayUrl.current);
    } catch {
      setError("تعذر فتح صفحة الدفع. اضغط «افتح صفحة الدفع تاني».");
    } finally {
      opening.current = false;
    }
  };

  const reopen = async () => {
    if (opening.current || checking.current || finished.current || stage !== "waiting") return;
    const reference = ref.current;
    opening.current = true;
    try {
      const url = matchingResumeUrl(await fetchPaymentStatus(reference, true), { reference, purpose: "wallet_topup" });
      if (reference === ref.current && url) await Linking.openURL(url);
      else setError("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } catch {
      setError("مش متاح فتح نفس الجلسة. راجع حالة الدفع قبل أي محاولة تانية.");
    } finally { opening.current = false; }
    void check();
  };

  /** After a gateway-confirmed failure only. */
  const retry = () => {
    if (stage !== "failed" || opening.current || checking.current) return;
    ref.current = newPaymentRef();
    gatewayUrl.current = null;
    setAttempted(false);
    setError(null);
    setStage("form");
  };

  // The amount and method are fixed once an intent may exist for this reference.
  const formLocked = attempted;

  return (
    <SafeModal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop]}>
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          <View style={[styles.row, { justifyContent: "space-between", marginBottom: 16 }]}>
            <Text style={{ fontSize: 16, fontWeight: "900", color: c.onSurface }}>شحن رصيد AHO Pay</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="إغلاق">
              <MaterialCommunityIcons name="close" size={22} color={c.onSurface} />
            </Pressable>
          </View>

          {stage === "waiting" || stage === "failed" || stage === "review" ? (
            <View style={{ alignItems: "center", paddingVertical: 20, gap: 10 }}>
              {stage === "waiting" ? (
                <ActivityIndicator color={BRAND} size="large" />
              ) : (
                <MaterialCommunityIcons name={stage === "failed" ? "close-circle-outline" : "alert-outline"} size={40} color={stage === "failed" ? c.error : "#D97706"} />
              )}
              {stage === "waiting" && (
                <>
                  <Text style={{ fontWeight: "700", color: c.onSurface }}>مستنيين تأكيد الدفع من البوابة…</Text>
                  <Text style={{ fontSize: 12, color: c.onSurfaceVariant, textAlign: "center" }}>بعد ما تخلص الدفع ارجع للتطبيق وهيتضاف الرصيد تلقائيًا.</Text>
                </>
              )}
              {!!error && <Text style={{ color: stage === "waiting" ? c.onSurfaceVariant : c.error, textAlign: "center" }}>{error}</Text>}
              <Text selectable style={{ color: c.onSurfaceVariant, textAlign: "center" }}>رقم العملية: {ref.current}</Text>
              {stage === "waiting" && (
                <>
                  <Pressable onPress={check} style={[styles.primaryBtn, { alignSelf: "stretch" }]}>
                    <Text style={styles.primaryText}>دفعت، اتأكد دلوقتي</Text>
                  </Pressable>
                  {!!gatewayUrl.current && (
                    <Pressable onPress={reopen} style={{ paddingVertical: 8 }} accessibilityRole="button">
                      <Text style={{ fontWeight: "700", color: BRAND }}>افتح صفحة الدفع تاني</Text>
                    </Pressable>
                  )}
                </>
              )}
              {stage === "failed" && (
                <Pressable onPress={retry} style={[styles.primaryBtn, { alignSelf: "stretch" }]}>
                  <Text style={styles.primaryText}>جرّب تاني</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.onSurfaceVariant, textAlign: "left" }}>المبلغ بالجنيه</Text>
              <View style={[styles.amount, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
                <TextInput editable={!formLocked} value={pounds} onChangeText={(v) => setPounds(v.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={c.onSurfaceVariant} style={{ flex: 1, height: 48, fontSize: 18, fontWeight: "900", color: c.onSurface, textAlign: "left" }} />
                <Text style={{ fontWeight: "700", color: c.onSurfaceVariant }}>ج.م</Text>
              </View>
              <View style={[styles.wrap, { marginTop: 12 }]}>
                {QUICK.map((a) => (
                  <Pressable key={a} disabled={formLocked} onPress={() => setPounds(String(a))} style={[styles.quick, { borderColor: c.outlineVariant }]}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: c.onSurface }}>{a} ج.م</Text>
                  </Pressable>
                ))}
              </View>
              <View style={[styles.wrap, { marginTop: 12 }]}>
                {(
                  [
                    ["card", "بطاقة"],
                    ["mobile_wallet", "محفظة موبايل"],
                    ["kiosk", "فوري"],
                  ] as const
                ).map(([v, l]) => (
                  <Chip key={v} label={l} active={method === v} color={BRAND} onPress={() => !formLocked && setMethod(v)} />
                ))}
              </View>
              {!!error && <Text style={{ marginTop: 10, fontSize: 12, color: c.error, textAlign: "left" }}>{error}</Text>}
              <Pressable onPress={start} disabled={amount < 1000 || stage === "opening"} style={[styles.primaryBtn, { marginTop: 18, opacity: amount < 1000 ? 0.5 : 1 }]}>
                {stage === "opening" ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{amount > 0 ? `اشحن ${formatEGP(amount)}` : "اشحن الآن"}</Text>}
              </Pressable>
              <Text style={{ marginTop: 8, fontSize: 11, color: c.onSurfaceVariant, textAlign: "center" }}>الحد الأدنى للشحن 10 ج.م · الدفع عبر بطاقة أو محفظة موبايل أو فوري</Text>
            </>
          )}
        </View>
      </View>
    </SafeModal>
  );
}

function Action({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} style={[styles.action, { backgroundColor: c.surface, borderColor: c.outlineVariant }]} accessibilityRole="button">
      <View style={styles.methodIcon}>
        <MaterialCommunityIcons name={icon as never} size={20} color={BRAND} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: "700", color: c.onSurface }}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, active, color, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} style={[styles.chip, { backgroundColor: active ? color : c.surfaceVariant }]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#fff" : c.onSurfaceVariant }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  hBtn: { width: 40, height: 40, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  balance: { marginHorizontal: 16, marginTop: 4, borderRadius: 24, backgroundColor: BRAND, padding: 24, overflow: "hidden" },
  bubble: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  refresh: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  action: { flex: 1, alignItems: "center", gap: 8, borderRadius: 16, borderWidth: 1, padding: 12 },
  methodIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: brandTint(0.1), alignItems: "center", justifyContent: "center" },
  h2: { fontSize: 16, fontWeight: "900", marginBottom: 12, textAlign: "left" },
  box: { borderRadius: 16, borderWidth: 1, padding: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { height: 32, borderRadius: 99, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  empty: { borderRadius: 16, borderWidth: 1, borderStyle: "dashed", padding: 24 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36 },
  amount: { marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  quick: { height: 36, borderRadius: 99, borderWidth: 1, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  primaryBtn: { height: 48, borderRadius: 12, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontSize: 14, fontWeight: "700" },
});
