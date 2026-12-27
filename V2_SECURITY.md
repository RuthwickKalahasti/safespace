# Spark security and operations assessment

| Area | Candidate | Remaining |
|---|---|---|
| App Check | Optional provider initialized before SDK access | Register, verify quota, monitor and enforce in console separately |
| Customer verification | Email/password + verification; fresh Firebase UID; new booking/status/thread rules bound to verified owner | Production delivery and auth-domain checks; no phone OTP |
| Payment | Manual bank/UPI/cash reconciliation, transaction claim and audit; full-refund record after external refund | No automatic gateway/settlement/refund, which needs trusted payment backend and provider terms/fees. Old payment refs not pre-seeded; inspect prior records for duplicates |
| Expiry / cancellations | Server rules reject expired payment submissions, admin release for unpaid/uncollected cash, slot/proof checks | No scheduled expiration/cleanup; admin verifies no funds arrived then releases. Late payments need manual follow-up. |
| Confirmations/reminders | Private downloadable calendar event, existing messaging flow | No unattended email/SMS reminders; email quotas and sender setup require live check |
| Privacy/retention | Admin review, count, deletion of vent messages and thread, encrypted backup verification | No automatic retention or account deletion job; concurrent writes may create orphan messages; check descendants and associated records before marking deletion complete |
| Analytics/errors | Business-only by default, separate test records, local category-only diagnostics | No remote alerting/telemetry, no third-party tracker |
| Audit/UI | Emulator, browser, code checks, owner rules, checkout/account controls | Not an external security audit; live provider and manual payment proof still needed |

## Operating checklist
- Daily when accepting bookings: reconcile actual funds, review expired slots, handle late payments before release, check pending confirmations. Never mark payment/refund confirmed based on screenshot alone.
- Refunds: transfer/settle outside SafeSpace first, then record full refund once; partial refunds need separate manual handling. Check accounting trail, slot and payment records. Do not label refund complete until actually settled.
- Retention: owner reviews identified old records in admin. Confirm applicable retention obligations and user request; remove related private booking/contact data, status, messages and Auth identity where appropriate using console/admin process after checking dependencies, and verify no orphan children. Preserve necessary financial records separately and minimize identifiers. No bulk delete supplied; no legal retention period is asserted.
- Backup: use encrypted export, unique long passphrase stored separately; verify with backup-verify page on a trusted device. Loss of passphrase means no recovery. Inspect actual archive counts and run restore rehearsal in a separate local emulator before any production writes; no automatic restore.
- Rate limiting: client-side cooldown is bypassable; Firestore rules enforce structural constraints, ownership and expiry, but cannot provide robust IP throttling or scheduled workflows. App Check adds abuse resistance, not full DDoS prevention.
- No billing upgrade, no Functions, no scheduled cloud jobs, no payment provider integration. Spark quotas can limit access; monitor console usage. No unconditional guarantee of capacity or cost for third-party services.
