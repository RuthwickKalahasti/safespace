# SafeSpace — AI-assisted end-to-end web engineering

Personal portfolio project. Live baseline: v1.3.2. v2.0 candidate under review until deployed.
Live: https://safeplace-11e1b.web.app
Source: https://github.com/RuthwickKalahasti/safespace

Architecture: responsive JavaScript/HTML/CSS PWA → Firebase Hosting; Firebase Authentication → verified UID; Cloud Firestore → authorization and transactional reservation/payment records; owner-only admin and encrypted client-side backup. Payment uses external UPI/cash and owner reconciliation. No real customers or revenue claimed. No AI-powered feature is claimed: AI was used as an engineering collaborator.

Engineering highlights: versioned source and releases, preview deployment, isolation for regression testing, owner-scoped access, payment states, transactional slot protection, test-versus-business analytics and privacy-focused diagnostics. Spark plan constraints drove manual operational alternatives rather than pretending a paid backend was available.

Resume bullet (candidate stage): Developed and deployed a responsive Firebase booking/administration PWA using AI-assisted engineering, with Firestore security rules, manual payment reconciliation, encrypted backups, and versioned GitHub releases; extended the next release with verified customer identity and isolated emulator/browser regression tests.

Interview preparation: demonstrate the architecture and booking state diagram, explain why payment claims are not proof of bank settlement, show the rules tests, describe compatibility and rollback risks, explain how human review validated AI-generated changes. After actual v2 production deployment, update the version and test evidence, not before.
