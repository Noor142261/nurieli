'use strict';
/* ============ Problems · Production ============ */
ROUTES.problems = {
  html() {
    const f = UI.prob, all = Object.values(S.problems);
    const tabs = { active: p => p.status === 'open' || p.status === 'progress', all: () => true, open: p => p.status === 'open', progress: p => p.status === 'progress', resolved: p => p.status === 'resolved', closed: p => p.status === 'closed' };
    const list = filterProblems(f, all.filter(tabs[f.tab]));
    return ph(t('probTitle'), 'PROBLEMS', esc(t('probSub')), `<button class="btn pri" data-act="newProblem">＋ ${esc(t('newProblem'))}</button>`) +
      `<div class="tabs">${Object.keys(tabs).map(k => `<button class="${f.tab === k ? 'on' : ''}" data-act="probTab" data-id="${k}">${esc(k === 'active' ? t('activeProblems') : k === 'all' ? t('all') : t('ps_' + k))}<em>${all.filter(tabs[k]).length}</em></button>`).join('')}</div>
      <div class="filters gl">
        ${fld(t('search'), `<input type="search" id="probQ" class="in" data-in="probQ" value="${esc(f.q)}" placeholder="${esc(t('searchPh'))}">`)}
        ${fld(t('department'), `<select class="in" data-ch="probF" data-k="dep">${depOpts(f.dep, null, 'all')}</select>`)}
        ${fld(t('machine'), `<select class="in" data-ch="probF" data-k="m">${machOpts(f.m, machList(f.dep), 'all')}</select>`)}
        ${fld(t('severity'), `<select class="in" data-ch="probF" data-k="sev">${opt('', t('all'), f.sev)}${SEVS.map(s => opt(s, t('sev_' + s), f.sev)).join('')}</select>`)}
        ${fld(t('ptype'), `<select class="in" data-ch="probF" data-k="type">${opt('', t('all'), f.type)}${PTYPES.map(s => opt(s, t('pt_' + s), f.type)).join('')}</select>`)}
        ${fld(t('from'), `<input type="date" class="in" data-ch="probF" data-k="from" value="${esc(f.from)}">`)}
        ${fld(t('to'), `<input type="date" class="in" data-ch="probF" data-k="to" value="${esc(f.to)}">`)}
      </div><section class="pn gl" id="probList">${probTable(list)}</section>`;
  },
};

async function imgToData(file, max, q) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(q ? 'image/jpeg' : 'image/png', q || undefined);
  } finally { URL.revokeObjectURL(url); }
}

function problemForm(mid) {
  const u = me(); const allowed = machList().filter(canReport);
  if (!allowed.length) return toast(t('noPerm'), 'bad');
  const m0 = S.machines[mid] && allowed.includes(S.machines[mid]) ? S.machines[mid] : null;
  const depsAllowed = depList().filter(d => allowed.some(x => x.depId === d.id));
  const assignees = [...new Set(Object.values(S.problems).map(p => p.assignee).filter(Boolean))];
  const b = modal(`${mhead(t('newProblem'), t('newProblemSub'))}<form id="pf"><div class="mb"><div class="grid2">
    ${fld(t('department'), `<select class="in" name="dep" required>${depOpts(m0?.depId || u.depId || depsAllowed[0]?.id, depsAllowed)}</select>`, 1)}
    ${fld(t('machine'), `<select class="in" name="m" required></select>`, 1)}
    ${fld(t('dateTime'), `<input type="datetime-local" class="in" name="at" value="${esc(nowISO().slice(0, 16))}" required>`, 1)}
    ${fld(t('reporter'), `<input class="in" name="reporter" value="${esc(u.name)}" required>`, 1)}
    ${fld(t('ptype'), `<select class="in" name="type" required><option value="">—</option>${PTYPES.map(s => opt(s, t('pt_' + s))).join('')}</select>`, 1)}
    ${fld(t('severity'), `<select class="in" name="sev" required><option value="">—</option>${SEVS.map(s => opt(s, t('sev_' + s))).join('')}</select>`, 1)}
    <div class="full">${fld(t('pdesc'), `<textarea class="in" name="desc" required maxlength="2000" placeholder="${esc(t('pdescPh'))}"></textarea>`, 1)}</div>
    ${fld(t('assignee'), `<input class="in" name="assignee" list="asgList"><datalist id="asgList">${assignees.map(a => `<option value="${esc(a)}">`).join('')}</datalist>`)}
    ${fld(t('photo'), `<input type="file" class="in" name="img" accept="image/*">`)}
    <div class="full" id="imgPrev"></div>
    <label class="full" style="display:flex;gap:10px;align-items:center;font-size:14px"><input type="checkbox" name="stopM" style="width:20px;height:20px"> ${esc(t('alsoStop'))}</label>
  </div></div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`, true);
  const F = $('#pf', b); let img = '';
  const fillM = sel => { F.m.innerHTML = machOpts(sel, allowed.filter(x => x.depId === F.dep.value)); };
  fillM(m0?.id); F.dep.onchange = () => fillM();
  F.img.onchange = async () => { const f = F.img.files[0]; if (!f) return; try { img = await imgToData(f, 1000, .72); $('#imgPrev', b).innerHTML = `<img class="pimg" alt="" src="${img}">`; } catch { toast(t('imgErr'), 'bad'); } };
  F.onsubmit = async e => {
    e.preventDefault();
    const m = S.machines[F.m.value]; if (!m) return;
    const no = Math.max(1000, ...Object.values(S.problems).map(p => +p.no || 0)) + 1;
    const id = 'PR-' + no + '-' + Math.random().toString(36).slice(2, 5);
    const at = F.at.value.length === 16 ? F.at.value + ':00' : F.at.value;
    const p = { id, no, dep: m.depId, m: m.id, at, reporter: F.reporter.value.trim(), type: F.type.value, sev: F.sev.value, desc: F.desc.value.trim(), img, assignee: F.assignee.value.trim(), status: 'open', hist: [{ at: nowISO(), by: session, to: 'open', note: '' }], resolvedAt: '', by: session };
    const stopIt = F.stopM.checked;
    closeModal();
    try {
      await B.put('problems', id, p); toast(t('problemSaved', no), 'ok'); logAct('problem', `#${no} ${m.code} · ${p.sev}`);
      if (stopIt && canStatus(m, today())) { const sid = m.id + '_' + Date.now().toString(36); await B.putDay('status', today(), sid, { id: sid, m: m.id, dep: m.depId, s: 'stop', reason: { elec: 'elec', hydraulic: 'hydraulic', quality: 'quality', material: 'material' }[p.type] || (p.type === 'mech' ? 'mech' : 'other'), downH: settings().shiftH || 9, op: m.operator || '', notes: `#${no} ${p.desc.slice(0, 120)}`, by: session, at: nowISO() }); }
    } catch { }
  };
}

function openProblem(id) {
  const p = S.problems[id]; if (!p) return;
  const can = canManageProblem(p);
  const b = modal(`${mhead(`#${p.no} · ${mLabel(p.m)}`, depName(p.dep))}<div class="mb">
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${chipPs(p.status)}${chipSev(p.sev)}<span class="chip ps-closed">${esc(t('pt_' + p.type))}</span></div>
    <div class="grid3">${fld(t('dateTime'), `<div class="num">${esc(fmtDT(p.at))}</div>`)}${fld(t('reporter'), `<div>${esc(p.reporter)}</div>`)}${fld(t('assignee'), `<div>${esc(p.assignee || '—')}</div>`)}</div>
    <h4 style="margin:18px 0 6px">${esc(t('pdesc'))}</h4><p style="margin:0;white-space:pre-wrap">${esc(p.desc)}</p>
    ${typeof p.img === 'string' && p.img.startsWith('data:image/') ? `<h4 style="margin:18px 0 6px">${esc(t('photo'))}</h4><img class="pimg" alt="" src="${esc(p.img)}">` : ''}
    <h4 style="margin:18px 0 6px">${esc(t('history'))}</h4><div class="hist">${(p.hist || []).slice().reverse().map(h => `<div class="hrow"><span class="num muted">${esc(fmtDT(h.at))}</span><span>${chipPs(h.to)} <span class="muted">${esc(uName(h.by))}</span>${h.note ? `<br>${esc(h.note)}` : ''}</span></div>`).join('')}</div>
    ${can ? `<form id="pu" class="grid2" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">
      ${fld(t('changeStatus'), `<select class="in" name="status">${PSTAT.map(s => opt(s, t('ps_' + s), p.status)).join('')}</select>`)}
      ${fld(t('assignee'), `<input class="in" name="assignee" value="${esc(p.assignee || '')}">`)}
      ${fld(t('severity'), `<select class="in" name="sev">${SEVS.map(s => opt(s, t('sev_' + s), p.sev)).join('')}</select>`)}
      <div class="full">${fld(t('note'), `<textarea class="in" name="note" maxlength="500" placeholder="${esc(t('notePh'))}"></textarea>`)}</div></form>` : `<p class="muted" style="margin-top:16px">${esc(t('viewOnly'))}</p>`}
  </div><div class="mf">${isAdmin() ? `<button class="btn danger" data-act="delProblem" data-id="${esc(p.id)}">${esc(t('delete'))}</button>` : ''}<button class="btn" data-close>${esc(t('close'))}</button>${can ? `<button class="btn pri" id="puSave">${esc(t('save'))}</button>` : ''}</div>`, true);
  const sv = $('#puSave', b);
  if (sv) sv.onclick = async () => {
    const F = $('#pu', b); const np = structuredClone(p);
    const ch = F.status.value !== p.status;
    if (!ch && F.assignee.value.trim() === (p.assignee || '') && F.sev.value === p.sev && !F.note.value.trim()) return closeModal();
    np.status = F.status.value; np.assignee = F.assignee.value.trim(); np.sev = F.sev.value;
    np.hist = [...(p.hist || []), { at: nowISO(), by: session, to: np.status, note: F.note.value.trim() }];
    if ((np.status === 'resolved' || np.status === 'closed') && !np.resolvedAt) np.resolvedAt = nowISO();
    if (np.status === 'open' || np.status === 'progress') np.resolvedAt = '';
    closeModal();
    try { await B.put('problems', p.id, np); toast(t('saved'), 'ok'); logAct('problemUpd', `#${p.no} → ${np.status}`); } catch { }
  };
}

/* ---- Production ---- */
ROUTES.production = {
  html() {
    const u = UI.prod; u.date ||= today();
    const all = prodOn(u.date), list = all.filter(x => !u.dep || x.dep === u.dep).sort((a, b) => (a.sh || 1) - (b.sh || 1) || (a.m || '').localeCompare(b.m || '') || (a.at || '').localeCompare(b.at || ''));
    const qty = sum(list, x => x.qty), deps = depList();
    const byM = {}; for (const x of list) (byM[x.m] ||= []).push(x);
    const mRows = machList(u.dep || null).filter(m => byM[m.id]).map(m => ({ m, q: sum(byM[m.id], x => x.qty), n: byM[m.id].length }));
    const reported = new Set(list.map(x => x.m)).size, ms = machList(u.dep || null).length, multi = nShifts() > 1;
    return ph(t('prodTitle'), 'PRODUCTION REPORT', esc(fmtDL(u.date)), `<label class="fld"><span>${esc(t('date'))}</span><input type="date" class="in" data-ch="prodDate" value="${esc(u.date)}" max="${today()}"></label><label class="fld"><span>${esc(t('department'))}</span><select class="in" data-ch="prodDep">${depOpts(u.dep, null, 'allDeps')}</select></label><button class="btn pri" data-act="newProd" style="align-self:flex-end">＋ ${esc(t('addProd'))}</button>`) +
      `<div class="kpis">${kpi('blue', t('totalProduced'), fmtN(qty), esc(u.dep ? depName(u.dep) : t('factoryTotal')))}${kpi('', multi ? t('byShift') : t('units'), multi ? [...Array(nShifts())].map((_, i) => fmtN(sum(list.filter(x => (x.sh || 1) === i + 1), x => x.qty))).join('<small style="font-size:.45em;color:var(--ink3)"> / </small>') : fmtN(qty), multi ? [...Array(nShifts())].map((_, i) => esc(shName(i + 1))).join(' / ') : '')}${kpi('', t('entries'), list.length, esc(t('entriesSub')))}${kpi('run', t('machReported'), `${reported}<small style="font-size:.5em;color:var(--ink3)">/${ms}</small>`, esc(t('machReportedSub')))}</div>
      ${u.dep ? '' : `<section class="pn gl" style="margin-bottom:14px"><h2>${esc(t('byDep'))}</h2><div class="dcards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${deps.map(d => { const dl = all.filter(x => x.dep === d.id); return `<button class="cnt" style="cursor:pointer;color:inherit;font:inherit;text-align:center" data-act="prodDep" data-id="${esc(d.id)}"><b class="num" style="color:#7cc0ff">${fmtN(sum(dl, x => x.qty))}</b><small>${esc(depName(d.id))}</small></button>`; }).join('')}</div></section>`}
      <div class="cols">
        <section class="pn gl"><h2>${esc(t('entriesTitle'))}<small>${list.length}</small></h2>${list.length ? `<div class="tbl-w"><table class="stack"><thead><tr><th>${esc(t('time'))}</th>${multi ? `<th>${esc(t('shift'))}</th>` : ''}<th>${esc(t('machine'))}</th><th>${esc(t('operator'))}</th><th>${esc(t('product'))}</th><th class="n">${esc(t('qty'))}</th><th></th></tr></thead><tbody>${list.map(x => { const m = S.machines[x.m];
          return `<tr><td class="num">${esc(fmtT(x.at))}</td>${multi ? `<td>${esc(shName(x.sh || 1))}</td>` : ''}<td>${esc(m ? m.code : '—')}<div class="muted" style="font-size:12px">${esc(m ? m.name : '')}</div></td><td>${esc(x.op)}</td><td>${esc(prodLabel(x))}${x.notes ? `<div class="muted" style="font-size:12px">${esc(x.notes)}</div>` : ''}</td><td class="n">${fmtN(x.qty)}</td><td style="white-space:nowrap">${m && canProd(m) ? `<button class="btn sm ghost" data-act="editProd" data-id="${esc(x.id)}">${esc(t('edit'))}</button><button class="btn sm ghost" data-act="delProd" data-id="${esc(x.id)}" aria-label="${esc(t('delete'))}">✕</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('noProd'))}</div>`}</section>
        <section class="pn gl"><h2>${esc(t('byMachine'))}</h2>${mRows.length ? `<div class="tbl-w"><table><thead><tr><th>${esc(t('machine'))}</th><th class="n">${esc(t('entries'))}</th><th class="n">${esc(t('qty'))}</th></tr></thead><tbody>${mRows.map(r => `<tr class="cl" data-act="openMachine" data-id="${esc(r.m.id)}"><td>${esc(r.m.code)} · ${esc(r.m.name)}</td><td class="n">${r.n}</td><td class="n">${fmtN(r.q)}</td></tr>`).join('')}<tr><td><b>${esc(t('total'))}</b></td><td class="n"><b>${list.length}</b></td><td class="n"><b>${fmtN(qty)}</b></td></tr></tbody></table></div>` : `<div class="empty">—</div>`}</section>
      </div>`;
  },
};

/* product picker: the machine's own product list, or free text when none is defined */
function productField(mid, val, name, id) {
  const ps = productsOf(mid);
  if (!ps.length) return `<input class="in" name="${name}" ${id ? `id="${id}"` : ''} required value="${esc(val || '')}" placeholder="${esc(t('productFree'))}">`;
  const list = val && !ps.includes(val) ? [val, ...ps] : ps;
  return `<select class="in" name="${name}" ${id ? `id="${id}"` : ''} required><option value="">— ${esc(t('chooseProduct'))} —</option>${list.map(p => opt(p, p, val)).join('')}</select>`;
}

function prodForm(mid, editId) {
  const u = me(); const allowed = machList().filter(canProd);
  if (!allowed.length) return toast(t('noPerm'), 'bad');
  const date0 = (cur === 'production' && UI.prod.date) || today();
  const ed = editId ? S.prod[date0]?.[editId] : null;
  const pick = S.machines[ed?.m || mid];
  const m0 = pick && allowed.includes(pick) ? pick : (role() === 'operator' ? allowed[0] : null);
  const depsAllowed = depList().filter(d => allowed.some(x => x.depId === d.id));
  const b = modal(`${mhead(editId ? t('editProd') : t('addProd'), t('prodFormSub'))}<form id="prf"><div class="mb"><div class="grid2">
    ${fld(t('date'), `<input type="date" class="in" name="date" value="${esc(ed?.date || date0)}" max="${today()}" required ${editId ? 'disabled' : ''}>`, 1)}
    ${nShifts() > 1 ? fld(t('shift'), `<select class="in" name="sh">${[...Array(nShifts())].map((_, i) => opt(i + 1, shName(i + 1), ed?.sh || curShift())).join('')}</select>`, 1) : '<span></span>'}
    ${fld(t('department'), `<select class="in" name="dep" required>${depOpts(m0?.depId || u.depId || depsAllowed[0]?.id, depsAllowed)}</select>`, 1)}
    ${fld(t('machine'), `<select class="in" name="m" required></select>`, 1)}
    <div class="full">${fld(t('operator'), `<input class="in" name="op" required value="${esc(ed?.op || '')}">`, 1)}</div>
  </div><h4 style="margin:18px 0 8px">${esc(t('products'))}</h4><div class="lines" id="lines"></div>
  ${editId ? '' : `<button type="button" class="btn sm" id="addLine" style="margin-top:10px">＋ ${esc(t('addLine'))}</button>`}
  <div style="margin-top:14px">${fld(t('notes'), `<textarea class="in" name="notes" maxlength="500">${esc(ed?.notes || '')}</textarea>`)}</div>
  </div><div class="mf"><button type="button" class="btn" data-close>${esc(t('cancel'))}</button><button class="btn pri" type="submit">${esc(t('save'))}</button></div></form>`, true);
  const F = $('#prf', b);
  const varF = (x) => { const mm = S.machines[F.m.value]; if (!mm || !mm.varLabel) return ''; return fld(mm.varLabel, (mm.varOpts || []).length ? `<select class="in" name="var" required><option value="">—</option>${mm.varOpts.map(o => opt(o, o, x.var)).join('')}</select>` : `<input class="in" name="var" required value="${esc(x.var || '')}">`, 1); };
  const line = (x = {}) => `<div class="pline ${S.machines[F.m.value]?.varLabel ? 'v' : ''}">${fld(t('product'), productField(F.m.value, x.product, 'product'), 1)}${varF(x)}${fld(t('qty'), `<input type="number" class="in" name="qty" min="1" step="1" required inputmode="numeric" value="${esc(x.qty ?? '')}">`, 1)}<button type="button" class="btn sm ghost" data-rm aria-label="${esc(t('delete'))}" ${editId ? 'disabled' : ''}>✕</button></div>`;
  const resetLines = () => { $('#lines', b).innerHTML = line(ed || {}); };
  const fillM = sel => { F.m.innerHTML = machOpts(sel, allowed.filter(x => x.depId === F.dep.value)); if (!ed) { const mm = S.machines[F.m.value]; F.op.value = role() === 'operator' ? u.name : (mm ? workersOf(mm.id)[0]?.name || '' : ''); } resetLines(); };
  fillM(m0?.id); F.dep.onchange = () => fillM(); F.m.onchange = () => fillM(F.m.value);
  const add = $('#addLine', b); if (add) add.onclick = () => $('#lines', b).insertAdjacentHTML('beforeend', line());
  $('#lines', b).onclick = e => { const r = e.target.closest('[data-rm]'); if (r && $$('.pline', b).length > 1) r.closest('.pline').remove(); };
  F.onsubmit = async e => {
    e.preventDefault();
    const m = S.machines[F.m.value]; if (!m || !canProd(m)) return toast(t('noPerm'), 'bad');
    const date = ed ? ed.date : F.date.value, sh = F.sh ? +F.sh.value : 1;
    const vl = m.varLabel || '';
    const rows = $$('.pline', b).map(l => ({ product: $('[name=product]', l).value.trim(), ...(vl ? { var: ($('[name=var]', l)?.value || '').trim(), varL: vl } : {}), qty: Math.max(0, Math.round(+$('[name=qty]', l).value || 0)) })).filter(r => r.product && r.qty > 0);
    if (!rows.length) return;
    closeModal();
    try {
      for (const r of rows) {
        const id = ed ? ed.id : uid('p');
        await B.putDay('prod', date, id, { id, date, sh, dep: m.depId, m: m.id, op: F.op.value.trim(), ...r, notes: F.notes.value.trim(), by: ed ? ed.by : session, at: ed ? ed.at : (date === today() ? nowISO() : date + 'T' + nowISO().slice(11)), ...(ed ? { editedBy: session, editedAt: nowISO() } : {}) });
      }
      toast(t('saved'), 'ok'); logAct(ed ? 'prodEdit' : 'prod', `${m.code} · ${rows.map(r => prodLabel(r) + ' ×' + r.qty).join(', ')} · ${date}`);
    } catch { }
  };
}
