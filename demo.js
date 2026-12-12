/* Demo data generator — realistic sample factory. Used only when the admin chooses "Load demo data". */
window.NDemo = (() => {
  const pad = n => String(n).padStart(2, '0');
  const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  const DEPS = [
    { id: 'd-laser', icon: 'b:laser', code: 'LAS', name: { en: 'Laser Cutting', he: 'חיתוך לייזר', ar: 'القص بالليزر' } },
    { id: 'd-plasma', icon: 'b:plasma', code: 'PLS', name: { en: 'CNC Plasma', he: 'פלזמה CNC', ar: 'بلازما CNC' } },
    { id: 'd-bend', icon: 'b:bend', code: 'BND', name: { en: 'Bending', he: 'כיפוף', ar: 'الثني' } },
    { id: 'd-weld', icon: 'b:robot', code: 'WLD', name: { en: 'Welding', he: 'ריתוך', ar: 'اللحام' } },
    { id: 'd-paint', icon: 'b:paint', code: 'PNT', name: { en: 'Painting', he: 'צבע', ar: 'الدهان' } },
    { id: 'd-asm', icon: 'b:assembly', code: 'ASM', name: { en: 'Assembly', he: 'הרכבה', ar: 'التجميع' } },
  ];
  // [name, code, products the machine makes, shifts it runs]
  const MACH = {
    'd-laser': [['Trumpf TruLaser 3030', 'L-01', ['חלקי פיגום', 'פלטות בסיס'], 2], ['Bystronic ByStar Fiber', 'L-02', ['פלטות בסיס', 'פחי מעקה'], 2], ['Amada ENSIS 3015', 'L-03', ['חלקי טפסות'], 1], ['Trumpf TruMatic 1000', 'L-04', ['חלקי פיגום'], 1]],
    'd-plasma': [['Hypertherm XPR300 Table', 'P-01', ['פלטות עיגון', 'חלקי טפסות'], 1], ['Plasma Table 3000×1500', 'P-02', ['פלטות עיגון'], 1], ['Bevel Plasma Cell', 'P-03', ['פלטות בסיס'], 1]],
    'd-bend': [['Amada HG 1303', 'B-01', ['פרופילי מעקה'], 1], ['Trumpf TruBend 5130', 'B-02', ['פרופילי מעקה', 'קורות טפסות'], 1], ['Safan E-Brake 100', 'B-03', ['זוויתנים'], 1], ['Durma AD-R 3100', 'B-04', ['קורות טפסות'], 1], ['Panel Bender Salvagnini', 'B-05', ['לוחות טפסות'], 1]],
    'd-weld': [['רובוט 1', 'R-01', ['רשתות', 'מעקות'], 2], ['רובוט 2', 'R-02', ['מעקות', 'מסגרות פיגום'], 2], ['רובוט 3', 'R-03', ['רשתות'], 2], ['רובוט 4', 'R-04', ['מסגרות פיגום', 'סולמות'], 2], ['רובוט 5', 'R-05', ['מעקות', 'שערי מעקה'], 2]],
    'd-paint': [['Powder Booth A', 'C-01', ['צביעת מעקות', 'צביעת רשתות'], 1], ['Powder Booth B', 'C-02', ['צביעת מסגרות'], 1], ['Curing Oven 6m', 'C-03', ['ייבוש בתנור'], 1], ['Pretreatment Line', 'C-04', ['שטיפה והכנה'], 1]],
    'd-asm': [['קו הרכבה 1', 'A-01', ['ערכות פיגום'], 1], ['קו הרכבה 2', 'A-02', ['שערי מעקה', 'ערכות מעקה'], 1], ['עמדת סולמות', 'A-03', ['סולמות'], 1], ['ספסלים', 'S-01', ['ספסל עבודה', 'ספסל ישיבה'], 1], ['מכבש צירים', 'A-04', ['צירים מורכבים'], 1], ['עמדת אריזה', 'A-05', ['משטחים ארוזים'], 1]],
  };
  const RATE = { 'd-laser': 140, 'd-plasma': 90, 'd-bend': 180, 'd-weld': 60, 'd-paint': 120, 'd-asm': 35 };
  const STOPR = ['mech', 'elec', 'material', 'maint', 'operator', 'quality', 'hydraulic'];
  const PTYPES = ['mech', 'elec', 'hydraulic', 'software', 'safety', 'quality', 'material'];
  const PDESC = {
    mech: 'Abnormal noise from main drive, vibration on axis Y. Needs inspection of bearings.',
    elec: 'Main contactor trips intermittently; panel shows overcurrent alarm E-214.',
    hydraulic: 'Hydraulic pressure drops below 180 bar during cycle, visible oil leak near cylinder.',
    software: 'CNC controller freezes when loading new program from network folder.',
    safety: 'Light curtain sensor misaligned; machine stops randomly. Safety check required.',
    quality: 'Dimensions out of tolerance (+1.2mm) on bent profiles, batch held for inspection.',
    material: 'Wrong sheet thickness delivered (1.5mm instead of 2mm) — production blocked.',
  };

  async function build(hash) {
    const r = rng(20261206);
    const pick = a => a[Math.floor(r() * a.length)];
    const now = new Date();
    const T = ds(now);
    const deps = {}, machines = {}, users = {}, problems = {}, status = {}, prod = {}, log = {};
    DEPS.forEach((d, i) => deps[d.id] = { id: d.id, code: d.code, name: d.name, icon: d.icon, order: i, active: true });
    let oi = 0;
    const mList = [];
    for (const d of DEPS) for (const [name, code, products, shifts] of MACH[d.id]) {
      const m = { id: 'm-' + code.toLowerCase(), code, name, depId: d.id, products, active: true, created: T };
      machines[m.id] = m; mList.push(m); m._sh = shifts; m.shifts = shifts;
      if (code === 'S-01') { m.varLabel = 'גובה'; m.varOpts = ['40', '45', '50', '75', '90']; }
    }
    const pin = async p => await hash(p);
    const U = [
      ['u-admin', 'admin', 'Factory Admin', 'admin', null, '1234'],
      ['u-avi', 'avi', 'Avi Nurieli', 'admin', null, '1234'],
      ['u-yossi', 'yossi', 'Yossi Cohen', 'manager', 'd-laser', '1111'],
      ['u-samer', 'samer', 'Samer Haj', 'manager', 'd-weld', '1111'],
      ['u-moshe', 'moshe', 'Moshe Biton', 'manager', 'd-bend', '1111'],
      ['u-sami', 'sami', 'Sami Khatib', 'operator', 'd-weld', '2222', ['m-r-01', 'm-r-05']],
      ['u-fadi', 'fadi', 'Fadi Saleh', 'operator', 'd-weld', '2222', ['m-r-02', 'm-r-03']],
      ['u-wasim', 'wasim', 'Wasim Abu Ahmad', 'operator', 'd-weld', '2222', ['m-r-04', 'm-r-01']],
      ['u-tamer', 'tamer', 'Tamer Egbaria', 'operator', 'd-weld', '2222', ['m-r-02', 'm-r-05', 'm-r-03']],
      ['u-ahmad', 'ahmad', 'Ahmad Khalil', 'operator', 'd-laser', '2222', ['m-l-01', 'm-l-02']],
      ['u-mohammad', 'mohammad', 'Mohammad Darawshe', 'operator', 'd-laser', '2222', ['m-l-03', 'm-l-04', 'm-l-01']],
      ['u-rami', 'rami', 'Rami Nasser', 'operator', 'd-plasma', '2222', ['m-p-01', 'm-p-02', 'm-p-03']],
      ['u-dima', 'dima', 'Dima Petrov', 'operator', 'd-bend', '2222', ['m-b-01', 'm-b-02', 'm-b-03']],
      ['u-igor', 'igor', 'Igor Kaplan', 'operator', 'd-bend', '2222', ['m-b-04', 'm-b-05']],
      ['u-ali', 'ali', 'Ali Zoabi', 'operator', 'd-paint', '2222', ['m-c-01', 'm-c-02', 'm-c-03', 'm-c-04']],
      ['u-kobi', 'kobi', 'Kobi Amar', 'operator', 'd-asm', '2222', ['m-a-01', 'm-a-02', 'm-a-03', 'm-s-01']],
      ['u-majd', 'majd', 'Majd Halabi', 'operator', 'd-asm', '2222', ['m-a-04', 'm-a-05']],
      ['u-hassan', 'hassan', 'Hassan Mansour', 'maint', null, '3333'],
      ['u-roni', 'roni', 'Roni Ohana', 'maint', null, '3333'],
    ];
    for (const [id, username, name, role, depId, p, mids] of U)
      users[id] = { id, username, name, role, depId, machineIds: mids || [], pin: await pin(p), active: true };
    const opFor = (mid, sh) => { const ws = Object.values(users).filter(u => u.machineIds.includes(mid)); return ws.length ? ws[(sh - 1) % ws.length].name : ''; };
    const byFor = (mid, sh) => { const ws = Object.values(users).filter(u => u.machineIds.includes(mid)); return ws.length ? ws[(sh - 1) % ws.length].id : 'u-admin'; };

    // status history: 45 days
    const shiftH = 9;
    const stopToday = new Set(['m-p-02', 'm-r-04', 'm-b-05']);
    const noneToday = new Set(['m-c-04', 'm-a-05', 'm-l-04', 'm-r-05', 'm-a-03']);
    const nowH = now.getHours();
    for (let k = 44; k >= 0; k--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - k);
      const day = ds(d), dow = d.getDay();
      if (dow === 6) continue; // Saturday off
      const e = {}, pe = {};
      for (const m of mList) for (let sh = 1; sh <= (dow === 5 ? 1 : m._sh); sh++) {
        if (k === 0 && sh === 2 && (nowH < 15 || m.id === 'm-r-03' || m.id === 'm-l-02')) continue;
        let s;
        if (k === 0) s = stopToday.has(m.id) ? 'stop' : noneToday.has(m.id) ? null : 'run';
        else { const x = r(); s = x < 0.07 ? null : x < 0.16 ? 'stop' : 'run'; }
        if (!s) continue;
        const hh = sh === 1 ? 6 + Math.floor(r() * 2) : 15 + Math.floor(r() * 2), mm = Math.floor(r() * 60);
        const at = `${day}T${pad(hh)}:${pad(mm)}:00`;
        const id = m.id + '_' + sh + hh + mm;
        const reason = s === 'stop' ? pick(STOPR) : '';
        e[id] = { id, m: m.id, dep: m.depId, sh, s, reason, downH: s === 'stop' ? (r() < 0.5 ? shiftH : Math.ceil(r() * 6)) : 0, op: opFor(m.id, sh), notes: s === 'stop' ? 'Waiting for maintenance team' : '', by: byFor(m.id, sh), at };
        if (k === 0 && r() < 0.45) continue; // today: only some end-of-shift reports are in
        if (dow === 5 && r() < 0.5) continue;
        const items = m.products;
        const n = s === 'run' ? Math.min(items.length, 1 + Math.floor(r() * 2)) : (r() < 0.3 ? 1 : 0);
        for (let j = 0; j < n; j++) {
          const qty = Math.max(1, Math.round(RATE[m.depId] * (s === 'run' ? 1 : 0.3) / n * (0.75 + r() * 0.5) * (dow === 5 ? 0.5 : 1) * (sh === 2 ? 0.85 : 1)));
          const pid = 'p' + day.replace(/-/g, '') + m.code.replace('-', '') + sh + j;
          pe[pid] = { id: pid, date: day, sh, dep: m.depId, m: m.id, op: opFor(m.id, sh), product: items[j % items.length], ...(m.varLabel ? { var: pick(m.varOpts), varL: m.varLabel } : {}), qty, notes: '', by: byFor(m.id, sh), at: `${day}T${pad(sh === 1 ? 14 : 23)}:${pad(Math.floor(r() * 50))}:00` };
        }
      }
      status[day] = e; prod[day] = pe;
    }
    for (const m of mList) delete m._sh;

    // problems
    const pdefs = [
      ['m-p-02', 'elec', 'crit', 'open', 0], ['m-r-04', 'software', 'high', 'progress', 0], ['m-b-05', 'hydraulic', 'high', 'open', 1],
      ['m-l-03', 'mech', 'med', 'waiting', 2], ['m-c-02', 'quality', 'med', 'open', 3], ['m-a-02', 'safety', 'crit', 'resolved', 4],
      ['m-b-02', 'quality', 'low', 'closed', 6], ['m-r-01', 'elec', 'med', 'closed', 8], ['m-l-01', 'material', 'med', 'closed', 10],
      ['m-p-01', 'mech', 'high', 'closed', 12], ['m-r-04', 'software', 'med', 'closed', 15], ['m-b-05', 'hydraulic', 'high', 'closed', 18],
      ['m-c-03', 'elec', 'low', 'closed', 21], ['m-p-02', 'mech', 'med', 'closed', 25], ['m-r-04', 'mech', 'high', 'closed', 30],
      ['m-l-02', 'software', 'low', 'resolved', 1], ['m-a-04', 'hydraulic', 'med', 'open', 0], ['m-p-02', 'elec', 'high', 'closed', 36],
    ];
    const assignees = ['Maintenance — Kobi Amar', 'Electrician — Hassan Mansour', 'Maintenance — Roni Ohana', 'IT — Oren Shalev'];
    pdefs.forEach(([mid, type, sev, st, ago], i) => {
      const m = machines[mid];
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 7 + (i % 5), (i * 13) % 60);
      const at = ds(d) + `T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
      const id = 'PR-' + (1001 + i);
      const hist = [{ at, by: 'u-admin', to: 'open', note: '' }];
      let resolvedAt = '';
      if (st !== 'open') hist.push({ at: at.slice(0, 11) + '10:30:00', by: 'u-admin', to: 'progress', note: 'Technician on site' });
      if (st === 'resolved' || st === 'closed') { const rd = new Date(d.getTime() + (2 + (i % 7) * 4) * 3600e3); resolvedAt = ds(rd) + `T${pad(rd.getHours())}:${pad(rd.getMinutes())}:00`; hist.push({ at: resolvedAt, by: 'u-admin', to: 'resolved', note: 'Part replaced, machine tested' }); }
      if (st === 'closed') hist.push({ at: resolvedAt, by: 'u-admin', to: 'closed', note: '' });
      const tech = i % 2 ? 'Roni Ohana' : 'Hassan Mansour';
      const accAt = st !== 'open' ? ds(new Date(d.getTime() + (8 + (i * 7) % 40) * 60e3)) + `T${pad(new Date(d.getTime() + (8 + (i * 7) % 40) * 60e3).getHours())}:${pad(new Date(d.getTime() + (8 + (i * 7) % 40) * 60e3).getMinutes())}:00` : '';
      const extra = st === 'open' ? {} : { assignee: tech, assigneeId: i % 2 ? 'u-roni' : 'u-hassan', acceptedAt: accAt, fixedBy: (st === 'resolved' || st === 'closed') ? tech : '', work: (st === 'resolved' || st === 'closed') ? 'Replaced worn part, tested 15 min' : '', parts: (st === 'resolved' || st === 'closed') && i % 3 === 0 ? 'Bearing 6205, seal kit' : '', closedAt: st === 'closed' ? resolvedAt : '', waitFor: st === 'waiting' ? 'Spindle motor bearing (ordered)' : '' };
      problems[id] = { id, no: 1001 + i, dep: m.depId, m: mid, at, reporter: opFor(mid, 1) || 'Factory Admin', type, sev, desc: PDESC[type], img: '', assignee: '', status: st, hist, resolvedAt, by: 'u-admin', ...extra };
    });
    log[T] = { ['l' + Date.now()]: { id: 'l' + Date.now(), at: T + 'T06:00:00', by: 'u-admin', act: 'demo', tgt: '' } };
    const settings = { factory: 'NURIELI', shiftH, shifts: 2, logo: '' };
    return { deps, machines, users, problems, status, prod, log, settings };
  }
  return { build };
})();
