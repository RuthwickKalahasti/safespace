// Offline decrypt only. Does not upload or restore records to Firebase.
import {readFile,writeFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
const [infile,outfile]=process.argv.slice(2);
if (!infile||!outfile) throw new Error('Usage: node decrypt-backup.mjs encrypted.json output.json');
const x=JSON.parse(await readFile(infile,'utf8'));
if(x.format!=='safespace-encrypted-backup-v1'||x.iterations!==600000||x.cipher!=='AES-256-GCM'||x.kdf!=='PBKDF2-SHA256')throw new Error('Unexpected backup format');
const rl=createInterface({input:process.stdin,output:process.stdout});
const pass=await rl.question('Backup passphrase (visible on this terminal; use a private terminal): ');rl.close();
const subtle=webcrypto.subtle, from=s=>Buffer.from(s,'base64');
const m=await subtle.importKey('raw',Buffer.from(pass),'PBKDF2',false,['deriveKey']);
const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:from(x.salt),iterations:x.iterations},m,{name:'AES-GCM',length:256},false,['decrypt']);
const plaintext=Buffer.from(await subtle.decrypt({name:'AES-GCM',iv:from(x.iv)},key,from(x.data)));
JSON.parse(plaintext.toString());
await writeFile(outfile,plaintext,{flag:'wx',mode:0o600});console.log('Decrypted locally. Treat output as sensitive; do not upload it.');
