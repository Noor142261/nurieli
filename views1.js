'use strict';
/* ============ Dashboard · Machines status ============ */
const UI = {
  dash: { dep: '', m: '', sev: '', from: '', to: '' },
  mach: { dep: null, date: null, f: 'all' },
  prob: { tab: 'active', dep: '', m: '', sev: '', type: '', from: '', to: '', q: '' },
  prod: { date: null, dep: '' },
  rep: { per: 'week', anchor: null, from: '', to: '' },
  adm: { tab: null, logQ: '', q: '', open: {} },
};

const shiftSplit = list => nShifts() < 2 ? esc(t('kQtySub')) : [...Array(nShifts())].map((_, i) => `${esc(shName(i + 1))}: <span class="num">${fmtN(sum(list.filter(x => (x.sh || 1) === i + 1), x => x.qty))}</span>`).join(' · ');
const ph = (title, kicker, sub, tools) => `<div class="ph"><div><h1><small>${esc(kicker)}</small>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="tools">${tools || ''}</div></div>`;
const kpi = (cls, label, val, sub, dot, act) => `<div class="kpi gl ${cls}" ${act ? `data-act="${act}" role="button" tabindex="0" style="cursor:pointer"` : ''}><div class="k-t">${dot ? `<i class="dot ${dot}"></i>` : ''}${esc(label)}</div><div class="k-v num">${val}</div>${sub ? `<div class="k-s">${sub}</div>` : ''}</div>`;
function gauge(p) {
  const r = 36, c = 2 * Math.PI * r, col = p >= 85 ? C.run : p >= 65 ? C.warn : C.stop;
  return `<div class="gauge"><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(c * p / 100).toFixed(1)} ${c.toFixed(1)}" style="filter:drop-shadow(0 0 6px ${col})"/></svg><b class="num">${Math.round(p)}%</b></div>`;
}

/* ---- Problems table (shared) ---- */
function filterProblems(f, base) {
  return (base || Object.values(S.problems)).filter(p =>
    (!f.dep || p.dep === f.dep) && (!f.m || p.m === f.m) && (!f.sev || p.sev === f.sev) && (!f.type || p.type === f.type) &&
    (!f.from || p.at.slice(0, 10) >= f.from) && (!f.to || p.at.slice(0, 10) <= f.to) &&
    (!f.q || [p.desc, p.reporter, p.assignee, p.no, mLabel(p.m)].join(' ').toLowerCase().includes(f.q.toLowerCase()))
  ).sort((a, b) => b.at.localeCompare(a.at));
}
function probTable(list) {
  if (!list.length) return `<div class="empty">${esc(t('noProblems'))}</div>`;
  return `<div class="tbl-w"><table class="stack"><thead><tr><th>#</th><th>${esc(t('dateTime'))}</th><th>${esc(t('machine'))}</th><th>${esc(t('department'))}</th><th>${esc(t('ptype'))}</th><th>${esc(t('severity'))}</th><th>${esc(t('status'))}</th><th>${esc(t('assignee'))}</th></tr></thead><tbody>${list.map(p =>
    `<tr class="cl" data-act="openProblem" data-id="${esc(p.id)}"><td class="num">${esc(p.no)}</td><td class="num" style="white-space:nowrap">${esc(fmtDT(p.at))}</td><td>${esc(mLabel(p.m))}</td><td>${esc(depName(p.dep))}</td><td>${esc(t('pt_' + p.type))}</td><td>${chipSev(p.sev)}</td><td>${chipPs(p.status)}</td><td>${esc(p.assignee || '—')}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---- Machines status ---- */
ROUTES.machines = {
  html() {
    const u = UI.mach; u.date ||= today();
    const date = u.date, isT = date === today();
    const dateCtl = `<label class="fld" style="min-width:170px"><span>${esc(t('viewDate'))}</span><input type="date" class="in" data-ch="machDate" value="${esc(date)}" max="${today()}"></label>${isT ? '' : `<button class="btn" data-act="machToday">${esc(t('backToday'))}</button>`}<button class="btn pri" data-act="statusForm" style="align-self:flex-end">${esc(t('dailyUpdate'))}</button>`;
    const hist = isT ? '' : `<div class="pn gl" style="margin-bottom:14px;border-color:rgba(251,179,21,.4)">⏱ ${esc(t('histMode', fmtDL(date)))}</div>`;
    if (!u.dep) {
      const deps = depList();
      return ph(t('machTitle'), 'MACHINES STATUS', esc(t('machSub')), dateCtl) + hist +
        `<div class="dcards">${deps.map(d => { const dm = machList(d.id), c = counts(dm, date), r = c.total ? c.run / c.total * 100 : 0;
          return `<button class="dcard gl" data-act="openDep" data-id="${esc(d.id)}"><h3>${esc(depName(d.id))}</h3><div class="meta"><span class="num">${esc(d.code || '')}</span> · ${dm.length} ${esc(t('machinesW'))}</div><div class="cnts"><div class="cnt run"><b>${c.run}</b><small>${esc(t('st_run'))}</small></div><div class="cnt stop"><b>${c.stop}</b><small>${esc(t('st_stop'))}</small></div><div class="cnt none"><b>${c.none}</b><small>${esc(t('st_none'))}</small></div></div><div class="sbar"><i class="run" style="width:${c.total ? c.run / c.total * 100 : 0}%"></i><i class="stop" style="width:${c.total ? c.stop / c.total * 100 : 0}%"></i><i class="none" style="width:${c.total ? c.none / c.total * 100 : 0}%"></i></div><div class="rd"><span>${esc(t('readiness'))}</span><b class="num">${Math.round(r)}%</b></div></button>`; }).join('')}
        <button class="dcard gl" data-act="openDep" data-id="*" style="display:grid;place-items:center;min-height:200px"><div style="text-align:center"><h3>${esc(t('allMachines'))}</h3><div class="meta">${machList().length} ${esc(t('machinesW'))}</div></div></button></div>` + (deps.length ? '' : `<div class="empty">${esc(t('noDeps'))}</div>`);
    }
    const all = u.dep === '*', ms = machList(all ? null : u.dep), sm = statusMap(date), c = counts(ms, date);
    const shown = ms.filter(m => u.f === 'all' || (sm[m.id]?.s || 'none') === u.f);
    const seg = ['all', 'run', 'stop', 'none'].map(k => `<button class="${u.f === k ? 'on' : ''}" data-act="machF" data-id="${k}">${esc(k === 'all' ? t('all') : t('st_' + k))} <span class="num">${k === 'all' ? c.total : c[k]}</span></button>`).join('');
    return ph(all ? t('allMachines') : depName(u.dep), 'MACHINES STATUS', '', `<button class="btn" data-act="openDep" data-id="">← ${esc(t('allDeps'))}</button>` + dateCtl) + hist +
      `<div style="margin-bottom:14px"><div class="seg">${seg}</div></div>
      <div class="mcards">${shown.map(m => { const e = sm[m.id], s = e?.s || 'none';
        return `<button class="mc ${s}" data-act="openMachine" data-id="${esc(m.id)}"><div class="mh"><div><div class="code">${esc(m.code)}</div><h4>${esc(m.name)}</h4></div><i class="lamp ${s}"></i></div>
        <dl><dt>${esc(t('department'))}</dt><dd>${esc(depName(m.depId))}</dd><dt>${esc(t('operator'))}</dt><dd>${esc(e?.op || opNames(m))}</dd><dt>${esc(t('lastUpdate'))}</dt><dd><span class="num">${e ? esc(fmtT(e.at)) : '—'}</span>${e && nShifts() > 1 ? ' · ' + esc(shName(e.sh || 1)) : ''}</dd></dl>
        ${stLabel(s)}${s === 'stop' ? `<div class="rsn">${esc(t('sr_' + (e.reason || 'other')))}${e.notes ? ' — ' + esc(e.notes) : ''}</div>` : ''}</button>`; }).join('') || `<div class="empty">${esc(t('noMachines'))}</div>`}</div>`;
  },
};

function machineHistory(mid, days) {
  const T = today(), out = [];
  for (let i = days - 1; i >= 0; i--) { const d = addDays(T, -i); out.push({ d, e: statusMap(d)[mid] }); }
  return out;
}
function statusForm(mid) {
  const u = me(); const mine = machList().filter(m => canStatus(m, today()) || isAdmin());
  if (!mine.length) return toast(t('noPerm'), 'bad');
  let m = S.machines[mid] && mine.includes(S.machines[mid]) ? S.machines[mid] : null;
  const dep0 = m ? m.depId : (u.depId || mine[0].depId);
  const date0 = isAdmin() && cur === 'dashboard' && UI.andon.date ? UI.andon.date : today();
  const depsAllowed = depList().filter(d => mine.some(x => x.depId === d.id));
  const b = modal(`${mhead(t('dailyUpdate'), t('dailyUpdateSub'))}<form id="sfm"><div class="mb"><div class="grid2">
    ${fld(t('date'), `<input type="date" class="in" name="date" value="${esc(date0)}" max="${today()}" ${isAdmin() ? '' : 'readonly'} required>`, 1)}
    ${fld(t('department'), `<select class="in" name="dep" required>${depOpts(dep0, depsAllowed)}</select>`, 1)}
    ${fld(t('machine'), `<select class="in" name="m" required></select>`, 1)}
    ${fld(t('operator'), `<input class="in" name="op" required>`, 1)}
    ${nShifts() > 1 ? fld(t('shift'), `<select class="in" name="sh">${[...Array(nShifts())].map((_, i) => opt(i + 1, shName(i + 1), curShift())).join('')}</select>`, 1) : ''}
    <div class="full">${fld(t('status'), `<div class="stpick"><label class="run"><input type="radio" name="s" value="run" required><i class="lamp run"></i>${esc(t('st_run'))}</label><label class="stop"><input type="radio" name="s" value="stop"><i class="lamp stop"></i>${esc(t('st_stop'))}</label></div>`, 1)}</div>
    <div class="full grid2" id="stopBox" hidden>${fld(t('stopReason'), `<select class="in" name="reason"><option value="">—</option>${STOP_REASONS.map(r => opt(r, t('sr_' + r))).join('')}</select>`, 1)}${fld(t('downH'), `<input type="number" class="in" name="downH" min="0" max="24" step="0.5" value="${esc(settings().shiftH || 9)}">`)}</div>
    <div class="full">${fld(t('notes'), `<textarea class="in" name="notes" maxlength="500"></textarea>`)}</div>
  </div></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`);
  const F = $('#sfm', b);
  const fillM = (sel) => {
    const list = mine.filter(x => x.depId === F.dep.value);
    F.m.innerHTML = machOpts(sel || list[0]?.id, list);
    const mm = S.machines[F.m.value]; const cur0 = mm && statusMap(F.date.value)[mm.id];
    F.op.value = role() === 'operator' ? u.name : (cur0?.op || (mm ? workersOf(mm.id).map(w => w.name).join(', ') || mm.operator || '' : ''));
  };
  fillM(m?.id);
  F.dep.onchange = () => fillM(); F.m.onchange = () => fillM(F.m.value);
  F.onchange = e => { if (e.target.name === 's') { const st = F.s.value === 'stop'; $('#stopBox', b).hidden = !st; F.reason.required = st; } };
  F.onsubmit = async e => {
    e.preventDefault();
    const mm = S.machines[F.m.value]; if (!mm) return;
    if (!canStatus(mm, F.date.value)) return toast(t('noPerm'), 'bad');
    const s = F.s.value; if (s === 'stop' && !F.reason.value) { F.reason.classList.add('err'); return toast(t('reasonReq'), 'bad'); }
    const id = mm.id + '_' + Date.now().toString(36);
    const entry = { id, m: mm.id, dep: mm.depId, sh: F.sh ? +F.sh.value : 1, s, reason: s === 'stop' ? F.reason.value : '', downH: s === 'stop' ? Math.min(24, Math.max(0, +F.downH.value || 0)) : 0, op: F.op.value.trim(), notes: F.notes.value.trim(), by: session, at: F.date.value === today() ? nowISO() : F.date.value + 'T' + nowISO().slice(11) };
    closeModal();
    try { await B.putDay('status', F.date.value, id, entry); toast(t('saved'), 'ok'); logAct('status', `${mm.code} → ${s}${entry.reason ? ' (' + entry.reason + ')' : ''} · ${F.date.value}`); } catch { }
  };
}
