// Client-side helpers for EasyKash payments.
export type EasyKashMethod = "card" | "mobile_wallet" | "kiosk";

export type PaymentPurpose = "wallet_topup" | "order" | "plus_subscription";

export type PaymentIntent = {
  reference: string;
  purpose: PaymentPurpose;
  amountPiasters: number;
  status: "pending" | "paid" | "failed" | "claimed";
  paymentMethod: string | null;
  providerReference: string | null;
  metadata: Record<string, unknown>;
  settled?: boolean;
  newlySettled?: boolean;
  resumeUrl?: string;
};

const AUTH_STORAGE_KEY = "aho_auth_tokens";

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      const token = raw ? (JSON.parse(raw) as { accessToken?: string }).accessToken : null;
      if (token) headers["Authorization"] = `Bearer ${token}`;
    } catch {
      /* ignore */
    }
  }
  return headers;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { credentials: "include", headers: authHeaders(), ...init });
  const body = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: T;
    error?: string;
  } | null;
  if (!res.ok || !body?.ok) throw new Error(body?.error || "تعذر إتمام عملية الدفع");
  return body.data as T;
}

export const METHOD_LABEL: Record<EasyKashMethod, string> = {
  card: "بطاقة بنكية",
  mobile_wallet: "محفظة موبايل",
  kiosk: "فوري / أمان",
};

/** Creates a hosted checkout session and sends the customer to EasyKash. */
export async function startEasyKashPayment(input: {
  purpose: PaymentPurpose;
  amountPiasters: number;
  method: EasyKashMethod;
  metadata?: Record<string, unknown>;
  /** مرجع مولّد مسبقًا (لازم يتطابق مع paymentRef المسجّل في الطلب) */
  reference?: string;
}): Promise<never | void> {
  const data = await call<{ reference: string; redirectUrl: string }>("/api/payments/easykash", {
    method: "POST",
    body: JSON.stringify({ ...input, amountPiasters: input.purpose === "wallet_topup" ? input.amountPiasters : undefined }),
  });
  if (typeof window !== "undefined") {
    window.location.href = data.redirectUrl;
  }
}

/** عمليات اتأكّد دفعها في البوابة ولسه ما اتطبّقتش في التطبيق. */
export function fetchPendingIntents() {
  return call<PaymentIntent[]>("/api/payments/easykash?pending=1");
}

export function fetchIntent(reference: string, resume = false) {
  return call<PaymentIntent>(`/api/payments/easykash?reference=${encodeURIComponent(reference)}${resume ? "&resume=1" : ""}`);
}

/** Ask the bridge to finish settlement and return its authoritative receipt. */
export function settleIntent(reference: string) {
  return call<PaymentIntent>("/api/payments/easykash", {
    method: "PUT",
    body: JSON.stringify({ reference }),
  });
}
