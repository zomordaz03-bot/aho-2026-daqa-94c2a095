import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { referralShareMessage } from "../../shared/app-download";
import { Share, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Divider,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { referralQuery } from "@/lib/queries";
import { referralRepo } from "@/lib/repository";
import { formatEGP } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import { validateReferralCode } from "@/lib/validation";
import { Skeleton } from "@/components/States";
import { ACCENT } from "@/lib/theme";
import { dirIcon } from "@/lib/direction";

export default function Referral() {
  const theme = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { t, language } = usePrefs();

  const summary = useQuery(referralQuery());
  const [code, setCode] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const data = summary.data;
  const myCode = data?.code ?? "AHO";

  const redeem = useMutation({
    mutationFn: (value: string) => referralRepo.redeem(value),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ["referrals"] });
      await qc.invalidateQueries({ queryKey: ["wallet"] });
      setCode("");
      setToast(res?.message ?? t("تم تفعيل كود الدعوة 🎉", "Referral code applied 🎉"));
    },
    onError: (e: Error) =>
      setToast(e.message || t("الكود مش صالح", "That code couldn't be applied")),
  });

  const submit = () => {
    const invalid = validateReferralCode(code);
    if (invalid) {
      setToast(language === "ar" ? invalid.ar : invalid.en);
      return;
    }
    redeem.mutate(code.trim());
  };

  const share = () =>
    Share.share({
      message: referralShareMessage(myCode, language === "ar" ? "ar" : "en"),
    }).catch(() => {});

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))}
        />
        <Appbar.Content title={t("ادعُ أصدقاءك", "Invite friends")} />
      </BrandAppbar>

      <View style={styles.content}>
        <Card mode="contained" style={[styles.hero, { backgroundColor: theme.colors.primary }]}>
          <Card.Content style={{ gap: 8 }}>
            <Text
              variant="titleMedium"
              style={{ color: theme.colors.onPrimary, fontWeight: "900" }}
            >
              {t("كودك الخاص", "Your referral code")}
            </Text>
            {summary.isLoading ? (
              <Skeleton height={40} radius={12} />
            ) : (
              <Text variant="displaySmall" style={{ color: ACCENT, fontWeight: "900" }}>
                {myCode}
              </Text>
            )}
            <Text variant="bodySmall" style={{ color: theme.colors.onPrimary }}>
              {t(
                "صاحبك بياخد خصم على أول طلب وانت بتاخد رصيد في AHO Pay.",
                "Your friend gets a discount on their first order and you get AHO Pay credit.",
              )}
            </Text>
            <Button mode="contained" buttonColor={ACCENT} textColor="#1F1300" onPress={share}>
              {t("شارك الكود", "Share code")}
            </Button>
          </Card.Content>
        </Card>

        <Card mode="outlined" style={styles.card}>
          <Card.Content style={styles.stats}>
            <Stat label={t("دعوات", "Invites")} value={String(data?.invited ?? 0)} />
            <Divider style={styles.vDivider} />
            <Stat label={t("مفعّلة", "Rewarded")} value={String(data?.rewarded ?? 0)} />
            <Divider style={styles.vDivider} />
            <Stat label={t("أرباحك", "Earned")} value={formatEGP(data?.earned ?? 0)} />
          </Card.Content>
        </Card>

        <Card mode="outlined" style={styles.card}>
          <Card.Title title={t("عندك كود دعوة؟", "Have a referral code?")} />
          <Card.Content style={{ gap: 10 }}>
            <TextInput
              mode="outlined"
              label={t("كود الدعوة", "Referral code")}
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
            />
            <Button
              mode="contained"
              loading={redeem.isPending}
              disabled={redeem.isPending}
              onPress={submit}
            >
              {t("تفعيل", "Apply")}
            </Button>
          </Card.Content>
        </Card>
      </View>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Text variant="titleMedium" style={{ fontWeight: "900" }}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  hero: { borderRadius: 20 },
  card: { borderRadius: 16 },
  stats: { flexDirection: "row", alignItems: "center" },
  vDivider: { width: 1, height: 32 },
});
