'use strict';
/* ============ My Shift — the operator's daily screen ============ */
UI.shift = { sh: null, day: null, draft: {}, stopFor: null, chg: {}, showAll: false };
const SH_ICON = {
  1: '<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  2: '<path d="M3 18h18v2H3zM12 8a6 6 0 0 1 6 6v1H6v-1a6 6 0 0 1 6-6Zm0-6v3M4.2 6.2l2.1 2.1M19.8 6.2l-2.1 2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  3: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
};
const shIcon = n => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SH_ICON[n] || SH_ICON[1]}</svg>`;
const shKey = () => 'nl-sh-' + session + '-' + today();

function shiftEntries(mid, sh) {
  return Object.values(S.status[today()] || {}).filter(e => e && e.m === mid && (e.sh || 1) === sh).sort((a, b) => a.at.localeCompare(b.at));
}
const lastOf = a => a[a.length - 1];
function draftOf(mid) {
  const ps = productsOf(mid);
  return UI.shift.draft[mid] ||= [{ p: ps.length === 1 ? ps[0] : '', v: '', q: '' }];
}

ROUTES.shift = {
  html() {
    const u = me(), T = today(), U = UI.shift;
    if (U.day !== T) { U.day = T; U.sh = null; U.draft = {}; U.chg = {}; U.stopFor = null; }
    const multi = nShifts() > 1;
    if (!U.sh) { const v = +lsGet(shKey()); if (v >= 1 && v <= nShifts()) U.sh = v; else if (!multi) U.sh = 1; }
    const depsMine = [...new Set(machList().filter(m => (u.machineIds || []).includes(m.id)).map(m => m.depId).concat(u.depId ? [u.depId] : []))];
    const banner = depsMine.length ? `<div class="opdeps">${depsMine.map(id => `<span class="opdep">${depIcon(id, 'lg')}<b>${esc(depName(id))}</b></span>`).join('')}</div>` : '';
    if (!U.sh) return ph(t('helloName', u.name), 'MY SHIFT', esc(fmtDL(T)), '') + banner +
      `<section class="pn gl shpick"><h2>${esc(t('pickShift'))}</h2><div class="shbtns">${[...Array(nShifts())].map((_, i) => `<button class="shb s${i + 1}" data-act="opShift" data-id="${i + 1}">${shIcon(i + 1)}<b>${esc(shName(i + 1))}</b></button>`).join('')}</div></section>`;
    const sh = U.sh;
    const mine = machList().filter(m => (u.machineIds || []).includes(m.id));
    const head = ph(t('helloName', u.name), 'MY SHIFT', esc(fmtDL(T)), multi ? `<div class="shchip s${sh}">${shIcon(sh)}<b>${esc(shName(sh))}</b><button class="btn sm ghost" data-act="opShiftReset">${esc(t('changeShift'))}</button></div>` : '');
    if (!mine.length) return head + banner + `<section class="pn gl"><div class="empty">${esc(t('noAssigned'))}</div></section>`;

    /* step 1 — status */
    const cards = mine.map(m => {
      const e = lastOf(shiftEntries(m.id, sh)), s = e?.s || 'none', editing = !e || U.chg[m.id];
      const ps = productsOf(m.id);
      let ctl;
      if (U.stopFor === m.id) ctl = `<div class="opstop">${fld(t('stopReason'), `<select class="in" id="rs-${esc(m.id)}"><option value="">—</option>${STOP_REASONS.map(r => opt(r, t('sr_' + r))).join('')}</select>`, 1)}${fld(t('notes'), `<input class="in" id="rn-${esc(m.id)}" maxlength="300">`)}<div class="opbtns"><button class="btn" data-act="opCancel">${esc(t('cancel'))}</button><button class="btn danger" data-act="opStopSave" data-id="${esc(m.id)}">■ ${esc(t('confirmStop'))}</button></div></div>`;
      else if (editing) ctl = `<div class="opbtns"><button class="opb run" data-act="opRun" data-id="${esc(m.id)}"><i class="lamp run"></i>${esc(t('st_run'))}</button><button class="opb stop" data-act="opStop" data-id="${esc(m.id)}"><i class="lamp stop"></i>${esc(t('st_stop'))}</button></div>${e ? `<button class="btn sm ghost" data-act="opCancel" style="margin-top:6px">${esc(t('cancel'))}</button>` : `<div class="note" style="margin-top:8px">${esc(t('notWorkingHint'))}</div>`}`;
      else ctl = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">${stLabel(s)}<span class="muted num" style="font-size:12.5px">${esc(fmtT(e.at))} · ${esc(e.op || uName(e.by))}</span><button class="btn sm" data-act="opChange" data-id="${esc(m.id)}">${esc(t('change'))}</button></div>${s === 'stop' ? `<div class="rsn">${esc(t('sr_' + (e.reason || 'other')))}${e.notes ? ' — ' + esc(e.notes) : ''}</div>` : ''}`;
      return `<div class="mc op ${s}"><div class="mh"><div><div class="code" style="display:flex;align-items:center;gap:6px">${depIcon(m.depId, 'sm')}${esc(m.code)} · ${esc(depName(m.depId))}</div><h4>${esc(m.name)}</h4></div><i class="lamp ${s}"></i></div>${ps.length ? `<div class="ptags">${ps.map(p => `<span class="tag">${esc(p)}</span>`).join('')}</div>` : ''}${ctl}</div>`;
    }).join('');

    /* step 2 — end-of-shift quantities */
    const worked = mine.filter(m => shiftEntries(m.id, sh).length);
    const list = U.showAll || !worked.length ? mine : worked;
    const done = prodOn(T).filter(x => (x.sh || 1) === sh && x.by === session);
    const blocks = list.map(m => {
      const rows = draftOf(m.id), doneM = done.filter(x => x.m === m.id), ps = productsOf(m.id);
      return `<div class="opblk"><div class="opblk-h"><b>${esc(m.code)} · ${esc(m.name)}</b>${doneM.length ? `<span class="chip ps-resolved">${esc(t('sentQty', fmtN(sum(doneM, x => x.qty))))}</span>` : ''}</div>
        ${doneM.length ? `<div class="opdone">${doneM.map(x => `<div><span>${esc(prodLabel(x))}</span><b class="num">${fmtN(x.qty)}</b><span class="muted num">${esc(fmtT(x.at))}</span><button class="btn sm ghost" data-act="opDelProd" data-id="${esc(x.id)}" aria-label="${esc(t('delete'))}">✕</button></div>`).join('')}</div>` : ''}
        ${rows.map((r, i) => `<div class="oprow ${m.varLabel ? 'v' : ''}">${ps.length ? `<select class="in" id="dp-${esc(m.id)}-${i}" data-ch="opProd" data-m="${esc(m.id)}" data-i="${i}" aria-label="${esc(t('product'))}"><option value="">— ${esc(t('chooseProduct'))} —</option>${ps.map(p => opt(p, p, r.p)).join('')}</select>` : `<input class="in" id="dp-${esc(m.id)}-${i}" data-in="opProdT" data-m="${esc(m.id)}" data-i="${i}" value="${esc(r.p)}" placeholder="${esc(t('productFree'))}">`}${m.varLabel ? ((m.varOpts || []).length ? `<select class="in" id="dv-${esc(m.id)}-${i}" data-ch="opVar" data-m="${esc(m.id)}" data-i="${i}" aria-label="${esc(m.varLabel)}"><option value="">${esc(m.varLabel)}</option>${m.varOpts.map(o => opt(o, m.varLabel + ' ' + o, r.v)).join('')}</select>` : `<input class="in" id="dv-${esc(m.id)}-${i}" data-in="opVarT" data-m="${esc(m.id)}" data-i="${i}" value="${esc(r.v || '')}" placeholder="${esc(m.varLabel)}" aria-label="${esc(m.varLabel)}">`) : ''}<input class="in num" type="number" min="0" step="1" inputmode="numeric" id="dq-${esc(m.id)}-${i}" data-in="opQty" data-m="${esc(m.id)}" data-i="${i}" value="${esc(r.q)}" placeholder="${esc(t('qty'))}" aria-label="${esc(t('qty'))}"><button class="btn sm ghost" data-act="opRmRow" data-id="${esc(m.id)}" data-i="${i}" aria-label="${esc(t('delete'))}" ${rows.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('')}
        <button class="btn sm" data-act="opAddRow" data-id="${esc(m.id)}">＋ ${esc(t('addLine'))}</button></div>`;
    }).join('');

    const myOpen = openProblems().filter(p => (u.machineIds || []).includes(p.m)).length;
    return head + banner + `
      <section class="pn gl opsec"><h2><span><em class="stepn">1</em>${esc(t('startShift'))}</span><small>${esc(t('startShiftSub'))}</small></h2><div class="mcards">${cards}</div></section>
      <section class="pn gl opsec"><h2><span><em class="stepn">2</em>${esc(t('endShift'))}</span>${worked.length && worked.length < mine.length ? `<button class="btn sm ghost" data-act="opAll">${esc(U.showAll ? t('onlyWorked') : t('showAllMine'))}</button>` : ''}</h2>
        ${!worked.length ? `<p class="note" style="margin-top:-4px">${esc(t('noWorkedYet'))}</p>` : ''}<div class="opblks">${blocks}</div>
        <div class="opsubmit"><span class="muted" id="opTot">${esc(t('toSend'))}: <b class="num">${fmtN(draftTotal())}</b></span><button class="btn pri big" data-act="opSubmit">${esc(t('sendReport'))}</button></div></section>
      <section class="pn gl opsec" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b>${esc(t('haveProblem'))}</b><div class="muted" style="font-size:13px">${myOpen ? esc(t('myOpenProblems', myOpen)) : esc(t('haveProblemSub'))}</div></div><div class="tools"><a class="btn" href="#problems">${esc(t('nav_problems'))}</a><button class="btn danger" data-act="newProblem">⚠ ${esc(t('reportProblem'))}</button></div></section>`;
  },
};
const draftTotal = () => Object.values(UI.shift.draft).flat().reduce((s, r) => s + (r.p && +r.q > 0 ? +r.q : 0), 0);
const updTot = () => { const e = $('#opTot b'); if (e) e.textContent = fmtN(draftTotal()); };

async function opStatus(mid, s, reason, notes) {
  const m = S.machines[mid], u = me(); if (!m || !canStatus(m, today())) return toast(t('noPerm'), 'bad');
  const id = m.id + '_' + Date.now().toString(36), sh = UI.shift.sh || curShift();
  const entry = { id, m: m.id, dep: m.depId, sh, s, reason: reason || '', downH: s === 'stop' ? (settings().shiftH || 9) : 0, op: u.name, notes: notes || '', by: session, at: nowISO() };
  UI.shift.stopFor = null; delete UI.shift.chg[mid];
  try { await B.putDay('status', today(), id, entry); toast(s === 'run' ? t('markedRun', m.code) : t('markedStop', m.code), s === 'run' ? 'ok' : 'bad'); logAct('status', `${m.code} → ${s}${reason ? ' (' + reason + ')' : ''} · ${shName(sh)}`); } catch { }
}
const OP_ACT = {
  opShift: d => { UI.shift.sh = +d.id; UI.shift.stopFor = null; lsSet(shKey(), d.id); viewFresh = true; renderView(); window.scrollTo(0, 0); },
  opShiftReset: () => { UI.shift.sh = null; UI.shift.stopFor = null; lsSet(shKey(), null); viewFresh = true; renderView(); },
  opRun: d => opStatus(d.id, 'run'),
  opStop: d => { UI.shift.stopFor = d.id; renderView(); setTimeout(() => { const s = document.getElementById('rs-' + d.id); s && s.focus(); }, 30); },
  opStopSave: d => { const r = document.getElementById('rs-' + d.id); if (!r.value) { r.classList.add('err'); return toast(t('reasonReq'), 'bad'); } opStatus(d.id, 'stop', r.value, document.getElementById('rn-' + d.id).value.trim()); },
  opCancel: () => { UI.shift.stopFor = null; UI.shift.chg = {}; renderView(); },
  opChange: d => { UI.shift.chg[d.id] = 1; renderView(); },
  opAll: () => { UI.shift.showAll = !UI.shift.showAll; renderView(); },
  opAddRow: d => { draftOf(d.id).push({ p: '', v: '', q: '' }); renderView(); const i = draftOf(d.id).length - 1; const e = document.getElementById(`dp-${d.id}-${i}`); e && e.focus(); },
  opRmRow: (d) => { const rows = draftOf(d.id); if (rows.length > 1) rows.splice(+d.i, 1); renderView(); },
  opDelProd: async d => { const x = S.prod[today()]?.[d.id]; if (!x || x.by !== session || !(await confirmBox(t('confirmDel') + ` ${x.product} × ${x.qty}`, true))) return; try { await B.putDay('prod', x.date, x.id, null); toast(t('deleted'), 'ok'); logAct('prodDel', `${S.machines[x.m]?.code || ''} · ${x.product} ×${x.qty}`); } catch { } },
  opSubmit: async () => {
    const u = me(), T = today(), sh = UI.shift.sh || curShift(), jobs = [];
    let bad = false;
    for (const [mid, rows] of Object.entries(UI.shift.draft)) {
      const m = S.machines[mid]; if (!m || !canProd(m)) continue;
      rows.forEach((r, i) => { const q = Math.round(+r.q || 0); if (q > 0 && !r.p) { bad = true; document.getElementById(`dp-${mid}-${i}`)?.classList.add('err'); } else if (q > 0 && m.varLabel && !r.v) { bad = 'v'; document.getElementById(`dv-${mid}-${i}`)?.classList.add('err'); } else if (r.p && q > 0) jobs.push({ m, product: r.p, qty: q, var: m.varLabel ? r.v : '', varL: m.varLabel || '' }); });
    }
    if (bad) return toast(bad === 'v' ? t('pickVar') : t('pickProduct'), 'bad');
    if (!jobs.length) return toast(t('nothingToSend'), 'bad');
    if (!(await confirmBox(t('confirmSend', fmtN(sum(jobs, j => j.qty)), jobs.length)))) return;
    try {
      for (const j of jobs) { const id = uid('p'); await B.putDay('prod', T, id, { id, date: T, sh, dep: j.m.depId, m: j.m.id, op: u.name, product: j.product, ...(j.var ? { var: j.var, varL: j.varL } : {}), qty: j.qty, notes: '', by: session, at: nowISO() }); }
      UI.shift.draft = {}; toast(t('reportSent'), 'ok'); logAct('prod', `${shName(sh)} · ${jobs.map(j => `${j.m.code} ${prodLabel(j)} ×${j.qty}`).join(', ')}`); renderView();
    } catch { }
  },
};
const OP_CH = { opProd: (v, el) => { draftOf(el.dataset.m)[+el.dataset.i].p = v; el.classList.remove('err'); updTot(); }, opVar: (v, el) => { draftOf(el.dataset.m)[+el.dataset.i].v = v; el.classList.remove('err'); } };
const OP_IN = {
  opQty: (v, el) => { draftOf(el.dataset.m)[+el.dataset.i].q = v; updTot(); },
  opVarT: (v, el) => { draftOf(el.dataset.m)[+el.dataset.i].v = v.trim(); },
  opProdT: (v, el) => { draftOf(el.dataset.m)[+el.dataset.i].p = v.trim(); updTot(); },
};
