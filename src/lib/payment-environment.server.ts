import { PRODUCTION_API_URL } from "./backend-config";

// This is operator-supplied configuration, never a request header or query.
// All payment customer/session calls must use the same configured upstream.
export function paymentApiUrl() {
  const staging = process.env["AHO_PAYMENT_STAGING_API_URL"];
  if (!staging) return PRODUCTION_API_URL;
  const url = new URL(staging);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.pathname.replace(/\/$/, "") !== "/api" || /^(www\.)?aho-eg\.com$/i.test(url.hostname)) {
    throw new Error("Invalid isolated payment staging API");
  }
  return url.origin + "/api";
}
