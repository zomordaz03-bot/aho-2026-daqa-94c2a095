import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Surface,
  Text,
  useTheme,
} from "react-native-paper";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  groupOrdersRepo,
  groupTotals,
  participantSubtotal,
  shareUrlFor,
  useGroupOrder,
  type GroupItem,
} from "@/lib/group-order";
import { cart, useCart } from "@/lib/cart";
import { formatEGP } from "@/lib/format";
import { EmptyState, Skeleton } from "@/components/States";
import { usePrefs } from "@/lib/prefs";
import { ACCENT } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";
import { dirIcon } from "@/lib/direction";

export default function GroupBasket() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = usePrefs();
  const { id } = useLocalSearchParams<{ id: string }>();
  const localCopy = useGroupOrder(id ?? "");
  const cartState = useCart();
  const [toast, setToast] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["group-order", id, localCopy?.participants],
    queryFn: () => groupOrdersRepo.get(id!),
    enabled: !!id,
    refetchInterval: 15000,
  });

  const group = q.data;

  if (q.isLoading && !group) {
    return (
      <SafeAreaView style={{ flex: 1 }} edges={[]}>
        <BrandAppbar>
          <BackButton />
          <Appbar.Content title={t("الطلب الجماعي", "Group order")} />
        </BrandAppbar>
        <View style={{ padding: 16, gap: 12 }}>
          <Skeleton height={120} radius={18} />
          <Skeleton height={160} radius={18} />
        </View>
      </SafeAreaView>
    );
  }

  if (!group) {
    return (
      <SafeAreaView style={{ flex: 1 }} edges={[]}>
        <BrandAppbar>
          <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع" onPress={() => router.replace("/group-order")} />
          <Appbar.Content title={t("الطلب الجماعي", "Group order")} />
        </BrandAppbar>
        <EmptyState
          title={t("الطلب ده مش موجود أو انتهى", "This group order no longer exists")}
          actionLabel={t("ابدأ طلب جديد", "Start a new one")}
          onAction={() => router.replace("/group-order")}
        />
      </SafeAreaView>
    );
  }

  const me = group.participants.find((p) => p.isMe) ?? group.participants[0];
  const totals = groupTotals(group);
  const locked = group.status !== "open";
  const link = shareUrlFor(group);

  const refresh = () => qc.invalidateQueries({ queryKey: ["group-order"] });

  const setQty = async (item: GroupItem, quantity: number) => {
    const items = me.items
      .map((i) => (i.key === item.key ? { ...i, quantity } : i))
      .filter((i) => i.quantity > 0);
    await groupOrdersRepo.setMyItems(group._id, items);
    void refresh();
  };

  const share = async () => {
    const message = t(
      `مرحبًا 👋 لنطلب معًا من ${group.storeName ?? "AHO"}.\nانضم وأضف ما تريد:\n${link}`,
      `Hi 👋 let's order together from ${group.storeName ?? "AHO"}.\nJoin and add what you want:\n${link}`,
    );
    try {
      await Share.share({ message });
    } catch {
      setToast(t("تعذّرت المشاركة، انسخ الكود يدويًا", "Sharing failed, copy the code manually"));
    }
  };

  /** Bridge: whatever the user built in their own cart becomes their share. */
  const pullFromCart = async () => {
    const merged: GroupItem[] = [...me.items];
    for (const line of cartState.lines) {
      const found = merged.find((m) => m.key === line.key);
      if (found) found.quantity += line.quantity;
      else
        merged.push({
          key: line.key,
          productId: line.productId,
          name: line.name,
          price: line.price,
          quantity: line.quantity,
          image: line.image,
          selectedOptions: line.options,
        });
    }
    await groupOrdersRepo.setMyItems(group._id, merged);
    cart.clear();
    void refresh();
    setToast(t("تمت إضافة أصنافك للطلب الجماعي", "Your items were added to the group"));
  };

  const checkout = async () => {
    const items = group.participants.flatMap((p) => p.items);
    if (!items.length) {
      setToast(t("مفيش أصناف في الطلب لسه", "No items in the group order yet"));
      return;
    }
    cart.clearStore(group.storeId);
    for (const item of items) {
      cart.add(
        {
          _id: group.storeId,
          name: group.storeName ?? "",
          deliveryFee: group.deliveryFee ?? 0,
        },
        {
          _id: item.productId,
          name: item.name,
          price: item.price,
          image: item.image,
          category: "",
          isAvailable: true,
        },
        item.quantity,
        item.selectedOptions ?? [],
      );
    }
    await groupOrdersRepo.setStatus(group._id, "locked");
    router.push("/checkout");
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={[]}>
      <BrandAppbar>
        <Appbar.Action icon={dirIcon("arrow-right")} accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/group-order"))}
        />
        <Appbar.Content
          title={t("الطلب الجماعي", "Group order")}
          subtitle={group.storeName ?? undefined}
        />
        <Appbar.Action icon="share-variant" onPress={share} />
      </BrandAppbar>

      <ScrollView contentContainerStyle={styles.content}>
        <Card mode="outlined" style={styles.card}>
          <Card.Content style={{ gap: 12 }}>
            <View style={styles.row}>
              <View>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t("كود الانضمام", "Join code")}
                </Text>
                <Text variant="headlineSmall" style={{ fontWeight: "900", letterSpacing: 4 }}>
                  {group.code}
                </Text>
              </View>
              <IconButton icon="share-variant" mode="contained-tonal" onPress={share} />
            </View>
            <Button
              mode="contained"
              buttonColor={ACCENT}
              textColor="#1F1300"
              onPress={share}
              style={{ borderRadius: 999 }}
            >
              {t("شارك الرابط مع أصدقائك", "Share the link with friends")}
            </Button>
            {group.local && (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t(
                  "الوضع التجريبي: المشاركة اللحظية هتشتغل بعد تفعيل الخدمة على السيرفر.",
                  "Demo mode: live sharing works once the server enables the service.",
                )}
              </Text>
            )}
          </Card.Content>
        </Card>

        <View style={styles.stats}>
          <Chip icon="account-group">
            {totals.people} {t("مشارك", "people")}
          </Chip>
          <Chip icon="basket-outline">
            {totals.count} {t("صنف", "items")}
          </Chip>
          <Chip icon="cash">{formatEGP(totals.subtotal)}</Chip>
        </View>

        {group.participants.map((p) => (
          <Card key={p.id} mode="outlined" style={styles.card}>
            <Card.Title
              title={p.isMe ? t("أنت", "You") : p.name}
              titleStyle={{ fontWeight: "800" }}
              subtitle={p.isHost ? t("صاحب الطلب", "Host") : undefined}
              right={() => (
                <Text style={{ marginInlineEnd: 16, fontWeight: "900", color: theme.colors.primary }}>
                  {formatEGP(participantSubtotal(p))}
                </Text>
              )}
            />
            <Card.Content style={{ gap: 10 }}>
              {p.items.length === 0 ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t("لسه مضافش أصناف", "No items yet")}
                </Text>
              ) : (
                p.items.map((item) => (
                  <View key={item.key} style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontWeight: "700" }} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {!!item.selectedOptions?.length && (
                        <Text
                          variant="bodySmall"
                          style={{ color: theme.colors.onSurfaceVariant }}
                          numberOfLines={1}
                        >
                          {item.selectedOptions.join(" · ")}
                        </Text>
                      )}
                      <Text style={{ color: theme.colors.primary, fontWeight: "800" }}>
                        {formatEGP(item.price * item.quantity)}
                      </Text>
                    </View>
                    {p.isMe && !locked ? (
                      <View style={styles.stepper}>
                        <IconButton
                          icon={item.quantity === 1 ? "trash-can-outline" : "minus"}
                          size={18}
                          mode="contained-tonal"
                          onPress={() => void setQty(item, item.quantity - 1)}
                        />
                        <Text style={{ fontWeight: "800", minWidth: 20, textAlign: "center" }}>
                          {item.quantity}
                        </Text>
                        <IconButton
                          icon="plus"
                          size={18}
                          mode="contained-tonal"
                          onPress={() => void setQty(item, item.quantity + 1)}
                        />
                      </View>
                    ) : (
                      <Text style={{ fontWeight: "800" }}>×{item.quantity}</Text>
                    )}
                  </View>
                ))
              )}
            </Card.Content>
          </Card>
        ))}

        {!locked && (
          <View style={{ gap: 10 }}>
            <Button
              mode="outlined"
              icon="plus"
              onPress={() => router.push({ pathname: "/store/[id]", params: { id: group.storeId } })}
            >
              {t("أضف أصنافك من المتجر", "Add your items from the store")}
            </Button>
            {cartState.lines.length > 0 && (
              <Button mode="contained-tonal" icon="cart-arrow-down" onPress={pullFromCart}>
                {t(
                  `انقل سلتي (${cartState.lines.length}) للطلب الجماعي`,
                  `Move my cart (${cartState.lines.length}) into the group`,
                )}
              </Button>
            )}
          </View>
        )}

        <Divider />
      </ScrollView>

      <Surface elevation={3} style={[styles.bar, { backgroundColor: theme.colors.surface, bottom: 12 + insets.bottom }]}>
        <View style={{ flex: 1 }}>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t("إجمالي المجموعة", "Group total")}
          </Text>
          <Text variant="titleMedium" style={{ fontWeight: "900" }}>
            {formatEGP(totals.subtotal)}
          </Text>
        </View>
        <Button
          mode="contained"
          buttonColor={ACCENT}
          textColor="#1F1300"
          disabled={locked}
          onPress={checkout}
        >
          {locked ? t("الطلب اتقفل", "Locked") : t("إتمام الطلب", "Place order")}
        </Button>
      </Surface>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3000}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 130 },
  card: { borderRadius: 18 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepper: { flexDirection: "row", alignItems: "center" },
  bar: {
    position: "absolute",
    start: 12,
    end: 12,
    bottom: 18,
    borderRadius: 20,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
