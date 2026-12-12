# Google & Apple sign-in (customer app)

Native "Continue with Google" (Android + iPhone) and "Sign in with Apple" (iPhone only), using **AHO's own** Google Cloud project and Apple Developer account. The app never holds a provider secret: it sends the provider's one-time proof to the official backend, which verifies it and returns the normal AHO session. Backend contract: **U74** in `AHO-Backend-Unified-Requirements v6`.

## Off by default
The buttons are hidden unless the build sets `AHO_SOCIAL_AUTH=on`. Turn it on only after `POST /auth/oauth/google` and `POST /auth/oauth/apple` are live on `https://www.aho-eg.com/api`.

## Build-time settings (EAS environment variables, not secrets)
| Name | Value |
|---|---|
| `AHO_SOCIAL_AUTH` | `on` to show the buttons |
| `GOOGLE_WEB_CLIENT_ID` | Google Cloud **Web application** client ID (`…apps.googleusercontent.com`) — the backend verifies tokens against the same ID |
| `GOOGLE_IOS_CLIENT_ID` | Google Cloud **iOS** client ID for bundle `com.aho.mohamedessa` |

Android needs no ID in the app: Google matches the package `com.mohamedessa.aho` + the signing SHA-1 registered in Google Cloud (Play app-signing key **and** the EAS keystore used for test APKs).

Apple: enable **Sign In with Apple** on the App ID `com.aho.mohamedessa`. `usesAppleSignIn` adds the entitlement; EAS syncs the capability during the iOS build.

## Before the first build after merging
1. Run `bun install` inside `mobile/` so `bun.lock` includes `@react-native-google-signin/google-signin` and `expo-apple-authentication`, and commit the lockfile.
2. Run `bun test` inside `mobile/`.
3. New native modules change the runtime fingerprint: ship as a **new store build**, not an OTA update.

## Flow
Login screen → Google/Apple sheet → `POST /auth/oauth/:provider` → session saved like `/auth/login` → if the account has no phone, `app/complete-phone.tsx` asks for it once (`PATCH /auth/me { phone }`).
