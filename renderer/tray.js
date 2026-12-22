/* global rm, t, I18N, $, esc, LOGO_SVG, buddySvg, untilText, applyI18n */
// The window behind the menu bar / tray icon: usage limits, who is doing what, and what is scheduled.

const COLORS = { waiting: '#e0412f', asking: '#8a4bd8', working: '#f0b000', unread: '#ff7a1a' };
let state = null;

function limitsHtml() {
  if (!state.limits.length) return '';
  const next = state.limits[0].resetsAt;
  return state.limits.map((l) => {
    const p = Math.round(l.used * 100);
    return `<div class="l"><span>${esc(t(l.key === 'five_hour' ? 'stats.fiveHour' : 'stats.sevenDay'))}</span>
      <span class="bar"><div class="fill ${p >= 90 ? 'hot' : p >= 80 ? 'warn' : ''}" style="width:${Math.min(100, p)}%"></div></span><b>${esc(t('stats.pct', { n: p }))}</b></div>`;
  }).join('') + (next ? `<small>${esc(t('stats.resets', { t: untilText((next - Date.now()) / 1000) }))}</small>` : '');
}

function nowText(c) {
  if (c.kind === 'waiting') return `🔐 ${t('ask.toast', { what: c.text })}`;
  if (c.kind === 'asking') return `🙋 ${c.text || t('tray.asking')}`;
  if (c.kind === 'unread') return t('tray.unread', { text: c.text });
  const min = Math.floor((Date.now() - c.since) / 60000);
  return (c.text || t('tray.typing')) + (min ? ` · ${t('stats.min', { n: min })}` : '');
}

const row = (id, icon, title, sub, cls = '') => `<button class="row ${cls}" data-id="${esc(id)}" title="${esc(sub)}">${icon}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span></button>`;

function render() {
  if (!state) return;
  const top = $('#mid').scrollTop;
  $('#lim').innerHTML = limitsHtml();
  $('#lim').style.display = state.limits.length ? '' : 'none';
  $('#busy').textContent = t(state.status === 'busy' ? 'tray.online' : 'tray.busy');
  $('#busy').style.display = state.signedIn ? '' : 'none';
  $('#rows').innerHTML = !state.signedIn ? `<div class="none">${esc(t('tray.signedOut'))}</div>`
    : (state.update ? `<button class="row" data-do="update"><span class="ico">⬆️</span><span><b>${esc(t('tray.update', { v: state.update }))}</b><small>${esc(t('upd.install'))}</small></span></button>` : '')
      + `<h3>${esc(t('tray.now'))}</h3>`
      + (state.now.map((c) => row(c.id, buddySvg(COLORS[c.kind]), c.name, nowText(c))).join('') || `<div class="none">${esc(t('tray.nobody'))}</div>`)
      + (state.more ? `<div class="none">${esc(t('tray.more', { n: state.more }))}</div>` : '')
      + (state.scheduled.length ? `<h3>${esc(t('tray.scheduled'))}</h3>` + state.scheduled.map((s) => {
        const when = I18N.whenText(t, s.at);
        return row(s.id, '<span class="ico">⏰</span>', `${s.missed ? t('sched.missed', { time: when }) : when} · ${s.name}`, s.text, s.missed ? 'miss' : '');
      }).join('') : '');
  $('#mid').scrollTop = top;
  report();
}

// Full height of everything, even while the window is still too small for it.
function report() {
  rm.traySize($('#box').offsetHeight - $('#mid').clientHeight + Math.ceil($('#rows').getBoundingClientRect().height));
}

const leave = () => rm.win('close');
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.id) { await rm.openChat(b.dataset.id); return leave(); }
  if (b.dataset.do === 'busy') return rm.updateProfile({ status: state.status === 'busy' ? 'online' : 'busy' });
  if (b.dataset.do === 'list') { await rm.openList(); return leave(); }
  if (b.dataset.do === 'update') return rm.installUpdate();
  if (b.dataset.do === 'quit') rm.quit();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });

$('#logo').innerHTML = LOGO_SVG(16);
applyI18n();
rm.on('tray', (s) => { state = s; render(); });
rm.trayState().then((s) => { state = s; render(); });
setInterval(render, 20000); // "3 min" and the reset time move on
