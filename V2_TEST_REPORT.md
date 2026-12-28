# v2.0 candidate test evidence

All tests use synthetic data and local isolated/demo Firebase; no real payment or customer records.
- 79 Firestore rule checks passed (including owner restrictions and verified email, expiry, and payment audit/claim rules).
- 3 real Auth + Firestore emulator integration checks passed: unverified account denied, verification action code + refreshed Firebase token accepted, signed-out access denied. Emulator email is not proof of live mail delivery.
- 39 browser regression assertions passed, 4 mobile pages checked at 390px, zero page errors in final run. Demo browser mode is not a live Firebase provider test.
- 14 smoke groups passed (cryptographic backup, validation, reconciliation, refund guards, calendar and diagnostics).
- Installer: applied 12 changed files on synthetic v1.3.2, config and firebase.json byte-identical, UID retained; idempotent second run and unexpected-file refusal confirmed.

## Reproduce from candidate source
Install dependencies under tests, then run:
```
node tests/smoke.mjs
firebase emulators:exec --config firebase.emulator.json --project demo-aki-staging --only auth,firestore "node tests/firestore-rules.cjs && node tests/auth-integration.cjs"
```
Use tests/browser.cjs with a local HTTP server and Playwright as described in tests/README.md. Never use the live project URL for automated synthetic writes.

Not verified: live customer email deliverability, App Check provider/enforcement, real payment/refund, production restore, full third-party security audit. This is a release candidate, not a production release.
