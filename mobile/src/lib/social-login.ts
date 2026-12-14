/**
 * Native Google / Apple sign-in for the customer app.
 *
 * Google uses the official native SDK (account picker from the phone itself, no
 * web page); Apple uses the system sheet on iPhone and Apple's own web sign-in
 * on Android (U78). Every path returns a one-time proof that the official AHO
 * backend verifies at `/auth/oauth/:provider` before it issues the usual AHO
 * session. No provider secret ever ships in the app.
 */
import { Linking, Platform } from "react-native";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleSignin, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";
import { ApiError, api, auth } from "./api";
import { getJSON, remove, setJSON } from "./storage";
import {
  appleFullName,
  availableProviders,
  oauthErrorMessage,
  oauthRequestBody,
  parseOAuthResponse,
  readSocialConfig,
  type OAuthPayload,
  type SocialConfig,
  type SocialProvider,
} from "./social-auth";
import {
  APPLE_WEB_SERVICES_ID,
  appleAuthorizeUrl,
  appleWebEnabled,
  matchPending,
  readAppReturn,
  type ApplePending,
} from "../../../shared/apple-web-auth";

/** The customer closed the Google/Apple sheet — not an error to show. */
export class SocialCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "SocialCancelled";
  }
}

/** Android Apple sign-in continues in the browser and comes back to app/apple-auth. */
export class SocialContinuesInBrowser extends Error {
  constructor() {
    super("browser");
    this.name = "SocialContinuesInBrowser";
  }
}

export type SocialResult = { needsPhone: boolean; isNewUser: boolean; needsPassword: boolean };

const APPLE_PENDING_KEY = "auth.applePending.v1";

export function socialConfig(): SocialConfig {
  return readSocialConfig(Constants.expoConfig?.extra as Record<string, unknown> | undefined);
}

export async function socialProviders(): Promise<SocialProvider[]> {
  const config = socialConfig();
  if (!config.enabled) return [];
  const appleSupported = Platform.OS === "ios" ? await AppleAuthentication.isAvailableAsync().catch(() => false) : false;
  return availableProviders(Platform.OS, config, appleSupported, appleWebEnabled());
}

let googleConfigured = false;

async function googleIdToken(config: SocialConfig): Promise<string> {
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: config.googleWebClientId,
      iosClientId: Platform.OS === "ios" ? config.googleIosClientId : undefined,
      offlineAccess: false,
      scopes: ["profile", "email"],
    });
    googleConfigured = true;
  }
  try {
    if (Platform.OS === "android") await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = (await GoogleSignin.signIn()) as { type?: string; data?: { idToken?: string | null }; idToken?: string | null };
    if (res?.type === "cancelled") throw new SocialCancelled();
    const idToken = res?.data?.idToken ?? res?.idToken;
    if (!idToken) throw new Error("تعذر الدخول بجوجل. حاول تاني.");
    return idToken;
  } catch (e) {
    if (e instanceof SocialCancelled) throw e;
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) throw new SocialCancelled();
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error("خدمات جوجل مش متاحة على الجهاز ده.");
    }
    throw new Error("تعذر الدخول بجوجل. حاول تاني.");
  } finally {
    // Keep no Google session in the app: the next tap shows the account picker again.
    GoogleSignin.signOut().catch(() => {});
  }
}

const randomHex = (bytes: number) => Array.from(Crypto.getRandomBytes(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

async function appleCredential(): Promise<OAuthPayload> {
  // The raw nonce goes to our server; Apple signs its SHA-256 into the token.
  const nonce = randomHex(32);
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
    if (!credential.identityToken) throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
    return {
      identityToken: credential.identityToken,
      authorizationCode: credential.authorizationCode ?? undefined,
      nonce,
      fullName: appleFullName(credential.fullName?.givenName, credential.fullName?.familyName),
    };
  } catch (e) {
    if ((e as { code?: string })?.code === "ERR_REQUEST_CANCELED") throw new SocialCancelled();
    throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
  }
}

/** Android: opens Apple's sign-in page; the result comes back to app/apple-auth. */
async function startAppleWeb(): Promise<never> {
  if (!appleWebEnabled()) throw new Error("الدخول بالطريقة دي لسه مش متاح. ادخل بالإيميل وكلمة المرور.");
  const nonce = randomHex(32);
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  const pending: ApplePending = { state: `app.${randomHex(24)}`, nonce, at: Date.now() };
  setJSON(APPLE_PENDING_KEY, pending);
  try {
    await Linking.openURL(appleAuthorizeUrl({ servicesId: APPLE_WEB_SERVICES_ID, state: pending.state, hashedNonce }));
  } catch {
    remove(APPLE_PENDING_KEY);
    throw new Error("تعذر فتح صفحة Apple. حاول تاني.");
  }
  throw new SocialContinuesInBrowser();
}

/** Sends the provider's proof to AHO and stores the session. */
async function exchange(provider: SocialProvider, payload: OAuthPayload): Promise<SocialResult> {
  let res: unknown;
  try {
    res = await api(`/auth/oauth/${provider}`, {
      method: "POST",
      authenticated: false,
      retry: false,
      body: JSON.stringify(oauthRequestBody(payload)),
    });
  } catch (e) {
    if (e instanceof ApiError) throw new Error(oauthErrorMessage(provider, e.reason, e.status, e.message));
    throw e;
  }
  const session = parseOAuthResponse(res);
  if (!session) throw new Error("السيرفر مرجّعش بيانات الدخول — حاول تاني");
  auth.set(session.tokens, session.userId);
  return { needsPhone: session.needsPhone, isNewUser: session.isNewUser, needsPassword: session.needsPassword };
}

/** Runs the provider sheet, exchanges the proof with AHO, and stores the session. */
export async function socialLogin(provider: SocialProvider): Promise<SocialResult> {
  if (provider === "apple" && Platform.OS === "android") return startAppleWeb();
  const config = socialConfig();
  const payload: OAuthPayload = provider === "google" ? { idToken: await googleIdToken(config) } : await appleCredential();
  return exchange(provider, payload);
}

/**
 * Called by app/apple-auth when Apple's page hands the result back. The token is
 * used once, only with the pending sign-in this phone started in the last 10 minutes.
 */
export async function completeAppleWebReturn(params: Record<string, unknown>): Promise<SocialResult> {
  const result = readAppReturn(params);
  const pending = getJSON<ApplePending>(APPLE_PENDING_KEY);
  if (!result.ok) {
    if (result.state && pending?.state === result.state) remove(APPLE_PENDING_KEY);
    if (result.error === "cancelled") throw new SocialCancelled();
    throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
  }
  const nonce = matchPending(pending, result);
  remove(APPLE_PENDING_KEY);
  if (!nonce) throw new Error("انتهت محاولة الدخول بـ Apple. ابدأ من جديد.");
  return exchange("apple", { identityToken: result.idToken, nonce, fullName: result.name, flow: "web" });
}
