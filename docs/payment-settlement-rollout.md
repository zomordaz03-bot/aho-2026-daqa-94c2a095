# AHO payment settlement — staging and release gate

The EasyKash callback confirms a charge, not delivery of its effect. Web,
Android and iOS now treat only the bridge's explicit settled receipt as success.
The bridge checks the signed-in owner, persists a short lease, and marks the
intent settled after an authoritative order or wallet result. The mobile resume
worker and web foreground watcher recover paid intents with the same reference.
Legacy claimed rows have no positive receipt; reconcile them manually against
the gateway and upstream ledger. Do not bulk reset or replay them.

## Before enabling or merging

1. Use an isolated AHO API/database, a separately isolated Supabase project,
   dedicated EasyKash test credentials and callback, and test accounts/orders.
   Set `AHO_PAYMENT_STAGING_API_URL` and `AHO_PAYMENT_STAGING_RETURN_ORIGIN` on the
   staging bridge. Never point staging at live users or use live credentials.
   The native staging build must explicitly target the isolated bridge using
   its staging configuration; the checked-in app targets the existing bridge.
2. With test credentials, confirm callback authenticity, amount, currency,
   reference and state transitions using signed/test provider evidence. Compare
   both wallet and order downstream contracts with actual responses. Confirm
   Drizzle 0007 and the verified Plus trigger are active.
3. Prove durable idempotency of the authoritative order-pay and wallet-topup
   writes including two simultaneous calls and a reply lost after commit. The
   bridge cannot make two separate databases atomic. Confirm exactly one
   order-payment effect or wallet ledger entry, with the same reference.
4. Set `EASYKASH_UPSTREAM_IDEMPOTENCY_VERIFIED=true` **only in the verified
   environment**. Otherwise the bridge will not start new order/wallet EasyKash
   sessions or apply those outstanding effects. An old unverified claim always
   stays in review. Staging and production must be verified independently.
5. Exercise success, cancel, decline, kiosk delay, invalid and duplicate callbacks,
   return URL, loss/reconnect after provider confirmation, multiple tabs, app kill
   and resume, account switch, and wallet/order ledger read-back. Use real
   Android and iOS test devices as well as web. Check existing paid/claimed
   orders separately. Release the bridge and clients in coordination; old cached
   clients can interpret a gateway-only state incorrectly.
6. Do not merge or publish from an unverified sandbox. Preserve pending intents
   on rollback and reconcile by reference; never reset them blindly.

Local mocked tests validate application transitions and serialization, not the
payment provider or deployment. Expo exports are bundles, not device tests.

## Run the isolated AHO Payment Lab

Install the repository's locked dependencies and run:

```sh
bun --no-env-file qa/payment-lab.ts --verify
bun --no-env-file qa/payment-lab.ts
```

The first command runs a matrix over a real loopback HTTP server. It exercises
the production settlement functions, the web receipt interpreter and the
shared Android/iOS payment adapter, with an in-memory ledger and injected
provider/downstream responses. The second prints a loopback URL for an
interactive browser demo. It never connects to the EasyKash API, does not
collect card data, and does not use customer accounts or a live database.
Restart it to reset fixtures. Don't expose its port publicly.

The matrix covers order, top-up, and Plus success; pending or declined
payments; amount mismatch; duplicate callbacks; cross-account isolation;
concurrent attempts; and lost responses after commit for wallet/order.
The Android/iOS rows both run the common app payment logic. They are not
emulator, APK/IPA, browser-return, or physical-device results.

Real device/merchant acceptance still requires the isolated AHO/Supabase
project and a provider-approved **test** merchant configuration. After those
are available, create non-store builds pointing only at the test bridge;
validate actual browser return, background/restart, network changes, Arabic
and English states, and ledger reconciliation before any release.

### Reopen the original hosted session

The client asks the authenticated bridge for a fresh status and can only reopen
the stored URL on the same owner/reference while the intent is pending and
within its window. It never starts a replacement payment from the reopen action.
Enable `EASYKASH_SAFE_SESSION_REOPEN_VERIFIED=true` only after confirming with the
test merchant that opening the identical hosted page is single-use even when
the callback is delayed. Paid, declined, expired, and unverified sessions never
return a reopen URL. This flag is independent of the upstream settlement gate.
