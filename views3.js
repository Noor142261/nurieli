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
function agg(a, b) {
  const days = dayList(a, b), prod = days.flatMap(prodOn);
  const r = { days, prod, qty: sum(prod, x => x.qty), rej: sum(prod, x => x.rej), byDep: {}, byM: {}, byDay: {}, down: 0, byReason: {}, stopDays: {}, downByM: {}, downByDep: {}, probs: [], pByM: {}, pByStatus: {}, pByDep: {}, updates: 0, runDays: 0, bySh: {} };
  for (const x of prod) { r.byDep[x.dep] = (r.byDep[x.dep] || 0) + (+x.qty || 0); r.byDay[x.date] = (r.byDay[x.date] || 0) + (+x.qty || 0); const o = r.byM[x.m] ||= { q: 0, r: 0 }; o.q += +x.qty || 0; o.r += +x.rej || 0; r.bySh[x.sh || 1] = (r.bySh[x.sh || 1] || 0) + (+x.qty || 0); }
  for (const d of days) for (const e of Object.values(statusMap(d))) {
    r.updates++;
    if (e.s === 'run') r.runDays++;
    if (e.s !== 'stop') continue;
    const h = +e.downH || 0; r.down += h;
    const k = e.reason || 'other'; r.byReason[k] = (r.byReason[k] || 0) + h;
    r.stopDays[e.m] = (r.stopDays[e.m] || 0) + 1; r.downByM[e.m] = (r.downByM[e.m] || 0) + h; r.downByDep[e.dep] = (r.downByDep[e.dep] || 0) + h;
  }
  r.probs = Object.values(S.problems).filter(p => p.at.slice(0, 10) >= a && p.at.slice(0, 10) <= b);
  for (const p of r.probs) { r.pByM[p.m] = (r.pByM[p.m] || 0) + 1; r.pByStatus[p.status] = (r.pByStatus[p.status] || 0) + 1; r.pByDep[p.dep] = (r.pByDep[p.dep] || 0) + 1; }
  const res = r.probs.filter(p => p.resolvedAt);
  r.closed = res.length; r.mttr = res.length ? sum(res, p => (new Date(p.resolvedAt) - new Date(p.at)) / 36e5) / res.length : 0;
  r.rejPct = r.qty ? r.rej / r.qty * 100 : 0;
  return r;
}
function delta(cur, prev, goodUp) {
  if (!prev) return `<span class="muted">${esc(t('noPrev'))}</span>`;
  const d = (cur - prev) / prev * 100; const up = d >= 0; const good = goodUp ? up : !up;
  return `<span style="color:${Math.abs(d) < .5 ? 'var(--ink3)' : good ? '#8ff3bd' : '#ff8a95'}" class="num">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%</span> <span class="muted">${esc(t('vsPrev'))}</span>`;
}
let REP = null;
ROUTES.reports = {
  html() {
    const u = UI.rep, R = repRange(), cur = agg(R.a, R.b), prev = agg(R.pa, R.pb); REP = { R, cur, prev, ws: workerStats(R.a, R.b, null) };
    const deps = depList(), ms = machList();
    const per = ['day', 'week', 'month', 'custom'].map(k => `<button class="${u.per === k ? 'on' : ''}" data-act="repPer" data-id="${k}">${esc(t('per_' + k))}</button>`).join('');
    const ctl = u.per === 'custom' ? `${fld(t('from'), `<input type="date" class="in" data-ch="repF" data-k="from" value="${esc(R.a)}" max="${today()}">`)}${fld(t('to'), `<input type="date" class="in" data-ch="repF" data-k="to" value="${esc(R.b)}" max="${today()}">`)}` : fld(t(u.per === 'month' ? 'monthOf' : u.per === 'week' ? 'weekEnding' : 'date'), `<input type="date" class="in" data-ch="repF" data-k="anchor" value="${esc(u.anchor)}" max="${today()}">`);
    const rowsM = ms.map(m => ({ m, q: cur.byM[m.id]?.q || 0, r: cur.byM[m.id]?.r || 0, sd: cur.stopDays[m.id] || 0, dh: cur.downByM[m.id] || 0, p: cur.pByM[m.id] || 0 }));
    return ph(t('repTitle'), 'REPORTS', '', `<div class="seg">${per}</div>`) +
      `<div class="filters gl">${ctl}<div class="tools" style="margin-inline-start:auto"><button class="btn" data-act="expXlsx">⬇ Excel</button><button class="btn" data-act="expPdf">⬇ PDF</button></div></div>
      <div id="repBody">
      <div class="pn gl" style="margin-bottom:14px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><div><b style="font:700 18px var(--fnum);letter-spacing:.12em">${esc(settings().factory || 'NURIELI')}</b> · ${esc(t('per_' + u.per))}<div class="num" style="font-size:20px;font-weight:700;margin-top:2px">${esc(fmtD(R.a))} – ${esc(fmtD(R.b))} ${esc(R.b.slice(0, 4))}</div></div><div class="muted" style="font-size:12.5px">${esc(t('comparedTo'))}: <span class="num">${esc(fmtD(R.pa))} – ${esc(fmtD(R.pb))}</span><br>${esc(t('generated'))}: <span class="num">${esc(fmtDT(nowISO()))}</span> · ${esc(me()?.name || '')}</div></div>
      <div class="kpis">
        ${kpi('blue', t('totalProduced'), fmtN(cur.qty), delta(cur.qty, prev.qty, true))}
        ${kpi('', t('machDaysRun'), cur.runDays, `${esc(t('ofReported', cur.updates))} · ${delta(cur.runDays, prev.runDays, true)}`)}
        ${kpi('stop', t('downtime'), fmtN(cur.down) + '<small style="font-size:.45em"> ' + esc(t('hrs')) + '</small>', delta(cur.down, prev.down, false))}
        ${kpi('', t('avgDaily'), fmtN(cur.qty / Math.max(1, Object.keys(cur.byDay).length)), nShifts() > 1 ? [...Array(nShifts())].map((_, i) => `${esc(shName(i + 1))}: <span class="num">${fmtN(cur.bySh[i + 1] || 0)}</span>`).join(' · ') : esc(t('avgDailySub')))}
        ${kpi('stop', t('probOpened'), cur.probs.length, delta(cur.probs.length, prev.probs.length, false))}
        ${kpi('run', t('probClosed'), cur.closed, esc(t('stillOpen', (cur.pByStatus.open || 0) + (cur.pByStatus.progress || 0))))}
        ${kpi('', t('mttr'), cur.closed ? fmtN(cur.mttr) + '<small style="font-size:.45em"> ' + esc(t('hrs')) + '</small>' : '—', esc(t('mttrSub')))}
        ${kpi('none', t('openNow'), openProblems().length, esc(t('openNowSub')))}
      </div>
      <div class="cols eq">
        <section class="pn gl"><h2>${esc(t('trend'))}<small>${esc(t('units'))}</small></h2><div class="fig"><canvas id="rTrend"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('cmpDep'))}<small>${esc(t('units'))}</small></h2><div class="fig"><canvas id="rDep"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('prodByMachine'))}<small>${esc(t('units'))}</small></h2><div class="fig tall"><canvas id="rMach"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('downByReason'))}<small>${esc(t('hrs'))}</small></h2><div class="fig tall"><canvas id="rDown"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('mostFailing'))}<small>${esc(t('probCount'))}</small></h2><div class="fig tall"><canvas id="rFail"></canvas></div></section>
        <section class="pn gl"><h2>${esc(t('probByStatus'))}<small>${esc(t('probCount'))}</small></h2><div class="fig tall"><canvas id="rPs"></canvas></div></section>
      </div>
      <section class="pn gl" style="margin-bottom:14px"><h2>${esc(t('workersPerf'))}<small>${esc(t('allMachines'))}</small></h2>${workerBlock(REP.ws, 'rw')}</section>
      <section class="pn gl" style="margin-bottom:14px"><h2>${esc(t('byDep'))}</h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('department'))}</th><th class="n">${esc(t('produced'))}</th><th class="n">${esc(t('prevPeriod'))}</th><th class="n">${esc(t('change'))}</th><th class="n">${esc(t('downtime'))} (${esc(t('hrs'))})</th><th class="n">${esc(t('nav_problems'))}</th></tr></thead><tbody>${deps.map(d => { const c = cur.byDep[d.id] || 0, p = prev.byDep[d.id] || 0; return `<tr><td>${esc(depName(d.id))}</td><td class="n">${fmtN(c)}</td><td class="n muted">${fmtN(p)}</td><td class="n">${p ? ((c - p) / p * 100 >= 0 ? '+' : '') + ((c - p) / p * 100).toFixed(1) + '%' : '—'}</td><td class="n">${fmtN(cur.downByDep[d.id] || 0)}</td><td class="n">${cur.pByDep[d.id] || 0}</td></tr>`; }).join('')}<tr><td><b>${esc(t('factoryTotal'))}</b></td><td class="n"><b>${fmtN(cur.qty)}</b></td><td class="n muted">${fmtN(prev.qty)}</td><td class="n"><b>${prev.qty ? ((cur.qty - prev.qty) / prev.qty * 100).toFixed(1) + '%' : '—'}</b></td><td class="n"><b>${fmtN(cur.down)}</b></td><td class="n"><b>${cur.probs.length}</b></td></tr></tbody></table></div></section>
      <section class="pn gl"><h2>${esc(t('byMachine'))}</h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('machine'))}</th><th>${esc(t('department'))}</th><th class="n">${esc(t('produced'))}</th><th class="n">${esc(t('stopDays'))}</th><th class="n">${esc(t('downtime'))} (${esc(t('hrs'))})</th><th class="n">${esc(t('nav_problems'))}</th></tr></thead><tbody>${rowsM.map(r => `<tr class="cl" data-act="openMachine" data-id="${esc(r.m.id)}"><td>${esc(r.m.code)} · ${esc(r.m.name)}</td><td>${esc(depName(r.m.depId))}</td><td class="n">${fmtN(r.q)}</td><td class="n">${r.sd}</td><td class="n">${fmtN(r.dh)}</td><td class="n">${r.p}</td></tr>`).join('')}</tbody></table></div></section>
      </div>`;
  },
  after() {
    if (!REP) return; const { cur, prev, R } = REP; const deps = depList();
    const short = s => s.length > 22 ? s.slice(0, 21) + '…\u200E' : s; const rtl = lang !== 'en';
    mkChart('rTrend', { type: R.n > 1 ? 'line' : 'bar', data: { labels: cur.days.map(fmtD), datasets: [{ label: t('produced'), data: cur.days.map(d => cur.byDay[d] || 0), borderColor: C.blue, backgroundColor: R.n > 1 ? 'rgba(51,140,237,.14)' : C.blue, fill: true, cubicInterpolationMode: 'monotone', borderWidth: 2, pointRadius: R.n > 31 ? 0 : 3, borderRadius: 4, maxBarThickness: 60 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true } } } });
    mkChart('rDep', { type: 'bar', data: { labels: deps.map(d => depName(d.id)), datasets: [barDS(t('curPeriod'), deps.map(d => cur.byDep[d.id] || 0), C.blue), barDS(t('prevPeriod'), deps.map(d => prev.byDep[d.id] || 0), C.orange)] }, options: { plugins: { legend: { position: 'top', align: 'end' } }, scales: { x: { reverse: rtl }, y: { beginAtZero: true, position: rtl ? 'right' : 'left' } } } });
    const mTop = Object.entries(cur.byM).sort((a, b) => b[1].q - a[1].q).slice(0, 12);
    mkChart('rMach', { type: 'bar', data: { labels: mTop.map(([id]) => short(mLabel(id))), datasets: [barDS(t('produced'), mTop.map(x => x[1].q), C.blue, { borderSkipped: 'start', maxBarThickness: 22 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } });
    const rs = Object.entries(cur.byReason).sort((a, b) => b[1] - a[1]);
    mkChart('rDown', { type: 'bar', data: { labels: rs.map(([k]) => t('sr_' + k)), datasets: [barDS(t('downtime'), rs.map(x => x[1]), C.orange, { maxBarThickness: 22 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } });
    const fl = Object.entries(cur.pByM).sort((a, b) => b[1] - a[1] || (cur.stopDays[b[0]] || 0) - (cur.stopDays[a[0]] || 0)).slice(0, 10);
    mkChart('rFail', { type: 'bar', data: { labels: fl.map(([id]) => short(mLabel(id))), datasets: [barDS(t('probCount'), fl.map(x => x[1]), C.violet, { maxBarThickness: 22 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: c => t('stopDays') + ': ' + (cur.stopDays[fl[c.dataIndex][0]] || 0) } } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl, ticks: { precision: 0 } }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } });
    if (REP.ws.length) workerCharts(REP.ws, 'rw');
    mkChart('rPs', { type: 'bar', data: { labels: PSTAT.map(s => t('ps_' + s)), datasets: [barDS(t('probCount'), PSTAT.map(s => cur.pByStatus[s] || 0), [C.stop, C.warn, C.run, C.none], { maxBarThickness: 60 })] }, options: { plugins: { legend: { display: false } }, scales: { x: { reverse: rtl }, y: { beginAtZero: true, position: rtl ? 'right' : 'left', ticks: { precision: 0 } } } } });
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
const fileStamp = () => { const { R } = REP; return `NURIELI_${UI.rep.per}_${R.a}_${R.b}`; };
async function expXlsx() {
  if (!REP) return; toast(t('preparing'));
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); } catch { return toast(t('exportErr'), 'bad'); }
  const { R, cur, prev } = REP, wb = XLSX.utils.book_new();
  const sheet = (name, rows) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(40, Math.max(10, ...rows.map(r => String(r[i] ?? '').length + 2))) })); if (lang !== 'en') ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, name); };
  sheet(t('xSummary'), [[t('metric'), t('curPeriod'), t('prevPeriod')], [t('period'), `${R.a} – ${R.b}`, `${R.pa} – ${R.pb}`], [t('totalProduced'), cur.qty, prev.qty], ...[...Array(nShifts())].map((_, i) => [t('produced') + ' · ' + shName(i + 1), cur.bySh[i + 1] || 0, prev.bySh[i + 1] || 0]), [t('machDaysRun'), cur.runDays, prev.runDays], [t('downtime') + ' (' + t('hrs') + ')', cur.down, prev.down], [t('probOpened'), cur.probs.length, prev.probs.length], [t('probClosed'), cur.closed, prev.closed], [t('mttr') + ' (' + t('hrs') + ')', +cur.mttr.toFixed(1), +prev.mttr.toFixed(1)]]);
  sheet(t('byDep'), [[t('department'), t('produced'), t('prevPeriod'), t('downtime') + ' (' + t('hrs') + ')', t('nav_problems')], ...depList().map(d => [depName(d.id), cur.byDep[d.id] || 0, prev.byDep[d.id] || 0, cur.downByDep[d.id] || 0, cur.pByDep[d.id] || 0])]);
  sheet(t('byMachine'), [[t('code'), t('machine'), t('department'), t('produced'), t('stopDays'), t('downtime') + ' (' + t('hrs') + ')', t('nav_problems')], ...machList().map(m => [m.code, m.name, depName(m.depId), cur.byM[m.id]?.q || 0, cur.stopDays[m.id] || 0, cur.downByM[m.id] || 0, cur.pByM[m.id] || 0])]);
  sheet(t('xProd'), [[t('date'), t('shift'), t('time'), t('department'), t('code'), t('machine'), t('operator'), t('product'), t('detail'), t('qty'), t('notes')], ...cur.prod.sort((a, b) => (a.at || '').localeCompare(b.at || '')).map(x => [x.date, x.sh || 1, fmtT(x.at), depName(x.dep), S.machines[x.m]?.code || '', S.machines[x.m]?.name || '', x.op, x.product, x.var ? `${x.varL || ''} ${x.var}`.trim() : '', x.qty, x.notes || ''])]);
  const st = []; for (const d of cur.days) for (const e of Object.values(statusMap(d))) st.push([d, e.sh || 1, fmtT(e.at), depName(e.dep), S.machines[e.m]?.code || '', S.machines[e.m]?.name || '', t('st_' + e.s), e.s === 'stop' ? t('sr_' + (e.reason || 'other')) : '', e.downH || 0, e.op || '', uName(e.by), e.notes || '']);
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
ROUTES.admin = {
  html() {
    const a = UI.adm;
    const tabs = ['deps', 'machines', 'users', 'log', 'settings'].map(k => `<button class="${a.tab === k ? 'on' : ''}" data-act="admTab" data-id="${k}">${esc(t('adm_' + k))}</button>`).join('');
    let body = '';
    if (a.tab === 'deps') body = `<section class="pn gl"><h2>${esc(t('adm_deps'))}<button class="btn pri sm" data-act="depForm">＋ ${esc(t('addDep'))}</button></h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('code'))}</th><th>עברית</th><th>العربية</th><th>English</th><th class="n">${esc(t('machinesW'))}</th><th></th></tr></thead><tbody>${depList().map(d => `<tr><td class="num"><span style="display:inline-flex;align-items:center;gap:8px">${depIcon(d.id, 'sm')}${esc(d.code)}</span></td><td>${esc(d.name?.he)}</td><td>${esc(d.name?.ar)}</td><td>${esc(d.name?.en)}</td><td class="n">${machList(d.id).length}</td><td style="white-space:nowrap"><button class="btn sm" data-act="depForm" data-id="${esc(d.id)}">${esc(t('edit'))}</button> <button class="btn sm danger" data-act="delDep" data-id="${esc(d.id)}">${esc(t('delete'))}</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">${esc(t('noDeps'))}</td></tr>`}</tbody></table></div></section>`;
    if (a.tab === 'machines') body = `<section class="pn gl"><h2>${esc(t('adm_machines'))}<button class="btn pri sm" data-act="machForm">＋ ${esc(t('addMachine'))}</button></h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('code'))}</th><th>${esc(t('machineName'))}</th><th>${esc(t('department'))}</th><th>${esc(t('machProducts'))}</th><th>${esc(t('assignedWorkers'))}</th><th>${esc(t('active'))}</th><th></th></tr></thead><tbody>${Object.values(S.machines).sort((x, y) => depOrder(x.depId) - depOrder(y.depId) || (x.code || '').localeCompare(y.code || '', 'en', { numeric: true })).map(m => `<tr><td class="num">${esc(m.code)}</td><td>${esc(m.name)}</td><td>${esc(depName(m.depId))}</td><td>${(m.products || []).length ? (m.products || []).map(p => `<span class="tag">${esc(p)}</span>`).join(' ') : `<span class="muted">—</span>`}${m.varLabel ? `<div class="muted" style="font-size:12px;margin-top:4px">＋ ${esc(m.varLabel)}${(m.varOpts || []).length ? ': ' + esc(m.varOpts.join(' / ')) : ''}</div>` : ''}</td><td>${esc(workersOf(m.id).map(u => u.name).join(', ') || '—')}</td><td>${m.active === false ? `<span class="chip ps-closed">${esc(t('no'))}</span>` : `<span class="chip ps-resolved">${esc(t('yes'))}</span>`}</td><td style="white-space:nowrap"><button class="btn sm" data-act="machForm" data-id="${esc(m.id)}">${esc(t('edit'))}</button> <button class="btn sm danger" data-act="delMach" data-id="${esc(m.id)}">${esc(t('delete'))}</button></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${esc(t('noMachines'))}</td></tr>`}</tbody></table></div></section>`;
    if (a.tab === 'users') body = `<section class="pn gl"><h2>${esc(t('adm_users'))}<button class="btn pri sm" data-act="userForm">＋ ${esc(t('addUser'))}</button></h2><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('fullName'))}</th><th>${esc(t('username'))}</th><th>${esc(t('role'))}</th><th>${esc(t('department'))}</th><th>${esc(t('myMachines'))}</th><th>${esc(t('active'))}</th><th></th></tr></thead><tbody>${Object.values(S.users).sort((x, y) => ROLES.indexOf(x.role) - ROLES.indexOf(y.role) || (x.name || '').localeCompare(y.name || '')).map(u => `<tr><td>${esc(u.name)}</td><td class="num">${esc(u.username)}</td><td>${esc(t('role_' + u.role))}</td><td>${u.depId ? esc(depName(u.depId)) : '—'}</td><td class="num">${(u.machineIds || []).map(id => esc(S.machines[id]?.code || '')).join(', ') || '—'}</td><td>${u.active === false ? `<span class="chip ps-closed">${esc(t('no'))}</span>` : `<span class="chip ps-resolved">${esc(t('yes'))}</span>`}</td><td style="white-space:nowrap"><button class="btn sm" data-act="userForm" data-id="${esc(u.id)}">${esc(t('edit'))}</button> ${u.id !== session ? `<button class="btn sm danger" data-act="delUser" data-id="${esc(u.id)}">${esc(t('delete'))}</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="note">${esc(t('rolesNote'))}</p></section>`;
    if (a.tab === 'log') {
      const all = Object.values(S.log).flatMap(d => Object.values(d)).filter(Boolean).sort((x, y) => y.at.localeCompare(x.at));
      const q = a.logQ.toLowerCase(); const list = all.filter(l => !q || [uName(l.by), t('act_' + l.act), l.tgt].join(' ').toLowerCase().includes(q)).slice(0, 400);
      body = `<section class="pn gl"><h2>${esc(t('adm_log'))}<small>${all.length}</small></h2><div style="margin-bottom:12px;max-width:360px">${fld(t('search'), `<input type="search" id="logQ" class="in" data-in="logQ" value="${esc(a.logQ)}">`)}</div><div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('dateTime'))}</th><th>${esc(t('user'))}</th><th>${esc(t('action'))}</th><th>${esc(t('details'))}</th></tr></thead><tbody>${list.map(l => `<tr><td class="num" style="white-space:nowrap">${esc(fmtDT(l.at))}</td><td>${esc(uName(l.by))}</td><td>${esc(t('act_' + l.act))}</td><td class="muted">${esc(l.tgt)}</td></tr>`).join('') || `<tr><td colspan="4" class="empty">—</td></tr>`}</tbody></table></div></section>`;
    }
    if (a.tab === 'settings') { const s = settings(); body = `<div class="cols eq"><section class="pn gl"><h2>${esc(t('logoAndName'))}</h2><div class="logo-prev"><div class="logo-slot"></div><div style="display:flex;flex-direction:column;gap:8px"><label class="btn">${esc(t('uploadLogo'))}<input type="file" accept="image/*" id="logoIn" hidden></label>${s.logo ? `<button class="btn danger sm" data-act="rmLogo">${esc(t('removeLogo'))}</button>` : ''}</div></div><p class="note">${esc(t('logoNote'))}</p>
      <form id="setF" class="grid2" style="margin-top:14px">${fld(t('factoryName'), `<input class="in" name="factory" value="${esc(s.factory || 'NURIELI')}">`)}${fld(t('shiftH'), `<input type="number" class="in" name="shiftH" min="1" max="24" step="0.5" value="${esc(s.shiftH || 9)}">`)}${fld(t('shiftsN'), `<select class="in" name="shifts">${[1, 2, 3].map(n => opt(n, n, nShifts())).join('')}</select>`)}<div class="full"><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form></section>
      <section class="pn gl"><h2>${esc(t('dataMgmt'))}</h2><p class="muted" style="margin-top:0">${esc(t(B.mode !== 'local' ? 'modeDbNote' : 'modeLocalNote'))}</p>${me()?.owner ? `<form id="ownF" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px">\${fld(t('ownerPinNew'), \`<input class="in" name="p1" type="password" inputmode="numeric" minlength="4" required dir="ltr" autocomplete="new-password">\`)}<button class="btn" type="submit">\${esc(t('save'))}</button></form>` : ''}<div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start"><button class="btn" data-act="backup">⬇ ${esc(t('backup'))}</button>${me()?.owner ? `<button class="btn" data-act="loadDemoAdmin">${esc(t('loadDemo'))}</button>` : ''}<button class="btn danger" data-act="wipe">${esc(t('wipe'))}</button></div><div class="prog" id="wprog" hidden><i style="width:0"></i></div></section></div>`; }
    const nd = depList().length, nm = machList().length, ops = Object.values(S.users).filter(u => u.role === 'operator'), nw = ops.length, na = machList().filter(m => workersOf(m.id).length).length;
    const step = (n, k, done, cnt, sub) => `<button class="step ${done ? 'done' : ''} ${a.tab === k ? 'on' : ''}" data-act="admTab" data-id="${k}"><i>${done ? '✓' : n}</i><span><b>${esc(t('adm_' + k))}</b><small>${sub}</small></span><em class="num">${cnt}</em></button>`;
    const steps = `<div class="steps">${step(1, 'deps', nd > 0, nd, esc(t('step1')))}${step(2, 'machines', nm > 0, nm, esc(t('step2')))}${step(3, 'users', na > 0 && na === nm, `${nw}`, esc(t('step3', na, nm)))}</div>`;
    return ph(t('admTitle'), 'ADMIN', esc(t('admSub')), '') + steps + `<div class="tabs">${tabs}</div>` + body;
  },
  after() {
    const li = $('#logoIn'); if (li) li.onchange = async () => { const f = li.files[0]; if (!f) return; try { const d = await imgToData(f, 600); await B.setSettings({ logo: d }); toast(t('saved'), 'ok'); logAct('settings', 'logo'); } catch { toast(t('imgErr'), 'bad'); } };
    const sf = $('#setF'); if (sf) sf.onsubmit = async e => { e.preventDefault(); await B.setSettings({ factory: sf.factory.value.trim() || 'NURIELI', shiftH: Math.min(24, Math.max(1, +sf.shiftH.value || 9)), shifts: +sf.shifts.value || 2 }); toast(t('saved'), 'ok'); logAct('settings', 'general'); };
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
function machForm(id) {
  const m = S.machines[id] || { active: true, products: [] };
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
function userForm(id) {
  const u = S.users[id] || { role: 'operator', active: true, machineIds: [] };
  const b = modal(`${mhead(id ? t('editUser') : t('addUser'))}<form id="uf"><div class="mb"><div class="grid2">${fld(t('fullName'), `<input class="in" name="name" required value="${esc(u.name || '')}" autofocus>`, 1)}${fld(t('username'), `<input class="in" name="username" required value="${esc(u.username || '')}" dir="ltr" autocomplete="off">`, 1)}${fld(t('role'), `<select class="in" name="role">${ROLES.map(r => opt(r, t('role_' + r), u.role)).join('')}</select>`, 1)}${fld(t('department'), `<select class="in" name="dep">${opt('', '—', u.depId || '')}${depOpts(u.depId || '')}</select>`)}${fld(t('pin') + (id ? ' · ' + t('pinKeep') : ''), `<input class="in" name="pin" type="password" inputmode="numeric" minlength="4" ${id ? '' : 'required'} dir="ltr" autocomplete="new-password">`, !id)}<label style="display:flex;gap:10px;align-items:center;align-self:end;min-height:42px"><input type="checkbox" name="active" ${u.active !== false ? 'checked' : ''} style="width:20px;height:20px"> ${esc(t('activeUser'))}</label><div class="full" id="umach"></div></div></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`, true);
  const F = $('#uf', b);
  const fillM = () => { const show = F.role.value === 'operator'; const sel = new Set($$('#umach input:checked', b).map(i => i.value).concat(u.machineIds || [])); $('#umach', b).innerHTML = show ? `<span style="font-size:12.5px;color:var(--ink2)">${esc(t('myMachines'))}</span><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px;margin-top:6px">${machList().sort((x, y) => (y.depId === F.dep.value) - (x.depId === F.dep.value)).map(m => `<label style="display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--line);border-radius:8px"><input type="checkbox" value="${esc(m.id)}" ${sel.has(m.id) ? 'checked' : ''}> ${esc(m.code)} · ${esc(m.name)}<small class="muted" style="margin-inline-start:auto">${esc(depName(m.depId))}</small></label>`).join('')}</div>` : (F.role.value !== 'admin' && !F.dep.value ? `<p class="note">${esc(t('depReqRole'))}</p>` : ''); };
  fillM(); F.role.onchange = fillM; F.dep.onchange = fillM;
  F.onsubmit = async e => {
    e.preventDefault();
    const username = F.username.value.trim().toLowerCase();
    if (Object.values(S.users).some(x => x.username === username && x.id !== id)) return toast(t('userTaken'), 'bad');
    if (F.role.value !== 'admin' && !F.dep.value) return toast(t('depReqRole'), 'bad');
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
