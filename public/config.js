// Public demo configuration. Never use this file for live customer bookings.
export const CONFIG = {
  demoMode: true,
  adminUid: 'DEMO_ADMIN_UID', siteName: 'SafeSpace',
  ownerName: 'SafeSpace Demo', ownerEmail: 'demo@example.invalid',
  whatsappNumber: '', upiId: 'DEMO-NOT-FOR-PAYMENT', upiMobile: '', upiQrImage: '',
  bank: { holder: '', number: '', ifsc: '', bank: '' },
  inPersonArea: 'Bengaluru',
  promoCodes: { FIRST100: 100 },
  slots: ['10:00 AM', '11:30 AM', '2:00 PM', '4:00 PM', '6:30 PM', '8:00 PM', '9:30 PM'],
  bookingWindowDays: 60, closedWeekdays: [],
  firebase: { apiKey: 'YOUR_API_KEY', authDomain: '', projectId: '', storageBucket: '', messagingSenderId: '', appId: '' },
  appCheckSiteKey: '',
  appCheckProvider: 'enterprise',
  emailjs: { publicKey: '', serviceId: '', clientTemplateId: '', ownerTemplateId: '' }
};
