// SafeSpace safety helpers: crisis-word check, consent record, spam guards.
const RISK = [
  /\bsuicid/i, /kill(ing)? my ?self/i, /end(ing)? (my|this) life/i, /\bwant(ed)? to die\b/i, /\bwanna die\b/i, /better off dead/i,
  /no (reason|point) (to|in) (live|living)/i, /self[- ]?harm/i, /hurt(ing)? my ?self/i, /cut(ting)? my ?self/i, /\boverdose\b/i,
  /don'?t want to (live|be alive|wake up)/i, /take my (own )?life/i,
  /aatma ?hatya/i, /khud ?kushi/i, /mar(na|ne) (chahta|chahti)/i, /jeena nahi/i, /chachipo/i, /saavu/i, /saaga/i, /sethu poga/i, /saayabe/i,
  /आत्महत्या/, /मरना चाहत/, /ఆత్మహత్య/, /చచ్చిపో/, /தற்கொலை/, /சாக வேண்டும்/, /ಆತ್ಮಹತ್ಯೆ/, /ಸಾಯಬೇಕು/
];
export const hasRisk = text => RISK.some(r => r.test(String(text || '')));

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Shows a gentle crisis card. Resolves true if the visitor chooses to continue sending.
export function crisisCheck(text) {
  if (!hasRisk(text)) return Promise.resolve(true);
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'crisis-dlg';
    d.setAttribute('aria-labelledby', 'crisisH');
    d.innerHTML = `<div class="crisis-in">
      <div class="crisis-ic" aria-hidden="true">💚</div>
      <h2 id="crisisH">I'm really glad you wrote this down.</h2>
      <p>It sounds like you might be in a lot of pain right now. You deserve support straight away, from someone who can help immediately.</p>
      <div class="crisis-btns">
        <a class="btn btn-primary" href="tel:14416">📞 Call Tele-MANAS 14416 <small>(free, 24×7, your language)</small></a>
        <a class="btn btn-outline" href="tel:112">🚨 Emergency 112</a>
      </div>
      <p class="muted small">If you are not in immediate danger, you can still send this. I read every message, but I may not reply right away.</p>
      <div class="crisis-foot"><button class="btn btn-ghost btn-sm" type="button" data-v="0">Go back and edit</button><button class="btn btn-ghost btn-sm" type="button" data-v="1">I'm safe right now, send it</button></div>
    </div>`;
    document.body.append(d);
    const close = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) close(b.dataset.v === '1'); });
    d.addEventListener('cancel', e => { e.preventDefault(); close(false); });
    d.showModal();
  });
}

// Browser-level limit: max `n` sends per `mins` minutes for a given action.
export function rateOk(action, n, mins) {
  const k = 'ss_rate_' + action, now = Date.now();
  let list = []; try { list = JSON.parse(localStorage.getItem(k) || '[]').filter(t => now - t < mins * 60000); } catch {}
  if (list.length >= n) return false;
  list.push(now); localStorage.setItem(k, JSON.stringify(list)); return true;
}

// Successful reservations only; separate from legacy attempt counters. Not a server-side limit.
export function bookingWait(storage = localStorage, now = Date.now(), uid) {
  let list = [];
  try { list = JSON.parse(storage.getItem(uid?'ss_successful_bookings_v2_'+uid:'ss_successful_bookings_v1') || '[]').filter(t => Number.isFinite(t) && t <= now && now-t < 3600000); } catch {}
  return list.length < 3 ? 0 : Math.max(1, Math.ceil((Math.min(...list)+3600000-now)/60000));
}
export function recordBooking(storage = localStorage, now = Date.now(), uid) {
  let list = [];
  try { list = JSON.parse(storage.getItem(uid?'ss_successful_bookings_v2_'+uid:'ss_successful_bookings_v1') || '[]').filter(t => Number.isFinite(t) && t <= now && now-t < 3600000); } catch {}
  try { storage.setItem(uid?'ss_successful_bookings_v2_'+uid:'ss_successful_bookings_v1', JSON.stringify([...list,now].slice(-3))); } catch {}
}

// Honeypot: a hidden field real people never fill in.
export const isBot = el => !!(el && el.value);

export const CONSENT_VERSION = '2026-12-26';
export const consentRecord = () => ({ version: CONSENT_VERSION, adult: true, at: Date.now() });
export { esc };
