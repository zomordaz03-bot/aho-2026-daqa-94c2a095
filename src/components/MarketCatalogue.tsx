import {
  marketSections,
  type Department,
} from "../../shared/market-departments";
import { House, Sparkles, Utensils, Leaf } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  Bell,
  Heart,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  ArrowDownUp,
  X,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { favorites, useFavorites } from "@/lib/favorites";
import { formatEGP } from "@/lib/format";
import type { Product, Store } from "@/lib/types";

type Sort = "default" | "price-asc" | "price-desc" | "name";
type Props = {
  store: Store;
  menu: Record<string, Product[]>;
  products: Product[];
  query: string;
  category: string;
  sort: string;
  available: boolean;
  onSearch: (patch: {
    q?: string;
    cat?: string;
    sort?: Sort;
    available?: boolean;
  }) => void;
  onOpen: (p: Product) => void;
  onAdd: (p: Product) => void;
};

export function MarketCatalogue({
  store,
  menu,
  products,
  query,
  category,
  sort,
  available,
  onSearch,
  onOpen,
  onAdd,
}: Props) {
  const top = useRef<HTMLDivElement>(null);
  const previousCategory = useRef(category);
  useEffect(() => {
    if (previousCategory.current !== category)
      top.current?.scrollIntoView({ block: "start" });
    previousCategory.current = category;
  }, [category]);
  const [panel, setPanel] = useState<"sort" | "filter" | null>(null);
  const [section, setSection] = useState<Department>("home");
  const { tabs, active, categories } = marketSections(
    Object.keys(menu),
    section,
  );
  const labels = {
    home: "الرئيسية",
    beauty: "الجمال",
    food: "ركن الأكل",
    fresh: "Fresh",
  };
  const icons = { home: House, beauty: Sparkles, food: Utensils, fresh: Leaf };
  const colors = {
    home: "bg-primary",
    beauty: "bg-rose-800",
    food: "bg-orange-700",
    fresh: "bg-green-800",
  };
  const browsing = !category && !query;
  const favs = useFavorites();
  const sorts: { key: Sort; label: string }[] = [
    { key: "default", label: "الافتراضي" },
    { key: "price-asc", label: "الأقل سعراً" },
    { key: "price-desc", label: "الأعلى سعراً" },
    { key: "name", label: "الاسم (أ-ي)" },
  ];
  const ordered =
    browsing && active !== "home"
      ? products.filter((p) => categories.includes(p.category))
      : [...products];
  if (sort === "price-asc") ordered.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") ordered.sort((a, b) => b.price - a.price);
  if (sort === "name")
    ordered.sort((a, b) => a.name.localeCompare(b.name, "ar"));
  return (
    <div ref={top} className="bg-card pb-32">
      <div className="sticky top-0 z-20 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-card p-4">
        <Button
          asChild
          variant="outline"
          size="icon"
          className="size-11 rounded-full"
        >
          <Link
            to="/restaurants"
            search={{ q: "", type: "grocery", category: "", open: false }}
            aria-label="رجوع"
          >
            <ArrowRight />
          </Link>
        </Button>
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="ابحث داخل الماركت"
            value={query}
            onChange={(e) => onSearch({ q: e.target.value })}
            placeholder="نفسك في إيه؟"
            className="h-12 w-full rounded-full border border-input bg-card ps-11 pe-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-5">
        <div className="flex min-w-0 items-center gap-3">
          {store.logo && (
            <img
              src={store.logo}
              alt=""
              className="size-11 shrink-0 rounded-lg object-contain"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-lg font-bold break-words">{store.name}</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {store.isOpen ? "مفتوح الآن" : "مغلق"} · التوصيل{" "}
              {formatEGP(store.deliveryFee)}
            </p>
          </div>
        </div>
        <Button asChild variant="ghost" size="icon">
          <Link to="/notifications" aria-label="الإشعارات">
            <Bell />
          </Link>
        </Button>
      </div>
      {store.minOrder != null && store.minOrder > 0 && (
        <p className="mx-4 mb-3 rounded-xl bg-muted px-3 py-2 text-xs">
          الحد الأدنى · {formatEGP(store.minOrder)}
        </p>
      )}
      {browsing && tabs.length > 1 && (
        <nav aria-label="أقسام المارت" className="flex px-3">
          {tabs.map((key) => {
            const Icon = icons[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active === key}
                onClick={() => setSection(key)}
                className={`flex flex-1 flex-col items-center gap-1 rounded-t-xl py-2 text-xs font-semibold focus-visible:outline-ring ${active === key ? colors[key] + " text-white" : "text-muted-foreground"}`}
              >
                <Icon size={19} />
                {labels[key]}
              </button>
            );
          })}
        </nav>
      )}
      {browsing && active === "home" && store.cover ? (
        <img
          src={store.cover}
          alt={store.name}
          className="mx-auto mb-4 aspect-[3/1] w-full max-h-64 rounded-b-2xl object-cover"
        />
      ) : (
        browsing && (
          <div
            className={`mx-3 mb-5 flex min-h-24 items-center justify-between gap-2 overflow-hidden rounded-b-2xl px-5 py-3 text-white ${colors[active]}`}
          >
            <div>
              <h2 className="text-lg font-bold">
                {active === "home" ? store.name : labels[active]}
              </h2>
              <p className="text-xs">{ordered.length} منتج</p>
            </div>
            <div className="flex shrink-0 -space-x-2 rtl:space-x-reverse">
              {categories
                .map((name) => menu[name].find((p) => p.image)?.image)
                .filter(Boolean)
                .slice(0, 3)
                .map((image, i) => (
                  <img
                    key={i}
                    src={image}
                    alt=""
                    className="size-12 rounded-full bg-white object-contain p-1 ring-2 ring-white/40 sm:size-16"
                  />
                ))}
            </div>
          </div>
        )
      )}
      {browsing && categories.length > 0 && (
        <h2 className="px-4 text-lg font-bold">تسوق حسب الفئة</h2>
      )}
      <div
        className={
          browsing
            ? "grid grid-flow-col auto-cols-[22%] gap-2 overflow-x-auto px-3 py-4 sm:auto-cols-[15%] lg:auto-cols-[12%]"
            : "flex gap-2 overflow-x-auto px-3 pb-4"
        }
        style={
          browsing
            ? {
                gridTemplateRows: `repeat(${Math.min(3, Math.max(1, Math.ceil(categories.length / 5)))},auto)`,
              }
            : undefined
        }
      >
        {(browsing ? categories : ["", ...Object.keys(menu)]).map((cat) => {
          const image = menu[cat]?.find((p) => p.image)?.image;
          return (
            <button
              type="button"
              key={cat}
              onClick={() => onSearch({ cat })}
              aria-pressed={category === cat}
              className="flex w-full max-w-24 shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1 hover:bg-muted"
            >
              <span
                className={`grid size-16 place-items-center bg-muted ${browsing ? "rounded-xl" : "rounded-full"} ${category === cat ? "ring-2 ring-inset ring-primary" : ""}`}
              >
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="size-14 object-contain"
                  />
                ) : (
                  <Package className="text-primary" />
                )}
              </span>
              <span className="line-clamp-2 min-h-9 text-center text-xs font-medium leading-[18px]">
                {cat || "الكل"}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 pb-5">
        <div className="flex min-w-0 flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setPanel("filter")}
            aria-pressed={available}
          >
            <SlidersHorizontal />
            تصفية{available ? " •" : ""}
          </Button>
          <Button
            variant="outline"
            onClick={() => setPanel("sort")}
            aria-label="ترتيب المنتجات"
          >
            <ArrowDownUp />
            ترتيب{sort !== "default" ? " •" : ""}
          </Button>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {ordered.length} منتج
        </span>
      </div>
      {(query || category || available || sort !== "default") && (
        <Button
          variant="ghost"
          className="mb-3 ms-4"
          onClick={() =>
            onSearch({ q: "", cat: "", sort: "default", available: false })
          }
        >
          مسح الفلاتر
          <X />
        </Button>
      )}
      <div className="grid grid-cols-2 gap-3 px-3 sm:grid-cols-3 lg:grid-cols-4">
        {ordered.map((p) => {
          const fav = favs.products.some((f) => f.id === p._id);
          return (
            <article
              key={p._id}
              className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-card"
            >
              <div className="relative aspect-square rounded-2xl bg-muted">
                <Button
                  variant="ghost"
                  aria-label={`عرض ${p.name}`}
                  onClick={() => onOpen(p)}
                  className="size-full rounded-none p-3"
                >
                  {p.image ? (
                    <img
                      src={p.image}
                      alt={p.name}
                      loading="lazy"
                      className="size-full object-contain"
                    />
                  ) : (
                    <Package className="text-muted-foreground" />
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="absolute top-1 start-1 size-10 rounded-full bg-card shadow-sm"
                  aria-label={fav ? "إزالة من المفضلة" : "إضافة للمفضلة"}
                  aria-pressed={fav}
                  onClick={() =>
                    favorites.toggleProduct({
                      id: p._id,
                      storeId: store._id,
                      name: p.name,
                      price: p.price,
                      image: p.image,
                    })
                  }
                >
                  <Heart
                    className={
                      fav
                        ? "fill-destructive text-destructive"
                        : "text-muted-foreground"
                    }
                  />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="absolute bottom-1 end-1 size-11 rounded-full bg-card text-lg text-orange-700 shadow-sm dark:text-orange-300"
                  disabled={p.isAvailable === false || !store.isOpen}
                  aria-label={`أضف للسلة ${p.name}`}
                  onClick={() => onAdd(p)}
                >
                  <Plus />
                </Button>
              </div>
              <div className="flex flex-1 flex-col gap-1 p-2">
                <button
                  type="button"
                  className="line-clamp-2 min-h-10 text-start text-sm font-semibold leading-5"
                  onClick={() => onOpen(p)}
                >
                  {p.name}
                </button>
                {p.description && (
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {p.description}
                  </p>
                )}
                <p className="mt-auto text-base font-bold">
                  {formatEGP(p.price)}
                </p>
                {p.isAvailable === false && (
                  <span className="text-xs text-destructive">غير متاح</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {ordered.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">
          لا توجد منتجات مطابقة لبحثك.
        </p>
      )}
      {panel && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40"
          onClick={() => setPanel(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={panel === "sort" ? "ترتيب" : "تصفية"}
            className="w-full max-w-lg rounded-t-lg bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {panel === "sort" ? "ترتيب" : "تصفية"}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="إغلاق"
                onClick={() => setPanel(null)}
              >
                <X />
              </Button>
            </div>
            <div className="grid gap-3">
              {panel === "sort" ? (
                sorts.map((s) => (
                  <Button
                    key={s.key}
                    variant={sort === s.key ? "secondary" : "ghost"}
                    onClick={() => {
                      onSearch({ sort: s.key });
                      setPanel(null);
                    }}
                  >
                    {s.label}
                  </Button>
                ))
              ) : (
                <label className="flex items-center gap-3 py-3">
                  <input
                    type="checkbox"
                    checked={available}
                    onChange={() => onSearch({ available: !available })}
                    className="size-5 accent-primary"
                  />
                  المتاح فقط
                </label>
              )}
              <Button onClick={() => setPanel(null)}>عرض المنتجات</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
