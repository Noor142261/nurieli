'use strict';
/* ============ NURIELI Smart Factory — core ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const nowISO = () => { const d = new Date(); return `${dstr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return dstr(d); };
const uid = p => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } };

/* ---------- i18n ---------- */
let lang = lsGet('nl-lang') || 'he';
const t = (k, ...a) => { let s = NI18N[lang]?.[k] ?? NI18N.en[k] ?? k; a.forEach((v, i) => s = s.split('{' + i + '}').join(v)); return s; };
const LOC = () => ({ he: 'he-IL', ar: 'ar-u-nu-latn', en: 'en-GB' }[lang]);
const fmtN = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(n || 0);
const fmtD = s => s ? pd(s.slice(0, 10)).toLocaleDateString(LOC(), { day: '2-digit', month: 'short' }) : '—';
const fmtDL = s => pd(s).toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtDT = s => s ? `${fmtD(s)} ${s.slice(11, 16)}` : '—';
const fmtT = s => s ? s.slice(11, 16) : '—';
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  $$('[data-i]').forEach(e => e.textContent = t(e.dataset.i));
  const ls = $('#langSel'); if (ls) ls.value = lang;
  if (window.Chart) Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  if (window.renderInstall) renderInstall();
}

/* ---------- state ---------- */
const S = { deps: {}, machines: {}, users: {}, problems: {}, status: {}, prod: {}, log: {}, cfg: {} };
const DAYCOLS = ['status', 'prod', 'log'];
const DOCCOLS = ['deps', 'machines', 'users', 'problems', 'cfg'];
let ver = 0, session = lsGet('nl-session'), ready = false;
const settings = () => S.cfg.settings || {};

const STOP_REASONS = ['mech', 'elec', 'hydraulic', 'material', 'maint', 'operator', 'quality', 'other'];
const PTYPES = ['mech', 'elec', 'hydraulic', 'software', 'safety', 'quality', 'material', 'other'];
const SEVS = ['low', 'med', 'high', 'crit'];
const PSTAT = ['open', 'progress', 'waiting', 'resolved', 'closed'];
const ROLES = ['admin', 'manager', 'maint', 'operator'];

/* ---------- storage backend: shared DB when available, else this browser ---------- */
const LKEY = 'nurieli-sfpm-v1';
const B = {
  db: null, mode: 'local', loaded: {},
  async init() {
    if (window.FB_CONFIG && !/claude|anthropic|usercontent/.test(location.host)) return FB.init();
    for (let i = 0; i < 20 && !(window.claude && window.claude.use); i++) await sleep(100);
    if (window.claude && window.claude.use) {
      try { this.db = await window.claude.use('db'); } catch { this.db = null; }
    }
    if (this.db) { this.mode = 'db'; return this.subscribe(); }
    this.mode = 'local';
    const raw = lsGet(LKEY);
    if (raw) try { Object.assign(S, JSON.parse(raw)); } catch { }
    ready = true; changed();
  },
  unsubs: [],
  unsubAll() { while (this.unsubs.length) try { this.unsubs.pop()(); } catch { } this.loaded = {}; },
  subscribe() {
    const all = [...DOCCOLS, ...DAYCOLS].filter(c => !(this.mode === 'fb' && c === 'log' && FB.role !== 'admin'));
    if (this.mode === 'fb' && !all.includes('log')) this.loaded.log = true;
    const timer = setTimeout(() => { if (!ready) bootState('slow'); }, 10000);
    /* Firebase only reports "confirmed by the server" when asked for metadata changes; and never wait forever */
    const listen = (ref, next, err) => this.mode === 'fb' ? ref.onSnapshot({ includeMetadataChanges: true }, next, err) : ref.onSnapshot(next, err);
    if (this.mode === 'fb') setTimeout(() => { if (!ready && FB.user) { for (const c of all) this.loaded[c] = true; ready = true; clearTimeout(timer); changed(); } }, 3500);
    const done = () => { if (!ready && all.every(c => this.loaded[c])) { ready = true; clearTimeout(timer); changed(); } };
    for (const c of DOCCOLS) {
      this.unsubs.push(listen(this.db.collection(c), snap => {
        const prev = S[c];
        S[c] = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
        if (!snap.metadata.fromCache) this.loaded[c] = true;
        if (ready && c === 'problems') notifyNew(prev, S[c]);
        done(); if (ready) changed();
      }, err => { this.loaded[c] = true; toast(t('dbErr') + ' (' + err.code + ')', 'bad'); done(); }));
    }
    for (const c of DAYCOLS) {
      if (!all.includes(c)) continue;
      this.unsubs.push(listen(this.db.collection(c).orderBy('date', 'desc').limit(400), snap => {
        const o = {};
        for (const d of snap.docs) { const b = d.data() || {}; const e = {}; for (const [k, v] of Object.entries(b.e || {})) if (v) e[k] = v; o[b.date || d.id] = e; }
        S[c] = o;
        if (!snap.metadata.fromCache) this.loaded[c] = true;
        done(); if (ready) changed();
      }, err => { this.loaded[c] = true; toast(t('dbErr') + ' (' + err.code + ')', 'bad'); done(); }));
    }
  },
  saveLocal() { if (this.mode === 'local' && !lsSet(LKEY, JSON.stringify(S))) toast(t('storageFull'), 'bad'); },
  async put(col, id, obj) {
    S[col][id] = obj; changed();
    if (this.db) await wr(() => this.db.doc(col + '/' + id).set(obj)); else this.saveLocal();
  },
  async del(col, id) {
    delete S[col][id]; changed();
    if (this.db) await wr(() => this.db.doc(col + '/' + id).delete()); else this.saveLocal();
  },
  async putDay(col, date, id, entry) {
    const day = (S[col][date] ??= {});
    if (entry) day[id] = entry; else delete day[id];
    changed();
    if (!this.db) return this.saveLocal();
    const ref = this.db.doc(col + '/' + date);
    if (this.mode === 'fb') return wr(() => ref.set({ date, e: { [id]: entry || null } }, { merge: true }));
    await wr(async () => {
      try { await ref.update({ e: { [id]: entry || null } }); }
      catch (e) { if (e && e.code === 'invalid_argument' && entry) await ref.set({ date, e: { [id]: entry } }); else throw e; }
    });
  },
  async setSettings(patch) { await this.put('cfg', 'settings', { ...settings(), ...patch }); },
  async bulkLoad(data, prog) {
    if (this.mode === 'fb') return FB.loadDemo(data, prog || (() => { }));
    const jobs = [];
    for (const c of ['deps', 'machines', 'users', 'problems']) for (const [id, v] of Object.entries(data[c])) jobs.push([c + '/' + id, v]);
    for (const c of DAYCOLS) for (const [date, e] of Object.entries(data[c])) jobs.push([c + '/' + date, { date, e }]);
    jobs.push(['cfg/settings', data.settings]);
    if (!this.db) {
      for (const c of DOCCOLS.slice(0, 4)) S[c] = data[c];
      for (const c of DAYCOLS) S[c] = data[c];
      S.cfg = { settings: data.settings }; this.saveLocal(); changed(); return;
    }
    let i = 0;
    for (const [p, v] of jobs) { await wr(() => this.db.doc(p).set(v)); prog && prog(++i / jobs.length); }
  },
  async wipe(prog) {
    if (this.mode === 'fb') return FB.wipe(prog);
    if (!this.db) { for (const c of [...DOCCOLS, ...DAYCOLS]) S[c] = {}; lsSet(LKEY, null); changed(); return; }
    const jobs = [];
    for (const c of DOCCOLS) for (const id of Object.keys(S[c])) jobs.push(c + '/' + id);
    for (const c of DAYCOLS) for (const d of Object.keys(S[c])) jobs.push(c + '/' + d);
    let i = 0; for (const p of jobs) { await wr(() => this.db.doc(p).delete()); prog && prog(++i / jobs.length); }
  },
};
async function wr(fn) {
  try { await fn(); }
  catch (e) {
    if (e && e.code === 'unavailable') { await sleep(400 + Math.random() * 600); try { return await fn(); } catch (e2) { e = e2; } }
    const c = e && e.code;
    toast(c === 'invalid_argument' || c === 'permission-denied' ? t('noWrite') : c === 'quota_exceeded' || c === 'resource-exhausted' ? t('quota') : t('saveErr') + (c ? ' (' + c + ')' : ''), 'bad');
    throw e;
  }
}
function notifyNew(prev, next) {
  for (const [id, p] of Object.entries(next)) if (!prev[id] && p.by !== session) {
    const m = S.machines[p.m];
    toast('⚠ ' + t('newProblemAlert', m ? m.code + ' ' + m.name : '', t('sev_' + p.sev)), p.sev === 'crit' || p.sev === 'high' ? 'bad' : '');
    if (['maint', 'admin'].includes(role())) maintAlert(p);
  }
}
/* maintenance: sound + vibration + flashing bar when a new problem arrives (while the app is open) */
let audioCtx = null;
document.addEventListener('pointerdown', () => { try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume && audioCtx.resume(); } catch { } }, { once: false, passive: true });
function maintAlert(p) {
  try { if (audioCtx) { const n = audioCtx.currentTime; [0, .25, .5].forEach((d, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'square'; o.frequency.value = i === 1 ? 660 : 880; g.gain.setValueAtTime(.0001, n + d); g.gain.exponentialRampToValueAtTime(.18, n + d + .02); g.gain.exponentialRampToValueAtTime(.0001, n + d + .2); o.connect(g).connect(audioCtx.destination); o.start(n + d); o.stop(n + d + .22); }); } } catch { }
  try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch { }
  document.body.classList.add('maint-flash'); setTimeout(() => document.body.classList.remove('maint-flash'), 6000);
}

/* ---------- derived ---------- */
let memo = {};
function changed() { ver++; memo = {}; schedule(); }
const depList = () => Object.values(S.deps).filter(d => d.active !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.code || '').localeCompare(b.code || ''));
const depOrder = id => S.deps[id]?.order ?? 99;
const machList = (depId) => Object.values(S.machines).filter(m => m.active !== false && (!depId || m.depId === depId)).sort((a, b) => depOrder(a.depId) - depOrder(b.depId) || (a.code || '').localeCompare(b.code || '', 'en', { numeric: true }));
const depName = id => { const n = S.deps[id]?.name; return (n && (n[lang] || n.en || n.he || n.ar)) || '—'; };
const mLabel = id => { const m = S.machines[id]; return m ? `${m.code} · ${m.name}` : '—'; };
const uName = id => S.users[id]?.name || '—';
function statusMap(date) {
  const k = 'sm' + date; if (memo[k]) return memo[k];
  const o = {}; for (const e of Object.values(S.status[date] || {})) if (e && (!o[e.m] || e.at > o[e.m].at)) o[e.m] = e;
  return memo[k] = o;
}
const stOf = (mid, date) => statusMap(date)[mid]?.s || 'none';
function counts(ms, date) { const sm = statusMap(date); const c = { run: 0, stop: 0, none: 0, total: ms.length }; for (const m of ms) c[sm[m.id]?.s || 'none']++; return c; }
const prodOn = date => Object.values(S.prod[date] || {}).filter(Boolean);
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const isOpenP = p => p.status === 'open' || p.status === 'progress' || p.status === 'waiting';
const openProblems = () => Object.values(S.problems).filter(isOpenP);
/* shifts & assignment */
const nShifts = () => Math.min(3, Math.max(1, +settings().shifts || 2));
const curShift = () => { const n = nShifts(), h = new Date().getHours(); if (n === 3) return h >= 22 || h < 6 ? 3 : h >= 14 ? 2 : 1; if (n === 2) return h >= 15 || h < 4 ? 2 : 1; return 1; };
const shName = n => t('sh_' + n);
const workersOf = mid => Object.values(S.users).filter(u => u.active !== false && u.role === 'operator' && (u.machineIds || []).includes(mid));
const opNames = m => workersOf(m.id).map(u => u.name).join(', ') || m.operator || '—';
/* department icons: a built-in drawing ('b:key') or an uploaded picture (data URL) */
const DEP_ICONS = {
  weld: '<path d="M4 20l7-7M9 11l4 4M13 15l6-6-4-4-6 6"/><path d="M17.5 17.5l1.5 1.5M20 14.5h2M14.5 20v2"/>',
  laser: '<path d="M3 4h7v5H3zM10 6.5h3M13 6.5l6 11"/><path d="M15 20h8M19 17.5l-1 2.5"/>',
  plasma: '<path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3 0-3 0-5 1-8z"/>',
  bend: '<path d="M3 4h18v4H3zM12 8v4M8 12h8l-4 5zM3 20h18"/>',
  paint: '<path d="M4 9h10v5H4zM14 10.5h3M8 14v6h3"/><path d="M19 8v.01M21 10.5v.01M21 13.5v.01M19 16v.01"/>',
  assembly: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  robot: '<path d="M3 21h9M7.5 21v-4M7.5 17l4-7 5 2.5M11.5 10l3-5.5M14.5 4.5h4.5l1 3"/><circle cx="11.5" cy="10" r="1.6"/>',
  cnc: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  saw: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4l2 2M20 12l-2 2M12 20l-2-2M4 12l2-2"/>',
  bench: '<path d="M3 10h18M3 14h18M5 10v9M19 10v9M7 5h10v5H7z"/>',
  pack: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  factory: '<path d="M3 21V10l5 3v-3l5 3V5h6v16zM3 21h18"/>',
};
function depIcon(id, cls) {
  const v = S.deps[id]?.icon; if (!v) return '';
  if (typeof v === 'string' && v.startsWith('data:image/')) return `<span class="dicon ${cls || ''}"><img alt="" src="${esc(v)}"></span>`;
  const k = String(v).replace('b:', '');
  return DEP_ICONS[k] ? `<span class="dicon ${cls || ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DEP_ICONS[k]}</svg></span>` : '';
}
/* product label incl. the machine's extra detail (e.g. height) */
const prodLabel = x => x.var ? `${x.product} · ${x.varL ? x.varL + ' ' : ''}${x.var}` : x.product;
const productsOf = mid => (S.machines[mid]?.products || []).filter(Boolean);

/* ---------- auth & permissions ---------- */
async function hashPin(p) {
  const s = 'nurieli|' + p;
  if (crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return 'x' + h;
}
const me = () => S.users[session];
const role = () => me()?.role;
const isAdmin = () => role() === 'admin';
function canStatus(m, date) {
  const u = me(); if (!u || !m) return false;
  if (u.role === 'admin') return true;
  if (date !== today()) return false;
  if (u.role === 'manager') return m.depId === u.depId;
  return (u.machineIds || []).includes(m.id);
}
function canProd(m) { const u = me(); if (!u || !m) return false; if (u.role === 'admin') return true; if (u.role === 'manager') return m.depId === u.depId; return (u.machineIds || []).includes(m.id); }
function canReport(m) { const u = me(); if (!u || !m) return false; return u.role === 'admin' || m.depId === u.depId || (u.machineIds || []).includes(m.id); }
function canManageProblem(p) { const u = me(); if (!u) return false; return u.role === 'admin' || u.role === 'maint' || (u.role === 'manager' && p.dep === u.depId); }
const canFix = () => ['admin', 'maint'].includes(role());
async function logAct(act, tgt) {
  const id = uid('l'); const d = today();
  try { await B.putDay('log', d, id, { id, at: nowISO(), by: session, act, tgt: String(tgt || '').slice(0, 160) }); } catch { }
}

/* ---------- UI shell ---------- */
const ICON = {
  dashboard: '<path d="M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z"/>',
  machines: '<path d="M4 20V9l5 3V9l5 3V4h6v16H4Zm3-3h2v-2H7v2Zm4 0h2v-2h-2v2Zm4 0h2v-2h-2v2Z"/>',
  problems: '<path d="M1 21h22L12 2 1 21Zm12-3h-2v-2h2v2Zm0-4h-2v-4h2v4Z"/>',
  production: '<path d="M3 3h2v16h16v2H3V3Zm4 10h3v4H7v-4Zm5-4h3v8h-3V9Zm5-4h3v12h-3V5Z"/>',
  reports: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm-1 7V3.5L18.5 9H13ZM8 17h2v-5H8v5Zm3 0h2v-7h-2v7Zm3 0h2v-3h-2v3Z"/>',
  admin: '<path d="M19.4 13a7.8 7.8 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.8 7.8 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5-2.2-1.6ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"/>',
};
ICON.maint = '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>';
ICON.shift = '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 10.4 4.2 2.5-.8 1.3L11 13V6h2v6.4Z"/>';
const ic = n => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICON[n] || ''}</svg>`;
let cur = 'dashboard', viewFresh = true;
const ROUTES = {};
const ROLE_ROUTES = { operator: ['shift', 'problems'], maint: ['maint', 'problems', 'dashboard'], manager: ['dashboard', 'problems', 'maint', 'production', 'reports'], admin: ['dashboard', 'problems', 'maint', 'production', 'reports', 'admin'] };
const allowedRoutes = () => ROLE_ROUTES[role()] || ROLE_ROUTES.operator;
const homeRoute = () => allowedRoutes()[0];
function renderNav() {
  const items = allowedRoutes();
  $('#nav').classList.toggle('few', items.length <= 3);
  $('#nav').innerHTML = items.map(r => `<a href="#${r}" class="${r === cur ? 'on' : ''}" title="${esc(t('nav_' + r))}">${ic(r)}<span>${esc(t('nav_' + r))}</span></a>`).join('');
}
function renderLogo() {
  const lg = settings().logo;
  const custom = typeof lg === 'string' && lg.startsWith('data:image/');
  const src = custom ? lg : 'logo.png', lines = custom ? lg : 'logo-lines.png';
  $$('.logo-slot').forEach(e => { if (e.dataset.src === src) return; e.dataset.src = src; e.classList.add('has'); e.innerHTML = `<img alt="NURIELI" src="${esc(src)}">`; });
  if (renderLogo.k === src) return; renderLogo.k = src;
  $('#wm').innerHTML = `<div class="wm-glow"></div><div class="wm-in"><img alt="" src="${esc(src)}"><div class="wm-shine" style="-webkit-mask-image:url('${esc(lines)}');mask-image:url('${esc(lines)}')"></div></div>`;
}
function renderHeader() {
  const u = me(); if (!u) return;
  $('#userChip').innerHTML = `<i>${esc((u.name || '?').trim().charAt(0).toUpperCase())}</i><span><b>${esc(u.name)}</b><small>${esc(t('role_' + u.role))}</small></span>`;
  $('#bellBtn').hidden = role() === 'operator';
  const al = alerts();
  const n = al.length; $('#bellN').hidden = !n; $('#bellN').textContent = n > 99 ? '99+' : n;
  if (!$('#alertsPop').hidden) $('#alertsPop').innerHTML = alertsHTML(al);
  $('#modeBadge').innerHTML = `<span class="mode ${B.mode !== 'local' ? '' : 'local'}">${esc(t(B.mode !== 'local' ? 'modeDb' : 'modeLocal'))}</span>`;
  renderLogo();
}
function tick() {
  const d = new Date();
  const c = $('#clock'); if (c) c.innerHTML = `<b class="num">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</b>${esc(d.toLocaleDateString(LOC(), { weekday: 'short', day: 'numeric', month: 'short' }))}`;
  if (tick.day && tick.day !== today()) changed();
  tick.day = today();
}

/* ---------- alerts ---------- */
function alerts() {
  if (memo.alerts) return memo.alerts;
  const out = []; const T = today(); const sm = statusMap(T);
  for (const p of openProblems().sort((a, b) => SEVS.indexOf(b.sev) - SEVS.indexOf(a.sev) || b.at.localeCompare(a.at))) {
    if (p.sev === 'crit' || p.sev === 'high') out.push({ k: 'crit', ic: '!', title: `${t('sev_' + p.sev)} · ${mLabel(p.m)}`, sub: `${t('pt_' + p.type)} · ${t('ps_' + p.status)} · ${fmtDT(p.at)}`, act: 'openProblem', id: p.id });
    else if (p.status === 'open' && (Date.now() - new Date(p.at).getTime()) > 864e5) out.push({ k: 'warn', ic: '⏱', title: `${t('alOld')} · ${mLabel(p.m)}`, sub: `${t('pt_' + p.type)} · ${fmtDT(p.at)}`, act: 'openProblem', id: p.id });
  }
  for (const m of machList()) if (sm[m.id]?.s === 'stop') out.push({ k: 'crit', ic: '■', title: `${t('alStopped')} · ${m.code} ${m.name}`, sub: `${depName(m.depId)} · ${t('sr_' + (sm[m.id].reason || 'other'))}`, act: 'openMachine', id: m.id });
  const nu = machList().filter(m => !sm[m.id]);
  if (nu.length) out.push({ k: 'info', ic: '?', title: t('alNotUpdated', nu.length), sub: nu.slice(0, 6).map(m => m.code).join(', ') + (nu.length > 6 ? '…' : ''), act: 'goNone', id: '' });
  return memo.alerts = out;
}
function alertsHTML(al) {
  if (!al.length) return `<div class="empty">${esc(t('noAlerts'))}</div>`;
  return al.map(a => `<div class="al ${a.k}" data-act="${a.act}" data-id="${esc(a.id)}" role="button" tabindex="0"><div class="ic">${esc(a.ic)}</div><div><b>${esc(a.title)}</b><small>${esc(a.sub)}</small></div></div>`).join('');
}

/* ---------- modal / toast / confirm ---------- */
function modal(html, wide) {
  const b = $('#modalBox'); b.className = 'modal-box' + (wide ? ' wide' : ''); b.innerHTML = html; $('#modal').hidden = false; labelStacks(b);
  setTimeout(() => { const f = $('#modalBox [autofocus]'); f && f.focus(); }, 40);
  return b;
}
/* phone tables: each cell shows its column name (cards instead of rows) */
function labelStacks(root) { $$('table.stack', root).forEach(tb => { const hs = [...tb.querySelectorAll('thead th')].map(h => h.textContent.trim()); tb.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (!td.dataset.l && hs[i]) td.dataset.l = hs[i]; })); }); }
function closeModal() { while (mcharts.length) try { mcharts.pop().destroy(); } catch { } $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }
const mhead = (title, sub) => `<div class="mh2"><div><h3>${esc(title)}</h3>${sub ? `<div class="muted" style="font-size:13px">${esc(sub)}</div>` : ''}</div><button class="ibtn" data-close aria-label="close">✕</button></div>`;
function toast(msg, kind) {
  const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 4200);
}
function confirmBox(msg, danger) {
  return new Promise(res => {
    const b = modal(`${mhead(t('confirm'))}<div class="mb"><p style="margin:0">${esc(msg)}</p></div><div class="mf"><button class="btn" data-x="0">${esc(t('cancel'))}</button><button class="btn ${danger ? 'danger' : 'pri'}" data-x="1" autofocus>${esc(t('ok'))}</button></div>`);
    b.onclick = e => { const x = e.target.closest('[data-x]'); if (x) { closeModal(); b.onclick = null; res(x.dataset.x === '1'); } else if (e.target.closest('[data-close]')) { b.onclick = null; res(false); } };
  });
}
const opt = (v, label, sel) => `<option value="${esc(v)}"${String(sel) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
const depOpts = (sel, list, all) => (all ? opt('', t(all), sel) : '') + (list || depList()).map(d => opt(d.id, depName(d.id), sel)).join('');
const machOpts = (sel, list, all) => (all ? opt('', t(all), sel) : '') + list.map(m => opt(m.id, `${m.code} · ${m.name}`, sel)).join('');
const fld = (label, inner, req, cls) => `<label class="fld ${cls || ''}"><span>${esc(label)}${req ? ' <b>*</b>' : ''}</span>${inner}</label>`;
const chipSev = s => `<span class="chip sv-${esc(s)}">${esc(t('sev_' + s))}</span>`;
const chipPs = s => `<span class="chip ps-${esc(s)}">${esc(t('ps_' + s))}</span>`;
const stLabel = s => `<span class="stl ${s}">${s === 'run' ? '● ' : s === 'stop' ? '■ ' : '○ '}${esc(t('st_' + s))}</span>`;

/* ---------- charts ---------- */
const charts = [], mcharts = [];
const C = { blue: '#338ced', orange: '#e76624', aqua: '#00a888', yellow: '#d28e05', violet: '#9887ef', run: '#1fe07a', stop: '#ff3b4e', none: '#6b7486', warn: '#fbb315', serious: '#f18a59', grid: 'rgba(255,255,255,.06)', ink2: '#9aa7ba' };
function killCharts() { while (charts.length) try { charts.pop().destroy(); } catch { } }
function mkChart(id, cfg, arr = charts) {
  const c = document.getElementById(id); if (!c || !window.Chart) return;
  const rtl = lang !== 'en';
  const o = cfg.options ||= {};
  o.responsive = true; o.maintainAspectRatio = false; o.animation = viewFresh ? { duration: 650, easing: 'easeOutQuart' } : false;
  o.plugins ||= {}; o.plugins.legend ||= {}; o.plugins.legend.rtl = rtl; o.plugins.legend.labels = { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2, color: C.ink2, ...(o.plugins.legend.labels || {}) };
  o.plugins.tooltip = { rtl, backgroundColor: 'rgba(10,14,21,.96)', borderColor: 'rgba(90,160,255,.4)', borderWidth: 1, padding: 10, titleColor: '#e8eef7', bodyColor: '#c8d2e0', ...(o.plugins.tooltip || {}) };
  o.interaction ||= { mode: 'index', intersect: false };
  const lt = document.documentElement.dataset.skin !== 'dark', gridC = lt ? 'rgba(16,48,110,.10)' : C.grid, tickC = lt ? '#34476b' : C.ink2;
  o.plugins.legend.labels.color = tickC;
  for (const ax of Object.values(o.scales || {})) { ax.grid = { color: gridC, drawTicks: false, ...(ax.grid || {}) }; ax.border = { display: false }; ax.ticks = { color: tickC, padding: 6, ...(ax.ticks || {}) }; }
  arr.push(new Chart(c, cfg));
}
const barDS = (label, data, color, extra) => ({ label, data, backgroundColor: color, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 34, ...extra });

/* ---------- render loop ---------- */
let rq = 0;
function schedule() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
let introDone = false;
function endIntro() {
  if (introDone) return; introDone = true;
  const b = $('#boot'); b.classList.add('out'); setTimeout(() => { if (ready) b.hidden = true; }, 600);
  render();
}
function render() {
  if (!ready || !introDone) return;
  if (B.mode === 'fb' && !FB.user) { if (!$('#boot').classList.contains('out')) $('#boot').hidden = true; renderLogo(); return showLogin(); }
  const empty = !Object.keys(S.users).length;
  if (!$('#boot').classList.contains('out')) $('#boot').hidden = true; renderLogo();
  if (empty) return showSetup();
  if (!me() || me().active === false) return showLogin();
  $('#login').hidden = true; $('#app').hidden = false;
  renderNav(); renderHeader(); renderView();
  openDeepProblem();
}
/* ---- WhatsApp to maintenance ---- */
function waNumber() {
  let n = String(settings().waMaint || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1); else if (n.startsWith('00')) n = n.slice(2); else if (n.startsWith('0')) n = '972' + n.slice(1);
  return n.length >= 9 ? n : '';
}
function probLink(p) { return location.origin + location.pathname + '?p=' + encodeURIComponent(p.id); }
function waText(p) {
  const m = S.machines[p.m], sv = { low: '🟢', med: '🟡', high: '🟠', crit: '🔴' }[p.sev] || '⚠';
  return [`${sv} *${t('waHead')} #${p.no}*`,
    `🏭 ${t('department')}: ${depName(p.dep)}`,
    `⚙ ${t('machine')}: ${m ? m.code + ' ' + m.name : p.m}`,
    `🔧 ${t('ptype')}: ${t('pt_' + p.type)}`,
    `${sv} ${t('severity')}: ${t('sev_' + p.sev)}`,
    `📝 ${p.desc}`,
    `👷 ${t('reporter')}: ${p.reporter}`,
    `🕒 ${fmtDT(p.at)}`,
    '', `🔗 ${probLink(p)}`].join('\n');
}
function waUrl(p) { const n = waNumber(); return 'https://wa.me/' + n + '?text=' + encodeURIComponent(waText(p)); }
const WA_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1 2.7 11.6 11.6 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
const waBtn = (p, big) => `<a class="btn wa${big ? ' wa-big' : ''}" href="${esc(waUrl(p))}" target="_blank" rel="noopener" data-wa="${esc(p.id)}">${WA_SVG}<span>${esc(t('waSend'))}</span></a>`;
let deepDone = false;
function openDeepProblem() {
  if (deepDone) return; const id = new URLSearchParams(location.search).get('p'); if (!id) { deepDone = true; return; }
  if (!S.problems[id]) return; deepDone = true;
  history.replaceState(null, '', location.pathname + location.hash);
  if (allowedRoutes().includes('maint') && cur !== 'maint' && cur !== 'problems') location.hash = 'maint';
  setTimeout(() => openProblem(id), 150);
}
function renderView() {
  const v = $('#view');
  if (!ROUTES[cur] || !allowedRoutes().includes(cur)) cur = homeRoute();
  const y = window.scrollY;
  killCharts();
  const ae = document.activeElement; const keepId = ae && v.contains(ae) && ae.id;
  v.innerHTML = ROUTES[cur].html();
  ROUTES[cur].after && ROUTES[cur].after();
  labelStacks(v);
  if (!viewFresh) { window.scrollTo(0, y); if (keepId) { const e = document.getElementById(keepId); if (e) { e.focus(); if (e.setSelectionRange && e.type === 'search') e.setSelectionRange(e.value.length, e.value.length); } } }
  else v.style.animation = 'none', v.offsetHeight, v.style.animation = '';
  viewFresh = false;
}
function route() {
  let r = location.hash.slice(1);
  if (me() && (!ROUTES[r] || !allowedRoutes().includes(r))) r = homeRoute();
  if (!ROUTES[r]) r = 'dashboard';
  if (me() && location.hash && location.hash.slice(1) !== r) { location.replace('#' + r); }
  if (r !== cur) { if (r === 'admin') UI.adm.tab = null; cur = r; viewFresh = true; window.scrollTo(0, 0); }
  if (ready && me()) { renderNav(); renderView(); }
}

/* ---------- boot / login / setup ---------- */
function bootState(k) {
  if (k === 'slow') {
    $('#boot .boot-t').innerHTML = `${esc(t('dbSlow'))}<br><br><button class="btn" id="goLocal">${esc(t('useLocal'))}</button>`;
    $('#goLocal').onclick = () => { B.db = null; B.mode = 'local'; const raw = lsGet(LKEY); if (raw) try { Object.assign(S, JSON.parse(raw)); } catch { } ready = true; changed(); };
  }
}
const langBtns = () => `<div class="langs seg">${['he', 'ar', 'en'].map(l => `<button type="button" class="${l === lang ? 'on' : ''}" data-act="setLang" data-id="${l}">${{ he: 'עברית', ar: 'العربية', en: 'English' }[l]}</button>`).join('')}</div>`;
/* the owner signs in with the password alone (username left empty). Only its hash is kept here. */
const OWNER_HASH = '80919c4eec50866a0f9246eab826bb69277c60e6ce9e1e4f7b3bd75d6d5ef164';
async function ownerLogin(h) {
  const own = Object.values(S.users).find(x => x.owner && x.active !== false);
  if (own) return own.pin === h ? own : null;
  if (h !== OWNER_HASH) return null;
  const rec = { id: 'u-owner', name: t('ownerName'), username: 'owner', role: 'admin', owner: true, depId: null, machineIds: [], pin: h, active: true };
  try { await B.put('users', rec.id, rec); } catch { }
  return rec;
}
function showLogin() {
  $('#app').hidden = true; const L = $('#login'); L.hidden = false;
  const demo = ['admin', 'samer', 'sami'].map(n => Object.values(S.users).find(u => u.username === n)).filter(Boolean);
  const showDemo = settings().demo && demo.length;
  L.innerHTML = `<div class="lg gl">${langBtns()}<div class="logo-slot big"></div>
  <form id="lf" autocomplete="on">${fld(t('username'), `<input class="in" id="lu" name="username" autocomplete="username" dir="ltr" placeholder="${esc(t('ownerHint'))}">`)}
  ${fld(t('pin'), `<input class="in" id="lp" type="password" inputmode="numeric" autocomplete="current-password" required autofocus dir="ltr">`)}
  <div id="lerr" class="muted" style="color:#ff8a95;min-height:20px"></div><button class="btn pri" type="submit">${esc(t('signIn'))}</button></form>
  ${showDemo ? `<div class="demo">${esc(t('demoAccounts'))}${demo.map(u => `<button type="button" data-act="demoLogin" data-id="${esc(u.username)}"><span>${esc(u.name)} · ${esc(t('role_' + u.role))}</span><code>${esc(u.username)} / ${u.role === 'admin' ? '1234' : u.role === 'manager' ? '1111' : '2222'}</code></button>`).join('')}</div>` : ''}</div>`;
  renderLogo(); applyLang();
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const un = $('#lu').value.trim().toLowerCase(), h = await hashPin($('#lp').value.trim());
    if (B.mode === 'fb') { const btn = $('#lf button[type=submit]'); btn.disabled = true; $('#lerr').textContent = ''; btn.textContent = t('signingIn'); const ok = await FB.login(un, $('#lp').value.trim(), h); if (!ok) { btn.disabled = false; btn.textContent = t('signIn'); $('#lerr').textContent = t('badLogin'); $('#lp').classList.add('err'); } return; }
    let u = un ? Object.values(S.users).find(x => (x.username || '').toLowerCase() === un && x.active !== false) : await ownerLogin(h);
    if (!u || u.pin !== h) { $('#lerr').textContent = t('badLogin'); $('#lp').classList.add('err'); return; }
    session = u.id; lsSet('nl-session', u.id); viewFresh = true; logAct('login', u.username);
    cur = homeRoute(); location.hash = cur; render();
  };
}
function showSetup() {
  $('#app').hidden = true; const L = $('#login'); L.hidden = false;
  L.innerHTML = `<div class="setup gl">${langBtns()}<div class="logo-slot big"></div>
  <p>${esc(t('setupIntro'))}</p>
  <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px"><button class="btn pri" data-act="loadDemo">${esc(t('loadDemo'))}</button>
  <details style="text-align:start;margin-top:6px"><summary style="cursor:pointer;color:var(--ink2)">${esc(t('startEmpty'))}</summary>
  <form id="sf" style="display:grid;gap:10px;margin-top:12px">${fld(t('fullName'), '<input class="in" id="sn" required>')}${fld(t('username'), '<input class="in" id="su" required dir="ltr">')}${fld(t('pin'), '<input class="in" id="sp" type="password" inputmode="numeric" minlength="4" required dir="ltr">')}<button class="btn" type="submit">${esc(t('createAdmin'))}</button></form></details></div>
  <div class="prog" id="sprog" hidden><i style="width:0"></i></div><div class="note">${esc(t(B.mode !== 'local' ? 'modeDbNote' : 'modeLocalNote'))}</div></div>`;
  renderLogo(); applyLang();
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    const id = uid('u-');
    await B.put('users', id, { id, name: $('#sn').value.trim(), username: $('#su').value.trim().toLowerCase(), role: 'admin', depId: null, machineIds: [], pin: await hashPin($('#sp').value.trim()), active: true });
    await B.setSettings({ factory: 'NURIELI', shiftH: 9, shifts: 2, logo: '', demo: false });
    session = id; lsSet('nl-session', id); location.hash = 'admin'; cur = 'admin'; UI.adm.tab = 'deps'; viewFresh = true; render();
  };
}
async function loadDemo() {
  const pr = $('#sprog'); if (pr) pr.hidden = false;
  $$('#login button').forEach(b => b.disabled = true);
  const data = await NDemo.build(hashPin);
  data.settings.demo = true;
  await B.bulkLoad(data, f => { if (pr) pr.firstElementChild.style.width = Math.round(f * 100) + '%'; });
  session = null; lsSet('nl-session', null); toast(t('demoLoaded'), 'ok'); changed();
}
