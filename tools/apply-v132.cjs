// Apply from the extracted v1.3.2 package (or source repository) to an existing private v1.3.1 directory.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const target = process.argv[2] && path.resolve(process.argv[2]);
const source = path.resolve(__dirname,'..');
const hashes = {
  "public/admin-payouts.html": "bf95c0e6ab1cf8744b661bcbc28a47f03360d0e56a8cfced5cc91c625bdb6cd5",
  "public/admin-ui.js": "203b0c4a173908c6f1f408d3501511e2b599659cf6319b39281e98d03a224da2",
  "public/app.js": "74b3ef39da8e1b053d9639c5038da2f6a0a5db0555411ec5924b06257a8033fd",
  "public/styles.css": "e89c87cf05f801238259ed7ff89eb9f8909b81563ef53f67acd3d5ab68a0e941",
  "public/sw.js": "b3fae347450c90953697936f2f16d71ab2475c450021729857ac9a78ba42d1f9"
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
 const backup=path.join(target,'backups','before-v1.3.2-spark-'+new Date().toISOString().replace(/[:.]/g,'-'));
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
 console.log('No deployment performed. Follow V1.3.2_ROLLOUT.md.');
}catch(e){console.error('STOP: '+e.message);process.exitCode=1;}
