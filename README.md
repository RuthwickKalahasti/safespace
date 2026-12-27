# SafeSpace
A responsive, independent peer-listening booking platform by Ruthwick Sai Kalahasti. It is not therapy, emergency support, or a medical service.

## Features
- Session selection, booking, availability, booking lookup and rescheduling
- Listener inbox, payment review, payout and income dashboard, encrypted backup and reset journal
- Firebase Hosting, Firestore rules, and a browser-only demonstration mode

## Run the public demonstration
From the repository directory: `python -m http.server 8080 --directory public` and open http://localhost:8080. Use synthetic records only. The demo does not connect to production Firebase. Demo admin password: `demo`. Do not attempt real payments or send real customer information. The demo privacy and terms pages are examples.

## Production release and recovery
This repository is the public showcase, NOT the authoritative production deployment directory. Keep the original production `public/config.js`, `firestore.rules`, legal contact pages, and Firebase project selection in a separate private versioned release archive. Never deploy these demo placeholders to production. Never commit payment account data, service-account keys, provider secrets, customer data, backup exports, or local auth state. Firebase web configuration is client-visible; it is not an authorization mechanism.

For every release: review changes → run local tests and Firebase emulator → commit → preview deploy → verify → production deploy → tag the tested code and retain its matching private production snapshot. To recover, check out the matching tag in a separate directory, restore the matching private production configuration, validate rules and preview, then deploy only the intended project. Hosting rollback alone does not roll back Firestore rules or data. Never restore a production database simply to roll back UI code.

## Testing
Install test dependencies with `npm --prefix tests install`. Start a Firestore emulator for an isolated demo project on port 8080, then `npm --prefix tests test`. The original production-candidate release passed 33 emulator checks and synthetic browser tests; the public demo config is a separate copy and must be verified again before use. Actual payment settlement, live authenticated flows, and delivery of notifications are not verified by these tests.

## Roadmap
Server-side abuse prevention and App Check; verified customer identity; payment gateway webhooks; expiring reservations; cancellations and refunds; reminders; retention and deletion; privacy-preserving operational metrics; error monitoring.

## v1.2 — Unified administrator experience
- Listener Login is visible in the customer navigation; private tools remain behind Firebase authentication and rules.
- The admin overview links to inbox, bookings, payment review, availability, payouts and encrypted backups within the same Hosting site.
- Payment review defaults to submitted payments awaiting verification; duplicate non-cash references are flagged and blocked in both review interfaces. This is a UI safeguard, not a server-side uniqueness guarantee.
- Admin session is locked after 15 minutes of inactivity in the same tab, including across payout navigation. Quick Exit initiates sign-out and immediately redirects after clearing session storage; backend authorization remains the Firestore rules. It is not a full device privacy guarantee.
- Manual verification is still required. No new paid service or automatic transaction is enabled.
- Deploy only the changed public files with the private production config intact; do not deploy the public demo config or rules. Browser and emulator CI must pass before production.

### v1.2.1 — admin usability and reporting

- Compact booking/message/payment references expand and copy the original full value; no identifier migration.
- Bounded details and payouts table cells; compact navigation; Quick Exit is a separate admin-header action, including payouts.
- Search bookings by name, contact, complete booking ID or UTR. Payment and session labels are separate; only applicable actions are shown.
- Rescheduling preserves the recorded payment state. Legacy "rescheduled" bookings with a payment submission require manual re-verification before completion; no historical data is migrated.
- An administrator can explicitly mark a booking as a test (reversible). The private `bookings.testBooking` flag excludes it from recorded revenue and income CSV; booking counts, booking export and encrypted backups retain it. No records are automatically classified. Reconcile reports against actual receipts; this is not a payment gateway.
- No changes to Firebase project configuration or rules. Keep existing production configuration. Preview hosting can share the production database; do not use real customer data for testing.

### v1.2.2 — customer payment layout and reference validation

- Payment recipient rows fill the available width without a QR image; with a QR image the layout adapts to narrow screens. Full checkout ID has its own copy row.
- New submissions require the 12-digit UPI RRN (not an app-specific ID), or a bank reference using 6–100 letters/digits/hyphens with at least one digit. Cash is in-person only. These checks are enforced in both client and Firestore creation rules, and do not verify actual receipt of funds.
- Existing payment records are untouched and remain visible. Submitted bookings retain the submitted amount and method locally and hide payment-changing controls. New submissions stay pending manual review.
- Production deployment must preserve the real Firebase configuration and admin UID. The sanitized repository includes demo configuration and demo rules; do not overwrite production config or rules with those files. Apply only the reference-validation clause to the existing production rules before deploying hosting and rules.

## v1.3 candidate — Spark-compatible hardening
This branch introduces an optional reCAPTCHA Enterprise App Check client, stronger booking and consent validation using Firestore's clock, atomic state checks, overlap protection and reschedule guards. See [the Spark rollout instructions](V1.3_SPARK_ROLLOUT.md). It does not add Cloud Functions or paid services, and does not implement server-side rate limiting or automated payment verification. The public demo config and rules UID remain placeholders, not deployment credentials.

## v1.3.1 candidate — corrective release
Successful-reservation-only browser cap, duplicate click guard, resume existing unpaid reservation, fresh checkout status checks, admin selection reset, owner-only guarded release of unpaid slots, consistent sticky Quick Exit and separate payment/session charts. See [v1.3.1 rollout](V1.3.1_ROLLOUT.md). This patch keeps v1.3 Spark rules unchanged and preserves the private production configuration.
