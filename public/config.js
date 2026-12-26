// SafeSpace configuration. Edit this file only; everything else reads from it.
export const CONFIG = {
  siteName: 'SafeSpace',
  ownerName: 'Ruthwick Kalahasti',
  ownerEmail: 'ruthwicksai2001@gmail.com',          // you receive "new session registered" emails here
  whatsappNumber: '917330997427',         // country code + number, digits only (used for wa.me link)
  upiId: 'ruthwicksai@ybl',
  upiMobile: '+91-7330997427',
  upiQrImage: '',                          // e.g. 'upi-qr.png' placed in /public; blank shows a placeholder
  bank: { holder: '', number: '', ifsc: '', bank: '' },   // leave number blank to hide the Bank Transfer option
  inPersonArea: 'Bengaluru',               // shown to people choosing an in-person session
  promoCodes: { FIRST100: 100 },           // code: rupees off
  slots: ['10:00 AM', '11:30 AM', '2:00 PM', '4:00 PM', '6:30 PM', '8:00 PM', '9:30 PM'],
  bookingWindowDays: 60,
  closedWeekdays: [],                      // 0 = Sunday ... 6 = Saturday

  // Firebase web app config: Firebase console > Project settings > Your apps > Web app.
  // While apiKey starts with "YOUR_", the site runs in demo mode (data saved in this browser only).
  firebase: {
    apiKey: 'AIzaSyBkomzVgsPDy4L4_ooSaGUGW3VFS8rZCRk',
    authDomain: 'safeplace-11e1b.firebaseapp.com',
    projectId: 'safeplace-11e1b',
    storageBucket: 'safeplace-11e1b.firebasestorage.app',
    messagingSenderId: '442456606159',
    appId: '1:442456606159:web:df4d1c210b0d508279feba'
  },

  // Spam protection (Firebase App Check with reCAPTCHA v3). Paste your reCAPTCHA v3 SITE key here.
  // Setup steps: see README.md > "Spam protection". Leave blank to skip.
  appCheckSiteKey: '',

  // EmailJS (free tier, no server needed): https://dashboard.emailjs.com
  // Leave blank to skip emails. Template text is in EMAIL_TEMPLATES.md.
  emailjs: { publicKey: '', serviceId: '', clientTemplateId: '', ownerTemplateId: '' }
};
