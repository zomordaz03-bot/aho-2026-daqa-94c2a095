import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { FlatList, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Chip,
  Divider,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatEGP } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import { ACCENT } from "@/lib/theme";
import { dirIcon } from "@/lib/direction";

type Coupon = {
  code: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  value: number;
  minOrder: number;
  expiresAt: string;
};


export default function Coupons() {
  const theme = useTheme();
  const router = useRouter();
  const { t, language } = usePrefs();
  const [code, setCode] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["coupons"],
    queryFn: async () => {
      const data = await api<Coupon[] | { items?: Coupon[] }>("/customer/coupons");
      const items = Array.isArray(data) ? data : (data.items ?? []);
      return items;
    },
    // The endpoint is optional on the backend — never block the screen on it.
    retry: false,
    staleTime: 5 * 60_000,
  });

  // Only real, server-issued coupons are listed — no sample codes.
  const coupons = query.data ?? [];

  const apply = (value: string) => {
    const picked = value.trim().toUpperCase();
    if (!picked) return;
    router.push({ pathname: "/cart", params: { coupon: picked } });
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))}
        />
        <Appbar.Content title={t("الكوبونات", "Coupons")} />
      </BrandAppbar>

      <FlatList
        removeClippedSubviews
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={60}
        windowSize={7}
        data={coupons}
        keyExtractor={(c) => c.code}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <Card mode="outlined" style={styles.card}>
            <Card.Content style={{ gap: 10 }}>
              <Text variant="titleMedium" style={{ fontWeight: "800" }}>
                {t("عندك كود؟", "Got a code?")}
              </Text>
              <TextInput
                mode="outlined"
                autoCapitalize="characters"
                label={t("اكتب كود الخصم", "Enter promo code")}
                value={code}
                onChangeText={setCode}
                left={<TextInput.Icon icon="ticket-percent-outline" />}
              />
              <Button
                mode="contained"
                buttonColor={ACCENT}
                textColor="#1F1300"
                disabled={!code.trim()}
                onPress={() => apply(code)}
              >
                {t("تفعيل الكود", "Apply code")}
              </Button>
            </Card.Content>
          </Card>
        }
        ListEmptyComponent={
          <Text style={{ textAlign: "center", color: theme.colors.onSurfaceVariant, marginTop: 24 }}>
            {t("مفيش كوبونات متاحة دلوقتي — هتظهر هنا أول ما يكون فيه عرض.", "No coupons right now — new offers will show up here.")}
          </Text>
        }
        renderItem={({ item, index }) => (
          <View>
            <Card mode="outlined" style={styles.card}>
              <Card.Content style={{ gap: 8 }}>
                <View style={styles.row}>
                  <Chip
                    compact
                    icon="ticket-confirmation-outline"
                    style={{ backgroundColor: theme.colors.primaryContainer }}
                  >
                    {item.code}
                  </Chip>
                  <Text style={{ fontWeight: "900" }}>{formatEGP(item.value)}</Text>
                </View>
                <Text variant="titleSmall" style={{ fontWeight: "800" }}>
                  {language === "ar" ? item.titleAr : item.titleEn}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {language === "ar" ? item.descAr : item.descEn}
                </Text>
                <Divider />
                <View style={styles.row}>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {t("حد أدنى", "Min order")} {formatEGP(item.minOrder)}
                  </Text>
                  <Button
                    compact
                    onPress={() => {
                      setCode(item.code);
                      setToast(t("الكود اتنسخ للحقل", "Code added to the field"));
                    }}
                  >
                    {t("استخدم", "Use")}
                  </Button>
                </View>
              </Card.Content>
            </Card>
          </View>
        )}
      />

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={2500}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 40, gap: 12 },
  card: { borderRadius: 18 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
