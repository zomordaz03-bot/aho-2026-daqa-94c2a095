import type { ExpoConfig } from "expo/config";

import base from "./app.json";

/**
 * Runtime configuration for the AHO native app.
 * Environment-specific values are injected at build time so the same source
 * tree ships to staging and production without edits (see .env.example).
 */
const API_URL = process.env.AHO_API_URL ?? base.expo.extra.apiUrl;
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? base.expo.extra.eas.projectId;
const GOOGLE_MAPS_ANDROID_KEY =
  process.env.GOOGLE_MAPS_ANDROID_KEY ?? base.expo.android.config.googleMaps.apiKey;
const GOOGLE_MAPS_IOS_KEY = process.env.GOOGLE_MAPS_IOS_KEY ?? "";
// Mapbox tiles/routing are proxied by the AHO web backend so no map token ships in the app.
const MAPS_PROXY_URL = process.env.AHO_MAPS_PROXY_URL ?? "https://aho-server.online";

/**
 * Google / Apple sign-in (U74). Client IDs are public identifiers from AHO's own
 * Google Cloud project — never a client secret. The buttons stay hidden until
 * AHO_SOCIAL_AUTH=on, which is set only once `/auth/oauth/:provider` is live.
 */
const GOOGLE_WEB_CLIENT_ID = (process.env.GOOGLE_WEB_CLIENT_ID ?? "").trim();
const GOOGLE_IOS_CLIENT_ID = (process.env.GOOGLE_IOS_CLIENT_ID ?? "").trim();
const SOCIAL_AUTH = process.env.AHO_SOCIAL_AUTH === "on";
const GOOGLE_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const GOOGLE_IOS_URL_SCHEME = GOOGLE_ID.test(GOOGLE_IOS_CLIENT_ID)
  ? `com.googleusercontent.apps.${GOOGLE_IOS_CLIENT_ID.replace(/\.apps\.googleusercontent\.com$/, "")}`
  : null;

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
  android: {
    ...(base.expo.android as object),
    config: { googleMaps: { apiKey: GOOGLE_MAPS_ANDROID_KEY } },
  },
  ios: {
    ...(base.expo.ios as object),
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
    apiUrl: API_URL,
    mapsProxyUrl: MAPS_PROXY_URL,
    eas: { projectId: EAS_PROJECT_ID },
    socialAuth: SOCIAL_AUTH ? "on" : "off",
    googleWebClientId: GOOGLE_WEB_CLIENT_ID,
    googleIosClientId: GOOGLE_IOS_CLIENT_ID,
  },
};

export default config;
