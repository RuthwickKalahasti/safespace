// Data layer: Firebase (live) when configured, otherwise a browser-only demo store with the same API.
// ops for batch(): [op, collectionPath, id, data]  where op is 'create' | 'set' | 'update' | 'delete'

export async function createStore(cfg) {
  const fb = cfg.firebase || {};
  if (fb.apiKey && !fb.apiKey.startsWith('YOUR')) {
    try { return withAdminSession(await firebaseStore(fb, cfg.appCheckSiteKey, cfg.slots, cfg.appCheckProvider)); }
    catch (e) { console.error('Firebase init failed', e.code || e.name); return unavailableStore(); }
  }
  return cfg.demoMode === true ? withAdminSession(localStore()) : unavailableStore();
}

async function firebaseStore(fbConfig, appCheckKey, slots = [], appCheckProvider = 'enterprise') {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [appMod, fs, au] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')
  ]);
  const app = appMod.initializeApp(fbConfig);
  // No insecure fallback: every live public write must use the callable with App Check.
  if (!appCheckKey) throw new Error('App Check site key required for v1.3');
  const [ac, fn] = await Promise.all([import(base+'firebase-app-check.js'),import(base+'firebase-functions.js')]);
  const Provider=appCheckProvider==='v3'?ac.ReCaptchaV3Provider:ac.ReCaptchaEnterpriseProvider;
  ac.initializeAppCheck(app,{provider:new Provider(appCheckKey),isTokenAutoRefreshEnabled:true});
  const submitPublic=fn.httpsCallable(fn.getFunctions(app,'asia-south1'),'publicSubmit',{timeout:35000});
  const db = fs.getFirestore(app);
  const auth = au.getAuth(app);
  await au.setPersistence(auth, au.browserSessionPersistence);
  const ref = (c, id) => fs.doc(db, c, id);
  const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return {
    live: true, available: true,
    async submit(action,payload) { const result=await submitPublic({action,payload}); if(result.data?.ok!==true)throw new Error('Submission not acknowledged'); },
    async batch(ops) {
      const locks = ops.filter(o => o[0] === 'create' && o[1] === 'slotLocks');
      if (locks.length) {
        await fs.runTransaction(db, async tx => {
          const deleted = new Set(ops.filter(o => o[0] === 'delete' && o[1] === 'slotLocks').map(o => o[2]));
          for (const [, , id, lock] of locks) {
            const key = t => lock.date + '_' + t.replace(/[: ]/g, '');
            const mins = t => { const [,h,m,ap] = t.match(/(\d+):(\d+)\s*(AM|PM)/i); return (+h%12 + (ap.toUpperCase()==='PM'?12:0))*60 + +m; };
            const start = mins(lock.time), duration = lock.minutes;
            const snaps = await Promise.all(slots.map(async t => [t, await tx.get(ref('slotLocks',key(t))), await tx.get(ref('blocked',key(t)))]));
            const day = await tx.get(ref('blocked',key('ALL')));
            if (day.exists()) throw new Error('already-exists');
            for (const [t,s,b] of snaps) {
              const prior = mins(t);
              if (s.exists() && !deleted.has(key(t)) && start < prior + (s.data().minutes || 120) && prior < start + duration) throw new Error('already-exists');
              if (b.exists() && start < prior+30 && prior < start+duration) throw new Error('already-exists');
            }
          }
          for (const [op,c,id,data] of ops) {
            if (op==='delete') tx.delete(ref(c,id));
            else if (op==='update') tx.update(ref(c,id),data);
            else tx.set(ref(c,id),data);
          }
        });
        return;
      }
      const b = fs.writeBatch(db);
      for (const [op, c, id, data] of ops) {
        if (op === 'delete') b.delete(ref(c, id));
        else if (op === 'update') b.update(ref(c, id), data);
        else b.set(ref(c, id), data);
      }
      await b.commit();
    },
    async get(c, id) { const s = await fs.getDoc(ref(c, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    async where(c, field, value) { return rows(await fs.getDocs(fs.query(fs.collection(db, c), fs.where(field, '==', value)))); },
    listen(c, cb, filter) { const col=fs.collection(db,c); return fs.onSnapshot(filter ? fs.query(col, fs.where(filter.field,'==',filter.value)) : col, s => cb(rows(s)), err => cb(null, err)); },
    signIn: (e, p) => au.signInWithEmailAndPassword(auth, e, p),
    signOut: () => au.signOut(auth),
    onAuth: cb => au.onAuthStateChanged(auth, cb)
  };
}

function localStore() {
  const KEY = 'ss_demo_db';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));
  const subs = new Map();
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('ss_demo') : null;
  const emit = colls => {
    const d = load();
    colls.forEach(c => (subs.get(c) || new Set()).forEach(cb => cb(Object.entries(d[c] || {}).map(([id, v]) => ({ id, ...v })))));
  };
  if (chan) chan.onmessage = e => emit(e.data);
  let user = JSON.parse(sessionStorage.getItem('ss_demo_user') || 'null');
  const authSubs = new Set();
  return {
    live: false, available: true,
    async batch(ops) {
      const d = load();
      for (const [op, c, id] of ops) if (op === 'create' && d[c]?.[id]) throw new Error('already-exists');
      for (const [op, c, id, data] of ops) {
        d[c] = d[c] || {};
        if (op === 'delete') delete d[c][id];
        else if (op === 'update') { if (!d[c][id]) throw new Error('not-found'); d[c][id] = { ...d[c][id], ...data }; }
        else d[c][id] = data;
      }
      save(d);
      const colls = [...new Set(ops.map(o => o[1]))];
      emit(colls); chan?.postMessage(colls);
    },
    async get(c, id) { const v = load()[c]?.[id]; return v ? { id, ...v } : null; },
    async where(c, f, val) { return Object.entries(load()[c] || {}).filter(([, v]) => v[f] === val).map(([id, v]) => ({ id, ...v })); },
    listen(c, cb) {
      if (!subs.has(c)) subs.set(c, new Set());
      subs.get(c).add(cb); emit([c]);
      return () => subs.get(c).delete(cb);
    },
    async signIn(email, pw) {
      if (pw !== 'demo') throw new Error('Demo mode: use password "demo"');
      user = { email }; sessionStorage.setItem('ss_demo_user', JSON.stringify(user)); authSubs.forEach(cb => cb(user));
    },
    async signOut() { user = null; sessionStorage.removeItem('ss_demo_user'); authSubs.forEach(cb => cb(null)); },
    onAuth(cb) { authSubs.add(cb); cb(user); return () => authSubs.delete(cb); }
  };
}

function unavailableStore() {
  const fail = async () => { throw new Error('Service unavailable'); };
  return { live:false, available:false, batch:fail, submit:fail, get:fail, where:fail, signIn:fail, signOut:fail,
    listen(c,cb){ queueMicrotask(()=>cb([],new Error('Service unavailable'))); return ()=>{}; },
    onAuth(cb){ cb(null); return ()=>{}; } };
}

// The browser lock is a convenience layer, not a replacement for backend authorization.
// Format checks only: they do not prove that any money was received.
export function validPaymentReference(method, value, meeting) {
  const ref=String(value??'').trim();
  if(method==='cash')return meeting==='inperson' && ref==='CASH';
  if(method==='upi')return /^[0-9]{12}$/.test(ref);
  if(method==='bank')return /^[A-Za-z0-9-]{6,100}$/.test(ref) && /[0-9]/.test(ref);
  return false;
}
export const ADMIN_IDLE_MS = 15 * 60 * 1000;
export const paymentRefKey = p => (!p || p.method === 'cash') ? '' : String(p.utr || '').normalize('NFKC').replace(/\s+/g,'').toUpperCase();
function withAdminSession(raw) {
  if (typeof window === 'undefined') return raw;
  const key='ss_admin_last_activity', subs=new Set();
  let user=null, ready=false, locked=false, lastWrite=0;
  const stamp=()=>{ try { return Number(sessionStorage.getItem(key)||0); } catch { return 0; } };
  const write=()=>{ try { sessionStorage.setItem(key,String(Date.now())); } catch {} };
  const clear=()=>{ try { sessionStorage.removeItem(key); } catch {} };
  const notify=u=>{ user=u; ready=true; for(const cb of subs)cb(u); };
  function lock(expired=false) {
    locked=true; clear(); notify(null);
    if(expired)window.dispatchEvent(new Event('safespace-session-expired'));
    return raw.signOut().catch(()=>{}); // local view locks even if sign-out networking fails
  }
  const stale=()=>{ const t=stamp(); return !t || t>Date.now()+5000 || Date.now()-t>=ADMIN_IDLE_MS; };
  raw.onAuth(u=>{
    if(!u){ clear(); notify(null); return; }
    if(locked || stale()){ void lock(true); return; }
    notify(u);
  });
  const check=()=>{ if(user && stale())void lock(true); };
  const activity=()=>{
    if(!user)return;
    if(stale()){void lock(true);return;}
    if(Date.now()-lastWrite>=5000){write();lastWrite=Date.now();}
  };
  for(const event of ['pointerdown','keydown','touchstart','scroll'])window.addEventListener(event,activity,{passive:true});
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  window.addEventListener('safespace-quick-exit',()=>{void lock();});
  setInterval(check,1000);
  return {...raw,
    submit: raw.live ? raw.submit : (action,payload,demoOps)=>raw.batch(demoOps),
    async signIn(e,p){locked=false;write();lastWrite=Date.now();try{return await raw.signIn(e,p);}catch(err){clear();throw err;}},
    signOut:()=>lock(),
    onAuth(cb){subs.add(cb);if(ready)cb(user);return ()=>subs.delete(cb);}
  };
}
