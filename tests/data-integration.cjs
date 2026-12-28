// Execute the candidate data layer (including runTransaction) with real local SDKs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const app=require('firebase/app'),auth=require('firebase/auth'),firestore=require('firebase/firestore');
const code=fs.readFileSync(require('node:path').join(__dirname,'../public/data.js'),'utf8');
const modules={'firebase-app.js':app,'firebase-auth.js':{...auth,setPersistence:async()=>{}},'firebase-firestore.js':firestore};
const storeFactory=vm.runInNewContext(code.replace(/\bexport\s+/g,'').replace(/\bimport\(/g,'load(')+'\ncreateStore',{load:async url=>modules[url.split('/').pop()],location:{hostname:'127.0.0.1',href:'http://127.0.0.1:8765/safespace/'},URL,console,crypto:webcrypto,TextEncoder});
(async()=>{
 const cfg={firebase:{apiKey:'synthetic-key',projectId:'demo-aki-staging',authDomain:'localhost'},emulatorOnly:true,slots:['10:00 AM','11:30 AM','2:00 PM','4:00 PM','6:30 PM','8:00 PM','9:30 PM']};
 const store=await storeFactory(cfg);assert.equal(store.available,true);
 const email='data-'+Date.now()+'@example.invalid',pw='synthetic-password-123';
 try{
 await store.customerRegister(email,pw);let u=await store.customer();assert.equal(u.emailVerified,false);
 const code=async type=>(await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-aki-staging/oobCodes')).json()).oobCodes.filter(x=>x.email===email&&x.requestType===type).at(-1).oobCode;
 await auth.applyActionCode(auth.getAuth(),await code('VERIFY_EMAIL'));u=await store.customer(true);assert.ok(u.emailVerified);console.log('PASS actual data layer registration and refreshed verification');
 const now=Date.now(),date=new Date(now+19800000+20*86400000).toISOString().slice(0,10),id='SB-'+'X'.repeat(26),time='10:00 AM',key=date+'_1000AM';
 const b={id,name:'Synthetic',contact:email,contactType:'email',meeting:'virtual',mode:'Voice Call',language:'English',minutes:30,sessionName:'Test',amount:500,date,time,topic:'General Life',note:'',location:'',status:'new',createdAt:now,consent:{adult:true,version:'2026-12-26',at:now},riskFlag:false,ownerUid:u.uid,verifiedEmail:email};
 const s={status:'new',date,time,minutes:30,meeting:'virtual',mode:'Voice Call',language:'English',amount:500,createdAt:now,expiresAt:now+86400000,ownerUid:u.uid,contactHash:'a'.repeat(64)};
 const ops=[['create','slotLocks',key,{date,time,minutes:30}],['create','reservationProof',key,{bookingId:id}],['set','bookings',id,b],['set','bookingStatus',id,s],['set','threads',id,{type:'booking',createdAt:now,ownerUid:u.uid}]];
 await store.batch(ops);assert.equal((await store.getFresh('bookingStatus',id)).ownerUid,u.uid);console.log('PASS actual reservation transaction and verified owner lookup');
 await assert.rejects(store.batch(ops),e=>e.message==='already-exists');console.log('PASS actual transaction collision guard');
 await store.batch([['set','payments',id+'_PAY',{bookingId:id,method:'upi',utr:'123456789012',amountPaid:500,promo:'',createdAt:Date.now()}],['update','bookingStatus',id,{status:'pending',updatedAt:Date.now()}]]);
 assert.equal((await store.getFresh('bookingStatus',id)).status,'pending');console.log('PASS actual payment submission and pending status');
 await store.signOut();await assert.rejects(store.getFresh('bookingStatus',id),e=>e.code==='permission-denied');console.log('PASS signed-out booking denied');
 await store.customerReset(email);await auth.confirmPasswordReset(auth.getAuth(),await code('PASSWORD_RESET'),'synthetic-new-password');await store.customerSignIn(email,'synthetic-new-password');assert.equal((await store.customer(true)).uid,u.uid);console.log('PASS password reset and new password login');
 await assert.rejects(store.customerDelete('incorrect-password',u.uid));await store.customerDelete('synthetic-new-password',u.uid);assert.equal(await store.customer(),null);console.log('PASS deletion requires correct password');
 }finally{await app.deleteApp(app.getApp());}
})().catch(e=>{console.error(e);process.exitCode=1;});
