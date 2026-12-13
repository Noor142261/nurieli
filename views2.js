'use strict';
/* ============ Problems · Production ============ */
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
      await B.put('problems', id, p); logAct('problem', `#${no} ${m.code} · ${p.sev}`); waSentDialog(p);
      if (stopIt && canStatus(m, today())) { const sid = m.id + '_' + Date.now().toString(36); await B.putDay('status', today(), sid, { id: sid, m: m.id, dep: m.depId, s: 'stop', reason: { elec: 'elec', hydraulic: 'hydraulic', quality: 'quality', material: 'material' }[p.type] || (p.type === 'mech' ? 'mech' : 'other'), downH: settings().shiftH || 9, op: m.operator || '', notes: `#${no} ${p.desc.slice(0, 120)}`, by: session, at: nowISO() }); }
    } catch { }
  };
}

function waSentDialog(p) {
  const n = waNumber();
  modal(`<div class="mb wa-done"><div class="wa-ok">✓</div><h3>${esc(t('problemSaved', p.no))}</h3><p class="muted">${esc(t('waSentSub'))}</p>${waBtn(p, true)}<p class="note">${esc(n ? t('waTo', '\u2066+' + n + '\u2069') : t('waPick'))}</p></div><div class="mf"><span style="flex:1"></span><button class="btn" data-close>${esc(t('close'))}</button></div>`);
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
