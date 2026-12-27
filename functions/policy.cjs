'use strict';
// Public API policy. No client-specified Firestore paths, timestamps, prices or state transitions.
const {createHash,createHmac} = require('node:crypto');
const {isIP} = require('node:net');
const SLOTS = Object.freeze({'10:00 AM':600,'11:30 AM':690,'2:00 PM':840,'4:00 PM':960,'6:30 PM':1110,'8:00 PM':1200,'9:30 PM':1290});
const LANG = ['English','Telugu','Tamil','Hindi','Kannada'];
const DUR = [30,45,60,75,90,105,120];
const RISK = [
  /\bsuicid/i, /kill(ing)? my ?self/i, /end(ing)? (my|this) life/i, /\bwant(ed)? to die\b/i, /\bwanna die\b/i, /better off dead/i,
  /no (reason|point) (to|in) (live|living)/i, /self[- ]?harm/i, /hurt(ing)? my ?self/i, /cut(ting)? my ?self/i, /\boverdose\b/i,
  /don'?t want to (live|be alive|wake up)/i, /take my (own )?life/i,
  /aatma ?hatya/i, /khud ?kushi/i, /mar(na|ne) (chahta|chahti)/i, /jeena nahi/i, /chachipo/i, /saavu/i, /saaga/i, /sethu poga/i, /saayabe/i,
  /आत्महत्या/, /मरना चाहत/, /ఆత్మహత్య/, /చచ్చిపో/, /தற்கொலை/, /சாக வேண்டும்/, /ಆತ್ಮಹತ್ಯೆ/, /ಸಾಯಬೇಕು/
];
const hasRisk=text=>RISK.some(r=>r.test(text));
const CONSENT = '2026-12-26';
// Fixed-hour quotas: [network (or shared fallback), global, per conversation (if applicable)].
const LIMITS = Object.freeze({booking:[3,60], vent:[5,100], payment:[10,120,5], reply:[30,300,15], reschedule:[5,100,3], feedback:[5,100]});
class PublicError extends Error { constructor(code,message){super(message);this.code=code;} }
const reject = (code='invalid-argument',message='Invalid submission. Please check your details.') => {throw new PublicError(code,message);};
const object = (x) => x && typeof x==='object' && !Array.isArray(x) && Object.getPrototypeOf(x)===Object.prototype;
function shape(x,required,optional=[]){if(!object(x)||required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))reject();}
function str(x,max,min=0){if(typeof x!=='string'||x.length>max||x.trim().length<min)reject();return x;}
function one(x,values){if(!values.includes(x))reject();return x;}
function bool(x){if(typeof x!=='boolean')reject();return x;}
function code(x,p='(?:SB|SS)'){if(typeof x!=='string'||!new RegExp(`^${p}-[A-HJ-NP-Z2-9]{26}$`).test(x))reject();return x;}
function msgId(x){if(typeof x!=='string'||!/^[A-HJ-NP-Z2-9]{12,26}$/.test(x))reject();return x;}
function email(x){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x);}
function phone(x){return /^\+?[\d\s\-()]{10,16}$/.test(x)&&x.replace(/\D/g,'').length>=10;}
function consent(x,now){shape(x,['adult','version']);if(x.adult!==true||x.version!==CONSENT)reject();return {...x,at:now};}
// Match the v1.2.2 browser hash, including legacy phone normalization.
function contactHash(id,contact){const s=id+':'+contact;return createHash('sha256').update(s.includes('@')?s.trim().toLowerCase():s.trim().replace(/[\s\-()]/g,'').replace(/^\+?91(?=\d{10}$)/,'')).digest('hex');}
const lockId=(d,t)=>d+'_'+t.replace(/[: ]/g,'');
function bookingDate(date,time,now){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Object.hasOwn(SLOTS,time))reject();
  const day=Date.parse(date+'T00:00:00+05:30');
  if(!Number.isFinite(day)||new Date(day+19800000).toISOString().slice(0,10)!==date)reject();
  const today=Math.floor((now+19800000)/86400000)*86400000-19800000;
  if(day<today||day>today+60*86400000||day+SLOTS[time]*60000<now+3600000)reject('failed-precondition','Select a future slot at least one hour ahead.');
}
function parse(action,p,now){
  if(action==='booking'){
    shape(p,['id','name','contact','meeting','mode','language','minutes','sessionName','date','time','topic','note','location','consent','riskFlag']);
    code(p.id,'SB');str(p.name,100,1);str(p.contact,200,1);if(!email(p.contact)&&!phone(p.contact))reject();
    one(p.meeting,['virtual','inperson']);one(p.mode,p.meeting==='inperson'?['In Person']:['Voice Call','Text Chat','Video Call']);
    one(p.minutes,DUR);one(p.language,LANG);str(p.sessionName,60,1);str(p.topic,60);str(p.note,2000);str(p.location,200,p.meeting==='inperson'?1:0);if(p.meeting==='virtual'&&p.location!=='')reject();bool(p.riskFlag);bookingDate(p.date,p.time,now);
    return {...p,contactType:email(p.contact)?'email':'whatsapp',amount:p.minutes*500/30,riskFlag:p.riskFlag||hasRisk(p.note),status:'new',createdAt:now,consent:consent(p.consent,now)};
  }
  if(action==='vent'){
    shape(p,['id','nickname','language','mood','message','wantsReply','contact','consent','riskFlag']);code(p.id,'SS');str(p.nickname,40,1);one(p.language,LANG);str(p.mood,40);str(p.message,5000,3);bool(p.wantsReply);str(p.contact,200);if(p.contact&&!email(p.contact))reject();bool(p.riskFlag);
    const {id,...data}=p;return {id,data:{...data,riskFlag:p.riskFlag||hasRisk(p.message),status:'new',createdAt:now,consent:consent(p.consent,now)}};
  }
  if(action==='payment'){
    shape(p,['bookingId','method','utr','promo'],['screenshot']);code(p.bookingId,'SB');one(p.method,['upi','bank','cash']);one(p.promo,['','FIRST100']);str(p.utr,100,1);
    if(p.method==='upi'&&!/^\d{12}$/.test(p.utr)||p.method==='bank'&&(!/^[A-Za-z0-9-]{6,100}$/.test(p.utr)||!/\d/.test(p.utr))||p.method==='cash'&&p.utr!=='CASH')reject();
    if(Object.hasOwn(p,'screenshot')){str(p.screenshot,899999,1);if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.screenshot))reject();}
    return {...p,createdAt:now};
  }
  if(action==='reply'||action==='reschedule'){
    shape(p,action==='reply'?['id','messageId','text']:['id','messageId','text','contact']);code(p.id,action==='reschedule'?'SB':undefined);msgId(p.messageId);str(p.text,action==='reschedule'?500:3000,1);
    if(action==='reschedule')str(p.contact,200,1);return p;
  }
  if(action==='feedback'){
    shape(p,['id','score','text','publicationConsent']);msgId(p.id);one(p.score,[1,2,3,4,5]);str(p.text,600);bool(p.publicationConsent);const{id,...data}=p;return{id,data:{...data,createdAt:now}};
  }
  reject();
}
function digest(secret,value){return createHmac('sha256',secret).update(value).digest('hex');}
function network(ip){
  // Use the platform request property only. Do not manually trust a client-supplied forwarding header.
  if(typeof ip!=='string')return 'unknown';
  const v=ip.replace(/^::ffff:/,'');
  if(isIP(v)===4)return v;
  // IPv6 /64 network grouping, canonical form via URL parser.
  if(isIP(v)===6){const s=new URL('http://['+v+']/').hostname.slice(1,-1);const [a,b]=s.split('::');const left=a?a.split(':'):[],right=b?b.split(':'):[];return (b===undefined?left:[...left,...Array(8-left.length-right.length).fill('0'),...right]).slice(0,4).map(x=>parseInt(x,16).toString(16)).join(':')+'::/64';}
  return 'unknown';
}
async function quota(db,action,p,ctx){
  const limits=LIMITS[action], hour=Math.floor(ctx.now/3600000), secret=ctx.secret;
  if(typeof secret!=='string'||secret.length<32)reject('unavailable','Service temporarily unavailable.');
  const scopes=[['global',limits[1]],['network:'+network(ctx.ip),limits[0]]];
  const target=action==='payment'?p?.bookingId:p?.id;
  if(limits[2]&&typeof target==='string'&&/^(SB|SS)-[A-HJ-NP-Z2-9]{26}$/.test(target))scopes.push(['ref:'+target,limits[2]]);
  const refs=scopes.map(([scope])=>db.collection('_publicRateLimits').doc(digest(secret,action+'|'+scope)));
  // Separate transaction: even schema-invalid or failed business attempts spend quota.
  await db.runTransaction(async tx=>{
    const snaps=await Promise.all(refs.map(r=>tx.get(r)));
    const counts=snaps.map(s=>s.exists&&s.data().hour===hour?s.data().count:0);
    if(counts.some((n,i)=>!Number.isSafeInteger(n)||n<0||n>=scopes[i][1]))reject('resource-exhausted','Too many attempts. Please try again later.');
    refs.forEach((r,i)=>tx.set(r,{hour,count:counts[i]+1,expiresAt:new Date((hour+25)*3600000)}));
  });
}
async function submit(db,request,ctx){
  shape(request,['action','payload']);const {action,payload}=request;
  if(typeof action!=='string'||!Object.hasOwn(LIMITS,action))reject();
  if(!ctx.appVerified)reject('unauthenticated','App verification required.');
  await quota(db,action,payload,ctx);
  const p=parse(action,payload,ctx.now), now=ctx.now;
  const ref=(c,id)=>db.collection(c).doc(id);
  await db.runTransaction(async tx=>{
    if(action==='booking'){
      const {date,time,minutes,id}=p, key=lockId(date,time);
      const reads=await Promise.all([tx.get(ref('blocked',date+'_ALL')),...Object.keys(SLOTS).flatMap(t=>[tx.get(ref('slotLocks',lockId(date,t))),tx.get(ref('blocked',lockId(date,t)))])]);
      if(reads[0].exists)reject('already-exists','That day is unavailable.');
      Object.entries(SLOTS).forEach(([t,start],i)=>{const [lock,block]=reads.slice(1+2*i,3+2*i);const overlap=n=>SLOTS[time]<start+n&&start<SLOTS[time]+minutes;if(lock.exists&&overlap(lock.data().minutes||120)||block.exists&&overlap(30))reject('already-exists','That slot is unavailable.');});
      tx.create(ref('bookings',id),p);tx.create(ref('bookingStatus',id),{status:'new',date,time,minutes,mode:p.mode,meeting:p.meeting,language:p.language,amount:p.amount,contactHash:contactHash(id,p.contact),createdAt:now});
      tx.create(ref('slotLocks',key),{date,time,minutes});tx.create(ref('reservationProof',key),{bookingId:id});tx.create(ref('threads',id),{type:'booking',createdAt:now});
    }else if(action==='vent'){
      tx.create(ref('vents',p.id),p.data);tx.create(ref('threads',p.id),{type:'vent',createdAt:now});
    }else if(action==='payment'){
      const st=ref('bookingStatus',p.bookingId), bk=ref('bookings',p.bookingId);const [s,b]=await Promise.all([tx.get(st),tx.get(bk)]);
      if(!s.exists||!b.exists||s.data().status!=='new')reject('failed-precondition','This booking cannot accept another payment submission.');
      const booking=b.data();if(p.method==='cash'&&booking.meeting!=='inperson')reject();
      if(!DUR.includes(booking.minutes)||booking.amount!==booking.minutes*500/30)reject('failed-precondition','Contact the listener to resolve this booking.');
      tx.create(ref('payments',p.bookingId+'_PAY'),{...p,amountPaid:booking.amount-(p.promo==='FIRST100'?100:0)});tx.update(st,{status:'pending',updatedAt:now});
    }else if(action==='reply'||action==='reschedule'){
      const th=await tx.get(ref('threads',p.id));if(!th.exists)reject('not-found','Conversation not found.');
      if(action==='reschedule'){
        const st=ref('bookingStatus',p.id),s=await tx.get(st);
        if(!s.exists||s.data().contactHash!==contactHash(p.id,p.contact)||!['new','pending','confirmed','rescheduled'].includes(s.data().status))reject('failed-precondition','Booking details could not be verified.');
        tx.update(st,{rescheduleRequest:true,updatedAt:now});
      }
      tx.create(ref('threads',p.id).collection('messages').doc(p.messageId),{from:'visitor',text:(action==='reschedule'?'Reschedule request: ':'')+p.text,ts:now});
    }else if(action==='feedback')tx.create(ref('feedback',p.id),p.data);
  });
  return {ok:true};
}
module.exports={submit,parse,quota,network,contactHash,PublicError,LIMITS};
