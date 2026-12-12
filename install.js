'use strict';
/* ============ "Install the app" bar (Android prompt / iPhone guide) ============ */
const INST = {
  evt: null,
  standalone: () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true,
  ios: () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
  android: () => /Android/i.test(navigator.userAgent),
  inClaude: () => /claude|anthropic|usercontent/.test(location.host),
  hidden: () => { try { return sessionStorage.getItem('nl-inst-x') === '1'; } catch { return false; } },
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); INST.evt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { INST.evt = null; renderInstall(); toast(t('instDone'), 'ok'); });

const ICO_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
const ICO_ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
const ICO_DOTS = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const ICO_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>';

function renderInstall() {
  let bar = document.getElementById('instBar');
  const show = !INST.inClaude() && !INST.standalone() && !INST.hidden() && (INST.evt || INST.ios() || INST.android());
  if (!show) { if (bar) bar.remove(); document.body.classList.remove('has-inst'); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'instBar'; bar.className = 'instbar'; document.body.prepend(bar); }
  document.body.classList.add('has-inst');
  bar.innerHTML = `<img src="icon-192.png" alt=""><div><b>${esc(t('instTitle'))}</b><small>${esc(t(INST.ios() ? 'instSubIos' : 'instSub'))}</small></div><button class="btn pri sm" id="instGo">${ICO_DL}${esc(t('instBtn'))}</button><button class="ibtn" id="instX" aria-label="${esc(t('close'))}">✕</button>`;
  $('#instGo').onclick = installNow;
  $('#instX').onclick = () => { try { sessionStorage.setItem('nl-inst-x', '1'); } catch { } renderInstall(); };
}
async function installNow() {
  if (INST.evt) { const e = INST.evt; INST.evt = null; e.prompt(); try { await e.userChoice; } catch { } renderInstall(); return; }
  const ios = INST.ios(), safari = ios && !/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent);
  const step = (n, ic, txt) => `<div class="istep"><em>${n}</em><span class="iic">${ic}</span><p>${txt}</p></div>`;
  const body = ios
    ? (safari ? '' : `<div class="pn gl" style="margin-bottom:12px;border-color:rgba(251,179,21,.5)">${esc(t('instIosSafari'))}</div>`) +
      step(1, ICO_SHARE, esc(t('instIos1'))) + step(2, ICO_ADD, esc(t('instIos2'))) + step(3, '<b style="font-size:15px">' + esc(t('instAdd')) + '</b>', esc(t('instIos3')))
    : step(1, ICO_DOTS, esc(t('instAnd1'))) + step(2, ICO_DL, esc(t('instAnd2'))) + step(3, '<img src="icon-192.png" alt="" style="width:28px;height:28px;border-radius:7px">', esc(t('instAnd3')));
  modal(`${mhead(t('instTitle'), ios ? 'iPhone / iPad' : 'Android')}<div class="mb"><div class="isteps">${body}</div>${ios ? `<div class="iarrow">${ICO_SHARE}<span>${esc(t('instArrow'))}</span></div>` : ''}</div><div class="mf"><button class="btn pri" data-close>${esc(t('ok'))}</button></div>`);
}
