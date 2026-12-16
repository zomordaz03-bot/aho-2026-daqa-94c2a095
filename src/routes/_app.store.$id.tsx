import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { ErrorState } from "@/components/Skeletons";
import type { Store, Product } from "@/lib/types";
import { formatEGP } from "@/lib/format";
import { ArrowRight, Plus, X, Search, SlidersHorizontal, ZoomIn } from "lucide-react";
import { useState, useMemo } from "react";
import { cartActions, useCart, cartCount, cartSubtotal } from "@/lib/cart";
import { toast } from "sonner";
import { storeCoverUrl, storeLogoUrl, smartProductImage, productGallery } from "@/lib/images";
import { PinchZoomImage } from "@/components/PinchZoomImage";
import { ZONE_Z_ENABLED, ZONE_Z_ID, ZONE_Z_MENU, ZONE_Z_STORE } from "@/lib/zone-z";
import { PrescriptionScan } from "@/components/PrescriptionScan";
import { MarketCatalogue } from "@/components/MarketCatalogue";
import { KioskCatalogue } from "@/components/KioskCatalogue";
import { isAhoKiosk, isAhoMart } from "../../shared/kiosk-catalogue";
import { findStorePreview, storeQueryOptions } from "@/lib/stores";

type SortKey = "default" | "price-asc" | "price-desc" | "name";
type StoreSearch = { q: string; cat: string; sort: SortKey; available: boolean };

const SORTS: { key: SortKey; label: string }[] = [
  { key: "default", label: "الافتراضي" },
  { key: "price-asc", label: "الأقل سعراً" },
  { key: "price-desc", label: "الأعلى سعراً" },
  { key: "name", label: "الاسم (أ-ي)" },
];

const storeSearchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  cat: fallback(z.string(), "").default(""),
  sort: fallback(z.string(), "default").default("default"),
  available: fallback(z.boolean(), false).default(false),
});

export const Route = createFileRoute("/_app/store/$id")({
  head: () => ({
    meta: [
      { title: "قائمة المتجر — AHO" },
      {
        name: "description",
        content: "تصفح منيو المتجر، اختر أصنافك وأضفها للسلة مع توصيل سريع في كل مصر.",
      },
      { property: "og:title", content: "قائمة المتجر — AHO" },
      {
        property: "og:description",
        content: "تصفح منيو المتجر، اختر أصنافك وأضفها للسلة مع توصيل سريع في كل مصر.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: zodValidator(storeSearchSchema),
  component: StorePage,
});

function StorePage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { q: query, cat, sort, available } = Route.useSearch();
  const setSearch = (patch: Partial<StoreSearch>) =>
    nav({
      to: "/store/$id",
      params: { id },
      search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }) as StoreSearch,
    });

  const q = useQuery({
    ...storeQueryOptions(id),
    placeholderData: () => {
      const store = findStorePreview(qc, id);
      return store ? { store, menu: {} } : undefined;
    },
  });

  const [openProduct, setOpenProduct] = useState<Product | null>(null);
  const cart = useCart();

  const quickAdd = (p: Product) => {
    if (!p.isAvailable) return;
    // Products with required option groups need the full sheet
    if ((p.options || []).some((o) => o.required)) {
      setOpenProduct(p);
      return;
    }
    if (cart.storeId && cart.storeId !== id && cart.items.length > 0) {
      if (!confirm("سلتك تحتوي على أصناف من متجر آخر. هل تريد استبدالها بأصناف هذا المتجر؟"))
        return;
    }
    cartActions.addItem(id, p, 1, [], 0);
    toast.success(`تمت إضافة ${p.name} إلى السلة`, {
      description: formatEGP(p.price),
      duration: 5000,
      action: {
        label: "تراجع",
        onClick: () => {
          cartActions.undoLastAdd();
          toast("تم التراجع عن الإضافة");
        },
      },
    });
  };

  const cartTotals = useMemo(
    () => ({
      count: cartCount(cart.items),
      subtotal: cartSubtotal(cart.items),
      forThisStore: cart.storeId === id,
    }),
    [cart, id],
  );

  const allCategories = useMemo(() => Object.keys(q.data?.menu || {}), [q.data]);

  const filteredMenu = useMemo(() => {
    const menu = q.data?.menu || {};
    const needle = query.trim().toLowerCase();
    const result: Record<string, Product[]> = {};
    for (const c of Object.keys(menu)) {
      if (cat && c !== cat) continue;
      let items = menu[c] || [];
      if (needle) {
        items = items.filter(
          (p) =>
            p.name.toLowerCase().includes(needle) ||
            (p.description || "").toLowerCase().includes(needle),
        );
      }
      if (available) items = items.filter((p) => p.isAvailable);
      if (sort === "price-asc") items = [...items].sort((a, b) => a.price - b.price);
      else if (sort === "price-desc") items = [...items].sort((a, b) => b.price - a.price);
      else if (sort === "name")
        items = [...items].sort((a, b) => a.name.localeCompare(b.name, "ar"));
      if (items.length) result[c] = items;
    }
    return result;
  }, [q.data, query, cat, sort, available]);

  const resultsCount = useMemo(
    () => Object.values(filteredMenu).reduce((n, arr) => n + arr.length, 0),
    [filteredMenu],
  );

  if (q.isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 p-5">
        <div className="h-44 animate-pulse rounded-3xl bg-muted" />
        <div className="h-6 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div className="mx-auto w-full max-w-4xl p-5">
        <ErrorState
          title="تعذر تحميل بيانات المتجر"
          message={q.error instanceof ApiError ? q.error.message : undefined}
          retrying={q.isFetching}
          onRetry={() => q.refetch()}
        />
      </div>
    );
  }

  const { store } = q.data;
  const StoreCatalogue = isAhoKiosk(store) ? KioskCatalogue : MarketCatalogue;

  return (
    <div className="mx-auto w-full max-w-4xl px-0 sm:px-5">
      {(store.type === "grocery" || isAhoKiosk(store) || isAhoMart(store)) && !q.isPlaceholderData ? <StoreCatalogue store={store} menu={q.data.menu}
        products={Object.values(filteredMenu).flat()} query={query} category={cat} sort={sort}
        available={available} onSearch={setSearch} onOpen={setOpenProduct} onAdd={quickAdd} /> : <>
      {/* Cover */}
      <div className="relative h-52 overflow-hidden bg-brand-gradient sm:mt-5 sm:h-64 sm:rounded-3xl">
        <img
          src={storeCoverUrl(store as never, 1600, 700)}
          alt={store.name}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/60 to-transparent" />
        {typeof store.rating === "number" && (
          <div className="absolute bottom-4 start-5 flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1.5 shadow-brand backdrop-blur">
            <span className="text-sm font-black text-[var(--brand)]">
              {store.rating.toFixed(1)}
            </span>
            <span className="text-[var(--brand-accent)]">★</span>
          </div>
        )}
        <button
          onClick={() => nav({ to: "/home" })}
          className="absolute top-5 end-5 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow"
          aria-label="رجوع"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Store info card */}
      <div className="relative z-10 -mt-14 px-4 sm:px-0">
        <div className="rounded-3xl border border-border bg-card p-4 shadow-brand sm:p-5">
          <div className="flex gap-3">
            <div className="-mt-10 h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-card bg-muted">
              <img
                src={storeLogoUrl(store as never, 200)}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-black">{store.name}</h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    store.isOpen
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {store.isOpen ? "مفتوح الآن" : "مغلق"}
                </span>
              </div>
              {store.description && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {store.description}
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-secondary/60 p-3 text-center">
            <div>
              <p className="text-[11px] text-muted-foreground">التوصيل</p>
              <p className="text-sm font-bold">{store.etaMinutes || 30} د</p>
            </div>
            <div className="border-x border-border">
              <p className="text-[11px] text-muted-foreground">الرسوم</p>
              <p className="text-sm font-bold">{formatEGP(store.deliveryFee)}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">الحد الأدنى</p>
              <p className="text-sm font-bold">{formatEGP(store.minOrder || 0)}</p>
            </div>
          </div>
        </div>
      </div>

      {store.type === "pharmacy" && (
        <div className="mt-4 px-4 sm:px-0">
          <PrescriptionScan
            storeId={id}
            onDone={() => nav({ to: "/cart" })}
          />
        </div>
      )}

      {/* Filters */}
      <div className="mt-6 space-y-3 px-4 sm:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 start-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setSearch({ q: e.target.value })}
            placeholder="ابحث داخل قائمة المتجر..."
            className="h-12 w-full rounded-2xl border border-border bg-card ps-11 pe-4 text-sm outline-none focus:border-[var(--brand)]"
          />
        </div>

        {allCategories.length > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            <button
              onClick={() => setSearch({ cat: "" })}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                cat === ""
                  ? "bg-[var(--brand)] text-white shadow-brand"
                  : "bg-secondary text-foreground"
              }`}
            >
              الكل
            </button>
            {allCategories.map((c) => (
              <button
                key={c}
                onClick={() => setSearch({ cat: c })}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  cat === c
                    ? "bg-[var(--brand)] text-white shadow-brand"
                    : "bg-secondary text-foreground"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <select
              value={sort}
              onChange={(e) => setSearch({ sort: e.target.value as SortKey })}
              className="bg-transparent text-xs font-bold outline-none"
              aria-label="ترتيب المنتجات"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setSearch({ available: !available })}
            className={`rounded-2xl border px-4 py-2.5 text-xs font-bold transition ${
              available
                ? "border-[var(--brand)] bg-[var(--brand)]/10 text-[var(--brand)]"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            المتاح فقط
          </button>

          {(query || cat || available || sort !== "default") && (
            <button
              onClick={() => setSearch({ q: "", cat: "", sort: "default", available: false })}
              className="rounded-2xl px-3 py-2.5 text-xs font-bold text-destructive"
            >
              مسح الفلاتر
            </button>
          )}

          <span className="ms-auto text-xs text-muted-foreground">{resultsCount} منتج</span>
        </div>
      </div>

      {/* Menu */}
      <div className="mt-5 px-4 pb-28 sm:px-0">
        {q.isPlaceholderData && <div className="space-y-4" aria-busy="true">
          {[0, 1, 2].map((key) => <div key={key} className="h-24 animate-pulse rounded-lg bg-muted" />)}
        </div>}
        {!q.isPlaceholderData && allCategories.length === 0 && (
          <p className="py-12 text-center text-muted-foreground">القائمة فارغة حالياً.</p>
        )}
        {allCategories.length > 0 && resultsCount === 0 && (
          <p className="py-12 text-center text-muted-foreground">لا توجد منتجات مطابقة لبحثك.</p>
        )}
        {Object.keys(filteredMenu).map((c) => (
          <section key={c} className="mb-7">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)]" />
              {c}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredMenu[c].map((p) => (
                <div
                  key={p._id}
                  role="button"
                  tabIndex={p.isAvailable ? 0 : -1}
                  aria-disabled={!p.isAvailable}
                  onClick={() => p.isAvailable && setOpenProduct(p)}
                  onKeyDown={(e) => {
                    if (!p.isAvailable) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenProduct(p);
                    }
                  }}
                  className={`group block w-full overflow-hidden rounded-3xl border border-border bg-card text-start shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                    p.isAvailable
                      ? "cursor-pointer hover:-translate-y-1 hover:shadow-brand"
                      : "opacity-60"
                  }`}
                >
                  <div className="relative h-36 overflow-hidden bg-muted sm:h-40">
                    <img
                      src={smartProductImage(p, store as never)}
                      alt={p.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    {!p.isAvailable && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <span className="rounded-full bg-destructive px-3 py-1 text-xs font-black text-destructive-foreground">
                          غير متاح
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="truncate text-base font-bold text-foreground">{p.name}</h3>
                    {p.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {p.description}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-[var(--brand)]">
                        {formatEGP(p.price)}
                      </span>
                      <button
                        type="button"
                        disabled={!p.isAvailable}
                        onClick={(e) => {
                          e.stopPropagation();
                          quickAdd(p);
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand)] px-3 py-1.5 text-[11px] font-black text-white shadow-brand transition hover:opacity-95 active:scale-95 disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        أضف للسلة
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Cart footer */}
      </>}
      {cartTotals.forThisStore && cartTotals.count > 0 && (
        <Link to="/cart" className="fixed bottom-20 inset-x-0 mx-auto max-w-md px-5 z-30">
          <div className="flex items-center justify-between bg-[var(--brand)] text-white rounded-2xl shadow-brand px-4 py-3">
            <span className="font-bold text-sm">{cartTotals.count} عنصر · اعرض السلة</span>
            <span className="font-bold">{formatEGP(cartTotals.subtotal)}</span>
          </div>
        </Link>
      )}

      {openProduct && (
        <ProductSheet
          product={openProduct}
          store={store as never}
          storeId={id}
          onClose={() => setOpenProduct(null)}
        />
      )}
    </div>
  );
}

function ProductSheet({
  product,
  store,
  storeId,
  onClose,
}: {
  product: Product;
  store?: { name?: string; type?: string };
  storeId: string;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(1);
  const gallery = useMemo(() => productGallery(product as never, store), [product, store]);
  const [activeImg, setActiveImg] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const cart = useCart();

  const toggleChoice = (groupTitle: string, label: string, max: number) => {
    setSelected((prev) => {
      const cur = prev[groupTitle] || [];
      if (cur.includes(label)) {
        return { ...prev, [groupTitle]: cur.filter((l) => l !== label) };
      }
      if (max === 1) return { ...prev, [groupTitle]: [label] };
      if (cur.length >= max) return prev;
      return { ...prev, [groupTitle]: [...cur, label] };
    });
  };

  const extraPrice = useMemo(() => {
    let total = 0;
    (product.options || []).forEach((opt) => {
      const chosen = selected[opt.title] || [];
      opt.choices.forEach((c) => {
        if (chosen.includes(c.label)) total += c.extraPrice;
      });
    });
    return total;
  }, [product, selected]);

  const allSelectedLabels = useMemo(() => Object.values(selected).flat(), [selected]);

  const requiredMissing = (product.options || []).some(
    (o) => o.required && !selected[o.title]?.length,
  );

  const differentStore = cart.storeId && cart.storeId !== storeId && cart.items.length > 0;

  const add = () => {
    if (requiredMissing) return;
    if (differentStore) {
      if (!confirm("سلتك تحتوي على أصناف من متجر آخر. هل تريد استبدالها بأصناف هذا المتجر؟"))
        return;
    }
    cartActions.addItem(storeId, product, qty, allSelectedLabels, extraPrice);
    toast.success(`تمت إضافة ${product.name} إلى السلة`, {
      description: formatEGP((product.price + extraPrice) * qty),
      duration: 5000,
      action: {
        label: "تراجع",
        onClick: () => {
          cartActions.undoLastAdd();
          toast("تم التراجع عن الإضافة");
        },
      },
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end" onClick={onClose}>
      <div
        className="w-full max-w-md mx-auto bg-card rounded-t-3xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-muted">
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="group relative block h-56 w-full overflow-hidden"
            aria-label="تكبير الصورة"
          >
            <img
              src={gallery[activeImg]}
              alt={product.name}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/45 to-transparent" />
            <span className="absolute bottom-3 start-3 flex items-center gap-1 rounded-full bg-card/85 px-2.5 py-1 text-[11px] font-bold text-foreground shadow backdrop-blur-md">
              <ZoomIn className="h-3.5 w-3.5" /> اضغط للتكبير
            </span>
          </button>
          <button
            onClick={onClose}
            className="absolute top-3 right-3 h-9 w-9 rounded-full bg-card flex items-center justify-center shadow"
          >
            <X className="h-4 w-4" />
          </button>
          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto bg-card px-4 py-3">
              {gallery.map((src, i) => (
                <button
                  key={src}
                  onClick={() => setActiveImg(i)}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    i === activeImg
                      ? "border-[var(--brand)] ring-2 ring-[var(--brand)]/25"
                      : "border-border opacity-75 hover:opacity-100"
                  }`}
                >
                  <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {zoomed && (
          <div
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-4 overscroll-contain"
            onClick={() => setZoomed(false)}
          >
            <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
              <PinchZoomImage
                src={gallery[activeImg]}
                alt={product.name}
                className="mx-auto h-[70vh] w-full rounded-2xl"
              />
              <p className="mt-2 text-center text-[11px] text-white/70">
                قرّب بإصبعين أو اضغط مرتين للتكبير · اسحب للتحريك
              </p>
            </div>
            <div className="mt-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
              {gallery.map((src, i) => (
                <button
                  key={src}
                  onClick={() => setActiveImg(i)}
                  className={`h-2.5 w-2.5 rounded-full transition ${
                    i === activeImg ? "bg-[var(--brand-accent)] w-6" : "bg-white/50"
                  }`}
                  aria-label={`صورة ${i + 1}`}
                />
              ))}
            </div>
            <button
              onClick={() => setZoomed(false)}
              className="absolute top-5 right-5 h-10 w-10 rounded-full bg-card flex items-center justify-center shadow"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        <div className="p-5 overflow-y-auto flex-1">
          <h2 className="text-xl font-bold">{product.name}</h2>
          <p className="mt-1 text-lg font-bold text-[var(--brand)]">{formatEGP(product.price)}</p>
          {product.description && (
            <p className="mt-3 text-sm text-muted-foreground">{product.description}</p>
          )}

          {(product.options || []).map((opt) => (
            <div key={opt.title} className="mt-5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">{opt.title}</h3>
                <span className="text-xs text-muted-foreground">
                  {opt.required ? "مطلوب" : "اختياري"}
                  {opt.maxChoices && opt.maxChoices > 1 && ` · حتى ${opt.maxChoices}`}
                </span>
              </div>
              <div className="mt-2 space-y-2">
                {opt.choices.map((c) => {
                  const active = (selected[opt.title] || []).includes(c.label);
                  return (
                    <button
                      key={c.label}
                      onClick={() => toggleChoice(opt.title, c.label, opt.maxChoices || 1)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition ${
                        active
                          ? "border-[var(--brand)] bg-[var(--brand)]/5"
                          : "border-border bg-background"
                      }`}
                    >
                      <span className="text-sm font-medium">{c.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {c.extraPrice > 0 ? `+${formatEGP(c.extraPrice)}` : "مجاناً"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-4">
          <div className="mb-3 space-y-1.5 rounded-2xl bg-secondary/60 p-3 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>سعر المنتج</span>
              <span className="font-bold text-foreground">{formatEGP(product.price)}</span>
            </div>
            {extraPrice > 0 && (
              <div className="flex items-center justify-between text-muted-foreground">
                <span>الإضافات</span>
                <span className="font-bold text-foreground">+{formatEGP(extraPrice)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-muted-foreground">
              <span>الكمية</span>
              <span className="font-bold text-foreground">×{qty}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-sm">
              <span className="font-bold">الإجمالي النهائي</span>
              <span className="font-black text-[var(--brand)]">
                {formatEGP((product.price + extraPrice) * qty)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-muted rounded-full">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="h-10 w-10 font-bold text-lg"
              >
                −
              </button>
              <span className="w-8 text-center font-bold">{qty}</span>
              <button onClick={() => setQty((q) => q + 1)} className="h-10 w-10 font-bold text-lg">
                +
              </button>
            </div>
            <button
              onClick={add}
              disabled={requiredMissing}
              className="flex-1 h-12 rounded-xl bg-[var(--brand)] text-white font-bold shadow-brand disabled:opacity-50 flex items-center justify-center gap-2"
            >
              أضف للسلة · {formatEGP((product.price + extraPrice) * qty)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
