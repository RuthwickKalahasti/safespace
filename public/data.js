// Data layer: Firebase (live) when configured, otherwise a browser-only demo store with the same API.
// ops for batch(): [op, collectionPath, id, data]  where op is 'create' | 'set' | 'update' | 'delete'

export async function createStore(cfg) {
  const fb = cfg.firebase || {};
  if (fb.apiKey && !fb.apiKey.startsWith('YOUR')) {
    try { return await firebaseStore(fb, cfg.appCheckSiteKey); }
    catch (e) { console.error('Firebase init failed, falling back to demo mode', e); }
  }
  return localStore();
}

async function firebaseStore(fbConfig, appCheckKey) {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [appMod, fs, au] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')
  ]);
  const app = appMod.initializeApp(fbConfig);
  // App Check (reCAPTCHA v3): proves requests come from this website, not a script. Needs CONFIG.appCheckSiteKey.
  if (appCheckKey) {
    try { const ac = await import(base + 'firebase-app-check.js'); ac.initializeAppCheck(app, { provider: new ac.ReCaptchaV3Provider(appCheckKey), isTokenAutoRefreshEnabled: true }); }
    catch (e) { console.warn('App Check could not start', e); }
  }
  const db = fs.getFirestore(app);
  const auth = au.getAuth(app);
  const ref = (c, id) => fs.doc(db, c, id);
  const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return {
    live: true,
    async batch(ops) {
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
    listen(c, cb) { return fs.onSnapshot(fs.collection(db, c), s => cb(rows(s)), err => cb(null, err)); },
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
    live: false,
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
