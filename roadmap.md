## Preview social sign-in (15 December 2026)
- [x] Show Google and Apple buttons on the preview login screen, explicitly labelled as presentation-only; preserve official AHO accounts and native sign-in.
- [ ] Actual browser sign-in awaits the owner's choice and verified Google web origins / Apple Services ID and return URL. No Cloud Auth provider changes.

## Test APK 2.2.12 (15 December 2026)
- [x] Clean temporary staging build from current source; mobile tests 340/340 pass. Fixed the AppSnackbar self-import that stopped the release JS bundle.
- [x] Signed with the original AHO upload key (SHA-1 17:0A:A6:59:F8:D3:A4:C5:8B:32:38:DC:B1:91:5E:F3:4D:EB:58:8C), package com.mohamedessa.aho, versionName 2.2.12 / versionCode 36. zipalign, signature, APK integrity and both 64-bit ABIs verified; native library alignment matches the previously delivered test APKs.
- [ ] Google/Apple sign-in buttons are not enabled in this build. Physical Android install and acceptance (WhatsApp phone verification, password recovery, bottom bar, safe areas) await the owner's device; no OTA, store bundle or publication in this task.

## Arabic native text shaping (13 December 2026)
- [x] Review LocationPicker/Paper button, shared Text/TextInput adapter, theme/navigation/font loading, design tokens, native icon renderer, and web font declarations. All six Cairo files contain Arabic GSUB data; no font asset/colour/size/flow change.
- [x] Remove explicit numeric tracking from Arabic native text after flattening styles; preserve static weights, nested labels, input values/placeholders and intentional Latin/OTP/icon spacing.
- [x] Mobile 326/326 and web 160/160 pass. Actual shared adapter tests cover nested Arabic, Text/Input values/placeholders, zero/positive tracking, static weights and unchanged icons/OTP. HarfBuzz shapes four Arabic phrases with all six bundled faces and no missing glyphs; preview confirms all six web faces/input Cairo loading.
- [ ] Native iPhone/Android visual confirmation and installed-client rollout require an updated app/device; no native rendering, OTA, binary or publication claimed. Font-load failure handling and PDF export are separate paths and unchanged.

## Basket addition and return (13 December 2026)
- [x] Keep native quick/options and web quick additions in the store; preserve explicit basket/checkout controls and existing cart writes.
- [x] Read other entry points: native/web product details, market/kiosk delegation, native flash-sale add, web deal store links, prescription attachment/explicit continue, native reorder explicit basket action, both group checkout actions and both checkout headers. Fixed native product-detail replace; explicit reorder/group/continue actions remain intentional. Navigation is client-owned; no settlement rows, jobs or server/cart writes changed.
- [x] Basket arrow returns to its active store on both clients; Android hardware back shares the native policy.
- [x] Native 321/321 and web 160/160 pass (actual add callbacks and basket/checkout back policy). Isolated preview passes add-without-navigation, explicit basket opening, store return with retained product and direct basket return; no real customer writes.
- [ ] Updated installed Android/iPhone release and physical device acceptance await OTA/new binary; no publication or version change in this request.

## New-account address and location (13 December 2026)
- [x] Remove first-governorate/nearest-area guesses; clear wrong areas on GPS/search, preserve reverse-geocoded native governorate, require a real pin and fresh server geometry before web saves. New web address labels start blank; no auto-save added.
- [x] Isolated preview with an empty new-account address book: Cairo GPS leaves area blank and blocks save; Gamalia GPS selects its official area. No address writes. Final mobile 317/317 and web 159/159 pass, including registration no-address assertion; edited native screens pass syntax bundling and preview build OK.
- [x] Reviewed general mobile/web registration paths: neither creates an address. Owner reports every new account is affected, not one named account; registration regression asserts no address request/body.
- [ ] A real official-backend new-account response is still needed to establish why a saved Home row appears; no account/OTP creation or address deletion performed. Backend owner can verify registration defaults and address-list rows. Native GPS/device checks and installed-client rollout require an updated app.

## Cross-platform visual identity (13 December 2026)
- [x] Match Cairo faces/weights across web and native sources, including inputs and navigation fonts; preserve icons and behaviour. Web now serves the same six static faces bundled on native; align web bottom-bar height, Home outline and caption size with the current native shared layout.
- [x] Mobile 315/315 and web 157/157 pass. Preview loads all six weights; input/button/title typography and Arabic/English directions pass. Home navigation checks pass at 390/1280px.
- [x] Compare core identity with Android 2.2.12 APK: the same bundled Cairo 400/600/700/800 files are present byte-for-byte; retain current centred Home and newer button/direction fixes rather than reverting application logic.
- [ ] Pixel-level whole-screen parity on installed Android/iPhone awaits device rendering of an updated test binary/compatible OTA and reference screenshots; no native binary or OTA is published in this task.

## Profile phone verification and workspace reconnect
- [x] Add profile WhatsApp verification and contextual standard/quick checkout hints, preserving server-owned eligibility and payment/login behaviour.
- [x] Mobile 315/315 and web 157/157 pass. Isolated preview verifies profile entry/cancel, invalid code, resend cooldown, Arabic OTP, explicit server-confirmed badge, unknown/exempt/error states, and checkout-to-profile navigation with basket retained.
- [ ] Owner checks real WhatsApp delivery and native device rendering after a compatible OTA/new app version; no new OTA/binary is published in this task.
- [x] Reconnected Mapbox after the 13:42 UTC workspace move; fresh Arabic Cairo search returns HTTP 200. Prior workspace linkage is superseded. Publish is required for the live server to receive this connection.

## Workspace Mapbox reconnect (12 December 2026, 13:10 UTC)
- [x] Linked current-workspace Mapbox and verified Arabic Cairo search via the gateway with HTTP 200. Earlier workspace connection references are superseded. Publish → Update remains required for the live web server.

## Phone/password Android preview OTA (12 December 2026)
- [x] Stage current JS with the delivered test-direction APK dependency/config tree; fingerprint matches 0add8b202a6439e4ef9abcf16f2a74dd5cd478f9. Keep old native-compatible login layout, update identifier field/helper, and do not import the newer native Google/Apple modules into this OTA. All 312 mobile tests pass.
- [x] Exported 51 assets and published preview Android OTA group ef2fcb0d-6d44-4b5c-9986-4a9a47005d67, update 01a26a59-f077-7a44-b4f7-ebcd96d1c003 at 13:03 UTC. Expo manifest and authorized bundle download return 200; SHA256 matches tested export e769e2a03506459e57a15d6297f482d62b5082dcaca13a25d5bb24f54dd3ff81. Only test-direction APK has the matching runtime; older test-ota APK does not.
- [ ] Owner checks application/download and phone login on the installed test-direction APK; no physical Android device is available here. Production and iOS are not part of this publication.

## Customer phone/password login activation (12 December 2026)
- [x] Enable the shared U75 gate for mobile and web; retain email login, no login OTP, and leave Google/Apple and checkout verification unchanged.
- [x] Mobile 312/312 and web 154/154 pass; preview browser confirms Arabic phone normalization, phone-only login payload and retained email login using simulated password rejection. Build check passes.

## Unified backend requirements v7 (12 December 2026)
- [x] Consolidated U01–U74, merged the backend team's local 11 December implementation report, documented unpublished work and new U70–U74 contracts, and delivered an identical Files copy in the backend collection. No live official-backend acceptance was claimed.

## Workspace Mapbox reconnect (12 December 2026, 08:56 UTC)
- [x] Linked the current-workspace Mapbox connection and verified Arabic Cairo geocoding with HTTP 200; previous workspace references do not apply. Publish → Update remains required for the live app.

## Workspace Mapbox reconnect (12 December 2026, 08:02 UTC)
- [x] Connected current-workspace Mapbox; Arabic Cairo geocoding returns HTTP 200. Earlier workspace connections are superseded. Publish → Update remains required for live linkage.

## First-order WhatsApp verification (12 December 2026)
- [x] Prepare shared proposed official-backend contract and native standard/quick + web verification dialogs; keep login and payment settlement unchanged.
- [x] Native tests pass 305/305; isolated browser verifies the server gate, invalid/wrong codes, resend cooldown, Arabic OTP, cancellation/cart retention and explicit final confirmation. Unified v6 handover prepared; source committed with final check results. Web test result recorded in the final response.
- [ ] Official backend implements and publishes Twilio Verify contract and server-side first-order enforcement; real WhatsApp/device acceptance awaits backend deployment.

## Android preview OTA (12 December 2026)
- [x] Clean frozen-lockfile staging passes all 284 mobile tests; managed Android fingerprint 0add8b202a6439e4ef9abcf16f2a74dd5cd478f9 matches the delivered test-direction APK resources.
- [x] Android Metro export and all 51 assets pass; published preview OTA group 19848f80-d0af-4c0f-8649-08c93a7d4764 at 07:17 UTC. Expo manifest returns 200 with runtime 0add8b202a6439e4ef9abcf16f2a74dd5cd478f9; authorized CDN bundle download returns 200 and SHA256 matches the tested export. APK manifest confirms preview channel. No production/iOS publication or version change.
- [ ] Physical OTA download/application verification needs the owner’s installed test-direction APK and Android device.

## Mapbox reconnect after workspace move (11 December 2026, 15:43 UTC)
- [x] Linked the current-workspace gateway-backed Mapbox connection std_01m9agcx7cff8bcfs8cmxtw6wp; MAPBOX_API_KEY, MAPBOX_PUBLIC_TOKEN and VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN are present in the project environment. Earlier workspace links do not apply.
- [x] Verified with a real customer session on the preview server: tile 13/4303/2919 and its @2x form return 200 image/png (512x512 PNG), address search returns 200 with genuine Arabic Cairo places, and directions return 200 with a real route (2.8 km, 10 min).
- [x] Rotated LOVABLE_API_KEY once after the live server reported lovable_api_key_not_registered from the connectors gateway.
- [ ] Publish → Update so the live server picks up the rotated key: aho-server.online still returns 403 for tiles/search and 502 for directions because it runs the pre-link build.

## December 11: OTA, maps, receipts and rotating store promotion
- [x] Delivered AHO-v2.2.12-test-ota.apk (versionCode 36, ~69 MiB): clean native build, 280 tests, matching original certificate, zip alignment and all 1850 ZIP-entry CRCs pass. Final APK embeds resolved fingerprint and preview channel; Expo returned 200 with the matching runtime. SHA256: 27fc34fc12db7cb263ea7807ee22f992613ee973278deaefb3e273e274c30f67. No connected Android device: physical launch/login/maps/WhatsApp and OTA installation remain unverified.
- [x] Reconnected Mapbox once more after the 08:23 UTC workspace move; latest local map request returned 200 image/png using a real customer session. Earlier in-turn connections are superseded; publish the newest linkage for the live site.
- [x] Before the 08:23 move, real customer requests verified visible Arabic Gamalia/Cairo street tiles on preview and live server; that connection is superseded by the latest entry above.
- [x] Configured EAS fingerprint runtime and separate preview/testflight/production channels, verified Expo project ownership, created preview/testflight channels, exported and published the Android update on preview (group 4b97aa83-44a4-48f1-9035-2bf44140d6ee); no production/iOS update published. First native binary remains required on both platforms; old installed apps have no OTA runtime.
- [x] Fixed unsupported Worker redirect option in the tile proxy, verified the published service returns detailed Arabic street images using a real customer session, added native token renewal/retry and visible loading/failure state. Physical Android/iPhone rendering remains unverified.
- [x] Replaced receipt thanks/heart with approved slogan “Always Here, On-demand”; PDFs are copied to AHO-Receipt-ORDER.pdf before native sharing. Physical WhatsApp receipt display remains unverified.
- [x] Implemented shared two-day Cairo-calendar promotion rotation with real store name/logo/artwork, five-second dismissal and Home-only native eligibility; added deterministic timing tests.
- [ ] Display genuine store advertisements: official backend currently returns null logo and cover for all six stores; incomplete ads are deliberately hidden until owners supply genuine store logos/artwork.
- [x] All 280 mobile tests and 12 focused web map tests pass; Android Metro export passes; preview build OK. Source saved in Git with release/device limits reported.

## EasyKash payment callback verification (10 December 2026, 13:07 UTC)
- [x] Confirmed the published server accepts the new callback token: a wrong token returns 401 unauthorized, the correct token passes authentication and reaches the payment lookup.
- [x] End-to-end check on a temporary payment record: a paid notification returned 200 ok and the record moved to paid with a paid timestamp; a repeated identical notification returned 200 without changing anything (no double apply); the temporary record was then deleted and the reference now returns 404 unknown reference.
- [x] Remaining: one real customer payment started and completed on the EasyKash page itself, which only the gateway can produce.

## Bottom bar: orders instead of search (10 December 2026)
- [x] Replace the search tab with طلباتي in the floating bottom bar on mobile and preview, keeping search reachable from the Home search box and leaving orders/payment/auth logic untouched.
- [x] Mobile tests: 267/267; web tests: 137/137; preview build OK. Signed-in preview check opened /orders from the bar and showed the real order. Native device appearance needs a new binary.

## Five tab headers (10 December 2026)
- [x] Apply the existing identity blue to the five mobile tab headers and matching preview headers, preserving search, navigation and all business logic.
- [x] Mobile tests: 267/267; web tests: 137/137; preview build OK. All five preview header backgrounds verified at 390px and 1440px without horizontal overflow, using a read-only account fixture. Native device appearance needs a new binary.

## Mobile/web poster and Home completion (9 December 2026)
- [x] Finish the seven native presentation checks without changing orders, payment, authentication, API contracts, real content or version.
- [x] Match web posters to 4:5 with 4% artwork zoom, remove the built-in price poster, hide horizontal scrollbars and add desktop-only arrows.
- [x] Run mobile and web tests, inspect the web poster flow and report native-device limits.
# AHO mobile — match website
## Unified backend document and workspace connection (8 December 2026, 10:22 UTC)
- [x] Delivered one Arabic unified v4 Markdown in Files: all 51 original requirements preserved, 13 omissions restored, 64 unique tracker entries, evidence-qualified statuses and corrected support/OTP/chat/address/liquidity contracts. Document integrity and credential-pattern checks passed; no official backend writes or new live acceptance tests performed.
- [x] Linked Mapbox at 10:22 UTC; that link was superseded by the subsequent workspace move and is not current-workspace evidence.
- [x] Linked Mapbox again after the 10:34 UTC workspace move; tool confirmed the current gateway-backed connection. Official backend configuration and customer-device map flow were not changed or tested.
- [x] Linked Mapbox after the latest workspace move at 11:00 UTC; tool confirmed current gateway-backed credentials. Earlier workspace links no longer apply; no external backend configuration or device flow was changed.
## Category photos and latest workspace move (8 December 2026)
- [x] Replace the four main category illustrations with sharp realistic transparent cutouts and unframed layouts on web/native, preserving category navigation. Real preview filters and category destination pass at 320/414/826px with loaded 1024px images, no overflow or runtime errors; Home navigation test passes. Native display requires a new APK/iOS build.
- [x] Connect Mapbox in the newly moved workspace; the earlier connection no longer applies. Tool confirmed fresh gateway linkage; external official backend settings were not changed.
## Launch promotion and workspace connection (8 December 2026)
- [x] Show the launch promotion over Home with glitter, immediate close and automatic dismissal after five seconds; preserve real content and startup video. Nine timing/content tests pass; real-store preview popup closes automatically at 414px and manually at 826px without runtime errors. Native device display requires a new binary; the translation suite cannot run here because react-native dependencies are absent.
- [x] Connect Mapbox fresh in the current workspace; earlier connections do not apply. Connection tool confirmed linked gateway credentials; no separate official-backend configuration changed.
## Address pin saving and new workspace (7 December 2026)
- [x] Official address endpoint rejects PATCH with 405; PUT reaches authentication (401 signed out). Both forms now share PUT updates with unchanged coordinates; web default selection uses the documented POST /default. Six mobile coverage/save tests and one web contract test pass; isolated preview edit/save/reload passes without page errors. Real customer save and native pin movement remain unverified; existing APKs require a new build.
- [x] Connected Mapbox fresh in the new workspace with gateway credentials; Arabic streets design read returned HTTP 200. Previous workspace connections are invalid.
## تحسين الخرائط (7 ديسمبر 2026)
- [x] ربط Mapbox وإنشاء تصميمين عربيين فاتح/داكن؛ صور Retina 512px لكل مربع 256px، حفظ HTTP خاص لأسبوع وذاكرة/قرص على الموبايل، تحميل حلقة محيطة بثلاثة طلبات متوازية ومفاتيح صور ثابتة أثناء السحب، وإلغاء التحويل إلى OSM. 248 اختبار موبايل و7 خرائط/حماية نجحت. صور الجمالية العربية رجعت 200 وفُحصت بصريًا؛ مسار التطبيق مع حساب فحص معزول وخدمة Mapbox الحقيقية رجع 200 وصورة وprivate,max-age=604800. الوصول الفعلي بجلسة عميل والسرعة على iPhone/Android لم يُختبرا؛ يلزم نشر الموقع وبناء نسخة جديدة. الحفظ قد يُحذف لو الجهاز احتاج مساحة، والمنطقة غير المحملة تحتاج الإنترنت، واستهلاك Mapbox حسب خطة الحساب وليس مضمونًا بلا تكلفة.
## توحيد نوافذ التأكيد (7 ديسمبر 2026)
- [x] تصحيح حذف العنوان وتوحيد نوافذ الخروج وتفريغ السلة وحذف الحساب وإلغاء الطلب على الموبايل، وضبط الإطار المشترك للنوافذ في المعاينة؛ تصحيح معامل انحناء Paper الذي كان يصنع الشكل البيضاوي. 246 اختبار موبايل ناجحًا؛ نافذة العنوان والتراجع/Escape بلا حذف حقيقي أو أخطاء على 320/414/1280px. لم تُبنَ نسخة APK/AAB جديدة ولم يُفحص العرض الأصلي على جهاز iPhone/Android.
## توحيد بريد الدعم (7 ديسمبر 2026)
- [x] وحّدت بريد الدعم الرسمي `support@aho-eg.com` في صفحات المساعدة والتواصل على الويب ومصدر iPhone وAndroid وفي إشعار طلبات الشركاء من مرجع مشترك واحد؛ صحّحت رابط «إيميل» في صفحة المساعدة على الويب الذي كان يشير إلى بريد غير رسمي. ملفات APK/AAB السابقة لا تتغير وتحتاج نسخة جديدة لتضم البريد.
- [x] بموافقة المستخدم، حوّلت بريد التواصل في قسم «حقوقك» داخل صفحة الخصوصية على الموبايل من `privacy@aho.app` إلى `support@aho-eg.com` في النص العربي والإنجليزي ومعجم الترجمة.
## توحيد رقم الدعم (7 ديسمبر 2026)
- [x] توحيد رقم الدعم في صفحات المساعدة والتواصل على الويب ومصدر iPhone وAndroid من مرجع مشترك، دون تغيير أرقام المتاجر والمندوبين أو روابط الوثائق الرسمية. ملفات APK/AAB السابقة لا تتغير وتحتاج نسخة جديدة لتضم الرقم.
## إصلاح الترحيب ومراجعة تسليم الباك إند (6 ديسمبر 2026)
- [x] منعت صورة الترحيب المتحركة من اعتراض اللمس، ورفعت طبقة الأزرار، وحفظت التخطي للفتحات التالية مع اختبارات مسار البداية؛ 237 اختبار موبايل ناجحًا وفحص المصدر سليم. لم يُختبر اللمس على جهاز حقيقي ولم تُبنَ APK/AAB جديدة.
- [x] راجعت تطابق الشريط السفلي على iPhone وAndroid والويب، ووحّدت الأبيض للنص المحدد وشفافية ما حول الشريط؛ المعاينة 390px تعرض زرًا محددًا واحدًا بلا أخطاء، والمصدر المشترك يحافظ على نفس المقاسات والمسافات على النظامين.
- [x] راجعت تقرير الباك إند: الصحة والبحث عن المتاجر والمنتجات وكلمة غير موجودة ترجع 200 حاليًا؛ حوّلت نموذج انضمام التاجر إلى `https://www.aho-eg.com/api/public/partner` مع اختبار يمنع الرابط القديم. لم تُرسل طلبات أو رسائل حقيقية.
- [x] طلب كود تسجيل حقيقي على `https://www.aho-eg.com/api/auth/request-otp` بـ `{"email":"instacut95@gmail.com","purpose":"register"}` في 6 ديسمبر 23:32 UTC: الرد 200 مع `sent: true` و`expiresIn: 600` و`resendIn: 45` و`maskedEmail: in***@gmail.com` — أي أن `RESEND_API_KEY` صار موجودًا على الإنتاج ولم يعد `EMAIL_PROVIDER_ERROR`. لم يُقرأ صندوق البريد ولا مُطابق الكود، فوصول الرسالة نفسه غير مثبت.
- [x] `ApiError` صار يحمل `reason` من جسم الرد، ورسالة «الحساب مسجل كتاجر أو مندوب» (ROLE_MISMATCH) تظهر بنصها العربي بدون عنوان «مش متاح دلوقتي» وبدون زر إعادة المحاولة؛ 241 اختبار موبايل ناجحًا (منها 4 جديدة) مع نسخ إنجليزي للنصوص الجديدة.
- [x] المستخدم أكّد وصول رسالة الكود على instacut95@gmail.com، وبُعت كود ثانٍ في 6 ديسمبر 23:39 UTC وردّ السيرفر 200 `sent:true`. إكمال `POST /auth/register` بالكود المكوّن 6 أرقام مع الاسم والموبايل وكلمة المرور ردّ HTTP 409 `EMAIL_EXISTS` — أي أن في حسابًا موجودًا على هذا البريد، فمسار إنشاء حساب جديد به غير ممكن.
- [x] صاحب الحساب أكّد إنه سجّل instacut95@gmail.com بنفسه في التطبيق بالكود الأول — أي أن مطابقة الكود وإنشاء الحساب شغالين فعلاً عبر `POST /auth/register`، ومحاولة الكود الثاني ردّت 409 `EMAIL_EXISTS` لأن الحساب بقى موجود.
- [x] روابط استعادة كلمة المرور على السيرفر الرسمي شغالة: `POST /auth/forgot-password` و`POST /auth/reset-password` بيردّوا 400 مع رسائل تحقّق عربية على جسم فاضي (مش 404)، فالعقد موجود وجاهز.
- [x] الدخول بالحساب نفسه شغال: `POST /auth/login` ردّ 200 مع `accessToken` و`refreshToken`، و`GET /auth/me` ردّ 200 ببيانات العميل (الاسم Ali Mohamed ali، البريد instacut95@gmail.com، رقم +201108523698، `role: customer`) — فالتسجيل بكود الإيميل بيخلص بجلسة تشتغل فعلاً. ملاحظة: رقم الحساب على السيرفر مش الرقم اللي اتبعت ليا في الشات.
- [ ] مفاتيح Resend/Twilio المكشوفة تحتاج تدويرًا وتقييدًا على `aho-eg.com` قبل الاعتماد.
## توحيد الشريط السفلي (6 ديسمبر 2026)
- [x] توحيد الأزرار الخمسة RTL، ارتفاع الشريط 80 والزر 66 والأيقونة 24 والفاصل 2 وهوامش 16/12 مع مساحة أمان الجهاز؛ تفعيل طلباتي في شريط الموبايل، نفس الألوان وحالة الاختيار وأيقونات خطية. المعاينة على 320/390/412/770/1280 بلا تجاوز أو أخطاء، الأزرار المحمية توصل للدخول للزائر؛ 16 اختبار رجوع/سلة/لغة ناجحين ومصدر الموبايل سليم نحويًا. لم تُبنَ نسخ جديدة ولم يُفحص على جهاز iPhone/Android فعلي.
## الشريط السفلي حسب الصورة (6 ديسمبر 2026)
- [x] تحديث شريط الموبايل والمعاينة إلى شكل عائم داكن بحواف دائرية وتحديد أزرق للتبويب الحالي مع الأزرار الحالية وRTL؛ فحص المعاينة على 320/390/768/1280px وزر حسابي بلا أخطاء أو تجاوز، 13 اختبار رجوع/سلة/لغة ناجحين وملف الموبايل سليم نحويًا. لم يُفحص على جهاز حقيقي ولم تُبنَ نسخة جديدة؛ النسخ القديمة لا تتغير.
## تحديث مستودع iOS (6 ديسمبر 2026)
- [x] Re-verified zomordaz03-bot/AHO-cst main against the local source at 02:20 UTC: remote HEAD b4862d73 (2.2.10 / versionCode 34 / iOS buildNumber 1), 282 remote blobs compared blob-by-blob with the staged standalone source, 0 files differing. Nothing new to push; iOS buildNumber still needs bumping above the App Store build before upload.
## تصحيح تسجيل iOS وتسليم البريد (5 ديسمبر 2026)
- [x] تحديث التسجيل لطلب الكود قبل إنشاء الحساب، واختبار النجاح والفشل والاستعادة بدون إنشاء مكرر؛ 232 اختبارًا محليًا و231 بالمصدر المستقل ناجحين.
- [x] تسليم ملف واحد للباك إند يوضح عطل البريد والحل ومتطلبات واتساب المستقبلية، وتحديث مصدر AHO-cst مع الحفاظ على الملفات الخارجية والتوقيع؛ لم تُبنَ نسخة متجر جديدة.
- [ ] التحقق من وصول الكود والتسجيل الحقيقي على iPhone — متوقف على إصلاح إرسال الخادم الرسمي وبناء TestFlight لدى مبرمج الآيفون.
- [x] Dec 5: prepared one evidence-qualified backend MD covering Dec 3 feedback and all prior consolidated requirements. Public reads confirm search 500, empty Manzala filter, four stores without AHO kiosk/mart, empty offers and two open zones. Corrected rider-kit production API fallback and installation/tracking guidance; new request-origin regression passes, all 227 mobile tests pass, preview build OK. No new binaries or production mutations.
- [ ] Dec 5 external rider/merchant acceptance — blocked: full external app sources, designated rider/merchant test accounts, installed build/device and Play tester access are unavailable; report includes verification/refresh, roles, deactivation and coverage acceptance steps for their owners.
- [x] Updated zomordaz03-bot/AHO-cst main to latest customer source 2.2.10/vc34 (070a1319): 53 changed/new files, all 256 standalone file hashes verified and four extra repository files preserved; 185 tests pass in original and standalone source. Added safe RELEASE-HANDOFF.md clarifying SDK52 source versus SDK53/16KB store staging, iOS build-number/device checks and separate credentials. No store publication, new binary or scheduled scanner activation performed.
- [x] Reconnected Resend after latest workspace move at 04:46 UTC Nov 30; current-workspace gateway link confirmed. No email sent.
- [x] Reconnected Resend in the new workspace on Nov 30; linked gateway credentials confirmed. No email delivery or official-backend configuration test.
- [x] Prepared scheduled MobSF APK security scan, evidence-based triage, private JSON/PDF reports and focused tests; never edits/publishes app code. Workflow lint and classification/fixture flow tests pass; native/live scanner run awaits private scanner configuration. Setup in security/README.md.
- [ ] Activate scheduled scan on GitHub — blocked until workflow reaches default branch and repository owner enables Actions/configures private scanner credentials.
- [x] Nov 30 genuine Play AAB 2.2.10 versionCode 34 built from current source in clean SDK53/RN0.79.6 staging with MMKV 16KB linking and complete arm64-v8a/armeabi-v7a ABI filtering. 185 tests pass in original and staging; bundletool validation, original upload certificate matching vc31, complete JAR signature, manifest security/target36/RTL and all 18 packaged 64-bit ELF alignment checks pass; PAGE_ALIGNMENT_16K confirmed. Original login logo is pixel-identical and launch video byte-identical. Inspected ZIP contains only AHO-v2.2.10-vc34.aab; delivered AHO-v2.2.10-vc34-AAB.zip (SHA256 4e5748e6c5fce73fc697ed0b4a962d79b16f8c8e704425669684a0934f05f0f3). Physical-device flow and Google Play acceptance remain unverified; use internal testing before production.
- [x] Updated basket/checkout/order/receipt transitions: root and navigation use the same theme background, loading/error surfaces have explicit backgrounds, order/receipt reuse actual account-scoped cached data while fetching, and standard/quick checkout replace directly before clearing only their completed store on unmount. All 185 mobile tests pass (including retention/rollback/RTL), five edited native entries pass syntax bundling, diff check passes and preview build OK. Native frame-by-frame/device validation is unavailable; no new APK requested, existing 2.2.8 download remains unchanged and requires rebuilding to include this and the RTL fix. Web counterpart already has themed loading/layout and uses different inline tracking navigation.
- [x] Customer layout remains RTL independently of language; switching English translates without reload. Native config plugin enforces direction before Android host startup, including existing saved LTR installs. 185 mobile tests pass; real Expo prebuild confirms Kotlin startup override and supportsRtl=true; preview build OK and existing web root already RTL. No physical-device screen verification or new APK: delivered 2.2.8 remains unchanged and needs rebuilding for this fix.
- [x] Nov 30 fresh native test APK 2.2.8 versionCode 32 built locally from the current source in clean staging. 180 mobile tests pass; assembleRelease succeeded. Package com.mohamedessa.aho, minSdk24/target36, official API, X-Device-Id, kiosk/discovery/promotion code, exact launch video and all five 3D category images verified inside the binary. FOREGROUND_SERVICE_MEDIA_PLAYBACK and other blocked permissions are absent; backup/cleartext/debug disabled and only current deep-link hosts included. Original upload certificate matches v2.2.7 AAB; APK v2/v3 signatures, zipalign and all 1845 entry CRCs pass. Delivered as AHO-v2.2.8-test.apk (SHA256 18a92df70b50b5874752ce263fc46d3417ab609cc0d329156e08abc1f3595d72). Test only, not a Play/16KB-certified AAB; physical-device login/OTP/order/push/rider flows remain unverified. v2.2.6 used a different test certificate, so uninstall it first if Android reports a signature conflict.
- [x] Nov 29 moved food shortcuts to the bottom of mobile/preview home and added today's offers underneath, using existing HD food photos, square tiles and AHO blue/orange framing. Uses official discover/flash_deal content with real store links and supplied prices only; current live feed is empty, so shows a truthful empty state. 176 mobile tests pass; native source syntax checked; live guest preview at 360/390/1280px and populated layout-only fixture images/store taps/category filtering/all-categories navigation pass without overflow or page errors. No native device validation or new Android binary requested; existing downloads unchanged.
- [x] Nov 29 existing promotional popups now share animated platform viewers: eased entrance, finite brand confetti, two gentle CTA pulses, contained original artwork, close/next controls and viewport-safe sizing. Reduced motion disables effects; native background/web hidden states stop or pause them. 176 mobile tests and native syntax bundle pass; fixture web 390/360/1280px poster-next/Escape/store CTA and reduced-motion/fit checks pass. Popup stacked above notification prompt. No new artwork, offer prices, launch frequency or Android binary; live official-ad/native-device validation remains unavailable.
- [x] Nov 29 isolated AHO kiosk catalogue implemented on mobile and preview: actual cover/logo, 3-column image categories, horizontal product rows, category/search controls and round add buttons; other markets unchanged. 176 mobile tests pass; 390/1280px fixture category/add/cart flow passes without overflow or page errors. No real store/order or native-device verification and no new Android binary.
- [ ] Nov 29 activate AHO kiosk: user confirms store not yet created; official backend operator needs store record named AHO كشك, branch/location/service settings, real products/prices/photos and cover/logo. No fabricated store or checkout IDs inserted.
- [ ] Nov 29 reconnect Resend after the latest workspace move; accessible connection found but user rejected the connect card, so linking remains blocked on approval.
- [x] Nov 29 replaced main section icons with a cohesive generated 3D artwork set on native home/categories and web preview home/categories; existing food photos and launcher remain unchanged. Android downloads require a fresh build to include these changes.
- [x] Nov 28 (23:12) connected Resend afresh after the workspace move; tool confirmed linked gateway credentials. No OTP delivery test or official-backend email configuration change performed.
- [x] Nov 28 fresh Play AAB 2.2.7 versionCode 31 built locally from current mobile source in clean SDK53/RN0.79.6 staging with MMKV 16KB linking after workspace move interrupted the first build. 174 tests pass, bundleRelease succeeded; bundletool, original upload certificate (matches vc22), jarsigner, target36, no-debug/backup/cleartext/blocked-permission manifest, official API/login/map/video and all 36 64-bit ELF libraries verified; bundle config PAGE_ALIGNMENT_16K. Inspected ZIP contains only AHO-v2.2.7-vc31.aab, delivered as AHO-v2.2.7-vc31-AAB.zip (SHA256 fbee983123fbe1b725951d4b0035c14665bfa25d0f8d5cd447d224b4ae532a93). Physical-device launch/login/OTP/live rider/push and Play acceptance remain unverified; use internal testing before production.
- [x] Nov 28 (03:24) login screen is fixed: no scroll view at all, hero height is derived from the viewport so the fields, the button and the register block always stay on screen, and the hero collapses to a slim bar while the keyboard is open. 174 mobile tests pass; a measured layout check at 360x640, 360x560, 393x852 and 412x915 shows zero clipping top or bottom. Native rendering on a real phone and a new Android binary are outside this layout request.
- [x] Nov 28 (03:24) re-linked Resend in the current workspace after the move; the connection tool confirmed gateway credentials are synced. No OTP email was sent and no external backend email setting was changed.
- [x] Nov 28 fresh local native test APK 2.2.6 versionCode 30 delivered as AHO-v2.2.6-test.apk after EAS monthly quota rejection. Fixed Metro-incompatible trailing expression commas in realtime; 169 tests passed before fix and 16 focused regressions after it. Full assembleRelease succeeded; APK CRC/alignment/v2 signature verified, certificate matches test-b, package/target36/login/map/official API/video/FCM package and merged security manifest verified. Test only, not a Play/16KB-certified release; physical-device login, live rider movement and push remain unverified without device/active delivery.
- [x] Nov 28 (01:34) linked Resend after the latest workspace move; connection tool confirmed gateway credentials. No OTP delivery test or external backend email configuration change performed.
- [x] Nov 28 inline map below existing order status/pickup code; enlarged motorbike marker glides between received GPS fixes, contact details survive coordinate-only stream updates, invalid/absent GPS never becomes a fabricated customer location, pickup shows branch only. Existing web tracker already has an inline courier map. 19 focused mobile tests and screen syntax bundling pass; preview build OK. Real rider movement/native rendering remain unverified without a new binary and an active delivery/device.
- [x] Nov 28 connect Resend in the newly moved workspace; connection tool confirmed linked gateway credentials. No OTP email sent or external backend email settings changed.
- [x] Nov 28 refresh login presentation on mobile and preview; registration prompt/button separated, password flow unchanged. Ten mobile and four web tests pass; preview at 390/1280px has no overflow and registration navigation works. Native device rendering and a new Android binary are outside this design request.
- [x] Nov 27 updated zomordaz03-bot/AHO-cst main to customer 2.2.5 versionCode 29 (8ee76be6): 32 updated/new files, all 240 standalone source file hashes verified against GitHub, 162 tests pass. Shared imports/Metro adapted to the repository's existing root layout; no credentials, dependencies or native build output uploaded. This is a source snapshot, not automatic Git sync or website deployment.
- [x] Nov 26 MobSF source fixes: blocked unused overlay/activity/background/microphone permissions; crop activity explicitly internal through clean-build plugin; WebView debugging explicitly disabled; public App Links file contains official association and actual customer APK certificates. 162 native + 12 web tests pass; Expo introspection confirms removal markers/internal crop/launcher preservation/backup=false/cleartext=false; live local file returns 200 JSON; build OK. Older Android support, camera/gallery, protected FCM receivers and OS credential encryption unchanged. No claim that untraced library crypto warnings are harmless.
- [ ] Nov 26 MobSF rollout verification: publish App Links/payment fixes and build a fresh native APK, then verify merged manifest, signature, crop/photo flow, FCM and disabled WebView inspection on a physical phone and re-scan. New binary/device unavailable in this source-fix request; verify actual Google Play app-signing certificate before production release, and official backend owner must synchronize its separate domain association if needed.
- [x] Nov 26 uploaded text audit: blocked Android RECORD_AUDIO and disabled iOS picker microphone; introspection confirms removal/backup=false/cleartext=false. Removed unused query-string and vulnerable decoder, patched tar to aged 7.5.23; archive compatibility and Expo dependency checks pass. 155 mobile + 43 security tests pass, official/private proxy anonymous requests reject with 401, forbidden admin proxy rejects with 403/no-store, build OK. Basic Cloud and root production-dependency scans clean; deep scan completed with one payment-return host warning, fixed using canonical web return origin, four malicious/official-host handler tests passed, finding marked fixed with no active findings. No APK or device audit was performed in this request; five native tooling advisories remain. Report in Files: AHO-Security-Review-2026-11-26-v2.md.
- [ ] Nov 26 release verification: five native tooling advisories require compatible migration plus a fresh binary/device validation; real two-account ownership, payment/OTP/FCM/device-storage and interception tests require official backend operator, authorized participant sessions and a native device. Web payment-return hardening must be published; no live payment was made.
- [ ] Connect Resend afresh in the current workspace: accessible unlinked connection found, but user declined the connection card; no new connection or email test completed. Previous workspace connection references remain invalid.
- [x] Early official item-quote availability warning in native standard/quick checkout and web preview: pending/failed checks block confirmation, retry restores it, final pre-write quote prevents late rejection and unavailable items, all stores remain visible. 151 mobile tests pass; 390px mocked preview rejection/retry verified with zero order writes/page errors, build OK. Real signed-in backend/native-device checks and a rebuilt APK were not performed; prescription-only orders retain the existing no-item-quote human-review flow and server validation.
- [x] Navigation performance: saved zone-matched catalogues open immediately while refreshing, selected-store press prefetch shares the opening request, hidden screens/animations pause, unrelated private caches are not scanned and empty menus avoid a second request. 134 mobile + 3 focused web tests passed; signed-in preview and native timing not verified.
- [x] Order chat client: native/preview screens, authenticated contract, pagination, read receipts, retry-safe messages, verbatim notes/messages and pickup-time read-only history. 129 mobile + 32 focused web tests pass; mocked browser reply/retry/archive/reload/unavailable flows and mobile/desktop layout pass with no runtime errors. No live merchant/storage flow is verified.
- [ ] Order chat activation: official backend merchant endpoints, durable storage, participant access checks, atomic pickup closure and FCM delivery are missing (official chat probe returns 404). Requires official backend operator/source and two real participant accounts, then native-device checks and rebuilt APK/AAB. Integration contract: AHO-Order-Chat-Handover.md.
- [x] November 23 technical PDF code fixes: account-scoped disk data and logout/switch cleanup, late-response guards, canonical deferred /pay and idempotency, OS-backed credentials, token-free header-authenticated SSE, exact WebView hosts, contextual permission requests, eight-character new passwords, fresh-password account deletion, native language direction, unified official/bridge transport, telemetry redaction and obsolete dependency removal. 120 native-logic + 101 web tests passed and Expo public config checked; physical-device/live two-account/settlement verification not performed.
- [ ] Technical PDF release blockers: five native build-tool dependency advisories (image-size: two high; glob/minimatch/uuid: three moderate) need compatible tooling migration and fresh native validation; external backend must enforce deletion/password/ownership/idempotency/authoritative totals, revoke legacy tokens and detach old push bindings. New APK/AAB and Android/iPhone tests are required; old downloads remain unchanged. See AHO-Technical-Review-Response-2026-11-23.md.
- [x] Security code/database hardening: authoritative payments/Plus, exact proxy allowlist, authenticated tracking/maps, safe redirects, own-role privacy, withdrawal-aware new photo reads, HTTPS and legacy links. 99 web + 103 mobile tests passed; basic database/dependency scans clean, anonymous denial probes verified. Ten fixed code findings recorded, no findings ignored.
- [ ] Security external rollout: permanent server rate limits (user-selected), firewall/secret rotation, official wallet/order settlement and customer ownership, real two-account/payment/native verification and new APK/AAB/publishing require the official server operator/session/device. See AHO-Security-Handover-2026-11-23.md.
- [ ] Legacy signed content links: previously issued seven-day links remain active until expiry or admin withdrawal/move of the affected storage files; warning kept active. Two legacy Plus rows without verified payment need receipt review; local GET does not grant their benefits.
- [x] Replaced mobile-hook React namespace calls with explicit imported hooks to remove the reported UMD reference. Attached notification request is already wired after launch via requestPushPermission with OS permission checks; actual native permission/push delivery still requires a fresh binary and device check. Existing APK/AAB files remain unchanged.
- [x] Latest source parity review: mirrored pharmacy demo-photo replacement and direct delivery-address access in web preview; checkout notes already match. APK profile explicitly produces APK, production explicitly produces AAB from mobile source. Existing downloadable binaries remain unchanged; new binaries/native verification not performed in this request.
- [x] Replaced the food-specific checkout notes example with neutral order/delivery notes on mobile and web, including English translation; no order requirements changed.
- [x] Pharmacy home/card/detail and medicine list/detail now replace known demo drawings or missing/broken links with bundled high-resolution medicine, vitamin and mask photos; genuine backend photos remain authoritative. Native visual verification requires a fresh APK.
- [x] Prescription-only checkout now shows the delivery address section instead of hiding it; direct add-address buttons are available with existing addresses and beside the missing-address blocker. Address save already selects the saved address and returns to checkout. Native-device verification needs a fresh APK.
- [x] Audited customer mobile session handling: shared error screens now show retry, not login, while saved credentials exist; late refresh success/rejection cannot overwrite newer access even with a reused refresh token. Orders/cart/wallet/addresses/notifications/profile permission rejections preserve login; transient failures/offline/resume/expiry/concurrency/revocation rules covered by 94 passing mobile tests. Native signed-in end-to-end not verified without fresh binary; official backend token revocation remains authoritative and cannot be bypassed.
- [x] Removed blurred loading placeholders; shared images and launch ads decode full detail, known CDN thumbnails request larger/high-quality renditions without changing signed/backend URLs. Native first-launch and video fallback now use local 1254px logo at 260pt instead of stretching the 720px poster; launcher icon/video unchanged. 83 mobile tests pass, edited entry points syntax checked. Native cold-launch and every remote source cannot be visually verified without a fresh binary; genuinely low-resolution server artwork still needs original replacements.
- [x] Matched customer screen colours to uploaded royal-blue/orange-gold logo through native-independent palette and web tokens; replaced old accents in headers, tabs, checkout, orders, receipt, maps and notifications. Launcher artwork unchanged; 80 mobile tests and 21 mobile syntax checks passed; desktop/390px pharmacy preview verified without overflow or page errors, build OK. Fresh APK and native-device visual check not performed.
- [x] Nov 21 fresh EAS customer test APK 2.1.9 versionCode 23 (build 9cd83587-b913-4b28-b345-d9ff30e9ac52) built from a clean staging copy: 75 mobile tests passed, APK CRC valid, package com.mohamedessa.aho, versionCode 23 / versionName 2.1.9, minSDK24 / target36, v2 signature verified with the same remote certificate as vc21 (dd03e4b9...), official API https://www.aho-eg.com/api plus map proxy and bundled launch video confirmed. Delivered as a direct APK and as a ZIP containing only that APK. app.json is now versionCode 23, so the next Play AAB must be built at 24 or higher. Physical-device launch/OTP/payment and production-zone activation remain unverified.
- [x] Nov 17 fresh compressed AAB 2.1.9 vc22, EAS build 424d9c94-1827-47ed-93a3-9654e76e4f63: current source built in SDK53/RN0.79.6 staging with MMKV 16KB link flag; 75 tests passed both original/staging, bundletool validation and jarsigner verification passed, upload certificate matches vc20, all 36 64-bit libraries aligned to 16KB, target36/official API/video verified. Inspected ZIP contains one AAB and no APK. Actual device launch/OTP/payment and backend-zone activation remain unverified; use internal testing before production release.
- [x] Nov 17 fresh EAS customer test APK 2.1.9 vc21 (750a1f5a-33f7-4cbf-ada3-078fe8334c0c), current branding and launch/session fixes; 75 tests passed, APK v2 signature/CRC/package/target36/official API/bundled video verified; inspected ZIP contains APK only. Remote certificate differs from previous debug test APK so uninstall may be needed. SDK52 test build, not Play release or 16KB certified; actual phone launch/OTP/payment and production-zone activation remain unverified/external blockers.
- [x] Uploaded original house/parcel artwork now serves shared web branding and local customer icon/home/about/login/receipt branding; blue/yellow theme plus basket header, quantity controls, summary and yellow checkout CTA. Real authorized review-account store → required product size → add → basket → reload verified; logo loads, no runtime errors/390px overflow, desktop/mobile screenshots inspected. 75 mobile + 20 focused web tests pass; preview build OK. Existing launch video/poster unchanged. Native device display and fresh APK/AAB not performed; new icon requires a new binary.
- [x] Nov 15 supplied Google Play review account: actual preview password login HTTP 200 without OTP, official authenticated profile (2 addresses), orders (8), wallet, notifications (5), favorites and stores (5) HTTP 200; onboarding skip and profile/orders/addresses/wallet/Plus pages render with no runtime errors, reload retains session; real refresh HTTP 200 followed by auth/me 200. Repaired all customer web bridges via shared official upstream; Plus/cart/pending-payment/stores now HTTP 200, prescription invalid input reaches 400 after valid authentication. 20 focused web + 75 mobile tests pass; preview build OK. No charges/orders/account edits, no fresh mobile binary or physical-device check; fixes require publishing website.
- [x] Nov 15 post-migration production audit: official apex/www resolve to 159.89.232.120, valid TLS through Feb 12 2027; public legal pages, 5 stores and all their product lists, 8 categories, logo and map tile return 200; 75 mobile and 19 focused web tests pass. Auth invalid-input and signed-out rejection probes respond 400/401 as expected, not proof of authenticated flows. Zones return zero items on apex/www and three repeated reads; app-content items/banners empty. No account, OTP email, password, order or payment changed.
- [x] Nov 15 Resend sender-domain recheck: currently linked Ali's Resend (1) returns aho-eg.com verified, sending enabled, DKIM/SPF records verified. Earlier wrong-account blocker superseded; no email sent and official external backend mail credentials remain unverified.
- [ ] Post-migration official service zones: production /customer/zones returns items=[] repeatedly; external backend owner must confirm open regions and restore/publish exact geometry before live address/quote/order testing.
- [x] Post-migration customer local integration URLs corrected for payment, prescription, Plus, coupon, tracking, cart, stores and main proxy; read-only authenticated checks pass in preview. Actual payment/attachment submission not performed; publishing remains required. Rider kit default is outside this customer-account task.
- [x] Nov 15 upload the inspected standalone customer source ZIP to the private GitHub repository zomordaz03-bot/AHO-cst without platform metadata or credentials; repository made private, 186 files verified on main.
- [x] Nov 15 (second request) connect Resend fresh in the new workspace; link confirmed, no email sent.
- [x] Nov 15 export standalone customer app source ZIP without platform metadata, dependencies, generated output or private credential files; revised iOS handover included, 75 tests pass and ZIP CRC/entries inspected. Source remains SDK52; native iOS build and device checks not performed.
- [x] Nov 15 link Resend fresh in the new workspace; connection tool confirmed success. Previous workspace connections are not valid here; external backend email settings were not changed.
- [x] Nov 8 recovery UI: visible Forgot password link, email-code/new-password/confirmation/resend/success states; official proxy destination corrected. Ten recovery/login tests pass. Browser live recovery request returns HTTP 200 with sent=true, expires=600s/resend=45s; mismatch, Arabic digits, simulated reset success and return-to-login verified. Professional HTML email and integration guide delivered in Files.
- [ ] Nov 8 live recovery completion: recipient must confirm email arrival and enter its code privately in the UI, change password, then test new/old password login; no live password changed by agent. Professional email template must be installed by official backend owner; its source/deployment are unavailable here.
- [x] Link requested Resend connection to this project; generated-app credential check returns HTTP 200 and aho-eg.com verified. Existing local email helper now uses connector gateway and verified-domain sender instead of onboarding sender. No email sent or OTP verification performed.
- [x] Customer mobile OTP delivery through official external backend: on Dec 6 `POST /auth/request-otp` returns 200 `sent:true` for `purpose:"register"` (no more `EMAIL_PROVIDER_ERROR`) and the user confirmed the 6-digit code arrived in the inbox at instacut95@gmail.com. Native reset and `POST /auth/register` code matching remain unverified. This project's connection does not configure www.aho-eg.com hosting.
- [x] Connect customer app to official production API and anonymous app-content contract (imageUrl/pricePiasters/oldPricePiasters/sortOrder); preserve fallback, full posters and store taps; gate launch ads after video once per opening at root; share CMS deals with full list and never add CMS IDs to cart. Refresh content every minute/on pull/reconnect; no invented CMS expiry countdown. 75 isolated mobile tests pass, modified screens syntax-bundle with asset loaders, actual official feed reads successfully with zero items, preview build OK. New APK/AAB and native display/tap/device checks not performed. Driver/backend administration remains out of scope.
- [x] Nov 7 legal update: official account-deletion destination added to mobile legal module and deletion confirmation, with link-opening error feedback; receipt brand corrected to All Home Orders. Nine focused mobile tests pass; edited screens pass esbuild syntax bundling, official deletion URL returns HTTP 200. No new APK/AAB generated and native tap/deletion flow not device-verified; earlier binaries do not contain these edits.
- [x] Nov 8 AAB 2.1.9 versionCode 20 (local build, SDK53 staging upgrade + mmkv 16KB link flag) in ZIP with only the AAB. Fixed home banner auto-rotate bug and type errors; 75 tests pass; bundletool, upload signature, all 64-bit libs 16KB aligned. Not device-verified.
- [x] Nov 7 version request: fresh AAB 2.1.9 versionCode 19, build 712f93ab-d1ba-4aa0-81c5-029328efcee2; native manifest and About screen updated. 68 tests pass, bundletool/signature/ZIP validation pass, all 46 64-bit libraries 16KB aligned. Original upload key retained. Internal testing only pending external backend geometry/session requirements and real-device verification.
- [x] Nov 7 deliver fresh customer AAB v2.1.8 versionCode 18 (SDK53 build e680ed2b-f0ad-4553-a989-a5f8bc68dcc8) in ZIP containing only AAB. 68 tests pass; bundletool validates, original upload signature verifies, all 46 64-bit libraries meet 16KB alignment, manifest/package and ZIP CRC checked. Not device-verified; release to internal testing only until external backend zone geometry and session lifetime requirements are resolved.
- [x] Nov 6 client changes: renew saved credentials before protected requests after days closed; preserve partial registration before OTP and retry without duplicate creation; remove broad coverage from web About; render dashboard polygons/explicit zone circles green and outside red, reject unsupported pins and refresh availability before save. 68 mobile tests pass; edited mobile screens bundle with esbuild. Physical-device/end-to-end checks unavailable; no new binary built.
- [ ] Nov 6 main backend: close all regions except requested Gamalia/Manzala, supply exact zone geometry (current live response has only centres/hub radii), enforce serviceability on address/quote/order including old addresses, extend safe refresh-token lifetime/rotation. Blocked by external backend ownership. Requirements recorded in AHO-Session-Service-Zones-Handover.md; new build must wait for geometry because new address saves fail closed without it.
- [x] Deliver current customer AAB v2.1.8 versionCode 17 in a ZIP containing only the AAB; fresh SDK53 native build abab2cf0-a10e-41ab-8dba-29dbcdb8a5be, 60 tests passed. Bundletool validation, genuine AAB structure, manifest and all 44 64-bit libraries' 16KB alignment passed. Re-signed with original upload key after remote key mismatch; certificate matches vc16 and jarsigner verifies. Physical-device verification unavailable; external dashboard content integration remains pending.
- [x] Keep customer login persistent with automatic foreground/resume/reconnect renewal and foreground-only maintenance; retain tokens on temporary failures and respect explicit logout/revocation; 11 session tests and all isolated mobile test files passed. Real-device check unavailable; previously delivered AAB does not include this change.
- [ ] Extend main backend refresh-token lifetime/rotation for long-lived customer sessions — blocked: auth owner is external AHO backend, its configuration and source are not available here; client cannot extend revoked/expired server credentials.
- [x] Fresh native customer AAB built locally (2.1.8, versionCode 13, com.mohamedessa.aho) with FCM/video modules; 44 tests passed, bundletool validation and upload certificate match v2.1.6 passed. No older native binary repackaging. Delivered as a local build, not Play-ready: 18 arm64 native libraries fail 16KB ELF alignment; requires a compatible native dependency/toolchain upgrade before Play submission. Real-device startup/push remain unverified.
- [x] Restrict web/mobile address governorates and areas to server-listed service zones; no national fallback or unavailable area choices; newly opened regions introduce their governorate automatically. 12 focused tests passed, web build OK. Native visual verification requires a fresh APK/device.

- [x] Restore the illustrated introduction with Next/Skip after the video cover; keep the removed legacy blue splash absent. Native display remains unverified until a fresh APK is available.

- [x] Replace customer launch animation with the uploaded four-second AHO video; locally bundled H.264 clip reduced to 226KB with matching native poster, root overlay, muted playback, completion fade, reduced-motion static alternative and timeout/error escape. Preserved onboarding/deep links and deferred location/permission prompts until completion. 39 tests pass; decoder and import checks pass. Native playback remains unverified (no native device); requires a fresh binary containing expo-video, not a repackaged APK. Browser codec playback was unavailable in the sandbox Chromium.

- [x] Order invoice fields: app already renders captain name, delivery date/time, tax, app commission and new-customer discount when the backend sends them; added `mobile/test/receipt-details.test.ts` locking the exact field names (rider.name, deliveredAt, tax/taxPercent, serviceFee|appFee|platformFee, newCustomerDiscount|firstOrderDiscount) — 39 mobile tests pass. Backend handover MD saved to Files (`AHO-Backend-Order-Invoice-Fields-2026-10-31.md`); the fields won't appear until the backend sends them.


- [x] Quick order (طلب سريع): new `mobile/app/quick-order.tsx` screen — review basket, edit quantities, confirm address, send immediately (delivery + cash, no payment/tip/notes steps) via the same server quote and `/customer/orders` endpoint; store cart bar split into a "طلب سريع ⚡" button (shows subtotal + delivery) and a "السلة" button. Prescription baskets are blocked from quick order and routed to normal checkout. 35 mobile tests pass (6 new), esbuild clean, web build OK. Native device check remains blocked: no emulator/device.


- [x] Deliver dated customer test APK v2.1.8 (2026-10-31) with the redesigned cancel dialog, live tracking map, richer receipt and flash-sale add-to-cart; current Hermes bundle + 25 assets repackaged on v2.1.7 native binaries (EAS monthly quota still blocks a fresh native build), zipalign and v2/v3 signature verified, manifest versionName patched to 2.1.8, 7 content checks passed. Real-phone launch and the cancel flow remain unverified; the previous build must be uninstalled first because this APK is signed with a different debug key.

- [x] Redesign the cancel-order dialog: reason chips became labelled selectable rows (icon + radio, AHO blue on selection), headed sheet with warning badge, full-width destructive confirm; elevated surfaces now tint with AHO blue instead of Paper's purple default. Reasons moved to `mobile/src/lib/cancel-reasons.ts` with a test that fails if any reason loses its English translation; duplicate `callBtn` style that shrank the full-screen "call the captain" button removed; mobile suite now runs with a bare `bun test` (29 pass). Real-phone visual check blocked: no native runtime/device.


- [x] Deliver dated customer test APK (2026-10-30) with current checkout, tracking, receipt, flash-sale addition and domain configuration; current Hermes bundle/assets repackaged on v2.1.6 native binaries because Expo monthly quota blocked a fresh native build. Upload-key signature and alignment verified, 28 isolated mobile tests passed. Real-phone launch, order flow and push notification delivery remain unverified; no captain UI added.

- [x] Deliver signed AAB v2.1.6 (versionCode 11) with latest back navigation, market, basket, password login and swipeable offers changes. Repackaged current Hermes code/assets onto v2.1.5 native binaries after EAS monthly quota blocked a fresh build; same upload certificate verified, bundletool validation/APK conversion passed, and 28 mobile tests passed individually. No native device verification available.

- [x] Audit mobile content screens and add missing visible back controls, including guest/loading/error states; shared safe navigation tests pass. Native device verification remains blocked by no device/runtime; changes require a new mobile build.

- [x] Apply shared reference grocery catalogue to all current/future markets on mobile and web; live web grocery tested at 320/390/768/1280 widths, search/sort/favorites/addition/reload retention passed; 13 regression tests passed. Native visual check remains blocked by no native runtime/device; mobile release requires a new build.

- [x] Improve mobile basket header/empty/full designs with back and notifications; fixed checkout footer and larger quantity controls. Native visual/device check remains blocked by no physical device or native runtime.
- [x] Immediate additions and unfinished basket persistence per store verified with 11 passing tests; cross-store addition no longer offers to discard previous baskets. Prescription photos remain memory-only.

- [x] Customer password logins (including first login) no longer request OTP on web/mobile; registration verification preserved; 6 focused tests pass and browser flow verified with mocked API. Live recovery remains blocked as noted below.

- [x] Home: flash offers strip (like web FlashSale)
- [x] Profile (حسابي): account info, phone, join date, AHO Pay link — match web
- [x] Wallet (AHO Pay): match web, top-up via EasyKash
- [x] Orders (طلباتي): status, expected delivery time, rate button — match web
- [x] Checkout: pickup ("استلم بنفسك") + group order like web
- [x] Build new APK + AAB
- [ ] Real-phone test — blocked: no physical device available to the agent; user must install APK

# Play test feedback (2026-10-14)

- [x] Session lost after email code → everything 401 ("الجلسة انتهت") — persist pending login, redirect to login on expiry
- [x] Adding an address fails — server now groups areas by governorate; flatten them
- [x] Address form as its own screen (no dialog) — fixes crash when entering address from checkout
- [x] Auto-detect customer location on entry and show their area at the top of home
- [x] Cart: buy from more than one store (each store = separate order with its own delivery fee)
- [x] Pickup: respect store's pickup switch, show pickup code in My Orders / order details
- [ ] Pickup enabled per store — blocked: all stores have pickup switched off on the main server (backend team must enable)
- [x] New AAB v2.1.0 (versionCode 5) — rebuilt locally, verified with bundletool
- [x] Android back button/swipe works on every screen (v2.1.1)
- [x] New AAB v2.1.3 (versionCode 8) — local build, bundletool validated, signed with upload key; welcome screen every launch, OTP first login only, account screens refresh, tablet layouts
- [x] New AAB v2.1.4 (versionCode 9) — full native local build (adds camera/gallery for prescriptions), new icon, map pinch/zoom, bottom-bar fix
- [x] Forgot password screen: code to email/phone + new password
- [ ] Forgot password live — Nov 8 both official endpoints exist (validation HTTP 400), valid recovery returns HTTP 200 sent=true. Actual code receipt, password reset and new-password login await recipient verification; older missing-endpoint diagnosis is superseded.

- [x] ملف تسليم MD مجمّع للباك إند بتاريخ 2026-10-20، مع توثيق ربط الروشتات بالصيدلي وفصل المنفّذ عن المطلوب والتحقق.
- [x] استبدال قراءة AI باختيار/تصوير صورة مرفقة بسلة الصيدلية في الموقع والموبايل، وإيقاف إنشاء الطلب عند فشل رفعها.
- [ ] وصول الصورة مع الطلب للصيدلية — blocked: `/customer/prescriptions` returned 404; backend team must implement upload/order linkage, photo-only review/pricing and pharmacy view before end-to-end verification.
- [x] تحديث ملف التسليم إلى مراجعة يدوية للروشتات بدون AI، وتوضيح العقود والربط الناقص.

# Checkout fees & captain flow (2026-10-30)
- [x] Fees sheet (ⓘ) shows the real server quote for the current order: item count, products, delivery, tax, discount, total.
- [x] Captain notification + automatic order stages: already wired (server notifies captains; customer tracking listens live with 60s fallback).
- [ ] Full captain app with map — blocked: decide with user (rider/ is only a connection kit, needs its own app + Play listing).
- [ ] Sample captain account + live end-to-end order — blocked: captain accounts are created by the main server admin; a real order would charge a real store.

- [x] Nov 5 tester feedback: no false "session ended" on notifications/addresses, clearer AHO Plus, sample coupons removed, legal pages in-app, sections renamed (مطاعم/ماركت/صيدليات/كافيهات/أخرى) with HD square art, basket inside tabs with brand colours, Market/Pharmacy shortcuts filtered, full-square logo, profile name smaller, language picker simplified, full English dictionary rebuilt, dashboard (/admin) for home posters, launch ads, featured stores and flash deals. Needs new APK/AAB; native visuals unverified.
- [ ] First dashboard admin account — blocked: needs the staff email to grant the admin role.

## مهام جديدة (21 نوفمبر 2026)
- [x] ربط Resend من جديد بعد نقل المشروع لمساحة عمل جديدة (تم الربط)
- [x] تجهيز روابط المتاجر والمنتجات لمبرمج الباك إند (اتبعتت في الشات)
- [x] التأكد من ربط Resend على مساحة العمل الجديدة (تم الربط)
- [x] ربط Resend على مساحة العمل الجديدة (تم)
- [x] فصل العربي عن الإنجليزي بالكامل في تطبيق الموبايل (محتاج APK جديدة)

## Proxy request errors (22 November 2026)
- [x] Framework-level cancellations handled at both outer boundaries with JSON/no-store responses; 22 regression tests pass, browser probes return normal 401 JSON, onboarding renders and preview build OK. Signed-in retrieval remains unverified.
- [x] Protect both proxy paths against request/response interruptions and timeouts: 17 proxy/migration tests pass; browser probes return normal signed-out 401 JSON with no-store, preview build OK. Authenticated account retrieval was not tested; official backend credentials are unavailable for this request.

- [x] Reproduced cancelled proxy GETs causing framework eager-parser 500s. Raw proxy entry now bypasses parser: six isolated browser cancellations produce no new server errors; subsequent auth/cart reads return normal 401 JSON. Pharmacy page opens at user viewport without page errors; 24 regression tests and preview build pass. Signed-in cart permission remains an external backend rejection (preview logs 403).
- [x] Connect Resend in new workspace

- [x] Connect Resend in new workspace
- Connect Resend in the new workspace

## Test APK 2.2.9 (30 November 2026)
- [x] Built signed test APK v2.2.9 (versionCode 33) with the new login screen, fixed RTL direction and the removed blank transition frames; zipalign 16KB, signature matches the upload key, 185 mobile tests pass. Not tested on a physical device.

## Kiosk and Mart rider interfaces (2 December 2026)
- [x] Added operations funding request/contact and refresh, acceptance with confirmed funding/personal remainder, and advance/return-aware shift totals. 216 tests pass; isolated 360/390/1280px fixture request → contact → confirmed funding → accept → COD statement → review → back passes without page errors/overflow. Delivered revised v2 handoff. Real operations phone, transfer, no-penalty policy, native camera and wallet activation require the external rider app/official backend; no real money, APK or production deployment.
- [x] Prepare rider offer, picking, live proof and server-confirmed shift statement interfaces in the integration kit; no fabricated backend endpoints or customer orders.
- [x] Verify personal purchase reimbursement and workflow gates: 202 tests pass; isolated React Native Web fixture flow covers delivery/back, mart picking and pending settlement at 360/390/770/1280 widths with no page errors.
- [x] Deliver Arabic backend handoff with exact piaster contracts, separate product reimbursement/earnings, evidence and financial acceptance checks.
- [ ] Integrate in the external rider/store/customer apps and deploy the official backend extension — blocked by unavailable full rider app, official adapter implementation and authenticated rider/device checks.

- [ ] Connect Resend fresh in the new workspace and verify credentials — blocked: the user declined the connection card; no connection or verification was performed.

## بوابة الدخول حسب الصورة (5 ديسمبر 2026)
- [x] تحديث شاشة دخول العميل في الموبايل والمعاينة: رأس كحلي بالشعار الكامل، مساحة بيضاء، خانات فاتحة، زر دخول أزرق، إنشاء حساب مستقل، مع الحفاظ على الدخول والرجوع وRTL والترجمة.
- [x] فحص المعاينة على 320/360/390/1280px وروابط التسجيل والاستعادة وإظهار كلمة المرور والتحقق من الإدخال؛ ملفات APK/AAB السابقة لا تتغير، والشكل الأصلي على جهاز يحتاج نسخة جديدة للتحقق.

## Test APK 2.2.11 (7 December 2026)
- [ ] Build signed test APK v2.2.11 (versionCode 35) with onboarding touch fix, floating bottom bar and role-mismatch message; verify signature/16KB and deliver to Files.

## Customer visual polish and Home navigation (7 December 2026)
- [x] Embed licensed static Cairo typography and align main store cards to 16px corners, preserving commerce logic.
- [x] Correct double-reversed native bottom tabs for fixed right-to-left order; preview shows Home on the right.
- [x] Add room for Arabic login glyphs; Home resets all filters and list position on both clients, including a repeated tap.
- [x] 246 mobile tests pass; preview restaurant/market → Home and login appearance checked at 360/414/1280px without page errors. Native appearance on physical iPhone/Android remains unverified and requires a fresh binary; no APK was rebuilt in this request.

## Test APK 2.2.12 (7 December 2026)
- [x] Prepare latest customer source in a clean temporary staging folder; set version 2.2.12 / Android versionCode 36 without changing iOS buildNumber.
- [x] Run mobile regression tests: 249 pass / 0 fail in the clean staging environment.
- [ ] Rebuild APK 2.2.12: Gradle build succeeded but the sandbox restart wiped the build folder and Android tools before delivery; needs a fresh rebuild (will include address search).
- [ ] Verify package/version, signature parity with previous APK, bundled Cairo/video assets and archive integrity; deliver the APK for physical-device checks.
- [ ] Verify pin saving, native tab direction and maps on a physical Android phone — requires the user's device; delivery availability remains controlled by the official backend.

## Mapbox workspace move (7 December 2026)
- [x] Rechecked Mapbox after the workspace move: no connection was available; linked a fresh Mapbox connection successfully in this workspace.

## Mapbox address autocomplete (7 December 2026)
- [x] Add authenticated Egyptian address search through the linked Mapbox connection (live Arabic search for دمياط returned 5 real places).
- [x] Add suggestions to native and preview address forms; choosing a result moves the pin and fills the address, while service areas stay server-owned.
- [x] 8 web + 9 mobile search/translation/map tests pass; preview build OK. Signed-in browser click-through not run; native search needs a fresh APK.

## Store sharing app-only handoff (8 December 2026)
- [x] Add the exact www.aho-eg.com share host to Android verified links and iOS Associated Domains, with regression tests.
- [ ] Official aho-eg.com owner must replace store web pages with app/store handoff and supply valid Apple association plus App Store URL; Android Play signing verification and fresh installed Android/iPhone release checks are required. This project cannot deploy changes to that external website.

## 9 Dec requests
- [x] Driver chat screen + driver phone on order (waits on backend `/customer/orders/:id/rider-chat` and customer phone in rider app)
- [x] Invite share = Play Store link + referral code
- [x] Tap anywhere on welcome posters skips
- [x] Bottom bar: user chose to leave unchanged
- [ ] Pickup order shown "ملغي": server returned cancelled — backend to check (add to next backend file when user asks)
- [x] Mapbox linked in new workspace
- [x] Reconnect Mapbox after latest workspace move (16:01 UTC) — gateway test 200
- [x] Reconnect Mapbox after workspace move (12 Dec 10:19 UTC) — geocoding 200 + Arabic tile 200
- [ ] Rebuild test APK with language-direction fixes (previous build lost when the sandbox restarted)
