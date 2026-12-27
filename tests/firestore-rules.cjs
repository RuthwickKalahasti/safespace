'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,runTransaction,writeBatch,query,where}=require('firebase/firestore');
const {run}=require('./backend.cjs');
const root=path.join(__dirname,'..');
const rules=fs.readFileSync(process.argv[2]||path.join(root,'firestore.rules'),'utf8');
// Keep the released baseline coverage runnable, then test new production-candidate rules.
const old=spawnSync(process.execPath,[path.join(__dirname,'legacy-firestore.cjs'),path.join(__dirname,'v1.2.2.rules')],{stdio:'inherit'});if(old.status!==0)process.exit(1);
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-aki-staging',firestore:{host:'127.0.0.1',port:8080,rules}});
 try{
  await env.clearFirestore();
  const visitor=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('other').firestore(),admin=env.authenticatedContext(rules.match(/request.auth.uid == '([^']+)'/)[1]).firestore();
  // Adapt rules-disabled emulator SDK transactions to Admin SDK API. Emulate create preconditions by reading first.
  await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore(),r=p=>({path:p,collection:c=>({doc:id=>r(p+'/'+c+'/'+id)})});
   const adapter={collection:c=>({doc:id=>r(c+'/'+id)}),runTransaction:fn=>runTransaction(db,async real=>{
    const ops=[],ref=p=>doc(db,p.path);await fn({get:async p=>{const s=await real.get(ref(p));return {exists:s.exists(),data:()=>s.data()};},set:(p,v)=>ops.push(['set',p,v]),create:(p,v)=>ops.push(['create',p,v]),update:(p,v)=>ops.push(['update',p,v])});
    for(const [op,p] of ops)if(op==='create'&&(await real.get(ref(p))).exists()){const e=new Error('exists');e.code=6;throw e;}
    for(const [op,p,v] of ops)if(op==='update')real.update(ref(p),v);else real.set(ref(p),v);
   })};
   await run(adapter,async key=>(await getDoc(doc(db,key))).data(),(key,value)=>setDoc(doc(db,key),value));
  });
  let n=0;const allow=async(label,p)=>{await assertSucceeds(p);console.log('PASS rules '+label);n++;};const deny=async(label,p)=>{await assertFails(p);console.log('PASS rules rejected '+label);n++;};
  const id='SB-'+'A'.repeat(26),otherId='SB-'+'Z'.repeat(26),vent='SS-'+'A'.repeat(26),newVent='SS-'+'B'.repeat(26),msg={from:'visitor',text:'Synthetic',ts:Date.now()};
  for(const [c,key] of [['bookings',otherId],['bookingStatus',otherId],['payments',otherId+'_PAY'],['vents',newVent],['slotLocks','2026-12-31_1000AM'],['reservationProof','2026-12-31_1000AM'],['threads',otherId],['feedback','ZZZZZZZZZZZZ'],['_publicRateLimits','guess']]){
    await deny('anonymous create '+c,setDoc(doc(visitor,c,key),{test:true}));await deny('non-admin create '+c,setDoc(doc(other,c,key),{test:true}));
  }
  // Complete legacy-shaped batch also cannot bypass gateway.
  const batch=writeBatch(visitor);batch.set(doc(visitor,'slotLocks','2026-12-31_1000AM'),{date:'2026-12-31',time:'10:00 AM',minutes:30});batch.set(doc(visitor,'bookings',otherId),{id:otherId});batch.set(doc(visitor,'bookingStatus',otherId),{status:'new'});await deny('direct booking batch',batch.commit());
  await deny('direct visitor reply',setDoc(doc(visitor,'threads',vent,'messages','B'.repeat(12)),msg));
  await deny('other user impersonates listener',setDoc(doc(other,'threads',vent,'messages','B'.repeat(12)),{...msg,from:'listener'}));
  await allow('listener reply',setDoc(doc(admin,'threads',vent,'messages','B'.repeat(12)),{...msg,from:'listener'}));
  await deny('customer confirms payment',updateDoc(doc(visitor,'bookingStatus',id),{status:'confirmed'}));
  await deny('customer direct reschedule',updateDoc(doc(visitor,'bookingStatus',id),{rescheduleRequest:true,updatedAt:Date.now()}));
  await allow('admin confirmation',updateDoc(doc(admin,'bookingStatus',id),{status:'confirmed'}));
  await allow('public booking status by bearer',getDoc(doc(visitor,'bookingStatus',id)));
  await deny('private booking',getDoc(doc(visitor,'bookings',id)));
  await deny('private payment',getDoc(doc(visitor,'payments',id+'_PAY')));
  await deny('status enumeration',getDocs(collection(visitor,'bookingStatus')));
  await deny('thread enumeration',getDocs(collection(visitor,'threads')));
  await allow('visitor conversation by bearer',getDocs(collection(visitor,'threads',vent,'messages')));
  await deny('private counters even for admin',getDocs(collection(admin,'_publicRateLimits')));
  await allow('admin blocks slot',setDoc(doc(admin,'blocked','2026-12-31_ALL'),{date:'2026-12-31',time:'ALL'}));
  await allow('admin reads bookings',getDocs(collection(admin,'bookings')));
  await deny('unconsented testimonial',setDoc(doc(admin,'testimonials','AAAAAAAAAAAA'),{publicationConsent:true}));
  console.log('TOTAL '+n+' hardened rules checks passed');
 }finally{await env.cleanup();}
})().catch(e=>{console.error(e);process.exit(1);});
