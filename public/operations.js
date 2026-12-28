// No remote telemetry. Fixed diagnostic categories only, never errors, names or references.
const KEY='ss_diagnostics_v2';
export function recordDiagnostic(category,storage=localStorage){
 if(!['runtime','promise','booking','payment','auth','backup'].includes(category))return;
 try{const rows=JSON.parse(storage.getItem(KEY)||'{}');rows[category]=Math.min(9999,(Number(rows[category])||0)+1);storage.setItem(KEY,JSON.stringify(rows));}catch{}
}
export function installDiagnostics(){addEventListener('error',()=>recordDiagnostic('runtime'));addEventListener('unhandledrejection',()=>recordDiagnostic('promise'));}
export function diagnostics(storage=localStorage){try{const r=JSON.parse(storage.getItem(KEY)||'{}');return Object.fromEntries(['runtime','promise','booking','payment','auth','backup'].map(k=>[k,Number(r[k])||0]));}catch{return {};}}
export function calendarEvent(date,time,minutes){
 const match=/^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(time);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!match||!Number.isInteger(minutes)||minutes<30||minutes>120)throw Error('Invalid slot');
 const h=(Number(match[1])%12)+(match[3]==='PM'?12:0);
 const start=new Date(date+'T'+String(h).padStart(2,'0')+':'+match[2]+':00+05:30');
 const iso=n=>new Date(n).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SafeSpace//Reminder//EN','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@safespace','DTSTAMP:'+iso(Date.now()),'DTSTART:'+iso(start),'DTEND:'+iso(+start+minutes*60000),'SUMMARY:Private appointment','BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Private appointment reminder','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
export function downloadCalendar(date,time,minutes){const u=URL.createObjectURL(new Blob([calendarEvent(date,time,minutes)],{type:'text/calendar'})),a=document.createElement('a');a.href=u;a.download='appointment.ics';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
