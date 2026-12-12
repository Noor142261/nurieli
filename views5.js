'use strict';
/* ============ ANDON board (dashboard) · Machine detail with production & workers ============ */
UI.andon = { date: null };
UI.md = { per: 'week' };

/* latest status for each machine in one shift of a day (all shifts when sh is 0) */
function shiftStatusMap(date, sh) {
  const o = {};
  for (const e of Object.values(S.status[date] || {})) if (e && (!sh || (e.sh || 1) === sh) && (!o[e.m] || e.at > o[e.m].at)) o[e.m] = e;
  return o;
}

/* whole-day state of a machine: run (all shifts so far), part (some shifts), stop (latest report = broken), none */
function dayStates(date) {
  const n = nShifts(), upto = date === today() ? curShift() : n;
  const maps = [...Array(n)].map((_, i) => shiftStatusMap(date, i + 1)), out = {};
  for (const m of machList()) {
    const planned = Math.min(n, Math.max(1, +m.shifts || n));
    const all = maps.map(mp => mp[m.id] || null), hi = Math.max(0, ...all.map((e, i) => e ? i + 1 : 0));
    const per = all.slice(0, Math.max(planned, hi));
    let last = null; for (const e of per) if (e && (!last || e.at > last.at)) last = e;
    const expected = Math.max(Math.min(upto, planned), hi);
    const runs = per.slice(0, expected).filter(e => e && e.s === 'run').length;
    const s = last && last.s === 'stop' ? 'stop' : !runs ? 'none' : runs >= expected ? 'run' : 'part';
    out[m.id] = { s, per, last };
  }
  return out;
}
ROUTES.dashboard = {
  html() {
    const T = today(), date = UI.andon.date ||= T, isT = date === T, multi = nShifts() > 1;
    const ds = dayStates(date), ms = machList();
    const c = { run: 0, part: 0, stop: 0, none: 0 }; for (const m of ms) c[ds[m.id].s]++;
    const ready = ms.length ? Math.round((c.run + c.part) / ms.length * 100) : 0;
    const openBy = {}; for (const p of openProblems()) openBy[p.m] = (openBy[p.m] || 0) + 1;
    const label = s => s === 'part' ? t('st_part') : t('st_' + s);
    const tile = m => {
      const { s, per, last: e } = ds[m.id], np = openBy[m.id] || 0;
      return `<button class="at ${s}" data-act="openMachine" data-id="${esc(m.id)}" title="${esc(m.code + ' · ' + m.name)}">
        ${np ? `<em class="at-pb">⚠ ${np}</em>` : ''}
        <span class="at-code num">${esc(m.code)}</span><span class="at-name">${esc(m.name)}</span>
        <span class="at-st">${s === 'run' ? '●' : s === 'stop' ? '■' : s === 'part' ? '◐' : '○'} ${esc(label(s))}</span>
        ${multi ? `<span class="at-sh">${per.map((x, i) => `<i class="${x ? x.s : 'none'}" title="${esc(shName(i + 1))}: ${esc(t('st_' + (x ? x.s : 'none')))}">${esc(shName(i + 1))}</i>`).join('')}</span>` : ''}
        <span class="at-op">${e ? `${esc(e.op || uName(e.by))} · <span class="num">${esc(fmtT(e.at))}</span>` : esc(t('noReport'))}</span>
        ${s === 'stop' ? `<span class="at-rs">${esc(t('sr_' + (e.reason || 'other')))}</span>` : ''}</button>`;
    };
    const deps = depList().map(d => {
      const dm = machList(d.id); if (!dm.length) return '';
      const dc = { run: 0, part: 0, stop: 0, none: 0 }; for (const m of dm) dc[ds[m.id].s]++;
      return `<section class="ad" id="ad-${esc(d.id)}"><header><b class="ad-n">${depIcon(d.id)}${esc(depName(d.id))}</b><span class="ad-c" title="${esc(t('st_run'))} / ${esc(t('st_stop'))} / ${esc(t('st_none'))}"><i class="dot run"></i><span class="num">${dc.run + dc.part}</span><i class="dot stop"></i><span class="num">${dc.stop}</span><i class="dot none"></i><span class="num">${dc.none}</span></span></header><div class="ad-g">${dm.map(tile).join('')}</div></section>`;
    }).join('');
    const canUpd = role() !== 'operator';
    return `<div class="andon-top">
        <div class="andon-t"><h1>ANDON</h1><span>${esc(fmtDL(date))}</span></div>
        <div class="andon-sum">
          <div class="as run"><b class="num">${c.run}</b><span>${esc(t('st_run'))}</span></div>
          ${multi ? `<div class="as part"><b class="num">${c.part}</b><span>${esc(t('st_part'))}</span></div>` : ''}
          <div class="as stop"><b class="num">${c.stop}</b><span>${esc(t('st_stop'))}</span></div>
          <div class="as none"><b class="num">${c.none}</b><span>${esc(t('st_none'))}</span></div>
          <div class="as rd"><b class="num">${ready}%</b><span>${esc(t('kReady'))}</span></div>
        </div>
        <div class="tools"><input type="date" class="in" style="width:auto" data-ch="andonDate" value="${esc(date)}" max="${T}" aria-label="${esc(t('viewDate'))}">${isT ? '' : `<button class="btn" data-act="andonToday">${esc(t('backToday'))}</button>`}${canUpd ? `<button class="btn pri" data-act="statusForm">${esc(t('dailyUpdate'))}</button>` : ''}<button class="btn" data-act="fullscreen" aria-label="${esc(t('fullscreen'))}">⛶</button></div>
      </div>
      ${isT ? '' : `<div class="pn gl" style="margin-bottom:14px;border-color:rgba(251,179,21,.45)">⏱ ${esc(t('histMode', fmtDL(date)))}</div>`}
      <div class="legend andon-lg"><span><i class="sw run"></i>${esc(t('lg_run'))}</span><span><i class="sw stop"></i>${esc(t('lg_stop'))}</span><span><i class="sw none"></i>${esc(t('lg_none'))}</span>${multi ? `<span><i class="sw part"></i>${esc(t('lg_part'))}</span>` : ''}</div>
      <div class="andon">${deps || `<div class="empty">${esc(t('noDeps'))}</div>`}</div>`;
  },
};

/* ---- worker statistics: hours from shift status reports, units from production reports ---- */
const splitOps = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
function workerStats(a, b, mid) {
  const H = +settings().shiftH || 9, W = {};
  const w = n => W[n] ||= { name: n, h: 0, q: 0, shifts: 0 };
  for (const d of dayList(a, b)) {
    const last = {};
    for (const e of Object.values(S.status[d] || {})) { if (!e || (mid && e.m !== mid)) continue; const k = e.m + '|' + (e.sh || 1); if (!last[k] || e.at > last[k].at) last[k] = e; }
    for (const e of Object.values(last)) {
      const hrs = e.s === 'run' ? H : Math.max(0, H - (+e.downH || 0)); if (!hrs) continue;
      for (const n of splitOps(e.op)) { const o = w(n); o.h += hrs; o.shifts++; }
    }
    for (const x of prodOn(d)) if (!mid || x.m === mid) { const ns = splitOps(x.op); for (const n of ns) w(n).q += (+x.qty || 0) / ns.length; }
  }
  return Object.values(W).map(o => ({ ...o, q: Math.round(o.q), avg: o.h ? o.q / o.h : 0 })).filter(o => o.h || o.q).sort((x, y) => y.q - x.q);
}
function workerCharts(ws, prefix, arr) {
  const rtl = lang !== 'en', names = ws.map(o => o.name), h = Math.max(150, 46 + ws.length * 30);
  $$(`#${prefix}h, #${prefix}q, #${prefix}a`).forEach(c => c.parentElement.style.height = h + 'px');
  const one = (id, label, data, color, fmt) => mkChart(id, { type: 'bar', data: { labels: names, datasets: [barDS(label, data, color, { maxBarThickness: 20 })] }, options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${label}: ${fmt(c.raw)}` } } }, interaction: { mode: 'nearest', axis: 'y', intersect: false }, scales: { x: { beginAtZero: true, reverse: rtl }, y: { position: rtl ? 'right' : 'left', grid: { display: false } } } } }, arr);
  one(prefix + 'h', t('hoursWorked'), ws.map(o => +o.h.toFixed(1)), C.violet, v => fmtN(v) + ' ' + t('hrs'));
  one(prefix + 'q', t('produced'), ws.map(o => o.q), C.blue, v => fmtN(v));
  one(prefix + 'a', t('avgPerHour'), ws.map(o => +o.avg.toFixed(1)), C.aqua, v => fmtN(v) + ' / ' + t('hrs'));
}
const workerBlock = (ws, prefix) => ws.length ? `<div class="wch"><div><h5>${esc(t('hoursWorked'))} <small>(${esc(t('hrs'))})</small></h5><div class="fig"><canvas id="${prefix}h"></canvas></div></div><div><h5>${esc(t('produced'))} <small>(${esc(t('units'))})</small></h5><div class="fig"><canvas id="${prefix}q"></canvas></div></div><div><h5>${esc(t('avgPerHour'))} <small>(${esc(t('unitsPerHour'))})</small></h5><div class="fig"><canvas id="${prefix}a"></canvas></div></div></div>
  <div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('worker'))}</th><th class="n">${esc(t('shiftsCount'))}</th><th class="n">${esc(t('hoursWorked'))}</th><th class="n">${esc(t('produced'))}</th><th class="n">${esc(t('avgPerHour'))}</th></tr></thead><tbody>${ws.map(o => `<tr><td>${esc(o.name)}</td><td class="n">${o.shifts}</td><td class="n">${fmtN(o.h)}</td><td class="n">${fmtN(o.q)}</td><td class="n">${o.avg.toFixed(1)}</td></tr>`).join('')}</tbody></table></div><p class="note">${esc(t('hoursNote', settings().shiftH || 9))}</p>` : `<div class="empty">${esc(t('noWorkerData'))}</div>`;

/* ---- machine detail ---- */
function openMachine(mid) {
  const m = S.machines[mid]; if (!m) return;
  while (mcharts.length) try { mcharts.pop().destroy(); } catch { }
  const T = today(), per = UI.md.per;
  const a = per === 'day' ? T : per === 'week' ? addDays(T, -6) : addDays(T, -29), b = T;
  const days = dayList(a, b), multi = nShifts() > 1;
  const prod = days.flatMap(d => prodOn(d).filter(x => x.m === mid));
  const qty = sum(prod, x => x.qty);
  const e = statusMap(T)[mid], s = e?.s || 'none';
  const H = +settings().shiftH || 9;
  let runH = 0, stopH = 0, shiftsRun = 0;
  for (const d of days) for (let sh = 1; sh <= nShifts(); sh++) { const x = shiftStatusMap(d, sh)[mid]; if (!x) continue; if (x.s === 'run') { runH += H; shiftsRun++; } else { stopH += +x.downH || 0; runH += Math.max(0, H - (+x.downH || 0)); } }
  const prodAgg = {}; for (const x of prod) prodAgg[prodLabel(x)] = (prodAgg[prodLabel(x)] || 0) + (+x.qty || 0);
  const pList = Object.entries(prodAgg).sort((x, y) => y[1] - x[1]);
  const ws = workerStats(a, b, mid);
  const probs = Object.values(S.problems).filter(p => p.m === mid).sort((x, y) => y.at.localeCompare(x.at));
  const openP = probs.filter(p => p.status === 'open' || p.status === 'progress');
  const workDays = new Set(prod.map(x => x.date)).size;
  const updates = []; for (const day of Object.values(S.status)) for (const x of Object.values(day)) if (x && x.m === mid) updates.push(x);
  updates.sort((x, y) => y.at.localeCompare(x.at));
  const strip = machineHistory(mid, 30);
  const seg = ['day', 'week', 'month'].map(k => `<button class="${per === k ? 'on' : ''}" data-mper="${k}">${esc(t('md_' + k))}</button>`).join('');
  const html = `${mhead(`${m.code} · ${m.name}`, depName(m.depId))}<div class="mb">
    <div class="md-top"><div class="md-st ${s}"><i class="lamp ${s}"></i><div><b>${esc(t('st_' + s))}</b><small>${e ? `${esc(e.op || uName(e.by))} · ${multi ? esc(shName(e.sh || 1)) + ' · ' : ''}<span class="num">${esc(fmtT(e.at))}</span>` : esc(t('noReport'))}</small>${s === 'stop' ? `<small style="color:#ffb0b8">${esc(t('sr_' + (e.reason || 'other')))}${e.notes ? ' — ' + esc(e.notes) : ''}</small>` : ''}</div></div><div class="seg">${seg}</div></div>
    <div class="kpis md-k">
      ${kpi('blue', t('produced'), fmtN(qty), esc(fmtD(a)) + (a !== b ? ' – ' + esc(fmtD(b)) : ''))}
      ${kpi('', per === 'day' ? t('perShiftAvg') : t('avgPerDay'), fmtN(per === 'day' ? qty / Math.max(1, new Set(prod.map(x => x.sh || 1)).size) : qty / Math.max(1, workDays)), esc(per === 'day' ? t('shiftsWithProd') : t('daysWithProd', workDays)))}
      ${kpi('run', t('runHours'), fmtN(runH), esc(t('avgPerHour')) + ': <span class="num">' + (runH ? (qty / runH).toFixed(1) : '—') + '</span>')}
      ${kpi('stop', t('downtime'), fmtN(stopH) + '<small style="font-size:.45em"> ' + esc(t('hrs')) + '</small>', esc(t('openProblemsN', openP.length)))}
    </div>
    <div class="cols eq" style="margin-bottom:6px">
      <section class="pn gl"><h2>${esc(per === 'day' ? t('prodByShiftToday') : t('prodByDay'))}<small>${esc(t('units'))}</small></h2><div class="fig" style="height:230px"><canvas id="mdTrend"></canvas></div></section>
      <section class="pn gl"><h2>${esc(t('prodByProduct'))}<small>${esc(t('units'))}</small></h2>${pList.length ? `<div class="pbars">${pList.map(([p, q]) => `<div><span>${esc(p)}</span><i style="width:${(q / pList[0][1] * 100).toFixed(1)}%"></i><b class="num">${fmtN(q)}</b></div>`).join('')}</div>` : `<div class="empty">${esc(t('noProdPeriod'))}</div>`}</section>
    </div>
    <section class="pn gl" style="margin-bottom:6px"><h2>${esc(t('workersPerf'))}<small>${esc(t('md_' + per))}</small></h2>${workerBlock(ws, 'mw')}</section>
    <details class="md-more"><summary>${esc(t('statusHistory'))}</summary>
      <h4 style="margin:12px 0 4px">${esc(t('last30'))}</h4><div class="strip">${strip.map(x => `<i class="${x.e?.s || ''}" title="${esc(fmtD(x.d))}: ${esc(t('st_' + (x.e?.s || 'none')))}"></i>`).join('')}</div>
      <div class="hist">${updates.slice(0, 15).map(x => `<div class="hrow"><span class="num muted">${esc(fmtDT(x.at))}${multi ? '<br>' + esc(shName(x.sh || 1)) : ''}</span><span>${stLabel(x.s)} ${x.s === 'stop' ? esc(t('sr_' + (x.reason || 'other'))) : ''} · ${esc(x.op || '')}${x.notes ? `<br><span class="muted">${esc(x.notes)}</span>` : ''}</span></div>`).join('') || `<div class="muted">${esc(t('noHistory'))}</div>`}</div>
    </details>
    ${probs.length ? `<details class="md-more" ${openP.length ? 'open' : ''}><summary>${esc(t('nav_problems'))} (${probs.length})</summary>${probTable(probs.slice(0, 8))}</details>` : ''}
  </div><div class="mf">${canReport(m) ? `<button class="btn" data-act="newProblem" data-id="${esc(mid)}">⚠ ${esc(t('reportProblem'))}</button>` : ''}${canProd(m) ? `<button class="btn" data-act="newProd" data-id="${esc(mid)}">＋ ${esc(t('addProd'))}</button>` : ''}${canStatus(m, T) ? `<button class="btn pri" data-act="statusForm" data-id="${esc(mid)}">${esc(t('updateStatus'))}</button>` : ''}</div>`;
  const box = modal(html, true);
  $$('.hist .stl', box).forEach(x => x.style.marginTop = '0');
  $$('[data-mper]', box).forEach(btn => btn.onclick = () => { UI.md.per = btn.dataset.mper; const y = box.scrollTop; openMachine(mid); box.scrollTop = y; });
  const rtl = lang !== 'en';
  if (per === 'day') {
    const labels = [...Array(nShifts())].map((_, i) => shName(i + 1));
    mkChart('mdTrend', { type: 'bar', data: { labels, datasets: [barDS(t('produced'), labels.map((_, i) => sum(prod.filter(x => (x.sh || 1) === i + 1), x => x.qty)), C.blue, { maxBarThickness: 60 })] }, options: { plugins: { legend: { display: false } }, scales: { x: { reverse: rtl }, y: { beginAtZero: true, position: rtl ? 'right' : 'left' } } } }, mcharts);
  } else {
    const ds = multi ? [...Array(nShifts())].map((_, i) => barDS(shName(i + 1), days.map(d => sum(prod.filter(x => x.date === d && (x.sh || 1) === i + 1), x => x.qty)), [C.blue, C.orange, C.violet][i], { stack: 's', borderSkipped: false, borderRadius: 2 })) : [barDS(t('produced'), days.map(d => sum(prod.filter(x => x.date === d), x => x.qty)), C.blue)];
    mkChart('mdTrend', { type: 'bar', data: { labels: days.map(fmtD), datasets: ds }, options: { plugins: { legend: { display: multi, position: 'top', align: 'end' } }, scales: { x: { stacked: true, ticks: { maxRotation: 0, autoSkip: true } }, y: { stacked: true, beginAtZero: true, position: rtl ? 'right' : 'left' } } } }, mcharts);
  }
  if (ws.length) workerCharts(ws, 'mw', mcharts);
}
