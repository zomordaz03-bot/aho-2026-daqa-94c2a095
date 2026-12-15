import { useState, type ComponentProps } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import {
  Button,
  IconButton,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { MarketCatalogue } from "./MarketCatalogue";
import { AppImage } from "./AppImage";
import { BackButton } from "./BackButton";
import { MaterialCommunityIcons } from "./Icon";
import { productPhoto, storePhoto } from "@/lib/pharmacy-images";
import { formatEGP } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import { kioskGroups } from "../../../shared/kiosk-catalogue";
import { dirIcon } from "@/lib/direction";

export function KioskCatalogue(props: ComponentProps<typeof MarketCatalogue>) {
  const { store, products, visible, categories, search, category } = props;
  const c = useTheme().colors;
  const { t } = usePrefs();
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const browsing = !category && !search;
  const { width } = useWindowDimensions();
  const size = Math.min(160, Math.floor((width - 56) / (browsing ? 3 : 2)));
  const groups = kioskGroups(visible);
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.screen, { backgroundColor: c.surface }]}
    >
      <View style={styles.toolbar}>
        <BackButton />
        <Text variant="titleLarge" numberOfLines={2} style={styles.title}>
          {store.name}
        </Text>
        <IconButton
          icon="magnify"
          accessibilityLabel={t("ابحث داخل قائمة المتجر", "Search store menu")}
          onPress={() => setSearching((v) => !v)}
        />
        <IconButton
          icon="cart-outline"
          accessibilityLabel={t("السلة", "Basket")}
          onPress={() => router.push("/cart")}
        />
      </View>
      {(searching || search) && (
        <TextInput
          mode="outlined"
          value={search}
          onChangeText={props.onSearch}
          placeholder={t("ابحث داخل قائمة المتجر...", "Search store menu...")}
          style={styles.search}
        />
      )}
      <FlatList
        key={category || "all"}
        keyboardShouldPersistTaps="handled"
        data={groups}
        keyExtractor={(g) => g.name}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            {browsing && (
              <>
                {store.cover && (
                  <AppImage
                    {...storePhoto(store)}
                    contentFit="cover"
                    style={styles.cover}
                    accessibilityLabel={store.name}
                  />
                )}
                <View
                  style={[
                    styles.info,
                    {
                      marginHorizontal: 12,
                      marginTop: store.cover ? -28 : 10,
                      borderRadius: 18,
                      backgroundColor: c.surface,
                      borderWidth: 1,
                      borderColor: c.outlineVariant,
                    },
                  ]}
                >
                  <View style={styles.identity}>
                    {store.logo && (
                      <AppImage
                        uri={store.logo}
                        contentFit="contain"
                        style={styles.logo}
                        decorative
                      />
                    )}
                    <View style={styles.title}>
                      <Text variant="headlineSmall">{store.name}</Text>
                      {!!store.description && (
                        <Text style={{ color: c.onSurfaceVariant }}>
                          {store.description}
                        </Text>
                      )}
                    </View>
                  </View>
                  <View
                    style={[
                      styles.stats,
                      { backgroundColor: c.surfaceVariant },
                    ]}
                  >
                    {typeof store.rating === "number" && (
                      <Text>★ {store.rating.toFixed(1)}</Text>
                    )}
                    {!!store.etaMinutes && (
                      <Text>
                        {store.etaMinutes} {t("دقيقة", "min")}
                      </Text>
                    )}
                    <Text>
                      {t("التوصيل", "Delivery")} {formatEGP(store.deliveryFee)}
                    </Text>
                  </View>
                  {!!store.minOrder && (
                    <Text variant="bodySmall" style={{ textAlign: "center" }}>
                      {t("الحد الأدنى", "Minimum")} ·{" "}
                      {formatEGP(store.minOrder)}
                    </Text>
                  )}
                  {!store.isOpen && (
                    <Text
                      style={[
                        styles.closed,
                        {
                          backgroundColor: c.errorContainer,
                          color: c.onErrorContainer,
                        },
                      ]}
                    >
                      {t("المتجر مغلق", "Store closed")}
                    </Text>
                  )}
                </View>
              </>
            )}
            {!search && !category && (
              <View style={styles.info}>
                <Text variant="titleLarge">
                  {t("تسوق بالأقسام", "Shop by category")}
                </Text>
                <View style={styles.categories}>
                  {categories.map((name) => {
                    const image = products.find(
                      (p) => p.category === name && p.image,
                    )?.image;
                    return (
                      <TouchableRipple
                        key={name}
                        onPress={() => props.onCategory(name)}
                        accessibilityRole="button"
                        accessibilityLabel={name}
                        style={[
                          styles.category,
                          { backgroundColor: c.surfaceVariant },
                        ]}
                      >
                        <View style={styles.categoryInner}>
                          <Text numberOfLines={2} style={styles.categoryName}>
                            {name}
                          </Text>
                          {image ? (
                            <AppImage
                              uri={image}
                              contentFit="contain"
                              style={styles.categoryImage}
                              decorative
                            />
                          ) : (
                            <MaterialCommunityIcons
                              name="basket-outline"
                              size={40}
                              color={c.onSurfaceVariant}
                            />
                          )}
                        </View>
                      </TouchableRipple>
                    );
                  })}
                </View>
              </View>
            )}
            {(category || search) && (
              <Button onPress={props.onReset}>
                {t("عرض الكل", "View all")}
              </Button>
            )}
          </>
        }
        ListEmptyComponent={
          <Text style={styles.info}>
            {t("لا توجد منتجات مطابقة لبحثك.", "No matching products.")}
          </Text>
        }
        renderItem={({ item: group }) => (
          <View style={styles.section}>
            <View style={styles.heading}>
              <Text variant="titleLarge" style={styles.title}>
                {group.name}
              </Text>
              {!category && (
                <Button
                  onPress={() => props.onCategory(group.name)}
                  textColor={c.error}
                  icon={dirIcon("chevron-left")}
                >
                  {t("عرض الكل", "View all")}
                </Button>
              )}
            </View>
            <FlatList
              key={browsing ? "row" : "grid"}
              horizontal={browsing}
              numColumns={browsing ? 1 : 2}
              columnWrapperStyle={browsing ? undefined : { gap: 12 }}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.products}
              data={group.items}
              keyExtractor={(p) => p._id}
              renderItem={({ item: p }) => (
                <View key={p._id} style={[styles.product, { width: size }]}>
                  <View
                    style={[
                      styles.image,
                      { backgroundColor: c.surfaceVariant },
                    ]}
                  >
                    <TouchableRipple
                      onPress={() => props.onOpen(p)}
                      accessibilityRole="button"
                      accessibilityLabel={p.name}
                      style={styles.image}
                    >
                      <AppImage
                        {...productPhoto(p, store)}
                        contentFit="contain"
                        style={styles.pack}
                        accessibilityLabel={p.name}
                      />
                    </TouchableRipple>
                    <IconButton
                      mode="contained"
                      icon="plus"
                      containerColor={c.error}
                      iconColor={c.onError}
                      style={[styles.plus, { borderColor: c.surface }]}
                      disabled={!store.isOpen || p.isAvailable === false}
                      accessibilityLabel={`${t("أضف للسلة", "Add to basket")} ${p.name}`}
                      onPress={() => props.onAdd(p)}
                    />
                  </View>
                  <Text variant="titleSmall" style={styles.price}>
                    {formatEGP(p.price)}
                  </Text>
                  <Text
                    variant="bodySmall"
                    numberOfLines={2}
                    onPress={() => props.onOpen(p)}
                  >
                    {p.name}
                  </Text>
                </View>
              )}
            />
          </View>
        )}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  toolbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  title: { flex: 1, minWidth: 0 },
  search: { margin: 12 },
  list: { paddingBottom: 140 },
  cover: { width: "100%", aspectRatio: 2 },
  info: { padding: 16, gap: 20 },
  identity: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 64, height: 64 },
  stats: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    padding: 14,
    gap: 12,
    borderRadius: 8,
  },
  closed: { padding: 14, textAlign: "center", borderRadius: 8 },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  category: { width: "31%", borderRadius: 8, overflow: "hidden" },
  categoryInner: { padding: 10, alignItems: "center", gap: 8 },
  categoryName: { minHeight: 42, textAlign: "center" },
  categoryImage: { width: "85%", maxWidth: 90, aspectRatio: 1 },
  section: { paddingVertical: 20 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
  products: { paddingHorizontal: 16, gap: 12 },
  product: { paddingBottom: 8 },
  image: { width: "100%", aspectRatio: 1, borderRadius: 8 },
  pack: { width: "84%", height: "84%", margin: "8%" },
  plus: { position: "absolute", bottom: -8, end: -4, borderWidth: 2 },
  price: { marginTop: 20, marginBottom: 8 },
});
