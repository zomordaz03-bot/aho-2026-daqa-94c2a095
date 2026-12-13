/** Run with bun --no-env-file qa/social-login-lab.ts. No network or real logins. */
import { availableProviders, oauthErrorMessage, oauthRequestBody, parseOAuthResponse, readSocialConfig, type SocialProvider } from "../mobile/src/lib/social-auth";
import { readFileSync } from "node:fs";

const config = readSocialConfig({
  socialAuth: "on", googleWebClientId: "123456789012-fakeweb.apps.googleusercontent.com",
  googleIosClientId: "123456789012-fakeios.apps.googleusercontent.com",
});
const fixtureAccounts = new Map<string, string>();
const rows: { platform: string; provider: string; scenario: string; result: string }[] = [];
const check = (value: unknown, label: string) => { if (!value) throw Error(label); };
const push = (platform: string, provider: string, scenario: string, result = "PASS — simulated") =>
  rows.push({ platform, provider, scenario, result });

function fixtureReply(provider: SocialProvider, proof: ReturnType<typeof oauthRequestBody>, needsPhone: boolean, sandbox = "default") {
  const accepted = proof.app === "customer" && proof.client === "mobile" &&
    (provider === "google" ? ("idToken" in proof && proof.idToken === "local-google-proof") :
      ("identityToken" in proof && proof.identityToken === "local-apple-proof" && proof.nonce === "local-nonce"));
  if (!accepted) return { code: 401, reason: "OAUTH_TOKEN_INVALID" };
  const key = `${sandbox}:${provider}`;
  const existing = fixtureAccounts.get(key);
  const id = existing ?? `local-user-${fixtureAccounts.size + 1}`;
  fixtureAccounts.set(key, id);
  return { code: 200, data: {
    tokens: { accessToken: "local-test-session", refreshToken: "local-test-refresh" },
    user: { id, phone: needsPhone ? null : "fixture-only" },
    needsPhone, isNewUser: !existing,
  } };
}

const webLogin = readFileSync(new URL("../src/routes/login.tsx", import.meta.url), "utf8");
check(!/SocialLoginButtons|auth\/oauth|google\.accounts|signInWithApple|signInWithGoogle|accounts\.google\.com/i.test(webLogin), "Web provider wiring changed; review explicitly");
for (const provider of ["google", "apple"] as const) push("web", provider, "Current login route", "NOT IMPLEMENTED in the checked web route");
for (const platform of ["android", "ios"] as const) {
  const offered = availableProviders(platform, config, platform === "ios");
  for (const provider of ["google", "apple"] as const) {
    if (!offered.includes(provider)) {
      push(platform, provider, "Current app configuration", "NOT OFFERED by this app");
      continue;
    }
    const good = oauthRequestBody(provider === "apple"
      ? { identityToken: "local-apple-proof", authorizationCode: "local-code", nonce: "local-nonce" }
      : { idToken: "local-google-proof" });
    const r = fixtureReply(provider, good, false, platform);
    const s = parseOAuthResponse(r.data);
    check(r.code === 200 && s?.userId && s.isNewUser && s.needsPhone === false, "No test session");
    push(platform, provider, "First sign-in creates a synthetic customer account");
    const repeat = parseOAuthResponse(fixtureReply(provider, good, false, platform).data);
    check(repeat?.userId === s?.userId && !repeat?.isNewUser, "Repeat should not create another account");
    push(platform, provider, "Repeat sign-in reuses the original synthetic account");
    const missing = parseOAuthResponse(fixtureReply(provider, good, true).data);
    check(missing?.needsPhone === true, "Missing phone must route to phone completion");
    push(platform, provider, "New / no-phone account requests phone");
    const bad = oauthRequestBody(provider === "apple"
      ? { identityToken: "wrong", nonce: "wrong" } : { idToken: "wrong" });
    const reject = fixtureReply(provider, bad, false);
    check(reject.code === 401 && parseOAuthResponse(reject.data) === null, "Invalid fixture accepted");
    check(oauthErrorMessage(provider, reject.reason, 401).includes("تعذر التأكد"), "Missing rejection guidance");
    push(platform, provider, "Invalid proof never receives a session");
    const missingEndpoint = oauthErrorMessage(provider, undefined, 501);
    check(missingEndpoint.includes("لسه مش متاح"), "Missing fallback message");
    push(platform, provider, "Unavailable backend offers password fallback");
  }
}
if (process.argv.includes("--json")) console.log(JSON.stringify({ mode: "offline simulated provider, no network", rows }, null, 2));
else console.table(rows);
