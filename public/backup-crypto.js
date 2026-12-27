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
