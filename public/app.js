import {installDiagnostics, recordDiagnostic, downloadCalendar} from './operations.js';
import { CONFIG } from './config.js';
import { crisisCheck, hasRisk, rateOk, bookingWait, recordBooking, isBot, consentRecord } from './safety.js';
import { STRINGS, LANGS } from './i18n.js';
import { createStore, paymentRefKey, validPaymentReference } from './data.js';
import { referenceHTML, bindReferenceCopy, paymentState, paymentLabel, paymentStatusText, paymentMethodLabel, sessionLabel, needsReview, canComplete, isReportablePaid, matchesBooking } from './admin-ui.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
const rid = (n = 26) => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(n))].map(x => a[x % a.length]).join(''); };
const norm = s => (s.includes('@') ? s.trim().toLowerCase() : s.trim().replace(/[\s\-()]/g, '').replace(/^\+?91(?=\d{10}$)/, ''));
async function sha(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm(s))); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
const isPhone = s => /^\+?[\d\s\-()]{10,16}$/.test(s.trim()) && s.replace(/\D/g, '').length >= 10;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const istNow = () => new Date(new Date().toLocaleString('en-US', {timeZone:'Asia/Kolkata'}));
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDate = s => s ? fromIso(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtTs = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const slotMins = t => { const [, h, m, ap] = t.match(/(\d+):(\d+)\s*(AM|PM)/i); return ((+h % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0)) * 60 + +m; };
const lockId = (date, time) => `${date}_${time.replace(/[: ]/g, '')}`;
const price = m => Math.min(2000, Math.round(m / 30 * 500));
const LANG_NAMES = Object.fromEntries(LANGS.map(l => [l.key, l.native]));
const LANG_KEYS = LANGS.map(l => l.key);
const MOODS = ['Overwhelmed', 'Anxious', 'Lonely', 'Stressed', 'Burnout', 'Just Need to Vent', 'Other'];
const TOPICS = ['Work Stress', 'Relationships', 'Burnout', 'Family', 'Overthinking', 'General Life', 'Other'];
const STATUS = { new: 'New', cancelled:'Cancelled', pending: 'Pending Verification', confirmed: 'Confirmed', replied: 'Replied', completed: 'Completed', rescheduled: 'Rescheduled' };
const badge = (s, booking=false) => `<span class="badge st-${esc(s)}">${esc(booking && s==='new' ? 'Awaiting payment' : STATUS[s] || s)}</span>`;
const SCORE_EMOJI = ['😞', '😕', '😐', '🙂', '😊'];

function toast(msg, ms = 3200) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied: ' + text); } catch { toast('Copy failed, please select and copy manually'); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-copy-from]'); if (b) copy($('#' + b.dataset.copyFrom).textContent.trim()); });

function pills(el, values, { selected, labels, onChange, disabled = [] } = {}) {
  el.innerHTML = values.map(v => `<button type="button" class="pill" data-value="${esc(v)}" aria-pressed="${v === selected}" ${disabled.includes(v) ? 'disabled' : ''}>${esc(labels?.[v] ?? v)}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('.pill'); if (!b || b.disabled) return;
    $$('.pill', el).forEach(p => p.setAttribute('aria-pressed', p === b));
    onChange?.(b.dataset.value);
  };
}
function seg(el, items, selected, onChange) {
  el.innerHTML = items.map(([v, label, i18n]) => `<button type="button" data-value="${v}" aria-pressed="${v === selected}" ${i18n ? `data-i18n="${i18n}"` : ''}>${esc(label)}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); onChange(b.dataset.value); };
}

installDiagnostics();
const store = await createStore(CONFIG);
if(store.preview){$('#demoBanner').hidden=false;$('#demoBanner').textContent='Preview only — database and account changes are disabled. Do not make payments.';}
if (!store.live) { $('#demoBanner').hidden = false; if (!store.available) $('#demoBanner').textContent = 'SafeSpace is temporarily unavailable. No bookings or messages will be saved; please try again later.'; }
$$('.owner-name').forEach(e => e.textContent = CONFIG.ownerName);

/* ---------- theme & language ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t; localStorage.setItem('ss_theme', t);
  $('meta[name=theme-color]').content = t === 'dark' ? '#1B2120' : '#F9F7F4';
  $('#themeToggle').setAttribute('aria-label', t === 'dark' ? 'Switch to light' : 'Switch to Evening Calm');
}
setTheme(localStorage.getItem('ss_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#themeToggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

let lang = localStorage.getItem('ss_lang') || 'en';
const t = k => STRINGS[lang]?.[k] ?? STRINGS.en[k] ?? k;
$('#langSelect').innerHTML = LANGS.map(l => `<option value="${l.code}">${l.native}</option>`).join('');
function applyLang() {
  document.documentElement.lang = lang; $('#langSelect').value = lang; localStorage.setItem('ss_lang', lang);
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
}
$('#langSelect').onchange = e => { lang = e.target.value; applyLang(); if(document.body.dataset.screen==='pay')updatePayButton(); };
$('#heroLangs').innerHTML = LANGS.map(l => `<span lang="${l.code}">${l.native}</span>`).join('');
$('#aboutLangs').innerHTML = $('#heroLangs').innerHTML;

/* ---------- router ---------- */
const ROUTES = { home: ['home'], how: ['home', 'how'], share: ['share'], journal: ['share'], book: ['book'], account: ['book','customerAccount'], pay: ['pay'], about: ['about'], check: ['about', 'check'], crisis: ['about', 'crisis'], feedback: ['about', 'feedback'], admin: ['admin'] };
function route() {
  const h = location.hash.slice(1) || 'home';
  const [scr, anchor] = ROUTES[h] || (h === 'tools' ? ['tools'] : h === 'resources' ? ['resources'] : h.startsWith('tools-') ? ['tools', h] : h.startsWith('resources-') ? ['resources', h] : ROUTES.home);
  $$('.screen').forEach(s => s.hidden = s.dataset.screen !== scr);
  document.body.dataset.screen = scr;
  $('#summaryBar').hidden = scr !== 'book';
  $$('.nav-links a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + h));
  $('#navLinks').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
  if (scr === 'share') setShareTab(h === 'journal' ? 'journal' : 'vent');
  if (scr === 'book') { updateResumeLink(); renderCal(); if(B.date)renderSlots(); updateSummary(); }
  if (scr === 'pay') refreshCheckout();
  if (scr === 'admin') { initAdmin(); if (!$('#adminApp').hidden) startAdmin(); } else if(adminBooted && A.started) stopAdmin();
  if (scr !== 'about') { replyUnsub?.(); replyUnsub=null; $('#replyThread').textContent=''; $('#chkResult').textContent=''; }
  if (scr !== 'home' && breath.running) toggleBreath();
  requestAnimationFrame(() => anchor ? document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }) : window.scrollTo(0, 0));
}
addEventListener('hashchange', route);
$('#menuBtn').onclick = () => { const o = $('#navLinks').classList.toggle('open'); $('#menuBtn').setAttribute('aria-expanded', o); };

/* ---------- breathing ---------- */
const breath = { running: false, phase: 0, left: 60, timer: null, tick: null };
const PHASES = [['breath.inhale', 1], ['breath.hold', 1], ['breath.exhale', .55]];
function breathStep() {
  const [k, s] = PHASES[breath.phase % 3];
  $('#breathLabel').dataset.i18n = k; $('#breathLabel').textContent = t(k);
  $('#breathCircle').style.transform = `scale(${s})`;
  breath.phase++;
}
function toggleBreath() {
  breath.running = !breath.running;
  const k = breath.running ? 'breath.pause' : 'breath.start';
  $('#breathBtn').dataset.i18n = k; $('#breathBtn').textContent = t(k);
  if (breath.running) {
    if (breath.left <= 0) { breath.left = 60; breath.phase = 0; }
    breathStep(); breath.timer = setInterval(breathStep, 4000);
    breath.tick = setInterval(() => {
      breath.left--; $('#breathTimer').textContent = `0:${String(Math.max(0, breath.left)).padStart(2, '0')}`;
      if (breath.left <= 0) { toggleBreath(); $('#breathLabel').textContent = 'Well done. Notice how you feel.'; $('#breathCircle').style.transform = 'scale(.55)'; }
    }, 1000);
  } else { clearInterval(breath.timer); clearInterval(breath.tick); }
}
$('#breathBtn').onclick = toggleBreath;

/* ---------- testimonials ---------- */
function renderTesti(list) {
  const real = (list || []).sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
  const items = real.filter(x=>x.publicationConsent===true);
  $('#testiNote').textContent = items.length ? '' : 'No published feedback yet.';
  $('#testiRow').innerHTML = items.map(x => `<article class="card testi"><div class="shift" aria-label="feedback rating">${x.score}/5</div><p>“${esc(x.text)}”</p><small>Anonymous${x.lang ? ' · ' + esc(x.lang) : ''}</small></article>`).join('');
}
store.listen('testimonials', rows => renderTesti(rows), {field:'publicationConsent', value:true});

/* ---------- share: vent ---------- */
function setShareTab(tab) {
  $('#tabVent').setAttribute('aria-selected', tab === 'vent'); $('#tabJournal').setAttribute('aria-selected', tab === 'journal');
  $('#panelVent').hidden = tab !== 'vent'; $('#panelJournal').hidden = tab !== 'journal';
}
$$('[data-tab]').forEach(b => b.onclick = () => { history.replaceState(null, '', b.dataset.tab === 'journal' ? '#journal' : '#share'); setShareTab(b.dataset.tab); });
const vent = { language: 'English', mood: '' };
pills($('#ventLang'), LANG_KEYS, { selected: 'English', labels: LANG_NAMES, onChange: v => vent.language = v });
pills($('#ventMood'), MOODS, { onChange: v => vent.mood = v });
$('#ventMsg').oninput = e => $('#ventCount').textContent = `${e.target.value.length} / 5000`;
$('#ventReply').onchange = e => $('#ventContactWrap').hidden = !e.target.checked;
$('#ventForm').onsubmit = async e => {
  e.preventDefault();
  if(!store.available)return toast('Service unavailable. Please try again later.');
  if(store.preview)return toast('Preview is read-only. New reservations are disabled until the release is deployed with matching security rules.',6500);
  const msg = $('#ventMsg').value.trim();
  if (msg.length < 3) { $('#ventMsg').classList.add('invalid'); return toast('Write a few words first. There is no wrong way to say it.'); }
  $('#ventMsg').classList.remove('invalid');
  const contact = $('#ventReply').checked ? $('#ventContact').value.trim() : '';
  if (contact && !isEmail(contact)) return toast('That email looks incomplete. Leave it blank to use your chat code only.');
  if (!$('#ventConsent').checked) { $('#ventConsent').closest('.consent').classList.add('invalid'); return toast('Please confirm you are 18+ and agree to the Privacy Policy and Terms.'); }
  $('#ventConsent').closest('.consent').classList.remove('invalid');
  $('#ventSend').disabled = true;
  const goOn = await crisisCheck(msg); $('#ventSend').disabled = false;
  if (!goOn) return;
  const code = 'SS-' + rid(26), now = Date.now();
  if (isBot($('#ventHp'))) return toast('Your request could not be submitted.');
  if (!rateOk('vent', 5, 60)) return toast('You have sent several messages in the last hour. Please wait a little before sending more.');
  const data = { nickname: $('#ventNick').value.trim().slice(0, 40) || 'Anonymous', language: vent.language, mood: vent.mood || 'Unspecified', message: msg.slice(0, 5000), wantsReply: $('#ventReply').checked, contact, status: 'new', createdAt: now, consent: consentRecord(), riskFlag: hasRisk(msg) };
  const btn = $('#ventSend'); btn.disabled = true;
  try {
    await store.batch([['set', 'vents', code, data], ['set', 'threads', code, { type: 'vent', createdAt: now }]]);
    $('#ventCode').textContent = code; $('#ventForm').hidden = true; $('#ventDone').hidden = false;
  } catch (err) { console.error(err); toast('Could not send right now. Please try again in a moment.'); }
  finally { btn.disabled = false; }
};
$('#ventAgain').onclick = () => { $('#ventForm').reset(); $('#ventCount').textContent = '0 / 5000'; $('#ventContactWrap').hidden = true; $('#ventForm').hidden = false; $('#ventDone').hidden = true; };

/* ---------- journal (local only) ---------- */
const JKEY = 'ss_journal', J_EMOJI = ['😢', '😟', '😐', '🙂', '😊', '😌'];
let jMood = '';
$('#journalMood').innerHTML = J_EMOJI.map(m => `<button type="button" role="radio" aria-checked="false" data-m="${m}" aria-label="mood ${m}">${m}</button>`).join('');
$('#journalMood').onclick = e => { const b = e.target.closest('button'); if (!b) return; jMood = b.dataset.m; $$('button', $('#journalMood')).forEach(x => x.setAttribute('aria-checked', x === b)); };
const jLoad = () => JSON.parse(localStorage.getItem(JKEY) || '[]');
function renderJournal() {
  const list = jLoad();
  $('#journalList').innerHTML = list.length ? list.map(x => `<li><span class="em">${esc(x.mood)}</span><div><small class="muted">${fmtTs(x.ts)}</small><p>${esc(x.text) || '<em>No words, just a check-in.</em>'}</p></div><button class="btn btn-ghost btn-sm" data-del="${x.id}" type="button">Delete Entry</button></li>`).join('') : '<li class="muted" style="display:block">No entries yet. Your first check-in will appear here.</li>';
}
$('#journalSave').onclick = () => {
  if (!jMood) return toast('Pick an emoji for how you feel.');
  const list = jLoad(); list.unshift({ id: rid(8), mood: jMood, text: $('#journalText').value.trim(), ts: Date.now() });
  localStorage.setItem(JKEY, JSON.stringify(list)); $('#journalText').value = ''; jMood = '';
  $$('button', $('#journalMood')).forEach(x => x.setAttribute('aria-checked', 'false')); renderJournal(); toast('Saved on this device only.');
};
$('#journalList').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; if (!confirm('Delete this entry?')) return; localStorage.setItem(JKEY, JSON.stringify(jLoad().filter(x => x.id !== b.dataset.del))); renderJournal(); };
renderJournal();

/* ---------- booking ---------- */
const DURS = [[30, 'Quick Check-In', 'Focused vent or quick clarity'], [60, 'Deep Listen', 'Full 1-hour private session at your pace'], [90, 'Extended Session', 'Unrushed deep dive with extra space'], [120, 'Full Support Session', 'Maximum-length session for heavy days']];
const B = { minutes: 60, meeting: 'virtual', mode: 'Voice Call', language: 'English', date: '', time: '', topic: '' };
const durName = m => (DURS.find(d => d[0] === m) || [m, 'Custom Session'])[1];
function renderDur() {
  $('#durGrid').innerHTML = DURS.map(([m, n, d]) => `<button type="button" class="dur" data-m="${m}" aria-pressed="${B.minutes === m}"><span class="min">${m === 120 ? '120 min (2 hrs)' : m + ' minutes'}</span><span class="nm">${n}</span><span class="pr">${inr(price(m))}</span><span class="ds">${d}</span></button>`).join('');
  $('#durLabel').textContent = `${B.minutes} min · ${inr(price(B.minutes))}`; $('#durSlider').value = B.minutes;
}
$('#durGrid').onclick = e => { const b = e.target.closest('.dur'); if (!b) return; B.minutes = +b.dataset.m; renderDur(); if (B.date) { B.time=''; renderSlots(); } updateSummary(); };
$('#durSlider').oninput = e => { B.minutes = +e.target.value; renderDur(); if (B.date) { B.time=''; renderSlots(); } updateSummary(); };
renderDur();
seg($('#meetSeg'), [['virtual', 'Virtual', 'book.virtual'], ['inperson', 'In Person', 'book.inperson']], 'virtual', v => {
  B.meeting = v; $('#modeWrap').hidden = v !== 'virtual'; $('#locWrap').hidden = v !== 'inperson'; updateSummary();
});
seg($('#modeSeg'), [['Voice Call', 'Voice Call'], ['Text Chat', 'Text Chat'], ['Video Call', 'Video Call']], 'Voice Call', v => { B.mode = v; updateSummary(); });
$('#locHint').textContent = `In-person sessions are available in ${CONFIG.inPersonArea}. The exact spot is confirmed with you after booking.`;
pills($('#bookLang'), LANG_KEYS, { selected: 'English', labels: LANG_NAMES, onChange: v => { B.language = v; updateSummary(); } });
pills($('#bookTopic'), TOPICS, { onChange: v => B.topic = v });

let blocked = [], calMonth = new Date(istNow().getFullYear(), istNow().getMonth(), 1);
const blockedDays = () => new Set(blocked.filter(b => b.time === 'ALL').map(b => b.date));
store.listen('blocked', rows => { blocked = rows || []; if (document.body.dataset.screen === 'book') { renderCal(); if (B.date) renderSlots(); } });
function renderCal() {
  const today = istNow(); today.setHours(0, 0, 0, 0);
  const max = new Date(today); max.setDate(max.getDate() + CONFIG.bookingWindowDays);
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const bd = blockedDays();
  const canPrev = calMonth > new Date(today.getFullYear(), today.getMonth(), 1), canNext = new Date(y, m + 1, 1) <= max;
  let html = `<div class="cal-head"><button class="icon-btn" type="button" data-cal="-1" ${canPrev ? '' : 'disabled'} aria-label="Previous month">‹</button><span>${calMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span><button class="icon-btn" type="button" data-cal="1" ${canNext ? '' : 'disabled'} aria-label="Next month">›</button></div><div class="cal-grid">`;
  html += ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<span class="wd">${d}</span>`).join('') + '<span></span>'.repeat(first);
  for (let d = 1; d <= days; d++) {
    const dt = new Date(y, m, d), k = iso(dt);
    const isBlocked = bd.has(k) || CONFIG.closedWeekdays.includes(dt.getDay());
    const off = dt < today || dt > max || isBlocked;
    html += `<button type="button" class="day${dt.getTime() === today.getTime() ? ' today' : ''}${isBlocked ? ' blocked' : ''}" data-date="${k}" ${off ? 'disabled' : ''} aria-pressed="${B.date === k}" aria-label="${fmtDate(k)}${isBlocked ? ', unavailable' : ''}">${d}</button>`;
  }
  $('#calendar').innerHTML = html + '</div>';
}
$('#calendar').onclick = e => {
  const nav = e.target.closest('[data-cal]'); if (nav) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + +nav.dataset.cal, 1); return renderCal(); }
  const d = e.target.closest('.day'); if (!d || d.disabled) return;
  B.date = d.dataset.date; B.time = ''; renderCal(); renderSlots(); updateSummary();
};
async function renderSlots() {
  const date = B.date, duration=B.minutes; $('#slotHint').textContent = `Available times on ${fmtDate(date)} (IST)`;
  $('#slots').innerHTML = '<span class="muted small">Checking availability…</span>';
  let taken = [];
  try { taken = await store.where('slotLocks', 'date', date); } catch (e) { if (date === B.date && duration===B.minutes) { B.time = ''; $('#slots').textContent = 'Availability could not be checked. Please try again.'; updateSummary(); } return; }
  if (date !== B.date || duration!==B.minutes) return;
  const blockedHours = blocked.filter(b => b.date === date).map(b => b.time);
  const now = istNow(), isToday = date === iso(now), nowMins = now.getHours() * 60 + now.getMinutes() + 60;
  const disabled = CONFIG.slots.filter(s => taken.some(x => slotMins(s) < slotMins(x.time)+(x.minutes||120) && slotMins(x.time) < slotMins(s)+B.minutes) || blockedHours.includes('ALL') || blockedHours.some(t => t!=='ALL' && slotMins(s)<slotMins(t)+30 && slotMins(t)<slotMins(s)+B.minutes) || (isToday && slotMins(s) < nowMins));
  if (disabled.includes(B.time)) { B.time = ''; updateSummary(); }
  if (disabled.length === CONFIG.slots.length) $('#slotHint').textContent = 'No times left on this date. Please choose another day.';
  pills($('#slots'), CONFIG.slots, { selected: B.time, disabled, onChange: v => { B.time = v; updateSummary(); } });
}
function updateSummary() {
  const rows = [['Duration', `${B.minutes} min`], ['Type', B.meeting === 'inperson' ? 'In Person' : 'Virtual'], ...(B.meeting === 'virtual' ? [['Mode', B.mode]] : []), ['Language', LANG_NAMES[B.language]], ['Date & Time', B.date ? `${fmtDate(B.date)}${B.time ? ', ' + B.time + ' IST' : ''}` : 'Not selected']];
  $('#summaryList').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('#summaryTotal').textContent = inr(price(B.minutes));
}
// Stateful customer authentication; listener and customer actions are kept separate.
const accountPanel=$('#customerAccount');
let accountRefresh=async()=>null;
if(store.live){
 accountPanel.hidden=false;
 $('#previewAccountNotice').hidden=!store.preview;
 const status=$('#customerState'), form=$('#customerForm'), email=$('#customerEmail'), pw=$('#customerPw'), confirmPw=$('#customerConfirm');
 let accountMode='signin', accountBusy=false, state=null, sequence=0;
 const message=(str)=>{status.textContent=str;};
 function mode(m){
  accountMode=m;pw.value='';confirmPw.value='';pw.type='password';
  $('#customerPasswordField').hidden=m==='reset';pw.required=m!=='reset';pw.autocomplete=m==='register'?'new-password':'current-password';
  $('#customerConfirmField').hidden=m!=='register';confirmPw.required=m==='register';
  $('#customerSubmit').textContent=m==='register'?'Create account':m==='reset'?'Send password reset email':'Sign in';
  $('#customerForgot').hidden=m==='reset';
  $$('[data-customer^="mode-"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.customer==='mode-'+m)));
  $('[data-customer="show-password"]').textContent='Show';$('[data-customer="show-password"]').setAttribute('aria-pressed','false');
 }
 function draw(u){
  const old=state;state=u;
  $('#customerSignedOut').hidden=!!u;$('#customerSignedIn').hidden=!u;
  $('#customerPending').hidden=!(u&&!u.listener&&!u.emailVerified);
  $('#customerSettings').hidden=!u||!!u.listener||!!store.preview;
  $('#customerIdentity').textContent=u?.listener?'Listener signed in. Sign out to use a customer account.':u?(u.emailVerified?'Email verified ✓ · ':'Verification pending · ')+u.email:'';
  if(u?.emailVerified&&(!$('#bContact').value.trim()||isEmail($('#bContact').value)))$('#bContact').value=u.email;
  if(old?.uid&&old.uid!==u?.uid){for(const id of ['bName','bContact','bNote','bLocation'])$('#'+id).value='';$('#bConsent').checked=false;if(u?.emailVerified)$('#bContact').value=u.email;resetCheckoutDraft('');sessionStorage.removeItem('ss_booking');$('#chkResult').textContent='';$('#replyThread').textContent='';replyUnsub?.();replyUnsub=null;updateResumeLink();if(location.hash==='#pay')refreshCheckout();}
 }
 accountRefresh=async(fresh=false)=>{const n=++sequence;const u=await store.accountState(fresh);if(n===sequence)draw(u);return u;};
 const errors={
 'auth/invalid-email':'Enter a valid email address.','auth/invalid-credential':'Email or password is incorrect. Try again or reset your password.','auth/wrong-password':'Email or password is incorrect.','auth/user-not-found':'Email or password is incorrect.','auth/email-already-in-use':'An account already exists for this email. Sign in instead.','auth/weak-password':'Choose a stronger password (at least 8 characters).','auth/too-many-requests':'Too many requests. Please wait before trying again.','auth/network-request-failed':'Connection failed. Check your network and retry.','auth/operation-not-allowed':'This sign-in method is unavailable. Contact the listener.','auth/requires-recent-login':'Sign in again before deleting your login.','auth/user-disabled':'This account is unavailable. Contact the listener.','safespace/preview-read-only':'Preview is read-only. Use the local test environment for account changes.'};
 async function action(fn){
  if(accountBusy)return;accountBusy=true;
  const buttons=$$('button',accountPanel);buttons.forEach(b=>b.disabled=true);form.setAttribute('aria-busy','true');message('Working…');
  try{await fn();}catch(e){message(errors[e.code]||(['Sign out of listener first','Use listener login','Customer sign-in required; listener account protected'].includes(e.message)?e.message:'Account action failed. Check your connection and try again.'));try{await accountRefresh();}catch{}}
  finally{accountBusy=false;buttons.forEach(b=>b.disabled=false);form.removeAttribute('aria-busy');pw.value='';confirmPw.value='';$('#customerDeletePw').value='';}
 }
 form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const addr=email.value.trim(), pass=pw.value;
  if(accountMode==='register'&&(pass.length<8||pass!==confirmPw.value)){message('Use at least 8 characters and matching passwords.');return;}
  void action(async()=>{
   if(accountMode==='register'){await store.customerRegister(addr,pass);await accountRefresh();message('Verification email requested. Check your inbox and spam.');}
   else if(accountMode==='reset'){await store.customerReset(addr);mode('signin');message('If the account is eligible, a password reset email will arrive.');}
   else{await store.customerSignIn(addr,pass);await accountRefresh(true);message('Signed in.');}
  });
 };
 accountPanel.addEventListener('click',e=>{
  const b=e.target.closest('[data-customer]');if(!b||accountBusy)return;const k=b.dataset.customer;
  if(k.startsWith('mode-')){mode(k.slice(5));message('');return;}
  if(k==='show-password'){const show=pw.type==='password';pw.type=show?'text':'password';b.textContent=show?'Hide':'Show';b.setAttribute('aria-pressed',String(show));return;}
  if(k==='delete'&&(!$('#customerDeletePw').value||!window.confirm('Delete your customer login? Booking records remain. This cannot be undone.'))){message('Deletion cancelled or password missing.');return;}
  void action(async()=>{
   if(k==='verify'){await store.customerVerify();message('Verification email requested. Check inbox and spam.');}
   if(k==='refresh'){const u=await accountRefresh(true);message(u?.emailVerified?'Email verified. You can reserve a session.':'Still waiting for verification. Open the email first.');}
   if(k==='out'){await store.signOut();await accountRefresh();sessionStorage.removeItem('ss_booking');updateResumeLink();$('#bContact').value='';email.value='';mode('signin');message('Signed out.');}
   if(k==='delete'){await store.customerDelete($('#customerDeletePw').value);await accountRefresh();$('#bContact').value='';message('Customer login deleted.');}
  });
 });
 // Subscribe after app initialization so checkout/thread state exists.
 setTimeout(()=>{store.onCustomerAuth(()=>{if(!accountBusy)accountRefresh().catch(()=>message('Unable to check your account. Please retry.'));});accountRefresh().catch(()=>message('Unable to check your account. Please retry.'));},0);
 let lastCheck=0;const checkReturn=()=>{if(state&&!state.listener&&!state.emailVerified&&!accountBusy&&Date.now()-lastCheck>5000){lastCheck=Date.now();accountRefresh(true).catch(()=>message('Could not refresh verification. Please try again.'));}};
 window.addEventListener('focus',checkReturn);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReturn();});
 mode('signin');
}
let bookingBusy = false;
$('#proceedBtn').onclick = async () => {
  if(bookingBusy)return;
  if(!store.available)return toast('Service unavailable. Please try again later.');
  const name = $('#bName').value.trim(); let contact = $('#bContact').value.trim(); const note = $('#bNote').value.trim(), loc = $('#bLocation').value.trim();
  const fail = (msg, el) => { toast(msg); if (el) { el.classList.add('invalid'); el.focus(); el.addEventListener('input', () => el.classList.remove('invalid'), { once: true }); } };
  if (!B.date) { fail('Please pick a date.'); return $('#calendar').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  if (B.date < iso(istNow()) || (B.date === iso(istNow()) && B.time && slotMins(B.time) < istNow().getHours()*60 + istNow().getMinutes()+60)) { B.time=''; renderSlots(); return fail('Please select a future time at least one hour ahead.'); }
  if (!B.time) { fail('Please pick a time slot.'); return $('#slots').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  if (B.meeting === 'inperson' && !loc) return fail('Tell me roughly where you would like to meet.', $('#bLocation'));
  if (!name) return fail('Add a name or alias so I know what to call you.', $('#bName'));
  if (!isEmail(contact) && !isPhone(contact)) return fail('Add a valid email or WhatsApp number.', $('#bContact'));
  if (!$('#bConsent').checked) { $('#bConsent').closest('.consent').classList.add('invalid'); $('#bConsent').closest('.consent').scrollIntoView({ behavior: 'smooth', block: 'center' }); return toast('Please confirm you are 18+ and agree to the Privacy Policy and Terms.'); }
  $('#bConsent').closest('.consent').classList.remove('invalid');
  if (isBot($('#bHp'))) return toast('Your request could not be submitted.');
  const btn = $('#proceedBtn'); bookingBusy=true; btn.disabled=true;
  const selected = {...B};
  try {
    if (!await crisisCheck(note)) return;
    const customer=store.live?await store.customer(true):null;
    if(store.live&&!customer?.emailVerified){accountPanel.scrollIntoView();return toast('Sign in and verify your account email before booking.');}
    if(customer&&isEmail(contact)&&contact.toLowerCase()!==customer.email.toLowerCase()){ $('#bContact').value=customer.email;return fail('Email contact must match your verified account. We have filled it for you; review and try again.',$('#bContact'));}
    const wait=bookingWait(localStorage,Date.now(),customer?.uid);
    if(wait)return toast('Three successful reservations for this '+(customer?'account on this browser':'browser')+' in the last hour. Try again in '+wait+' min, or use Check Booking to resume.',6500);
    btn.textContent = 'Reserving your slot…';
    if(customer && isEmail(contact))contact=customer.email;
    const id = 'SB-' + rid(26), now = Date.now(), amount = price(selected.minutes);
    const booking = { id, name, contact, contactType: isEmail(contact) ? 'email' : 'whatsapp', meeting: selected.meeting, mode: selected.meeting === 'inperson' ? 'In Person' : selected.mode, language: selected.language, minutes: selected.minutes, sessionName: durName(selected.minutes), amount, date: selected.date, time: selected.time, topic: selected.topic || 'General Life', note, location: selected.meeting === 'inperson' ? loc : '', status:'new', createdAt:now, consent:consentRecord(), riskFlag:hasRisk(note) };
    if(customer){booking.ownerUid=customer.uid;booking.verifiedEmail=customer.email;}
    const status = {status:'new', date:booking.date,time:booking.time,minutes:booking.minutes,mode:booking.mode,meeting:booking.meeting,language:booking.language,amount,contactHash:await sha(id+':'+norm(contact)),createdAt:now};
    if(customer){status.ownerUid=customer.uid;status.expiresAt=now+24*60*60*1000;}
    await store.batch([['create','slotLocks',lockId(booking.date,booking.time),{date:booking.date,time:booking.time,minutes:booking.minutes}],['create','reservationProof',lockId(booking.date,booking.time),{bookingId:id}],['set','bookings',id,booking],['set','bookingStatus',id,status],['set','threads',id,{type:'booking',createdAt:now,...(customer?{ownerUid:customer.uid}:{})}]]);
    recordBooking(localStorage,Date.now(),customer?.uid);
    sessionStorage.setItem('ss_booking', JSON.stringify({...booking, note:'', location:'', contact:''}));
    resetCheckoutDraft(id);
    sendBookingEmails(booking);
    B.date = ''; B.time = '';
    location.hash = 'pay';
  } catch (err) {
    recordDiagnostic('booking');
    toast(err.message === 'already-exists' || err.code === 'already-exists' ? 'That time is no longer available. Please select another slot.' : err.code === 'permission-denied' ? 'The database refused this reservation. Verify your account; if already verified, contact the listener. No reservation was created.' : 'Could not reserve the slot. Check your connection and try again.', 6500); B.time=''; updateSummary(); renderSlots();
  } finally { bookingBusy=false; btn.disabled = false; btn.textContent = t('book.proceed'); }
};

/* ---------- email (EmailJS) ---------- */
async function sendEmail(templateId, params) {
  if(store.preview)return false;
  const e = CONFIG.emailjs;
  if (!e.publicKey || !e.serviceId || !templateId) { console.info('[email not configured]'); return false; }
  try {
    const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service_id: e.serviceId, template_id: templateId, user_id: e.publicKey, template_params: params }) });
    if (!r.ok) console.warn('EmailJS request failed', r.status); return r.ok;
  } catch (err) { console.warn('EmailJS failed', err); return false; }
}
function emailParams(b) {
  return { booking_id: b.id, name: b.name, contact: b.contact, contact_type: b.contactType, meeting_type: b.meeting === 'inperson' ? 'In person' : 'Virtual', mode: b.mode, language: b.language, session: `${b.sessionName} (${b.minutes} min)`, date: fmtDate(b.date), time: b.time + ' IST', amount: inr(b.amount), topic: 'See private inbox', note: 'See private inbox', location: 'See private inbox', owner_name: CONFIG.ownerName, owner_email: CONFIG.ownerEmail, site_url: location.origin, whatsapp: CONFIG.whatsappNumber };
}
function sendBookingEmails(b) {
  const p = emailParams(b);
  sendEmail(CONFIG.emailjs.ownerTemplateId, { ...p, to_email: CONFIG.ownerEmail, subject: `${b.riskFlag ? '⚠ CHECK NOTE (crisis words) · ' : ''}New session registered · ${p.date}, ${b.time} · ${p.meeting_type}` });
  if (b.contactType === 'email') sendEmail(CONFIG.emailjs.clientTemplateId, { ...p, to_email: b.contact, subject: `Your SafeSpace booking is pending payment · ${p.date}, ${b.time} IST`, status_line: 'Your slot is reserved, but your session is not confirmed yet. Please complete payment using the details on the payment page; your meeting link (or the meeting spot for in-person) is shared once payment is verified.' });
}

/* ---------- payment ---------- */
const P = { method: 'upi', discount: 0, promo: '', shot: '', submitting:false };
const curBooking = () => { try{return JSON.parse(sessionStorage.getItem('ss_booking') || 'null');}catch{return null;} };
let checkoutReady=false, checkoutRequest=0, draftId='', shotRequest=0;
function resetPaymentEvidence(){
  ++shotRequest; P.shot=''; $('#utrInput').value=''; $('#shotInput').value=''; $('#shotPreview').removeAttribute('src'); $('#shotPreview').hidden=true;
  $('#dropText').textContent='Optional: drop or tap to add a payment screenshot'; clearUtrError();
}
function resetCheckoutDraft(id){
  draftId=id; P.method='upi'; P.discount=0; P.promo=''; $('#promoInput').value=''; $('#promoMsg').textContent=''; resetPaymentEvidence();
}
function methodAllowed(m,b) {
  return m==='upi' || (m==='bank' && !!CONFIG.bank?.number) || (m==='cash' && b?.meeting==='inperson');
}
function updatePayButton(){
  $('#payConfirm').disabled=!checkoutReady || P.submitting || !methodAllowed(P.method,curBooking());
  $('#payConfirm').textContent=P.submitting?'Submitting…':P.method==='cash'?'Request cash payment':t('pay.confirm');
}
function updateResumeLink(){ const b=curBooking(); $('#resumeCheckout').hidden=!(b && !b.paymentSubmitted && b.status==='new'); }
async function refreshCheckout(){
  const token=++checkoutRequest, b=curBooking(); checkoutReady=false;
  $('#payLoadingText').textContent='Checking the latest booking status…'; $('#payLoading').hidden=!b; $('#payMain').hidden=true; $('#payEmpty').hidden=!!b;
  if(!b)return;
  if(store.preview){$('#payLoadingText').textContent='Preview only. Do not send payment; production data is unchanged.';return;}
  if(draftId!==b.id)resetCheckoutDraft(b.id);
  try {
    const status=await store.getFresh('bookingStatus',b.id);
    if(token!==checkoutRequest || location.hash!=='#pay')return;
    if(!status)throw new Error('Booking not found');
    const next={...b,date:status.date,time:status.time,minutes:status.minutes,amount:status.amount,meeting:status.meeting,mode:status.mode,language:status.language,status:status.status};
    const expired=status.status==='new' && ((status.expiresAt && Date.now()>=status.expiresAt) || status.date<iso(istNow()) || (status.date===iso(istNow()) && slotMins(status.time)<istNow().getHours()*60+istNow().getMinutes()+60));
    if(expired){$('#payLoadingText').textContent='This reservation has expired or the slot is too close. Contact the listener before sending money.';return;}
    next.paymentSubmitted=status.status!=='new';
    if(!next.paymentSubmitted){delete next.submittedAmount;delete next.submittedMethod;}
    sessionStorage.setItem('ss_booking',JSON.stringify(next));
    checkoutReady=status.status==='new';
    $('#payLoading').hidden=true; renderPay();
  } catch(e) {
    if(token!==checkoutRequest)return;
    $('#payLoading').hidden=false; $('#payLoadingText').textContent=e.code==='permission-denied'?'Sign in to the same verified customer account before resuming payment. Do not send money until the booking is verified.':'Could not verify the current booking status. Please retry or use Check Booking before sending money.';
  }
}
$('#retryCheckout').onclick=refreshCheckout;

const payTotal = b => b.paymentSubmitted && Number.isFinite(b.submittedAmount) ? b.submittedAmount : Math.max(0, b.amount - (b.paymentSubmitted ? 0 : P.discount));
function renderPay() {
  const b = curBooking();
  $('#payEmpty').hidden = !!b; $('#payMain').hidden = !b; if (!b) return;
  const tot = payTotal(b);
  $('#paySummary').innerHTML = [['Session', esc(b.sessionName)], ['Duration', b.minutes + ' min'], ['Type', b.meeting === 'inperson' ? 'In Person' : esc(b.mode)], ['Language', LANG_NAMES[b.language]], ['Date & Time', `${fmtDate(b.date)}, ${esc(b.time)} IST`], ['Booking ID', `<div class="checkout-reference-value"><code id="bkId">${esc(b.id)}</code><button class="btn btn-ghost btn-sm" data-copy-from="bkId" type="button">Copy</button></div>`]].map(([k, v]) => `<div class="${k==='Booking ID'?'checkout-reference':''}"><span>${k}</span><div>${v}</div></div>`).join('') + `<div class="amt"><span>${b.paymentSubmitted?(Number.isFinite(b.submittedAmount)?'Submitted amount':'Original booking price'):'Amount payable'}</span><b>${tot<b.amount ? `<s>${inr(b.amount)}</s>` : ''}${inr(tot)}</b></div>`;
  $('#cpUpi').textContent = CONFIG.upiId; $('#cpMobile').textContent = CONFIG.upiMobile; $('#upiMobileRow').hidden=!CONFIG.upiMobile;
  $('#cpHolder').textContent = CONFIG.bank.holder; $('#cpAcc').textContent = CONFIG.bank.number; $('#cpIfsc').textContent = CONFIG.bank.ifsc; $('#cpBank').textContent = CONFIG.bank.bank;
  $$('#payTabs [data-pay]').forEach(tab=>{tab.hidden=!methodAllowed(tab.dataset.pay,b);tab.disabled=tab.hidden;});
  $('#qrBox').hidden = !CONFIG.upiQrImage; $('#upiLayout').classList.toggle('has-qr',!!CONFIG.upiQrImage);
  $('#qrBox').innerHTML = CONFIG.upiQrImage ? `<img src="${esc(CONFIG.upiQrImage)}" alt="UPI QR code for ${esc(CONFIG.upiId)}">` : `<span>QR code placeholder<br><small>Add your UPI QR image in config.js</small></span>`;
  $('#upiLink').href = `upi://pay?pa=${encodeURIComponent(CONFIG.upiId)}&pn=${encodeURIComponent(CONFIG.ownerName)}&am=${tot}&cu=INR&tn=${encodeURIComponent('SafeSpace-'+b.id.slice(-6))}`;
  $('#cashNote').innerHTML = b.meeting === 'inperson' ? `Pay in cash if meeting in person: <b>${inr(tot)}</b> when we meet. Submit a cash payment request below. No payment is recorded as received until the listener collects and verifies it.` : `Pay in cash if meeting in person. Your booking is virtual, so please use UPI${CONFIG.bank && CONFIG.bank.number ? ' or bank transfer' : ''}.`;
  $('#verifyCard').hidden = !!b.paymentSubmitted; $('#payDone').hidden = !b.paymentSubmitted; $('#payDoneId').textContent = b.id; $('#promoCard').hidden=!!b.paymentSubmitted; $('#payTabs').hidden=!!b.paymentSubmitted; $('#waBtn').hidden=!!b.paymentSubmitted; if(b.paymentSubmitted && b.submittedMethod)P.method=b.submittedMethod; $('#payDoneTitle').textContent=b.submittedMethod==='cash'?'Cash payment request submitted':'Submitted for verification'; $('#payDoneNote').textContent=b.submittedMethod==='cash'?'Cash is due in person. Your session remains pending until payment is verified.':'Your session is not confirmed until the listener verifies payment.';
  if(b.paymentSubmitted && b.status!=='pending'){
    $('#payDoneTitle').textContent=b.status==='cancelled'?'Booking cancelled':b.status==='new'?'Booking status changed':STATUS[b.status]||'Booking status changed';
    $('#payDoneNote').textContent='Payment controls are locked. Check your booking status or contact the listener before sending any money.';
  }
  setPayMethod(P.method);
}
function setPayMethod(m) {
  const b = curBooking(); if(!methodAllowed(m,b))m='upi'; P.method = m;
  $$('#payTabs [data-pay]').forEach(x => x.setAttribute('aria-selected', x.dataset.pay === m));
  $$('[data-paypanel]').forEach(p => p.hidden = !!b?.paymentSubmitted || p.dataset.paypanel !== m);
  $('#utrWrap').hidden = m === 'cash'; $('#dropZone').hidden = m === 'cash';
  const input=$('#utrInput'); input.inputMode=m==='upi'?'numeric':'text'; input.maxLength=100; input.placeholder=m==='upi'?'12-digit UPI reference':'Bank UTR / reference'; $('#utrLabel').textContent=m==='upi'?'UPI reference (RRN)':'Bank transfer reference (UTR)'; $('#utrHelp').textContent=m==='upi'?'Use the 12-digit bank reference shown on your UPI payment receipt, not the app-specific transaction ID.':'Use the bank reference from your receipt (letters, digits or hyphens, including at least one digit).'; $('#payVerifyHint').textContent=m==='cash'?'Cash is due in person. Submitting this request is not confirmation of payment.':'Your booking remains pending until the listener checks the actual payment.'; clearUtrError();
  updatePayButton();
  updateWa();
}
$('#payTabs').onclick = e => { const tab=e.target.closest('[data-pay]'), b=curBooking(); if(tab && !tab.hidden && !tab.disabled && b && !P.submitting && !b.paymentSubmitted && methodAllowed(tab.dataset.pay,b)){if(P.method!==tab.dataset.pay)resetPaymentEvidence();setPayMethod(tab.dataset.pay);} };
$('#promoApply').onclick = () => {
  if(P.submitting || curBooking()?.paymentSubmitted)return; const code = $('#promoInput').value.trim().toUpperCase(), off = Object.hasOwn(CONFIG.promoCodes,code) ? CONFIG.promoCodes[code] : 0;
  if (off) { P.discount = off; P.promo = code; $('#promoMsg').textContent = `${code} applied: ${inr(off)} off.`; }
  else { P.discount = 0; P.promo = ''; $('#promoMsg').textContent = code ? 'That code is not valid.' : ''; }
  renderPay();
};
const METHOD_NAME = { upi: 'UPI', bank: 'Bank Transfer', cash: 'Cash (in person)' };
function updateWa() {
  const b = curBooking(); if (!b) return;
  const msg = `Hi ${CONFIG.ownerName}, sharing my SafeSpace payment details.\n\nBooking ID: ${b.id}\nName: ${b.name || 'Previously supplied'}\nLanguage: ${b.language}\nType: ${b.meeting === 'inperson' ? 'In person' : b.mode}\nSlot: ${fmtDate(b.date)}, ${b.time} IST (${b.minutes} min)\nAmount: ${inr(payTotal(b))}${P.promo ? ` (promo ${P.promo})` : ''}\nPayment method: ${METHOD_NAME[P.method]}\n${P.method==='cash'?'Cash due in person; no payment received.':`UTR: ${$('#utrInput').value.trim() || '—'}`}`;
  $('#waBtn').href = `https://wa.me/${CONFIG.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
}
function clearUtrError(){const el=$('#utrInput');el.classList.remove('invalid');el.removeAttribute('aria-invalid');$('#utrError').hidden=true;$('#utrError').textContent='';}
function showUtrError(msg){const el=$('#utrInput');el.classList.add('invalid');el.setAttribute('aria-invalid','true');$('#utrError').textContent=msg;$('#utrError').hidden=false;el.focus();}
$('#utrInput').oninput = () => {clearUtrError();updateWa();};
function compressImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 900 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .72)); };
    img.onerror = rej; img.src = url;
  });
}
async function handleShot(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Please choose an image file.');
  const token=++shotRequest, id=curBooking()?.id;
  if(!id || P.method==='cash' || !checkoutReady)return;
  try { const image=await compressImage(file);if(token!==shotRequest || id!==curBooking()?.id || !checkoutReady)return;P.shot=image; $('#shotPreview').src = P.shot; $('#shotPreview').hidden = false; $('#dropText').textContent = 'Screenshot added. Tap to change.'; }
  catch { toast('Could not read that image.'); }
}
$('#shotInput').onchange = e => handleShot(e.target.files[0]);
const dz = $('#dropZone');
['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', e => handleShot(e.dataTransfer.files[0]));
$('#payConfirm').onclick = async () => {
  const b = curBooking(); if (store.preview || !b || !checkoutReady || b.paymentSubmitted || P.submitting || !methodAllowed(P.method,b)) return;
  const utr = P.method==='cash'?'CASH':$('#utrInput').value.trim();
  if (!validPaymentReference(P.method,utr,b.meeting)) return showUtrError(P.method==='upi'?'Enter the 12-digit UPI bank reference (RRN).':'Enter a valid bank reference, including at least one digit.');
  clearUtrError(); P.submitting=true;
  const btn = $('#payConfirm'); btn.disabled = true; btn.textContent = 'Submitting…';
  const now = Date.now(), total = payTotal(b);
  const pay = { bookingId: b.id, method: P.method, utr: P.method === 'cash' ? 'CASH' : utr, amountPaid: total, promo: P.promo || '', createdAt: now };
  if (P.shot && P.shot.length < 900000) pay.screenshot = P.shot;
  try {
    await store.batch([['set', 'payments', `${b.id}_PAY`, pay], ['update', 'bookingStatus', b.id, { status: 'pending', updatedAt: now }]]);
    checkoutReady=false; b.status='pending'; b.paymentSubmitted = true; b.submittedAmount=total; b.submittedMethod=pay.method; sessionStorage.setItem('ss_booking', JSON.stringify(b)); renderPay();
  } catch (err) { recordDiagnostic('payment'); toast('Could not submit. Checking current status before another attempt.'); await refreshCheckout(); }
  finally { P.submitting=false; updatePayButton(); }
};

/* ---------- check booking & replies ---------- */
$('#checkForm').onsubmit = async e => {
  e.preventDefault();
  const id = $('#chkId').value.trim().toUpperCase(), contact = $('#chkContact').value.trim(), out = $('#chkResult');
  if(!/^SB-[A-HJ-NP-Z2-9]{26}$/.test(id)){out.textContent='For your privacy, older booking IDs require listener assistance. Contact SafeSpace privately.';return;}
  out.innerHTML = '<p class="muted small">Looking up…</p>';
  let s = null; try { s = await store.getFresh('bookingStatus', id); } catch (err) { if(err.code==='permission-denied'){out.textContent='Booking unavailable. For a new booking, sign in to the verified account used to reserve it and check again.';return;} }
  if (!s || (s.contactHash !== await sha(id + ':' + norm(contact)) && s.contactHash !== await sha(id + ':' + contact))) { out.innerHTML = '<div class="status-card">No booking found with those details. Check the Booking ID and the email or phone you used.</div>'; return; }
  out.innerHTML = `<div class="status-card">${badge(s.status,true)}<dl><dt>Date</dt><dd>${fmtDate(s.date)}</dd><dt>Time</dt><dd>${esc(s.time)} IST</dd><dt>Session</dt><dd>${s.minutes} min · ${esc(s.mode)}</dd><dt>Language</dt><dd>${esc(LANG_NAMES[s.language] || s.language)}</dd></dl>
    ${s.status==='new'?'<p class="small">Payment has not been submitted. If you have already transferred money, use your existing receipt; do not pay again.</p><button id="resumePayment" class="btn btn-primary btn-sm" type="button">Resume payment</button>':''}
    ${s.refundRecorded?'<p class="small">Listener recorded a full refund. Check your original payment account.</p>':''}
    ${s.status==='confirmed'?'<button type="button" id="calendarReminder" class="btn btn-outline btn-sm">Download private calendar reminder</button>':''}
    ${s.rescheduleRequest ? '<p class="small">Reschedule requested. Check replies for updates.</p>' : ''}
    <label class="field"><span>Need a different time?</span><textarea id="reschedText" rows="2" maxlength="500" placeholder="Suggest a few dates/times that work for you"></textarea></label>
    <button class="btn btn-outline btn-sm" id="reschedBtn" type="button" ${s.rescheduleRequest || !['new','pending','confirmed','rescheduled'].includes(s.status) ? 'disabled' : ''}>Request reschedule</button></div>`;
  if(s.status==='confirmed')$('#calendarReminder').onclick=()=>downloadCalendar(s.date,s.time,s.minutes);
  if(s.status==='new') $('#resumePayment').onclick=()=>{
    const b={id,name:'',date:s.date,time:s.time,minutes:s.minutes,mode:s.mode,meeting:s.meeting,language:s.language,amount:s.amount,sessionName:durName(s.minutes),status:'new'};
    sessionStorage.setItem('ss_booking',JSON.stringify(b));
    resetCheckoutDraft(id);
    location.hash='pay';
  };
  $('#reschedBtn').onclick = async () => {
    const txt = $('#reschedText').value.trim(); if (!txt) return toast('Add a preferred date or time.');
    if (!['new','pending','confirmed','rescheduled'].includes(s.status)) return;
    if (s.rescheduleRequest) return toast('A request is already pending. Check replies for updates.');
    if (!rateOk('reschedule',3,60)) return toast('Please wait before sending another request.');
    const btn = $('#reschedBtn'); btn.disabled = true;
    try { await store.batch([['update', 'bookingStatus', id, { rescheduleRequest: true, updatedAt: Date.now() }], ['set', `threads/${id}/messages`, rid(26), { from:'visitor', text:'Reschedule request: '+txt, ts:Date.now() }]]); toast('Reschedule request sent. You will hear back soon.'); $('#checkForm').requestSubmit(); }
    catch (err) { console.error(err); btn.disabled = false; toast('Could not send the request. Please message on WhatsApp.'); }
  };
};
let replyUnsub = null;
$('#replyForm').onsubmit = async e => {
  e.preventDefault();
  const code = $('#replyCode').value.trim().toUpperCase(), box = $('#replyThread');
  if(!/^(SB|SS)-[A-HJ-NP-Z2-9]{26}$/.test(code)){ box.textContent='For your privacy, older codes require listener assistance. Contact SafeSpace privately.'; return; }
  replyUnsub?.();
  let th = null; try { th = await store.get('threads', code); } catch (err) { if(err.code==='permission-denied'){box.textContent='Conversation unavailable. For a new booking, sign in to the verified customer account first.';return;} }
  if (!th) { box.innerHTML = '<div class="status-card">No conversation found for that code.</div>'; return; }
  box.innerHTML = `<div class="thread" id="vThread"></div><div class="am-reply" style="padding:12px 0 0;border:0"><textarea id="vMsg" maxlength="3000" placeholder="Write a reply…"></textarea><button class="btn btn-primary btn-sm" id="vSend" type="button">Send</button></div>`;
  replyUnsub = store.listen(`threads/${code}/messages`, rows => {
    const el = $('#vThread'); if (!el) return;
    const list = (rows || []).sort((a, b) => a.ts - b.ts);
    el.innerHTML = list.length ? list.map(m => `<div class="bubble ${m.from === 'visitor' ? 'me' : 'them'}">${esc(m.text)}<small>${m.from === 'listener' ? 'Listener' : 'You'} · ${fmtTs(m.ts)}</small></div>`).join('') : '<div class="bubble note">No replies yet. They will appear here as soon as they arrive.</div>';
    el.scrollTop = el.scrollHeight;
  });
  $('#vSend').onclick = async () => {
    const txt = $('#vMsg').value.trim(); if (!txt) return;
    if (!rateOk('reply',10,60)) return toast('Please wait before sending more replies.');
    if (!await crisisCheck(txt)) return;
    try { await store.batch([['set', `threads/${code}/messages`, rid(12), { from: 'visitor', text: txt.slice(0, 3000), ts: Date.now() }]]); $('#vMsg').value = ''; }
    catch (err) { console.error(err); toast('Could not send. Please try again.'); }
  };
};

/* ---------- feedback ---------- */
let fbScore = 0;
$('#fbScale').innerHTML = SCORE_EMOJI.map((m, i) => `<button type="button" role="radio" aria-checked="false" data-s="${i + 1}" aria-label="${i + 1} of 5">${m}</button>`).join('');
$('#fbScale').onclick = e => { const b = e.target.closest('button'); if (!b) return; fbScore = +b.dataset.s; $$('button', $('#fbScale')).forEach(x => x.setAttribute('aria-checked', x === b)); };
$('#fbSend').onclick = async () => {
  if (!rateOk('feedback',3,60)) return toast('Please wait before sending more feedback.');
  if (!fbScore) return toast('Pick how you feel, 1 to 5.');
  try {
    await store.batch([['set', 'feedback', rid(12), { score: fbScore, publicationConsent: $('#fbPublish').checked, text: $('#fbText').value.trim().slice(0, 600), createdAt: Date.now() }]]);
    $('#fbText').value = ''; $('#fbPublish').checked=false; fbScore = 0; $$('button', $('#fbScale')).forEach(x => x.setAttribute('aria-checked', 'false'));
    toast('Thank you. Your feedback was received anonymously.');
  } catch (err) { console.error(err); toast('Could not submit right now.'); }
};

/* ---------- admin ---------- */
const A = { tab: 'overview', filter: 'all', query: '', sel: null, d: { vents: [], bookings: [], bookingStatus: [], payments: [], blocked: [], feedback: [], testimonials: [] }, unsubs: [], msgUnsub: null, started: false, prefillDate: '' };
let adminBooted = false, mainKey = '';
function initAdmin() {
  if (adminBooted) return; adminBooted = true;
  if (!store.live) $('#adminLoginHint').textContent = store.available ? 'Demo mode: any email with password "demo".' : 'Sign-in is temporarily unavailable.';
  store.onAuth(user => { if (store.live && user && user.uid!==CONFIG.adminUid) { store.signOut(); toast('Admin access denied.'); return; } $('#adminLogin').hidden = !!user; $('#adminApp').hidden = !user; user && document.body.dataset.screen==='admin' ? startAdmin() : stopAdmin(); });
}
$('#adminForm').onsubmit = async e => { e.preventDefault(); const btn=$('#adminForm button[type=submit]'); btn.disabled=true; try { await store.signIn($('#adminEmail').value.trim(), $('#adminPw').value); } catch (err) { toast(err.message?.replace('Firebase: ', '') || 'Sign-in failed'); } finally { $('#adminPw').value=''; btn.disabled=false; } };
addEventListener('safespace-session-expired',()=>toast('Session locked after inactivity. Please sign in again.'));
$('#adminOut').onclick = () => store.signOut();
function startAdmin() {
  if (A.started) return; A.started = true;
  let errs = 0;
  for (const c of Object.keys(A.d)) A.unsubs.push(store.listen(c, (rows, err) => {
    const live = $('#liveBadge');
    if (err) { errs++; console.error(c, err); live.className = 'live off'; live.innerHTML = '<i></i>Not connected (check admin UID in rules)'; return; }
    A.d[c] = rows; if (!errs) { live.className = 'live on'; live.innerHTML = `<i></i>${store.live ? 'Live Updates Connected' : 'Demo · live across tabs'}`; }
    renderAdmin();
  }));
}
function stopAdmin() { A.unsubs.forEach(u => u?.()); A.unsubs = []; A.msgUnsub?.(); A.msgUnsub = null; A.started = false; mainKey = ''; A.sel=null; A.query=''; $('#adminSearch').value=''; for (const c of Object.keys(A.d)) A.d[c]=[]; $('#adminMain').textContent=''; $('#inbox').textContent=''; }
function bookingRows() {
  const st = Object.fromEntries(A.d.bookingStatus.map(s => [s.id, s]));
  const pays = {}; A.d.payments.forEach(p => { if (!pays[p.bookingId] || p.createdAt > pays[p.bookingId].createdAt) pays[p.bookingId] = p; });
  return A.d.bookings.map(b => ({ ...b, ...(st[b.id] ? { status: st[b.id].status, date: st[b.id].date, time: st[b.id].time, rescheduleRequest: st[b.id].rescheduleRequest, expiresAt: st[b.id].expiresAt, refundRecorded: st[b.id].refundRecorded } : {}), pay: pays[b.id] })).sort((a, b) => b.createdAt - a.createdAt);
}
function renderAdmin() {
  $('#cntVents').textContent = A.d.vents.filter(v => v.status === 'new').length || '';
  $('#cntBookings').textContent = A.d.bookingStatus.filter(s => ['new', 'pending'].includes(s.status)).length || '';
  $('#cntPayments').textContent = bookingRows().filter(b=>needsReview(b.status,!!b.pay)).length || '';
  $$('#adminTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.atab === A.tab));
  const fWrap = $('#adminFilter');
  $('#adminSearchWrap').hidden = !['bookings','payments'].includes(A.tab);
  if (['vents','bookings','payments'].includes(A.tab)) {
    fWrap.hidden = false;
    const opts = A.tab === 'vents' ? ['all', 'new', 'replied', 'completed'] : A.tab==='payments' ? ['review','all','recorded-paid','reconcile'] : ['all', 'new', 'pending', 'confirmed', 'rescheduled', 'completed','cancelled'];
    pills(fWrap, opts, { selected: A.filter, labels: { all: 'All', ...STATUS, new:A.tab==='vents'?'New':'Awaiting payment', review:'Needs review', 'recorded-paid':'Recorded paid',reconcile:'Needs reconciliation' }, onChange: v => { A.filter = v; renderAdmin(); } });
  } else fWrap.hidden = true;
  const ib = $('#inbox');
  if (A.tab === 'vents') {
    const rows = A.d.vents.slice().sort((a, b) => b.createdAt - a.createdAt).filter(v => A.filter === 'all' || v.status === A.filter);
    ib.innerHTML = rows.map(v => `<li><button data-sel="${esc(v.id)}" aria-current="${A.sel === v.id}"><span class="row"><span class="nm">${esc(v.nickname)}</span>${badge(v.status)}${v.riskFlag ? '<span class="badge risk">⚠ Crisis words</span>' : ''}</span><span class="pv">${esc(v.message)}</span><span class="meta"><span class="tag">${esc(v.language)}</span><span class="tag">${esc(v.mood)}</span><span class="tag">${fmtTs(v.createdAt)}</span></span></button></li>`).join('') || '<li class="muted small center pad">Nothing here yet.</li>';
  } else if (A.tab === 'bookings' || A.tab==='payments') {
    const rows = bookingRows().filter(b => (A.tab!=='payments' || b.pay || b.status==='pending') && (A.filter === 'all' || (A.tab==='payments'? paymentState(b.status,!!b.pay)===A.filter : b.status === A.filter)) && matchesBooking(b,A.query));
    ib.innerHTML = rows.map(b => `<li><button data-sel="${esc(b.id)}" aria-current="${A.sel === b.id}"><span class="row"><span class="nm">${esc(b.name)}</span>${badge(b.status,true)}${b.testBooking===true?'<span class="tag">Test</span>':''}${b.riskFlag ? '<span class="badge risk">⚠ Crisis words</span>' : ''}</span><span class="pv">${fmtDate(b.date)}, ${esc(b.time)} · ${b.minutes} min · ${inr(b.pay?.amountPaid ?? b.amount)}</span><span class="meta"><span class="tag">${esc(b.language)}</span><span class="tag">${b.meeting === 'inperson' ? 'In person' : esc(b.mode)}</span>${b.pay ? `<span class="tag">${esc(paymentMethodLabel(b.pay))}</span>` : ''}${b.rescheduleRequest ? '<span class="tag">Reschedule asked</span>' : ''}</span></button></li>`).join('') || '<li class="muted small center pad">'+(A.query?'No matching bookings.':A.tab==='payments'?'No payments in this view.':'No bookings yet.')+'</li>';
  } else if (A.tab === 'feedback') {
    const pub = new Set(A.d.testimonials.map(x => x.id));
    ib.innerHTML = A.d.feedback.slice().sort((a, b) => b.createdAt - a.createdAt).map(f => `<li><button data-sel="${esc(f.id)}" aria-current="${A.sel === f.id}"><span class="row"><span class="nm">${SCORE_EMOJI[f.score - 1]} ${f.score}/5</span>${pub.has(f.id) ? '<span class="badge st-confirmed">Published</span>' : ''}</span><span class="pv">${esc(f.text) || 'No comment'}</span><span class="meta"><span class="tag">${fmtTs(f.createdAt)}</span></span></button></li>`).join('') || '<li class="muted small center pad">No feedback yet.</li>';
  } else ib.innerHTML = A.tab==='overview' ? '<li class="muted small pad">Choose a section to manage your sessions.</li>' : '<li class="muted small pad">Block dates or hours on the right. Booked slots lock automatically.</li>';
  if (A.sel && ![...ib.querySelectorAll('[data-sel]')].some(el=>el.dataset.sel===A.sel)) { A.sel=null; A.msgUnsub?.(); A.msgUnsub=null; mainKey=''; }
  renderAdminMain();
}
function selectAdminTab(tab) { A.tab=tab; A.filter=tab==='payments'?'review':'all'; A.query=''; $('#adminSearch').value=''; A.sel=null; A.msgUnsub?.(); A.msgUnsub=null; mainKey=''; renderAdmin(); }
$('#adminTabs').onclick = e => { const b=e.target.closest('[data-atab]'); if(b)selectAdminTab(b.dataset.atab); };
$('#adminSearch').addEventListener('input',e=>{A.query=e.target.value;A.sel=null;renderAdmin();});
bindReferenceCopy($('#adminMain'),toast);
function isDuplicatePayment(b) { const key=paymentRefKey(b?.pay); return !!key && A.d.payments.some(p=>p.bookingId!==b.id && paymentRefKey(p)===key); }
function renderAdminOverview(main) {
 const rows=bookingRows(), pending=rows.filter(b=>needsReview(b.status,!!b.pay)), paid=rows.filter(isReportablePaid);
 const total=paid.reduce((n,b)=>n+Number(b.pay?.amountPaid ?? b.amount ?? 0),0);
 const metrics=[['New messages',A.d.vents.filter(v=>v.status==='new').length],['Bookings',rows.length],['Payments to review',pending.length],['Recorded revenue (excl. tests)',inr(total)]];
 main.innerHTML='<div class="admin-overview"><h2 class="h2">Overview</h2><div class="admin-kpis">'+metrics.map(([label,value])=>'<article><span>'+esc(label)+'</span><b>'+esc(value)+'</b></article>').join('')+'</div><h3>Manage SafeSpace</h3><div class="admin-shortcuts"><button class="btn btn-outline" data-admin-tab="vents">Listener Inbox</button><button class="btn btn-outline" data-admin-tab="bookings">Manage bookings</button><button class="btn btn-primary" data-admin-tab="payments">Review payments</button><button class="btn btn-outline" data-admin-tab="slots">Availability</button><a class="btn btn-outline" href="admin-payouts.html">Income, payouts &amp; backups</a></div><p class="muted small mt">Manual payment verification: check the actual transaction in your payment account before confirming. Duplicate references are blocked in this review interface.</p></div>';
}
$('#adminMain').addEventListener('click',e=>{const b=e.target.closest('[data-admin-tab]');if(b)selectAdminTab(b.dataset.adminTab);});
$('#inbox').onclick = e => { const b = e.target.closest('[data-sel]'); if (!b) return; A.sel = b.dataset.sel; renderAdmin(); if (innerWidth < 900) $('#adminMain').scrollIntoView({ behavior: 'smooth' }); };
const CRISIS_NOTE = '<p class="risk-note">⚠ This message contains crisis words. Reply soon, share Tele-MANAS 14416 / 112, and follow your crisis steps (CRISIS_PROTOCOL.md).</p>';
function renderAdminMain() {
  const main = $('#adminMain');
  if (A.tab === 'overview') { mainKey=''; return renderAdminOverview(main); }
  if (A.tab === 'slots') { mainKey = ''; return renderSlotAdmin(main); }
  if (A.tab === 'feedback') { mainKey = ''; return renderFeedbackMain(main); }
  const item = A.tab === 'vents' ? A.d.vents.find(v => v.id === A.sel) : bookingRows().find(b => b.id === A.sel);
  if (!item) { mainKey = ''; A.msgUnsub?.(); A.msgUnsub = null; main.innerHTML = '<div class="admin-empty"><h3>'+ (A.tab==='payments'?'Payment review':A.tab==='bookings'?'Booking details':'Listener messages')+'</h3><p class="muted">'+ (A.tab==='payments'?'Select a submitted payment from the list to review its details.':A.tab==='bookings'?'Select a booking to see its details and available actions.':'Select a message to view the conversation.')+'</p></div>'; return; }
  const head = A.tab === 'vents'
    ? `<h2>${esc(item.nickname)} ${badge(item.status)}</h2>${item.riskFlag ? CRISIS_NOTE : ''}<div class="am-details"><div><span>Reference</span>${referenceHTML(item.id,'message reference')}</div><div><span>Language</span>${esc(item.language)}</div><div><span>Mood</span>${esc(item.mood)}</div><div><span>Wants reply</span>${item.wantsReply ? 'Yes' : 'No'}</div>${item.contact ? `<div><span>Email</span><a href="mailto:${esc(item.contact)}">${esc(item.contact)}</a></div>` : ''}<div><span>Received</span>${fmtTs(item.createdAt)}</div></div>
       <div class="am-actions"><button class="btn btn-ghost btn-sm" data-act="vent-completed">Mark Completed</button><button class="btn btn-ghost btn-sm" data-act="vent-delete">Delete message</button></div>`
    : `<h2>${esc(item.name)} ${badge(item.status,true)}${item.testBooking===true?'<span class="badge st-new">Test booking</span>':''}</h2>${item.riskFlag ? CRISIS_NOTE : ''}<div class="am-details">
        <div><span>Booking ID</span>${referenceHTML(item.id,'booking ID')}</div><div><span>Contact</span>${item.contactType === 'email' ? `<a href="mailto:${esc(item.contact)}">${esc(item.contact)}</a>` : `<a href="https://wa.me/${esc(item.contact.replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(item.contact)}</a>`}</div>
        <div><span>Slot</span>${fmtDate(item.date)}, ${esc(item.time)}</div><div><span>Session</span>${item.minutes} min · ${esc(item.sessionName)}</div>
        <div><span>Type</span>${item.meeting === 'inperson' ? 'In person' : 'Virtual · ' + esc(item.mode)}</div>${item.location ? `<div><span>Meet at</span>${esc(item.location)}</div>` : ''}
        <div><span>Language</span>${esc(item.language)}</div><div><span>Topic</span>${esc(item.topic)}</div>
        <div><span>Amount</span>${inr(item.pay?.amountPaid ?? item.amount)}${item.pay?.promo ? ' (' + esc(item.pay.promo) + ')' : ''}</div>
        <div><span>Payment status</span>${item.refundRecorded?'Full refund recorded':paymentStatusText(item.status,!!item.pay,item.pay?.method)}</div><div><span>Session status</span>${sessionLabel(item.status)}</div><div><span>Method</span>${esc(!item.pay && ['confirmed','completed','pending'].includes(item.status)?'Payment record missing':paymentMethodLabel(item.pay))}</div><div><span>UTR / transaction ID</span>${item.pay?.method==='cash'?'Cash — no bank reference':referenceHTML(item.pay?.utr,'transaction reference')}</div>
        ${item.pay?.screenshot ? `<div><span>Screenshot</span><a href="#" data-act="shot">View</a></div>` : ''}
       </div>
       ${item.note ? `<p class="small" style="margin:0"><b>Note:</b> ${esc(item.note)}</p>` : ''}
       ${item.rescheduleRequest ? `<p class="small" style="margin:0"><b>Reschedule request:</b> ${item.rescheduleRequest === true ? 'See conversation below.' : esc(item.rescheduleRequest)}</p>` : ''}
       ${item.status==='new'&&item.expiresAt?'<p class="muted small">'+(Date.now()>=item.expiresAt?'Reservation expired — check for transfers and release manually.':'Payment deadline: '+fmtTs(item.expiresAt))+'</p>':''}
       ${item.verifiedEmail?'<p class="muted small">Verified account email: '+esc(item.verifiedEmail)+'</p>':''}
       ${item.status==='new'&&!item.pay?'<p class="muted small">Awaiting customer payment submission. No verification action is available yet.</p>':''}
       <div class="am-actions">${needsReview(item.status,!!item.pay)?'<button class="btn btn-primary btn-sm" data-act="confirmed">Verify &amp; confirm payment</button>':''}${canComplete(item.status,!!item.pay)?'<button class="btn btn-ghost btn-sm" data-act="completed">Mark session completed</button>':''}${!['completed','cancelled'].includes(item.status)?'<button class="btn btn-ghost btn-sm" data-act="resched">Reschedule</button>':''}${item.status==='confirmed'&&item.pay?'<button class="btn btn-ghost btn-sm" data-act="refund-record">Record completed full refund</button>':''}${item.status==='pending'&&item.pay?.method==='cash'?'<button class="btn btn-ghost btn-sm" data-act="release-cash">Cancel uncollected cash &amp; release slot</button>':''}${item.status==='new'&&!item.pay?'<button class="btn btn-ghost btn-sm" data-act="release-unpaid">Cancel unpaid &amp; release slot</button>':''}<button class="btn btn-ghost btn-sm" data-act="block">Block Busy Date/Hour</button><button class="btn btn-ghost btn-sm" data-act="test-booking">${item.testBooking===true?'Include in revenue':'Mark as test booking'}</button></div>
       <div class="resched" id="reschedBox" hidden><input type="date" id="rsDate" min="${iso(istNow())}"><select class="inp" id="rsTime">${CONFIG.slots.map(s => `<option>${s}</option>`).join('')}</select><button class="btn btn-primary btn-sm" data-act="resched-save">Save new slot</button></div>`;
  const key = A.tab + item.id;
  if (mainKey !== key) {
    mainKey = key;
    main.innerHTML = `<div class="am-head" id="amHead"></div><div class="am-body" id="amBody"><div class="bubble note">Loading conversation…</div></div><div class="am-reply"><textarea id="aMsg" maxlength="3000" placeholder="Write a calm reply…"></textarea><button class="btn btn-primary" data-act="send">Send</button></div>`;
    A.msgUnsub?.();
    A.msgUnsub = store.listen(`threads/${item.id}/messages`, rows => {
      const body = $('#amBody'); if (!body) return;
      const first = item.message ? `<div class="bubble them">${esc(item.message)}<small>${esc(item.nickname)} · ${fmtTs(item.createdAt)}</small></div>` : `<div class="bubble note">Booking created ${fmtTs(item.createdAt)}</div>`;
      body.innerHTML = first + (rows || []).sort((a, b) => a.ts - b.ts).map(m => `<div class="bubble ${m.from === 'listener' ? 'me' : 'them'}">${esc(m.text)}<small>${m.from === 'listener' ? 'You' : esc(item.nickname || item.name)} · ${fmtTs(m.ts)}</small></div>`).join('');
      body.scrollTop = body.scrollHeight;
    });
  }
  const box = $('#reschedBox'), wasOpen = box && !box.hidden;
  $('#amHead').innerHTML = head;
  if (A.tab!=='vents' && isDuplicatePayment(item)) { const warning=document.createElement('p'); warning.className='risk-note'; warning.textContent='Duplicate transaction reference. Investigate before confirming.'; $('#amHead').append(warning); const confirmBtn=$('[data-act=confirmed]'); if(confirmBtn)confirmBtn.disabled=true; }
  if (wasOpen) $('#reschedBox').hidden = false;
}
$('#adminMain').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; e.preventDefault();
  const act = b.dataset.act, id = A.sel, now = Date.now();
  const bk = ['bookings','payments'].includes(A.tab) ? bookingRows().find(x => x.id === id) : null;
  try {
    if (act === 'send') {
      const txt = $('#aMsg').value.trim(); if (!txt) return;
      const ops = [['set', `threads/${id}/messages`, rid(12), { from: 'listener', text: txt.slice(0, 3000), ts: now }]];
      if (A.tab === 'vents') ops.push(['update', 'vents', id, { status: 'replied', updatedAt: now }]);
      await store.batch(ops); $('#aMsg').value = '';
    } else if (act === 'vent-completed') await store.batch([['update', 'vents', id, { status: 'completed', updatedAt: now }]]);
    else if(act==='refund-record'){if(!confirm('Only continue if you have already refunded the full amount using your payment provider or cash. This records the refund and releases the slot; it does NOT send money.'))return;await store.recordFullRefund(id);toast('Full refund recorded; slot released.');}
    else if(act==='release-unpaid'||act==='release-cash'){
      const cash=act==='release-cash';if(!bk || (cash?bk.status!=='pending'||bk.pay?.method!=='cash':bk.status!=='new'||bk.pay))return;
      if(!confirm('Check your payment account first: cancel only if no money was received, including transfers not yet submitted on SafeSpace. This releases the slot and keeps the booking record. Continue?'))return;
      b.disabled=true;try{await store.releaseUnpaid(id,cash);toast('Unpaid reservation cancelled; slot released.');}finally{b.disabled=false;}
    }
    else if (act === 'vent-delete') { if (!confirm('Permanently delete this message?')) return; const messages=await store.listFresh(`threads/${id}/messages`);if(messages.length>400)return toast('Large conversation: use the documented manual privacy deletion workflow.');A.sel = null; await store.batch([...messages.map(m=>['delete',`threads/${id}/messages`,m.id]),['delete', 'vents', id], ['delete', 'threads', id]]); }
    else if (act === 'confirmed' || act === 'completed') {
      if (act==='confirmed' && isDuplicatePayment(bk)) return toast('Duplicate reference: investigate before confirming.');
      if (act==='completed' && !canComplete(bk?.status,!!bk?.pay)) return toast('Verify the payment before completing the session.');
      if (act==='confirmed' && (!needsReview(bk?.status,!!bk?.pay) || !confirm('Confirm only after verifying the actual amount and transaction in your payment account (or cash received). Continue?'))) return toast('Verify payment before confirming.');
      if(act==='confirmed')await store.verifyPayment(id);else await store.batch([['update', 'bookings', id, { status: act, updatedAt: now }], ['update', 'bookingStatus', id, { status: act, updatedAt: now }]]);
      if (act === 'confirmed' && bk?.contactType === 'email') {
        const ok = await sendEmail(CONFIG.emailjs.clientTemplateId, { ...emailParams(bk), amount: inr(bk.pay?.amountPaid ?? bk.amount), to_email: bk.contact, subject: `Payment received: your SafeSpace session is confirmed · ${fmtDate(bk.date)}, ${bk.time} IST`, status_line: 'Payment received and verified. Your session is confirmed. Your call/chat/video link (or the meeting spot for in-person) will be shared before your slot.' });
        toast(ok ? 'Confirmed and email sent.' : 'Confirmed. Email not sent (EmailJS not configured).');
      } else toast(`Marked ${STATUS[act]}.`);
    } else if (act === 'test-booking') { if(!bk)return; const flag=bk.testBooking!==true; if(!confirm(flag?'Mark this as a synthetic test booking? It will be excluded from revenue reports but retained in bookings and backups.':'Include this booking in revenue reports again?'))return; await store.batch([['update','bookings',id,{testBooking:flag,updatedAt:now}]]); toast(flag?'Test booking excluded from revenue.':'Booking included in revenue reports.'); } else if (act === 'resched') { if(!bk || ['completed','cancelled'].includes(bk.status))return; const box = $('#reschedBox'); box.hidden = !box.hidden; }
    else if (act === 'resched-save') {
      if(!bk || ['completed','cancelled'].includes(bk.status))return; const d = $('#rsDate').value, tm = $('#rsTime').value;
      const nextStatus=bk.status; // rescheduling never changes existing payment verification status
      if (!d || d < iso(istNow()) || (d===iso(istNow()) && slotMins(tm)<istNow().getHours()*60+istNow().getMinutes()+60)) return toast('Pick a future date and time.');
      if (d === bk.date && tm === bk.time) return toast('That is the current slot.');
      await store.batch([['delete', 'slotLocks', lockId(bk.date, bk.time)], ['delete','reservationProof',lockId(bk.date,bk.time)], ['create', 'slotLocks', lockId(d, tm), { date: d, time: tm, minutes: bk.minutes }], ['set','reservationProof',lockId(d,tm),{bookingId:id}], ['update', 'bookings', id, { date: d, time: tm, status: nextStatus, updatedAt: now }], ['update', 'bookingStatus', id, { date: d, time: tm, status: nextStatus, rescheduleRequest: false, updatedAt: now }], ['set', `threads/${id}/messages`, rid(12), { from: 'listener', text: `Your session has been moved to ${fmtDate(d)}, ${tm} IST.`, ts: now }]]);
      toast('Rescheduled.');
      if (bk.contactType === 'email') sendEmail(CONFIG.emailjs.clientTemplateId, { ...emailParams({ ...bk, date: d, time: tm }), to_email: bk.contact, subject: `Your SafeSpace session was rescheduled · ${fmtDate(d)}, ${tm} IST`, status_line: 'Your session has been rescheduled to the new time below.' });
    } else if (act === 'block') { A.tab = 'slots'; A.prefillDate = bk?.date || ''; A.sel = null; mainKey = ''; A.msgUnsub?.(); A.msgUnsub = null; renderAdmin(); }
    else if (act === 'shot') { const w = open('', '_blank'); if (w) { const img = w.document.createElement('img'); img.src = bk.pay.screenshot; img.style.maxWidth = '100%'; w.document.title = id + ' screenshot'; w.document.body.appendChild(img); } }
  } catch (err) { console.error(err); toast(err.message === 'already-exists' || err.code === 'permission-denied' ? 'That slot is already taken or not allowed.' : 'Action failed: ' + (err.code || err.message)); }
});
function renderSlotAdmin(main) {
  const list = A.d.blocked.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).filter(x => x.date >= iso(istNow()));
  main.innerHTML = `<div class="slot-admin"><h2 class="h3" style="margin:0">Manage Slots</h2><p class="muted small" style="margin:0">Block a whole day or a single hour. Visitors see it as unavailable instantly.</p>
    <form id="blockForm"><label class="field"><span>Date</span><input type="date" id="blkDate" min="${iso(istNow())}" value="${esc(A.prefillDate)}" required></label>
    <label class="field"><span>Time</span><select class="inp" id="blkTime"><option value="ALL">Whole day</option>${CONFIG.slots.map(s => `<option>${s}</option>`).join('')}</select></label>
    <button class="btn btn-primary" type="submit">Block Busy Date/Hour</button></form>
    <h3 class="h3" style="margin:8px 0 0">Blocked</h3><ul class="blocked-list">${list.map(x => `<li><span>${fmtDate(x.date)} · ${x.time === 'ALL' ? 'Whole day' : esc(x.time)}</span><button class="btn btn-ghost btn-sm" data-unblock="${esc(x.id)}" type="button">Unblock</button></li>`).join('') || '<li class="muted small">Nothing blocked.</li>'}</ul></div>`;
  $('#blockForm').onsubmit = async e => { e.preventDefault(); const d = $('#blkDate').value, tm = $('#blkTime').value; A.prefillDate = d; try { await store.batch([['set', 'blocked', `${d}_${tm.replace(/[: ]/g, '')}`, { date: d, time: tm }]]); toast('Blocked.'); } catch (err) { toast('Failed: ' + (err.code || err.message)); } };
  main.querySelector('.blocked-list').onclick = async e => { const b = e.target.closest('[data-unblock]'); if (b) await store.batch([['delete', 'blocked', b.dataset.unblock]]); };
}
function renderFeedbackMain(main) {
  const f = A.d.feedback.find(x => x.id === A.sel);
  if (!f) { main.innerHTML = '<p class="muted center pad-lg">Select feedback to read it or publish it on the homepage.</p>'; return; }
  const pub = A.d.testimonials.some(x => x.id === f.id);
  main.innerHTML = `<div class="slot-admin"><h2 class="h3" style="margin:0">${SCORE_EMOJI[f.score - 1]} ${f.score}/5 · ${fmtTs(f.createdAt)}</h2><p>${esc(f.text) || '<em>No comment</em>'}</p>
    <div class="am-actions">${(pub || (f.text && f.publicationConsent === true)) ? `<button class="btn btn-primary btn-sm" id="pubBtn" type="button">${pub ? 'Unpublish from homepage' : 'Publish to homepage'}</button>` : ''}<button class="btn btn-ghost btn-sm" id="fbDel" type="button">Delete</button></div></div>`;
  if ($('#pubBtn')) $('#pubBtn').onclick = () => store.batch([pub ? ['delete', 'testimonials', f.id] : ['set', 'testimonials', f.id, { score: f.score, text: f.text, publicationConsent: true, createdAt: f.createdAt }]]);
  $('#fbDel').onclick = async () => { if (confirm('Delete this feedback?')) { A.sel = null; await store.batch([['delete', 'feedback', f.id], ['delete', 'testimonials', f.id]]); } };
}

applyLang();
updateSummary();
route();
