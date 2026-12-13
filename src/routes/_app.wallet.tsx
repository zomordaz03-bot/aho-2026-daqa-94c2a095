import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { EasyKashSheet } from "@/components/EasyKashSheet";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/lib/auth";
import { formatEGP } from "@/lib/format";
import {
  fetchWallet,
  fetchWalletTransactions,
  filterTransactions,
  isCredit,
  txStatusLabel,
  txTypeLabel,
  availableBalance,
  activeHolds,
  type TxFilters,
  type WalletTxStatus,
} from "@/lib/wallet";
import {
  Wallet,
  ArrowLeft,
  Plus,
  History,
  Gift,
  CreditCard,
  ShieldCheck,
  Loader2,
  X,
  RefreshCw,
  Bell,
  Lock,
  ChevronLeft,
} from "lucide-react";
import { notifications } from "@/lib/notifications";

export const Route = createFileRoute("/_app/wallet")({
  head: () => ({
    meta: [
      { title: "AHO Pay — المحفظة" },
      {
        name: "description",
        content: "رصيدك ومعاملاتك وشحن محفظة AHO Pay للدفع السريع داخل التطبيق.",
      },
      { property: "og:title", content: "AHO Pay — المحفظة" },
      {
        property: "og:description",
        content: "رصيدك ومعاملاتك وشحن محفظة AHO Pay للدفع السريع داخل التطبيق.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WalletPage,
});

const QUICK_AMOUNTS = [50, 100, 200, 500]; // in EGP

function WalletPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [topupOpen, setTopupOpen] = useState(false);
  const [filters, setFilters] = useState<TxFilters>({ status: "all", type: "all" });

  const walletQ = useQuery({
    queryKey: ["wallet"],
    queryFn: fetchWallet,
    staleTime: 30_000,
  });
  const txQ = useQuery({
    queryKey: ["wallet-transactions"],
    queryFn: fetchWalletTransactions,
    staleTime: 30_000,
  });

  const txs = useMemo(() => filterTransactions(txQ.data ?? [], filters), [txQ.data, filters]);

  const balance = walletQ.data?.balance ?? 0;
  const held = balance - availableBalance(balance);
  const holds = activeHolds();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    setUnread(notifications.unread());
    return notifications.subscribe((list) => setUnread(list.filter((n) => !n.read).length));
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl pb-24">
      <header className="sticky top-0 z-30 bg-brand text-brand-foreground">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 pt-4 pb-3">
          <WalletBackButton />
          <h1 className="text-center text-lg font-black text-brand-foreground">AHO Pay</h1>
          <Link
            to="/notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-card border border-border shadow-sm"
            aria-label="الإشعارات"
          >
            <Bell className="h-5 w-5 text-muted-foreground" />
            {unread > 0 && (
              <span className="absolute -top-1 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--brand-accent)] px-1 text-[10px] font-black text-white">
                {unread}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* Balance card */}
      <section className="px-4 mt-2">
        <div className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-brand">
          <div className="relative z-10">
            <p className="text-sm font-medium text-white/85">الرصيد المتاح</p>
            <div className="mt-1 flex items-baseline gap-2">
              {walletQ.isLoading ? (
                <div className="h-9 w-40 rounded-xl bg-white/20 animate-pulse" />
              ) : walletQ.isError ? (
                <span role="alert">مقدرناش نجيب الرصيد دلوقتي</span>
              ) : (
                <span className="text-4xl font-black tracking-tight">{formatEGP(balance)}</span>
              )}
            </div>
            {held > 0 && (
              <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-bold">
                <Lock className="h-3.5 w-3.5" />
                {formatEGP(held)} محجوزة مؤقتًا لطلب قيد الدفع
                {holds.length > 1 ? ` (${holds.length} عمليات)` : ""}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-white/85">
              <span>
                آخر تحديث:{" "}
                {walletQ.data
                  ? new Date(walletQ.data.updatedAt).toLocaleString("ar-EG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "—"}
              </span>
              <button
                onClick={() => {
                  qc.invalidateQueries({ queryKey: ["wallet"] });
                  qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
                }}
                className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5"
                aria-label="تحديث الرصيد"
              >
                <RefreshCw className={`h-3 w-3 ${walletQ.isFetching ? "animate-spin" : ""}`} />
                تحديث
              </button>
            </div>
            <p className="mt-2 text-xs font-medium text-white/75">
              {me?.name ? `مرحباً ${me.name}` : "مرحباً بك في AHO Pay"}
            </p>
          </div>
          <div className="absolute -bottom-6 -start-6 h-32 w-32 rounded-full bg-white/10" />
          <div className="absolute -top-8 -end-8 h-40 w-40 rounded-full bg-white/10" />
        </div>
      </section>

      {/* Quick actions */}
      <section className="px-4 mt-4">
        <div className="grid grid-cols-3 gap-3">
          <ActionButton icon={Plus} label="شحن رصيد" onClick={() => setTopupOpen(true)} />
          <ActionButton icon={History} label="سجل المعاملات" to="/activity" />

          <ActionButton icon={Gift} label="المكافآت" />
        </div>
      </section>

      {/* Payment methods */}
      <section className="px-4 mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-black text-foreground">طرق الدفع</h2>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand)]/10">
              <CreditCard className="h-5 w-5 text-[var(--brand)]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground">AHO Pay</p>
              <p className="text-xs text-muted-foreground">ادفع من رصيدك مباشرة عند إتمام الطلب</p>
            </div>
            <div className="flex items-center gap-1 text-xs font-bold text-[var(--brand-accent)]">
              <ShieldCheck className="h-4 w-4" /> مفعّلة
            </div>
          </div>
        </div>
      </section>

      {/* Transactions */}
      <section id="wallet-txs" className="px-4 mt-6 scroll-mt-20">
        <h2 className="text-base font-black text-foreground mb-3">سجل المعاملات</h2>

        {/* Filters */}
        <div className="rounded-2xl border border-border bg-card p-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "الكل"],
                ["completed", "مكتملة"],
                ["pending", "قيد التنفيذ"],
                ["failed", "فشلت"],
              ] as [WalletTxStatus | "all", string][]
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setFilters((f) => ({ ...f, status: value }))}
                className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                  (filters.status ?? "all") === value
                    ? "bg-[var(--brand)] text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "كل الأنواع"],
                ["topup", "إيداع"],
                ["withdraw", "سحب"],
                ["payment", "مدفوعات"],
                ["refund", "استرداد"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setFilters((f) => ({ ...f, type: value }))}
                className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                  (filters.type ?? "all") === value
                    ? "bg-[var(--brand-accent)] text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-bold text-muted-foreground">
              من تاريخ
              <input
                type="date"
                value={filters.from ?? ""}
                onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
                className="mt-1 w-full h-9 rounded-xl border border-border bg-background px-2 text-xs text-foreground"
              />
            </label>
            <label className="text-[11px] font-bold text-muted-foreground">
              إلى تاريخ
              <input
                type="date"
                value={filters.to ?? ""}
                onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
                className="mt-1 w-full h-9 rounded-xl border border-border bg-background px-2 text-xs text-foreground"
              />
            </label>
          </div>
          {(filters.from || filters.to || filters.status !== "all" || filters.type !== "all") && (
            <button
              onClick={() => setFilters({ status: "all", type: "all" })}
              className="text-xs font-bold text-[var(--brand)]"
            >
              مسح الفلاتر
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {txQ.isLoading &&
            [0, 1, 2].map((i) => (
              <div key={i} className="h-16 rounded-2xl bg-muted animate-pulse" />
            ))}
          {txQ.isError && <p role="alert">مقدرناش نجيب المعاملات دلوقتي</p>}
          {!txQ.isError && !txQ.isLoading && txs.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              لا توجد معاملات مطابقة للفلاتر
            </p>
          )}
          {txs.map((tx) => {
            const credit = isCredit(tx.type);
            return (
              <Link
                key={tx.id}
                to="/transaction/$id"
                params={{ id: tx.id }}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 transition active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      credit ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"
                    }`}
                  >
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">{tx.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleDateString("ar-EG", {
                        dateStyle: "medium",
                      })}{" "}
                      · {txTypeLabel(tx.type)}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <span
                    className={`block text-sm font-black ${
                      credit ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {credit ? "+" : "-"} {formatEGP(tx.amount)}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      tx.status === "completed"
                        ? "text-emerald-600"
                        : tx.status === "pending"
                          ? "text-amber-600"
                          : "text-destructive"
                    }`}
                  >
                    {txStatusLabel(tx.status)}
                  </span>
                </div>
                <ChevronLeft className="ms-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </div>
      </section>

      {topupOpen && <TopUpSheet onClose={() => setTopupOpen(false)} />}
    </div>
  );
}

function TopUpSheet({ onClose }: { onClose: () => void }) {
  const [pounds, setPounds] = useState("");
  const [gateway, setGateway] = useState(false);
  const amount = Math.round((Number(pounds) || 0) * 100);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="w-full max-w-md rounded-t-3xl bg-background p-5 sm:rounded-3xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-black">شحن رصيد AHO Pay</h3>
          <button onClick={onClose} aria-label="إغلاق" className="p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

            <label className="text-xs font-bold text-muted-foreground">المبلغ بالجنيه</label>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-border bg-card px-3">
              <input
                inputMode="decimal"
                value={pounds}
                onChange={(e) => setPounds(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder="0.00"
                className="h-12 flex-1 bg-transparent text-lg font-black focus:outline-none"
              />
              <span className="text-sm font-bold text-muted-foreground">ج.م</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((a) => (
                <button
                  key={a}
                  onClick={() => setPounds(String(a))}
                  className="h-9 rounded-full border border-border px-4 text-xs font-bold"
                >
                  {a} ج.م
                </button>
              ))}
            </div>
            <button
              disabled={!Number.isSafeInteger(amount) || amount < 1000 || amount > 2_000_000}
              onClick={() => setGateway(true)}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] font-bold text-white shadow-brand disabled:opacity-50"
            >
              {amount > 0 ? `اشحن ${formatEGP(amount)}` : "اشحن الآن"}
            </button>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              الشحن من 10 إلى 20,000 ج.م · الدفع عبر بطاقة أو محفظة موبايل أو فوري
            </p>
            {gateway && (
              <EasyKashSheet
                amount={amount}
                purpose="wallet_topup"
                title="شحن رصيد AHO Pay"
                onClose={() => setGateway(false)}
              />
            )}
      </div>
    </div>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  to,
}: {
  icon: typeof Plus;
  label: string;
  onClick?: () => void;
  to?: string;
}) {
  const cls =
    "flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:bg-accent";
  const inner = (
    <>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand)]/10">
        <Icon className="h-5 w-5 text-[var(--brand)]" />
      </div>
      <span className="text-xs font-bold text-foreground">{label}</span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

function WalletBackButton() {
  const router = useRouter();
  const canGoBack = typeof window !== "undefined" && window.history.length > 1;
  const cls =
    "flex h-10 w-10 items-center justify-center rounded-2xl bg-card text-foreground border border-border shadow-sm";
  if (canGoBack) {
    return (
      <button type="button" onClick={() => router.history.back()} className={cls} aria-label="رجوع">
        <ArrowLeft className="h-5 w-5 rotate-180" />
      </button>
    );
  }
  return (
    <Link to="/home" className={cls} aria-label="رجوع">
      <ArrowLeft className="h-5 w-5 rotate-180" />
    </Link>
  );
}
