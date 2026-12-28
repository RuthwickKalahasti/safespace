// Isolated browser integration, actual Firebase SDK and local emulators only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const origin='http://127.0.0.1:8765',project='demo-aki-staging',apiKey='synthetic-key';
const oob=async(email,type)=>{const data=await(await fetch('http://127.0.0.1:9099/emulator/v1/projects/'+project+'/oobCodes')).json();return data.oobCodes.filter(x=>x.email===email&&x.requestType===type).at(-1)?.oobCode;};
const waitCode=async(e,t)=>{for(let i=0;i<30;i++){const c=await oob(e,t);if(c)return c;await new Promise(r=>setTimeout(r,250));}throw Error('No emulator action code');};
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
 try{
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},timezoneId:'Asia/Kolkata'});
 await ctx.route('**/*',async r=>{
  const u=r.request().url();
  if(u===origin+'/safespace/config.js'){const response=await r.fetch();return r.fulfill({response,body:(await response.text())+'\nObject.assign(CONFIG,{demoMode:false,emulatorOnly:true,firebase:{apiKey:"synthetic-key",authDomain:"localhost",projectId:"demo-aki-staging",appId:"synthetic-app"}});'});}
  const m=u.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-(?:app|auth|firestore)\.js)$/);
  if(m)return r.fulfill({path:path.join(__dirname,'node_modules/firebase',m[1]),contentType:'application/javascript',headers:{'access-control-allow-origin':'*'}});
  if([origin,'http://127.0.0.1:9099','http://127.0.0.1:8080'].some(x=>u.startsWith(x+'/')))return r.continue();
  return r.abort();
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const email='browser-'+Date.now()+'@example.invalid',pw='synthetic-password-123',pw2='new-synthetic-password-456';
 await page.goto(origin+'/safespace/#account');await page.waitForSelector('#customerSignedOut:not([hidden])');
 await page.locator('[data-customer="mode-register"]').click();await page.locator('#customerEmail').fill(email);await page.locator('#customerPw').fill(pw);await page.locator('#customerConfirm').fill('mismatch');await page.locator('#customerSubmit').click();await page.waitForFunction(()=>document.querySelector('#customerState').textContent.includes('matching'));await page.locator('#customerConfirm').fill(pw);await page.locator('#customerSubmit').click();await page.waitForSelector('#customerPending:not([hidden])');
 console.log('PASS customer registration and matching password validation');
 assert.equal(await page.locator('#customerSignedOut').isVisible(),false);assert.equal(await page.locator('#customerPending').isVisible(),true);
 const code=await waitCode(email,'VERIFY_EMAIL');const action=await ctx.newPage();await action.goto(origin+'/safespace/auth-action.html?mode=verifyEmail&apiKey='+apiKey+'&oobCode='+encodeURIComponent(code));await action.waitForFunction(()=>document.querySelector('#actionStatus').textContent.includes('verified successfully'));await action.close();
 await page.bringToFront();if(await page.locator('[data-customer="refresh"]').isVisible())await page.locator('[data-customer="refresh"]').click();await page.waitForFunction(()=>document.querySelector('#customerIdentity').textContent.includes('Email verified'));
 assert.equal(await page.locator('#bContact').inputValue(),email);assert.equal(await page.locator('#customerPending').isVisible(),false);console.log('PASS branded verification, refresh token and populated contact');
 for(const width of [320,390,768,1363]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}await page.setViewportSize({width:390,height:844});console.log('PASS responsive account card at four widths');
 await page.locator('#durGrid [data-m="30"]').click();await page.locator('#calendar [data-cal="1"]').click();await page.locator('#calendar .day:not([disabled])').nth(1).click();await page.waitForSelector('#slots .pill:not([disabled])');await page.locator('#slots .pill:not([disabled])').first().click();await page.locator('#bName').fill('Synthetic Customer');await page.locator('#bConsent').check();await page.locator('#proceedBtn').click();await page.waitForURL('**/#pay',{timeout:20000});await page.waitForSelector('#bkId');const id=await page.locator('#bkId').innerText();console.log('PASS actual browser transaction against matching Firestore rules');
 await page.locator('#utrInput').fill('123456789012');await page.locator('#payConfirm').click();await page.waitForSelector('#payDone:not([hidden])');console.log('PASS synthetic UPI pending verification (no payment)');
 await page.goto(origin+'/safespace/#check');await page.locator('#chkId').fill(id);await page.locator('#chkContact').fill(email);await page.locator('#checkForm button').click();await page.waitForSelector('#chkResult .status-card');assert.match(await page.locator('#chkResult').innerText(),/Pending Verification/);console.log('PASS owner booking lookup');
 await page.goto(origin+'/safespace/#account');await page.locator('[data-customer="out"]').click();await page.waitForSelector('#customerSignedOut:not([hidden])');
 await page.goto(origin+'/safespace/#check');await page.locator('#chkId').fill(id);await page.locator('#chkContact').fill(email);await page.locator('#checkForm button').click();await page.waitForFunction(()=>document.querySelector('#chkResult').textContent.includes('sign in'));console.log('PASS signed-out owner booking lookup denied');
 await page.goto(origin+'/safespace/#account');await page.locator('[data-customer="mode-reset"]').click();await page.locator('#customerEmail').fill(email);await page.locator('#customerSubmit').click();const reset=await waitCode(email,'PASSWORD_RESET');
 const resetPage=await ctx.newPage();await resetPage.goto(origin+'/safespace/auth-action.html?mode=resetPassword&apiKey='+apiKey+'&oobCode='+encodeURIComponent(reset));await resetPage.waitForSelector('#resetAction:not([hidden])');await resetPage.locator('#newPw').fill(pw2);await resetPage.locator('#confirmPw').fill(pw2);await resetPage.locator('#resetAction button').click();await resetPage.waitForFunction(()=>document.querySelector('#actionStatus').textContent.includes('Password updated'));await resetPage.close();
 await page.locator('[data-customer="mode-signin"]').click();await page.locator('#customerEmail').fill(email);await page.locator('#customerPw').fill(pw2);await page.locator('#customerSubmit').click();await page.waitForFunction(()=>document.querySelector('#customerIdentity').textContent.includes('Email verified'));console.log('PASS password reset and sign in with new password');
 await page.locator('#customerSettings summary').click();await page.locator('#customerDeletePw').fill(pw2);page.once('dialog',d=>d.accept());await page.locator('[data-customer="delete"]').click();await page.waitForSelector('#customerSignedOut:not([hidden])');console.log('PASS customer deletion with password reauthentication');
 assert.deepEqual(errors,[]);console.log('PASS no browser page errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
