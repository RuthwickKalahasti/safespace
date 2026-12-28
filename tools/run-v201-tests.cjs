'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),pub=path.join(root,'public');
const config=fs.readFileSync(path.join(pub,'config.js'),'utf8');
if(!/demoMode:\s*true/.test(config)||!/DEMO_ADMIN_UID/.test(config))throw Error('Synthetic source only. Never run against the live project.');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(!u.pathname.startsWith('/safespace/')){res.writeHead(404).end();return;}const name=decodeURIComponent(u.pathname.slice('/safespace/'.length))||'index.html',file=path.resolve(pub,name);if(!file.startsWith(pub+path.sep)||!fs.statSync(file).isFile())throw Error('not found');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);}catch{res.writeHead(404).end();}});
server.listen(8765,'127.0.0.1',()=>{
 const command='node tests/firestore-rules.cjs && node tests/auth-integration.cjs && node tests/data-integration.cjs && node tests/browser.cjs && node tests/browser-auth.cjs';
 const args=['emulators:exec','--config','firebase.emulator.json','--project','demo-aki-staging','--only','auth,firestore',command];
 const child=process.platform==='win32'?spawn('cmd.exe',['/d','/s','/c','firebase emulators:exec --config firebase.emulator.json --project demo-aki-staging --only auth,firestore "'+command+'"'],{cwd:root,stdio:'inherit'}):spawn('firebase',args,{cwd:root,stdio:'inherit'});
 child.on('error',e=>{console.error(e.message);server.close();process.exitCode=1;});
 child.on('exit',code=>{server.close();process.exitCode=code??1;});
});
