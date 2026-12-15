import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { ScrollView, StyleSheet, View } from "react-native";
import { Appbar, Button, Card, Text, TextInput, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useCart } from "@/lib/cart";
import { groupOrdersRepo } from "@/lib/group-order";
import { usePrefs } from "@/lib/prefs";
import { ACCENT } from "@/lib/theme";
import { dirIcon } from "@/lib/direction";

export default function GroupOrderIntro() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = usePrefs();
  const state = useCart();

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"start" | "join" | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const bullets = [
    {
      icon: "link-variant",
      text: t("شارك رابط الطلب الجماعي مع أصدقائك للانضمام", "Share the group link with friends"),
    },
    {
      icon: "cellphone",
      text: t("يضيف كل شخص طلبه من هاتفه الخاص", "Everyone adds their items from their own phone"),
    },
    { icon: "credit-card-outline", text: t("تدفع أنت للمجموعة", "You pay for the group") },
  ] as const;

  const start = async () => {
    if (!state.storeId) {
      setToast(t("افتح متجر الأول وابدأ منه", "Open a store first"));
      router.push("/restaurants");
      return;
    }
    setBusy("start");
    try {
      const group = await groupOrdersRepo.create({
        storeId: state.storeId,
        storeName: state.storeName ?? undefined,
        deliveryFee: state.deliveryFee,
      });
      router.push({ pathname: "/group/[id]", params: { id: group._id } });
    } catch {
      setToast(t("تعذّر بدء الطلب الجماعي", "Couldn't start the group order"));
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (!code.trim()) return;
    setBusy("join");
    try {
      const group = await groupOrdersRepo.join(code);
      router.push({ pathname: "/group/[id]", params: { id: group._id } });
    } catch (e) {
      setToast(e instanceof Error ? e.message : t("تعذّر الانضمام", "Couldn't join"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
        />
        <Appbar.Content title={t("الطلب الجماعي", "Group order")} />
      </BrandAppbar>

      <ScrollView contentContainerStyle={styles.content}>
        <Card mode="outlined" style={styles.card}>
          <Card.Content style={{ gap: 12, alignItems: "center" }}>
            <View style={[styles.badge, { backgroundColor: theme.colors.primaryContainer }]}>
              <Text style={{ fontSize: 34 }}>🍔</Text>
            </View>
            <Text variant="titleLarge" style={{ fontWeight: "900", textAlign: "center" }}>
              {t("الطلب الجماعي أصبح أسهل", "Group ordering made easy")}
            </Text>
            <Text
              style={{ color: theme.colors.onSurfaceVariant, textAlign: "center" }}
              variant="bodyMedium"
            >
              {t(
                "ابدأ طلبًا مشتركًا مع أصدقائك، زملاء العمل، أو عائلتك.",
                "Start a shared order with friends, colleagues or family.",
              )}
            </Text>

            <View style={{ gap: 14, alignSelf: "stretch", marginTop: 8 }}>
              {bullets.map((b) => (
                <View key={b.icon} style={styles.bullet}>
                  <View style={[styles.bulletIcon, { backgroundColor: `${ACCENT}22` }]}>
                    <Text style={{ fontSize: 18 }}>
                      {b.icon === "link-variant" ? "🔗" : b.icon === "cellphone" ? "📱" : "💳"}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontWeight: "700" }}>{b.text}</Text>
                </View>
              ))}
            </View>

            {!!state.storeName && (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t("هيبدأ الطلب من", "Starting from")}: {state.storeName}
              </Text>
            )}

            <Button
              mode="contained"
              buttonColor={ACCENT}
              textColor="#1F1300"
              style={{ alignSelf: "stretch", borderRadius: 999 }}
              contentStyle={{ paddingVertical: 6 }}
              loading={busy === "start"}
              disabled={busy !== null}
              onPress={start}
            >
              {t("ابدأ طلبك الجماعي", "Start your group order")}
            </Button>
          </Card.Content>
        </Card>

        <Card mode="outlined" style={styles.card}>
          <Card.Title title={t("عندك كود دعوة؟", "Got an invite code?")} />
          <Card.Content style={styles.joinRow}>
            <TextInput
              mode="outlined"
              dense
              style={{ flex: 1 }}
              autoCapitalize="characters"
              placeholder={t("مثال: AH7K2P", "e.g. AH7K2P")}
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
            />
            <Button
              mode="contained-tonal"
              loading={busy === "join"}
              disabled={!code.trim() || busy !== null}
              onPress={join}
            >
              {t("انضم", "Join")}
            </Button>
          </Card.Content>
        </Card>
      </ScrollView>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { borderRadius: 20 },
  badge: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center" },
  bullet: { flexDirection: "row", alignItems: "center", gap: 12 },
  bulletIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  joinRow: { flexDirection: "row", gap: 8, alignItems: "center" },
});
