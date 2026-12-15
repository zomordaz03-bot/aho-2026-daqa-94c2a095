<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Mobile app (mobile/) rules
- Both address forms use shared/address-write for PUT updates; the official backend rejects PATCH with 405, while default selection uses POST /default.
- Web and native typography use identical static Cairo faces (400/500/600/700/800/900), CDN pointers on web and bundled fonts on native; load native faces before first render and use them in Paper/navigation and the text adapter while preserving icon/custom fonts, so platform defaults and synthetic weights cannot drift.
- Home tab presses replace filters with shared mainHomeSearch defaults on both clients; native listeners reset the mounted Home list even when that tab is already focused.
- CI rules live in scripts/AGENTS.md.
- More mobile rules live in mobile/AGENTS.md.
- Customer store-share HTTPS hosts must match native Android intent filters and iOS Associated Domains, including www; OS association files and signing identities remain the official host owner's release responsibility.
- Image URL quality upgrades use image-quality only for known CDN contracts; signed/backend URLs remain intact to avoid breaking access.
- Maps use the built-in `TileMap` (raster tiles via the web maps proxy), never `react-native-maps` — the native SDK crashes Android without a Google Maps key.
- Icons import `MaterialCommunityIcons` from `@/components/Icon`, not `@expo/vector-icons` — it falls back to the natively embedded font so icons never render blank.
- Online order payments go through the website's `/api/payments/easykash` with the user's bearer token; the order is created with the same `paymentRef` first.
- Checkout quote is requested without the tip; `checkoutTotal()` adds the tip exactly once.
- Notification taps are de-duplicated across launches and queued routes expire; unknown payloads open home, never the inbox.
- Mobile self-pickup mirrors the website: `fulfillment: "pickup"` is sent on quote and order, and `checkoutTotal({ pickup: true })` drops delivery fee and tip; pickup code/ready time live in `mobile/src/lib/fulfillment.ts` — keeps both apps charging the same.
- Mobile AHO Pay top-up uses the website's EasyKash endpoint with `purpose: "wallet_topup"` and polls status — one payment gateway for web and app.
- Mobile area list comes from `zonesRepo.list()`, which flattens the server's governorate groups (`mobile/src/lib/zones.ts`) — never read `/customer/zones` items as areas directly.
- Address selectors on web and mobile derive governorates only from server-listed service zones; local geographic catalogues supply metadata, never selectable fallback areas, so opening a region needs no app code change.
- Mobile delivery coverage uses exact dashboard-supplied zone polygons or explicit zone radii, never nearest-centre guesses or hub-wide radii; refresh availability before saving and fail closed without geometry. The main backend must enforce the same check on quote/order creation.
- Mobile address create/edit is the full-screen `address-form` route, not a dialog; new addresses start from the auto-detected location (`mobile/src/lib/geo.ts`, detected once on app open) — dialogs with the map crashed on some phones.
- Mobile cart holds one basket per store (`cart.v3`); `useCart()` is the basket open for checkout and each store is ordered separately with its own delivery fee — this is the multi-store service.
- Mobile basket header and empty state are shared focused components; product basket persistence is synchronous and restoration strips prescription photos for privacy.
- Mobile sessions renew through single-flight refresh on foreground/resume/reconnect; clear and route to login only after refresh rejection plus a definitive auth/me rejection, never on transient failures. Late refresh responses must not revive logout or overwrite another account; pending registration tokens survive process restarts.
- Protected mobile requests renew expired saved credentials before sending; registration requests an official code before account creation and keeps retry drafts in SecureStore.

## Prescription order attachment
- Grocery store routes delegate catalogue presentation to platform-specific shared MarketCatalogue components selected by store type, so new grocery stores inherit the same layout without per-store changes; keep server products/prices and existing cart/options as the source of truth.
- Customer password login uses the shared login-identifier gate and platform-specific helpers; keep email/phone parsing and body shape shared and test both entry points so login never requests OTP.
- Pharmacy photos remain memory-only in store baskets; upload through the website manual `/api/prescription` bridge to the main backend `/customer/prescriptions`, then send `prescriptionId` during order creation. Never fall back to AI or support email, or confirm success when upload fails; this preserves human review and pharmacy ownership.

## Legal documents
- Customer web API bridges share the upstream constant in `src/lib/backend-config.ts`; one destination prevents partial migrations from breaking authenticated services.
- Raw /api/proxy/* requests enter the shared proxy handler before framework body parsing; buffer finite upstream bodies with a deadline and no-store to prevent cancelled GET streams becoming unhandled 500s.
- Outer server and middleware error boundaries use the shared API JSON response helper; framework-level connection cancellations must not become HTML error pages or authentication failures.
- Web email password recovery uses the official backend's forgot-password/reset-password code contract through the same-origin proxy, without saved-session headers; the external backend owns OTP issuance, expiry, mail delivery and password mutation.
- Project-local transactional email uses the linked Resend connector gateway with server-only credentials and a verified-domain sender; the customer app's official external backend owns its own OTP verification and mail setup, so never replace that authentication with local email_otps.
- Legal pages (terms/privacy/support) are published once on the official site and every entry point links there through the shared modules `src/lib/legal.ts` and `mobile/src/lib/legal.ts`; never hardcode a legal URL in a screen — legal copy is edited on the official site and a second in-app draft silently drifts out of date.

- Customer push uses direct FCM device tokens (`getDevicePushTokenAsync`, sent with `provider: "fcm"`); backend sends via firebase-admin, no Expo push relay — avoids uploading FCM keys to Expo.
- The public website is closed to customers: `src/lib/web-gate.ts` (request middleware in `src/start.ts`) serves an install-the-app page for every page route outside the editor preview and the staff `/admin` dashboard, keeps `/api/*` open for the mobile apps, and turns `/payment-result` into a return-to-app page — customers must only ever see the mobile app.
- Customer mobile home content reads the official backend's anonymous `/customer/app-content` contract through `app-content-contract.ts`, not this site's independent Cloud content table; normalize public piaster/image fields, keep fallbacks, and treat CMS deals as store links rather than cart product IDs. Root launch ads are gated after the video once per cold opening so deep links and session state remain independent.
- Mobile UI copy is written in Arabic and translated live by `mobile/src/lib/translate-core.ts` (exact dictionary, `{n}` templates, then word runs, digits and currency); new Arabic text must get an entry in `mobile/src/lib/en-dict.ts`/`mobile/src/lib/en-templates.ts` — `mobile/test/english-only.test.ts` fails otherwise, so English mode never shows Arabic.
- Inner mobile screens share BrandAppbar (blue + yellow underline) so top bars stay uniform.
- Web PageHeader exposes an opt-in branded variant so tab header styling does not recolour unrelated inner screens; native tab headers reuse the existing brand palette.

- Customer confirmation dialogs share native AppDialog/ConfirmDialog and web Dialog/AlertDialog framing with bounded scrolling, RTL and theme colours; Paper roundness is a scale factor, not a pixel radius, to prevent pill-shaped confirmations.
- Map tiles use linked Mapbox gateway Arabic raster styles at 256 logical pixels/@2x, style-versioned authenticated private week-long HTTP caching and native memory-disk images; prefetch only one surrounding ring with bounded concurrency, never OSM fallback, to preserve detail without duplicated downloads or public credential-backed access.
- Address autocomplete shares a cancellable memory-only search hook; authenticated Mapbox search never grants delivery coverage, because only official zones authorise delivery.
- App download and invite links come from shared/app-download.ts so every share uses the same official store listing.

- Customer OTA uses EAS fingerprint runtimes and separate preview/testflight/production channels; publish from the binary's exact dependency tree. Local Gradle builds must resolve `file:fingerprint` and embed channel request headers, since prebuild alone leaves OTA incomplete.
- Store launch promotions use the shared two-day Cairo-calendar selector and actual server store artwork/name/logo; no recurring server job or fabricated offers are needed.
- Native receipt exports copy the generated PDF to a sanitized order-based basename before sharing, so receiving apps never display a print-engine UUID.

- Map styles live in shared/map-config; server-only MAPBOX_STYLE_STREETS/DARK overrides and MAPBOX_STYLE_VERSION drive public no-store config, refreshed by clients on map open/resume and every minute; only versioned tile URLs enter private caches, and provider errors stay in redacted server logs.

- Profile and checkout share account-scoped phone status and memory-only WhatsApp challenges; only explicit server verification shows a verified badge, never checkout exemption, and the official backend owns order eligibility. Unsupported checkout status preserves pre-deployment behaviour.

- Product additions never navigate automatically; basket back targets its active store on web and native (including Android hardware back), because tab history can otherwise send shoppers home.
- Directions: Google Routes (server-only key) first, then Mapbox; never the public OSRM demo server. No app rebuild needed.
- Forgot password accepts email (code by email) or Egyptian mobile (code on WhatsApp) through shared/password-reset on both web and native; same /auth/forgot-password and /auth/reset-password endpoints, mobile body adds channel "whatsapp".
