'use strict';
/* ============ Firebase backend (used on the app's own site, e.g. GitHub Pages) ============
   Accounts: every worker has a Firebase account. Its e-mail is generated (never typed);
   logins/{username} maps the username to that e-mail, members/{uid} holds the role the
   security rules check. users/{id} keeps the profile the app shows (id stays stable). */
const FB_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const FB_DOMAIN = 'nurieli.app';
const OWNER_EMAIL = 'owner@' + FB_DOMAIN;
const pw = pin => 'nl#' + pin + '#nurieli';          // Firebase needs 6+ characters; PINs may be 4
const cleanUser = s => String(s || '').trim().toLowerCase();
const validUser = s => /^[a-z0-9][a-z0-9._-]{1,29}$/.test(s);

const FB = {
  user: null, sec: null, bootstrapping: false,
  async init() {
    try {
      for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) await loadScript(FB_SDK + f);
    } catch { $('#boot .boot-t').textContent = t('fbLoadErr'); return; }
    firebase.initializeApp(window.FB_CONFIG);
    this.auth = firebase.auth(); this.fs = firebase.firestore();
    B.mode = 'fb'; B.db = this.fs;
    this.auth.onAuthStateChanged(u => { if (!this.bootstrapping) this.onUser(u); });
  },
  async onUser(u) {
    B.unsubAll();
    for (const c of [...DOCCOLS, ...DAYCOLS]) S[c] = {};
    if (!u) { this.user = null; session = null; ready = true; changed(); return; }
    let m;
    try { m = await this.fs.doc('members/' + u.uid).get(); } catch { m = null; }
    if (!m || !m.exists || m.data().active === false) { toast(t('noAccess'), 'bad'); await this.auth.signOut(); return; }
    this.user = u; this.role = m.data().role; session = m.data().userId; ready = false;
    viewFresh = true; cur = ROLE_ROUTES[m.data().role]?.[0] || 'shift';
    if (location.hash.slice(1) !== cur) history.replaceState(null, '', '#' + cur);
    B.subscribe();
  },
  async login(un, pin, hash) {
    try {
      if (!un) return await this.ownerLogin(pin, hash);
      if (!validUser(un)) return false;
      const l = await this.fs.doc('logins/' + un).get();
      if (!l.exists) return false;
      await this.auth.signInWithEmailAndPassword(l.data().email, pw(pin));
      return true;
    } catch (e) { return false; }
  },
  /* the owner signs in with the password alone. The first time, the owner account is created. */
  async ownerLogin(pin, hash) {
    try {
      await this.auth.signInWithEmailAndPassword(OWNER_EMAIL, pw(pin));
      const uid = this.auth.currentUser.uid;
      if (!(await this.fs.doc('users/u-owner').get()).exists) await this.fs.doc('users/u-owner').set({ id: 'u-owner', name: t('ownerName'), username: 'owner', role: 'admin', owner: true, depId: null, machineIds: [], active: true, uid });
      return true;
    }
    catch (e) {
      if (hash !== OWNER_HASH) return false;
      this.bootstrapping = true;
      try {
        const c = await this.auth.createUserWithEmailAndPassword(OWNER_EMAIL, pw(pin));
        const uid = c.user.uid;
        await this.fs.doc('members/' + uid).set({ userId: 'u-owner', role: 'admin', depId: null, active: true, owner: true });
        await this.fs.doc('users/u-owner').set({ id: 'u-owner', name: t('ownerName'), username: 'owner', role: 'admin', owner: true, depId: null, machineIds: [], active: true, uid });
        this.bootstrapping = false; await this.onUser(c.user); return true;
      } catch (e2) { this.bootstrapping = false; return false; }
    }
  },
  async logout() { await this.auth.signOut(); },
  /* create a sign-in account without signing the admin out (second Firebase app) */
  async newAccount(username, pin) {
    this.sec ||= firebase.initializeApp(window.FB_CONFIG, 'sec');
    const email = `${username}.${Math.random().toString(36).slice(2, 8)}@${FB_DOMAIN}`;
    const c = await this.sec.auth().createUserWithEmailAndPassword(email, pw(pin));
    await this.sec.auth().signOut();
    return { uid: c.user.uid, email };
  },
  /* save a user from the admin form: profile + sign-in account + role record */
  async saveUser(old, rec, pin) {
    const un = rec.username;
    if (!validUser(un)) throw { code: 'bad-username' };
    if (old && old.owner) { await B.put('users', rec.id, { ...rec, role: 'admin', active: true, owner: true }); if (pin) await this.changeOwnPin(pin); return; }
    let uid = old?.uid;
    if (!old || pin) {
      if (!pin) throw { code: 'pin-required' };
      const acc = await this.newAccount(un, pin);
      if (uid) await this.fs.doc('members/' + uid).delete().catch(() => { });
      uid = acc.uid;
      await this.fs.doc('logins/' + un).set({ email: acc.email });
    } else if (old.username !== un) {
      const l = await this.fs.doc('logins/' + old.username).get();
      if (l.exists) { await this.fs.doc('logins/' + un).set(l.data()); await this.fs.doc('logins/' + old.username).delete(); }
    }
    if (old && old.username !== un && pin) await this.fs.doc('logins/' + old.username).delete().catch(() => { });
    await this.fs.doc('members/' + uid).set({ userId: rec.id, role: rec.role, depId: rec.depId || null, active: rec.active !== false });
    delete rec.pin;
    await B.put('users', rec.id, { ...rec, uid });
  },
  async deleteUser(u) {
    if (u.uid) await this.fs.doc('members/' + u.uid).delete().catch(() => { });
    if (u.username) await this.fs.doc('logins/' + u.username).delete().catch(() => { });
    await B.del('users', u.id);
  },
  async changeOwnPin(pin) {
    try { await this.auth.currentUser.updatePassword(pw(pin)); return true; }
    catch (e) { toast(e && e.code === 'auth/requires-recent-login' ? t('reloginFirst') : t('saveErr'), 'bad'); return false; }
  },
  /* demo factory: also creates the demo workers' sign-in accounts */
  async loadDemo(data, prog) {
    const pinOf = r => r === 'admin' ? '1234' : r === 'manager' ? '1111' : r === 'maint' ? '3333' : '2222';
    const users = Object.values(data.users);
    const jobs = [];
    for (const c of ['deps', 'machines', 'problems']) for (const [id, v] of Object.entries(data[c])) jobs.push([c + '/' + id, v]);
    for (const c of DAYCOLS) for (const [date, e] of Object.entries(data[c])) jobs.push([c + '/' + date, { date, e }]);
    jobs.push(['cfg/settings', { ...data.settings, demo: true }]);
    const total = jobs.length + users.length; let i = 0;
    for (const u of users) {
      const ex = Object.values(S.users).find(x => x.username === u.username);
      try { await this.saveUser(ex || null, { ...u }, pinOf(u.role)); } catch (e) { console.warn('demo user', u.username, e && e.code); }
      prog(++i / total);
    }
    for (const [p, v] of jobs) { await wr(() => this.fs.doc(p).set(v)); prog(++i / total); }
  },
  /* delete everything except the owner */
  async wipe(prog) {
    const jobs = [];
    for (const c of ['deps', 'machines', 'problems', 'cfg']) for (const id of Object.keys(S[c])) jobs.push(c + '/' + id);
    for (const c of DAYCOLS) for (const d of Object.keys(S[c])) jobs.push(c + '/' + d);
    const others = Object.values(S.users).filter(u => !u.owner);
    const total = jobs.length + others.length; let i = 0;
    for (const u of others) { await this.deleteUser(u).catch(() => { }); prog && prog(++i / total); }
    for (const p of jobs) { await wr(() => this.fs.doc(p).delete()); prog && prog(++i / total); }
  },
};
