// Client-side backup encryption. Passphrase is never stored or transmitted.
const encoder = new TextEncoder();
const base64 = bytes => { let binary=''; for(let i=0;i<bytes.length;i+=16384) binary += String.fromCharCode(...bytes.subarray(i,i+16384)); return btoa(binary); };
export async function encryptBackup(value, passphrase) {
 if(typeof passphrase!=='string'||passphrase.length<12) throw new Error('Use a passphrase of at least 12 characters.');
 const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12)), iterations=600000;
 const material=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt']);
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(value))));
 return {format:'safespace-encrypted-backup-v1',kdf:'PBKDF2-SHA256',cipher:'AES-256-GCM',iterations,salt:base64(salt),iv:base64(iv),data:base64(cipher)};
}

// Decrypt only locally. Validate parameters before doing expensive work; no plaintext stored.
export async function decryptBackup(value, passphrase) {
 if(!value || value.format!=='safespace-encrypted-backup-v1'||value.kdf!=='PBKDF2-SHA256'||value.cipher!=='AES-256-GCM'||value.iterations!==600000)throw Error('Unsupported backup format');
 if(typeof passphrase!=='string'||passphrase.length<12)throw Error('Invalid passphrase');
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const salt=decode(value.salt),iv=decode(value.iv),data=decode(value.data);
 if(salt.length!==16||iv.length!==12||data.length<16||data.length>50*1024*1024)throw Error('Invalid backup parameters');
 const material=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:value.iterations},material,{name:'AES-GCM',length:256},false,['decrypt']);
 const out=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data)));
 if(out?.app!=='SafeSpace'||!out.collections||typeof out.collections!=='object'||Object.values(out.collections).some(v=>!Array.isArray(v)))throw Error('Not a SafeSpace collection export');
 return out;
}
