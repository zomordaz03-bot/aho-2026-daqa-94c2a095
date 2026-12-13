import Constants from "expo-constants";
import { socialQaEndpoint } from "./social-qa-config.cjs";
import { PRODUCTION_API_URL } from "./app-content-contract";

const extra = Constants.expoConfig?.extra as { apiUrl?: string; mapsProxyUrl?: string; buildVariant?: string } | undefined;
function trustedUrl(value: string | undefined, fallback: string, hosts: string[]) {
  try {
    const url = new URL(value ?? fallback);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && hosts.includes(url.hostname) ? url.href.replace(/\/$/, "") : fallback;
  } catch { return fallback; }
}
const socialQa = extra?.buildVariant === "social-qa";
export const OFFICIAL_API_URL = socialQa ? socialQaEndpoint(extra?.apiUrl, "/api") : trustedUrl(extra?.apiUrl, PRODUCTION_API_URL, ["www.aho-eg.com", "aho-eg.com"]);
export const PARTNER_REQUEST_URL = `${OFFICIAL_API_URL}/public/partner`;
export const WEB_BRIDGE_URL = socialQa ? socialQaEndpoint(extra?.mapsProxyUrl, "/") : trustedUrl(extra?.mapsProxyUrl, "https://aho-server.online", ["aho-server.online", "aho-2026-daqa.lovable.app"]);