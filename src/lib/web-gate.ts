// Customers use the mobile app only: the public website pages are replaced by an
// "install the app" page. Server endpoints (/api/*) and the editor preview stay open.
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.mohamedessa.aho";

export type GateDecision = "pass" | "install" | "return-to-app";

export function gateDecision(url: URL): GateDecision {
  const host = url.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host.startsWith("id-preview--") || host.endsWith(".lovableproject.com")) return "pass";
  const p = url.pathname;
  if (p.startsWith("/api/") || p === "/api") return "pass";
  // Staff content dashboard (admin-role protected) stays reachable.
  if (p === "/admin" || p.startsWith("/admin/")) return "pass";
  // static build assets / files
  if (p.startsWith("/assets/") || p.startsWith("/_build/") || /\.[a-z0-9]{2,5}$/i.test(p)) return "pass";
  if (p === "/payment-result") return "return-to-app";
  return "install";
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderGatePage(kind: "install" | "return-to-app", url: URL): string {
  const deep = kind === "return-to-app" ? "aho://" : "aho://";
  const title = kind === "return-to-app" ? "راجع حالة الدفع في تطبيق أهوه" : "أهوه متاح على تطبيق الموبايل فقط";
  const body =
    kind === "return-to-app"
      ? "اضغط الزر علشان ترجع للتطبيق وتشوف حالة الدفع."
      : "حمّل تطبيق أهوه من Google Play واطلب كل احتياجاتك من مكان واحد.";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>AHO</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#F5F7FB;color:#0F172A}main{max-width:380px;padding:32px 24px;text-align:center}h1{font-size:22px;margin:0 0 12px;color:#1D4ED8}p{color:#475569;line-height:1.7}a{display:block;margin-top:14px;padding:14px;border-radius:14px;font-weight:700;text-decoration:none}.p{background:#1D4ED8;color:#fff}.s{border:1px solid #CBD5E1;color:#1D4ED8}</style></head>
<body><main><h1>${title}</h1><p>${body}</p><a class="p" href="${deep}">افتح التطبيق</a><a class="s" href="${PLAY_STORE_URL}">حمّل من Google Play</a></main>
${kind === "return-to-app" ? `<script>location.href=${JSON.stringify(deep)}</script>` : ""}</body></html>`;
}
