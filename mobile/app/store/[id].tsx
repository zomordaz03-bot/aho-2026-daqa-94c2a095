import { SafeModal } from "@/components/SafeModal";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "react-native-paper";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@/components/Icon";
import { AppImage } from "@/components/AppImage";
import { storePhoto, productPhoto } from "@/lib/pharmacy-images";
import { storeQuery, storeRatingQuery, findCachedStore } from "@/lib/queries";
import { formatEGP } from "@/lib/format";
import { ErrorState } from "@/components/States";
import { cart, cartCount, useCart } from "@/lib/cart";
import { favorites, useFavorites } from "@/lib/favorites";
import type { Product, ProductOption, Store } from "@/lib/types";
import { ACCENT, BRAND, shadow, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, brandTint } from "@/lib/theme";
import { ACCENT_ON } from "@/lib/brand-colors";
import { PrescriptionScan } from "@/components/PrescriptionScan";
import { MarketCatalogue } from "@/components/MarketCatalogue";
import { KioskCatalogue } from "@/components/KioskCatalogue";
import { isAhoKiosk, isAhoMart } from "../../../shared/kiosk-catalogue";
import { BackButton } from "@/components/BackButton";
import { useBasketQuote } from "@/lib/order-quote";

// Same layout as the website store page: cover, overlapping info card,
// search + category chips + sort/availability filters, product cards, cart bar.
type SortKey = "default" | "price-asc" | "price-desc" | "name";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "default", label: "الافتراضي" },
  { key: "price-asc", label: "الأقل سعراً" },
  { key: "price-desc", label: "الأعلى سعراً" },
  { key: "name", label: "الاسم (أ-ي)" },
];

export default function StoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const cartState = useCart();
  // Same server price as the basket and checkout.
  const priced = useBasketQuote(cartState);
  const favs = useFavorites();
  const qc = useQueryClient();
  const query = useQuery(storeQuery(String(id)));
  const seed = useMemo(() => (query.data ? undefined : findCachedStore(qc, String(id))), [qc, id, query.data]);
  const loadingProducts = query.isLoading && !!seed;
  const rating = useQuery(storeRatingQuery(String(id)));
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<SortKey>("default");
  const [available, setAvailable] = useState(false);
  const [selected, setSelected] = useState<Product | null>(null);

  const store = query.data?.store ?? seed;
  const products = useMemo(() => query.data?.products ?? [], [query.data]);
  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))) as string[],
    [products],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    let items = products;
    if (category) items = items.filter((p) => p.category === category);
    if (needle)
      items = items.filter(
        (p) => p.name.toLowerCase().includes(needle) || (p.description || "").toLowerCase().includes(needle),
      );
    if (available) items = items.filter((p) => p.isAvailable !== false);
    if (sort === "price-asc") items = [...items].sort((a, b) => a.price - b.price);
    else if (sort === "price-desc") items = [...items].sort((a, b) => b.price - a.price);
    else if (sort === "name") items = [...items].sort((a, b) => a.name.localeCompare(b.name, "ar"));
    return items;
  }, [products, category, search, available, sort]);

  const filtered = !!search || !!category || available || sort !== "default";
  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setSort("default");
    setAvailable(false);
  };

  // Every store keeps its own unfinished basket; adding never discards another.
  const withStoreCheck = (fn: () => void) => fn();

  const quickAdd = (p: Product) => {
    // Closed stores can be browsed but not ordered from; the server would reject it at checkout.
    if (!store || store.isOpen === false || p.isAvailable === false) return;
    if ((p.options || []).some((o) => o.required)) {
      setSelected(p);
      return;
    }
    withStoreCheck(() => {
      cart.add(store, p, 1, [], 0);
    });
  };

  if (query.isLoading && !seed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, padding: 20, gap: 16 }}>
        <BackButton />
        <View style={[styles.skel, { height: 176, borderRadius: 24, backgroundColor: BRAND, opacity: 0.12 }]} />
        <View style={[styles.skel, { height: 22, width: "50%", backgroundColor: c.surfaceVariant }]} />
        <View style={[styles.skel, { height: 80, borderRadius: 16, backgroundColor: c.surfaceVariant }]} />
      </SafeAreaView>
    );
  }
  if (!store) return <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top"]}><BackButton /><ErrorState error={query.error} onRetry={() => query.refetch()} /></SafeAreaView>;

  const fav = favs.stores.includes(store._id);
  const ratingValue = rating.data?.average ?? store.rating;
  const count = cartCount(cartState);
  const forThisStore = cartState.storeId === store._id && count > 0;
  const StoreCatalogue = isAhoKiosk(store) ? KioskCatalogue : MarketCatalogue;

  const header = (
    <View>
      {/* Cover */}
      <View style={styles.cover}>
        <AppImage {...storePhoto(store)} style={StyleSheet.absoluteFill} priority="high" recyclingKey={store._id} decorative />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
        <SafeAreaView edges={["top"]} style={styles.coverBar}>
          <View style={{ backgroundColor: c.surface, borderRadius: 24 }}><BackButton /></View>
          <Pressable
            onPress={() => favorites.toggleStore(store._id)}
            style={styles.roundBtn}
            accessibilityRole="button"
            accessibilityLabel={fav ? "إزالة من المفضلة" : "إضافة للمفضلة"}
          >
            <MaterialCommunityIcons name={fav ? "heart" : "heart-outline"} size={18} color={fav ? "#DC2626" : "#0F172A"} />
          </Pressable>
        </SafeAreaView>
        {typeof ratingValue === "number" && (
          <View style={styles.ratingPill}>
            <Text style={{ color: BRAND, fontWeight: "900", fontSize: 13 }}>{ratingValue.toFixed(1)}</Text>
            <Text style={{ color: ACCENT }}>★</Text>
            {!!rating.data?.count && <Text style={{ color: "#64748B", fontSize: 11 }}>({rating.data.count})</Text>}
          </View>
        )}
      </View>

      {/* Info card */}
      <View style={{ paddingHorizontal: 16, marginTop: -56 }}>
        <View style={[styles.infoCard, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={[styles.logo, { borderColor: c.surface, backgroundColor: c.surfaceVariant }]}>
              <AppImage {...storePhoto(store, true)} style={StyleSheet.absoluteFill} decorative />
            </View>
            <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <Text numberOfLines={1} style={[styles.storeName, { color: c.onSurface }]}>{store.name}</Text>
                <View style={[styles.openPill, { backgroundColor: store.isOpen ? "#D1FAE5" : "#FEE2E2" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: store.isOpen ? "#047857" : "#B91C1C" }}>
                    {store.isOpen ? "مفتوح الآن" : "مغلق"}
                  </Text>
                </View>
              </View>
              {!!store.description && (
                <Text numberOfLines={2} style={{ marginTop: 4, fontSize: 12, color: c.onSurfaceVariant, textAlign: "left" }}>
                  {store.description}
                </Text>
              )}
            </View>
          </View>
          <View style={[styles.stats, { backgroundColor: c.surfaceVariant }]}>
            <Stat label="التوصيل" value={`${store.etaMinutes || 30} د`} />
            <Stat label="الرسوم" value={formatEGP(store.deliveryFee)} bordered />
            <Stat label="الحد الأدنى" value={formatEGP(store.minOrder || 0)} />
          </View>
        </View>
      </View>

      {store.type === "pharmacy" && (
        <View style={{ marginTop: 16, paddingHorizontal: 16 }}>
          <PrescriptionScan store={store} onDone={() => router.push("/cart")} />
        </View>
      )}

      {/* Filters */}
      <View style={{ marginTop: 24, paddingHorizontal: 16, gap: 12 }}>
        <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <MaterialCommunityIcons name="magnify" size={18} color={c.onSurfaceVariant} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="ابحث داخل قائمة المتجر..."
            placeholderTextColor={c.onSurfaceVariant}
            style={{ flex: 1, fontSize: 14, color: c.onSurface, textAlign: "left" }}
            accessibilityLabel="ابحث داخل قائمة المتجر"
          />
        </View>
      </View>

      {categories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          <Pill label="الكل" active={!category} onPress={() => setCategory("")} />
          {categories.map((cat) => (
            <Pill key={cat} label={cat} active={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </ScrollView>
      )}

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => {
            const i = SORTS.findIndex((s) => s.key === sort);
            setSort(SORTS[(i + 1) % SORTS.length].key);
          }}
          style={[styles.outlineBtn, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}
          accessibilityRole="button"
          accessibilityLabel="ترتيب المنتجات"
        >
          <MaterialCommunityIcons name="tune-variant" size={16} color={c.onSurfaceVariant} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: c.onSurface }}>{SORTS.find((s) => s.key === sort)?.label}</Text>
        </Pressable>
        <Pressable
          onPress={() => setAvailable((v) => !v)}
          style={[
            styles.outlineBtn,
            available ? { borderColor: BRAND, backgroundColor: brandTint(0.1) } : { backgroundColor: c.surface, borderColor: c.outlineVariant },
          ]}
          accessibilityRole="button"
          accessibilityState={{ selected: available }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: available ? BRAND : c.onSurfaceVariant }}>المتاح فقط</Text>
        </Pressable>
        {filtered && (
          <Pressable onPress={clearFilters} accessibilityRole="button" style={{ paddingHorizontal: 8, paddingVertical: 10 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.error }}>مسح الفلاتر</Text>
          </Pressable>
        )}
        <Text style={{ marginStart: "auto", fontSize: 12, color: c.onSurfaceVariant }}>{visible.length} منتج</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {(store.type === "grocery" || isAhoKiosk(store) || isAhoMart(store)) && !loadingProducts ? (
        <StoreCatalogue store={store} products={products} visible={visible} categories={categories}
          search={search} category={category} sort={sort} available={available}
          onSearch={setSearch} onCategory={setCategory} onSort={setSort}
          onAvailable={() => setAvailable((v) => !v)} onReset={clearFilters}
          onOpen={(p) => p.isAvailable !== false && setSelected(p)} onAdd={quickAdd} />
      ) : (
      <FlatList
        removeClippedSubviews
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
        data={visible}
        keyExtractor={(p) => p._id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 120 }}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
            <ProductCard product={item} store={store} onOpen={() => item.isAvailable !== false && setSelected(item)} onAdd={() => quickAdd(item)} />
          </View>
        )}
        ListEmptyComponent={loadingProducts ? (
          <View style={{ padding: 16, gap: 16 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.skel, { height: 110, borderRadius: 16, backgroundColor: c.surfaceVariant }]} />
            ))}
          </View>
        ) : (
          <Text style={{ textAlign: "center", paddingVertical: 48, color: c.onSurfaceVariant }}>
            {products.length === 0 ? "القائمة فارغة حالياً." : "لا توجد منتجات مطابقة لبحثك."}
          </Text>
        )}
      />
      )}

      {forThisStore && (
        <View style={[styles.cartBarWrap, { bottom: 12 + insets.bottom }]}>
          <Pressable
            onPress={() => router.push("/quick-order")}
            style={[styles.quickBar, shadow.card]}
            accessibilityRole="button"
            accessibilityLabel="طلب سريع — أرسل الطلب فورًا"
          >
            <MaterialCommunityIcons name="lightning-bolt" size={16} color="#fff" />
            <View style={{ flex: 1, alignItems: "flex-start" }}>
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}>طلب سريع</Text>
              <Text numberOfLines={1} style={{ color: "rgba(255,255,255,0.85)", fontSize: 10 }}>يُرسل فورًا · كاش عند الاستلام</Text>
            </View>
            <Text style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}>{formatEGP(priced.total)}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/cart")}
            style={[styles.cartBar, shadow.card]}
            accessibilityRole="button"
            accessibilityLabel="اعرض السلة"
          >
            <MaterialCommunityIcons name="basket-outline" size={16} color="#fff" />
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>{count} عنصر · السلة</Text>
          </Pressable>
        </View>
      )}

      {selected && (
        <ProductSheet
          product={selected}
          store={store}
          onClose={() => setSelected(null)}
          onAdd={(qty, labels, extra) =>
            withStoreCheck(() => {
              cart.add(store, selected, qty, labels, extra);
              setSelected(null);
            })
          }
        />
      )}
    </View>
  );
}

function Stat({ label, value, bordered }: { label: string; value: string; bordered?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={[{ flex: 1, alignItems: "center" }, bordered && { borderStartWidth: 1, borderEndWidth: 1, borderColor: c.outlineVariant }]}>
      <Text style={{ fontSize: 11, color: c.onSurfaceVariant }}>{label}</Text>
      <Text style={{ fontSize: 14, fontWeight: "700", color: c.onSurface, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function Pill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.pill, active ? { backgroundColor: BRAND, ...shadow.card } : { backgroundColor: c.surfaceVariant }]}
    >
      <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#fff" : c.onSurface }}>{label}</Text>
    </Pressable>
  );
}

function ProductCard({ product: p, store, onOpen, onAdd }: { product: Product; store: Store; onOpen: () => void; onAdd: () => void }) {
  const c = useTheme().colors;
  const unavailable = p.isAvailable === false;
  const closed = store.isOpen === false;
  return (
    <Pressable
      onPress={onOpen}
      disabled={unavailable}
      accessibilityRole="button"
      accessibilityLabel={`${p.name} ${formatEGP(p.price)}`}
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.outlineVariant, opacity: unavailable ? 0.6 : 1 }]}
    >
      <View style={{ height: 144, backgroundColor: c.surfaceVariant }}>
        <AppImage {...productPhoto(p, store)} style={StyleSheet.absoluteFill} recyclingKey={p._id} decorative />
        {unavailable && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }]}>
            <View style={{ backgroundColor: "#DC2626", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
              <Text style={{ color: "#fff", fontSize: 12, fontWeight: "900" }}>غير متاح</Text>
            </View>
          </View>
        )}
      </View>
      <View style={{ padding: 16, alignItems: "flex-start" }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "700", color: c.onSurface }}>{p.name}</Text>
        {!!p.description && (
          <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 12, color: c.onSurfaceVariant, textAlign: "left" }}>
            {p.description}
          </Text>
        )}
        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", alignSelf: "stretch" }}>
          <Text style={{ fontSize: 14, fontWeight: "900", color: BRAND }}>{formatEGP(p.price)}</Text>
          <Pressable onPress={onAdd} disabled={unavailable || closed} style={[styles.addBtn, shadow.card, (unavailable || closed) && { opacity: 0.5 }]} accessibilityRole="button" accessibilityState={{ disabled: unavailable || closed }} accessibilityLabel={closed ? "المتجر مغلق" : `أضف ${p.name} للسلة`}>
            {!closed && <MaterialCommunityIcons name="plus" size={14} color={ACCENT_ON} />}
            <Text style={{ color: ACCENT_ON, fontSize: 11, fontWeight: "900" }}>{closed ? "المتجر مغلق" : "أضف للسلة"}</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function ProductSheet({
  product,
  store,
  onClose,
  onAdd,
}: {
  product: Product;
  store: Store;
  onClose: () => void;
  onAdd: (qty: number, labels: string[], extra: number) => void;
}) {
  const c = useTheme().colors;
  const [qty, setQty] = useState(1);
  const [selected, setSelected] = useState<Record<string, string[]>>({});

  const toggle = (opt: ProductOption, label: string) => {
    const max = opt.maxChoices ?? 1;
    setSelected((prev) => {
      const cur = prev[opt.title] || [];
      if (cur.includes(label)) return { ...prev, [opt.title]: cur.filter((l) => l !== label) };
      if (max === 1) return { ...prev, [opt.title]: [label] };
      if (cur.length >= max) return prev;
      return { ...prev, [opt.title]: [...cur, label] };
    });
  };

  const extra = useMemo(
    () =>
      (product.options || []).reduce((sum, opt) => {
        const chosen = selected[opt.title] || [];
        return sum + opt.choices.filter((ch) => chosen.includes(ch.label)).reduce((s, ch) => s + (ch.extraPrice || 0), 0);
      }, 0),
    [product, selected],
  );
  const missing = (product.options || []).some((o) => o.required && !selected[o.title]?.length);

  return (
    <SafeModal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="إغلاق" />
      <View style={[styles.sheet, { backgroundColor: c.surface }]}>
        <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
          <View style={{ height: 220, backgroundColor: c.surfaceVariant }}>
            <AppImage {...productPhoto(product, store)} style={StyleSheet.absoluteFill} priority="high" decorative />
            <Pressable onPress={onClose} style={[styles.roundBtn, { position: "absolute", top: 16, end: 16 }]} accessibilityLabel="إغلاق">
              <MaterialCommunityIcons name="close" size={18} color="#0F172A" />
            </Pressable>
          </View>
          <View style={{ padding: 20, gap: 8, alignItems: "flex-start" }}>
            <Text style={{ fontSize: 20, fontWeight: "900", color: c.onSurface }}>{product.name}</Text>
            {!!product.description && <Text style={{ fontSize: 14, color: c.onSurfaceVariant, textAlign: "left" }}>{product.description}</Text>}
            <Text style={{ fontSize: 18, fontWeight: "900", color: BRAND }}>{formatEGP(product.price)}</Text>

            {(product.options || []).map((opt) => (
              <View key={opt.title} style={{ alignSelf: "stretch", marginTop: 12, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontWeight: "700", color: c.onSurface }}>{opt.title}</Text>
                  {opt.required && (
                    <View style={{ backgroundColor: ACCENT_CONTAINER, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: ACCENT_CONTAINER_ON }}>مطلوب</Text>
                    </View>
                  )}
                </View>
                {opt.choices.map((ch) => {
                  const on = (selected[opt.title] || []).includes(ch.label);
                  return (
                    <Pressable
                      key={ch.label}
                      onPress={() => toggle(opt, ch.label)}
                      style={[styles.choice, { borderColor: on ? BRAND : c.outlineVariant, backgroundColor: on ? brandTint(0.06) : c.surface }]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                    >
                      <MaterialCommunityIcons name={on ? "check-circle" : "circle-outline"} size={18} color={on ? BRAND : c.onSurfaceVariant} />
                      <Text style={{ flex: 1, fontSize: 14, color: c.onSurface, textAlign: "left" }}>{ch.label}</Text>
                      {!!ch.extraPrice && <Text style={{ fontSize: 12, fontWeight: "700", color: c.onSurfaceVariant }}>+{formatEGP(ch.extraPrice)}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={[styles.sheetFooter, { borderColor: c.outlineVariant }]}>
          <View style={[styles.qty, { backgroundColor: c.surfaceVariant }]}>
            <Pressable onPress={() => setQty((q) => q + 1)} style={styles.qtyBtn} accessibilityLabel="زيادة">
              <MaterialCommunityIcons name="plus" size={18} color={BRAND} />
            </Pressable>
            <Text style={{ minWidth: 24, textAlign: "center", fontWeight: "900", color: c.onSurface }}>{qty}</Text>
            <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn} accessibilityLabel="تقليل">
              <MaterialCommunityIcons name="minus" size={18} color={BRAND} />
            </Pressable>
          </View>
          <Pressable
            onPress={() => !missing && store.isOpen !== false && onAdd(qty, Object.values(selected).flat(), extra)}
            disabled={missing || store.isOpen === false}
            style={[styles.sheetAdd, { opacity: missing || store.isOpen === false ? 0.5 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={{ color: ACCENT_ON, fontWeight: "900", fontSize: 14 }}>
              {store.isOpen === false ? "المتجر مغلق" : missing ? "اختر الخيارات المطلوبة" : `أضف للسلة · ${formatEGP((product.price + extra) * qty)}`}
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeModal>
  );
}

const styles = StyleSheet.create({
  skel: { borderRadius: 8 },
  cover: { height: 208, backgroundColor: BRAND, overflow: "hidden" },
  coverBar: { position: "absolute", top: 0, start: 0, end: 0, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12 },
  roundBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.95)", alignItems: "center", justifyContent: "center", ...shadow.card },
  ratingPill: { position: "absolute", bottom: 68, start: 20, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.95)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  infoCard: { borderRadius: 24, borderWidth: 1, padding: 16, ...shadow.card },
  logo: { width: 80, height: 80, marginTop: -40, borderRadius: 16, borderWidth: 4, overflow: "hidden" },
  storeName: { fontSize: 20, fontWeight: "900", flexShrink: 1 },
  openPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  stats: { marginTop: 16, flexDirection: "row", borderRadius: 16, paddingVertical: 12 },
  search: { height: 48, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  catRow: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  pill: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingHorizontal: 16, marginTop: 12 },
  outlineBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  card: { borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: ACCENT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  cartBarWrap: { position: "absolute", bottom: 24, start: 16, end: 16, flexDirection: "row", gap: 10 },
  quickBar: { flex: 1.4, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: BRAND, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  cartBar: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: BRAND, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  sheetFooter: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderTopWidth: 1 },
  qty: { flexDirection: "row", alignItems: "center", borderRadius: 999, padding: 4 },
  qtyBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  sheetAdd: { flex: 1, height: 48, borderRadius: 16, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center" },
});
