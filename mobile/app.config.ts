import type { ExpoConfig } from "expo/config";

import base from "./app.json";
import { socialQaEndpoint } from "./src/lib/social-qa-config.cjs";

/**
 * Runtime configuration for the AHO native app.
 * Environment-specific values are injected at build time so the same source
 * tree ships to staging and production without edits (see .env.example).
 */
const socialQa = process.env.AHO_BUILD_VARIANT === "social-qa";
if (process.env.EAS_BUILD_PROFILE === "social-qa" && !socialQa) throw Error("Missing social QA build variant");
const API_URL = socialQa
  ? socialQaEndpoint(process.env.AHO_SOCIAL_QA_API_URL, "/api")
  : process.env.AHO_API_URL ?? base.expo.extra.apiUrl;
const EAS_PROJECT_ID = socialQa ? (process.env.AHO_SOCIAL_QA_EAS_PROJECT_ID ?? "") :
  process.env.EAS_PROJECT_ID ?? base.expo.extra.eas.projectId;
if (socialQa && (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(EAS_PROJECT_ID) ||
    EAS_PROJECT_ID.toLowerCase() === base.expo.extra.eas.projectId.toLowerCase())) throw Error("A dedicated Expo QA project ID is required");
const GOOGLE_MAPS_ANDROID_KEY = socialQa ? "" :
  process.env.GOOGLE_MAPS_ANDROID_KEY ?? base.expo.android.config.googleMaps.apiKey;
const GOOGLE_MAPS_IOS_KEY = socialQa ? "" : process.env.GOOGLE_MAPS_IOS_KEY ?? "";
const MAPS_PROXY_URL = socialQa
  ? socialQaEndpoint(process.env.AHO_SOCIAL_QA_BRIDGE_URL, "/")
  : process.env.AHO_MAPS_PROXY_URL ?? "https://aho-server.online";

/**
 * Google / Apple sign-in (U74). Client IDs are public identifiers from AHO's own
 * Google Cloud project — never a client secret. The buttons stay hidden until
 * AHO_SOCIAL_AUTH=on, which is set only once `/auth/oauth/:provider` is live.
 */
const GOOGLE_WEB_CLIENT_ID = ((socialQa ? process.env.AHO_SOCIAL_QA_GOOGLE_WEB_CLIENT_ID : process.env.GOOGLE_WEB_CLIENT_ID) ?? "").trim();
const GOOGLE_IOS_CLIENT_ID = ((socialQa ? process.env.AHO_SOCIAL_QA_GOOGLE_IOS_CLIENT_ID : process.env.GOOGLE_IOS_CLIENT_ID) ?? "").trim();
const SOCIAL_AUTH = socialQa || process.env.AHO_SOCIAL_AUTH === "on";
const GOOGLE_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const GOOGLE_IOS_URL_SCHEME = GOOGLE_ID.test(GOOGLE_IOS_CLIENT_ID)
  ? `com.googleusercontent.apps.${GOOGLE_IOS_CLIENT_ID.replace(/\.apps\.googleusercontent\.com$/, "")}`
  : null;

if (socialQa && (!GOOGLE_ID.test(GOOGLE_WEB_CLIENT_ID) || !GOOGLE_ID.test(GOOGLE_IOS_CLIENT_ID))) {
  throw Error("Both dedicated Google QA OAuth client IDs are required");
}

const socialPlugins: NonNullable<ExpoConfig["plugins"]> = SOCIAL_AUTH
  ? [
      "expo-apple-authentication",
      ...(GOOGLE_IOS_URL_SCHEME
        ? [["@react-native-google-signin/google-signin", { iosUrlScheme: GOOGLE_IOS_URL_SCHEME }] as [string, unknown]]
        : []),
    ]
  : [];

const config: ExpoConfig = {
  ...(base.expo as unknown as ExpoConfig),
  ...(socialQa ? {
    name: "AHO Social QA", slug: "aho-social-qa", scheme: "aho-social-qa",
    updates: { enabled: false },
  } : {}),
  android: {
    ...(base.expo.android as object),
    ...(socialQa ? { package: "com.mohamedessa.aho.socialqa", googleServicesFile: undefined, intentFilters: [] } : {}),
    config: { googleMaps: { apiKey: GOOGLE_MAPS_ANDROID_KEY } },
  },
  ios: {
    ...(base.expo.ios as object),
    ...(socialQa ? { bundleIdentifier: "com.aho.mohamedessa.socialqa", associatedDomains: [] } : {}),
    // Adds the Sign in with Apple entitlement; EAS syncs the capability on build.
    usesAppleSignIn: SOCIAL_AUTH,
    config: {
      usesNonExemptEncryption: false,
      googleMapsApiKey: GOOGLE_MAPS_IOS_KEY || undefined,
    },
  },
  plugins: [...((base.expo.plugins ?? []) as NonNullable<ExpoConfig["plugins"]>), ...socialPlugins],
  extra: {
    ...base.expo.extra,
    ...(socialQa ? { buildVariant: "social-qa" } : {}),
    apiUrl: API_URL,
    mapsProxyUrl: MAPS_PROXY_URL,
    eas: { projectId: EAS_PROJECT_ID },
    socialAuth: SOCIAL_AUTH ? "on" : "off",
    googleWebClientId: GOOGLE_WEB_CLIENT_ID,
    googleIosClientId: GOOGLE_IOS_CLIENT_ID,
  },
};

export default config;
