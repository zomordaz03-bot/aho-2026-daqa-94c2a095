import { useState, useRef, type ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Package,
  Plus,
  Search,
  ShoppingCart,
  ChevronLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MarketCatalogue } from "./MarketCatalogue";
import { formatEGP } from "@/lib/format";
import { kioskGroups } from "../../shared/kiosk-catalogue";

export function KioskCatalogue({
  store,
  menu,
  products,
  query,
  category,
  onSearch,
  onOpen,
  onAdd,
}: ComponentProps<typeof MarketCatalogue>) {
  const [searching, setSearching] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const savedTop = useRef(0);
  function choose(cat: string) {
    if (!category) savedTop.current = window.scrollY;
    onSearch({ cat, q: "" });
    requestAnimationFrame(() =>
      cat
        ? anchor.current?.scrollIntoView()
        : window.scrollTo(0, savedTop.current),
    );
  }
  const browsing = !query && !category;
  const groups = kioskGroups(products);
  return (
    <div ref={anchor} className="bg-card pb-32">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-card px-3 py-3">
        <Button asChild variant="ghost" size="icon">
          <Link
            to="/restaurants"
            search={{ q: "", type: "grocery", category: "", open: false }}
            aria-label="رجوع"
          >
            <ArrowRight />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 break-words text-center text-lg font-bold">
          {store.name}
        </h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="ابحث داخل قائمة المتجر"
          onClick={() => setSearching((v) => !v)}
        >
          <Search />
        </Button>
        <Button asChild variant="ghost" size="icon">
          <Link to="/cart" aria-label="السلة">
            <ShoppingCart />
          </Link>
        </Button>
      </header>
      {(searching || query) && (
        <div className="p-4">
          <input
            autoFocus
            aria-label="ابحث داخل قائمة المتجر"
            value={query}
            onChange={(e) => onSearch({ q: e.target.value })}
            placeholder="ابحث داخل قائمة المتجر..."
            className="h-12 w-full rounded-lg border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
      {browsing && (
        <>
          {store.cover && (
            <img
              src={store.cover}
              alt={store.name}
              className="aspect-[2/1] max-h-72 w-full object-cover"
            />
          )}
          <section
            className={`relative mx-3 rounded-2xl border border-border bg-card p-4 shadow-sm ${store.cover ? "-mt-8" : "mt-3"}`}
          >
            <div className="flex items-center gap-4">
              {store.logo && (
                <img
                  src={store.logo}
                  alt=""
                  className="size-16 rounded-lg object-contain"
                />
              )}
              <div className="min-w-0">
                <h2 className="text-xl font-bold">{store.name}</h2>
                {store.description && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {store.description}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-between gap-3 rounded-xl bg-muted p-3 text-sm">
              {typeof store.rating === "number" && (
                <span>★ {store.rating.toFixed(1)}</span>
              )}
              {store.etaMinutes && <span>{store.etaMinutes} دقيقة</span>}
              <span>التوصيل {formatEGP(store.deliveryFee)}</span>
            </div>
            {!!store.minOrder && (
              <p className="mt-3 rounded-lg bg-brand-accent/10 p-2 text-center text-xs">
                الحد الأدنى · {formatEGP(store.minOrder)}
              </p>
            )}
            {!store.isOpen && (
              <p className="mt-4 rounded-lg bg-destructive/10 p-3 text-center font-bold text-destructive">
                المتجر مغلق
              </p>
            )}
          </section>
        </>
      )}
      {!query && !category && (
        <section className="px-4 py-7">
          <h2 className="mb-5 text-lg font-bold">تسوق بالأقسام</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
            {Object.entries(menu).map(([name, items]) => (
              <Button
                key={name}
                variant="ghost"
                className="h-auto min-w-0 flex-col gap-1 whitespace-normal rounded-xl bg-muted p-2"
                onClick={() => choose(name)}
              >
                <span className="min-h-10 text-center text-sm">{name}</span>
                <span className="grid aspect-square w-full max-w-20 place-items-center">
                  {items.find((p) => p.image)?.image ? (
                    <img
                      src={items.find((p) => p.image)?.image}
                      alt=""
                      loading="lazy"
                      className="size-full object-contain"
                    />
                  ) : (
                    <Package className="size-10 text-muted-foreground" />
                  )}
                </span>
              </Button>
            ))}
          </div>
        </section>
      )}
      {(query || category) && (
        <Button
          variant="ghost"
          className="mx-4 mt-4"
          onClick={() => choose("")}
        >
          عرض الكل
        </Button>
      )}
      {groups.map((group) => (
        <section key={group.name} className="py-6">
          <div className="mb-5 flex items-center justify-between gap-3 px-4">
            <h2 className="min-w-0 break-words text-xl font-bold">
              {group.name}
            </h2>
            {!category && (
              <Button
                variant="ghost"
                className="shrink-0 text-destructive"
                onClick={() => choose(group.name)}
              >
                عرض الكل
                <ChevronLeft />
              </Button>
            )}
          </div>
          <div
            className={
              browsing
                ? "flex snap-x gap-3 overflow-x-auto px-4 pb-3"
                : "grid grid-cols-2 gap-4 px-4 pb-3 sm:grid-cols-4"
            }
          >
            {group.items.map((p) => (
              <article
                key={p._id}
                className={
                  browsing
                    ? "w-[32%] min-w-24 max-w-40 shrink-0 snap-start"
                    : "min-w-0"
                }
              >
                <div className="relative mb-4 aspect-square rounded-lg bg-muted">
                  <Button
                    variant="ghost"
                    className="size-full p-2"
                    aria-label={`عرض ${p.name}`}
                    onClick={() => onOpen(p)}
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
                    size="icon"
                    className="absolute -bottom-3 end-0 size-11 bg-destructive text-white hover:bg-destructive/90 rounded-full border-2 border-card shadow-sm"
                    disabled={!store.isOpen || p.isAvailable === false}
                    aria-label={`أضف للسلة ${p.name}`}
                    onClick={() => onAdd(p)}
                  >
                    <Plus />
                  </Button>
                </div>
                <p className="pt-1 text-sm font-bold">{formatEGP(p.price)}</p>
                <Button
                  variant="ghost"
                  className="mt-2 h-auto w-full justify-start whitespace-normal break-words px-0 text-start text-sm leading-6"
                  onClick={() => onOpen(p)}
                >
                  <span className="line-clamp-2">{p.name}</span>
                </Button>
              </article>
            ))}
          </div>
        </section>
      ))}
      {!products.length && (
        <p className="p-8 text-center text-muted-foreground">
          لا توجد منتجات مطابقة لبحثك.
        </p>
      )}
    </div>
  );
}
