// EasyKash Direct Pay (hosted checkout) — server-only helper.
// Docs: https://easykash.gitbook.io/easykash-apis-documentation/direct-payment-hosted/pay-api
//
// The API key never leaves the server; the browser only ever receives the
// hosted checkout URL that EasyKash returns.

const PAY_ENDPOINT = "https://back.easykash.net/api/directpayv1/pay";

export type EasyKashMethod = "card" | "mobile_wallet" | "kiosk";

/**
 * EasyKash payment option codes. Defaults follow the dashboard's standard
 * codes and can be overridden per environment without a code change.
 */
function optionCodes(method: EasyKashMethod): number[] {
  const env =
    method === "card"
      ? process.env["EASYKASH_OPTION_CARD"]
      : method === "mobile_wallet"
        ? process.env["EASYKASH_OPTION_WALLET"]
        : process.env["EASYKASH_OPTION_KIOSK"];

  const parsed = (env ?? "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (parsed.length) return parsed;

  // Verified against the live merchant account:
  //   6 = Meeza card · 4 = Mobile Wallet (Vodafone/Etisalat/Orange/We) · 5 = Cash (Aman/Fawry)
  // Visa/Mastercard are not activated on the account yet; enable them in the
  // EasyKash dashboard, then set EASYKASH_OPTION_CARD to include their code.
  return method === "card" ? [6] : method === "mobile_wallet" ? [4] : [5];
}

export type CreatePaymentInput = {
  /** integer piasters */
  amountPiasters: number;
  method: EasyKashMethod;
  reference: string;
  redirectUrl: string;
  customer: { name?: string | null; email?: string | null; mobile?: string | null };
};

export type CreatePaymentResult = {
  redirectUrl: string;
  providerReference: string | null;
};

function digitsOnly(phone: string | null | undefined) {
  const raw = (phone ?? "").replace(/[^\d]/g, "");
  if (!raw) return "01000000000";
  // EasyKash expects a local Egyptian mobile (01XXXXXXXXX).
  if (raw.startsWith("20")) return `0${raw.slice(2)}`;
  return raw.startsWith("0") ? raw : `0${raw}`;
}

export async function createEasyKashPayment(
  input: CreatePaymentInput,
): Promise<CreatePaymentResult> {
  const apiKey = process.env["EASYKASH_API_KEY"];
  if (!apiKey) throw new Error("بوابة الدفع غير مهيأة");

  const body = {
    amount: Number((input.amountPiasters / 100).toFixed(2)),
    currency: "EGP",
    paymentOptions: optionCodes(input.method),
    cashExpiry: 24,
    name: input.customer.name?.trim() || "عميل AHO",
    email: input.customer.email?.trim() || "customer@ahoapp.net",
    mobile: digitsOnly(input.customer.mobile),
    redirectUrl: input.redirectUrl,
    customerReference: input.reference,
  };

  const res = await fetch(PAY_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: apiKey,
    },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const data = ((payload?.["data"] as Record<string, unknown>) ?? payload ?? {}) as Record<
    string,
    unknown
  >;

  // EasyKash sometimes returns "https://easykash.net//DirectPayV1/XXX" (double slash).
  const url = ((data["redirectUrl"] ?? data["redirect_url"] ?? data["url"]) as string | undefined)
    ?.replace(/([^:])\/{2,}/g, "$1/");
  if (!res.ok || !url) {
    const message =
      (payload?.["message"] as string) || (payload?.["error"] as string) || "تعذر فتح صفحة الدفع";
    throw new Error(message);
  }

  const hosted = new URL(url);
  if (hosted.protocol !== "https:" || hosted.username || hosted.password || hosted.port ||
      !["easykash.net", "www.easykash.net"].includes(hosted.hostname) ||
      !/^\/DirectPayV1\/[A-Za-z0-9_-]+\/?$/i.test(hosted.pathname)) {
    throw new Error("Invalid hosted checkout URL");
  }
  const providerReference = (data["easykashRef"] ??
    data["EasykashRef"] ??
    data["referenceCode"] ??
    // DirectPayV1 only returns the hosted URL; its last segment is the gateway ref.
    hosted.pathname.split("/").filter(Boolean).pop() ??
    null) as string | null;

  return { redirectUrl: url, providerReference: providerReference ? String(providerReference) : null };
}
