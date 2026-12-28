# SafeSpace local regression tests
All tests use synthetic records, never production Firebase.
- `node tests/smoke.mjs`: dependency-free checks.
- From the repository root, `npm --prefix tests install`, then `npx --prefix tests playwright install chromium`.
- For Firestore, start `firebase emulators:start --only firestore --project demo-aki-staging` on port 8080, then run `npm --prefix tests test` in a second terminal.
- For browser tests, copy public to a temporary directory named safespace; serve its parent on port 8765 (e.g. `python -m http.server 8765 --bind 127.0.0.1`). Run `npm --prefix tests run browser` from the repo root. CHROME_EXECUTABLE and CHART_JS may specify installed Chromium and Chart.js.
Never run these scripts against a live project or real customer account. The browser test exercises manual synthetic payment submission, not real settlement. If Chart.js is unavailable the dashboard metrics still run but chart rendering is not verified.

## Candidate v2.0.1
Run `node tools/run-v201-tests.cjs` from the synthetic repository root after installing dependencies and Playwright Chromium. This serves only the bundled demo configuration and runs against Auth and Firestore emulators. The actual browser-auth suite intercepts Firebase SDK modules with pinned local copies and blocks external requests; it never uses production data.
