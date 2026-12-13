import { CheckoutVerificationDialog } from "@/components/CheckoutVerificationDialog";
import { PhoneVerificationHint } from "@/components/ProfilePhoneVerification";
import { useCheckoutVerification } from "../../shared/use-checkout-verification";
import { VERIFICATION_COPY } from "../../shared/checkout-verification";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, getAccessToken } from "@/lib/api";
import { PrescriptionScan } from "@/components/PrescriptionScan";
import { Button } from "@/components/ui/button";
import { prescriptionRequestOnly, prescriptionOrderFields } from "@/lib/prescription-attachment";
import type { Store, Zone } from "@/lib/types";
import { useMe } from "@/lib/auth";
import { cartActions, useCart, cartSubtotal, cartCount } from "@/lib/cart";
import { usePromo, promoActions, promoDiscount, quoteCoupon } from "@/lib/promo";
import { fetchOrderQuote } from "@/lib/quote";
import { orderAvailabilityReason, requireFreshOrderQuote } from "../../shared/order-availability";
import { usePlusSubscription, isPlusActive } from "@/lib/plus";

import {
  addressSelection,
  useSelectedAddressId,
  estimateDelivery,
  formatEta,
} from "@/lib/delivery";
import { formatEGP } from "@/lib/format";
import {
  fetchWallet,
  availableBalance,
  holdWalletAmount,
  captureHold,
  releaseHold,
  type WalletHold,
} from "@/lib/wallet";
import { notifications, requestEmailNotification } from "@/lib/notifications";
import {
  ArrowRight,
  Clock,
  MapPin,
  ShoppingCart,
  TicketPercent,
  Wallet,
  CreditCard,
  AlertCircle,
  Loader2,
  Bike,
  Banknote,
  CheckCircle2,
  Store as StoreIcon,
  Navigation,
  Phone,
  PackageCheck,
} from "lucide-react";
import {
  useFulfillment,
  fulfillmentActions,
  pickupReadyMinutes,
  pickupCode,
  storeAddressLine,
} from "@/lib/fulfillment";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { EasyKashSheet } from "@/components/EasyKashSheet";

export const Route = createFileRoute("/_app/checkout")({
  head: () => ({
    meta: [
      { title: "إتمام الطلب — AHO" },
      {
        name: "description",
        content: "اختر عنوان التوصيل وطريقة الدفع وأكد طلبك مع توصيل سريع في كل مصر.",
      },
      { property: "og:title", content: "إتمام الطلب — AHO" },
      {
        property: "og:description",
        content: "اختر عنوان التوصيل وطريقة الدفع وأكد طلبك مع توصيل سريع في كل مصر.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const cart = useCart();
  const { data: me } = useMe();
  const promo = usePromo();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const verification = useCheckoutVerification(api, () => { place.reset(); setPhoneConfirmed(true); });
  const [notes, setNotes] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "wallet" | "online">("cash");
  const mode = useFulfillment();
  const isPickup = mode === "pickup";
  const [successInfo, setSuccessInfo] = useState<{
    total: number;
    wallet: boolean;
    orderId?: string;
    pickup?: boolean;
    prescriptionOnly?: boolean;
  } | null>(null);
  const [onlinePay, setOnlinePay] = useState<{ orderId: string; total: number; reference: string } | null>(null);

  const walletQ = useQuery({ queryKey: ["wallet"], queryFn: fetchWallet, staleTime: 30_000 });
  const selectedId = useSelectedAddressId();

  const storeQ = useQuery({
    queryKey: ["store-cart", cart.storeId],
    queryFn: () => api<{ store: Store }>(`/customer/stores/${cart.storeId}`),
    enabled: !!cart.storeId,
  });

  const addresses = me?.addresses ?? [];
  const activeAddress =
    addresses.find((a) => a._id === selectedId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0] ||
    null;
  const activeAddrId = activeAddress?._id;

  const subtotal = useMemo(() => cartSubtotal(cart.items), [cart.items]);
  const store = storeQ.data?.store;
  const minOrder = store?.minOrder ?? 0;
  const plusSub = usePlusSubscription().data ?? null;
  const plusActive = isPlusActive(plusSub);
  const baseEst = estimateDelivery({ store, address: activeAddress, subtotal, plus: plusSub });
  const localQuote = promoDiscount(promo, subtotal, baseEst.fee);

  // Final server-side re-check of the coupon against the current cart value.
  const quoteQ = useQuery({
    queryKey: ["coupon-quote", promo?.code, subtotal, baseEst.fee, cart.storeId],
    queryFn: () => quoteCoupon(promo!.code, subtotal, baseEst.fee, cart.storeId),
    enabled: Boolean(promo?.code) && subtotal > 0,
    staleTime: 30_000,
    retry: 1,
  });
  const serverQuote = quoteQ.data?.ok ? quoteQ.data.quote : null;
  const couponError = quoteQ.data && !quoteQ.data.ok ? quoteQ.data.error : null;

  const localDiscount = serverQuote ? serverQuote.discount : localQuote.discount;
  const rawDeliveryDiscount = serverQuote
    ? serverQuote.deliveryDiscount
    : localQuote.deliveryDiscount;
  const est = estimateDelivery({
    store,
    address: activeAddress,
    subtotal: Math.max(0, subtotal - localDiscount),
    plus: plusSub,
  });

  // Authoritative pricing: the backend owns VAT, delivery fee, discount and total.
  const orderQuoteQ = useQuery({
    queryKey: [
      "order-quote",
      cart.storeId,
      activeAddrId,
      promo?.code,
      subtotal,
      payMethod,
      mode,
      plusActive ? plusSub?.plan : null,
      cart.items,
    ],
    queryFn: () =>
      fetchOrderQuote({
        storeId: cart.storeId!,
        addressId: isPickup ? undefined : activeAddrId,
        fulfillment: mode,
        couponCode: couponError ? undefined : promo?.code,
        paymentMethod: payMethod,
        plus: plusActive && plusSub ? { active: true, plan: plusSub.plan } : null,
        items: cart.items,
      }),
    enabled: Boolean(cart.storeId && (isPickup || activeAddrId)) && subtotal > 0,
    staleTime: 20_000,
    retry: 1,
  });
  const sq = orderQuoteQ.data ?? null;

  const discount = sq?.discount ?? localDiscount;
  // الاستلام الذاتي: مفيش مندوب، يبقى مفيش رسوم توصيل ولا ضريبة عليها.
  const deliveryFee = isPickup ? 0 : (sq?.deliveryFee ?? est.fee);
  const deliveryDiscount = isPickup ? 0 : sq ? 0 : Math.min(rawDeliveryDiscount, deliveryFee);
  const tax = isPickup ? 0 : (sq?.tax ?? est.tax);
  const total = isPickup
    ? Math.max(0, subtotal - discount)
    : (sq?.total ?? Math.max(0, subtotal - discount + deliveryFee - deliveryDiscount + tax));
  const pickupSaving = isPickup ? est.fee : 0;
  const savings = discount + deliveryDiscount + pickupSaving;
  const unavailable = sq?.unavailableItems ?? [];
  const readyMinutes = pickupReadyMinutes(store);
  const pickupAddress = storeAddressLine(store);

  const requestOnly = prescriptionRequestOnly(cart.items.length, cart.prescription);
  const belowMin = !requestOnly && minOrder > 0 && subtotal < minOrder;
  const walletBalance = availableBalance(walletQ.data?.balance ?? 0);
  const walletEnough = walletQ.isSuccess && !walletQ.isError && walletBalance >= total;
  const usingWallet = payMethod === "wallet" && walletEnough;

  // سبب واضح يمنع تأكيد الطلب — من غيره الزرار كان بيتقفل من غير ما العميل يعرف ليه.
  const availabilityReason = orderAvailabilityReason({ required: !requestOnly, fetching: orderQuoteQ.isFetching, verified: orderQuoteQ.isSuccess, error: orderQuoteQ.error });
  const blockReason = !isPickup && !activeAddrId
    ? "اختر عنوان التوصيل أولاً"
    : availabilityReason
      ? availabilityReason
    : requestOnly && payMethod !== "cash"
      ? "طلب الروشتة يتسعر بعد مراجعة الصيدلي، اختار كاش"
    : belowMin
      ? `الحد الأدنى للطلب من هذا المتجر ${formatEGP(minOrder)}`
      : unavailable.length > 0
        ? "في أصناف غير متاحة دلوقتي، شيلها من السلة وكمّل"
        : payMethod === "wallet" && !walletEnough
          ? "رصيد AHO Pay غير كافٍ — اشحن المحفظة أو اختر الدفع عند الاستلام"
          : null;

  const holdRef = useRef<WalletHold | null>(null);
  const payRefRef = useRef<string | null>(null);
  const attemptRef = useRef<string | null>(null);
  const prescriptionUpload = useRef<{ image: string; id: string } | null>(null);

  const place = useMutation({
    mutationFn: async () => {
      if (blockReason) throw new Error(blockReason);
      await verification.ensure();
      if (!requestOnly) {
        await requireFreshOrderQuote(() => orderQuoteQ.refetch());
      }
      if (requestOnly && payMethod !== "cash") throw new Error("طلب الروشتة يتسعر بعد مراجعة الصيدلي، اختار كاش");
      if (!cart.storeId || (!isPickup && !activeAddrId)) throw new Error("بيانات ناقصة");

      let prescriptionId: string | undefined;
      if (cart.prescription) {
        if (prescriptionUpload.current?.image === cart.prescription.image) prescriptionId = prescriptionUpload.current.id;
        else {
          const response = await fetch("/api/prescription", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAccessToken() ?? ""}` }, body: JSON.stringify({ storeId: cart.storeId, image: cart.prescription.image }) });
          const result = await response.json() as { ok?: boolean; error?: string; data?: { id?: string } };
          if (!response.ok || !result.ok || !result.data?.id) throw new Error(result.error || "تعذر رفع الروشتة، لم يتم إرسال الطلب");
          prescriptionId = result.data.id;
          prescriptionUpload.current = { image: cart.prescription.image, id: prescriptionId };
        }
      }

      attemptRef.current ??= `aho-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;

      // قفل مؤقت للمبلغ قبل ما نبدأ الدفع علشان منخصمش مرتين
      if (usingWallet && !holdRef.current) {
        const reference = attemptRef.current;
        const { hold, duplicate } = await holdWalletAmount(total, reference);
        holdRef.current = hold;
        if (!duplicate) {
          notifications.push(
            {
              kind: "wallet",
              status: "pending",
              title: "تم حجز مبلغ الطلب من AHO Pay",
              body: `${formatEGP(total)} محجوزة مؤقتًا لحد ما الدفع يكتمل`,
              href: "/wallet",
            },
            { toast: false },
          );
        }
      }

      // الدفع الإلكتروني: الباك اند يشترط مرجع الدفع مع إنشاء الطلب،
      // فنولّده هنا ونستخدم نفس المرجع في بوابة الدفع.
      const paymentRef =
        payMethod === "online"
          ? attemptRef.current
          : undefined;
      payRefRef.current = paymentRef ?? null;

      return api<{ _id?: string; id?: string }>("/customer/orders", {
        method: "POST",
        headers: { "Idempotency-Key": paymentRef ?? attemptRef.current },
        body: JSON.stringify({
          storeId: cart.storeId,
          addressId: isPickup ? undefined : activeAddrId,
          fulfillment: mode,
          paymentMethod: requestOnly ? "cash" : usingWallet ? "wallet" : payMethod === "online" ? "card" : "cash",
          ...prescriptionOrderFields(prescriptionId),
          paymentRef,
          notes: notes || undefined,
          couponCode: couponError ? undefined : promo?.code,
          items: cart.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            selectedOptions: i.selectedOptions,
          })),
        }),
      });
    },
    onSuccess: async (created) => {
      attemptRef.current = null;
      const paidTotal = requestOnly ? 0 : total;
      const newOrderId = String(created?._id ?? created?.id ?? "");
      const title = `دفع طلب من ${store?.name ?? "متجر"}`;

      // الدفع الإلكتروني: الطلب اتسجل، ونكمل على بوابة الدفع الآمنة.
      if (payMethod === "online") {
        const orderId = String(created?._id ?? created?.id ?? "");
        const reference = payRefRef.current;
        payRefRef.current = null;
        if (!reference) {
          toast.error("تعذر بدء الدفع الإلكتروني — جرب مرة أخرى");
          return;
        }
        cartActions.clear();
        promoActions.remove();
        setOnlinePay({ orderId, total: paidTotal, reference });
        return;
      }


      if (usingWallet && holdRef.current) {
        try {
          if (!newOrderId) throw new Error("Missing order");
          await captureHold(holdRef.current);
          const receipt = await api<{ data?: { paymentStatus?: string }; paymentStatus?: string }>(`/customer/orders/${encodeURIComponent(newOrderId)}`);
          if ((receipt?.data?.paymentStatus ?? receipt?.paymentStatus) !== "paid") throw new Error("Order payment not confirmed");
          holdRef.current = null;
        } catch {
          // The order exists and a capture might have gone through. Do not
          // release the hold, re-submit the order, or show paid on uncertainty.
          holdRef.current = null;
          cartActions.clear();
          promoActions.remove();
          void qc.invalidateQueries({ queryKey: ["orders"] });
          toast.error("الطلب اتسجل، لكن الخصم لسه قيد المراجعة. تابع طلبك وما تدفعش تاني.");
          if (newOrderId) void nav({ to: "/order/$id", params: { id: newOrderId } });
          return;
        }
      }

      notifications.push({
        kind: "payment",
        status: "success",
        title: usingWallet ? "تم الدفع من AHO Pay بنجاح" : "تم تأكيد طلبك",
        body: `${formatEGP(paidTotal)} — ${title}`,
        href: "/orders",
      });
      requestEmailNotification({

        event: usingWallet ? "wallet_payment_succeeded" : "order_placed",
        amount: paidTotal,
        status: "completed",
      });

      cartActions.clear();
      promoActions.remove();
      walletQ.refetch();
      qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      setSuccessInfo({
        total: paidTotal,
        wallet: usingWallet,
        orderId: newOrderId,
        pickup: isPickup,
        prescriptionOnly: requestOnly,
      });
      setTimeout(() => {
        if (newOrderId) {
          // الدفع كاش/محفظة: نروح على شاشة تتبع الطلب والمندوب مباشرة.
          nav({ to: "/orders", search: { track: newOrderId } });
          return;
        }
        nav({
          to: "/order-confirmation",
          search: {
            total: paidTotal,
            wallet: usingWallet,
            eta: sq?.etaMinutes ?? est.etaMax,
            store: store?.name ?? "",
          },
        });
      }, 1200);
    },
    onError: async (error) => {
      const explicitlyRejected = error instanceof ApiError && [400, 401, 403, 422].includes(error.status);
      if (verification.handleError(error) || explicitlyRejected) {
        if (holdRef.current && await releaseHold(holdRef.current)) holdRef.current = null;
        if (explicitlyRejected) attemptRef.current = null;
        void walletQ.refetch();
        return;
      }
      // A timeout can hide an order accepted upstream. Preserve the same
      // attempt key and any hold; don't pretend money was returned.
      toast.error("مقدرناش نأكد نتيجة الطلب. راجع طلباتك قبل محاولة دفع تانية.");
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void walletQ.refetch();
    },
  });

  if (cart.items.length === 0 && !cart.prescription && onlinePay) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-8 text-center">
        <p className="text-sm font-bold text-muted-foreground">تم تسجيل طلبك — كمّل الدفع</p>
        <button
          type="button"
          onClick={() => nav({ to: "/orders" })}
          className="mt-4 h-11 px-6 rounded-xl border border-border font-bold"
        >
          طلباتي
        </button>
        <EasyKashSheet
          amount={onlinePay.total}
          purpose="order"
          reference={onlinePay.reference}
          metadata={{ orderId: onlinePay.orderId }}
          title="دفع الطلب"
          onClose={() => nav({ to: "/orders" })}
        />
      </div>
    );
  }

  if (cart.items.length === 0 && !cart.prescription) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-8 text-center">
        <div className="h-24 w-24 rounded-full bg-[var(--brand)]/10 flex items-center justify-center mb-4">
          <ShoppingCart className="h-10 w-10 text-[var(--brand)]" />
        </div>
        <h2 className="text-lg font-bold">لا يوجد ما يمكن إتمامه</h2>
        <Link
          to="/home"
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--brand)] text-white font-bold shadow-brand flex items-center"
        >
          تصفح المتاجر
        </Link>
      </div>
    );
  }

  return (
    <div className="pb-8">
      <header className="bg-brand-gradient text-white px-5 pt-6 pb-6 rounded-b-3xl">
        <div className="flex items-center gap-2">
          <Link to="/cart" aria-label="رجوع للسلة" className="p-1 -ms-1">
            <ArrowRight className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-bold">إتمام الطلب</h1>
        </div>
        {storeQ.data && (
          <p className="text-sm text-white/85 mt-1">
            من {storeQ.data.store.name} · {cartCount(cart.items)} صنف
          </p>
        )}
      </header>

      <div className="mx-auto max-w-2xl">
        {/* Delivery vs. self pickup */}
        <section className="px-5 -mt-4">
          <div
            role="radiogroup"
            aria-label="طريقة استلام الطلب"
            className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-sm"
          >
            <button
              role="radio"
              aria-checked={!isPickup}
              onClick={() => fulfillmentActions.set("delivery")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition ${
                !isPickup
                  ? "bg-[var(--brand)] text-white shadow-brand"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Bike className="h-4 w-4" />
              توصيل لحد عندك
            </button>
            <button
              role="radio"
              aria-checked={isPickup}
              onClick={() => fulfillmentActions.set("pickup")}
              className={`relative flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition ${
                isPickup
                  ? "bg-[var(--brand)] text-white shadow-brand"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <StoreIcon className="h-4 w-4" />
              استلم بنفسك
              {!isPickup && est.fee > 0 && (
                <span className="absolute -top-2 start-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                  بدون رسوم
                </span>
              )}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {isPickup
              ? `اطلب دلوقتي، والمتجر يجهزلك خلال ~${readyMinutes} دقيقة وتعدي تاخده بنفسك.`
              : "المندوب هيوصل طلبك لحد باب البيت."}
          </p>
        </section>

        <PhoneVerificationHint />

        {/* Pickup branch card */}
        {isPickup && (
          <section className="px-5 mt-5">
            <h2 className="mb-2 flex items-center gap-1.5 text-sm font-bold">
              <StoreIcon className="h-4 w-4 text-[var(--brand-accent)]" />
              مكان الاستلام
            </h2>
            <div className="rounded-2xl border border-[var(--brand)]/30 bg-[var(--brand)]/5 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand)]/10">
                  <PackageCheck className="h-5 w-5 text-[var(--brand)]" />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm">{store?.name ?? "المتجر"}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {pickupAddress ?? "هتلاقي عنوان الفرع في تفاصيل الطلب بعد التأكيد"}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                    <Clock className="h-3.5 w-3.5" /> جاهز للاستلام خلال ~{readyMinutes} دقيقة
                  </p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                {(store?.lat != null && store?.lng != null) || pickupAddress ? (
                  <a
                    href={
                      store?.lat != null && store?.lng != null
                        ? `https://www.google.com/maps/dir/?api=1&destination=${store.lat},${store.lng}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store?.name ?? ""} ${pickupAddress ?? ""}`)}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-card text-xs font-bold text-[var(--brand)] border border-border"
                  >
                    <Navigation className="h-4 w-4" /> اتجاهات الوصول
                  </a>
                ) : null}
                {store?.phone && (
                  <a
                    href={`tel:${store.phone}`}
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-card text-xs font-bold text-[var(--brand)] border border-border"
                  >
                    <Phone className="h-4 w-4" /> اتصل بالفرع
                  </a>
                )}
              </div>
              <p className="mt-3 rounded-xl bg-card/70 p-2.5 text-[11px] text-muted-foreground">
                هيوصلك إشعار أول ما الطلب يجهز، وقول كود الاستلام للكاشير علشان تاخد طلبك فورًا.
              </p>
            </div>
          </section>
        )}

        {/* Address */}
        {!isPickup && (
        <section className="px-5 mt-5">
          <h2 className="text-sm font-bold mb-2 flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[var(--brand-accent)]" />
            عنوان التوصيل
          </h2>
          {!me?.addresses || me.addresses.length === 0 ? (
            <Link
              to="/addresses"
              className="block p-4 rounded-2xl border-2 border-dashed border-border text-center text-sm text-muted-foreground"
            >
              أضف عنوان توصيل
            </Link>
          ) : (
            <div className="space-y-2">
              {me.addresses.map((a) => {
                const active = a._id === activeAddrId;
                const zoneName = typeof a.zoneId === "object" ? (a.zoneId as Zone).nameAr : "";
                return (
                  <button
                    key={a._id}
                    onClick={() => addressSelection.set(a._id)}
                    className={`w-full text-right p-3 rounded-xl border transition ${
                      active
                        ? "border-[var(--brand)] bg-[var(--brand)]/5 ring-2 ring-[var(--brand)]/20"
                        : "border-border bg-card"
                    }`}
                  >
                    <div className="font-bold text-sm">
                      {a.label || "عنوان"}{" "}
                      {zoneName && (
                        <span className="text-muted-foreground font-normal">· {zoneName}</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">{a.line1}</div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        )}

        {!isPickup && addresses.length > 0 && (
          <div className="px-5 mt-3">
            <Button asChild variant="outline"><Link to="/addresses"><MapPin /> أضف عنوان توصيل</Link></Button>
          </div>
        )}

        {store?.type === "pharmacy" && cart.storeId && <div className="px-5 mt-5"><PrescriptionScan storeId={cart.storeId} disabled={place.isPending} /></div>}

        {/* Items recap */}
        <section className="px-5 mt-5">
          <h2 className="text-sm font-bold mb-2">أصناف الطلب</h2>
          <div className="rounded-2xl border border-border bg-card divide-y divide-border">
            {cart.items.map((item, i) => (
              <div key={i} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-bold">{item.quantity}×</span> {item.name}
                </span>
                <span className="shrink-0 font-bold text-[var(--brand)]">
                  {formatEGP((item.price + item.extraPrice) * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {requestOnly && <p className="px-5 mt-5 text-sm text-muted-foreground">الأصناف والسعر بعد مراجعة الصيدلي. لو الروشتة مش واضحة، الصيدلية هتتواصل معاك على رقم حسابك.</p>}

        {/* Payment */}
        <section className="px-5 mt-5">
          <h2 className="text-sm font-bold mb-2">طريقة الدفع</h2>
          <div className="space-y-2">
            <button
              onClick={() => setPayMethod("cash")}
              className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-sm text-right transition ${
                payMethod === "cash"
                  ? "border-[var(--brand)] bg-[var(--brand)]/5 ring-2 ring-[var(--brand)]/20"
                  : "border-border bg-card"
              }`}
            >
              <Banknote className="h-5 w-5 text-[var(--brand)]" />
              <span className="flex-1 font-bold">الدفع عند الاستلام (كاش)</span>
            </button>
            <button
              onClick={() => setPayMethod("wallet")}
              disabled={requestOnly || !walletEnough}
              className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-sm text-right transition disabled:opacity-60 ${
                payMethod === "wallet" && walletEnough
                  ? "border-[var(--brand)] bg-[var(--brand)]/5 ring-2 ring-[var(--brand)]/20"
                  : "border-border bg-card"
              }`}
            >
              <Wallet className="h-5 w-5 text-[var(--brand-accent)]" />
              <span className="flex-1">
                <span className="block font-bold">AHO Pay</span>
                <span className="block text-xs text-muted-foreground">
                  الرصيد المتاح {formatEGP(walletBalance)}
                  {!walletEnough && " · الرصيد غير كافٍ"}
                </span>
              </span>
              {!walletEnough && (
                <Link to="/wallet" className="shrink-0 text-xs font-bold text-[var(--brand)]">
                  اشحن
                </Link>
              )}
            </button>
            <button
              onClick={() => setPayMethod("online")}
              disabled={requestOnly}
              className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-sm text-right transition ${
                payMethod === "online"
                  ? "border-[var(--brand)] bg-[var(--brand)]/5 ring-2 ring-[var(--brand)]/20"
                  : "border-border bg-card"
              }`}
            >
              <CreditCard className="h-5 w-5 text-[var(--brand)]" />
              <span className="flex-1">
                <span className="block font-bold">بطاقة / محفظة موبايل / فوري</span>
                <span className="block text-xs text-muted-foreground">
                  دفع آمن أونلاين قبل توصيل الطلب
                </span>
              </span>
            </button>
          </div>

          {usingWallet && (
            <p className="mt-2 text-xs font-bold text-emerald-600">
              هيتخصم {formatEGP(total)} من رصيد AHO Pay · المتبقي{" "}
              {formatEGP(Math.max(0, walletBalance - total))}
            </p>
          )}
        </section>

        {/* Notes */}
        <section className="px-5 mt-5">
          <h2 className="text-sm font-bold mb-2">ملاحظات (اختياري)</h2>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="اكتب ملاحظاتك عن الطلب أو التوصيل..."
            className="w-full bg-card border border-border rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/40 min-h-[70px]"
          />
        </section>

        {/* Summary */}
        <section className="px-5 mt-5">
          {unavailable.length > 0 && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                أصناف مش متاحة دلوقتي: {unavailable.map((u) => u.name ?? u.productId).join("، ")} —
                شيلها من السلة علشان تكمل الطلب.
              </span>
            </div>
          )}
          <div className="bg-card rounded-2xl border border-border p-4 space-y-2 text-sm">

            <div className="flex justify-between text-muted-foreground">
              <span>الإجمالي الفرعي</span>
              <span>{formatEGP(subtotal)}</span>
            </div>
            {promo && quoteQ.isFetching && (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> جارٍ التحقق النهائي من كود الخصم...
              </div>
            )}
            {couponError && (
              <div role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {couponError}
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span className="flex items-center gap-1">
                  <TicketPercent className="h-3.5 w-3.5" />{" "}
                  {promo?.code ? `خصم الأصناف (${promo.code})` : "خصم العروض"}
                </span>
                <span>- {formatEGP(discount)}</span>
              </div>
            )}
            {deliveryDiscount > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span className="flex items-center gap-1">
                  <Bike className="h-3.5 w-3.5" /> خصم التوصيل
                </span>
                <span>- {formatEGP(deliveryDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted-foreground">
              <span>
                رسوم التوصيل
                {!isPickup && est.zoneName && (
                  <span className="text-[11px]"> · {est.zoneName}</span>
                )}
              </span>
              {isPickup ? (
                <span>
                  {est.fee > 0 && (
                    <span className="line-through opacity-60">{formatEGP(est.fee)}</span>
                  )}{" "}
                  <span className="text-emerald-600 font-bold">استلام ذاتي · 0</span>
                </span>
              ) : deliveryDiscount > 0 ? (
                <span>
                  <span className="line-through opacity-60">{formatEGP(deliveryFee)}</span>{" "}
                  <span className="text-emerald-600 font-bold">مجاني</span>
                </span>
              ) : (
                <span>{formatEGP(deliveryFee)}</span>
              )}
            </div>
            {!isPickup && est.tierName && (
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>
                  نطاق التوصيل · {est.tierName}
                  {est.hubName && ` · هَب ${est.hubName}`}
                </span>
                <span>{est.distanceKm != null ? `~${Math.round(est.distanceKm)} كم` : ""}</span>
              </div>
            )}
            {!isPickup && est.outOfRange && (
              <p className="text-[11px] font-bold text-destructive">{est.note}</p>
            )}
            {!isPickup && (sq?.plus?.deliveryDiscount ?? (sq ? 0 : est.plusDiscount)) > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>خصم AHO Plus على التوصيل</span>
                <span>- {formatEGP(sq?.plus?.deliveryDiscount ?? est.plusDiscount)}</span>
              </div>
            )}
            {!isPickup && !plusActive && est.plusRemaining === 0 && (
              <Link to="/aho-plus" className="block text-[11px] font-bold text-[var(--brand)]">
                اشترك في AHO Plus وخلي التوصيل مجاني على طلباتك
              </Link>
            )}
            {!isPickup && plusActive && est.plusRemaining > 0 && (
              <p className="text-[11px] text-[var(--brand)]">
                كمّل {formatEGP(est.plusRemaining)} علشان التوصيل يبقى مجاني مع AHO Plus
              </p>
            )}

            {!isPickup && (
              <div className="flex justify-between text-muted-foreground">
                <span>ضريبة القيمة المضافة (14% على التوصيل)</span>
                <span>{formatEGP(tax)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />{" "}
                {isPickup ? "جاهز للاستلام خلال" : "وقت التوصيل المتوقع"}
              </span>
              <span data-testid="eta">
                {isPickup
                  ? `${readyMinutes} دقيقة`
                  : sq?.etaMinutes
                    ? `${sq.etaMinutes} دقيقة`
                    : formatEta(est)}
              </span>
            </div>


            <div className="h-px bg-border my-1" />
            <div className="flex justify-between font-bold text-base">
              <span>الإجمالي النهائي</span>
              <span className="text-[var(--brand)]">{requestOnly ? "بعد مراجعة الصيدلي" : formatEGP(total)}</span>
            </div>
            {savings > 0 && (
              <p className="text-xs font-bold text-emerald-600">وفّرت {formatEGP(savings)} 🎉</p>
            )}
          </div>
        </section>

        {couponError && (
          <div className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
            <span>{couponError}</span>
            <button onClick={() => promoActions.remove()} className="shrink-0 font-bold underline">
              إزالة الكود
            </button>
          </div>
        )}
        <CheckoutVerificationDialog flow={verification} />
        {phoneConfirmed && <p role="status" className="mx-5 mt-3 text-sm text-primary">{VERIFICATION_COPY.success}</p>}
        {place.isError && !verification.open && (
          <p className="mx-5 mt-3 text-sm text-destructive">
            {(place.error as Error)?.message || "تعذر إتمام الطلب"}
          </p>
        )}

        {blockReason && !place.isError && (
          <p className="mx-5 mt-3 text-sm text-destructive">{blockReason}</p>
        )}
        {orderQuoteQ.isError && !requestOnly && (
          <Button variant="outline" className="mx-5 mt-3" onClick={() => { void orderQuoteQ.refetch(); }} disabled={orderQuoteQ.isFetching}>
            إعادة المحاولة
          </Button>
        )}
        {!isPickup && !activeAddrId && (
          <div className="px-5 mt-3">
            <Button asChild variant="outline"><Link to="/addresses"><MapPin /> أضف عنوان توصيل</Link></Button>
          </div>
        )}

        <div className="px-5 mt-5">
          <button
            onClick={() => place.mutate()}
            disabled={place.isPending || Boolean(blockReason)}
            className="w-full h-12 rounded-xl bg-[var(--brand)] text-white font-bold shadow-brand disabled:opacity-50"
          >
            {place.isPending
              ? "جاري إرسال الطلب..."
              : requestOnly ? "إرسال طلب الروشتة للصيدلية"
              : `${usingWallet ? "ادفع بـ AHO Pay" : payMethod === "online" ? "ادفع أونلاين" : "أكد الطلب"} · ${formatEGP(total)}`}
          </button>
        </div>
      </div>

      {successInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6">
          <div className="w-full max-w-sm rounded-3xl bg-background p-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
            <h3 className="mt-3 text-lg font-black">تم تأكيد الطلب بنجاح</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {successInfo.prescriptionOnly ? "طلب الروشتة قيد مراجعة الصيدلي" : successInfo.wallet
                ? `تم خصم ${formatEGP(successInfo.total)} من رصيد AHO Pay`
                : `الدفع عند الاستلام · ${formatEGP(successInfo.total)}`}
            </p>
            {successInfo.pickup && (
              <div className="mt-4 rounded-2xl border border-[var(--brand)]/30 bg-[var(--brand)]/5 p-4">
                <p className="text-xs text-muted-foreground">كود الاستلام من {store?.name ?? "المتجر"}</p>
                <p className="mt-1 text-3xl font-black tracking-[0.4em] text-[var(--brand)]">
                  {pickupCode(successInfo.orderId || "")}
                </p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  جاهز خلال ~{readyMinutes} دقيقة · قول الكود للكاشير
                </p>
              </div>
            )}
            <button
              onClick={() =>
                successInfo.orderId
                  ? nav({ to: "/orders", search: { track: successInfo.orderId } })
                  : nav({ to: "/orders" })
              }
              className="mt-5 h-11 w-full rounded-xl bg-[var(--brand)] font-bold text-white"
            >
              {successInfo.pickup ? "متابعة تجهيز الطلب" : "تتبع الطلب"}
            </button>
          </div>
        </div>
      )}

      {onlinePay && (
        <EasyKashSheet
          amount={onlinePay.total}
          purpose="order"
          reference={onlinePay.reference}
          metadata={{ orderId: onlinePay.orderId, store: store?.name ?? "" }}
          title="دفع الطلب أونلاين"
          onClose={() => {
            setOnlinePay(null);
            nav({ to: "/orders" });
          }}
        />
      )}
    </div>
  );
}
