import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  Appbar,
  Button,
  Card,
  Divider,
  List,
  SegmentedButtons,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import Animated, { FadeInDown } from "react-native-reanimated";
import { api } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { ACCENT } from "@/lib/theme";

import { SUPPORT_PHONE, SUPPORT_CALL_URL, SUPPORT_EMAIL, SUPPORT_EMAIL_URL, SUPPORT_WHATSAPP_URL } from "@/lib/support-contact";
import { dirIcon } from "@/lib/direction";

type Topic = "order" | "payment" | "other";

export default function Contact() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = usePrefs();
  const [topic, setTopic] = useState<Topic>("order");
  const [orderId, setOrderId] = useState("");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: () =>
      api("/customer/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          topic,
          orderId: orderId.trim() || undefined,
          message: message.trim(),
        }),
      }),
    onSuccess: () => {
      setMessage("");
      setOrderId("");
      setToast(
        t("وصلتنا رسالتك، هنرد خلال ساعة.", "Message received — we'll reply within an hour."),
      );
    },
    onError: () =>
      setToast(
        t(
          "تعذّر الإرسال دلوقتي، جرّب واتساب أو اتصال.",
          "Couldn't send right now — try WhatsApp or a call.",
        ),
      ),
  });

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))}
        />
        <Appbar.Content title={t("اتصل بنا", "Contact us")} />
      </BrandAppbar>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.duration(260)}>
            <Card mode="outlined" style={styles.card}>
              <Card.Content style={{ gap: 4 }}>
                <Text variant="titleMedium" style={{ fontWeight: "800" }}>
                  {t("فريق الدعم متاح ٢٤ ساعة", "Support is available 24/7")}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t(
                    "متوسط وقت الرد أقل من ١٠ دقايق على واتساب.",
                    "Average reply time is under 10 minutes on WhatsApp.",
                  )}
                </Text>
              </Card.Content>
            </Card>
          </Animated.View>

          <Card mode="outlined" style={styles.card}>
            <Card.Content style={{ paddingHorizontal: 0 }}>
              <List.Item
                title={t("واتساب", "WhatsApp")}
                description={SUPPORT_PHONE}
                left={(p) => <List.Icon {...p} icon="whatsapp" />}
                onPress={() => Linking.openURL(SUPPORT_WHATSAPP_URL)}
              />
              <Divider />
              <List.Item
                title={t("اتصال هاتفي", "Call us")}
                description={SUPPORT_PHONE}
                left={(p) => <List.Icon {...p} icon="phone" />}
                onPress={() => Linking.openURL(SUPPORT_CALL_URL)}
              />
              <Divider />
              <List.Item
                title={t("البريد الإلكتروني", "Email")}
                description={SUPPORT_EMAIL}
                left={(p) => <List.Icon {...p} icon="email-outline" />}
                onPress={() => Linking.openURL(SUPPORT_EMAIL_URL)}
              />
            </Card.Content>
          </Card>

          <Card mode="outlined" style={styles.card}>
            <Card.Title title={t("ابعتلنا رسالة", "Send us a message")} />
            <Card.Content style={{ gap: 12 }}>
              <SegmentedButtons
                value={topic}
                onValueChange={(v) => setTopic(v as Topic)}
                buttons={[
                  { value: "order", label: t("طلب", "Order") },
                  { value: "payment", label: t("دفع", "Payment") },
                  { value: "other", label: t("أخرى", "Other") },
                ]}
              />
              {topic !== "other" && (
                <TextInput
                  mode="outlined"
                  label={t("رقم الطلب (اختياري)", "Order number (optional)")}
                  value={orderId}
                  onChangeText={setOrderId}
                  left={<TextInput.Icon icon="receipt" />}
                />
              )}
              <TextInput
                mode="outlined"
                label={t("رسالتك", "Your message")}
                value={message}
                onChangeText={setMessage}
                multiline
                numberOfLines={5}
              />
              <Button
                mode="contained"
                buttonColor={ACCENT}
                textColor="#1F1300"
                loading={send.isPending}
                disabled={send.isPending || message.trim().length < 5}
                onPress={() => send.mutate()}
              >
                {t("إرسال", "Send")}
              </Button>
            </Card.Content>
          </Card>

          <View style={{ alignItems: "center" }}>
            <Button onPress={() => router.push("/support")}>
              {t("زوّر مركز المساعدة", "Visit the Help Center")}
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { borderRadius: 18 },
});
