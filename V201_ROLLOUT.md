# SafeSpace v2.0.1 corrective release candidate
Based on GitHub candidate commit 32e0b924ac20bba3657c56ab04e82f93fe58169a. No production changes or billing upgrade. v2.0.1 uses the same v2.0 Firestore rules. The v1.3.2 production rules reject the new ownerUid/verifiedEmail/expiry fields, so mixed-version preview booking attempts cannot serve as valid acceptance tests.

## Install
Extract ZIP into Downloads\SafeSpace_v2.0.1_Spark_Update, with tools/public/isolated directly inside. In CMD:
```
node "%USERPROFILE%\Downloads\SafeSpace_v2.0.1_Spark_Update\tools\apply-v201.cjs" "%USERPROFILE%\Downloads\Aki_Websites_Tested_Release\aki_workspace\safespace"
```
The installer validates v2.0 baseline and v2.0.1 candidate hashes, preserves real config, UID, rules and firebase.json, and creates a timestamped private backup. Do not deploy if STOP. Do not upload private backups.

## Preview (visual/read-only)
```
cd /d "%USERPROFILE%\Downloads\Aki_Websites_Tested_Release\aki_workspace\safespace"
firebase hosting:channel:deploy aki-preview --project safeplace-11e1b --expires 7d
```
Ctrl+F5. The preview shares real Firebase Auth and Firestore. Account changes, data writes and payments are deliberately blocked by the client; existing test account sign-in and read-only inspection are permitted. This is not a server security boundary. Never send real money from a preview. Do not deploy rules just to make preview writes work.

## Full isolated test (before production)
The isolated directory has a complete public demo source, synthetic config, emulator rules and automated tests. It never uses your real project. Install Java as required by Firebase emulator (if not installed). In CMD:
```
cd /d "%USERPROFILE%\Downloads\SafeSpace_v2.0.1_Spark_Update\isolated"
npm --prefix tests install
cd tests
npx playwright install chromium
cd ..
node tools/run-v201-tests.cjs
```
This starts local HTTP on 8765 and Auth/Firestore emulators (9099/8080) with project demo-aki-staging, runs security rules, SDK transaction, demo and authenticated browser tests. Do not use real credentials. If you already have a compatible Chromium installation, set CHROME_EXECUTABLE to its executable path instead. Browser tests not completed in the development executor because Chromium binary was absent and download denied. Share errors, not passwords or codes.

## Email branding
Customer verification and reset now supply a return URL. auth-action.html implements a branded handler for verifyEmail, resetPassword and recoverEmail, validates project key and action code, removes token from displayed URL, and never follows arbitrary continueUrl. It has not been browser-tested in this environment; keep Firebase's default action handler until isolated tests and controlled production tests succeed. ONLY after deployment and testing, in Firebase Authentication > Templates, customize project/app name and email content where available, and set custom action URL to https://safeplace-11e1b.web.app/auth-action.html. This affects the project's email actions including administrator password resets; test all supported modes and restore default handler if any fail. Do not promise inbox placement: spam filtering is external. App Check console activation remains a separate gate; do not add billing or enforce until monitored.

## Cutover
Existing live v1.3.2 stays in place until test acceptance, private backup verification, billing/Auth/App Check console review, CI review and explicit production authorization. Deploy hosting and v2 rules together in a maintenance window only after approval. Once owner-bound v2 data exists, do not blindly revert to old rules. Use V2_ROLLOUT.md security/rollback guidance.
