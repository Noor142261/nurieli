'use strict';
/* ============ Problems (open list + report) · Maintenance board ============ */
UI.prob = { view: 'open', from: '', to: '', dep: '' };
UI.mt = { col: 'open' };

/* time since: "5 min", "2 h 10 min", "3 days" */
function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return t('agoM', m);
  if (m < 1440) return t('agoH', Math.floor(m / 60), m % 60);
  return t('agoD', Math.floor(m / 1440));
}
const minsSince = iso => (Date.now() - new Date(iso).getTime()) / 60000;
const durTxt = mins => mins < 60 ? t('durM', Math.round(mins)) : t('durH', (mins / 60).toFixed(1));
function slaClass(p) { if (!isOpenP(p)) return ''; const m = minsSince(p.at); return m > 120 ? 'sla-crit' : m > 30 ? 'sla-warn' : ''; }
function tickTimers() { $$('[data-since]').forEach(e => { e.textContent = '⏱ ' + ago(e.dataset.since); const c = e.closest('.pcard'); if (c && c.dataset.open === '1') { const m = minsSince(e.dataset.since); c.classList.toggle('sla-warn', m > 30 && m <= 120); c.classList.toggle('sla-crit', m > 120); } }); }
setInterval(tickTimers, 20000);

function stageLine(p) {
  if (p.status === 'open') return `<span class="stg s-open">● ${esc(t('stgOpen'))}</span>`;
  if (p.status === 'progress') return `<span class="stg s-prog">🔧 ${esc(t('stgProg', p.assignee || '—'))} · ${esc(ago(p.acceptedAt || p.at))}</span>`;
  if (p.status === 'waiting') return `<span class="stg s-wait">⏳ ${esc(t('stgWait'))}: ${esc(p.waitFor || '—')}</span>`;
  if (p.status === 'resolved') return `<span class="stg s-done">✓ ${esc(t('stgDone', p.fixedBy || p.assignee || '—'))}${p.resolvedAt ? ' · ' + esc(ago(p.resolvedAt)) : ''}</span>`;
  return `<span class="stg s-closed">${esc(t('ps_closed'))}</span>`;
}
function canClose(p) { const u = me(); return !!u && p.status === 'resolved' && (u.role === 'admin' || (u.role === 'manager' && u.depId === p.dep)); }
function problemButtons(p) {
  const b = [];
  if (canFix()) {
    if (p.status === 'open') b.push(`<button class="btn sm pri" data-act="mAccept" data-id="${esc(p.id)}">✋ ${esc(t('mAccept'))}</button>`);
    if (p.status === 'progress') b.push(`<button class="btn sm" data-act="mWait" data-id="${esc(p.id)}">⏳ ${esc(t('mWait'))}</button>`);
    if (p.status === 'waiting') b.push(`<button class="btn sm" data-act="mResume" data-id="${esc(p.id)}">🔧 ${esc(t('mResume'))}</button>`);
    if (p.status === 'progress' || p.status === 'waiting') b.push(`<button class="btn sm pri ok" data-act="mFix" data-id="${esc(p.id)}">✓ ${esc(t('mFix'))}</button>`);
  }
  if (canClose(p)) b.push(`<button class="btn sm" data-act="mClose" data-id="${esc(p.id)}">✔ ${esc(t('mClose'))}</button>`);
  return b.length ? `<div class="pc-btns">${b.join('')}</div>` : '';
}
function pcard(p, withBtns) {
  const m = S.machines[p.m], img = typeof p.img === 'string' && p.img.startsWith('data:image/');
  return `<div class="pcard sev-${esc(p.sev)} ${slaClass(p)}" data-open="${isOpenP(p) ? 1 : 0}" data-act="openProblem" data-id="${esc(p.id)}" role="button" tabindex="0">
    <div class="pc-top">${depIcon(p.dep, 'sm')}<b><bdi class="num">${esc(m?.code || '')}</bdi> ${esc(m?.name || '—')}</b>${chipSev(p.sev)}</div>
    <div class="pc-sub">${esc(t('pt_' + p.type))} · <span class="num">#${esc(p.no)}</span> · ${esc(depName(p.dep))}</div>
    <div class="pc-mid">${img ? `<img class="pc-img" alt="" src="${esc(p.img)}">` : ''}<p class="pc-desc">${esc(p.desc)}</p></div>
    <div class="pc-meta"><span>👤 ${esc(p.reporter || '—')}</span>${isOpenP(p) ? `<span class="ptm num" data-since="${esc(p.at)}">⏱ ${esc(ago(p.at))}</span>` : `<span class="num muted">${esc(fmtDT(p.at))}</span>`}</div>
    <div class="pc-stage">${stageLine(p)}</div>${withBtns ? problemButtons(p) : ''}</div>`;
}
const sevRank = p => SEVS.indexOf(p.sev);
const sortOpen = list => list.sort((a, b) => sevRank(b) - sevRank(a) || a.at.localeCompare(b.at));

/* ---- Problems page ---- */
ROUTES.problems = {
  html() {
    const u = UI.prob, open = sortOpen(openProblems());
    const canNew = machList().some(canReport);
    const seg = `<div class="seg big">${['open', 'report'].map(k => `<button class="${u.view === k ? 'on' : ''}" data-act="probView" data-id="${k}">${esc(t(k === 'open' ? 'openProblemsN2' : 'probReport', open.length))}</button>`).join('')}</div>`;
    const head = ph(t('probTitle'), 'PROBLEMS', esc(t('probSub')), `${seg}${canNew ? `<button class="btn pri" data-act="newProblem">＋ ${esc(t('newProblem'))}</button>` : ''}`);
    if (u.view === 'report') {
      const T = today(), d = pd(T);
      u.from ||= dstr(new Date(d.getFullYear(), d.getMonth(), 1)); u.to ||= T;
      const list = probRange(u.from, u.to, u.dep);
      const cnt = s => list.filter(p => p.status === s).length;
      const fixed = list.filter(p => p.resolvedAt), resp = list.filter(p => p.acceptedAt);
      const quick = [['thisMonth', dstr(new Date(d.getFullYear(), d.getMonth(), 1)), T], ['lastMonth', dstr(new Date(d.getFullYear(), d.getMonth() - 1, 1)), dstr(new Date(d.getFullYear(), d.getMonth(), 0))], ['last30', addDays(T, -29), T], ['thisYear', `${d.getFullYear()}-01-01`, T]];
      return head + `<section class="pn gl prep"><h2>${esc(t('probReport'))}<small>${esc(t('probReportSub'))}</small></h2>
        <div class="prep-f">${fld(t('from'), `<input type="date" class="in" data-ch="probR" data-k="from" value="${esc(u.from)}" max="${T}">`)}${fld(t('to'), `<input type="date" class="in" data-ch="probR" data-k="to" value="${esc(u.to)}" max="${T}">`)}${fld(t('department'), `<select class="in" data-ch="probR" data-k="dep">${depOpts(u.dep, null, 'allDeps')}</select>`)}</div>
        <div class="prep-q">${quick.map(([k, a, b]) => `<button class="btn sm ${u.from === a && u.to === b ? 'on' : ''}" data-act="probQuick" data-id="${a}|${b}">${esc(t('q_' + k))}</button>`).join('')}</div>
        <div class="prep-s"><div><b class="num">${list.length}</b><span>${esc(t('probTotal'))}</span></div><div><b class="num" style="color:var(--stop)">${list.filter(isOpenP).length}</b><span>${esc(t('stillOpenShort'))}</span></div><div><b class="num" style="color:var(--run)">${cnt('resolved') + cnt('closed')}</b><span>${esc(t('fixedShort'))}</span></div><div><b class="num">${resp.length ? durTxt(sum(resp, p => (new Date(p.acceptedAt) - new Date(p.at)) / 60000) / resp.length) : '—'}</b><span>${esc(t('avgResponse'))}</span></div><div><b class="num">${fixed.length ? durTxt(sum(fixed, p => (new Date(p.resolvedAt) - new Date(p.acceptedAt || p.at)) / 60000) / fixed.length) : '—'}</b><span>${esc(t('avgRepair'))}</span></div></div>
        <button class="btn pri big" data-act="probXlsx" ${list.length ? '' : 'disabled'}>⬇ ${esc(t('dlExcel'))} <span class="num">(${list.length})</span></button></section>
        ${list.length ? `<section class="pn gl"><h2>${esc(t('preview'))}<small>${Math.min(list.length, 30)} / ${list.length}</small></h2>${probTable(list.slice(0, 30))}</section>` : `<div class="empty">${esc(t('noProblemsRange'))}</div>`}`;
    }
    return head + (open.length ? `<div class="pcards">${open.map(p => pcard(p, true)).join('')}</div>` : `<div class="pn gl allgood"><b>✓ ${esc(t('noOpenProblems'))}</b><span>${esc(t('noOpenProblemsSub'))}</span></div>`);
  },
};
function probRange(a, b, dep) { return Object.values(S.problems).filter(p => (!dep || p.dep === dep) && p.at.slice(0, 10) >= a && p.at.slice(0, 10) <= b).sort((x, y) => x.at.localeCompare(y.at)); }

async function probXlsx() {
  const u = UI.prob, list = probRange(u.from, u.to, u.dep); if (!list.length) return;
  toast(t('preparing'));
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); } catch { return toast(t('exportErr'), 'bad'); }
  const dt = s => s ? s.replace('T', ' ').slice(0, 16) : '';
  const mins = (a, b) => a && b ? Math.round((new Date(b) - new Date(a)) / 60000) : '';
  const rows = [['#', t('dateTime'), t('department'), t('code'), t('machine'), t('ptype'), t('severity'), t('status'), t('reporter'), t('pdesc'), t('technician'), t('acceptedAt'), t('responseMin'), t('waitFor'), t('resolvedAt'), t('repairH'), t('workDone'), t('partsUsed'), t('closedAt'), t('history')],
    ...list.map(p => { const m = S.machines[p.m]; const rm = mins(p.acceptedAt || p.at, p.resolvedAt);
      return [p.no, dt(p.at), depName(p.dep), m?.code || '', m?.name || '', t('pt_' + p.type), t('sev_' + p.sev), t('ps_' + p.status), p.reporter || '', p.desc || '', p.fixedBy || p.assignee || '', dt(p.acceptedAt), mins(p.at, p.acceptedAt), p.waitFor || '', dt(p.resolvedAt), rm === '' ? '' : +(rm / 60).toFixed(2), p.work || '', p.parts || '', dt(p.closedAt), (p.hist || []).map(h => `${dt(h.at)} ${t('ps_' + h.to)} (${uName(h.by)})${h.note ? ': ' + h.note : ''}`).join(' | ')]; })];
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map((_, i) => ({ wch: [6, 17, 16, 8, 22, 14, 10, 12, 16, 50, 18, 17, 10, 20, 17, 9, 40, 25, 17, 60][i] || 14 }));
  if (lang !== 'en') ws['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, ws, t('nav_problems').slice(0, 31));
  const byM = {}; for (const p of list) byM[p.m] = (byM[p.m] || 0) + 1;
  const ws2 = XLSX.utils.aoa_to_sheet([[t('machine'), t('department'), t('probCount')], ...Object.entries(byM).sort((a, b) => b[1] - a[1]).map(([id, n]) => [mLabel(id), depName(S.machines[id]?.depId), n])]);
  ws2['!cols'] = [{ wch: 30 }, { wch: 18 }, { wch: 10 }]; if (lang !== 'en') ws2['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, ws2, t('byMachine').slice(0, 31));
  await saveFile(`NURIELI_problems_${u.from}_${u.to}.xlsx`, new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })]));
  logAct('backup', `problems report ${u.from} – ${u.to}`);
}

/* ---- Maintenance board ---- */
const MCOLS = [['open', 'mc_open'], ['progress', 'mc_prog'], ['waiting', 'mc_wait'], ['resolved', 'mc_done']];
ROUTES.maint = {
  html() {
    const all = Object.values(S.problems), T = today();
    const since30 = addDays(T, -29);
    const recent = all.filter(p => p.at.slice(0, 10) >= since30);
    const resp = recent.filter(p => p.acceptedAt), fixed = recent.filter(p => p.resolvedAt);
    const col = k => k === 'resolved' ? all.filter(p => p.status === 'resolved' || (p.status === 'closed' && p.closedAt && minsSince(p.closedAt) < 1440)).sort((a, b) => (b.resolvedAt || '').localeCompare(a.resolvedAt || '')) : sortOpen(all.filter(p => p.status === k));
    const doneToday = all.filter(p => (p.resolvedAt || '').slice(0, 10) === T).length;
    const techs = {}; for (const p of fixed) { const n = p.fixedBy || p.assignee || '—'; const o = techs[n] ||= { n: 0, rep: 0, resp: 0, rn: 0 }; o.n++; o.rep += (new Date(p.resolvedAt) - new Date(p.acceptedAt || p.at)) / 60000; if (p.acceptedAt) { o.resp += (new Date(p.acceptedAt) - new Date(p.at)) / 60000; o.rn++; } }
    const U = UI.mt;
    return ph(t('maintTitle'), 'MAINTENANCE', esc(t('maintSub')), '') +
      `<div class="mstats">
        <div class="ms m-open"><b class="num">${col('open').length}</b><span>${esc(t('mc_open'))}</span></div>
        <div class="ms m-prog"><b class="num">${col('progress').length}</b><span>${esc(t('mc_prog'))}</span></div>
        <div class="ms m-wait"><b class="num">${col('waiting').length}</b><span>${esc(t('mc_wait'))}</span></div>
        <div class="ms m-done"><b class="num">${doneToday}</b><span>${esc(t('doneToday'))}</span></div>
        <div class="ms"><b class="num">${resp.length ? durTxt(sum(resp, p => (new Date(p.acceptedAt) - new Date(p.at)) / 60000) / resp.length) : '—'}</b><span>${esc(t('avgResponse'))} · 30d</span></div>
        <div class="ms"><b class="num">${fixed.length ? durTxt(sum(fixed, p => (new Date(p.resolvedAt) - new Date(p.acceptedAt || p.at)) / 60000) / fixed.length) : '—'}</b><span>${esc(t('avgRepair'))} · 30d</span></div>
      </div>
      <div class="seg mcol-seg">${MCOLS.map(([k, l]) => `<button class="${U.col === k ? 'on' : ''}" data-act="mCol" data-id="${k}">${esc(t(l))} <span class="num">${col(k).length}</span></button>`).join('')}</div>
      <div class="kanban">${MCOLS.map(([k, l]) => { const list = col(k); return `<section class="kcol k-${k} ${U.col === k ? 'on' : ''}"><header><b>${esc(t(l))}</b><span class="num">${list.length}</span></header><div class="kcards">${list.map(p => pcard(p, true)).join('') || `<div class="kempty">${esc(t('kEmpty'))}</div>`}</div></section>`; }).join('')}</div>
      ${Object.keys(techs).length ? `<section class="pn gl" style="margin-top:14px"><h2>${esc(t('techStats'))}<small>30d</small></h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('technician'))}</th><th class="n">${esc(t('fixedShort'))}</th><th class="n">${esc(t('avgResponse'))}</th><th class="n">${esc(t('avgRepair'))}</th></tr></thead><tbody>${Object.entries(techs).sort((a, b) => b[1].n - a[1].n).map(([n, o]) => `<tr><td>${esc(n)}</td><td class="n">${o.n}</td><td class="n">${o.rn ? durTxt(o.resp / o.rn) : '—'}</td><td class="n">${durTxt(o.rep / o.n)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  },
};

/* ---- problem dialog ---- */
function openProblem(id) {
  const p = S.problems[id]; if (!p) return;
  const img = typeof p.img === 'string' && p.img.startsWith('data:image/');
  const row = (l, v) => v ? `<div class="pd-r"><span>${esc(l)}</span><b>${v}</b></div>` : '';
  const b = modal(`${mhead(`#${p.no} · ${mLabel(p.m)}`, depName(p.dep))}<div class="mb">
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${chipPs(p.status)}${chipSev(p.sev)}<span class="chip ps-closed">${esc(t('pt_' + p.type))}</span></div>
    <div class="pc-stage" style="margin-bottom:14px">${stageLine(p)}</div>
    <p style="margin:0 0 12px;white-space:pre-wrap;font-size:15px">${esc(p.desc)}</p>
    ${img ? `<img class="pimg" alt="" src="${esc(p.img)}" style="margin-bottom:12px">` : ''}
    <div class="pd">
      ${row(t('dateTime'), `<span class="num">${esc(fmtDT(p.at))}</span>`)}${row(t('reporter'), esc(p.reporter))}
      ${row(t('technician'), esc(p.fixedBy || p.assignee || ''))}${row(t('acceptedAt'), p.acceptedAt ? `<span class="num">${esc(fmtDT(p.acceptedAt))}</span> · ${esc(durTxt(minsSince(p.at) - minsSince(p.acceptedAt)))}` : '')}
      ${row(t('waitFor'), esc(p.waitFor || ''))}${row(t('resolvedAt'), p.resolvedAt ? `<span class="num">${esc(fmtDT(p.resolvedAt))}</span> · ${esc(durTxt(minsSince(p.acceptedAt || p.at) - minsSince(p.resolvedAt)))}` : '')}
      ${row(t('workDone'), esc(p.work || ''))}${row(t('partsUsed'), esc(p.parts || ''))}
    </div>
    <h4 style="margin:16px 0 6px">${esc(t('history'))}</h4><div class="hist">${(p.hist || []).slice().reverse().map(h => `<div class="hrow"><span class="num muted">${esc(fmtDT(h.at))}</span><span>${chipPs(h.to)} <span class="muted">${esc(uName(h.by))}</span>${h.note ? `<br>${esc(h.note)}` : ''}</span></div>`).join('')}</div>
    ${canManageProblem(p) ? `<form id="pnote" style="display:flex;gap:8px;margin-top:12px"><input class="in" name="n" maxlength="300" placeholder="${esc(t('notePh'))}"><button class="btn" type="submit">${esc(t('addNote'))}</button></form>` : ''}
  </div><div class="mf">${isAdmin() ? `<button class="btn danger" data-act="delProblem" data-id="${esc(p.id)}">${esc(t('delete'))}</button>` : ''}${waBtn(p)}<span style="flex:1"></span>${problemButtons(p).replace('class="pc-btns"', 'style="display:flex;gap:8px;flex-wrap:wrap"')}<button class="btn" data-close>${esc(t('close'))}</button></div>`, true);
  const nf = $('#pnote', b); if (nf) nf.onsubmit = async e => { e.preventDefault(); const n = nf.n.value.trim(); if (!n) return; await updProblem(p.id, {}, n); openProblem(p.id); };
}
async function updProblem(id, patch, note) {
  const p = S.problems[id]; if (!p) return;
  const np = { ...structuredClone(p), ...patch };
  np.hist = [...(p.hist || []), { at: nowISO(), by: session, to: np.status, note: note || '' }];
  try { await B.put('problems', id, np); toast(t('saved'), 'ok'); logAct('problemUpd', `#${p.no} → ${np.status}`); } catch { }
}
function mDialog(title, fields, onOk) {
  const b = modal(`${mhead(title)}<form id="mdf"><div class="mb" style="display:grid;gap:12px">${fields}</div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`);
  const F = $('#mdf', b); F.onsubmit = e => { e.preventDefault(); onOk(F); };
}
const M_ACT = {
  repDep: d => { UI.rep.dep = d.id || null; viewFresh = true; renderView(); window.scrollTo(0, 0); },
  probView: d => { UI.prob.view = d.id; viewFresh = true; renderView(); },
  probQuick: d => { const [a, b] = d.id.split('|'); UI.prob.from = a; UI.prob.to = b; renderView(); },
  probXlsx: () => probXlsx(),
  mCol: d => { UI.mt.col = d.id; renderView(); },
  mAccept: d => { const p = S.problems[d.id]; if (!p || !canFix()) return; updProblem(p.id, { status: 'progress', assignee: me().name, assigneeId: session, acceptedAt: p.acceptedAt || nowISO() }, t('mAcceptedNote')); closeModal(); },
  mResume: d => { const p = S.problems[d.id]; if (!p || !canFix()) return; updProblem(p.id, { status: 'progress', assignee: p.assignee || me().name }, ''); closeModal(); },
  mWait: d => { const p = S.problems[d.id]; if (!p || !canFix()) return;
    mDialog(t('mWait'), fld(t('waitFor'), `<input class="in" name="w" required maxlength="200" autofocus placeholder="${esc(t('waitForPh'))}">`, 1), F => { closeModal(); updProblem(p.id, { status: 'waiting', waitFor: F.w.value.trim() }, F.w.value.trim()); }); },
  mFix: d => { const p = S.problems[d.id]; if (!p || !canFix()) return; const m = S.machines[p.m];
    mDialog(t('mFix') + ' · ' + mLabel(p.m), fld(t('workDone'), `<textarea class="in" name="w" required maxlength="1000" autofocus placeholder="${esc(t('workDonePh'))}"></textarea>`, 1) + fld(t('partsUsed'), `<input class="in" name="parts" maxlength="300">`) + `<label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="run" checked style="width:20px;height:20px"> ${esc(t('backToRun'))}</label>`, async F => {
      closeModal();
      await updProblem(p.id, { status: 'resolved', resolvedAt: nowISO(), fixedBy: me().name, assignee: p.assignee || me().name, acceptedAt: p.acceptedAt || p.at, work: F.w.value.trim(), parts: F.parts.value.trim(), waitFor: '' }, F.w.value.trim());
      if (F.run.checked && m) { const last = statusMap(today())[m.id]; const sid = m.id + '_' + Date.now().toString(36); try { await B.putDay('status', today(), sid, { id: sid, m: m.id, dep: m.depId, sh: curShift(), s: 'run', reason: '', downH: 0, op: last?.op || opNames(m), notes: t('fixedNote', p.no), by: session, at: nowISO() }); } catch { } }
    }); },
  mClose: d => { const p = S.problems[d.id]; if (!p || !canClose(p)) return; updProblem(p.id, { status: 'closed', closedAt: nowISO() }, t('mClosedNote')); closeModal(); },
};
const M_CH = { probR: (v, el) => { UI.prob[el.dataset.k] = v; renderView(); } };
