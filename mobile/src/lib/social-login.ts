/**
 * Native Google / Apple sign-in for the customer app.
 *
 * Google uses the official native SDK (account picker from the phone itself, no
 * web page); Apple uses the system sheet. Both return a one-time proof that the
 * official AHO backend verifies at `/auth/oauth/:provider` (U74) before it
 * issues the usual AHO session. No provider secret ever ships in the app.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleSignin, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";
import { ApiError, api, auth } from "./api";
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

/** The customer closed the Google/Apple sheet — not an error to show. */
export class SocialCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "SocialCancelled";
  }
}

export function socialConfig(): SocialConfig {
  return readSocialConfig(Constants.expoConfig?.extra as Record<string, unknown> | undefined);
}

export async function socialProviders(): Promise<SocialProvider[]> {
  const config = socialConfig();
  if (!config.enabled) return [];
  const appleSupported = Platform.OS === "ios" ? await AppleAuthentication.isAvailableAsync().catch(() => false) : false;
  return availableProviders(Platform.OS, config, appleSupported);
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

async function appleCredential(): Promise<OAuthPayload> {
  // The raw nonce goes to our server; Apple signs its SHA-256 into the token.
  const nonce = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("");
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

/** Runs the provider sheet, exchanges the proof with AHO, and stores the session. */
export async function socialLogin(provider: SocialProvider): Promise<{ needsPhone: boolean; isNewUser: boolean }> {
  const config = socialConfig();
  const payload: OAuthPayload = provider === "google" ? { idToken: await googleIdToken(config) } : await appleCredential();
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
  return { needsPhone: session.needsPhone, isNewUser: session.isNewUser };
}
