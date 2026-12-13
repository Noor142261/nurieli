'use strict';
/* ============ Events & boot ============ */
const ACT = {
  setLang: d => { lang = d.id; lsSet('nl-lang', lang); applyLang(); viewFresh = true; memo = {}; render(); },
  opShiftHome: () => go('shift'),
  setSkin: d => { const k = d.id; document.documentElement.dataset.skin = k; lsSet('nl-skin', k); const m = $('meta[name=theme-color]'); if (m) m.content = k === 'light' ? '#ffffff' : '#05070b'; hidePops(); viewFresh = true; render(); },
  andonToday: () => { UI.andon.date = today(); renderView(); },
  fullscreen: () => { try { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()).catch(() => toast(t('noFullscreen'), 'bad')); } catch { toast(t('noFullscreen'), 'bad'); } },
  demoLogin: d => { $('#lu').value = d.id; const u = Object.values(S.users).find(x => x.username === d.id); $('#lp').value = u?.role === 'admin' ? '1234' : u?.role === 'manager' ? '1111' : '2222'; $('#lf').requestSubmit(); $('#lp').focus(); },
  loadDemo: () => loadDemo(),
  openProblem: d => { hidePops(); openProblem(d.id); },
  openMachine: d => { hidePops(); openMachine(d.id); },
  goNone: () => { hidePops(); UI.andon.date = today(); go('dashboard'); },
  goRun: () => { UI.andon.date = today(); go('dashboard'); },
  goStop: () => { UI.andon.date = today(); go('dashboard'); },
  goMach: () => go('dashboard'),
  goProd: () => { UI.prod.date = today(); go('production'); },
  goProb: () => { UI.prob.view = 'open'; go('problems'); },
  newProblem: d => problemForm(d.id),
  statusForm: d => statusForm(d.id),
  openDep: d => { const f = () => { const el = d.id && document.getElementById('ad-' + d.id); el ? el.scrollIntoView({ behavior: 'smooth', block: 'start' }) : window.scrollTo(0, 0); }; if (cur !== 'dashboard') { go('dashboard'); setTimeout(f, 120); } else f(); },
  machToday: () => { UI.mach.date = today(); renderView(); },
  machF: d => { UI.mach.f = d.id; renderView(); },
  newProd: d => prodForm(d.id),
  editProd: d => prodForm(null, d.id),
  delProd: async d => { const x = S.prod[UI.prod.date]?.[d.id]; if (!x || !(await confirmBox(t('confirmDel')))) return; try { await B.putDay('prod', x.date, x.id, null); toast(t('deleted'), 'ok'); logAct('prodDel', `${S.machines[x.m]?.code || ''} · ${x.product} ×${x.qty} · ${x.date}`); } catch { } },
  prodDep: d => { UI.prod.dep = d.id; renderView(); },
  repPer: d => { UI.rep.per = d.id; viewFresh = true; renderView(); },
  expXlsx: () => expXlsx(),
  expPdf: () => expPdf(),
  admTab: d => { UI.adm.q = ''; UI.adm.tab = d.id; viewFresh = true; renderView(); },
  depForm: d => depForm(d.id),
  machForm: d => machForm(d.id, d.dep),
  userForm: d => userForm(d.id, d.dep),
  admGrp: d => { UI.adm.open[d.id] = !UI.adm.open[d.id]; renderView(); },
  admAll: d => { const on = d.id === '1'; UI.adm.open = {}; if (on) for (const x of depList()) { UI.adm.open['m:' + x.id] = 1; UI.adm.open['u:' + x.id] = 1; } if (on) UI.adm.open['u:staff'] = UI.adm.open['u:loose'] = UI.adm.open['m:none'] = 1; renderView(); },
  delDep: async d => { if (machList(d.id).length || Object.values(S.machines).some(m => m.depId === d.id)) return toast(t('depHasMach'), 'bad'); if (!(await confirmBox(t('confirmDel') + ' ' + depName(d.id), true))) return; const n = depName(d.id); try { await B.del('deps', d.id); toast(t('deleted'), 'ok'); logAct('depDel', n); } catch { } },
  delMach: async d => { const m = S.machines[d.id]; if (!m || !(await confirmBox(t('confirmDelMach', m.code + ' ' + m.name), true))) return; try { await B.del('machines', m.id); toast(t('deleted'), 'ok'); logAct('machDel', m.code + ' ' + m.name); } catch { } },
  delUser: async d => { const u = S.users[d.id]; if (!u || u.id === session || u.owner || !(await confirmBox(t('confirmDel') + ' ' + u.name, true))) return; try { if (B.mode === 'fb') await FB.deleteUser(u); else await B.del('users', u.id); toast(t('deleted'), 'ok'); logAct('userDel', u.username); } catch { } },
  delProblem: async d => { const p = S.problems[d.id]; if (!p) return; closeModal(); if (!(await confirmBox(t('confirmDel') + ' #' + p.no, true))) return; try { await B.del('problems', p.id); toast(t('deleted'), 'ok'); logAct('problemDel', '#' + p.no); } catch { } },
  rmLogo: async () => { await B.setSettings({ logo: '' }); logAct('settings', 'logo removed'); },
  backup: async () => { const blob = new Blob([JSON.stringify({ exported: nowISO(), ...S }, null, 1)], { type: 'application/json' }); await saveFile(`NURIELI_backup_${today()}.json`, blob); logAct('backup', ''); },
  wipe: async () => { if (!(await confirmBox(t('wipeConfirm'), true))) return; const pr = $('#wprog'); if (pr) pr.hidden = false; try { await B.wipe(f => { if (pr) pr.firstElementChild.style.width = Math.round(f * 100) + '%'; }); if (B.mode !== 'fb') { session = null; lsSet('nl-session', null); } toast(t('deleted'), 'ok'); } catch { } },
  loadDemoAdmin: async () => { if (!(await confirmBox(t('demoConfirm')))) return; const pr = $('#wprog'); if (pr) pr.hidden = false; $$('[data-act=loadDemoAdmin],[data-act=wipe]').forEach(b => b.disabled = true); try { const data = await NDemo.build(hashPin); await B.bulkLoad(data, f => { if (pr) pr.firstElementChild.style.width = Math.round(f * 100) + '%'; }); toast(t('demoLoadedAdmin'), 'ok'); logAct('demo', ''); } catch (e) { toast(t('saveErr'), 'bad'); } if (pr) pr.hidden = true; $$('[data-act=loadDemoAdmin],[data-act=wipe]').forEach(b => b.disabled = false); },
  logout: async () => { await logAct('logout', me()?.username); hidePops(); if (B.mode === 'fb') return FB.logout(); session = null; lsSet('nl-session', null); render(); },
};
const CH = {
  dashF: (v, el) => { UI.dash[el.dataset.k] = v; if (el.dataset.k === 'dep') UI.dash.m = ''; renderView(); },
  andonDate: v => { if (v) { UI.andon.date = v > today() ? today() : v; viewFresh = true; renderView(); } },
  machDate: v => { if (v) { UI.mach.date = v > today() ? today() : v; renderView(); } },
  prodDate: v => { if (v) { UI.prod.date = v; renderView(); } },
  prodDep: v => { UI.prod.dep = v; renderView(); },
  repF: (v, el) => { if (!v) return; UI.rep[el.dataset.k] = v; renderView(); },
};
const IN = {
  admQ: v => { UI.adm.q = v; clearTimeout(IN.t); IN.t = setTimeout(renderView, 200); },
  logQ: v => { UI.adm.logQ = v; clearTimeout(IN.t); IN.t = setTimeout(renderView, 180); },
};
Object.assign(ACT, OP_ACT, M_ACT); Object.assign(CH, OP_CH, M_CH); Object.assign(IN, OP_IN);
function go(r) { if (location.hash === '#' + r) { viewFresh = true; renderView(); } else location.hash = r; }
function hidePops() { $('#alertsPop').hidden = true; $('#userPop').hidden = true; }

document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { closeModal(); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a.dataset, a, e); return; }
  if (e.target.closest('#bellBtn')) { const p = $('#alertsPop'); $('#userPop').hidden = true; p.hidden = !p.hidden; if (!p.hidden) p.innerHTML = `<div style="padding:4px 6px 10px;font-weight:700">${esc(t('alerts'))}</div>` + alertsHTML(alerts()); return; }
  if (e.target.closest('#userChip')) { const p = $('#userPop'); $('#alertsPop').hidden = true; p.hidden = !p.hidden; const u = me(); if (!p.hidden && u) p.innerHTML = `<div style="padding:6px"><b>${esc(u.name)}</b><div class="muted" style="font-size:12.5px">${esc(t('role_' + u.role))}${u.depId ? ' · ' + esc(depName(u.depId)) : ''}</div></div><div class="seg" style="width:100%;margin-top:8px;display:flex">${['duo', 'light', 'dark'].map(k => `<button style="flex:1" class="${document.documentElement.dataset.skin === k ? 'on' : ''}" data-act="setSkin" data-id="${k}">${esc(t('skin_' + k))}</button>`).join('')}</div><button class="btn" style="width:100%;margin-top:8px" data-act="logout">${esc(t('logout'))}</button>`; return; }
  if (!e.target.closest('.alerts-pop,.user-pop')) hidePops();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(); hidePops(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && CH[el.dataset.ch]) CH[el.dataset.ch](el.value, el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && IN[el.dataset.in]) IN[el.dataset.in](el.value, el, e); });
$('#langSel').addEventListener('change', e => ACT.setLang({ id: e.target.value }));
window.addEventListener('hashchange', route);

/* boot */
(function boot() {
  if (window.Chart) { Chart.defaults.color = '#9aa7ba'; Chart.defaults.borderColor = 'rgba(255,255,255,.06)'; Chart.defaults.font.size = 12; }
  applyLang();
  const h = location.hash.slice(1); if (ROUTES[h]) cur = h;
  tick(); setInterval(tick, 1000);
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(endIntro, reduce ? 200 : 4300);
  $('#boot').addEventListener('click', () => { if (ready) endIntro(); });
  B.init();
  /* installable app on phones (works on the app's own site; ignored inside Claude) */
  try { if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|anthropic/.test(location.host)) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch { }
})();
