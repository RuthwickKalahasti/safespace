# SafeSpace v2.0 Spark candidate — safe rollout

Baseline: released v1.3.2, commit 2b27dde75e761bcc1575e8d6a32974ecad3b86b3. Candidate only: no production deployment or billing changes.

## 1. Install on Windows
Extract the ZIP into Downloads\SafeSpace_v2.0_Spark_Update (the ZIP contains tools and public directly, not a second enclosing folder). Run in CMD:
```
node "%USERPROFILE%\Downloads\SafeSpace_v2.0_Spark_Update\tools\apply-v20.cjs" "%USERPROFILE%\Downloads\Aki_Websites_Tested_Release\aki_workspace\safespace"
```
If STOP, do not deploy; share the error, not private config. Installer validates both baseline and candidate SHA256, preserves firebase.json, config.js and the actual UID, and saves a private timestamped backup outside public. Never upload backups, personal config, customer records or credentials to GitHub or Hosting.

## 2. Console verification
Keep Spark; do not add a billing account. Confirm Authentication > Sign-in method > Email/Password enabled, authorized domain includes production, password policy appropriate and verification/password reset templates configured. Test delivery using a controlled email account only during an authorized rollout. No SMS or email-link sign-in is used. The account must be verified before new bookings; old booking status access is compatible with existing bearer-reference protections.

## 3. App Check (separate activation gate)
Existing optional App Check client initialization supports enterprise or v3. Read https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider and https://firebase.google.com/docs/app-check/enable-enforcement. Register the existing Firebase web app and authorized domain from the console, use a free-quota-compatible key, insert only the public site key and correct provider in private public/config.js. Do not enable billing. If registration requires billing or has unclear costs, stop. Deploy client before enforcing, observe valid/invalid requests and quota, verify customer/admin/backup functions, and only later enable Firestore enforcement. Do not commit production config or debug tokens. No App Check enforcement was activated by this candidate; cannot test real provider tokens in isolated emulator. Maintain an emergency disable-enforcement runbook.

## 4. Preview (layout only)
```
cd /d "%USERPROFILE%\Downloads\Aki_Websites_Tested_Release\aki_workspace\safespace"
firebase hosting:channel:deploy aki-preview --project safeplace-11e1b --expires 7d
```
Preview shares production Auth/Firestore, not an isolated backend. The old production rules do not support v2 bookings; do NOT create accounts/bookings, verify payments, send real customer communications, change records, or deploy v2 rules merely to test preview. Check layout, navigation, responsiveness, and links. Use local emulator for data operations. A complete test source (with demo config) belongs in the GitHub candidate branch, not this private patch. See V2_TEST_REPORT.md.

## 5. Production gate
Before go-live: review candidate PR, ensure CI isolated tests pass, take encrypted private backup and verify it, verify console configuration, plan safe rollback, and explicitly authorize the release. Deploy hosting and rules together, with real config/UID preserved, during maintenance (Firebase does not make those deployments atomically). Verify both release outputs and perform controlled smoke tests, including verified email, booking, manual payment confirmation, cancellation and sign-out. Do NOT deploy now merely because a preview looks good.
```
firebase deploy --only hosting,firestore:rules --project safeplace-11e1b
```
If failed, stop new bookings during recovery; avoid blindly reverting rules. Before creating any v2-owned data, the previous full release can be restored. After v2-owned data exists, older rules may expose owner-bound records via bearer access: preserve v2 ownership restrictions and roll forward or use a reviewed compatibility rollback. Keep actual refund/payment records intact. Never use demo rules in production.
