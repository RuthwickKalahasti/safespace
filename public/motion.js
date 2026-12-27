// SafeSpace motion: calm, gentle animation for every page.
// Scroll reveals, soft hover lift, button ripple, hero parallax, scroll progress, theme circle reveal.
// Turns itself off when the visitor has "reduce motion" switched on in their device settings.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.7,.2,1)';

const style = document.createElement('style');
style.textContent = `
.mv-progress{position:fixed;top:0;left:0;right:0;height:3px;z-index:200;pointer-events:none;transform-origin:0 50%;transform:scaleX(0);
  background:linear-gradient(90deg,var(--sage),color-mix(in srgb,var(--sage) 45%,#E8C9A8))}
.rv{opacity:0;transform:translateY(16px) scale(.985);transition:opacity .7s ${EASE} var(--rv-d,0ms),transform .7s ${EASE} var(--rv-d,0ms)!important}
.rv.in{opacity:1;transform:none}
.card.step,.card.quick,.art-grid>*,.help-grid>*,.badges li,.dur-grid>*,.testi-row>*,.snd,.lang-pills span,.kpi,.chart-card{
  transition:transform .35s ${EASE},box-shadow .35s ${EASE},border-color .35s}
.card.step:hover,.card.quick:hover,.art-grid>*:hover,.help-grid>*:hover,.badges li:hover,.dur-grid>*:hover,.testi-row>*:hover,.snd:hover,.kpi:hover,.chart-card:hover{
  transform:translateY(-4px);box-shadow:0 2px 4px rgba(44,51,51,.05),0 16px 36px rgba(44,51,51,.10);border-color:color-mix(in srgb,var(--sage) 35%,var(--line))}
.lang-pills span:hover{transform:translateY(-2px)}
.btn{position:relative;overflow:hidden;transition:background .2s,box-shadow .25s,transform .2s ${EASE},color .2s}
.btn:hover:not(:disabled){transform:translateY(-1px)}
.btn:active:not(:disabled){transform:translateY(1px) scale(.98)}
.mv-ripple{position:absolute;border-radius:50%;pointer-events:none;background:currentColor;opacity:.22;transform:scale(0);animation:mv-ripple .65s ${EASE} forwards}
@keyframes mv-ripple{to{transform:scale(1);opacity:0}}
.nav,.top{transition:box-shadow .3s,background .3s}
.mv-scrolled{box-shadow:0 6px 24px rgba(44,51,51,.08)}
.brand-dot,.brand .dot{animation:mv-breathe 6s ease-in-out infinite}
@keyframes mv-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
.hero{position:relative;overflow:clip}
.hero::before{content:'';position:absolute;inset:-60px -10% auto;height:520px;z-index:-1;pointer-events:none;opacity:.7;
  background:radial-gradient(40% 50% at 20% 30%,color-mix(in srgb,var(--sage) 16%,transparent),transparent 70%),
             radial-gradient(35% 45% at 80% 40%,color-mix(in srgb,#E8C9A8 22%,transparent),transparent 70%);
  animation:mv-aura 18s ease-in-out infinite alternate}
@media(max-width:820px){.hero::before{inset-inline:0}}
@keyframes mv-aura{to{transform:translate3d(3%,4%,0) scale(1.06)}}
.blob{transition:translate 1.2s ${EASE}}
.mv-orb{position:absolute;border-radius:50%;pointer-events:none;background:color-mix(in srgb,var(--sage) 30%,transparent);animation:mv-rise linear infinite}
@keyframes mv-rise{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:.9}100%{transform:translateY(-260px) scale(1);opacity:0}}
.step-n{transition:transform .5s ${EASE}}.card.step:hover .step-n{transform:rotate(-8deg) scale(1.1)}
::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}
`;
document.head.append(style);

if (!reduce) {
  /* scroll progress + nav shadow */
  const bar = Object.assign(document.createElement('div'), { className: 'mv-progress' });
  bar.setAttribute('aria-hidden', 'true'); document.body.append(bar);
  let ticking = false;
  const onScroll = () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
      document.querySelector('.nav,.top')?.classList.toggle('mv-scrolled', scrollY > 8);
      ticking = false;
    });
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('hashchange', () => setTimeout(onScroll, 60)); onScroll();

  /* scroll reveal with gentle stagger */
  const SEL = '.card, .page-head, .section > h2, .hero-text > *, .badges li, .disclaimer, .testi-row > *, .art-grid > *, .help-grid > *, .dur-grid > *, .grid-3 > *, main > h1, article h2';
  const SKIP = '#summaryBar, dialog, [role=dialog], .toast, .nav, .top, .quick-exit, .wa-float, [data-screen=admin], tbody, .modal';
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target; io.unobserve(el); el.classList.add('in');
    const done = () => { el.classList.remove('rv', 'in'); el.style.removeProperty('--rv-d'); };
    el.addEventListener('transitionend', done, { once: true }); setTimeout(done, 1600);
  }), { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
  const seen = new WeakSet();
  const scan = root => {
    const els = [...root.querySelectorAll(SEL)].filter(el => !seen.has(el) && !el.closest(SKIP) && !el.parentElement?.closest('.rv'));
    const groups = new Map();
    els.forEach(el => { seen.add(el); const p = el.parentElement; groups.set(p, (groups.get(p) || 0) + 1); const i = groups.get(p) - 1;
      el.style.setProperty('--rv-d', Math.min(i, 6) * 80 + 'ms'); el.classList.add('rv'); io.observe(el); });
  };
  scan(document);
  let pend = 0;
  new MutationObserver(() => { clearTimeout(pend); pend = setTimeout(() => scan(document), 120); }).observe(document.body, { childList: true, subtree: true });

  /* ripple on buttons */
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn'); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    const s = Object.assign(document.createElement('span'), { className: 'mv-ripple' });
    Object.assign(s.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' });
    b.append(s); setTimeout(() => s.remove(), 700);
  });

  /* hero: blobs drift toward the pointer, soft rising orbs */
  const art = document.querySelector('.hero-art');
  if (art && matchMedia('(pointer:fine)').matches) {
    const blobs = [...art.querySelectorAll('.blob')];
    addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      blobs.forEach((b, i) => { const k = (i + 1) * 10; b.style.translate = `${x * k}px ${y * k}px`; });
    }, { passive: true });
  }
  if (art) for (let i = 0; i < 7; i++) {
    const o = Object.assign(document.createElement('span'), { className: 'mv-orb' }), sz = 6 + Math.random() * 10;
    Object.assign(o.style, { width: sz + 'px', height: sz + 'px', left: 10 + Math.random() * 80 + '%', bottom: Math.random() * 20 + '%',
      animationDuration: 9 + Math.random() * 8 + 's', animationDelay: -Math.random() * 12 + 's' });
    art.append(o);
  }

  /* theme switch: soft circular reveal from the button (browsers with View Transitions) */
  if (document.startViewTransition) document.addEventListener('click', e => {
    const btn = e.target.closest('#themeToggle, #themeBtn'); if (!btn || typeof btn.onclick !== 'function' || e.mvDone) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => btn.onclick.call(btn, Object.assign(e, { mvDone: true })));
    vt.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  }, true);
}

/* number count-up helper, used by the dashboard KPIs */
export function countUp(el, to, fmt = n => Math.round(n).toLocaleString('en-IN'), ms = 900) {
  if (!el) return;
  const from = Number(el.dataset.v || 0); el.dataset.v = to;
  if (reduce || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = t => { const p = Math.min(1, (t - t0) / ms), k = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * k); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
