# v2.0.1 test report — candidate
- Firestore rules unchanged: 79 rule checks passed, including owner scope, expiry and payment rules.
- Real Auth + Firestore emulator: 3 integration checks passed after isolating fixture dates.
- Real SDK and actual data-layer implementation: 7 checks passed (registration/verification, reservation transaction, collision, UPI submission, signed-out denial, reset/new password, password-reauthenticated deletion).
- Smoke groups: 15 passed, including the scoped cooldown. Syntax checks passed.
- Confirmed v1.3.2 rules reject v2 fields by comparing allowed keys; actual transaction passes matching v2 rules. No live records altered.
- Browser: existing 39-check demo regression and new authenticated browser test prepared, but could not launch Chromium because this workspace lacked the executable and its download was denied. Neither browser suite is claimed as passed for v2.0.1. Auth action page visual flow, full customer UI, accessibility, email delivery, App Check, real settlement and production restore remain pending.
- Preview client block is a usability safeguard, not server-side rate limiting. Cooldown is 3 successful bookings per verified account on a given browser, not cross-device or robust server throttling. Legacy/demo limiter remains browser scoped.
- No paid services, no new production rules, no deployment. Email branding custom handler remains opt-in pending tests.
- Installer synthetic baseline: applied changed files; production-shaped config, firebase.json and rules remained byte-identical; repeat run no-op; modified source refused. No deployment.
