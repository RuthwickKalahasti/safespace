// Dependency-free tests on source functions and fixture calculations; no production data/network.
import {readFile,readdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const pub=resolve(root,'public');
const app=await readFile(resolve(pub,'app.js'),'utf8');
const lines=names=>app.split('\n').filter(l=>names.some(n=>l.startsWith('const '+n+' =')||l.startsWith('async function '+n+'('))).join('\n');
const f=runInNewContext(lines(['rid','norm','sha','iso','istNow','slotMins','price'])+'\n;({rid,norm,sha,iso,istNow,slotMins,price})',{crypto:webcrypto,TextEncoder,Date,Uint8Array,Math});
const ids=Array.from({length:100},()=>f.rid(26));
assert.equal(new Set(ids).size,100);assert(ids.every(x=>/^[A-HJ-NP-Z2-9]{26}$/.test(x)));
assert.equal(f.price(45),750); assert.equal(f.price(120),2000);
assert.equal(f.norm('+91 99999 99999'),'9999999999');assert.equal(f.norm('a-b@example.invalid'),'a-b@example.invalid');
assert.equal(f.slotMins('11:30 AM'),690);assert.equal(f.slotMins('9:30 PM'),1290);
const overlap=(a,b,ad,bd)=>f.slotMins(a)<f.slotMins(b)+bd&&f.slotMins(b)<f.slotMins(a)+ad;
assert.equal(overlap('10:00 AM','11:30 AM',120,30),true);assert.equal(overlap('10:00 AM','11:30 AM',90,30),false);
assert.notEqual(await f.sha('SB-A:a-b@example.invalid'),await f.sha('SB-B:a-b@example.invalid'));
console.log('PASS: code generation, prices, contact normalization, salted contact hashes and interval boundary cases');
const storeCode=await readFile(resolve(pub,'data.js'),'utf8');
const {createStore}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
const unavailable=await createStore({});
assert.equal(unavailable.available,false);
await assert.rejects(unavailable.batch([]),/unavailable/);
console.log('PASS: no automatic demonstration mode without explicit config');
const backupCode=await readFile(resolve(pub,'backup-crypto.js'),'utf8');
const {encryptBackup}=await import('data:text/javascript;base64,'+Buffer.from(backupCode).toString('base64'));
const backup={test:'synthetic only',records:[1,2]},pass='synthetic test password';
const enc=await encryptBackup(backup,pass);
const sub=webcrypto.subtle, b64=s=>Buffer.from(s,'base64');
const mat=await sub.importKey('raw',Buffer.from(pass),'PBKDF2',false,['deriveKey']);
const key=await sub.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:b64(enc.salt),iterations:enc.iterations},mat,{name:'AES-GCM',length:256},false,['decrypt']);
assert.deepEqual(JSON.parse(Buffer.from(await sub.decrypt({name:'AES-GCM',iv:b64(enc.iv)},key,b64(enc.data))).toString()),backup);
const bad=b64(enc.data);bad[0]^=1;await assert.rejects(sub.decrypt({name:'AES-GCM',iv:b64(enc.iv)},key,bad));
console.log('PASS: backup encryption round trip and tamper rejection');

const {paymentRefKey, ADMIN_IDLE_MS}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
assert.equal(paymentRefKey({method:'upi',utr:' ab 123 '}),'AB123');
assert.equal(paymentRefKey({method:'cash',utr:'CASH'}),'');
assert.equal(ADMIN_IDLE_MS,900000);
console.log('PASS: payment reference normalization and inactivity policy');

const adminUI=await import('data:text/javascript;base64,'+Buffer.from(await readFile(resolve(pub,'admin-ui.js'),'utf8')).toString('base64'));
assert.equal(adminUI.shortRef('SB-'+'A'.repeat(26)),'SB-AAAAA…AAAAA');
assert.match(adminUI.referenceHTML('<script>abc</script>'),/&lt;script&gt;/);
assert.equal(adminUI.paymentState('rescheduled',true),'review');
assert.equal(adminUI.canComplete('rescheduled',true),false);
assert.equal(adminUI.isReportablePaid({status:'completed',testBooking:true}),false);
assert.equal(adminUI.isReportablePaid({status:'confirmed'}),true);
assert.equal(adminUI.matchesBooking({pay:{utr:'ABCD123'}},'abcd'),true);
console.log('PASS: compact reference escaping, payment states and test reporting policy');

const {validPaymentReference}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
assert.equal(validPaymentReference('upi','123456789012','virtual'),true);
assert.equal(validPaymentReference('upi','ABCDEFGHIJKL','virtual'),false);
assert.equal(validPaymentReference('upi','1234567890123','virtual'),false);
assert.equal(validPaymentReference('bank','TESTBANK202612270000001','virtual'),true);
assert.equal(validPaymentReference('bank','BANKONLY','virtual'),false);
assert.equal(validPaymentReference('cash','CASH','virtual'),false);
assert.equal(validPaymentReference('cash','CASH','inperson'),true);
console.log('PASS method-specific payment references');

const {bookingWait,recordBooking}=await import('data:text/javascript;base64,'+Buffer.from(await readFile(resolve(pub,'safety.js'),'utf8')).toString('base64'));
const map=new Map(), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
const base=10000000;
storage.setItem('ss_rate_booking',JSON.stringify([base,base,base]));
assert.equal(bookingWait(storage,base),0);
recordBooking(storage,base);recordBooking(storage,base+1000);recordBooking(storage,base+2000);
assert.equal(bookingWait(storage,base+2000),60);
assert.equal(bookingWait(storage,base+3600000),0);
console.log('PASS successful-reservation counter, ignores legacy failures and expires after one hour');
const {unpaidReleaseOps}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
const b={date:'2027-01-01',time:'10:00 AM',minutes:30,status:'new'}, l={date:b.date,time:b.time,minutes:30}, proof={bookingId:'fixture'};
assert.equal(unpaidReleaseOps('fixture',b,b,null,l,proof).length,4);
assert.throws(()=>unpaidReleaseOps('fixture',b,{...b,status:'pending'},{},l,proof),/no longer eligible/);
assert.throws(()=>unpaidReleaseOps('fixture',b,b,null,l,{bookingId:'other'}),/ownership/);
assert.throws(()=>unpaidReleaseOps('fixture',b,b,null,null,proof),/ownership/);
console.log('PASS unpaid release guard refuses payment, changed state or unverified slot ownership');
assert.equal(adminUI.paymentStatusText('pending',true,'cash'),'Cash due — verify receipt');
assert.equal(adminUI.paymentStatusText('pending',false),'Needs reconciliation');
assert.equal(adminUI.paymentMethodLabel(null),'Not submitted');
assert.equal(adminUI.needsReview('new',true),false);
assert.equal(adminUI.isReportablePaid({status:'pending',method:'cash'}),false);
console.log('PASS cash due, missing records, and no unverified revenue');

// Test the actual SDK initialization sequence against isolated SDK stubs.
const calls=[];
const modules={
 'firebase-app.js':{initializeApp:()=>{calls.push('app');return {};}},
 'firebase-firestore.js':{getFirestore:()=>{calls.push('firestore');return {};}},
 'firebase-auth.js':{getAuth:()=>{calls.push('auth');return {};},setPersistence:async()=>calls.push('session')},
 'firebase-app-check.js':{ReCaptchaEnterpriseProvider:class {constructor(key){calls.push('enterprise:'+key);}},ReCaptchaV3Provider:class {constructor(key){calls.push('v3:'+key);}},initializeAppCheck:(app,opts)=>{assert.equal(opts.isTokenAutoRefreshEnabled,true);calls.push('appcheck');}}
};
const sdkStore=runInNewContext(storeCode.replace(/\bexport\s+/g,'').replace(/\bimport\(/g,'mockImport(')+'\ncreateStore',{mockImport:async url=>modules[url.split('/').pop()],console:{error:()=>{}}});
for(const provider of ['enterprise','v3']){
 calls.length=0;const store=await sdkStore({firebase:{apiKey:'synthetic'},appCheckSiteKey:'synthetic-key',appCheckProvider:provider});assert.equal(store.available,true);assert.deepEqual(calls,['app',provider+':synthetic-key','appcheck','firestore','auth','session']);
}
calls.length=0;assert.equal((await sdkStore({firebase:{apiKey:'synthetic'}})).available,true);assert.deepEqual(calls,['app','firestore','auth','session']);
calls.length=0;assert.equal((await sdkStore({firebase:{apiKey:'synthetic'},appCheckSiteKey:'synthetic-key',appCheckProvider:'wrong',demoMode:true})).available,false);assert.deepEqual(calls,['app']);
console.log('PASS App Check optional, provider initialization before Firestore/Auth, invalid config fails closed');
const {decryptBackup}=await import('data:text/javascript;base64,'+Buffer.from(backupCode).toString('base64'));
const validBackup={app:'SafeSpace',collections:{bookings:[{id:'fixture'}]},threadMessages:{}};
const encrypted=await encryptBackup(validBackup,pass);
assert.deepEqual(await decryptBackup(encrypted,pass),validBackup);
await assert.rejects(decryptBackup(encrypted,'wrong test password'));
await assert.rejects(decryptBackup({...encrypted,iterations:1},pass));
console.log('PASS encrypted archive verifier: correct key, wrong key and format rejection');
const {verificationOps,paymentClaimId}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
const booking={status:'new',amount:500,meeting:'virtual'}, status={status:'pending',amount:500}, payment={bookingId:'fixture',method:'upi',utr:'123456789012',amountPaid:500,promo:''};
const claim=await paymentClaimId(payment);
assert.equal(claim.length,64);
assert.equal(verificationOps('fixture',booking,status,payment,null,claim).length,4);
assert.throws(()=>verificationOps('fixture',booking,status,payment,{},claim),/claimed/);
assert.throws(()=>verificationOps('fixture',booking,status,{...payment,amountPaid:1},null,claim),/match/);
assert.throws(()=>verificationOps('fixture',booking,{...status,status:'confirmed'},payment,null,claim),/changed/);
console.log('PASS payment reconciliation atomic operation guards');
const {calendarEvent,recordDiagnostic,diagnostics}=await import('data:text/javascript;base64,'+Buffer.from(await readFile(resolve(pub,'operations.js'),'utf8')).toString('base64'));
assert.match(calendarEvent('2027-01-02','10:00 AM',30),/DTSTART:20270102T043000Z/);
recordDiagnostic('payment',storage);recordDiagnostic('private customer data',storage);
assert.equal(diagnostics(storage).payment,1);assert.equal(Object.keys(diagnostics(storage)).length,6);
console.log('PASS private calendar reminder and category-only diagnostics');
const {refundOps}=await import('data:text/javascript;base64,'+Buffer.from(storeCode).toString('base64'));
const rb={...booking,status:'confirmed',date:'2027-01-02',time:'10:00 AM',minutes:30}, rs={...rb}, lock={date:rb.date,time:rb.time,minutes:30};
assert.equal(refundOps('fixture',rb,rs,payment,null,lock,{bookingId:'fixture'}).length,5);
assert.throws(()=>refundOps('fixture',rb,rs,payment,{},lock,{bookingId:'fixture'}),/eligible/);
assert.throws(()=>refundOps('fixture',rb,rs,payment,null,lock,{bookingId:'other'}),/ownership/);
console.log('PASS manual full-refund record guards');

// New per-customer successful-reservation limiter is local UX, not server authentication.
const isolated=new Map(), scopedStorage={getItem:k=>isolated.get(k),setItem:(k,v)=>isolated.set(k,v)};
for(let i=0;i<3;i++)recordBooking(scopedStorage,base+i,'customer-A');
assert.equal(bookingWait(scopedStorage,base+1000,'customer-A'),60);
assert.equal(bookingWait(scopedStorage,base+1000,'customer-B'),0);
console.log('PASS customer-scoped successful reservation cooldown');
