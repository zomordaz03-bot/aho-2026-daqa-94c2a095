import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  IconButton,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orderReviewQuery } from "@/lib/queries";
import { reviewsRepo } from "@/lib/repository";
import { usePrefs } from "@/lib/prefs";
import { validateComment, validateRating } from "@/lib/validation";
import { ACCENT } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";
import { goBackSafely } from "@/lib/back-navigation";

export default function OrderReview() {
  const theme = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { t, language } = usePrefs();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = String(id ?? "");

  const existing = useQuery(orderReviewQuery(orderId));
  const [rating, setRating] = useState(0);
  const [riderRating, setRiderRating] = useState(0);
  const [comment, setComment] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const saved = existing.data;
  const stars = rating || saved?.rating || 0;

  const submit = useMutation({
    mutationFn: () =>
      reviewsRepo.submit({
        orderId,
        rating: stars,
        comment: comment.trim() || undefined,
        riderRating: riderRating || undefined,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["reviews"] });
      await qc.invalidateQueries({ queryKey: ["orders"] });
      setToast(t("شكرًا لتقييمك 🌟", "Thanks for your rating 🌟"));
      setTimeout(() => goBackSafely(router, `/review/${orderId}`), 900);
    },
    onError: (e: Error) =>
      setToast(e.message || t("تعذّر إرسال التقييم", "Couldn't submit your rating")),
  });

  const send = () => {
    const badRating = validateRating(stars);
    if (badRating) return setToast(language === "ar" ? badRating.ar : badRating.en);
    const badComment = validateComment(comment);
    if (badComment) return setToast(language === "ar" ? badComment.ar : badComment.en);
    submit.mutate();
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <BackButton />
        <Appbar.Content title={t("تقييم الطلب", "Rate your order")} />
      </BrandAppbar>

      <View style={styles.content}>
        <Card mode="outlined" style={styles.card}>
          <Card.Title title={t("إيه رأيك في الطلب؟", "How was your order?")} />
          <Card.Content>
            <Stars value={stars} onChange={setRating} />
          </Card.Content>
        </Card>

        <Card mode="outlined" style={styles.card}>
          <Card.Title title={t("الكابتن", "Your rider")} />
          <Card.Content>
            <Stars value={riderRating || saved?.riderRating || 0} onChange={setRiderRating} />
          </Card.Content>
        </Card>

        <Card mode="outlined" style={styles.card}>
          <Card.Content>
            <TextInput
              mode="outlined"
              label={t("تعليق (اختياري)", "Comment (optional)")}
              value={comment || saved?.comment || ""}
              onChangeText={setComment}
              multiline
              numberOfLines={4}
              maxLength={500}
            />
          </Card.Content>
        </Card>

        <Button
          mode="contained"
          buttonColor={ACCENT}
          textColor="#1F1300"
          loading={submit.isPending}
          disabled={submit.isPending}
          onPress={send}
        >
          {saved ? t("تحديث التقييم", "Update rating") : t("إرسال التقييم", "Submit rating")}
        </Button>

        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {t(
            "تقييمك بيساعد المتاجر والكباتن يحسّنوا الخدمة.",
            "Your rating helps stores and riders improve.",
          )}
        </Text>
      </View>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <IconButton
          key={n}
          icon={n <= value ? "star" : "star-outline"}
          iconColor={n <= value ? ACCENT : undefined}
          size={34}
          onPress={() => onChange(n)}
          accessibilityLabel={`${n}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  card: { borderRadius: 16 },
  stars: { flexDirection: "row", justifyContent: "center" },
});
