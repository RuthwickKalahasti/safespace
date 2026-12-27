// SafeSpace extras: Self-Care toolkit, Resources library, quick exit, WhatsApp button, PWA.
// Everything here runs in the visitor's browser only; nothing is sent to the database.
import { CONFIG } from './config.js';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, ms = 3200) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
const todayKey = (d = new Date()) => d.toLocaleDateString('en-CA');
const dayIndex = () => Math.floor(Date.now() / 864e5);

/* ---------- daily affirmation + prompt ---------- */
const AFFIRM = ['It is okay to not be okay today.', 'You have survived every hard day so far.', 'Rest is not a reward; it is a need.', 'Your feelings are valid, even the messy ones.', 'Small steps still move you forward.', 'You are allowed to ask for help.', 'You do not have to have it all figured out.', 'Being gentle with yourself is a strength.', 'This feeling is a wave. It will pass.', 'You deserve the kindness you give others.', 'Progress, not perfection.', 'You are more than your worst day.', 'Breathe. You are here, and that is enough for now.', 'Saying no can be an act of self-respect.'];
const PROMPTS = ['What is one thing that felt heavy today, and one thing that felt light?', 'If your best friend felt the way you do now, what would you tell them?', 'Name three small things you are grateful for right now.', 'What is something you need but have not asked for?', 'What would make tomorrow 1% easier?', 'Write about a moment this week when you felt calm.', 'What are you carrying that is not yours to carry?', 'What does your body need right now: rest, movement, food, water or a hug?', 'Which worry keeps returning? What is in your control about it?', 'Describe a place where you feel safe.'];

/* ---------- mood check-in ---------- */
const MOODS = [{ v: 1, e: '😞', l: 'Very low' }, { v: 2, e: '😔', l: 'Low' }, { v: 3, e: '😐', l: 'Okay' }, { v: 4, e: '🙂', l: 'Good' }, { v: 5, e: '😄', l: 'Great' }];
const TAGS = ['Work', 'Studies', 'Family', 'Relationship', 'Friends', 'Health', 'Money', 'Sleep', 'Loneliness', 'Future'];
let moodPick = 0; const tagPick = new Set();
function renderMood() {
  const box = $('#moodFaces'); if (!box) return;
  box.innerHTML = MOODS.map(m => `<button type="button" class="mood-face${moodPick === m.v ? ' on' : ''}" data-mood="${m.v}" aria-pressed="${moodPick === m.v}"><span aria-hidden="true">${m.e}</span><small>${m.l}</small></button>`).join('');
  $('#moodTags').innerHTML = TAGS.map(t => `<button type="button" class="pill${tagPick.has(t) ? ' on' : ''}" data-tag="${t}" aria-pressed="${tagPick.has(t)}">${t}</button>`).join('');
  const log = LS.get('ss_moods', {});
  const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return d; });
  $('#moodChart').innerHTML = days.map(d => { const r = log[todayKey(d)]; const h = r ? r.v * 20 : 4; return `<div class="mc-col" title="${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${r ? ': ' + MOODS[r.v - 1].l : ''}"><div class="mc-bar${r ? ' m' + r.v : ''}" style="height:${h}%"></div><small>${d.toLocaleDateString('en-IN', { weekday: 'narrow' })}</small></div>`; }).join('');
  let streak = 0; for (let i = 0; ; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (log[todayKey(d)]) streak++; else if (i > 0 || !log[todayKey()]) { if (i === 0) continue; break; } else break; }
  const vals = Object.values(log).slice(-7).map(r => r.v); const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '–';
  $('#moodStats').innerHTML = `<span><b>${streak}</b> day streak</span><span><b>${avg}</b> recent average</span><span><b>${Object.keys(log).length}</b> check-ins</span>`;
}
function moodAdvice(v) {
  if (v <= 2) return `That sounds hard. You do not have to sit with it alone: <a href="#share">share anonymously</a>, <a href="#book">talk to a listener</a>, or try the <a href="#tools-ground">grounding exercise</a>. If you feel unsafe, <a href="#crisis">get help now</a>.`;
  if (v === 3) return `An okay day is still a day you showed up. A <a href="#tools-breathe">2-minute breathing exercise</a> or a <a href="#journal">journal entry</a> might help.`;
  return `Lovely. Take a moment to notice what helped today, so you can return to it on harder days.`;
}

/* ---------- guided breathing ---------- */
const PATTERNS = { box: { name: 'Box breathing', steps: [['Breathe in', 4, 1], ['Hold', 4, 1], ['Breathe out', 4, 0], ['Hold', 4, 0]] }, relax: { name: '4-7-8 relax', steps: [['Breathe in', 4, 1], ['Hold', 7, 1], ['Breathe out', 8, 0]] }, calm: { name: 'Calm 4-6', steps: [['Breathe in', 4, 1], ['Breathe out', 6, 0]] } };
const BR = { p: 'box', running: false, t: null, end: 0, cycles: 0 };
function brStop(done) { BR.running = false; clearTimeout(BR.t); clearInterval(BR.tick); const c = $('#bxCircle'); if (c) { c.style.transitionDuration = '1s'; c.style.transform = 'scale(.55)'; } $('#bxBtn') && ($('#bxBtn').textContent = 'Start'); $('#bxLabel') && ($('#bxLabel').textContent = done ? `Well done. ${BR.cycles} breaths completed.` : 'Choose a pattern and press Start'); $('#bxCount') && ($('#bxCount').textContent = ''); }
function brStart() {
  const mins = +$('#bxMins').value; BR.running = true; BR.cycles = 0; BR.end = Date.now() + mins * 60000; $('#bxBtn').textContent = 'Stop';
  const steps = PATTERNS[BR.p].steps; let i = 0;
  const run = () => { if (!BR.running) return; if (Date.now() >= BR.end && i === 0) return brStop(true);
    const [lbl, sec, big] = steps[i]; const c = $('#bxCircle'); c.style.transitionDuration = sec + 's'; c.style.transform = big ? 'scale(1)' : 'scale(.55)';
    $('#bxLabel').textContent = lbl; let left = sec; $('#bxCount').textContent = left; clearInterval(BR.tick); BR.tick = setInterval(() => { left--; if (left > 0) $('#bxCount').textContent = left; }, 1000);
    if (navigator.vibrate && $('#bxVibe')?.checked) navigator.vibrate(60);
    i = (i + 1) % steps.length; if (i === 0) BR.cycles++; BR.t = setTimeout(run, sec * 1000); };
  run();
}

/* ---------- 5-4-3-2-1 grounding ---------- */
const GROUND = [[5, 'things you can see', 'Look around slowly. Notice colours, shapes, light.'], [4, 'things you can touch', 'Your clothes, the chair, the floor under your feet.'], [3, 'things you can hear', 'Near and far. A fan, traffic, your own breath.'], [2, 'things you can smell', 'Or two smells you like, if you cannot smell anything now.'], [1, 'thing you can taste', 'Or one kind thing you can say to yourself.']];
let gStep = 0;
function renderGround() {
  const b = $('#groundBox'); if (!b) return;
  if (gStep >= GROUND.length) { b.innerHTML = `<p class="g-big">You are here. You are safe in this moment.</p><p class="muted">Notice how your body feels now compared to a few minutes ago.</p><button class="btn btn-outline" type="button" data-g="restart">Do it again</button>`; return; }
  const [n, what, hint] = GROUND[gStep];
  b.innerHTML = `<div class="g-dots">${GROUND.map((_, i) => `<span class="${i <= gStep ? 'on' : ''}"></span>`).join('')}</div><p class="g-big"><b>${n}</b> ${what}</p><p class="muted">${hint}</p><div class="g-inputs">${[...Array(n)].map((_, i) => `<input type="text" aria-label="${what} ${i + 1}" placeholder="${i + 1}.">`).join('')}</div><button class="btn btn-primary" type="button" data-g="next">${gStep === GROUND.length - 1 ? 'Finish' : 'Next'}</button>`;
}

/* ---------- calming sounds (generated in the browser, no audio files) ---------- */
const SND = { ctx: null, nodes: [], cur: '', timer: null };
function noiseBuf(ctx, kind) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1;
    if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else if (kind === 'pink') { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 1.6; }
    else d[i] = w * 0.35; }
  return buf;
}
function sndStop() { SND.nodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch {} }); SND.nodes = []; SND.cur = ''; clearTimeout(SND.timer); $$('[data-snd]').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }); const s = $('#sndStatus'); if (s) s.textContent = 'Nothing playing'; }
function sndPlay(kind) {
  if (SND.cur === kind) return sndStop(); sndStop();
  const ctx = SND.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
  const master = ctx.createGain(); master.gain.value = +$('#sndVol').value; master.connect(ctx.destination); SND.master = master;
  const src = ctx.createBufferSource(); src.loop = true; const f = ctx.createBiquadFilter(); src.connect(f);
  if (kind === 'rain') { src.buffer = noiseBuf(ctx, 'pink'); f.type = 'highpass'; f.frequency.value = 400; f.connect(master); }
  else if (kind === 'ocean') { src.buffer = noiseBuf(ctx, 'brown'); f.type = 'lowpass'; f.frequency.value = 900; const g = ctx.createGain(); g.gain.value = 0.5; f.connect(g); g.connect(master); const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 0.45; lfo.connect(lg); lg.connect(g.gain); lfo.start(); SND.nodes.push(lfo); }
  else if (kind === 'fan') { src.buffer = noiseBuf(ctx, 'white'); f.type = 'lowpass'; f.frequency.value = 1200; f.connect(master); }
  else { src.buffer = noiseBuf(ctx, 'brown'); f.type = 'lowpass'; f.frequency.value = 500; f.connect(master); }
  src.start(); SND.nodes.push(src, master); SND.cur = kind;
  const b = $(`[data-snd="${kind}"]`); b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
  const mins = +$('#sndTimer').value; $('#sndStatus').textContent = `Playing ${b.textContent.trim()}${mins ? `, stops in ${mins} min` : ''}`;
  if (mins) SND.timer = setTimeout(sndStop, mins * 60000);
}

/* ---------- self-check questionnaires (PHQ-9, GAD-7; public-domain screening tools) ---------- */
const QZ = {
  phq9: { name: 'Mood self-check (PHQ-9)', max: 27, items: ['Little interest or pleasure in doing things', 'Feeling down, depressed, or hopeless', 'Trouble falling or staying asleep, or sleeping too much', 'Feeling tired or having little energy', 'Poor appetite or overeating', 'Feeling bad about yourself, or that you are a failure or have let yourself or your family down', 'Trouble concentrating on things, such as reading or watching TV', 'Moving or speaking so slowly that others could notice, or being so restless that you move around a lot more than usual', 'Thoughts that you would be better off dead, or of hurting yourself in some way'], bands: [[4, 'Minimal'], [9, 'Mild'], [14, 'Moderate'], [19, 'Moderately severe'], [27, 'Severe']] },
  gad7: { name: 'Anxiety self-check (GAD-7)', max: 21, items: ['Feeling nervous, anxious, or on edge', 'Not being able to stop or control worrying', 'Worrying too much about different things', 'Trouble relaxing', 'Being so restless that it is hard to sit still', 'Becoming easily annoyed or irritable', 'Feeling afraid, as if something awful might happen'], bands: [[4, 'Minimal'], [9, 'Mild'], [14, 'Moderate'], [21, 'Severe']] }
};
const OPTS = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];
let qzCur = 'phq9';
function renderQuiz() {
  const q = QZ[qzCur]; $$('[data-qz]').forEach(b => b.setAttribute('aria-selected', b.dataset.qz === qzCur));
  $('#qzForm').innerHTML = `<p class="muted small">Over the last 2 weeks, how often have you been bothered by the following?</p>` + q.items.map((it, i) => `<fieldset class="qz-item"><legend>${i + 1}. ${it}</legend><div class="qz-opts">${OPTS.map((o, v) => `<label><input type="radio" name="q${i}" value="${v}" required><span>${o}</span></label>`).join('')}</div></fieldset>`).join('') + `<button class="btn btn-primary" type="submit">See my result</button>`;
  $('#qzResult').hidden = true;
}
function scoreQuiz(e) {
  e.preventDefault(); const q = QZ[qzCur]; const fd = new FormData(e.target); let s = 0, miss = 0;
  q.items.forEach((_, i) => { const v = fd.get('q' + i); if (v === null) miss++; else s += +v; });
  if (miss) return toast(`Please answer all ${q.items.length} questions (${miss} left).`);
  const band = q.bands.find(b => s <= b[0])[1]; const risk = qzCur === 'phq9' && +fd.get('q8') > 0;
  const r = $('#qzResult'); r.hidden = false;
  r.innerHTML = `<div class="qz-score"><b>${s}</b><span>/ ${q.max}</span></div><p class="g-big">${band}</p>
  <div class="meter"><span style="width:${(s / q.max) * 100}%"></span></div>
  ${risk ? `<div class="alert-danger"><b>You mentioned thoughts of being better off dead or hurting yourself.</b> Please talk to someone today. Tele-MANAS is free and 24×7: <a href="tel:14416">14416</a>. In an emergency call <a href="tel:112">112</a>. <a href="#crisis">More crisis help</a></div>` : ''}
  <p class="muted">${s <= 4 ? 'Your score is low, but a score cannot rule out distress. Seek professional help if you are concerned.' : s <= 9 ? 'Some things are weighing on you. Talking it through often helps; so do sleep, movement and routine.' : 'Your answers suggest this is affecting your daily life. Please consider speaking with a doctor or licensed counsellor, alongside peer support.'}</p>
  <p class="small muted">This is a screening tool, not a diagnosis. Your answers stay on this device and are not saved or sent anywhere.</p>
  <div class="cta-row">${risk ? '' : '<a class="btn btn-outline" href="#share">Peer listening</a>'}<a class="btn btn-primary" href="#resources-help">Find professional help</a></div>`;
  r.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- worry box + gratitude jar ---------- */
function releaseWorry() {
  const t = $('#worryText'); if (t.value.trim().length < 2) return toast('Write the worry first. Nobody else will see it.');
  const p = document.createElement('div'); p.className = 'worry-paper'; p.textContent = t.value.slice(0, 220); $('#worryStage').appendChild(p);
  t.value = ''; requestAnimationFrame(() => p.classList.add('go')); setTimeout(() => p.remove(), 2600);
  setTimeout(() => toast('Released. It is not gone forever, but you do not have to hold it this minute.'), 1200);
}
function renderJar() {
  const jar = LS.get('ss_grat', []); $('#jarCount').textContent = jar.length;
  $('#jarFill').style.height = Math.min(100, jar.length * 4) + '%';
  $('#jarMemory').innerHTML = jar.length ? `<span class="muted small">From your jar:</span> “${esc(jar[Math.floor(Math.random() * jar.length)].t)}”` : '<span class="muted small">Your jar is empty. Add one small good thing.</span>';
}

/* ---------- resource library ---------- */
const ARTICLES = [
  { id: 'overthinking', tag: 'Anxiety', icon: '🌀', title: 'When your mind will not stop at night', mins: 3,
    body: ['Racing thoughts at bedtime are very common. When the day goes quiet, the brain finally gets space to replay worries it pushed aside.', 'Trying to force the thoughts away usually makes them louder. It helps more to give them a place to go.'],
    tips: ['Keep a "worry slot": 15 minutes in the early evening to write worries down and one next step for each.', 'If a thought shows up in bed, tell yourself "noted, I will look at it in my worry slot".', 'Try the 4-7-8 breathing pattern in Self-Care. A long exhale signals safety to your body.', 'If you are awake for more than 20 minutes, get up, sit somewhere dim and calm, and come back when sleepy.'] },
  { id: 'exams', tag: 'Students', icon: '📚', title: 'Exam and placement stress', mins: 4,
    body: ['Pressure from marks, ranks, placements and family expectations can feel like your whole future rests on one result. It does not, even when it feels that way.', 'Some stress sharpens focus. Too much shuts it down: you read the same page five times and nothing stays.'],
    tips: ['Study in 25 to 45 minute blocks with real breaks away from your phone.', 'Sleep is part of studying. Memory is consolidated while you sleep.', 'Write down the worst case, then how you would cope with it. It is usually more survivable than it feels.', 'Talk to someone who is not grading you. A friend, a sibling, or a listener here.'] },
  { id: 'burnout', tag: 'Work', icon: '💼', title: 'Burnout: more than being tired', mins: 4,
    body: ['Burnout builds slowly from long-term stress without enough recovery. It often shows up as exhaustion, feeling detached or cynical about work, and feeling that nothing you do is enough.', 'A weekend off rarely fixes it on its own, because the cause is still there on Monday.'],
    tips: ['Notice your early signs: Sunday dread, snapping at people, losing interest in things you enjoy.', 'Protect one non-negotiable recovery habit every day, even 20 minutes.', 'List your tasks and mark what can be dropped, delayed or delegated. Bring that list to your manager.', 'If you feel numb or hopeless for weeks, please see a doctor. Burnout and depression can overlap.'] },
  { id: 'breakup', tag: 'Relationships', icon: '💔', title: 'Getting through a breakup', mins: 3,
    body: ['Heartbreak can hurt physically. Loss of a relationship is a real loss, and grief is a normal response, even if you were the one who ended it.', 'Healing is not a straight line. Good days followed by bad ones do not mean you are going backwards.'],
    tips: ['Reduce the reminders for a while: mute, archive, put things in a box.', 'Keep a basic routine: meals, sleep, a short walk. Your body carries you through the hard days.', 'Write the unsent letter. Say everything, then decide later whether anything needs to be said for real.', 'Lean on people. Isolation makes the story in your head harsher.'] },
  { id: 'lonely', tag: 'Connection', icon: '🫂', title: 'Feeling lonely, even around people', mins: 3,
    body: ['Loneliness is about the quality of connection, not the number of people. You can feel alone in a hostel, a family home or a busy office.', 'It is common after moving cities, starting a new job, or when friends get busy with their own lives.'],
    tips: ['Start small: one message to one person you have lost touch with.', 'Join something with a regular rhythm: a class, a sport, a volunteering group.', 'Be the one who suggests the plan. Most people are waiting for someone else to.', 'Talking to a listener can be a bridge on the days when reaching out feels too hard.'] },
  { id: 'family', tag: 'Family', icon: '🏠', title: 'When home does not feel easy', mins: 4,
    body: ['Disagreements about career, marriage, money or independence can make home feel tense, especially when you love the people involved.', 'You cannot control how others react, but you can choose how and when you have the conversation.'],
    tips: ['Pick a calm moment, not the middle of an argument.', 'Use "I feel... when... because..." rather than "you always".', 'Decide your one key point before you start, and keep coming back to it.', 'It is okay to step away and continue later. Saying "I need some time" is not losing.'] },
  { id: 'friend', tag: 'Helping others', icon: '🤝', title: 'How to support a friend who is struggling', mins: 3,
    body: ['You do not need the perfect words. Being present and listening without judgment is often what helps most.', 'Resist the urge to fix things straight away. Most people want to feel understood before they want advice.'],
    tips: ['Ask directly and gently: "You have seemed low lately. How are you really doing?"', 'Reflect back what you hear: "That sounds exhausting."', 'If they mention suicide, take it seriously. Asking about it does not put the idea in their head.', 'Help them connect with support, like Tele-MANAS (14416) or a professional, and look after yourself too.'] },
  { id: 'panic', tag: 'Anxiety', icon: '🌊', title: 'What to do during a panic attack', mins: 2,
    body: ['A panic attack can feel like a heart attack or like you are losing control. It is very frightening, but it is not dangerous in itself and usually peaks within about 10 minutes.', 'If you are ever unsure whether chest pain is panic or something physical, get medical help.'],
    tips: ['Remind yourself: "This is panic. It will pass."', 'Slow your exhale: in for 4, out for 6.', 'Use the 5-4-3-2-1 grounding exercise to bring your attention back to the room.', 'Do not fight the sensations. Let them rise and fall like a wave.'] }
];
const HELPLINES = [
  { n: 'Tele-MANAS (Govt. of India)', p: '14416', alt: '1-800-891-4416', h: '24×7, free, many Indian languages' },
  { n: 'Emergency', p: '112', h: 'Police, ambulance, fire, 24×7' },
  { n: 'Vandrevala Foundation', p: '+91 9999666555', h: '24×7, call or WhatsApp' },
  { n: 'iCall (TISS)', p: '+91 9152987821', h: 'Counselling by trained professionals; check current hours' },
  { n: 'NIMHANS psychosocial helpline', p: '080-46110007', h: 'Bengaluru, mental health support' },
  { n: 'Women Helpline', p: '181', h: 'Women in distress, 24×7' },
  { n: 'Childline', p: '1098', h: 'Children and young people in need, 24×7' }
];
const tel = p => 'tel:' + p.replace(/[^\d+]/g, '');

/* ---------- markup ---------- */
const TOOLS_HTML = `
<div class="page-head"><p class="eyebrow">Self-Care Toolkit</p><h1>Small things that help, right now</h1><p class="lead muted">Free tools you can use any time, day or night. Tools are device-local. Other people using this browser profile may see saved entries.</p>
<nav class="tool-jump" aria-label="Tools"><a href="#tools-mood">😊 Mood check-in</a><a href="#tools-breathe">🌬️ Breathing</a><a href="#tools-ground">🖐️ Grounding</a><a href="#tools-sounds">🎧 Calm sounds</a><a href="#tools-check">📝 Self-check</a><a href="#tools-worry">🍃 Worry box</a><a href="#tools-jar">🫙 Gratitude jar</a></nav></div>
<div class="card pad-lg daily"><div><p class="eyebrow">Today's affirmation</p><p class="affirm" id="affirmText"></p></div><div><p class="eyebrow">Journal prompt</p><p id="promptText"></p><a class="btn btn-outline btn-sm" href="#journal">Write about it</a></div></div>
<section class="card pad-lg tool" id="tools-mood"><h2>How are you feeling today?</h2><p class="muted">A 10-second check-in. Over time it shows patterns you might not notice.</p>
  <div class="mood-faces" id="moodFaces"></div><p class="small muted">What is it about? (optional)</p><div class="pill-row" id="moodTags"></div>
  <textarea id="moodNote" rows="2" maxlength="280" placeholder="Anything you want to remember about today (optional)"></textarea>
  <div class="cta-row"><button class="btn btn-primary" type="button" id="moodSave">Save check-in</button></div><p class="mood-advice" id="moodAdvice" aria-live="polite"></p>
  <h3 class="mt">Last 14 days</h3><div class="mood-chart" id="moodChart"></div><div class="mood-stats" id="moodStats"></div>
  <button class="link-btn small" type="button" id="moodClear">Clear my mood history</button></section>
<section class="card pad-lg tool" id="tools-breathe"><h2>Guided breathing</h2><p class="muted">Follow the circle. Breathe in as it grows, out as it shrinks.</p>
  <div class="two-col"><div><div class="seg" role="tablist" id="bxPatterns">${Object.entries(PATTERNS).map(([k, p]) => `<button type="button" role="tab" data-bx="${k}" aria-selected="${k === 'box'}">${p.name}</button>`).join('')}</div>
  <label class="field"><span>Duration</span><select id="bxMins"><option value="1">1 minute</option><option value="2" selected>2 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option></select></label>
  <label class="check"><input type="checkbox" id="bxVibe"> Vibrate on each step (phones)</label><button class="btn btn-primary" type="button" id="bxBtn">Start</button></div>
  <div class="bx-stage"><div class="bx-ring"><div class="bx-circle" id="bxCircle"><span id="bxCount"></span></div></div><p class="breath-label" id="bxLabel" aria-live="polite">Choose a pattern and press Start</p></div></div></section>
<section class="card pad-lg tool" id="tools-ground"><h2>5-4-3-2-1 grounding</h2><p class="muted">For anxious or overwhelming moments. It gently brings you back into the present using your senses. Typing is optional.</p><div class="ground" id="groundBox"></div></section>
<section class="card pad-lg tool" id="tools-sounds"><h2>Calm sounds</h2><p class="muted">Background sound for sleep, study or a racing mind. Use headphones for best results.</p>
  <div class="snd-grid"><button type="button" class="snd" data-snd="rain">🌧️ Soft rain</button><button type="button" class="snd" data-snd="ocean">🌊 Ocean waves</button><button type="button" class="snd" data-snd="fan">🌀 Fan hum</button><button type="button" class="snd" data-snd="night">🌙 Deep night</button></div>
  <div class="snd-controls"><label>Volume <input type="range" id="sndVol" min="0" max="1" step="0.05" value="0.5"></label><label>Sleep timer <select id="sndTimer"><option value="0">Off</option><option value="15">15 min</option><option value="30" selected>30 min</option><option value="60">60 min</option></select></label><span class="muted small" id="sndStatus">Nothing playing</span></div></section>
<section class="card pad-lg tool" id="tools-check"><h2>Private self-check</h2><p class="muted">Two widely used screening questionnaires. They take about 2 minutes and can help you put words to how you have been feeling.</p>
  <div class="seg" role="tablist"><button type="button" role="tab" data-qz="phq9" aria-selected="true">Mood (PHQ-9)</button><button type="button" role="tab" data-qz="gad7" aria-selected="false">Anxiety (GAD-7)</button></div>
  <form id="qzForm" class="qz" novalidate></form><div class="qz-result" id="qzResult" hidden aria-live="polite"></div></section>
<section class="card pad-lg tool" id="tools-worry"><h2>Worry box</h2><p class="muted">Write down what is bothering you, then let it go. Nothing is saved, stored or sent.</p>
  <div class="worry-stage" id="worryStage"><textarea id="worryText" rows="3" maxlength="400" placeholder="What is on your mind?"></textarea></div><button class="btn btn-primary" type="button" id="worryBtn">🍃 Let it go</button></section>
<section class="card pad-lg tool" id="tools-jar"><h2>Gratitude jar</h2><p class="muted">One small good thing a day. On hard days, open the jar and read a memory.</p>
  <div class="jar-wrap"><div class="jar" aria-hidden="true"><div class="jar-fill" id="jarFill"></div></div><div class="jar-side"><p><b id="jarCount">0</b> good things saved</p>
  <div class="jar-add"><input type="text" id="jarInput" maxlength="160" placeholder="Today I was grateful for..."><button class="btn btn-primary btn-sm" type="button" id="jarAdd">Add</button></div>
  <p id="jarMemory"></p><button class="btn btn-ghost btn-sm" type="button" id="jarShake">Pick another memory</button></div></div></section>
<p class="disclaimer" role="note"><span aria-hidden="true">ⓘ</span> These tools support wellbeing; they do not replace professional care. If you are in danger, call <a href="tel:112">112</a> or Tele-MANAS <a href="tel:14416">14416</a>.</p>`;

const RES_HTML = `
<div class="page-head"><p class="eyebrow">Resources</p><h1>Understand what you are going through</h1><p class="lead muted">Short, practical reads written in plain language. No sign-up needed.</p>
<div class="pill-row" id="artFilter"></div></div>
<div class="art-grid" id="artGrid"></div>
<section class="card pad-lg tool" id="resources-help"><h2>Helplines in India</h2><p class="muted">If you need more than peer support, these services can help. Tap a number to call.</p>
  <div class="help-grid">${HELPLINES.map(h => `<div class="help-card"><b>${h.n}</b><a href="${tel(h.p)}" class="help-num">${h.p}</a>${h.alt ? `<a href="${tel(h.alt)}" class="small">${h.alt}</a>` : ''}<span class="muted small">${h.h}</span></div>`).join('')}</div>
  <p class="small muted">Service hours can change; check the provider's website if unsure. In an emergency always call 112.</p></section>
<section class="card pad-lg tool"><h2>When to see a professional</h2><ul class="tick-list"><li>Low mood, anxiety or numbness lasting more than two weeks</li><li>Trouble with sleep, appetite, work or studies that is not improving</li><li>Using alcohol or other substances to cope</li><li>Panic attacks, flashbacks or intrusive thoughts</li><li>Any thoughts of self-harm or suicide (please reach out today)</li></ul>
  <p class="muted">A general physician can be a good first step. Government hospitals and many medical colleges run psychiatry outpatient services at low cost.</p>
  <div class="cta-row"><a class="btn btn-primary" href="#book">Talk to a listener first</a><a class="btn btn-outline" href="#tools-check">Take a private self-check</a></div></section>`;

const HOME_HTML = `
<div class="container section"><div class="section-row"><h2>Tools for right now</h2><a href="#tools" class="link-arrow">All self-care tools →</a></div>
<div class="grid-4">
  <a class="card quick" href="#tools-mood"><span>😊</span><b>Mood check-in</b><small>10 seconds, private</small></a>
  <a class="card quick" href="#tools-ground"><span>🖐️</span><b>Feeling anxious?</b><small>5-4-3-2-1 grounding</small></a>
  <a class="card quick" href="#tools-sounds"><span>🎧</span><b>Can't sleep?</b><small>Calm sounds + timer</small></a>
  <a class="card quick" href="#tools-check"><span>📝</span><b>Self-check</b><small>Mood and anxiety, 2 min</small></a>
</div>
<div class="card affirm-card"><span aria-hidden="true">🌿</span><p><small class="eyebrow">Today's reminder</small><br><b id="homeAffirm"></b></p><a class="btn btn-ghost btn-sm" href="#resources">Read resources</a></div></div>`;

/* ---------- mount ---------- */
function mount() {
  const main = $('#main'); if (!main || $('[data-screen="tools"]')) return;
  const tools = document.createElement('section'); tools.className = 'screen container narrow'; tools.dataset.screen = 'tools'; tools.hidden = true; tools.innerHTML = TOOLS_HTML;
  const res = document.createElement('section'); res.className = 'screen container'; res.dataset.screen = 'resources'; res.hidden = true; res.innerHTML = RES_HTML;
  main.append(tools, res);
  $('#how')?.insertAdjacentHTML('afterend', HOME_HTML);
  const nav = $('#navLinks'); const about = nav?.querySelector('a[href="#about"]');
  if (about) about.insertAdjacentHTML('beforebegin', '<a href="#tools">Self-Care</a><a href="#resources">Resources</a><a href="reset-journal.html">Reset Journal</a>');
  $('.footer-links')?.insertAdjacentHTML('afterbegin', '<a href="#tools">Self-Care Tools</a><a href="#resources">Resources</a><a href="reset-journal.html">Reset & Mood Journal</a>');
  // floating helpers: quick exit (for people who may be watched) + WhatsApp
  document.body.insertAdjacentHTML('beforeend', `<button class="quick-exit" id="quickExit" type="button" title="Leave this site quickly (or press Esc twice)">✕ Quick exit</button>${CONFIG.whatsappNumber && !/X/.test(CONFIG.whatsappNumber) ? `<a class="wa-float" href="https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent('Hi, I found SafeSpace and would like to talk.')}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp"><svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1a17 17 0 0 1-1.7-.6 13.5 13.5 0 0 1-5.2-4.6c-.4-.5-1.3-1.7-1.3-3.3s.8-2.3 1.1-2.7c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .7.5l1 2.4c.1.2.1.4 0 .6l-.4.6-.5.5c-.2.2-.3.3-.1.7.2.3.9 1.4 1.9 2.3 1.3 1.1 2.4 1.5 2.7 1.6.3.2.5.1.7-.1l1-1.2c.2-.3.4-.3.7-.2l2.3 1.1c.3.2.6.3.6.4.1.2.1.8-.1 1.5Z"/></svg></a>` : ''}`);
}

function initDaily() {
  const a = AFFIRM[dayIndex() % AFFIRM.length], p = PROMPTS[dayIndex() % PROMPTS.length];
  $('#affirmText') && ($('#affirmText').textContent = a); $('#homeAffirm') && ($('#homeAffirm').textContent = a); $('#promptText') && ($('#promptText').textContent = p);
}
function renderArticles(tag = 'All') {
  const tags = ['All', ...new Set(ARTICLES.map(a => a.tag))];
  $('#artFilter').innerHTML = tags.map(t => `<button type="button" class="pill${t === tag ? ' on' : ''}" data-art-tag="${t}" aria-pressed="${t === tag}">${t}</button>`).join('');
  $('#artGrid').innerHTML = ARTICLES.filter(a => tag === 'All' || a.tag === tag).map(a => `<article class="card art"><details><summary><span class="art-ic" aria-hidden="true">${a.icon}</span><span><small class="eyebrow">${a.tag} · ${a.mins} min read</small><b>${a.title}</b></span></summary>
    <div class="art-body">${a.body.map(p => `<p>${p}</p>`).join('')}<h4>What can help</h4><ul class="tick-list">${a.tips.map(t => `<li>${t}</li>`).join('')}</ul>
    <div class="cta-row"><a class="btn btn-primary btn-sm" href="#book">Talk it through</a><button class="btn btn-ghost btn-sm" type="button" data-share="${a.id}">Share</button></div></div></details></article>`).join('');
}

function bind() {
  document.addEventListener('click', async e => {
    const t = e.target.closest('button,a'); if (!t) return;
    if (t.dataset.mood) { moodPick = +t.dataset.mood; renderMood(); }
    else if (t.dataset.tag) { tagPick.has(t.dataset.tag) ? tagPick.delete(t.dataset.tag) : tagPick.add(t.dataset.tag); renderMood(); }
    else if (t.id === 'moodSave') { if (!moodPick) return toast('Pick how you feel first.'); const log = LS.get('ss_moods', {}); log[todayKey()] = { v: moodPick, tags: [...tagPick], note: $('#moodNote').value.trim().slice(0, 280), at: Date.now() }; LS.set('ss_moods', log); $('#moodAdvice').innerHTML = moodAdvice(moodPick); renderMood(); toast('Check-in saved on this device.'); }
    else if (t.id === 'moodClear') { if (confirm('Delete all mood check-ins on this device?')) { localStorage.removeItem('ss_moods'); renderMood(); } }
    else if (t.dataset.bx) { if (BR.running) brStop(); BR.p = t.dataset.bx; $$('[data-bx]').forEach(b => b.setAttribute('aria-selected', b === t)); }
    else if (t.id === 'bxBtn') BR.running ? brStop() : brStart();
    else if (t.dataset.g) { gStep = t.dataset.g === 'restart' ? 0 : gStep + 1; renderGround(); }
    else if (t.dataset.snd) sndPlay(t.dataset.snd);
    else if (t.dataset.qz) { qzCur = t.dataset.qz; renderQuiz(); }
    else if (t.id === 'worryBtn') releaseWorry();
    else if (t.id === 'jarAdd') { const v = $('#jarInput').value.trim(); if (!v) return toast('Write one small good thing first.'); const j = LS.get('ss_grat', []); j.push({ t: v.slice(0, 160), at: Date.now() }); LS.set('ss_grat', j); $('#jarInput').value = ''; renderJar(); toast('Added to your jar. 🌿'); }
    else if (t.id === 'jarShake') renderJar();
    else if (t.dataset.artTag) renderArticles(t.dataset.artTag);
    else if (t.dataset.share) { const a = ARTICLES.find(x => x.id === t.dataset.share); const url = location.origin + location.pathname + '#resources'; try { if (navigator.share) await navigator.share({ title: a.title, text: a.title + ' · SafeSpace', url }); else { await navigator.clipboard.writeText(url); toast('Link copied.'); } } catch {} }
    else if (t.id === 'quickExit' || t.hasAttribute('data-quick-exit')) quickExit();
  });
  document.addEventListener('submit', e => { if (e.target.id === 'qzForm') scoreQuiz(e); });
  document.addEventListener('input', e => { if (e.target.id === 'sndVol' && SND.master) SND.master.gain.value = +e.target.value; });
  document.addEventListener('keydown', e => { if (e.target.id === 'jarInput' && e.key === 'Enter') $('#jarAdd').click(); });
  let lastEsc = 0; document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const n = Date.now(); if (n - lastEsc < 600) quickExit(); lastEsc = n; });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (!h.startsWith('tools')) { if (BR.running) brStop(); } });
}
function quickExit() { sndStop(); dispatchEvent(new Event('safespace-quick-exit')); try { sessionStorage.clear(); } catch {} location.replace('https://www.google.com/search?q=weather+today'); }

function registerPWA() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
}

mount(); initDaily(); renderMood(); renderGround(); renderQuiz(); renderJar(); renderArticles(); bind(); registerPWA();
export { ARTICLES, HELPLINES };
