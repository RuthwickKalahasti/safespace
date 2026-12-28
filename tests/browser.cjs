const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width:1363,height:900},timezoneId:'UTC',reducedMotion:'reduce'});
 // No external calls or live Firebase; synthetic fixture only. Serve the pinned Chart.js distribution locally.
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(url.endsWith('/safespace/config.js')){const response=await route.fetch();return route.fulfill({response,body:(await response.text())+'\nObject.assign(CONFIG,{upiId:"long-synthetic-test-reference@example.invalid",upiMobile:"+91 0000000000",bank:{holder:"Synthetic Test",number:"00000000000000000000",ifsc:"TEST0000000",bank:"Example Bank"}});'});}
  if(url.startsWith('http://127.0.0.1:8765/'))return route.continue();
  if(url.startsWith('https://www.google.com/search?q=weather+today'))return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Neutral exit destination (test only)</title>'});
  if(url.includes('chart.js')){const fs=require('node:fs'); const chart=process.env.CHART_JS || require('node:path').join(__dirname,'node_modules/chart.js/dist/chart.umd.js'); if(fs.existsSync(chart))return route.fulfill({contentType:'application/javascript',path:chart});}
  return route.abort();
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=(p)=>'http://127.0.0.1:8765/'+p;
 await page.goto(url('safespace/#home')); await page.waitForSelector('#heroLangs span');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'SafeSpace desktop overflow');
 await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'SafeSpace mobile overflow');
 for (const width of [320,390,768,1363]) {await page.setViewportSize({width,height:844});const ok=await page.evaluate(()=>{const b=document.querySelector('#quickExit').getBoundingClientRect(),h=document.querySelector('.nav').getBoundingClientRect();return b.right<=innerWidth && b.left>innerWidth/2 && b.top>=h.top && b.bottom<=h.bottom && document.documentElement.scrollWidth<=innerWidth+1;});assert.ok(ok,'Quick exit header '+width);}
 await page.setViewportSize({width:390,height:844});
 console.log('PASS SafeSpace desktop/mobile overflow and top-right Quick Exit');
 await page.evaluate(()=>localStorage.setItem('ss_rate_booking',JSON.stringify([Date.now(),Date.now(),Date.now()])));
 await page.goto(url('safespace/#book'));await page.locator('#durGrid [data-m="30"]').click();assert.match(await page.locator('#summaryTotal').innerText(),/500/);
 await page.locator('#calendar [data-cal="1"]').click();await page.locator('#calendar .day:not([disabled])').nth(1).click();await page.waitForSelector('#slots .pill:not([disabled])');await page.locator('#slots .pill:not([disabled])').first().click();
 await page.locator('#bName').fill('Demo Test');await page.locator('#bContact').fill('synthetic-very-long-contact-for-layout-testing@example.invalid');await page.locator('#bConsent').check();await page.locator('#proceedBtn').click();await page.waitForURL('**/#pay');
 const code=await page.locator('#bkId').innerText();assert.match(code,/^SB-[A-HJ-NP-Z2-9]{26}$/);
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#paySummary>div')].every(e=>e.scrollWidth<=e.clientWidth+1)),true);console.log('PASS checkout summary contains full booking reference');
 const stored=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('ss_booking'))); assert.equal(stored.contact,'');assert.equal(stored.note,'');
 console.log('PASS local-demo booking: duration, availability, 130-bit code, reduced session data');
 await page.evaluate(()=>sessionStorage.removeItem('ss_booking'));
 await page.goto(url('safespace/#check'));await page.locator('#chkId').fill(code);await page.locator('#chkContact').fill('synthetic-very-long-contact-for-layout-testing@example.invalid');await page.locator('#checkForm button').click();await page.locator('#resumePayment').click();await page.waitForSelector('#bkId');assert.equal(await page.locator('#bkId').innerText(),code);assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('ss_demo_db')).bookings).length),1);console.log('PASS resume existing unpaid booking without duplicate reservation');

 for(const width of [320,390,768,1363]){
  await page.setViewportSize({width,height:900});
  assert.equal(await page.evaluate(()=>{const grid=document.querySelector('#upiLayout'),list=grid.querySelector('.copy-list');return list.clientWidth>=grid.clientWidth-1 && [...grid.querySelectorAll('.copy-row')].filter(r=>!r.hidden).every(r=>r.scrollWidth<=r.clientWidth+1) && document.documentElement.scrollWidth<=innerWidth+1}),true,'UPI reference rows fit at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('[data-copy-from=cpUpi]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'long-synthetic-test-reference@example.invalid');
 console.log('PASS no-QR UPI full-width layout at four viewports and exact copy');
 await page.locator('#payTabs [data-pay="bank"]').click();await page.locator('#utrInput').fill('INVALIDBANK');await page.locator('#payConfirm').click();assert.equal(await page.locator('#utrError').isVisible(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.equal(await page.locator('#payTabs [data-pay="cash"]').isVisible(),false);await page.locator('#payTabs [data-pay="cash"]').evaluate(el=>el.click());assert.equal(await page.locator('#payTabs [data-pay="bank"]').getAttribute('aria-selected'),'true');
 await page.locator('#payTabs [data-pay="upi"]').click();
 for(const bad of ['ABCDEFGHIJKL','123456','1234567890123']){await page.locator('#utrInput').fill(bad);await page.locator('#payConfirm').click();assert.equal(await page.locator('#utrError').isVisible(),true);assert.equal(await page.locator('#payDone').isVisible(),false);}
 assert.match(await page.locator('#payConfirm').innerText(),/Submit Payment for Verification/);
 console.log('PASS rejects wrong UPI references, bank letters-only and virtual cash');
 await page.locator('#utrInput').fill('123456789012');await page.locator('#payConfirm').click();await page.waitForSelector('#payDone:not([hidden])');console.log('PASS simulated payment submission');
 await page.reload();await page.waitForSelector('#payDone:not([hidden])');assert.equal(await page.locator('#promoCard').isVisible(),false);assert.equal(await page.locator('#payTabs').isVisible(),false);assert.match(await page.locator('#payDoneNote').innerText(),/not confirmed/); console.log('PASS pending-not-paid checkout reload and controls locked');
 await page.goto(url('safespace/#check'));await page.locator('#chkId').fill(code);await page.locator('#chkContact').fill('synthetic-very-long-contact-for-layout-testing@example.invalid');await page.locator('#checkForm button').click();await page.waitForSelector('#chkResult .status-card');assert.match(await page.locator('#chkResult').innerText(),/Pending Verification/);
 console.log('PASS local-demo booking lookup');
 await page.locator('#reschedText').fill('Synthetic reschedule request');await page.locator('#reschedBtn').click();await page.waitForFunction(()=>document.querySelector('#chkResult').textContent.includes('Reschedule requested'));assert.equal(await page.locator('#reschedBtn').isDisabled(),true);console.log('PASS reschedule request and duplicate UI guard');
 await page.goto(url('safespace/#home')); await page.locator('#menuBtn').click(); await page.locator('#navLinks a[href="#admin"]').click(); await page.waitForURL('**/#admin'); console.log('PASS visible Listener Login in customer menu'); await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');console.log('PASS demo admin sign-in');
 await page.locator('.admin-overview').waitFor(); assert.match(await page.locator('.admin-overview').innerText(),/Payments to review/); console.log('PASS unified administrator overview');
 await page.locator('[data-admin-tab="payments"]').click(); assert.equal(await page.locator('#adminTabs [data-atab="payments"]').getAttribute('aria-selected'),'true'); console.log('PASS dedicated payment review queue');
 await page.locator('#adminSearch').fill('no match'); assert.equal(await page.locator('#inbox [data-sel]').count(),0);
 await page.locator('#adminSearch').fill(code); assert.equal(await page.locator('#inbox [data-sel]').count(),1);
 await page.locator('#adminSearch').fill('123456789012'); assert.equal(await page.locator('#inbox [data-sel]').count(),1);
 await page.locator('#inbox [data-sel]').first().click(); await page.locator('#adminFilter [data-value=recorded-paid]').click();assert.equal(await page.locator('#amHead').count(),0);await page.locator('#adminFilter [data-value=review]').click();await page.locator('#inbox [data-sel]').first().click();console.log('PASS admin search by full booking ID and UTR and filter clears selection');
 const ref=page.locator('#amHead .ref-details').first();assert.ok((await ref.locator('summary').innerText()).includes('…'));
 await ref.locator('summary').click();assert.equal(await ref.locator('code').innerText(),code);
 await ref.locator('button').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),code);
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.am-details>div')].every(e=>e.scrollWidth<=e.clientWidth+1)),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS compact ID expansion, exact copy and mobile detail containment');
 const utrRef=page.locator('#amHead .ref-details').nth(1);await utrRef.locator('summary').click();
 assert.equal(await utrRef.locator('code').innerText(),'123456789012');
 await utrRef.locator('button').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'123456789012');
 for(const width of [390,1363]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.am-details>div')].every(e=>e.scrollWidth<=e.clientWidth+1)),true);const overlap=await page.evaluate(()=>{const a=document.querySelector('#adminQuickExit').getBoundingClientRect(),b=document.querySelector('#adminOut').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top});assert.equal(overlap,false);}
 await page.setViewportSize({width:390,height:844});console.log('PASS long UTR and contact containment at desktop and mobile widths; separate exit and sign-out');
 page.once('dialog',d=>d.accept()); await page.locator('[data-act="confirmed"]').click();
 await page.waitForFunction(()=>!document.querySelector('#inbox [data-sel]'));
 assert.equal(await page.locator('#amHead').count(),0);console.log('PASS stale payment details cleared after confirmation');
 await page.locator('#adminFilter [data-value=recorded-paid]').click(); await page.locator('#inbox [data-sel]').first().click();
 await page.waitForFunction(()=>document.querySelector('#adminMain').textContent.includes('Confirmed'));
 console.log('PASS admin synthetic payment verification and confirmation');
 assert.equal(await page.locator('[data-act="confirmed"]').count(),0);
 assert.equal(await page.locator('[data-act="completed"]').count(),1);
 assert.match(await page.locator('#amHead').innerText(),/Recorded paid/);
 page.once('dialog',d=>d.accept()); await page.locator('[data-act="test-booking"]').click();
 await page.waitForFunction(()=>document.querySelector('#amHead').textContent.includes('Test booking'));
 await page.locator('#adminTabs [data-atab="overview"]').click();
 await page.waitForFunction(()=>document.querySelector('.admin-kpis article:last-child b').textContent==='₹0');
 await page.locator('#adminTabs [data-atab="bookings"]').click();await page.locator('#inbox [data-sel]').first().click();
 page.once('dialog',d=>d.accept());await page.locator('[data-act="test-booking"]').click();
 await page.waitForFunction(()=>!document.querySelector('#amHead').textContent.includes('Test booking'));
 console.log('PASS reversible test booking classification and exclusion from overview revenue');
 await page.locator('#adminOut').click();await page.waitForSelector('#adminLogin:not([hidden])');console.log('PASS demo sign-out');
 await page.goto(url('safespace/reset-journal.html'));await page.locator('#moods button').first().click();await page.locator('#jText').fill('Synthetic journal entry');await page.locator('#saveBtn').click();await page.waitForTimeout(100);assert.match(await page.locator('#entries').innerText(),/Synthetic journal entry/);await page.reload();assert.match(await page.locator('#entries').innerText(),/Synthetic journal entry/);console.log('PASS journal persists on device');
 await page.goto(url('safespace/admin-payouts.html'));await page.locator('#email').fill('test@example.invalid');await page.locator('#password').fill('demo');await page.locator('#loginBtn').click();await page.waitForSelector('#dash:not([hidden])');
 await page.waitForFunction(()=>document.querySelector('#kRev').textContent.includes('500'));
 assert.match(await page.locator('#kTotal').innerText(),/1/);
 console.log('PASS payout revenue and booking counter reflect confirmed synthetic payment');
 const payoutRef=page.locator('#rows .ref-details').first();await payoutRef.locator('summary').click();assert.equal(await payoutRef.locator('code').innerText(),code);
 await payoutRef.locator('button').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),code);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.locator('#rows [data-act="confirmed"]').count(),0);
 await page.waitForFunction(()=>window.Chart && Chart.getChart('statusChart') && Chart.getChart('sessionChart'));assert.deepEqual(await page.evaluate(()=>Chart.getChart('statusChart').data.labels),['Needs verification','Recorded paid','Not submitted','Needs reconciliation']);console.log('PASS payout table, distinct payment and session charts, and status-specific actions');
 await page.evaluate(()=>{const db=JSON.parse(localStorage.getItem('ss_demo_db'));Object.values(db.bookings)[0].testBooking=true;localStorage.setItem('ss_demo_db',JSON.stringify(db));});await page.reload();await page.waitForFunction(()=>document.querySelector('#kRev').textContent==='₹0');assert.equal(await page.locator('#rows .ref-details').count(),0);await page.locator('#includeTests').check();await page.waitForSelector('#rows tr .ref-details');assert.match(await page.locator('#rows').innerText(),/Test booking/);console.log('PASS payout revenue excludes explicitly classified test booking');
 await page.evaluate(()=>{const db=JSON.parse(localStorage.getItem('ss_demo_db'));Object.values(db.bookings)[0].testBooking=false;localStorage.setItem('ss_demo_db',JSON.stringify(db));});await page.reload();await page.waitForSelector('#rows tr .ref-details');await page.waitForFunction(()=>document.querySelector('#kRev').textContent.includes('500'));
 const accept=d=>d.accept('synthetic-test-passphrase');page.on('dialog',accept);const download=page.waitForEvent('download');await page.locator('#backupBtn').click();const downloaded=await download;page.off('dialog',accept);const saved=JSON.parse(require('fs').readFileSync(await downloaded.path(),'utf8'));assert.equal(saved.format,'safespace-encrypted-backup-v1');assert.ok(!JSON.stringify(saved).includes('test@example.invalid'));console.log('PASS payouts login and encrypted backup download');
 await page.locator('a[href="index.html#admin"]').click(); await page.waitForSelector('#adminApp:not([hidden])'); console.log('PASS shared administrator session across same-site pages');
 await page.evaluate(()=>{sessionStorage.setItem('ss_admin_last_activity',String(Date.now()-16*60*1000)); window.dispatchEvent(new Event('focus'));});
 await page.waitForSelector('#adminLogin:not([hidden])'); assert.equal(await page.locator('#adminApp').isVisible(),false); console.log('PASS inactivity auto-lock');
 await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');
 await page.evaluate(()=>{const db=JSON.parse(localStorage.getItem('ss_demo_db')); const b=Object.values(db.bookings)[0],p=Object.values(db.payments)[0],s=Object.values(db.bookingStatus)[0]; const id='SB-'+'B'.repeat(26);db.bookings[id]={...b,id,status:'pending'};db.bookingStatus[id]={...s,id,status:'pending'};db.payments[id+'_PAY']={...p,bookingId:id};localStorage.setItem('ss_demo_db',JSON.stringify(db));});
 await page.reload(); await page.waitForSelector('#adminApp:not([hidden])'); await page.locator('#adminTabs [data-atab="payments"]').click();await page.locator('#inbox [data-sel]').first().click(); assert.match(await page.locator('#adminMain').innerText(),/Duplicate transaction reference/); assert.equal(await page.locator('[data-act="confirmed"]').isDisabled(),true);console.log('PASS duplicate payment reference flagged and confirmation disabled');
 await page.locator('#adminQuickExit').click(); await page.waitForURL('https://www.google.com/**'); await page.goto(url('safespace/#admin')); await page.waitForSelector('#adminLogin:not([hidden])'); assert.equal(await page.locator('#adminApp').isVisible(),false); console.log('PASS Quick Exit clears administrator session');
 await page.goto(url('safespace/#share'));await page.locator('#ventMsg').fill('Synthetic browser test, no private information');await page.locator('#ventConsent').check();await page.locator('#ventSend').click();await page.waitForSelector('#ventDone:not([hidden])');assert.match(await page.locator('#ventCode').innerText(),/^SS-[A-HJ-NP-Z2-9]{26}$/);
 console.log('PASS local-demo anonymous message');
 await page.goto(url('safespace/#check'));await page.locator('#fbScale button').last().click();await page.locator('#fbText').fill('Synthetic feedback');await page.locator('#fbSend').click();await page.waitForTimeout(100);const fb=await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('ss_demo_db')).feedback));assert.equal(fb[0].publicationConsent,false);
 console.log('PASS feedback private by default');
 // Create a second synthetic reservation and click twice; ensure only one new reservation.
 await page.goto(url('safespace/#book'));await page.locator('#durGrid [data-m="30"]').click();
 await page.locator('#calendar [data-cal="1"]').click();await page.locator('#calendar .day:not([disabled])').nth(3).click();await page.waitForSelector('#slots .pill:not([disabled])');await page.locator('#slots .pill:not([disabled])').first().click();
 await page.locator('#bName').fill('Unpaid fixture');await page.locator('#bContact').fill('unpaid@example.invalid');await page.locator('#bConsent').check();
 const before=await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('ss_demo_db')).bookings).length);
 await page.evaluate(()=>{const b=document.querySelector('#proceedBtn');b.click();b.click();});
 await page.waitForSelector('#bkId');const unpaid=await page.locator('#bkId').innerText();
 assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('ss_demo_db')).bookings).length),before+1);console.log('PASS repeated click creates only one booking');
 await page.goto(url('safespace/#admin'));await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');
 await page.locator('#adminTabs [data-atab=bookings]').click();await page.locator('#adminSearch').fill(unpaid);await page.locator('#inbox [data-sel]').first().click();
 assert.equal(await page.locator('[data-act=confirmed]').count(),0);assert.match(await page.locator('#amHead').innerText(),/Awaiting customer payment submission/);assert.match(await page.locator('#amHead').innerText(),/Awaiting payment/);assert.match(await page.locator('#amHead').innerText(),/Not submitted/);
 page.once('dialog',d=>d.accept());await page.locator('[data-act=release-unpaid]').click();await page.waitForFunction(()=>document.querySelector('#amHead')?.textContent.includes('Cancelled'));
 assert.equal(await page.evaluate(id=>{const db=JSON.parse(localStorage.getItem('ss_demo_db'));return Object.values(db.reservationProof).some(p=>p.bookingId===id);},unpaid),false);console.log('PASS admin cancellation releases only matching unpaid slot and retains booking');
 await page.goto(url('safespace/#pay'));await page.waitForSelector('#payDone:not([hidden])');assert.match(await page.locator('#payDoneTitle').innerText(),/cancelled/i);assert.equal(await page.locator('#verifyCard').isVisible(),false);console.log('PASS cancelled booking cannot reopen payment checkout');
 await page.goto(url('safespace/reset-journal.html'));await page.locator('#journalQuickExit').click();await page.waitForURL('https://www.google.com/**');await page.goto(url('safespace/#admin'));await page.waitForSelector('#adminLogin:not([hidden])');console.log('PASS journal Quick Exit clears same-tab admin session');


 // Cash request is valid only for its own in-person reservation.
 await page.goto(url('safespace/#book'));await page.locator('#meetSeg [data-value="inperson"]').click();await page.locator('#durGrid [data-m="30"]').click();await page.locator('#calendar [data-cal="1"]').click();await page.locator('#calendar .day:not([disabled])').nth(4).click();await page.locator('#slots .pill:not([disabled])').first().click();
 await page.locator('#bLocation').fill('Synthetic meeting area');await page.locator('#bName').fill('Cash fixture');await page.locator('#bContact').fill('cash@example.invalid');await page.locator('#bConsent').check();await page.locator('#proceedBtn').click();await page.waitForSelector('#bkId');
 const cashId=await page.locator('#bkId').innerText();
 await page.locator('#payTabs [data-pay="cash"]').click();assert.match(await page.locator('#payConfirm').innerText(),/Request cash payment/);assert.equal(await page.locator('#utrWrap').isVisible(),false);
 await page.locator('#payConfirm').click();await page.waitForSelector('#payDone:not([hidden])');assert.match(await page.locator('#payDoneNote').innerText(),/Cash is due/);
 await page.goto(url('safespace/#admin'));await page.locator('#adminEmail').fill('test@example.invalid');await page.locator('#adminPw').fill('demo');await page.locator('#adminForm button[type=submit]').click();await page.waitForSelector('#adminApp:not([hidden])');
 await page.locator('#adminTabs [data-atab="payments"]').click();await page.locator('#adminSearch').fill(cashId);await page.locator('#inbox [data-sel]').first().click();assert.match(await page.locator('#amHead').innerText(),/Cash due — verify receipt/);assert.equal(await page.locator('[data-act="confirmed"]').isEnabled(),true);
 await page.goto(url('safespace/admin-payouts.html'));await page.waitForSelector('#dash:not([hidden])');assert.match(await page.locator('#rows').innerText(),/Cash due — verify receipt/);assert.match(await page.locator('#kRev').innerText(),/500/);console.log('PASS in-person cash request requires actual verification and is excluded from revenue');
 // Use a fresh test-only quota window (no production writes), then book a virtual session.
 await page.evaluate(()=>localStorage.removeItem('ss_successful_bookings_v1'));
 await page.goto(url('safespace/#book'));await page.locator('#meetSeg [data-value="virtual"]').click();await page.locator('#calendar [data-cal="1"]').click();await page.locator('#calendar .day:not([disabled])').nth(5).click();await page.locator('#slots .pill:not([disabled])').first().click();await page.locator('#bName').fill('Fresh virtual fixture');await page.locator('#bContact').fill('fresh@example.invalid');await page.locator('#bConsent').check();await page.locator('#proceedBtn').click();await page.waitForSelector('#bkId');
 assert.notEqual(await page.locator('#bkId').innerText(),cashId);assert.equal(await page.locator('#payTabs [data-pay="cash"]').isVisible(),false);assert.equal(await page.locator('#payTabs [data-pay="upi"]').getAttribute('aria-selected'),'true');assert.equal(await page.locator('#utrInput').inputValue(),'');assert.equal(await page.locator('#promoInput').inputValue(),'');assert.equal(await page.locator('#shotPreview').isVisible(),false);
 console.log('PASS fresh virtual booking cannot inherit cash, promo, UTR or screenshot');
 await page.goto(url('safespace/#admin'));await page.waitForSelector('#adminApp:not([hidden])');await page.locator('#adminTabs [data-atab=bookings]').click();await page.locator('#adminSearch').fill(cashId);await page.locator('#inbox [data-sel]').first().click();page.once('dialog',d=>d.accept());await page.locator('[data-act=release-cash]').click();await page.waitForFunction(()=>document.querySelector('#amHead')?.textContent.includes('Cancelled'));assert.equal(await page.evaluate(id=>Object.values(JSON.parse(localStorage.getItem('ss_demo_db')).reservationProof).some(p=>p.bookingId===id),cashId),false);console.log('PASS uncollected cash cancellation releases owned slot');
 for(const route of ['safespace/privacy.html','safespace/terms.html','safespace/reset-journal.html','safespace/admin-payouts.html']){
 await page.setViewportSize({width:390,height:844});await page.goto(url(route));await page.waitForTimeout(100);
 const w=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]); assert.equal(w[0],w[1],route+' mobile overflow');console.log('MOBILE',route,w.join('/'));}
 console.log('PAGE ERRORS',errors); assert.equal(errors.length,0);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
