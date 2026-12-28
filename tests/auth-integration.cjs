// Local Auth + Firestore emulator only. Never run against a real project.
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase/app');
const {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,sendEmailVerification,applyActionCode,reload,getIdTokenResult,signOut}=require('firebase/auth');
const {getFirestore,connectFirestoreEmulator,writeBatch,doc,getDocFromServer}=require('firebase/firestore');
(async()=>{
 const projectId='demo-aki-staging', app=initializeApp({apiKey:'synthetic-key',projectId,authDomain:'localhost'});
 const auth=getAuth(app),db=getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);
 const email='synthetic-'+Date.now()+'@example.invalid';const {user}=await createUserWithEmailAndPassword(auth,email,'synthetic-password-only');
 try{
  assert.equal(user.emailVerified,false);
  const now=Date.now(),date=new Date(now+19800000+10*86400000).toISOString().slice(0,10),id='SB-'+'R'.repeat(26),key=date+'_1000AM';
  const booking={id,name:'Synthetic',contact:email,contactType:'email',meeting:'virtual',mode:'Voice Call',language:'English',minutes:30,sessionName:'Test',amount:500,date,time:'10:00 AM',topic:'General Life',note:'',location:'',status:'new',createdAt:now,consent:{adult:true,version:'2026-12-26',at:now},riskFlag:false,ownerUid:user.uid,verifiedEmail:email};
  const status={status:'new',date,time:booking.time,minutes:30,meeting:'virtual',mode:'Voice Call',language:'English',amount:500,createdAt:now,expiresAt:now+86400000,ownerUid:user.uid,contactHash:'a'.repeat(64)};
  const reserve=()=>{const batch=writeBatch(db);batch.set(doc(db,'slotLocks',key),{date,time:booking.time,minutes:30});batch.set(doc(db,'reservationProof',key),{bookingId:id});batch.set(doc(db,'bookings',id),booking);batch.set(doc(db,'bookingStatus',id),status);batch.set(doc(db,'threads',id),{type:'booking',createdAt:now,ownerUid:user.uid});return batch.commit();};
  await assert.rejects(reserve(),e=>e.code==='permission-denied');console.log('PASS real emulator unverified account rejected');
  await sendEmailVerification(user);
  const response=await fetch('http://127.0.0.1:9099/emulator/v1/projects/'+projectId+'/oobCodes');assert.ok(response.ok);const codes=await response.json();const code=codes.oobCodes.find(c=>c.email===email&&c.requestType==='VERIFY_EMAIL');assert.ok(code);
  await applyActionCode(auth,code.oobCode);await reload(user);const token=await getIdTokenResult(user,true);assert.equal(token.claims.email_verified,true);
  await reserve();assert.equal((await getDocFromServer(doc(db,'bookingStatus',id))).data().ownerUid,user.uid);console.log('PASS email verification link and owned booking using real emulator-issued token');
  await signOut(auth);await assert.rejects(getDocFromServer(doc(db,'bookingStatus',id)),e=>e.code==='permission-denied');console.log('PASS signed-out access rejected');
 }finally{await deleteApp(app);}
})().catch(e=>{console.error(e);process.exitCode=1;});
