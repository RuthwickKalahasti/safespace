# SafeSpace

Static site (HTML/CSS/vanilla JS, no build step) + Firebase Firestore/Auth/Hosting + EmailJS for emails.
Works on Firebase's free Spark plan.

Without Firebase keys it runs in **demo mode** (data in the browser's localStorage, admin password `demo`).

## Files
- `public/index.html`, `styles.css`, `app.js` - the site (6 screens, hash routes: `#home #share #journal #book #pay #about #check #crisis #admin`)
- `public/config.js` - **the only file you edit**: your name, email, WhatsApp, UPI, bank, Firebase keys, EmailJS keys
- `public/i18n.js` - English, Telugu, Tamil, Hindi, Kannada strings
- `public/data.js` - Firebase / demo data layer
- `firestore.rules` - security rules (visitors can only create; only you can read personal data)
- `EMAIL_TEMPLATES.md` - the two EmailJS templates

## Go live (about 20 minutes)
1. **Firebase project**: https://console.firebase.google.com > Add project.
2. **Firestore**: Build > Firestore Database > Create (production mode, region `asia-south1` Mumbai).
3. **Auth**: Build > Authentication > Get started > Email/Password > Enable. Users > Add user (your email + strong password). Copy the **User UID**.
4. Put that UID in `firestore.rules` (replace `REPLACE_WITH_ADMIN_UID`).
5. **Web app keys**: Project settings > Your apps > Web (</>) > register > copy the `firebaseConfig` values into `config.firebase`.
6. **Emails (EmailJS, free 200/month)**: https://dashboard.emailjs.com > Email Services > add Gmail > copy Service ID.
   Create the two templates in `EMAIL_TEMPLATES.md`, copy their IDs, and Account > Public Key into `config.emailjs`.
   Account > Security: add your site domain to allowed origins.
7. Fill your name, email, WhatsApp, UPI, bank details in `config.js` (optional: put a `upi-qr.png` in `public/` and set `upiQrImage`).
8. Deploy:
   ```
   npx firebase-tools login
   npx firebase-tools use --add          (pick your project)
   npx firebase-tools deploy --only hosting,firestore:rules
   ```
   Site is live at `https://<project-id>.web.app`. Your inbox is `https://<project-id>.web.app/#admin`.

## What happens on a booking
1. Visitor picks duration (₹500-₹2,000), Virtual (Voice/Text/Video) or In Person (with area), language, date, slot, details.
2. "Proceed to Payment" atomically locks the slot (no double booking), saves the booking, and sends:
   - you: "New session registered" with name, contact, virtual/in-person, mode, slot, amount
   - them (if they gave an email): "Your session is confirmed"
3. They pay by UPI/bank (or choose cash for in-person), enter UTR, optional screenshot, or send it on WhatsApp.
4. In `#admin` you see it live, click **Mark Paid & Confirmed** (sends them a payment-confirmed email), reply in chat, reschedule, or block dates/hours.

## Notes
- WhatsApp-number bookings get no email (WhatsApp messages need the Business API); reply to them from the inbox link.
- Screenshots are compressed and stored in Firestore (Firebase Storage now needs the paid Blaze plan).
- You are collecting sensitive personal data. Keep the privacy promise on the About page accurate, delete data on request, and consider India's DPDP Act obligations.

## Running it day to day (added 24 Dec 2026)

### Redeploy after any change
```
cd C:\Users\krksai\.aki\aki_workspace\safespace
C:\Users\krksai\.aki\bin\bun.exe x firebase-tools deploy --only hosting,firestore:rules --project safeplace-11e1b
```

### Privacy, terms and consent
- `public/privacy.html` and `public/terms.html` are linked in every footer and in the booking and share forms.
- Visitors must tick "I'm 18 or older and agree..." before booking or sending. The database rejects bookings and messages without this consent record.
- Edit the refund rules in `terms.html` section 4 if you change your policy. Have a lawyer or CA review both pages when you can.

### Crisis handling
- Read `CRISIS_PROTOCOL.md`.
- Messages and booking notes with crisis words show a gentle helpline card to the visitor before sending, and a red **Crisis words** badge in your admin inbox. The owner email subject starts with "CHECK NOTE".

### Spam protection
Already on: a hidden honeypot field (bots fill it, people don't), a per-browser limit (3 bookings or 5 messages per hour), and strict database rules.
To add Google's invisible bot check (App Check, free):
1. https://www.google.com/recaptcha/admin/create : type **reCAPTCHA v3** (score based), domains `safeplace-11e1b.web.app` and `safeplace-11e1b.firebaseapp.com`. Copy the **Site key** and **Secret key**.
2. Firebase console > App Check > Apps > SafeSpace Web > reCAPTCHA v3 > paste the **Secret key** > Save.
3. Paste the **Site key** into `config.js` as `appCheckSiteKey`, redeploy.
4. Wait 1-2 days, check App Check > APIs > Cloud Firestore shows most requests as "Verified", then click **Enforce**. (Enforcing before step 3 is live would block your own site.)

### Emails (EmailJS)
1. Sign up at https://www.emailjs.com (free).
2. Email Services > Add New Service > Gmail > connect ruthwicksai2001@gmail.com. Copy the **Service ID**.
3. Email Templates > create two templates using the text in `EMAIL_TEMPLATES.md`: one for you (new booking alert), one for the visitor (confirmation). In each template set **To Email** to `{{to_email}}` and **Subject** to `{{subject}}`. Copy both **Template IDs**.
4. Account > General > copy the **Public Key**.
5. Account > Security: add `safeplace-11e1b.web.app` to allowed origins.
6. Send the 4 values to Aki (or paste them in `config.js` > `emailjs`), then redeploy.

### Backups
Payouts dashboard > **Download full backup** (JSON of all bookings, payments, messages, feedback). The bar turns amber after 30 days. Save each file to Google Drive. Firestore deletions cannot be undone.

### Income records
Payouts dashboard > **Income records**: month-by-month paid sessions and income split by UPI/bank/cash for each Indian financial year (April-March). **Income CSV** includes every paid booking with its UTR for your tax return. Show it to a CA; this is not tax advice.
