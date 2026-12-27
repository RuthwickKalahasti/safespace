// Apply from the extracted v1.3.1 package (or source repository) to an existing private v1.3 directory.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const target = process.argv[2] && path.resolve(process.argv[2]);
const source = path.resolve(__dirname,'..');
const hashes = {
  "public/admin-payouts.html": "df83f55dab90ee7fca3a536324774bfec51b113f2cbe0de794a8ad62604e1b51",
  "public/admin-ui.js": "41b1198c609f797fa77dff792e473c004bfde80bea13a72735ccffee802009aa",
  "public/app.js": "3fb4f4fc2ccf4497338c6603deacd29924f9967992b9969f2de22b1a570522a7",
  "public/data.js": "f63b6f7821f9300bcfb428edb08e11d096c32f6779343f0f3557672fa130d624",
  "public/extras.js": "e019d0a603f03a3413f7060cb3e1e3b9475bff2c4c5b73854b8863f76a3a2769",
  "public/index.html": "0f899cb2ca2faf5f259a450c52d4be1048739281db9c90363b9239b84ed4c787",
  "public/reset-journal.html": "5000a467baa5c8037c13ee8597c85da524a634ee2830bd0b1fcf0f11ee6cb7eb",
  "public/safety.js": "1dbb2192c27d638451e2011f031b76212168f59da358c4c377a567b3616f47a5",
  "public/styles.css": "4d328cb4e2b303fb14b712ae40be1f45d6fb8a40dde91d4dc9b1445c6598a405",
  "public/sw.js": "245d3bec3617817150f3863ed115c0add4e7508f91c1304f12f3271c8994f204"
};
const normalize = t=>t.replace(/\r\n/g,'\n');
const digest = t=>crypto.createHash('sha256').update(normalize(t)).digest('hex');
const read = (dir,f)=>fs.readFileSync(path.join(dir,f),'utf8');
const stop = msg=>{throw new Error(msg);};
const privateUid = /request\.auth\.uid\s*==\s*['"]([A-Za-z0-9_-]{1,128})['"]/;
try {
 if(!target || target===source) stop('Specify your existing private SafeSpace project directory.');
 const hosting = JSON.parse(read(target,'firebase.json'));
 if(hosting.hosting?.public!=='public' || hosting.firestore?.rules!=='firestore.rules') stop('Unexpected firebase.json. Nothing changed.');
 const config = read(target,'public/config.js');
 if(!/projectId\s*:\s*['"]safeplace-11e1b['"]/.test(config) || /demoMode\s*:\s*true/.test(config)) stop('Expected live SafeSpace config, not demo config.');
 const oldRules=read(target,'firestore.rules');
 const uid=oldRules.match(privateUid)?.[1];
 const configUid=config.match(/adminUid\s*:\s*['"]([A-Za-z0-9_-]{1,128})['"]/)?.[1];
 if(!uid || uid==='DEMO_ADMIN_UID' || uid!==configUid) stop('Existing rules and config administrator UID must match. Nothing changed.');
 if(digest(oldRules.replace(privateUid,"request.auth.uid == 'DEMO_ADMIN_UID'"))!=='2ba0cc6e4f00fa9acfe7e1264a3436e32d8873b743d10bb2542e2f71165115e9')stop('Expected v1.3 Spark Firestore rules locally. Nothing changed.');
 const files=Object.keys(hashes), changes={};
 for(const f of files) {
   const existing=read(target,f);
   const normalized=f==='firestore.rules'?existing.replace(privateUid,"request.auth.uid == 'DEMO_ADMIN_UID'"):existing;
   let next=read(source,f);
   if(f==='firestore.rules'){
      if((next.match(/DEMO_ADMIN_UID/g)||[]).length!==1)stop('Invalid candidate rules.');
      next=next.replace('DEMO_ADMIN_UID',uid);
   }
   if(digest(existing)===digest(next)) continue;
   if(digest(normalized)!==hashes[f])stop('Unexpected current version of '+f+'. Nothing changed; request a tailored patch.');
   changes[f]=next;
 }
 if(!Object.keys(changes).length){console.log('Already applied. No changes.');process.exit(0);}
 const backup=path.join(target,'backups','before-v1.3.1-spark-'+new Date().toISOString().replace(/[:.]/g,'-'));
 for(const f of [...files,'public/config.js','firebase.json','firestore.rules']){
   const dst=path.join(backup,f);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(path.join(target,f),dst);
 }
 try{
   for(const [f,content] of Object.entries(changes))fs.writeFileSync(path.join(target,f),content);
 }catch(e){
   for(const f of Object.keys(changes))fs.copyFileSync(path.join(backup,f),path.join(target,f));throw e;
 }
 console.log('Applied '+Object.keys(changes).length+' files. Existing config and UID preserved. Firestore rules unchanged.');
 console.log('Private backup (do not upload): '+backup);
 console.log('No deployment performed. Follow V1.3.1_ROLLOUT.md.');
}catch(e){console.error('STOP: '+e.message);process.exitCode=1;}
