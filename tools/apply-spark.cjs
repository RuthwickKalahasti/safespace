// Apply from the extracted v1.3 package (or source repository) to an existing private v1.2.2 directory.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const target = process.argv[2] && path.resolve(process.argv[2]);
const source = path.resolve(__dirname,'..');
const hashes = {
 'public/app.js':'2b12a479e2c39ef582bdfab602f2b6bc522e65fe4afee4c2113456877ef9395f',
 'public/data.js':'e8231cd8a6bcba977d6843c37a8c708c770716446b8a14a5371959c0817b14ed',
 'public/sw.js':'4bf7c9bfa12d66dd9637cb075044bd3c2b3fe9344bd348f648264199bf524237',
 'firestore.rules':'1afa4e26e46f8e892e84c6acc1ac26b4e4d3efc5e166c7c599d6c09eae8ce4a2'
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
 const backup=path.join(target,'backups','before-v1.3-spark-'+new Date().toISOString().replace(/[:.]/g,'-'));
 for(const f of [...files,'public/config.js','firebase.json']){
   const dst=path.join(backup,f);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(path.join(target,f),dst);
 }
 try{
   for(const [f,content] of Object.entries(changes))fs.writeFileSync(path.join(target,f),content);
 }catch(e){
   for(const f of Object.keys(changes))fs.copyFileSync(path.join(backup,f),path.join(target,f));throw e;
 }
 console.log('Applied '+Object.keys(changes).length+' files. Existing config and UID preserved.');
 console.log('Private backup (do not upload): '+backup);
 console.log('No deployment performed. Follow V1.3_SPARK_ROLLOUT.md.');
}catch(e){console.error('STOP: '+e.message);process.exitCode=1;}
