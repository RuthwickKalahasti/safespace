import {CONFIG} from './config.js';
const status=document.getElementById('actionStatus'),form=document.getElementById('resetAction'),params=new URLSearchParams(location.search),mode=params.get('mode'),code=params.get('oobCode'),apiKey=params.get('apiKey');
// Strip bearer token from address/history immediately; never use an arbitrary continueUrl or log the code.
history.replaceState(null,'',location.pathname);
const say=s=>status.textContent=s;
(async()=>{
 const fb=CONFIG.firebase;
 if(!fb?.apiKey||fb.apiKey.startsWith('YOUR')||!code||apiKey!==fb.apiKey||!['verifyEmail','resetPassword','recoverEmail'].includes(mode)){say('Invalid or unsupported email link. Return to SafeSpace and request a new one.');return;}
 if(/--.+\.web\.app$/.test(location.hostname)){say('Email actions are disabled in this preview. Return to the official SafeSpace site.');return;}
 const base='https://www.gstatic.com/firebasejs/10.12.2/';
 const [app,au]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js')]);
 const instance=app.initializeApp(fb);
 if(CONFIG.appCheckSiteKey){const ac=await import(base+'firebase-app-check.js');const Provider=CONFIG.appCheckProvider==='v3'?ac.ReCaptchaV3Provider:ac.ReCaptchaEnterpriseProvider;ac.initializeAppCheck(instance,{provider:new Provider(CONFIG.appCheckSiteKey),isTokenAutoRefreshEnabled:true});}
 const auth=au.getAuth(instance);
 if(CONFIG.emulatorOnly){if(!['localhost','127.0.0.1'].includes(location.hostname)||!fb.projectId.startsWith('demo-'))throw Error('Invalid emulator');au.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});}
 await au.setPersistence(auth,au.inMemoryPersistence);
 if(mode==='verifyEmail'){await au.applyActionCode(auth,code);say('Email verified successfully. Return to SafeSpace and sign in or refresh your account.');}
 else if(mode==='recoverEmail'){await au.checkActionCode(auth,code);await au.applyActionCode(auth,code);say('Email address restored. Return to SafeSpace and reset your password if you did not request the change.');}
 else{
  await au.verifyPasswordResetCode(auth,code);say('Choose a new password for your account.');form.hidden=false;
  form.onsubmit=async e=>{e.preventDefault();const pw=document.getElementById('newPw'),again=document.getElementById('confirmPw'),btn=form.querySelector('button');if(pw.value!==again.value||pw.value.length<8){say('Use at least 8 characters and matching passwords.');return;}btn.disabled=true;try{await au.confirmPasswordReset(auth,code,pw.value);form.hidden=true;say('Password updated. Return to SafeSpace and sign in.');}catch(err){say(err.code==='auth/weak-password'?'Choose a stronger password.':'Could not reset password. Request a new link if this one has expired.');}finally{pw.value='';again.value='';btn.disabled=false;}};
 }
})().catch(()=>say('This link could not be completed. It may be expired or already used. Return to SafeSpace and check your account or request a new email.'));
