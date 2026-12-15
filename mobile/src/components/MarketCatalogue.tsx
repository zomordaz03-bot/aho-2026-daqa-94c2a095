import { SafeModal } from "@/components/SafeModal";
import {
  marketSections,
  type Department,
} from "../../../shared/market-departments";
import { useState } from "react";
import {
  FlatList,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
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
import { MaterialCommunityIcons } from "@/components/Icon";
import { productPhoto } from "@/lib/pharmacy-images";
import { AppImage } from "@/components/AppImage";
import { favorites, useFavorites } from "@/lib/favorites";
import { formatEGP } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import type { Product, Store } from "@/lib/types";
import { shadow } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";

type Props = {
  store: Store;
  products: Product[];
  visible: Product[];
  categories: string[];
  search: string;
  category: string;
  sort: string;
  available: boolean;
  onSearch: (value: string) => void;
  onCategory: (value: string) => void;
  onSort: (value: "default" | "price-asc" | "price-desc" | "name") => void;
  onAvailable: () => void;
  onReset: () => void;
  onOpen: (product: Product) => void;
  onAdd: (product: Product) => void;
};

export function MarketCatalogue(props: Props) {
  const {
    store,
    products,
    visible,
    categories,
    search,
    category,
    sort,
    available,
  } = props;
  const c = useTheme().colors;
  const [section, setSection] = useState<Department>("home");
  const {
    tabs,
    active,
    categories: names,
  } = marketSections(categories, section);
  const browsing = !search && !category;
  const items =
    browsing && active !== "home"
      ? visible.filter((p) => names.includes(p.category))
      : visible;
  const images = new Map<string, string>();
  for (const product of products)
    if (product.image && !images.has(product.category))
      images.set(product.category, product.image);
  const colors = {
    home: c.primary,
    beauty: "#9f1239",
    food: "#c2410c",
    fresh: "#166534",
  };
  const icons = {
    home: "home-outline",
    beauty: "lipstick",
    food: "silverware-fork-knife",
    fresh: "leaf-outline",
  };
  const rows = Math.min(3, Math.max(1, Math.ceil(names.length / 5)));
  const router = useRouter();
  const { t } = usePrefs();
  const labels = {
    home: t("الرئيسية", "Home"),
    beauty: t("الجمال", "Beauty"),
    food: t("ركن الأكل", "Food corner"),
    fresh: "Fresh",
  };
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const favs = useFavorites();
  const [panel, setPanel] = useState<"sort" | "filter" | null>(null);
  const sorts = [
    { key: "default" as const, label: t("الافتراضي", "Default") },
    { key: "price-asc" as const, label: t("الأقل سعراً", "Lowest price") },
    { key: "price-desc" as const, label: t("الأعلى سعراً", "Highest price") },
    { key: "name" as const, label: t("الاسم (أ-ي)", "Name") },
  ];
  const header = (
    <>
      <View style={styles.identity}>
        <AppImage uri={store.logo} style={styles.logo} decorative />
        <View style={styles.title}>
          <Text variant="titleLarge" numberOfLines={2}>
            {store.name}
          </Text>
          <Text variant="bodySmall" style={{ color: c.onSurfaceVariant }}>
            {store.isOpen ? t("مفتوح الآن", "Open now") : t("مغلق", "Closed")} ·{" "}
            {t("التوصيل", "Delivery")} {formatEGP(store.deliveryFee)}
          </Text>
        </View>
        <IconButton
          icon="bell-outline"
          accessibilityLabel={t("الإشعارات", "Notifications")}
          onPress={() => router.push("/notifications")}
        />
      </View>
      {!!store.minOrder && (
        <Text
          style={{ marginHorizontal: 16, marginBottom: 12 }}
          variant="bodySmall"
        >
          {t("الحد الأدنى", "Minimum")} · {formatEGP(store.minOrder)}
        </Text>
      )}
      {browsing && (
        <View style={{ paddingHorizontal: 12 }}>
          {tabs.length > 1 && (
            <View style={{ flexDirection: "row" }}>
              {tabs.map((key) => (
                <TouchableRipple
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active === key }}
                  onPress={() => setSection(key)}
                  style={{
                    flex: 1,
                    borderTopLeftRadius: 12,
                    borderTopRightRadius: 12,
                    backgroundColor: active === key ? colors[key] : c.surface,
                  }}
                >
                  <View
                    style={{ alignItems: "center", gap: 4, paddingVertical: 9 }}
                  >
                    <MaterialCommunityIcons
                      name={icons[key]}
                      size={21}
                      color={active === key ? "white" : c.onSurface}
                    />
                    <Text
                      variant="labelMedium"
                      style={{ color: active === key ? "white" : c.onSurface }}
                    >
                      {labels[key]}
                    </Text>
                  </View>
                </TouchableRipple>
              ))}
            </View>
          )}
          {active === "home" && store.cover ? (
            <AppImage
              uri={store.cover}
              contentFit="cover"
              style={{
                width: "100%",
                aspectRatio: 3,
                borderBottomLeftRadius: 18,
                borderBottomRightRadius: 18,
              }}
              decorative
            />
          ) : (
            <View
              style={{
                backgroundColor: colors[active],
                borderBottomLeftRadius: 18,
                borderBottomRightRadius: 18,
                padding: 16,
                flexDirection: "row",
                alignItems: "center",
                minHeight: 96,
              }}
            >
              <View style={styles.title}>
                <Text variant="titleMedium" style={{ color: "white" }}>
                  {active === "home" ? store.name : labels[active]}
                </Text>
                <Text style={{ color: "white" }}>
                  {items.length} {t("منتج", "products")}
                </Text>
              </View>
              {names
                .filter((n) => images.has(n))
                .slice(0, 3)
                .map((n) => (
                  <AppImage
                    key={n}
                    uri={images.get(n)}
                    contentFit="contain"
                    decorative
                    style={{
                      width: 48,
                      height: 48,
                      marginStart: -6,
                      borderRadius: 24,
                      backgroundColor: "white",
                    }}
                  />
                ))}
            </View>
          )}
          {!!names.length && (
            <Text variant="titleMedium" style={{ marginTop: 18 }}>
              {t("تسوق حسب الفئة", "Shop by category")}
            </Text>
          )}
        </View>
      )}
      <ScrollView
        key={active + String(browsing)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        {Array.from(
          {
            length: browsing
              ? Math.ceil(names.length / rows)
              : categories.length + 1,
          },
          (_, index) => (
            <View key={index} style={{ gap: 10 }}>
              {(browsing
                ? names.slice(index * rows, index * rows + rows)
                : [index === 0 ? "" : categories[index - 1]]
              ).map((cat) => (
                <TouchableRipple
                  key={cat}
                  onPress={() => props.onCategory(cat)}
                  accessibilityRole="button"
                  accessibilityLabel={cat || t("الكل", "All")}
                  accessibilityState={{ selected: category === cat }}
                >
                  <View style={{ width: 80, alignItems: "center", gap: 4 }}>
                    <View
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: browsing ? 14 : 32,
                        backgroundColor: c.surfaceVariant,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: category === cat ? 2 : 0,
                        borderColor: c.primary,
                      }}
                    >
                      {images.has(cat) ? (
                        <AppImage
                          uri={images.get(cat)}
                          contentFit="contain"
                          style={{ width: 54, height: 54 }}
                          decorative
                        />
                      ) : (
                        <MaterialCommunityIcons
                          name="basket-outline"
                          size={30}
                          color={c.primary}
                        />
                      )}
                    </View>
                    <Text
                      numberOfLines={2}
                      variant="labelMedium"
                      style={{ textAlign: "center", minHeight: 34 }}
                    >
                      {cat || t("الكل", "All")}
                    </Text>
                  </View>
                </TouchableRipple>
              ))}
            </View>
          ),
        )}
      </ScrollView>
      <View style={styles.filters}>
        <Button
          mode="outlined"
          icon="filter-variant"
          onPress={() => setPanel("filter")}
          accessibilityState={{ selected: available }}
        >
          {t("تصفية", "Filter")}
          {available ? " •" : ""}
        </Button>
        <Button
          mode="outlined"
          icon="sort"
          onPress={() => setPanel("sort")}
          accessibilityLabel={t("ترتيب المنتجات", "Sort products")}
        >
          {t("ترتيب", "Sort")}
          {sort !== "default" ? " •" : ""}
        </Button>
        <Text
          variant="bodySmall"
          style={{ color: c.onSurfaceVariant, flexShrink: 1 }}
        >
          {items.length} {t("منتج", "products")}
        </Text>
      </View>
      {(search || category || available || sort !== "default") && (
        <Button mode="text" onPress={props.onReset}>
          {t("مسح الفلاتر", "Clear filters")}
        </Button>
      )}
    </>
  );
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.screen, { backgroundColor: c.surface }]}
    >
      <View style={styles.searchRow}>
        <BackButton />
        <TextInput
          mode="outlined"
          value={search}
          onChangeText={props.onSearch}
          placeholder={t("نفسك في إيه؟", "What are you looking for?")}
          accessibilityLabel={t("ابحث داخل الماركت", "Search market")}
          right={<TextInput.Icon icon="magnify" />}
          style={[styles.search, { backgroundColor: c.surface }]}
        />
      </View>
      <FlatList
        key={columns + ":" + category + ":" + active}
        numColumns={columns}
        data={items}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(p) => p._id}
        ListHeaderComponent={header}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        initialNumToRender={8}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {t("لا توجد منتجات مطابقة لبحثك.", "No matching products.")}
          </Text>
        }
        renderItem={({ item: p }) => {
          const fav = favs.products.includes(p._id);
          return (
            <View
              style={[
                styles.product,
                shadow.card,
                {
                  maxWidth: `${100 / columns}%`,
                  backgroundColor: c.surface,
                  borderColor: c.outlineVariant,
                },
              ]}
            >
              <View>
                <TouchableRipple
                  onPress={() => props.onOpen(p)}
                  accessibilityRole="button"
                  accessibilityLabel={p.name}
                >
                  <View
                    style={[
                      styles.imageBox,
                      { backgroundColor: c.surfaceVariant },
                    ]}
                  >
                    {productPhoto(p, store).uri ||
                    productPhoto(p, store).bundledFallback ? (
                      <AppImage
                        {...productPhoto(p, store)}
                        contentFit="contain"
                        style={styles.productImage}
                        recyclingKey={p._id}
                        accessibilityLabel={p.name}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name="image-outline"
                        size={44}
                        color={c.onSurfaceVariant}
                      />
                    )}
                  </View>
                </TouchableRipple>
                <IconButton
                  icon={fav ? "heart" : "heart-outline"}
                  iconColor={fav ? c.error : c.onSurfaceVariant}
                  containerColor={c.surface}
                  style={styles.heart}
                  accessibilityLabel={
                    fav
                      ? t("إزالة من المفضلة", "Remove favorite")
                      : t("إضافة للمفضلة", "Add favorite")
                  }
                  accessibilityState={{ selected: fav }}
                  onPress={() => favorites.toggleProduct(p._id)}
                />
                <IconButton
                  icon="plus"
                  size={24}
                  style={{ position: "absolute", end: 0, bottom: 0 }}
                  containerColor={c.surface}
                  iconColor={c.tertiary}
                  disabled={!store.isOpen || p.isAvailable === false}
                  accessibilityLabel={`${t("أضف للسلة", "Add to basket")} ${p.name}`}
                  onPress={() => props.onAdd(p)}
                />
              </View>
              <View style={styles.details}>
                <Text
                  variant="labelSmall"
                  numberOfLines={1}
                  style={{ color: c.onSurfaceVariant }}
                >
                  {p.category}
                </Text>
                <Text
                  variant="titleSmall"
                  numberOfLines={2}
                  style={styles.name}
                  onPress={() => props.onOpen(p)}
                >
                  {p.name}
                </Text>
                <Text
                  variant="bodySmall"
                  numberOfLines={1}
                  style={[styles.description, { color: c.onSurfaceVariant }]}
                >
                  {p.description || " "}
                </Text>
                <Text variant="titleLarge" style={{ color: c.onSurface }}>
                  {formatEGP(p.price)}
                </Text>
                {p.isAvailable === false && (
                  <Text variant="labelSmall" style={{ color: c.error }}>
                    {t("غير متاح", "Unavailable")}
                  </Text>
                )}
              </View>
            </View>
          );
        }}
      />
      <SafeModal
        visible={panel !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPanel(null)}
      >
        <View style={[styles.modal, { backgroundColor: c.backdrop }]}>
          <SafeAreaView
            edges={["bottom"]}
            style={[styles.panel, { backgroundColor: c.surface }]}
          >
            <View style={styles.panelHeading}>
              <Text variant="titleLarge">
                {panel === "sort" ? t("ترتيب", "Sort") : t("تصفية", "Filter")}
              </Text>
              <IconButton
                icon="close"
                accessibilityLabel={t("إغلاق", "Close")}
                onPress={() => setPanel(null)}
              />
            </View>
            {panel === "sort" ? (
              sorts.map((s) => (
                <Button
                  key={s.key}
                  mode={sort === s.key ? "contained-tonal" : "text"}
                  onPress={() => {
                    props.onSort(s.key);
                    setPanel(null);
                  }}
                >
                  {s.label}
                </Button>
              ))
            ) : (
              <Button
                icon={available ? "checkbox-marked" : "checkbox-blank-outline"}
                onPress={props.onAvailable}
              >
                {t("المتاح فقط", "Available only")}
              </Button>
            )}
            <Button mode="contained" onPress={() => setPanel(null)}>
              {t("عرض المنتجات", "Show products")}
            </Button>
          </SafeAreaView>
        </View>
      </SafeModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 10,
    gap: 4,
  },
  search: { flex: 1, minWidth: 0, fontSize: 14 },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 16,
  },
  title: { flex: 1, minWidth: 0, gap: 4 },
  logo: { width: 40, height: 40, borderRadius: 8 },
  categories: { paddingHorizontal: 12, paddingVertical: 16, gap: 8 },
  filters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 16,
    flexWrap: "wrap",
  },
  list: { paddingBottom: 140 },
  row: { gap: 12, paddingHorizontal: 12, marginBottom: 12 },
  product: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  imageBox: { aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  productImage: { width: "86%", height: "86%" },
  heart: { position: "absolute", top: 4, start: 0, margin: 4 },
  details: { padding: 8, gap: 3 },
  name: { minHeight: 42 },
  description: { minHeight: 18 },
  empty: { textAlign: "center", padding: 32 },
  modal: { flex: 1, justifyContent: "flex-end" },
  panel: {
    padding: 16,
    gap: 12,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  panelHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
