import { AppSnackbar } from "@/components/AppSnackbar";
import { useMemo, useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  RadioButton,
  Surface,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppImage } from "@/components/AppImage";
import { productPhoto } from "@/lib/pharmacy-images";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeInDown } from "react-native-reanimated";
import { storeQuery } from "@/lib/queries";
import { cart } from "@/lib/cart";
import { favorites, useFavorites } from "@/lib/favorites";
import { formatEGP } from "@/lib/format";
import { ErrorState, Skeleton } from "@/components/States";
import { usePrefs } from "@/lib/prefs";
import { ACCENT } from "@/lib/theme";
import { ACCENT_ON } from "@/lib/brand-colors";
import { BackButton } from "@/components/BackButton";
import { goBackSafely } from "@/lib/back-navigation";

const FALLBACK =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1000&q=70";

export default function ProductDetails() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = usePrefs();
  const params = useLocalSearchParams<{ id: string; storeId?: string }>();
  const favs = useFavorites();

  const query = useQuery(storeQuery(String(params.storeId ?? "")));
  const store = query.data?.store;
  const product = useMemo(
    () => query.data?.products?.find((p) => p._id === params.id),
    [query.data, params.id],
  );

  const [quantity, setQuantity] = useState(1);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const extras = useMemo(() => {
    if (!product?.options) return 0;
    return product.options.reduce((sum, opt) => {
      const picked = choices[opt.title];
      const choice = opt.choices.find((c) => c.label === picked);
      return sum + (choice?.extraPrice ?? 0);
    }, 0);
  }, [product, choices]);

  const missingRequired = (product?.options ?? []).some((o) => o.required && !choices[o.title]);
  const unit = (product?.price ?? 0) + extras;
  const total = unit * quantity;

  const addToCart = () => {
    if (!store || !product) return;
    if (missingRequired) {
      setToast(t("اختار الاختيارات المطلوبة الأول", "Pick the required options first"));
      return;
    }
    const selected = Object.entries(choices).map(([title, label]) => `${title}: ${label}`);
    if (note.trim()) selected.push(note.trim());
    cart.add(store, product, quantity, selected, extras);
  };

  const isFav = product ? favs.products.includes(product._id) : false;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={[]}>
      <BrandAppbar>
        <BackButton />
        <Appbar.Content title={product?.name ?? t("تفاصيل الصنف", "Product details")} />
        {product && (
          <Appbar.Action
            icon={isFav ? "heart" : "heart-outline"}
            iconColor={isFav ? theme.colors.error : undefined}
            onPress={() => favorites.toggleProduct(product._id)}
          />
        )}
      </BrandAppbar>

      {query.isLoading ? (
        <View style={{ padding: 16, gap: 12 }}>
          <Skeleton height={220} radius={18} />
          <Skeleton height={22} width="60%" />
          <Skeleton height={16} width="80%" />
        </View>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !product ? (
        <ErrorState
          message={t("الصنف مش موجود دلوقتي.", "This product is unavailable.")}
          onRetry={() => goBackSafely(router, `/product/${params.id}`)}
        />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <Animated.View entering={FadeInDown.duration(260)}>
              <AppImage
                {...productPhoto(product, store)}
                fallback={FALLBACK}
                style={styles.hero}
                priority="high"
                accessibilityLabel={product.name}
              />
            </Animated.View>

            <View style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text variant="headlineSmall" style={{ fontWeight: "900", flex: 1 }}>
                  {product.name}
                </Text>
                <Text
                  variant="titleMedium"
                  style={{ fontWeight: "900", color: theme.colors.primary }}
                >
                  {formatEGP(product.price)}
                </Text>
              </View>
              {!!product.description && (
                <Text style={{ color: theme.colors.onSurfaceVariant }}>{product.description}</Text>
              )}
              <View style={styles.chips}>
                <Chip compact icon="storefront-outline">
                  {store?.name ?? "AHO"}
                </Chip>
                <Chip compact icon="clock-outline">
                  {store?.etaMinutes ?? 30} {t("دقيقة", "min")}
                </Chip>
                {!product.isAvailable && (
                  <Chip
                    compact
                    icon="alert"
                    style={{ backgroundColor: theme.colors.errorContainer }}
                  >
                    {t("غير متاح", "Unavailable")}
                  </Chip>
                )}
              </View>
            </View>

            {(product.options ?? []).map((opt) => (
              <Card key={opt.title} mode="outlined" style={styles.card}>
                <Card.Title
                  title={opt.title}
                  subtitle={opt.required ? t("مطلوب", "Required") : t("اختياري", "Optional")}
                />
                <Card.Content>
                  <RadioButton.Group
                    value={choices[opt.title] ?? ""}
                    onValueChange={(v) => setChoices((c) => ({ ...c, [opt.title]: v }))}
                  >
                    {opt.choices.map((c) => (
                      <RadioButton.Item
                        key={c.label}
                        value={c.label}
                        label={c.extraPrice ? `${c.label}  (+${formatEGP(c.extraPrice)})` : c.label}
                        labelVariant="bodyMedium"
                        style={{ paddingVertical: 0 }}
                      />
                    ))}
                  </RadioButton.Group>
                </Card.Content>
              </Card>
            ))}

            <Card mode="outlined" style={styles.card}>
              <Card.Content>
                <TextInput
                  mode="outlined"
                  label={t("ملاحظات للمطبخ (اختياري)", "Kitchen notes (optional)")}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  numberOfLines={3}
                />
              </Card.Content>
            </Card>

            <Card mode="outlined" style={styles.card}>
              <Card.Content style={{ gap: 6 }}>
                <View style={styles.rowBetween}>
                  <Text style={{ color: theme.colors.onSurfaceVariant }}>
                    {t("سعر الصنف", "Item price")}
                  </Text>
                  <Text style={{ fontWeight: "700" }}>{formatEGP(product.price)}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={{ color: theme.colors.onSurfaceVariant }}>
                    {t("الإضافات", "Add-ons")}
                  </Text>
                  <Text style={{ fontWeight: "700" }}>{formatEGP(extras)}</Text>
                </View>
                <Divider style={{ marginVertical: 4 }} />
                <View style={styles.rowBetween}>
                  <Text style={{ fontWeight: "900" }}>{t("الإجمالي", "Total")}</Text>
                  <Text style={{ fontWeight: "900" }}>{formatEGP(total)}</Text>
                </View>
              </Card.Content>
            </Card>
          </ScrollView>

          <Surface elevation={3} style={[styles.bar, { backgroundColor: theme.colors.surface, bottom: 12 + insets.bottom }]}>
            <View style={styles.stepper}>
              <IconButton
                icon="minus"
                mode="contained-tonal"
                size={18}
                onPress={() => setQuantity((q) => Math.max(1, q - 1))}
              />
              <Text
                variant="titleMedium"
                style={{ fontWeight: "900", minWidth: 22, textAlign: "center" }}
              >
                {quantity}
              </Text>
              <IconButton
                icon="plus"
                mode="contained-tonal"
                size={18}
                onPress={() => setQuantity((q) => Math.min(20, q + 1))}
              />
            </View>
            <Button
              mode="contained"
              style={{ flex: 1 }}
              buttonColor={ACCENT}
              textColor={ACCENT_ON}
              disabled={!product.isAvailable}
              onPress={addToCart}
            >
              {t("أضف للسلة", "Add to cart")} · {formatEGP(total)}
            </Button>
          </Surface>
        </>
      )}

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 130, gap: 12 },
  hero: { width: "100%", height: 220, borderRadius: 18 },
  card: { borderRadius: 16 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  stepper: { flexDirection: "row", alignItems: "center" },
  bar: {
    position: "absolute",
    insetInline: 12,
    bottom: 18,
    borderRadius: 20,
    padding: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
