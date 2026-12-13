'use strict';
/* ============ Reports · Admin ============ */
const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const dayList = (a, b) => { const out = []; for (let d = a, i = 0; d <= b && i < 400; d = addDays(d, 1), i++) out.push(d); return out; };
function repRange() {
  const u = UI.rep; u.anchor ||= today(); let a, b, pa, pb;
  if (u.per === 'day') { a = b = u.anchor; }
  else if (u.per === 'week') { b = u.anchor; a = addDays(b, -6); }
  else if (u.per === 'month') { const d = pd(u.anchor); a = dstr(new Date(d.getFullYear(), d.getMonth(), 1)); b = dstr(new Date(d.getFullYear(), d.getMonth() + 1, 0)); if (b > today()) b = today(); pa = dstr(new Date(d.getFullYear(), d.getMonth() - 1, 1)); pb = dstr(new Date(d.getFullYear(), d.getMonth(), 0)); }
  else { a = u.from || addDays(today(), -29); b = u.to || today(); if (a > b) [a, b] = [b, a]; }
  const n = dayDiff(a, b) + 1;
  if (!pa) { pb = addDays(a, -1); pa = addDays(a, -n); }
  return { a, b, n, pa, pb };
}
function agg(a, b, dep) {
  const days = dayList(a, b), prod = days.flatMap(prodOn).filter(x => !dep || x.dep === dep);
  const r = { days, prod, qty: sum(prod, x => x.qty), rej: sum(prod, x => x.rej), byDep: {}, byM: {}, byDay: {}, down: 0, byReason: {}, stopDays: {}, downByM: {}, downByDep: {}, probs: [], pByM: {}, pByStatus: {}, pByDep: {}, updates: 0, runDays: 0, bySh: {}, byProd: {} };
  for (const x of prod) { r.byDep[x.dep] = (r.byDep[x.dep] || 0) + (+x.qty || 0); r.byDay[x.date] = (r.byDay[x.date] || 0) + (+x.qty || 0); const o = r.byM[x.m] ||= { q: 0, r: 0 }; o.q += +x.qty || 0; o.r += +x.rej || 0; r.bySh[x.sh || 1] = (r.bySh[x.sh || 1] || 0) + (+x.qty || 0); const pl = prodLabel(x); r.byProd[pl] = (r.byProd[pl] || 0) + (+x.qty || 0); }
  for (const d of days) for (const e of Object.values(statusMap(d))) {
    if (dep && e.dep !== dep) continue;
    r.updates++;
    if (e.s === 'run') r.runDays++;
    if (e.s !== 'stop') continue;
    const h = +e.downH || 0; r.down += h;
    const k = e.reason || 'other'; r.byReason[k] = (r.byReason[k] || 0) + h;
    r.stopDays[e.m] = (r.stopDays[e.m] || 0) + 1; r.downByM[e.m] = (r.downByM[e.m] || 0) + h; r.downByDep[e.dep] = (r.downByDep[e.dep] || 0) + h;
  }
  r.probs = Object.values(S.problems).filter(p => (!dep || p.dep === dep) && p.at.slice(0, 10) >= a && p.at.slice(0, 10) <= b);
  for (const p of r.probs) { r.pByM[p.m] = (r.pByM[p.m] || 0) + 1; r.pByStatus[p.status] = (r.pByStatus[p.status] || 0) + 1; r.pByDep[p.dep] = (r.pByDep[p.dep] || 0) + 1; }
  const res = r.probs.filter(p => p.resolvedAt);
  r.closed = res.length; r.mttr = res.length ? sum(res, p => (new Date(p.resolvedAt) - new Date(p.at)) / 36e5) / res.length : 0;
  r.rejPct = r.qty ? r.rej / r.qty * 100 : 0;
  return r;
}
function delta(cur, prev, goodUp) {
  if (!prev) return `<span class="muted">${esc(t('noPrev'))}</span>`;
  const d = (cur - prev) / prev * 100; const up = d >= 0; const good = goodUp ? up : !up;
  return `<span class="num ${Math.abs(d) < .5 ? 'muted' : good ? 'dl-good' : 'dl-bad'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%</span> <span class="muted">${esc(t('vsPrev'))}</span>`;
}
let REP = null;
const sparkBars = (days, byDay) => { const vals = days.map(d => byDay[d] || 0), mx = Math.max(1, ...vals); return `<div class="spark">${vals.slice(-31).map(v => `<i style="height:${Math.max(4, v / mx * 100).toFixed(0)}%"></i>`).join('')}</div>`; };
ROUTES.reports = {
  html() {
    const u = UI.rep, R = repRange(), dep = u.dep && S.deps[u.dep] ? u.dep : null;
    const per = ['day', 'week', 'month', 'custom'].map(k => `<button class="${u.per === k ? 'on' : ''}" data-act="repPer" data-id="${k}">${esc(t('per_' + k))}</button>`).join('');
    const ctl = u.per === 'custom' ? `${fld(t('from'), `<input type="date" class="in" data-ch="repF" data-k="from" value="${esc(R.a)}" max="${today()}">`)}${fld(t('to'), `<input type="date" class="in" data-ch="repF" data-k="to" value="${esc(R.b)}" max="${today()}">`)}` : fld(t(u.per === 'month' ? 'monthOf' : u.per === 'week' ? 'weekEnding' : 'date'), `<input type="date" class="in" data-ch="repF" data-k="anchor" value="${esc(u.anchor)}" max="${today()}">`);
    const range = `<span>${esc(fmtD(R.a))}${R.a !== R.b ? ' – ' + esc(fmtD(R.b)) : ''}</span>`;
    const bar = `<div class="repbar"><div class="seg">${per}</div><div class="repctl">${ctl}</div><div class="muted" style="font-size:13px">${esc(t('comparedTo'))}: ${esc(fmtD(R.pa))} – ${esc(fmtD(R.pb))}</div></div>`;
    if (!dep) {
      REP = null;
      const tot = agg(R.a, R.b), totP = agg(R.pa, R.pb);
      const cards = depList().map(d => {
        const c = agg(R.a, R.b, d.id), p = agg(R.pa, R.pb, d.id), nm = machList(d.id).length;
        return `<button class="rdep gl" data-act="repDep" data-id="${esc(d.id)}"><div class="rdep-h">${depIcon(d.id, 'lg')}<div><b>${esc(depName(d.id))}</b><small>${nm} ${esc(t('machinesW'))}</small></div></div>
          <div class="rdep-v"><b class="num">${fmtN(c.qty)}</b><span>${esc(t('units'))}</span></div><div class="rdep-d">${delta(c.qty, p.qty, true)}</div>
          ${sparkBars(c.days, c.byDay)}
          <div class="rdep-f"><span>${esc(t('downtime'))}: <b class="num">${fmtN(c.down)}</b> ${esc(t('hrs'))}</span><span>${esc(t('nav_problems'))}: <b class="num">${c.probs.length}</b></span></div>
          <span class="rdep-go">${esc(t('openReport'))} ›</span></button>`;
      }).join('');
      return ph(t('repTitle'), 'REPORTS', range, '') + bar +
        `<div class="rtot gl"><div><small>${esc(t('factoryTotal'))}</small><b class="num">${fmtN(tot.qty)}</b><span>${delta(tot.qty, totP.qty, true)}</span></div><div><small>${esc(t('downtime'))}</small><b class="num">${fmtN(tot.down)}<em>${esc(t('hrs'))}</em></b></div><div><small>${esc(t('probOpened'))}</small><b class="num">${tot.probs.length}</b></div><div><small>${esc(t('openNow'))}</small><b class="num">${openProblems().length}</b></div></div>
        <h2 class="rsec">${esc(t('pickDepReport'))}</h2><div class="rdeps">${cards || `<div class="empty">${esc(t('noDeps'))}</div>`}</div>`;
    }
    const cur = agg(R.a, R.b, dep), prev = agg(R.pa, R.pb, dep), ws = workerStats(R.a, R.b, null, dep);
    REP = { R, cur, prev, ws, dep };
    const ms = machList(dep);
    const rowsM = ms.map(m => ({ m, q: cur.byM[m.id]?.q || 0, sd: cur.stopDays[m.id] || 0, dh: cur.downByM[m.id] || 0, p: cur.pByM[m.id] || 0 }));
    const pList = Object.entries(cur.byProd).sort((x, y) => y[1] - x[1]);
    return `<div class="ph"><div><button class="btn sm" data-act="repDep" data-id="" style="margin-bottom:10px">‹ ${esc(t('allDeps'))}</button><h1 class="rdh">${depIcon(dep, 'lg')}<span>${esc(depName(dep))}</span></h1><p>${range}</p></div><div class="tools"><button class="btn" data-act="expXlsx">⬇ Excel</button><button class="btn" data-act="expPdf">⬇ PDF</button></div></div>` + bar +
      `<div id="repBody">
      <div class="kpis">
        ${kpi('blue', t('totalProduced'), fmtN(cur.qty), delta(cur.qty, prev.qty, true))}
        ${kpi('', t('avgDaily'), fmtN(cur.qty / Math.max(1, Object.keys(cur.byDay).length)), nShifts() > 1 ? [...Array(nShifts())].map((_, i) => `${esc(shName(i + 1))}: <span class="num">${fmtN(cur.bySh[i + 1] || 0)}</span>`).join(' · ') : esc(t('avgDailySub')))}
        ${kpi('stop', t('downtime'), fmtN(cur.down) + '<small style="font-size:.45em"> ' + esc(t('hrs')) + '</small>', delta(cur.down, prev.down, false))}
        ${kpi('', t('mttr'), cur.closed ? fmtN(cur.mttr) + '<small style="font-size:.45em"> ' + esc(t('hrs')) + '</small>' : '—', esc(t('probOpenedN', cur.probs.length, cur.closed)))}
      </div>
      <div class="cols eq">
        <section class="pn gl"><h2>${esc(t('trend'))}<small>${esc(t('units'))}</small></h2><div class="fig"><canvas id="rTrend"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('prodByMachine'))}<small>${esc(t('units'))}</small></h2><div class="fig"><canvas id="rMach"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('prodByProduct'))}<small>${esc(t('units'))}</small></h2>${pList.length ? `<div class="pbars">${pList.map(([p, q]) => `<div><span>${esc(p)}</span><i style="width:${(q / pList[0][1] * 100).toFixed(1)}%"></i><b class="num">${fmtN(q)}</b></div>`).join('')}</div>` : `<div class="empty">${esc(t('noProdPeriod'))}</div>`}</section>
        <section class="pn gl"><h2>${esc(t('downByReason'))}<small>${esc(t('hrs'))}</small></h2>${Object.keys(cur.byReason).length ? '<div class="fig"><canvas id="rDown"></canvas></div>' : `<div class="empty">${esc(t('noDowntime'))}</div>`}</section>
      </div>
      <section class="pn gl" style="margin-bottom:14px"><h2>${esc(t('workersPerf'))}</h2>${workerBlock(ws, 'rw')}</section>
      <section class="pn gl"><h2>${esc(t('byMachine'))}</h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('machine'))}</th><th class="n">${esc(t('produced'))}</th><th class="n">${esc(t('stopDays'))}</th><th class="n">${esc(t('downtime'))} (${esc(t('hrs'))})</th><th class="n">${esc(t('nav_problems'))}</th></tr></thead><tbody>${rowsM.map(r => `<tr class="cl" data-act="openMachine" data-id="${esc(r.m.id)}"><td><bdi class="num">${esc(r.m.code)}</bdi> · ${esc(r.m.name)}</td><td class="n">${fmtN(r.q)}</td><td class="n">${r.sd}</td><td class="n">${fmtN(r.dh)}</td><td class="n">${r.p}</td></tr>`).join('')}</tbody></table></div></section>
      </div>`;
  },
  after() {
    if (!REP) return; const { cur, R, ws, dep } = REP; const rtl = lang !== 'en';
    const short = s => s.length > 22 ? s.slice(0, 21) + '…‎' : s;
    mkChart('rTrend', { type: R.n > 1 ? 'line' : 'bar', data: { labels: cur.days.map(fmtD), datasets: [{ label: t('produced'), data: cur.days.map(d => cur.byDay[d] || 0), borderColor: C.blue, backgroundColor: R.n > 1 ? 'rgba(51,140,237,.14)' : C.blue, fill: true, cubicInterpolationMode: 'monotone', borderWidth: 2, pointRadius: R.n > 31 ? 0 : 3, borderRadius: 4, maxBarThickness: 60 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true, position: rtl ? 'right' : 'left' } } } });
    const mm = machList(dep).map(m => [m, cur.byM[m.id]?.q || 0]).sort((a, b) => b[1] - a[1]);
    mkChart('rMach', { type: 'bar', data: { labels: mm.map(([m]) => short(m.code + ' · ' + m.name)), datasets: [barDS(t('produced'), mm.map(x => x[1]), C.blue, { maxBarThickness: 22 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } });
    const rs = Object.entries(cur.byReason).sort((a, b) => b[1] - a[1]);
    if (rs.length) mkChart('rDown', { type: 'bar', data: { labels: rs.map(([k]) => t('sr_' + k)), datasets: [barDS(t('downtime'), rs.map(x => x[1]), C.orange, { maxBarThickness: 22 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } });
    if (ws.length) workerCharts(ws, 'rw');
  },
};

/* ---- exports ---- */
function loadScript(src) { return new Promise((res, rej) => { if ($(`script[src="${src}"]`)?.dataset.ok) return res(); const s = document.createElement('script'); s.src = src; s.onload = () => { s.dataset.ok = 1; res(); }; s.onerror = rej; document.head.appendChild(s); }); }
async function saveFile(filename, blob) {
  let dl = null;
  if (window.claude && window.claude.use) try { dl = await window.claude.use('downloads'); } catch { }
  if (dl) {
    try { await dl.save({ filename, data: blob }); toast(t('exported'), 'ok'); }
    catch (e) { if (e?.code !== 'declined') toast(t('exportErr') + (e?.code ? ' (' + e.code + ')' : ''), 'bad'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
const fileStamp = () => { const { R, dep } = REP; return `NURIELI_${dep ? (S.deps[dep]?.code || 'dep') + '_' : ''}${UI.rep.per}_${R.a}_${R.b}`; };
async function expXlsx() {
  if (!REP) return; toast(t('preparing'));
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); } catch { return toast(t('exportErr'), 'bad'); }
  const { R, cur, prev } = REP, wb = XLSX.utils.book_new();
  const sheet = (name, rows) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(40, Math.max(10, ...rows.map(r => String(r[i] ?? '').length + 2))) })); if (lang !== 'en') ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, name); };
  sheet(t('xSummary'), [[t('metric'), t('curPeriod'), t('prevPeriod')], [t('period'), `${R.a} – ${R.b}`, `${R.pa} – ${R.pb}`], [t('totalProduced'), cur.qty, prev.qty], ...[...Array(nShifts())].map((_, i) => [t('produced') + ' · ' + shName(i + 1), cur.bySh[i + 1] || 0, prev.bySh[i + 1] || 0]), [t('machDaysRun'), cur.runDays, prev.runDays], [t('downtime') + ' (' + t('hrs') + ')', cur.down, prev.down], [t('probOpened'), cur.probs.length, prev.probs.length], [t('probClosed'), cur.closed, prev.closed], [t('mttr') + ' (' + t('hrs') + ')', +cur.mttr.toFixed(1), +prev.mttr.toFixed(1)]]);
  sheet(t('byDep'), [[t('department'), t('produced'), t('prevPeriod'), t('downtime') + ' (' + t('hrs') + ')', t('nav_problems')], ...depList().filter(d => !REP.dep || d.id === REP.dep).map(d => [depName(d.id), cur.byDep[d.id] || 0, prev.byDep[d.id] || 0, cur.downByDep[d.id] || 0, cur.pByDep[d.id] || 0])]);
  sheet(t('byMachine'), [[t('code'), t('machine'), t('department'), t('produced'), t('stopDays'), t('downtime') + ' (' + t('hrs') + ')', t('nav_problems')], ...machList(REP.dep || null).map(m => [m.code, m.name, depName(m.depId), cur.byM[m.id]?.q || 0, cur.stopDays[m.id] || 0, cur.downByM[m.id] || 0, cur.pByM[m.id] || 0])]);
  sheet(t('xProd'), [[t('date'), t('shift'), t('time'), t('department'), t('code'), t('machine'), t('operator'), t('product'), t('detail'), t('qty'), t('notes')], ...cur.prod.sort((a, b) => (a.at || '').localeCompare(b.at || '')).map(x => [x.date, x.sh || 1, fmtT(x.at), depName(x.dep), S.machines[x.m]?.code || '', S.machines[x.m]?.name || '', x.op, x.product, x.var ? `${x.varL || ''} ${x.var}`.trim() : '', x.qty, x.notes || ''])]);
  const st = []; for (const d of cur.days) for (const e of Object.values(statusMap(d))) if (!REP.dep || e.dep === REP.dep) st.push([d, e.sh || 1, fmtT(e.at), depName(e.dep), S.machines[e.m]?.code || '', S.machines[e.m]?.name || '', t('st_' + e.s), e.s === 'stop' ? t('sr_' + (e.reason || 'other')) : '', e.downH || 0, e.op || '', uName(e.by), e.notes || '']);
  sheet(t('xStatus'), [[t('date'), t('shift'), t('time'), t('department'), t('code'), t('machine'), t('status'), t('stopReason'), t('downH'), t('operator'), t('updatedBy'), t('notes')], ...st]);
  sheet(t('nav_problems'), [['#', t('dateTime'), t('department'), t('machine'), t('ptype'), t('severity'), t('status'), t('reporter'), t('assignee'), t('pdesc'), t('resolvedAt')], ...cur.probs.map(p => [p.no, p.at.replace('T', ' ').slice(0, 16), depName(p.dep), mLabel(p.m), t('pt_' + p.type), t('sev_' + p.sev), t('ps_' + p.status), p.reporter, p.assignee || '', p.desc, (p.resolvedAt || '').replace('T', ' ').slice(0, 16)])]);
  sheet(t('workersPerf').slice(0, 31), [[t('worker'), t('shiftsCount'), t('hoursWorked'), t('produced'), t('avgPerHour')], ...REP.ws.map(o => [o.name, o.shifts, +o.h.toFixed(1), o.q, +o.avg.toFixed(2)])]);
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  await saveFile(fileStamp() + '.xlsx', new Blob([buf]));
}
async function expPdf() {
  if (!REP) return; toast(t('preparing'));
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'); await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); } catch { return toast(t('exportErr'), 'bad'); }
  const el = $('#repBody'); el.classList.add('pdfing');
  try {
    const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const PW = 297, PH = 210, M = 8, W = PW - 2 * M, H = PH - 2 * M; let y = M;
    const bg = () => { pdf.setFillColor(7, 10, 16); pdf.rect(0, 0, PW, PH, 'F'); }; bg();
    const blocks = [...el.children].flatMap(b => b.classList.contains('cols') ? [...b.children].reduce((a, c, i) => (i % 2 ? a[a.length - 1].push(c) : a.push([c]), a), []).map(pair => pair) : [[b]]);
    for (const grp of blocks) {
      let cv;
      if (grp.length === 1) cv = await shotEl(grp[0]);
      else { const cs = await Promise.all(grp.map(g => shotEl(g))); cv = document.createElement('canvas'); const gap = 24; cv.width = cs.reduce((s, c) => s + c.width, 0) + gap * (cs.length - 1); cv.height = Math.max(...cs.map(c => c.height)); const x = cv.getContext('2d'); x.fillStyle = '#070a10'; x.fillRect(0, 0, cv.width, cv.height); let ox = 0; const ordered = lang === 'en' ? cs : cs.slice().reverse(); for (const c of ordered) { x.drawImage(c, ox, 0); ox += c.width + gap; } }
      let w = W, h = cv.height * W / cv.width;
      if (h > H) { h = H; w = cv.width * H / cv.height; }
      if (y + h > PH - M + .1 && y > M) { pdf.addPage(); bg(); y = M; }
      pdf.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', M + (W - w) / 2, y, w, h); y += h + 4;
    }
    await saveFile(fileStamp() + '.pdf', pdf.output('blob'));
  } catch (e) { console.warn(e); toast(t('exportErr'), 'bad'); }
  finally { el.classList.remove('pdfing'); }
}
function shotEl(node) { return html2canvas(node, { scale: 2, backgroundColor: '#070a10', logging: false }); }

/* ---- Admin ---- */
/* admin home is a set of tiles; each opens its own section. Add a tile here to add a section. */
const ADM_TILES = [
  { k: 'deps', ic: 'factory', n: () => depList().length },
  { k: 'machines', ic: 'cnc', n: () => machList().length },
  { k: 'users', ic: 'users', n: () => Object.values(S.users).filter(u => !u.owner).length },
  { k: 'log', ic: 'log', n: () => '' },
  { k: 'settings', ic: 'gear', n: () => '' },
];
const ADM_IC = { users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.6c2.7.2 4.6 1.9 5.3 4.9"/>', log: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>' };
const admIco = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ADM_IC[k] || DEP_ICONS[k] || ''}</svg>`;
const roleChip = r => `<span class="chip rc-${esc(r)}">${esc(t('role_' + r))}</span>`;
ROUTES.admin = {
  html() {
    const a = UI.adm;
    if (!a.tab) {
      const nd = depList().length, nm = machList().length, na = machList().filter(m => workersOf(m.id).length).length;
      const hint = !nd ? t('step1') : !nm ? t('step2') : na < nm ? t('step3', na, nm) : '';
      return ph(t('admTitle'), 'ADMIN', esc(t('admSub')), '') + (hint ? `<div class="pn gl adm-hint">💡 ${esc(hint)}</div>` : '') +
        `<div class="atiles">${ADM_TILES.map(x => { const n = x.n(); return `<button class="atile gl" data-act="admTab" data-id="${x.k}"><span class="at-ic">${admIco(x.ic)}</span><b>${esc(t('adm_' + x.k))}</b><small>${esc(t('admd_' + x.k))}</small>${n !== '' ? `<em class="num">${n}</em>` : ''}</button>`; }).join('')}</div>`;
    }
    const back = `<button class="btn sm" data-act="admTab" data-id="" style="margin-bottom:10px">‹ ${esc(t('admTitle'))}</button>`;
    const head = (title, btn) => `<div class="ph"><div>${back}<h1>${esc(title)}</h1></div><div class="tools">${btn || ''}</div></div>`;
    const actions = (form, del, id, canDel = true) => `<div class="acard-a"><button class="btn sm" data-act="${form}" data-id="${esc(id)}">${esc(t('edit'))}</button>${canDel ? `<button class="btn sm danger" data-act="${del}" data-id="${esc(id)}">${esc(t('delete'))}</button>` : ''}</div>`;
    if (a.tab === 'deps') return head(t('adm_deps'), `<button class="btn pri" data-act="depForm">＋ ${esc(t('addDep'))}</button>`) +
      `<div class="acards">${depList().map(d => `<div class="acard gl"><div class="acard-h">${depIcon(d.id, 'lg') || '<span class="dicon lg"></span>'}<div><b>${esc(depName(d.id))}</b><small><bdi class="num">${esc(d.code)}</bdi> · ${machList(d.id).length} ${esc(t('machinesW'))}</small></div></div>
        <div class="acard-b"><span>עברית: ${esc(d.name?.he || '—')}</span><span>العربية: ${esc(d.name?.ar || '—')}</span><span>English: ${esc(d.name?.en || '—')}</span></div>${actions('depForm', 'delDep', d.id)}</div>`).join('') || `<div class="empty">${esc(t('noDeps'))}</div>`}</div>`;
    /* machines and people grouped by department; each group opens and closes */
    const q = (a.q || '').trim().toLowerCase(), isOpen = k => q || a.open[k];
    const toolbar = `<div class="grp-bar"><input type="search" id="admQ" class="in" data-in="admQ" value="${esc(a.q || '')}" placeholder="${esc(t('admSearch'))}"><button class="btn sm" data-act="admAll" data-id="1">${esc(t('openAll'))}</button><button class="btn sm" data-act="admAll" data-id="0">${esc(t('closeAll'))}</button></div>`;
    const avs = us => { const v = us.slice(0, 4).map(u => `<i title="${esc(u.name)}">${esc((u.name || '?').trim().charAt(0).toUpperCase())}</i>`).join(''); return `<span class="avs">${v}${us.length > 4 ? `<i class="more">+${us.length - 4}</i>` : ''}</span>`; };
    const grp = (key, iconHtml, title, count, body, addBtn) => `<section class="grp ${isOpen(key) ? 'open' : ''}"><button class="grp-h" data-act="admGrp" data-id="${esc(key)}">${iconHtml}<b>${esc(title)}</b><span class="grp-n num">${count}</span><span class="grp-chev">›</span></button>${isOpen(key) ? `<div class="grp-b">${body}${addBtn || ''}</div>` : ''}</section>`;
    if (a.tab === 'machines') {
      const match = m => !q || [m.code, m.name, ...(m.products || []), ...workersOf(m.id).map(u => u.name)].join(' ').toLowerCase().includes(q);
      const byCode = (x, y) => (x.code || '').localeCompare(y.code || '', 'en', { numeric: true });
      const row = m => `<div class="arow ${m.active === false ? 'off' : ''}"><div class="arow-m"><b><bdi class="num">${esc(m.code)}</bdi> ${esc(m.name)}</b><small>${(m.products || []).length ? esc((m.products || []).join(' · ')) : esc(t('noProducts'))}${m.varLabel ? ' · ＋' + esc(m.varLabel) : ''} · ${esc(t('shiftsCount'))} <span class="num">${m.shifts || nShifts()}</span>${m.active === false ? ' · ' + esc(t('inactive')) : ''}</small></div>${avs(workersOf(m.id))}<button class="btn sm" data-act="machForm" data-id="${esc(m.id)}">${esc(t('edit'))}</button><button class="btn sm ghost" data-act="delMach" data-id="${esc(m.id)}" aria-label="${esc(t('delete'))}">✕</button></div>`;
      const groups = depList().map(d => { const ms = Object.values(S.machines).filter(m => m.depId === d.id && match(m)).sort(byCode); if (q && !ms.length) return ''; return grp('m:' + d.id, depIcon(d.id) || '<span class="dicon"></span>', depName(d.id), ms.length, ms.map(row).join('') || `<div class="kempty">${esc(t('noMachines'))}</div>`, `<button class="btn sm grp-add" data-act="machForm" data-dep="${esc(d.id)}">＋ ${esc(t('addMachineIn', depName(d.id)))}</button>`); }).join('');
      const orphan = Object.values(S.machines).filter(m => !S.deps[m.depId] && match(m));
      return head(t('adm_machines'), `<button class="btn pri" data-act="machForm">＋ ${esc(t('addMachine'))}</button>`) + toolbar +
        `<div class="grps">${groups}${orphan.length ? grp('m:none', '<span class="dicon"></span>', t('noDepGroup'), orphan.length, orphan.map(row).join('')) : ''}</div>` + (!depList().length ? `<div class="empty">${esc(t('noDeps'))}</div>` : '');
    }
    if (a.tab === 'users') {
      const all = Object.values(S.users), match = u => !q || [u.name, u.username, ...(u.machineIds || []).map(id => S.machines[id]?.code || '')].join(' ').toLowerCase().includes(q);
      const depsOf = u => [...new Set((u.machineIds || []).map(id => S.machines[id]?.depId).filter(id => S.deps[id]))];
      const row = (u, dep) => {
        const mine = (u.machineIds || []).map(id => S.machines[id]).filter(m => m && (!dep || m.depId === dep));
        const other = dep ? depsOf(u).filter(x => x !== dep) : [];
        return `<div class="arow ${u.active === false ? 'off' : ''}"><span class="uav sm">${esc((u.name || '?').trim().charAt(0).toUpperCase())}</span><div class="arow-m"><b>${esc(u.name)} ${roleChip(u.owner ? 'admin' : u.role)}</b><small><bdi dir="ltr">${esc(u.username)}</bdi>${u.active === false ? ' · ' + esc(t('inactive')) : ''}</small>${mine.length ? `<div class="arow-t">${mine.map(m => `<span class="tag"><bdi>${esc(m.code)}</bdi> ${esc(m.name)}</span>`).join('')}</div>` : ''}${other.length ? `<div class="arow-t">${other.map(x => `<span class="tag also">↔ ${esc(t('alsoIn', depName(x)))}</span>`).join('')}</div>` : ''}</div><button class="btn sm" data-act="userForm" data-id="${esc(u.id)}">${esc(t('edit'))}</button>${u.id !== session && !u.owner ? `<button class="btn sm ghost" data-act="delUser" data-id="${esc(u.id)}" aria-label="${esc(t('delete'))}">✕</button>` : '<span style="width:34px"></span>'}</div>`;
      };
      const byName = (x, y) => (x.name || '').localeCompare(y.name || '');
      const staff = all.filter(u => (u.owner || u.role === 'admin' || u.role === 'maint') && match(u)).sort((x, y) => (y.owner ? 1 : 0) - (x.owner ? 1 : 0) || ROLES.indexOf(x.role) - ROLES.indexOf(y.role) || byName(x, y));
      const inDep = d => all.filter(u => match(u) && ((u.role === 'manager' && u.depId === d.id) || (u.role === 'operator' && (depsOf(u).includes(d.id) || (!depsOf(u).length && u.depId === d.id))))).sort((x, y) => (x.role === 'manager' ? -1 : 0) - (y.role === 'manager' ? -1 : 0) || byName(x, y));
      const loose = all.filter(u => match(u) && ((u.role === 'operator' && !depsOf(u).length && !S.deps[u.depId]) || (u.role === 'manager' && !S.deps[u.depId])));
      const groups = depList().map(d => { const us = inDep(d); if (q && !us.length) return ''; return grp('u:' + d.id, depIcon(d.id) || '<span class="dicon"></span>', depName(d.id), us.length, us.map(u => row(u, d.id)).join('') || `<div class="kempty">${esc(t('noWorkersYet'))}</div>`, `<button class="btn sm grp-add" data-act="userForm" data-dep="${esc(d.id)}">＋ ${esc(t('addWorkerIn', depName(d.id)))}</button>`); }).join('');
      return head(t('adm_users'), `<button class="btn pri" data-act="userForm">＋ ${esc(t('addUser'))}</button>`) + toolbar +
        `<div class="grps">${staff.length || !q ? grp('u:staff', `<span class="dicon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">${ADM_IC.users}</svg></span>`, t('staffGroup'), staff.length, staff.map(u => row(u, null)).join('')) : ''}${groups}${loose.length ? grp('u:loose', '<span class="dicon"></span>', t('looseGroup'), loose.length, loose.map(u => row(u, null)).join('')) : ''}</div><p class="note">${esc(t('rolesNote'))}</p>`;
    }
    let body = '';
    if (a.tab === 'log') {
      const all = Object.values(S.log).flatMap(d => Object.values(d)).filter(Boolean).sort((x, y) => y.at.localeCompare(x.at));
      const q = a.logQ.toLowerCase(); const list = all.filter(l => !q || [uName(l.by), t('act_' + l.act), l.tgt].join(' ').toLowerCase().includes(q)).slice(0, 400);
      return head(t('adm_log')) + `<section class="pn gl"><h2>${esc(t('adm_log'))}<small>${all.length}</small></h2><div style="margin-bottom:12px;max-width:360px">${fld(t('search'), `<input type="search" id="logQ" class="in" data-in="logQ" value="${esc(a.logQ)}">`)}</div><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('dateTime'))}</th><th>${esc(t('user'))}</th><th>${esc(t('action'))}</th><th>${esc(t('details'))}</th></tr></thead><tbody>${list.map(l => `<tr><td class="num" style="white-space:nowrap">${esc(fmtDT(l.at))}</td><td>${esc(uName(l.by))}</td><td>${esc(t('act_' + l.act))}</td><td class="muted">${esc(l.tgt)}</td></tr>`).join('') || `<tr><td colspan="4" class="empty">—</td></tr>`}</tbody></table></div></section>`;
    }
    if (a.tab === 'settings') { const s = settings(); return head(t('adm_settings')) + `<div class="cols eq"><section class="pn gl"><h2>${esc(t('logoAndName'))}</h2><div class="logo-prev"><div class="logo-slot"></div><div style="display:flex;flex-direction:column;gap:8px"><label class="btn">${esc(t('uploadLogo'))}<input type="file" accept="image/*" id="logoIn" hidden></label>${s.logo ? `<button class="btn danger sm" data-act="rmLogo">${esc(t('removeLogo'))}</button>` : ''}</div></div><p class="note">${esc(t('logoNote'))}</p>
      <form id="setF" class="grid2" style="margin-top:14px">${fld(t('factoryName'), `<input class="in" name="factory" value="${esc(s.factory || 'NURIELI')}">`)}${fld(t('shiftH'), `<input type="number" class="in" name="shiftH" min="1" max="24" step="0.5" value="${esc(s.shiftH || 9)}">`)}${fld(t('shiftsN'), `<select class="in" name="shifts">${[1, 2, 3].map(n => opt(n, n, nShifts())).join('')}</select>`)}<div class="full">${fld(t('waNum'), `<input class="in" name="waMaint" type="tel" dir="ltr" inputmode="tel" placeholder="050-1234567" value="${esc(s.waMaint || '')}">`)}<p class="note" style="margin:4px 0 0">${esc(t('waNumNote'))}</p></div><div class="full"><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form></section>
      <section class="pn gl"><h2>${esc(t('dataMgmt'))}</h2><p class="muted" style="margin-top:0">${esc(t(B.mode !== 'local' ? 'modeDbNote' : 'modeLocalNote'))}</p>${me()?.owner ? `<form id="ownF" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px">${fld(t('ownerPinNew'), `<input class="in" name="p1" type="password" inputmode="numeric" minlength="4" required dir="ltr" autocomplete="new-password">`)}<button class="btn" type="submit">${esc(t('save'))}</button></form>` : ''}<div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start"><button class="btn" data-act="backup">⬇ ${esc(t('backup'))}</button>${me()?.owner ? `<button class="btn" data-act="loadDemoAdmin">${esc(t('loadDemo'))}</button>` : ''}<button class="btn danger" data-act="wipe">${esc(t('wipe'))}</button></div><div class="prog" id="wprog" hidden><i style="width:0"></i></div></section></div>`; }
    return '';
  },
  after() {
    const li = $('#logoIn'); if (li) li.onchange = async () => { const f = li.files[0]; if (!f) return; try { const d = await imgToData(f, 600); await B.setSettings({ logo: d }); toast(t('saved'), 'ok'); logAct('settings', 'logo'); } catch { toast(t('imgErr'), 'bad'); } };
    const sf = $('#setF'); if (sf) sf.onsubmit = async e => { e.preventDefault(); await B.setSettings({ factory: sf.factory.value.trim() || 'NURIELI', shiftH: Math.min(24, Math.max(1, +sf.shiftH.value || 9)), shifts: +sf.shifts.value || 2, waMaint: sf.waMaint.value.trim() }); toast(t('saved'), 'ok'); logAct('settings', 'general'); };
    const of = $('#ownF'); if (of) of.onsubmit = async e => { e.preventDefault(); const own = Object.values(S.users).find(x => x.owner) || (me().owner ? me() : null); if (!own) return toast(t('ownerOnly'), 'bad'); if (!me().owner) return toast(t('ownerOnly'), 'bad'); if (B.mode === 'fb') { if (!(await FB.changeOwnPin(of.p1.value.trim()))) return; } else await B.put('users', own.id, { ...own, pin: await hashPin(of.p1.value.trim()) }); of.reset(); toast(t('saved'), 'ok'); logAct('settings', 'owner password'); };
    renderLogo();
  },
};

function depForm(id) {
  const d = S.deps[id] || { name: {} };
  const b = modal(`${mhead(id ? t('editDep') : t('addDep'))}<form id="df"><div class="mb"><div class="grid2">${fld(t('code'), `<input class="in" name="code" required maxlength="8" value="${esc(d.code || '')}" dir="ltr" autofocus>`, 1)}${fld(t('sortOrder'), `<input type="number" class="in" name="order" value="${esc(d.order ?? depList().length)}">`)}${fld('שם בעברית', `<input class="in" name="he" value="${esc(d.name.he || '')}" dir="rtl">`)}${fld('الاسم بالعربية', `<input class="in" name="ar" value="${esc(d.name.ar || '')}" dir="rtl">`)}${fld('Name in English', `<input class="in" name="en" value="${esc(d.name.en || '')}" dir="ltr">`)}<div class="full">${fld(t('depIcon'), `<div class="icpick" id="icpick"></div><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><label class="btn sm">${esc(t('uploadIcon'))}<input type="file" accept="image/*" id="icup" hidden></label><button type="button" class="btn sm ghost" id="icnone">${esc(t('noIcon'))}</button></div>`)}<p class="note">${esc(t('depIconNote'))}</p></div></div><p class="note">${esc(t('depNameNote'))}</p></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`);
  const F = $('#df', b); let icon = d.icon || '';
  const drawIc = () => { $('#icpick', b).innerHTML = Object.keys(DEP_ICONS).map(k => `<button type="button" class="icb ${icon === 'b:' + k ? 'on' : ''}" data-ic="b:${k}" aria-label="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${DEP_ICONS[k]}</svg></button>`).join('') + (icon.startsWith('data:image/') ? `<button type="button" class="icb on" data-ic="${esc(icon)}"><img alt="" src="${esc(icon)}"></button>` : ''); };
  drawIc();
  $('#icpick', b).onclick = e => { const x = e.target.closest('[data-ic]'); if (x) { icon = x.dataset.ic; drawIc(); } };
  $('#icnone', b).onclick = () => { icon = ''; drawIc(); };
  $('#icup', b).onchange = async () => { const f = $('#icup', b).files[0]; if (!f) return; try { icon = await imgToData(f, 256); drawIc(); } catch { toast(t('imgErr'), 'bad'); } };
  F.onsubmit = async e => { e.preventDefault(); const name = { he: F.he.value.trim(), ar: F.ar.value.trim(), en: F.en.value.trim() }; if (!name.he && !name.ar && !name.en) return toast(t('nameReq'), 'bad'); const nid = id || uid('d-'); closeModal(); try { await B.put('deps', nid, { ...d, id: nid, code: F.code.value.trim().toUpperCase(), order: +F.order.value || 0, name, icon, active: true }); toast(t('saved'), 'ok'); logAct(id ? 'depEdit' : 'depAdd', name.he || name.en || name.ar); } catch { } };
}
function machForm(id, depPre) {
  const m = S.machines[id] || { active: true, products: [], depId: depPre || undefined };
  if (!depList().length) return toast(t('noDeps'), 'bad');
  const ops = Object.values(S.users).filter(u => u.role === 'operator' && u.active !== false);
  const b = modal(`${mhead(id ? t('editMachine') : t('addMachine'))}<form id="mf"><div class="mb"><div class="grid2">
    ${fld(t('code'), `<input class="in" name="code" required maxlength="12" value="${esc(m.code || '')}" dir="ltr" autofocus>`, 1)}
    ${fld(t('machineName'), `<input class="in" name="name" required value="${esc(m.name || '')}">`, 1)}
    ${fld(t('department'), `<select class="in" name="dep" required>${depOpts(m.depId)}</select>`, 1)}
    ${fld(t('plannedShifts'), `<select class="in" name="shifts">${[...Array(nShifts())].map((_, i) => opt(i + 1, i + 1, m.shifts || nShifts())).join('')}</select>`)}
    <label class="fld full"><span style="display:flex;gap:10px;align-items:center;min-height:42px;color:var(--ink)"><input type="checkbox" name="active" ${m.active !== false ? 'checked' : ''} style="width:20px;height:20px"> ${esc(t('activeMachine'))}</span></label>
    <div class="full">${fld(t('machProducts'), `<div class="chips-in" id="pchips"></div><div style="display:flex;gap:8px;margin-top:8px"><input class="in" id="pnew" placeholder="${esc(t('productAddPh'))}"><button type="button" class="btn" id="padd">＋</button></div>`)}<p class="note">${esc(t('machProductsNote'))}</p></div>
    <div class="full varbox">${fld(t('varField'), `<input class="in" id="vlab" maxlength="30" value="${esc(m.varLabel || '')}" placeholder="${esc(t('varFieldPh'))}">`)}<div id="vopts" ${m.varLabel ? '' : 'hidden'}><span style="font-size:12.5px;color:var(--ink2)">${esc(t('varOpts'))}</span><div class="chips-in" id="vchips" style="margin-top:6px"></div><div style="display:flex;gap:8px;margin-top:8px"><input class="in" id="vnew" placeholder="${esc(t('varOptPh'))}"><button type="button" class="btn" id="vadd">＋</button></div></div><p class="note">${esc(t('varNote'))}</p></div>
    <div class="full">${fld(t('assignedWorkers'), `<div class="wgrid" id="wlist"></div>`)}<p class="note">${esc(t('assignNote'))}</p></div>
  </div></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`, true);
  const F = $('#mf', b); let prods = [...(m.products || [])];
  const drawP = () => { $('#pchips', b).innerHTML = prods.length ? prods.map((p, i) => `<span class="tag big">${esc(p)}<button type="button" data-pi="${i}" aria-label="${esc(t('delete'))}">✕</button></span>`).join('') : `<span class="muted" style="font-size:13px">${esc(t('noProducts'))}</span>`; };
  const addP = () => { const v = $('#pnew', b).value.trim(); if (v && !prods.includes(v)) prods.push(v); $('#pnew', b).value = ''; drawP(); $('#pnew', b).focus(); };
  $('#padd', b).onclick = addP; $('#pnew', b).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addP(); } };
  $('#pchips', b).onclick = e => { const x = e.target.closest('[data-pi]'); if (x) { prods.splice(+x.dataset.pi, 1); drawP(); } };
  const assigned = new Set(id ? workersOf(id).map(u => u.id) : []);
  const drawW = () => { const dep = F.dep.value; const list = ops.slice().sort((x, y) => (y.depId === dep) - (x.depId === dep) || x.name.localeCompare(y.name)); $('#wlist', b).innerHTML = list.length ? list.map(u => `<label class="wbox"><input type="checkbox" value="${esc(u.id)}" ${assigned.has(u.id) ? 'checked' : ''}><span><b>${esc(u.name)}</b><small>${esc(u.depId ? depName(u.depId) : '—')} · ${(u.machineIds || []).filter(x => x !== id).length} ${esc(t('otherMach'))}</small></span></label>`).join('') : `<span class="muted" style="font-size:13px">${esc(t('noWorkersYet'))}</span>`; };
  $('#wlist', b).onchange = e => { if (e.target.type === 'checkbox') e.target.checked ? assigned.add(e.target.value) : assigned.delete(e.target.value); };
  drawP(); drawW(); F.dep.onchange = drawW;
  let vopts = [...(m.varOpts || [])];
  const drawV = () => { $('#vchips', b).innerHTML = vopts.length ? vopts.map((p, i) => `<span class="tag big">${esc(p)}<button type="button" data-vi="${i}" aria-label="${esc(t('delete'))}">✕</button></span>`).join('') : `<span class="muted" style="font-size:13px">${esc(t('varFree'))}</span>`; };
  const addV = () => { const v = $('#vnew', b).value.trim(); if (v && !vopts.includes(v)) vopts.push(v); $('#vnew', b).value = ''; drawV(); $('#vnew', b).focus(); };
  drawV(); $('#vadd', b).onclick = addV; $('#vnew', b).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addV(); } };
  $('#vchips', b).onclick = e => { const x = e.target.closest('[data-vi]'); if (x) { vopts.splice(+x.dataset.vi, 1); drawV(); } };
  $('#vlab', b).oninput = () => { $('#vopts', b).hidden = !$('#vlab', b).value.trim(); };
  $('#vlab', b).onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  F.onsubmit = async e => {
    e.preventDefault();
    if ($('#pnew', b).value.trim()) addP();
    if ($('#vnew', b).value.trim()) addV();
    const varLabel = $('#vlab', b).value.trim();
    const code = F.code.value.trim().toUpperCase(); if (Object.values(S.machines).some(x => x.code === code && x.id !== id)) return toast(t('codeTaken'), 'bad');
    const nid = id || 'm-' + code.toLowerCase().replace(/[^a-z0-9-]/g, '') + '-' + Math.random().toString(36).slice(2, 5);
    closeModal();
    try {
      await B.put('machines', nid, { ...m, id: nid, code, name: F.name.value.trim(), depId: F.dep.value, products: prods, varLabel, varOpts: varLabel ? vopts : [], shifts: +F.shifts.value || nShifts(), active: F.active.checked, created: m.created || today() });
      for (const u of ops) {
        const has = (u.machineIds || []).includes(nid), want = assigned.has(u.id);
        if (has !== want) await B.put('users', u.id, { ...u, machineIds: want ? [...(u.machineIds || []), nid] : u.machineIds.filter(x => x !== nid) });
      }
      toast(t('saved'), 'ok'); logAct(id ? 'machEdit' : 'machAdd', `${code} ${F.name.value.trim()} · ${prods.join(', ')} · ${[...assigned].map(uName).join(', ')}`);
    } catch { }
  };
}
function userForm(id, depPre) {
  const u = S.users[id] || { role: 'operator', active: true, machineIds: [], depId: depPre || null };
  const b = modal(`${mhead(id ? t('editUser') : t('addUser'))}<form id="uf"><div class="mb"><div class="grid2">${fld(t('fullName'), `<input class="in" name="name" required value="${esc(u.name || '')}" autofocus>`, 1)}${fld(t('username'), `<input class="in" name="username" required value="${esc(u.username || '')}" dir="ltr" autocomplete="off">`, 1)}${fld(t('role'), `<select class="in" name="role">${ROLES.map(r => opt(r, t('role_' + r), u.role)).join('')}</select>`, 1)}${fld(t('department'), `<select class="in" name="dep">${opt('', '—', u.depId || '')}${depOpts(u.depId || '')}</select>`)}${fld(t('pin') + (id ? ' · ' + t('pinKeep') : ''), `<input class="in" name="pin" type="password" inputmode="numeric" minlength="4" ${id ? '' : 'required'} dir="ltr" autocomplete="new-password">`, !id)}<label style="display:flex;gap:10px;align-items:center;align-self:end;min-height:42px"><input type="checkbox" name="active" ${u.active !== false ? 'checked' : ''} style="width:20px;height:20px"> ${esc(t('activeUser'))}</label><div class="full" id="umach"></div></div></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`, true);
  const F = $('#uf', b);
  const fillM = () => { const show = F.role.value === 'operator'; const sel = new Set($$('#umach input:checked', b).map(i => i.value).concat(u.machineIds || [])); $('#umach', b).innerHTML = show ? `<span style="font-size:12.5px;color:var(--ink2)">${esc(t('myMachines'))}</span><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px;margin-top:6px">${machList().sort((x, y) => (y.depId === F.dep.value) - (x.depId === F.dep.value)).map(m => `<label style="display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--line);border-radius:8px"><input type="checkbox" value="${esc(m.id)}" ${sel.has(m.id) ? 'checked' : ''}> ${esc(m.code)} · ${esc(m.name)}<small class="muted" style="margin-inline-start:auto">${esc(depName(m.depId))}</small></label>`).join('')}</div>` : (F.role.value !== 'admin' && !F.dep.value ? `<p class="note">${esc(t('depReqRole'))}</p>` : ''); };
  fillM(); F.role.onchange = fillM; F.dep.onchange = fillM;
  F.onsubmit = async e => {
    e.preventDefault();
    const username = F.username.value.trim().toLowerCase();
    if (Object.values(S.users).some(x => x.username === username && x.id !== id)) return toast(t('userTaken'), 'bad');
    if (!['admin', 'maint'].includes(F.role.value) && !F.dep.value) return toast(t('depReqRole'), 'bad');
    if (id === session && (F.role.value !== 'admin' || !F.active.checked)) return toast(t('selfLock'), 'bad');
    const nid = id || uid('u-');
    const rec = { ...u, id: nid, name: F.name.value.trim(), username, role: F.role.value, depId: F.dep.value || null, machineIds: F.role.value === 'operator' ? $$('#umach input:checked', b).map(i => i.value) : [], active: F.active.checked };
    if (B.mode === 'fb') {
      const btn = $('#uf button[type=submit]', b); btn.disabled = true;
      try { await FB.saveUser(id ? u : null, rec, F.pin.value.trim()); closeModal(); toast(t('saved'), 'ok'); logAct(id ? 'userEdit' : 'userAdd', `${rec.username} (${rec.role})`); }
      catch (e) { btn.disabled = false; toast(e && e.code === 'bad-username' ? t('badUsername') : e && e.code === 'pin-required' ? t('pinRequired') : e && /weak-password/.test(e.code) ? t('pinWeak') : t('saveErr') + (e && e.code ? ' (' + e.code + ')' : ''), 'bad'); }
      return;
    }
    if (F.pin.value.trim()) rec.pin = await hashPin(F.pin.value.trim());
    closeModal(); try { await B.put('users', nid, rec); toast(t('saved'), 'ok'); logAct(id ? 'userEdit' : 'userAdd', `${rec.username} (${rec.role})`); } catch { }
  };
}
