const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1363,height:900},timezoneId:'UTC',reducedMotion:'reduce'});
 // No external calls or live Firebase; synthetic fixture only. Serve the pinned Chart.js distribution locally.
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith('http://127.0.0.1:8765/'))return route.continue();
  if(url.startsWith('https://www.google.com/search?q=weather+today'))return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Neutral exit destination (test only)</title>'});
  if(url.includes('chart.js')){const fs=require('node:fs'); const chart=process.env.CHART_JS || require('node:path').join(__dirname,'node_modules/chart.js/dist/chart.umd.min.js'); if(fs.existsSync(chart))return route.fulfill({contentType:'application/javascript',path:chart});}
  return route.abort();
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=(p)=>'http://127.0.0.1:8765/'+p;
 await page.goto(url('safespace/#home')); await page.waitForSelector('#heroLangs span');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'SafeSpace desktop overflow');
 await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'SafeSpace mobile overflow');
 console.log('PASS SafeSpace desktop/mobile overflow');
 await page.goto(url('safespace/#book'));await page.locator('#durGrid [data-m="30"]').click();assert.match(await page.locator('#summaryTotal').innerText(),/500/);
 await page.locator('#calendar .day:not([disabled])').nth(1).click();await page.waitForSelector('#slots .pill:not([disabled])');await page.locator('#slots .pill:not([disabled])').first().click();
 await page.locator('#bName').fill('Demo Test');await page.locator('#bContact').fill('demo@example.invalid');await page.locator('#bConsent').check();await page.locator('#proceedBtn').click();await page.waitForURL('**/#pay');
 const code=await page.locator('#bkId').innerText();assert.match(code,/^SB-[A-HJ-NP-Z2-9]{26}$/);
 const stored=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('ss_booking'))); assert.equal(stored.contact,'');assert.equal(stored.note,'');
 console.log('PASS local-demo booking: duration, availability, 130-bit code, reduced session data');
 await page.locator('#utrInput').fill('SYNTHETIC123456');await page.locator('#payConfirm').click();await page.waitForSelector('#payDone:not([hidden])');console.log('PASS simulated payment submission');
 await page.goto(url('safespace/#check'));await page.locator('#chkId').fill(code);await page.locator('#chkContact').fill('demo@example.invalid');await page.locator('#checkForm button').click();await page.waitForSelector('#chkResult .status-card');assert.match(await page.locator('#chkResult').innerText(),/Pending Verification/);
 console.log('PASS local-demo booking lookup');
 await page.locator('#reschedText').fill('Synthetic reschedule request');await page.locator('#reschedBtn').click();await page.waitForFunction(()=>document.querySelector('#chkResult').textContent.includes('Reschedule requested'));console.log('PASS reschedule request');
 await page.goto(url('safespace/#home')); await page.locator('#menuBtn').click(); await page.locator('#navLinks a[href="#admin"]').click(); await page.waitForURL('**/#admin'); console.log('PASS visible Listener Login in customer menu'); await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');console.log('PASS demo admin sign-in');
 await page.locator('.admin-overview').waitFor(); assert.match(await page.locator('.admin-overview').innerText(),/Payments to review/); console.log('PASS unified administrator overview');
 await page.locator('[data-admin-tab="payments"]').click(); assert.equal(await page.locator('#adminTabs [data-atab="payments"]').getAttribute('aria-selected'),'true'); console.log('PASS dedicated payment review queue');
 await page.locator('#inbox [data-sel]').first().click();
 assert.match(await page.locator('#adminMain').innerText(),/SYNTHETIC123456/);
 page.once('dialog',d=>d.accept()); await page.locator('[data-act="confirmed"]').click();
 await page.waitForFunction(()=>document.querySelector('#adminMain').textContent.includes('Confirmed'));
 console.log('PASS admin synthetic payment verification and confirmation');
 await page.locator('#adminOut').click();await page.waitForSelector('#adminLogin:not([hidden])');console.log('PASS demo sign-out');
 await page.goto(url('safespace/reset-journal.html'));await page.locator('#moods button').first().click();await page.locator('#jText').fill('Synthetic journal entry');await page.locator('#saveBtn').click();await page.waitForTimeout(100);assert.match(await page.locator('#entries').innerText(),/Synthetic journal entry/);await page.reload();assert.match(await page.locator('#entries').innerText(),/Synthetic journal entry/);console.log('PASS journal persists on device');
 await page.goto(url('safespace/admin-payouts.html'));await page.locator('#email').fill('test@example.invalid');await page.locator('#password').fill('demo');await page.locator('#loginBtn').click();await page.waitForSelector('#dash:not([hidden])');
 await page.waitForFunction(()=>document.querySelector('#kRev').textContent.includes('500'));
 assert.match(await page.locator('#kTotal').innerText(),/1/);
 console.log('PASS payout revenue and booking counter reflect confirmed synthetic payment');
 const accept=d=>d.accept('synthetic-test-passphrase');page.on('dialog',accept);const download=page.waitForEvent('download');await page.locator('#backupBtn').click();const downloaded=await download;page.off('dialog',accept);const saved=JSON.parse(require('fs').readFileSync(await downloaded.path(),'utf8'));assert.equal(saved.format,'safespace-encrypted-backup-v1');assert.ok(!JSON.stringify(saved).includes('test@example.invalid'));console.log('PASS payouts login and encrypted backup download');
 await page.locator('a[href="index.html#admin"]').click(); await page.waitForSelector('#adminApp:not([hidden])'); console.log('PASS shared administrator session across same-site pages');
 await page.evaluate(()=>{sessionStorage.setItem('ss_admin_last_activity',String(Date.now()-16*60*1000)); window.dispatchEvent(new Event('focus'));});
 await page.waitForSelector('#adminLogin:not([hidden])'); assert.equal(await page.locator('#adminApp').isVisible(),false); console.log('PASS inactivity auto-lock');
 await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');
 await page.evaluate(()=>{const db=JSON.parse(localStorage.getItem('ss_demo_db')); const b=Object.values(db.bookings)[0],p=Object.values(db.payments)[0],s=Object.values(db.bookingStatus)[0]; const id='SB-'+'B'.repeat(26);db.bookings[id]={...b,id,status:'pending'};db.bookingStatus[id]={...s,id,status:'pending'};db.payments[id+'_PAY']={...p,bookingId:id};localStorage.setItem('ss_demo_db',JSON.stringify(db));});
 await page.reload(); await page.waitForSelector('#adminApp:not([hidden])'); await page.locator('#adminTabs [data-atab="payments"]').click();await page.locator('#inbox [data-sel]').first().click(); assert.match(await page.locator('#adminMain').innerText(),/Duplicate transaction reference/); assert.equal(await page.locator('[data-act="confirmed"]').isDisabled(),true);console.log('PASS duplicate payment reference flagged and confirmation disabled');
 await page.locator('#quickExit').click(); await page.waitForURL('https://www.google.com/**'); await page.goto(url('safespace/#admin')); await page.waitForSelector('#adminLogin:not([hidden])'); assert.equal(await page.locator('#adminApp').isVisible(),false); console.log('PASS Quick Exit clears administrator session');
 await page.goto(url('safespace/#share'));await page.locator('#ventMsg').fill('Synthetic browser test, no private information');await page.locator('#ventConsent').check();await page.locator('#ventSend').click();await page.waitForSelector('#ventDone:not([hidden])');assert.match(await page.locator('#ventCode').innerText(),/^SS-[A-HJ-NP-Z2-9]{26}$/);
 console.log('PASS local-demo anonymous message');
 await page.goto(url('safespace/#check'));await page.locator('#fbScale button').last().click();await page.locator('#fbText').fill('Synthetic feedback');await page.locator('#fbSend').click();await page.waitForTimeout(100);const fb=await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('ss_demo_db')).feedback));assert.equal(fb[0].publicationConsent,false);
 console.log('PASS feedback private by default');

 for(const route of ['safespace/privacy.html','safespace/terms.html','safespace/reset-journal.html','safespace/admin-payouts.html']){
 await page.setViewportSize({width:390,height:844});await page.goto(url(route));await page.waitForTimeout(100);
 const w=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]); assert.equal(w[0],w[1],route+' mobile overflow');console.log('MOBILE',route,w.join('/'));}
 console.log('PAGE ERRORS',errors); assert.equal(errors.length,0);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
