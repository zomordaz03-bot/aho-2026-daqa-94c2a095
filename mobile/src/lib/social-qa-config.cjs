// Pure shared validation for build-time config and the Expo app at runtime.
const PRODUCTION_HOSTS = new Set(["aho-eg.com", "www.aho-eg.com", "aho-server.online", "www.aho-server.online", "aho-2026-daqa.lovable.app"]);
function socialQaEndpoint(value, basePath) {
  if (typeof value !== "string" || !value.trim()) throw Error("Missing social QA endpoint");
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      url.search || url.hash || url.hostname !== host || PRODUCTION_HOSTS.has(host) ||
      path !== basePath) throw Error("Social QA requires a separate HTTPS endpoint");
  return url.origin + (basePath === "/api" ? basePath : "");
}

module.exports = { socialQaEndpoint };
