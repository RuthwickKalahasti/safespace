'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const source=path.resolve(__dirname,'..'), target=process.argv[2]&&path.resolve(process.argv[2]);
const manifest=require('./v201-manifest.json');
const digest=s=>crypto.createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');
const read=(dir,f)=>fs.readFileSync(path.join(dir,f),'utf8');
const uidPattern=/request\.auth\.uid\s*==\s*['"]([A-Za-z0-9_-]{1,128})['"]/;
const normalized=s=>s.replace(uidPattern,"request.auth.uid == 'DEMO_ADMIN_UID'");
const stop=s=>{throw new Error(s);};
try{
 if(!target||target===source)stop('Specify your existing private SafeSpace directory.');
 const hosting=JSON.parse(read(target,'firebase.json'));
 if(hosting.hosting?.public!=='public'||hosting.firestore?.rules!=='firestore.rules')stop('Unexpected Firebase configuration.');
 const config=read(target,'public/config.js');
 if(!/projectId\s*:\s*['"]safeplace-11e1b['"]/.test(config)||/demoMode\s*:\s*true/.test(config))stop('Expected production project configuration.');
 const uid=read(target,'firestore.rules').match(uidPattern)?.[1];
 if(!uid||uid==='DEMO_ADMIN_UID'||uid!==config.match(/adminUid\s*:\s*['"]([A-Za-z0-9_-]{1,128})['"]/)?.[1])stop('Existing administrator UID missing or mismatched.');
 if(digest(normalized(read(target,'firestore.rules')))!=='c7f06a763b83e461c81ca0299c3147979b7e24ee623a6504d9d5b976ead61c5e')stop('Expected installed v2.0 candidate rules. Do not deploy; request assistance.');
 const changes=[];
 for(const [f,{before,after}] of Object.entries(manifest)){
  const src=read(source,f);
  if(digest(src)!==after)stop('Candidate checksum failed: '+f);
  const p=path.join(target,f),exists=fs.existsSync(p),old=exists?read(target,f):null;
  const rule=f==='firestore.rules';
  const oldHash=exists?digest(rule?normalized(old):old):null;
  if(oldHash===after)continue;
  if(oldHash!==before)stop('Unexpected installed version: '+f+'. Request a tailored patch; nothing changed.');
  changes.push({f,exists,next:rule?src.replace('DEMO_ADMIN_UID',uid):src});
 }
 if(!changes.length){console.log('Already applied. No changes.');process.exit(0);}
 const backup=path.join(target,'backups','before-v2.0.1-'+new Date().toISOString().replace(/[:.]/g,'-'));
 for(const f of [...new Set([...changes.filter(c=>c.exists).map(c=>c.f),'public/config.js','firebase.json','firestore.rules'])]){
  const dest=path.join(backup,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(target,f),dest);
 }
 fs.writeFileSync(path.join(backup,'patch-manifest.json'),JSON.stringify(changes.map(({f,exists})=>({f,exists})),null,2));
 const touched=[];
 try{
  for(const c of changes){touched.push(c);fs.writeFileSync(path.join(target,c.f),c.next);}
 }catch(e){
  for(const c of touched){const dst=path.join(target,c.f);if(c.exists)fs.copyFileSync(path.join(backup,c.f),dst);else fs.rmSync(dst,{force:true});}
  throw e;
 }
 console.log('Applied '+changes.length+' files. Existing private config, administrator UID and firebase.json preserved.');
 console.log('Private backup (do not upload): '+backup);
 console.log('No deployment performed. Read V201_ROLLOUT.md before deployment.');
}catch(e){console.error('STOP: '+e.message);process.exitCode=1;}
