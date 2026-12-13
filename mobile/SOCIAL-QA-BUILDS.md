# Internal social-login QA builds

The `social-qa` EAS profile prepares a distinct Android APK and iOS ad hoc
IPA. These are not store releases. The native package IDs end in
`.socialqa`, OTA updates and live crash telemetry are disabled, and a missing
or production API/bridge URL aborts setup. Production profile defaults have not
been intentionally changed.

Provide in the dedicated Expo QA project's preview environment:
- `AHO_SOCIAL_QA_EAS_PROJECT_ID`: the separate Expo project `aho-social-qa`, with authorized build access.
- `AHO_SOCIAL_QA_API_URL`: the separate HTTPS AHO API ending in /api, with
  verified Google/Apple auth handlers and an isolated account database.
- `AHO_SOCIAL_QA_BRIDGE_URL`: the separate HTTPS QA bridge origin.
- `AHO_SOCIAL_QA_GOOGLE_WEB_CLIENT_ID` and `AHO_SOCIAL_QA_GOOGLE_IOS_CLIENT_ID`:
  public IDs from the QA OAuth project. Register the Android QA package and
  exact signing SHA-1; register the iOS QA bundle and reversed-url scheme.
  Add the test identity to the Google consent-screen test users where required.
- Provision Apple Sign In for the QA bundle, and approve iOS internal signing
  and device registration in the team's developer account. Don't put passwords,
  signing keys, or OAuth secrets in source control or chat.

After configuration, from mobile:
```sh
eas build --profile social-qa --platform android
eas build --profile social-qa --platform ios
```

Use a genuine, owner-controlled test Google account only after it is authorized
for the QA consent screen. For Apple, use an approved separate test identity
on the registered iPhone. First login should create exactly one customer in
the QA database; second login should reuse the customer ID. Check cancellation
and invalid proof without creating a customer. Capture a screenshot inside the
QA app after login, hiding tester identifiers and secrets. These steps do not
apply to web, which has no social login in the checked route, or to Apple on
Android, which this app does not implement.

Local checks without provider accounts:
```sh
bun --no-env-file qa/social-login-lab.ts
cd mobile && bun --no-env-file test test/social-auth.test.ts test/social-qa-config.test.ts
```
The fixtures create only in-memory customers. They are not Google accounts or
evidence of login on signed device builds.
