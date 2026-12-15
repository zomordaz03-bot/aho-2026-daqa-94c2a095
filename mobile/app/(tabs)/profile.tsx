import { AppSnackbar } from "@/components/AppSnackbar";
import { SafeModal } from "@/components/SafeModal";
import { useTabBarSpace } from "@/lib/tab-bar-space";
import { ProfilePhoneVerification } from "@/components/ProfilePhoneVerification";
import { PROFILE_VERIFICATION_COPY } from "../../../shared/checkout-verification";
import { useState } from "react";
import { AppDialog, ConfirmDialog } from "@/components/AppDialog";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { meQuery, walletQuery } from "@/lib/queries";
import { api, auth, useAuthed } from "@/lib/api";
import { cart } from "@/lib/cart";
import { formatEGP } from "@/lib/format";
import { MAPS_PROXY_URL } from "@/lib/maps";
import { Skeleton } from "@/components/States";
import { ACCENT, BRAND, BRAND_ON, brandTint } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";
import { DELETE_ACCOUNT_URL } from "@/lib/legal";
import { deleteAccountWithPassword } from "@/lib/account-delete";
import { dirIcon } from "@/lib/direction";

type Row = { icon: string; label: string; go: () => void; badge?: string; trailing?: string };

// Same layout and menu as the website "حسابي" page, plus the account details card.
export default function Profile() {
  const tabSpace = useTabBarSpace();
  const c = useTheme().colors;
  const router = useRouter();
  const qc = useQueryClient();
  const authed = useAuthed();
  const me = useQuery({ ...meQuery(), enabled: authed });
  const wallet = useQuery({ ...walletQuery(), enabled: authed });
  const user = me.data;
  const [editName, setEditName] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const logout = () => {
    // Send the current credentials before local cleanup; offline logout still clears the phone immediately.
    if (auth.isAuthenticated) void api("/auth/logout", { method: "POST", retry: false }).catch(() => {});
    auth.clear();
    cart.clearAll();
    qc.clear();
    setConfirmLogout(false);
    router.replace("/(auth)/login");
  };

  const web = (path: string) => () => Linking.openURL(`${MAPS_PROXY_URL}${path}`).catch(() => {});
  const joined = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })
    : "—";

  const rows: Row[] = [
    { icon: "bell-outline", label: "الإشعارات", go: () => router.push("/notifications") },
    { icon: "crown-outline", label: "AHO Plus", badge: "جديد", go: () => router.push("/aho-plus") },
    { icon: "gift-outline", label: "ادعُ أصدقاءك", trailing: "رصيد ليك ولصاحبك", go: () => router.push("/referral") },
    { icon: "clipboard-list-outline", label: "طلباتي السابقة", go: () => router.push("/(tabs)/orders") },
    { icon: "ticket-percent-outline", label: "القسائم والكوبونات", go: () => router.push("/coupons") },
    { icon: "wallet-outline", label: "AHO Pay", badge: "جديد", go: () => router.push("/(tabs)/wallet") },
    { icon: "map-marker-outline", label: "عناويني", go: () => router.push("/addresses") },
    { icon: "heart-outline", label: "المفضلة", go: () => router.push("/favorites") },
    { icon: "cog-outline", label: "الإعدادات", go: () => router.push("/settings") },
    { icon: "help-circle-outline", label: "احصل على المساعدة", go: () => router.push("/support") },
    { icon: "information-outline", label: "حول التطبيق", go: () => router.push("/about") },
    { icon: "shield-check-outline", label: "سياسة الخصوصية", go: () => router.push("/privacy") },
    { icon: "file-document-outline", label: "الشروط والأحكام", go: () => router.push("/terms") },
  ];

  if (!authed) {
    return (
      <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: c.background }}>
        <SafeAreaView edges={["top"]} style={{ backgroundColor: BRAND, borderBottomWidth: 3, borderBottomColor: ACCENT }}>
          <View style={{ alignItems: "flex-start", paddingHorizontal: 8 }}><BackButton color={BRAND_ON} /></View>
        </SafeAreaView>
        <View style={styles.center}>
        <MaterialCommunityIcons name="account-circle-outline" size={64} color={BRAND} />
        <Text style={{ marginTop: 12, fontSize: 16, fontWeight: "700", color: c.onSurface }}>سجّل دخولك عشان تشوف حسابك</Text>
        <Pressable onPress={() => router.push("/(auth)/login")} style={[styles.primaryBtn, { marginTop: 20 }]} accessibilityRole="button">
          <Text style={styles.primaryText}>تسجيل الدخول</Text>
        </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: tabSpace }}>
        {/* Header — like the website */}
        <SafeAreaView edges={["top"]} style={{ backgroundColor: BRAND }}>
          <View style={[styles.header, { borderBottomWidth: 3, borderBottomColor: ACCENT }]}>
            <BackButton color={BRAND_ON} />
            <Pressable onPress={() => setEditName(true)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="تعديل الحساب">
              <MaterialCommunityIcons name="pencil-outline" size={22} color={BRAND_ON} />
            </Pressable>
            <View style={{ flex: 1, alignItems: "center" }}>
              {me.isLoading ? (
                <Skeleton height={20} width={140} />
              ) : (
                <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 16, fontWeight: "800", color: BRAND_ON, textAlign: "center" }}>{user?.name || "أهلاً بيك"}</Text>
              )}
            </View>
            <View style={styles.avatar}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: BRAND }}>{(user?.name || "A").trim().charAt(0).toUpperCase()}</Text>
            </View>
          </View>
        </SafeAreaView>

        {/* Account details */}
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[styles.cardTitle, { color: c.onSurface }]}>بيانات الحساب</Text>
          <Info icon="account-outline" label="الاسم" value={user?.name || "—"} />
          <Info icon="email-outline" label="البريد الإلكتروني" value={user?.email || "—"} />
          <Info icon="phone-outline" label="رقم الهاتف" value={user?.phone || "—"} ltr />
          <Info icon="calendar-outline" label="تاريخ التسجيل" value={joined} />
        </View>

        <ProfilePhoneVerification key={user?._id || user?.id || user?.email} account={user?._id || user?.id || user?.email || ""} phone={user?.phone || ""} onVerified={() => setToast(PROFILE_VERIFICATION_COPY.success)} />

        {/* AHO Pay link */}
        <Pressable onPress={() => router.push("/(tabs)/wallet")} style={styles.payCard} accessibilityRole="button">
          <View style={{ flex: 1, alignItems: "flex-start" }}>
            <Text style={{ color: ACCENT, fontWeight: "900" }}>AHO Pay</Text>
            <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 2 }}>الرصيد المتاح</Text>
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "900", marginTop: 2 }}>
              {wallet.isLoading ? "..." : formatEGP(wallet.data?.balance ?? 0)}
            </Text>
          </View>
          <View style={styles.payBtn}>
            <MaterialCommunityIcons name="plus" size={16} color="#1F1300" />
            <Text style={{ fontWeight: "800", color: "#1F1300", fontSize: 13 }}>اشحن</Text>
          </View>
        </Pressable>

        {/* Menu */}
        <View style={{ backgroundColor: c.surface, marginTop: 12 }}>
          {rows.map((r, i) => (
            <Pressable key={r.label} onPress={r.go} style={[styles.row, i < rows.length - 1 && { borderBottomWidth: 1, borderColor: c.outlineVariant }]} accessibilityRole="button">
              <MaterialCommunityIcons name={r.icon as never} size={22} color={BRAND} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: c.onSurface, textAlign: "left" }}>{r.label}</Text>
              {!!r.badge && <Text style={styles.badge}>{r.badge}</Text>}
              {!!r.trailing && <Text style={{ fontSize: 12, color: c.onSurfaceVariant }}>{r.trailing}</Text>}
              <MaterialCommunityIcons name={dirIcon("chevron-left")} size={18} color={c.onSurfaceVariant} />
            </Pressable>
          ))}
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 24, gap: 12 }}>
          <Pressable onPress={() => setConfirmLogout(true)} style={[styles.outlineDanger, { backgroundColor: c.surface, borderColor: "rgba(220,38,38,0.3)" }]} accessibilityRole="button">
            <MaterialCommunityIcons name="logout" size={16} color={c.error} />
            <Text style={{ fontWeight: "700", color: c.error }}>تسجيل الخروج</Text>
          </Pressable>
          <Pressable onPress={() => setDeleting(true)} style={styles.softDanger} accessibilityRole="button">
            <MaterialCommunityIcons name="trash-can-outline" size={16} color={c.error} />
            <Text style={{ fontWeight: "700", color: c.error }}>حذف الحساب نهائيًا</Text>
          </Pressable>
          <Text style={{ textAlign: "center", fontSize: 12, color: c.onSurfaceVariant }}>AHO · All Home Orders</Text>
        </View>
      </ScrollView>

      {editName && <EditName current={user?.name || ""} onClose={() => setEditName(false)} onSaved={() => setToast("تم حفظ الاسم بنجاح")} />}
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} onDeleted={logout} />}

      <ConfirmDialog visible={confirmLogout} title="تسجيل الخروج" body="متأكد إنك عايز تخرج من حسابك؟"
        cancelLabel="إلغاء" confirmLabel="خروج" onDismiss={() => setConfirmLogout(false)} onConfirm={logout} />

      <AppSnackbar tab visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>{toast ?? ""}</AppSnackbar>
    </View>
  );
}

function Info({ icon, label, value, ltr }: { icon: string; label: string; value: string; ltr?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={styles.info}>
      <MaterialCommunityIcons name={icon as never} size={18} color={c.onSurfaceVariant} />
      <Text style={{ fontSize: 13, color: c.onSurfaceVariant }}>{label}</Text>
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: "700", color: c.onSurface, textAlign: "right", writingDirection: ltr ? "ltr" : undefined }}>{value}</Text>
    </View>
  );
}

function EditName({ current, onClose, onSaved }: { current: string; onClose: () => void; onSaved: () => void }) {
  const c = useTheme().colors;
  const qc = useQueryClient();
  const [name, setName] = useState(current);
  const trimmed = name.trim();
  const invalid = !trimmed ? "الاسم مطلوب" : trimmed.length < 2 ? "الاسم قصير أوي" : trimmed.length > 60 ? "الاسم طويل أوي (60 حرف كحد أقصى)" : null;
  const save = useMutation({
    mutationFn: () => api("/customer/profile", { method: "PATCH", body: JSON.stringify({ name: trimmed }) }),
    onSuccess: async () => {
      qc.setQueryData(["me"], (old: unknown) => (old && typeof old === "object" ? { ...(old as object), name: trimmed } : old));
      await qc.invalidateQueries({ queryKey: ["me"] });
      onSaved();
      onClose();
    },
  });
  return (
    <SafeModal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { justifyContent: "flex-end", padding: 0 }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: c.surface }]} onPress={() => {}}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: c.onSurface, textAlign: "left" }}>تعديل الاسم</Text>
          <Text style={{ fontSize: 12, color: c.onSurfaceVariant, marginTop: 4, textAlign: "left" }}>الاسم ده هيظهر في طلباتك وفي التواصل مع الكابتن</Text>
          <TextInput value={name} onChangeText={setName} maxLength={60} autoFocus placeholder="اكتب اسمك" placeholderTextColor={c.onSurfaceVariant} style={[styles.input, { borderColor: c.outlineVariant, color: c.onSurface }]} />
          {(!!invalid && name.length > 0) || save.isError ? (
            <Text style={{ marginTop: 6, fontSize: 12, color: c.error, textAlign: "left" }}>{save.isError ? "مقدرناش نحفظ الاسم، جرّب تاني" : invalid}</Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
            <Pressable onPress={onClose} style={[styles.outlineBtn, { flex: 1, borderColor: c.outlineVariant }]}>
              <Text style={{ fontWeight: "700", color: c.onSurface }}>إلغاء</Text>
            </Pressable>
            <Pressable onPress={() => save.mutate()} disabled={!!invalid || trimmed === current || save.isPending} style={[styles.primaryBtn, { flex: 1, opacity: invalid || trimmed === current ? 0.5 : 1 }]}>
              {save.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>حفظ التغييرات</Text>}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </SafeModal>
  );
}

function DeleteAccount({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) {
  const c = useTheme().colors;
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [linkError, setLinkError] = useState(false);
  const remove = useMutation({
    mutationFn: () => deleteAccountWithPassword(password),
    onSuccess: onDeleted,
  });
  return (
    <AppDialog visible onDismiss={onClose} dismissable={!remove.isPending}>
        <AppDialog.Content style={{ paddingTop: 24, alignItems: "center" }}>
          <MaterialCommunityIcons name="trash-can-outline" size={32} color={c.error} />
          <Text style={{ marginTop: 12, fontSize: 16, fontWeight: "900", color: c.onSurface }}>متأكد إنك عايز تحذف حسابك؟</Text>
          <Text style={{ marginTop: 6, fontSize: 12, color: c.onSurfaceVariant, textAlign: "center" }}>هيتم حذف بياناتك وعناوينك وسلة مشترياتك نهائيًا، والخطوة دي مش ممكن التراجع عنها.</Text>
          <Button
            mode="text"
            icon="open-in-new"
            disabled={remove.isPending}
            onPress={() => {
              setLinkError(false);
              void Linking.openURL(DELETE_ACCOUNT_URL).catch(() => setLinkError(true));
            }}
          >
            طلب حذف الحساب من الموقع الرسمي
          </Button>
          {linkError && <Text style={{ fontSize: 12, color: c.error, textAlign: "center" }}>تعذّر فتح الموقع، حاول تاني.</Text>}
          <Text style={{ marginTop: 14, alignSelf: "flex-start", fontSize: 12, fontWeight: "700", color: c.onSurfaceVariant }}>اكتب كلمة «حذف» للتأكيد</Text>
          <TextInput value={confirm} onChangeText={setConfirm} placeholder="حذف" placeholderTextColor={c.onSurfaceVariant} style={[styles.input, { alignSelf: "stretch", borderColor: c.outlineVariant, color: c.onSurface }]} />
          <TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="كلمة المرور" placeholderTextColor={c.onSurfaceVariant} style={[styles.input, { alignSelf: "stretch", borderColor: c.outlineVariant, color: c.onSurface }]} />
          {remove.isError && <Text style={{ marginTop: 6, fontSize: 12, color: c.error }}>{(remove.error as Error)?.message || "تعذّر حذف الحساب دلوقتي، حاول تاني بعد شوية."}</Text>}
          <Pressable onPress={() => remove.mutate()} disabled={remove.isPending || confirm.trim() !== "حذف" || !password} style={[styles.primaryBtn, { alignSelf: "stretch", marginTop: 14, backgroundColor: c.error, opacity: confirm.trim() !== "حذف" || !password ? 0.5 : 1 }]}>
            {remove.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>تأكيد الحذف</Text>}
          </Pressable>
          <Pressable onPress={onClose} disabled={remove.isPending} style={[styles.outlineBtn, { alignSelf: "stretch", marginTop: 8, borderColor: c.outlineVariant }]}>
            <Text style={{ fontWeight: "700", color: c.onSurfaceVariant }}>إلغاء</Text>
          </Pressable>
        </AppDialog.Content>
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: brandTint(0.1), alignItems: "center", justifyContent: "center" },
  card: { marginHorizontal: 16, marginTop: 12, borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 14, fontWeight: "800", textAlign: "left" },
  info: { flexDirection: "row", alignItems: "center", gap: 8 },
  payCard: { marginHorizontal: 16, marginTop: 12, borderRadius: 20, backgroundColor: BRAND, padding: 18, flexDirection: "row", alignItems: "center" },
  payBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: ACCENT, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 16 },
  badge: { backgroundColor: "rgba(245,158,11,0.15)", color: ACCENT, fontSize: 10, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, overflow: "hidden" },
  outlineDanger: { height: 48, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  softDanger: { height: 48, borderRadius: 16, backgroundColor: "rgba(220,38,38,0.1)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 },
  sheet: { width: "100%", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  input: { marginTop: 12, height: 48, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, fontSize: 14, textAlign: "left" },
  primaryBtn: { height: 48, borderRadius: 12, backgroundColor: BRAND, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  primaryText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  outlineBtn: { height: 48, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
