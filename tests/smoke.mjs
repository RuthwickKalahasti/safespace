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

// Pure server-policy checks run even without the Firebase emulator.
const {execFileSync}=await import('node:child_process');
execFileSync(process.execPath,[resolve(root,'tests/backend.cjs')],{stdio:'inherit'});
