/* global rm, t, I18N, $$, Highlight, fmtLive, LOCALE, MODELS, sizeStr, fileIcon, fileUrl, FONTS, FONT_COLORS, msgStyle, hasColor, closePopovers, loadCustomFonts, customFonts, $, esc, fmt, timeStr, avatarHtml, AVATARS, EMOTICONS, applyShortcuts, openGrid, initTitlebar, setTitle, applyI18n */

const id = new URLSearchParams(location.search).get('id');
let chat = null;
let profile = null;
let busy = false;
let asking = false; // the last reply is waiting for the user's answer
let live = null; // akmakta olan Claude iletisi
let liveText = '';
let lastDay = '';

const history = $('#history');
const input = $('#input');

const nearBottom = () => history.scrollHeight - history.scrollTop - history.clientHeight < 80;
function scrollDown(force) {
  if (force || nearBottom()) history.scrollTop = history.scrollHeight;
}

function dayLabel(ts) {
  return new Date(ts).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

function renderMessage(m) {
  const frag = document.createDocumentFragment();
  const day = dayLabel(m.ts);
  if (day !== lastDay) {
    lastDay = day;
    const d = document.createElement('div');
    d.className = 'day';
    d.textContent = `— ${day} —`;
    frag.appendChild(d);
  }
  const el = document.createElement('div');
  if (m.from === 'me' || m.from === 'claude') {
    const name = m.from === 'me' ? profile.name : chat.name;
    const st = m.from === 'me' ? m.style : null;
    el.className = `msg ${m.from}`;
    el.dataset.ts = m.ts;
    el.message = m;
    el.innerHTML = `<div class="who">${esc(t('says', { name }))} <span class="t">(${timeStr(m.ts)})</span>${m.scheduled ? ` <span class="sch" title="${esc(t('sched.sent'))}">⏰</span>` : ''}${m.starred ? ' <span class="star">⭐</span>' : ''}</div>`
      + (m.text ? `<div class="text${hasColor(st) ? ' mc' : ''}" style="${msgStyle(st)}">${fmt(m.text)}</div>` : '')
      + filesHtml(m.files);
  } else {
    const icon = { tool: '⚙️', error: '⚠️', system: '•' }[m.from] || '•';
    el.className = `line ${m.from}`;
    el.innerHTML = `<span class="bullet">${icon}</span><span>${esc(m.text)}</span>`;
  }
  // A deleted image falls back to a grey chip instead of a broken picture.
  el.querySelectorAll('img.thumb').forEach((img) => img.addEventListener('error', () => {
    const chip = document.createElement('span');
    chip.className = 'fchip missing';
    chip.textContent = '🖼️ ' + img.alt;
    img.replaceWith(chip);
  }));
  frag.appendChild(el);
  return frag;
}

function renderAll() {
  lastDay = '';
  const readOnly = ['default', 'manual', 'plan'].includes(chat.permissionMode);
  const key = isChatOnly() ? (isCodex() ? 'chat.welcomeGptChat' : 'chat.welcomeChat') : isCodex() ? 'chat.welcomeCodex' : readOnly ? 'chat.welcomeRead' : 'chat.welcomeEdit';
  const welcome = esc(t(key, { cwd: '\u0000' })).replace('\u0000', `<b>${esc(chat.cwd)}</b>`);
  history.innerHTML = `<div class="welcome">${welcome}</div>`;
  for (const m of chat.messages) history.appendChild(renderMessage(m));
  scrollDown(true);
}

function renderChrome() {
  setTitle(t('chat.title', { name: chat.name }));
  $('#to-name').textContent = chat.name;
  $('#to-cwd').textContent = chat.cwd;
  $('#to-cwd').parentElement.style.display = isChatOnly() ? 'none' : '';
  $('#to-prov').textContent = t(isCodex() ? 'prov.codex' : 'prov.claude');
  $('#to-prov').className = `prov-tag${isCodex() ? ' codex' : ''}`;
  $('#to-prov').style.display = isChatOnly() ? 'none' : '';
  renderModelPickers();
  $('#dp-claude').innerHTML = avatarHtml(chat.avatar, 'xl', busy ? 'busy-ring' : '');
  $('#lbl-claude').textContent = chat.name;
  $('#dp-me').innerHTML = avatarHtml(profile.avatar, 'xl');
  $('#lbl-me').textContent = profile.name;
}

function renderStatus() {
  const s = $('#status');
  const questions = [...permissions.values()].filter((c) => c.classList.contains('question')).length;
  if (questions && questions === permissions.size) {
    s.innerHTML = `<span class="asking blink">${esc(t('chat.asking', { name: chat.name }))}</span>`;
  } else if (permissions.size) {
    s.innerHTML = `<span class="waiting blink">${esc(t('ask.waiting', { name: chat.name }))}</span>`;
  } else if (busy) {
    s.innerHTML = `<span class="typing pulse">${esc(t('chat.typing', { name: chat.name }))}</span>`;
  } else if (asking) {
    s.innerHTML = `<span class="asking">${esc(t('chat.asking', { name: chat.name }))}</span>`;
  } else {
    const last = [...chat.messages].reverse().find((m) => m.from === 'claude');
    s.textContent = last
      ? t('chat.lastReceived', { date: new Date(last.ts).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })
      : t(isCodex() ? 'chat.startHintCodex' : 'chat.startHint');
  }
  $('#send').disabled = busy;
  $('#stop').disabled = !busy;
  $('#dp-claude .dp')?.classList.toggle('busy-ring', busy);
}

function setBusy(b) {
  busy = b;
  if (!b && live) {
    live.remove();
    live = null;
    liveText = '';
  }
  renderStatus();
}

async function send() {
  const raw = input.value.trim();
  closeSlash();
  $('.schedpop')?.remove();
  // Retro Messenger's own commands (/clear, /export, /nudge) run here, even while a reply is coming.
  const app = !attachments.length && /^\/(\S+)$/.exec(raw);
  const appCmd = app && APP_COMMANDS.find((c) => c.name === app[1] || c.alias === app[1]);
  if (appCmd) {
    input.value = '';
    appCmd.run();
    return;
  }
  if ((!raw && !attachments.length) || busy) return;
  const files = attachments.map((f) => f.path);
  input.value = '';
  attachments = [];
  renderTray();
  // A slash command goes to Claude exactly as typed; emoticon shortcuts would break e.g. "/loop 5m :)".
  const text = raw.startsWith('/') ? raw : raw ? applyShortcuts(raw) : '';
  await rm.send(id, text, profile.font || null, files);
}

// ---------- Dosya ekleri ----------

let attachments = []; // gönderilmeyi bekleyen dosyalar

function filesHtml(files) {
  if (!files?.length) return '';
  return `<div class="files">${files.map((f) => (f.kind === 'image'
    ? `<img class="thumb" src="${esc(fileUrl(f.path))}" alt="${esc(f.name)}" title="${esc(f.name)}" data-open="${esc(f.path)}">`
    : `<button class="fchip" data-open="${esc(f.path)}" title="${esc(f.path)}"><span class="fi">${fileIcon(f)}</span><span class="fn">${esc(f.name)}</span><span class="fs">${esc(sizeStr(f.kind === 'folder' ? null : f.size))}</span></button>`)).join('')}</div>`;
}

function renderTray() {
  const tray = $('#tray');
  tray.classList.toggle('has', attachments.length > 0);
  tray.innerHTML = attachments.map((f, i) => `<span class="fchip" title="${esc(f.path)}">
      ${f.kind === 'image' ? `<img src="${esc(fileUrl(f.path))}" alt="">` : `<span class="fi">${fileIcon(f)}</span>`}
      <span class="fn">${esc(f.name)}</span><span class="fs">${esc(sizeStr(f.kind === 'folder' ? null : f.size))}</span>
      <button class="rm" data-i="${i}" title="${esc(t('file.remove'))}">×</button></span>`).join('');
}

function addAttachments(list) {
  for (const f of list) {
    if (!f || attachments.some((a) => a.path === f.path)) continue;
    if (attachments.length >= 10) break;
    attachments.push(f);
  }
  renderTray();
  input.focus();
}

$('#tray').addEventListener('click', (e) => {
  const b = e.target.closest('.rm');
  if (!b) return;
  attachments.splice(Number(b.dataset.i), 1);
  renderTray();
});
$('#btn-file').onclick = async () => addAttachments(await rm.pickFiles());
// Links in message text open on a plain click, or only with ⌘ (Ctrl on Windows) held, depending on the setting.
// File chips and image thumbnails always open on click.
const linksNeedMod = () => profile.linkClick === 'mod';
const modHeld = (e) => (rm.platform === 'darwin' ? e.metaKey : e.ctrlKey);
function applyLinkMode() {
  document.body.classList.toggle('links-mod', linksNeedMod());
  const hint = linksNeedMod() ? t(rm.platform === 'darwin' ? 'links.hintMac' : 'links.hintWin') : '';
  $$('#history .msg .text a.link').forEach((a) => (a.title = hint ? `${a.dataset.url || a.dataset.open}\n${hint}` : a.dataset.url || a.dataset.open));
}
for (const ev of ['keydown', 'keyup']) {
  window.addEventListener(ev, (e) => document.body.classList.toggle('mod-down', modHeld(e)));
}
window.addEventListener('blur', () => document.body.classList.remove('mod-down'));

history.addEventListener('click', (e) => {
  const copy = e.target.closest('.cb-copy');
  if (copy) {
    rm.copyText(copy.closest('.codebox').querySelector('pre.code').textContent);
    copy.classList.add('done');
    copy.textContent = `✓ ${t('code.copied')}`;
    setTimeout(() => { copy.classList.remove('done'); copy.textContent = `📋 ${t('code.copy')}`; }, 1600);
    return;
  }
  const link = e.target.closest('.msg .text a.link');
  if (link && linksNeedMod() && !modHeld(e)) return;
  const url = e.target.closest('[data-url]');
  if (url) return rm.openUrl(url.dataset.url);
  const el = e.target.closest('[data-open]');
  if (el) rm.openFile(el.dataset.open);
});

// Sürükle-bırak
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  dragDepth++;
  $('#drop-text').textContent = t('file.drop', { name: chat.name });
  document.body.classList.add('dragging');
});
document.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); }
});
document.addEventListener('drop', async (e) => {
  dragDepth = 0;
  document.body.classList.remove('dragging');
  const paths = [...(e.dataTransfer?.files || [])].map((f) => rm.pathForFile(f)).filter(Boolean);
  if (paths.length) addAttachments(await rm.describeFiles(paths));
});

// Yapıştırma: Finder'dan kopyalanan dosyalar ya da panodaki bir ekran görüntüsü
input.addEventListener('paste', async (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (!files.length) return;
  e.preventDefault();
  const out = [];
  for (const f of files) {
    const p = rm.pathForFile(f);
    if (p) out.push(...(await rm.describeFiles([p])));
    else if (f.type.startsWith('image/')) out.push(await rm.savePasted(f.name || 'image.png', new Uint8Array(await f.arrayBuffer())));
  }
  addAttachments(out.filter(Boolean));
});

// ---------- Scheduled messages ----------

// Above the message box: what is waiting to be sent, and when.
function renderScheduled() {
  const list = chat.scheduled || [];
  const box = $('#sched');
  const stick = nearBottom();
  box.classList.toggle('has', list.length > 0);
  box.innerHTML = list.map((s) => {
    const time = I18N.whenText(t, s.at);
    const label = s.missed ? t('sched.missed', { time }) : s.due ? t('sched.waiting') : s.when === 'reset' ? t('sched.onReset', { time }) : time;
    const text = [s.text, s.files?.length ? `📎 ${s.files.length}` : ''].filter(Boolean).join(' ');
    return `<div class="sitem${s.missed ? ' missed' : ''}" data-id="${esc(s.id)}"><span>${s.missed ? '⚠️' : '⏰'}</span><b>${esc(label)}</b><span class="tx" title="${esc(s.text)}">${esc(text)}</span>
      ${s.due ? '' : `<button data-now="1" title="${esc(t('sched.now'))}">${s.missed ? esc(t('sched.now')) : '▶'}</button>`}<button data-cancel="1" title="${esc(t('sched.cancel'))}">×</button></div>`;
  }).join('');
  scrollDown(stick); // the list takes room from the conversation above
}

$('#sched').addEventListener('click', (e) => {
  const item = e.target.closest('.sitem');
  if (e.target.closest('[data-now]')) rm.sendScheduledNow(id, item.dataset.id);
  else if (e.target.closest('[data-cancel]')) rm.unschedule(id, item.dataset.id);
});
rm.on('scheduled', (list) => { chat.scheduled = list; renderScheduled(); });

const inOneHour = () => Date.now() + 3600e3;
function tomorrowMorning() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.setHours(9, 0, 0, 0);
}
// The value format of <input type="datetime-local">, in local time.
function localInput(ts) {
  const d = new Date(ts);
  return new Date(ts - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function schedError(text) {
  const el = $('.schedpop .err');
  if (el) el.textContent = text;
}

async function schedule(when, at) {
  const raw = input.value.trim();
  if (!raw && !attachments.length) return;
  const cmd = /^\/(\S+)$/.exec(raw);
  if (cmd && APP_COMMANDS.some((c) => c.name === cmd[1] || c.alias === cmd[1])) return schedError(t('sched.appCommand'));
  const text = raw.startsWith('/') ? raw : applyShortcuts(raw);
  const r = await rm.schedule(id, { when, at, text, style: profile.font || null, files: attachments.map((f) => f.path) });
  if (!r?.ok) return schedError(t(r?.error === 'full' ? 'sched.full' : 'sched.past'));
  closePopovers();
  input.value = '';
  attachments = [];
  renderTray();
  input.focus();
}

function renderSchedPop() {
  const pop = $('.schedpop');
  if (!pop) return;
  const raw = input.value.trim();
  const ready = !!raw || attachments.length > 0;
  const own = $('input', pop)?.value || localInput(inOneHour());
  const reset = stats?.limitResetAt > Date.now() ? stats.limitResetAt : null;
  const opt = (when, at, icon, label, side, ok = true) => `<button class="opt" data-when="${when}" data-at="${at || ''}" ${ready && ok ? '' : 'disabled'}>${icon} <span>${esc(label)}</span><small>${esc(side)}</small></button>`;
  pop.innerHTML = `<h4>⏰ ${esc(t('sched.title'))}</h4>
    <div class="msgline">${esc(ready ? raw || `📎 ${attachments.map((f) => f.name).join(', ')}` : t('sched.writeFirst'))}</div>
    ${isCodex() ? '' : opt('reset', reset, '🔋', t('sched.reset'), reset ? I18N.whenText(t, reset) : t('sched.resetUnknown'), !!reset)}
    ${opt('hour', '', '🕐', t('sched.hour'), I18N.whenText(t, inOneHour()))}
    ${opt('morning', '', '🌅', t('sched.morning'), I18N.whenText(t, tomorrowMorning()))}
    <div class="own"><span>${esc(t('sched.pick'))}</span><input type="datetime-local" value="${own}" min="${localInput(Date.now())}"><button class="xp-btn" data-when="own" ${ready ? '' : 'disabled'}>${esc(t('sched.go'))}</button></div>
    <div class="err"></div>
    <div class="note">${esc(t('sched.hint'))}</div>`;
}

function openSchedPop(anchor) {
  const open = $('.schedpop');
  closePopovers();
  if (open) return;
  const pop = document.createElement('div');
  pop.className = 'popover schedpop';
  document.body.appendChild(pop);
  renderSchedPop();
  const r = anchor.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.top = `${Math.max(6, r.top - pr.height - 4)}px`;
  pop.style.left = `${Math.max(6, Math.min(r.left, innerWidth - pr.width - 6))}px`;
  pop.addEventListener('click', (e) => {
    e.stopPropagation();
    const when = e.target.closest('[data-when]')?.dataset.when;
    if (when === 'reset') schedule('reset');
    else if (when === 'hour') schedule('at', inOneHour());
    else if (when === 'morning') schedule('at', tomorrowMorning());
    else if (when === 'own') schedule('at', new Date($('input', pop).value).getTime());
  });
  const close = () => {
    pop.remove();
    document.removeEventListener('mousedown', away);
    document.removeEventListener('keydown', onEsc);
  };
  const away = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
  const onEsc = (e) => { if (e.key === 'Escape') { close(); input.focus(); } };
  setTimeout(() => {
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', onEsc);
  });
}
$('#btn-later').onclick = (e) => { e.stopPropagation(); openSchedPop(e.currentTarget); };

// ---------- Message menu: copy, quote, send again, star ----------

let menuFor = null; // { el, m, selection } of the message that was right-clicked

history.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('.msg');
  if (!el?.message) return;
  e.preventDefault();
  const sel = getSelection();
  const selection = !sel.isCollapsed && el.contains(sel.anchorNode) && el.contains(sel.focusNode) ? sel.toString().trim() : '';
  menuFor = { el, m: el.message, selection };
  rm.messageMenu(id, { own: el.message.from === 'me', starred: !!el.message.starred, selection: !!selection });
});

function quote(text) {
  const clean = text.replace(/^```.*$/gm, '').replace(/```/g, '').replace(/\n{2,}/g, '\n').trim();
  const cut = clean.length > 600 ? clean.slice(0, 600).trimEnd() + '…' : clean;
  const block = cut.split('\n').map((l) => `> ${l}`).join('\n') + '\n\n';
  input.value = block + input.value;
  input.focus();
  input.selectionStart = input.selectionEnd = input.value.length;
  input.scrollTop = input.scrollHeight;
}

rm.on('msg-action', async (action) => {
  if (!menuFor) return;
  const { el, m, selection } = menuFor;
  if (action === 'copy') rm.copyText(m.text || (m.files || []).map((f) => f.path).join('\n'));
  else if (action === 'copySelection') rm.copyText(selection);
  else if (action === 'quote') quote(selection || m.text || (m.files || []).map((f) => f.name).join(', '));
  else if (action === 'resend' && !busy) rm.send(id, m.text || '', profile.font || null, (m.files || []).map((f) => f.path));
  else if (action === 'star') {
    const on = !m.starred;
    if (!(await rm.starMessage(id, { ts: m.ts, from: m.from, text: m.text }, on))) return;
    m.starred = on;
    el.querySelector('.star')?.remove();
    if (on) el.querySelector('.who').insertAdjacentHTML('beforeend', ' <span class="star">⭐</span>');
    renderStars();
  }
});

const starred = () => chat.messages.filter((m) => m.starred);
function renderStars() {
  $('#btn-stars').style.display = starred().length ? '' : 'none';
}
$('#btn-stars').onclick = (e) => {
  const open = $('.starpop');
  closePopovers();
  if (open) return;
  const list = starred().reverse();
  const pop = popover('starpop', e.currentTarget);
  pop.innerHTML = `<h4>⭐ ${esc(t('star.title'))}</h4>` + list.map((m, i) => `<button class="it" data-i="${i}"><small>${esc(m.from === 'me' ? profile.name : chat.name)} · ${esc(I18N.whenText(t, m.ts))}</small><span>${esc((m.text || (m.files || []).map((f) => f.name).join(', ')).replace(/[`*]/g, '').slice(0, 200))}</span></button>`).join('');
  pop.onclick = (ev) => {
    const b = ev.target.closest('.it');
    if (!b) return;
    pop.remove();
    jumpTo(list[b.dataset.i]);
  };
};

// An empty popover under (or over) a button that closes on a click elsewhere or Escape. Fill it right after.
function popover(cls, anchor) {
  const pop = document.createElement('div');
  pop.className = `popover ${cls}`;
  document.body.appendChild(pop);
  requestAnimationFrame(() => {
    const r = anchor.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    pop.style.top = `${r.bottom + 4 + pr.height < innerHeight ? r.bottom + 4 : Math.max(6, r.top - pr.height - 4)}px`;
    pop.style.left = `${Math.max(6, Math.min(r.left, innerWidth - pr.width - 6))}px`;
  });
  const close = (e) => {
    if (e.type === 'keydown' ? e.key !== 'Escape' : pop.contains(e.target) || anchor.contains(e.target)) return;
    pop.remove();
    document.removeEventListener('mousedown', close);
    document.removeEventListener('keydown', close);
  };
  document.addEventListener('mousedown', close);
  document.addEventListener('keydown', close);
  return pop;
}

// ---------- Conversation background ----------

const WALLPAPERS = ['none', 'hills', 'sunset', 'night', 'dots', 'gingham', 'notebook', 'hearts'];
let wallpaper = { id: 'none' };

function applyWallpaper(wp) {
  wallpaper = wp || { id: 'none' };
  history.dataset.wp = wallpaper.id;
  if (wallpaper.path) history.style.setProperty('--wp', `url("${fileUrl(wallpaper.path)}")`);
  else history.style.removeProperty('--wp');
  $$('.wppop .sws button').forEach((b) => b.classList.toggle('on', b.dataset.id === wallpaper.id));
}
rm.on('wallpaper', applyWallpaper);

$('#btn-wp').onclick = (e) => {
  const open = $('.wppop');
  closePopovers();
  if (open) return;
  const pop = popover('wppop', e.currentTarget);
  pop.innerHTML = `<h4>${esc(t('wp.title'))}</h4>
    <div class="sws">${WALLPAPERS.map((w) => `<button data-id="${w}"><i data-wp="${w}"></i>${esc(t(`wp.${w}`))}</button>`).join('')}</div>
    <div class="foot"><button class="xp-btn" data-pick="1">${esc(t('wp.pick'))}</button><button class="xp-btn" data-all="1">${esc(t('wp.all'))}</button></div>`;
  applyWallpaper(wallpaper);
  pop.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) rm.pickWallpaper(id);
    else if (b.dataset.all) { rm.wallpaperForAll(id); pop.remove(); }
    else rm.setWallpaper(id, b.dataset.id);
  };
};

// ---------- Jump to a message (from the search in the contact list) ----------

let foundTimer = null;
function jumpTo({ ts, from, term }) {
  const el = $(`#history .msg.${from === 'me' ? 'me' : 'claude'}[data-ts="${Number(ts)}"]`);
  if (!el) return;
  el.classList.remove('found');
  void el.offsetWidth;
  el.classList.add('found');
  // Mark the words themselves, without touching the message's HTML.
  const ranges = [];
  const walker = document.createTreeWalker($('.text', el) || el, NodeFilter.SHOW_TEXT);
  while (term && walker.nextNode()) {
    const node = walker.currentNode;
    const text = I18N.fold(node.data);
    for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + term.length)) {
      const range = new Range();
      range.setStart(node, i);
      range.setEnd(node, i + term.length);
      ranges.push(range);
    }
  }
  CSS.highlights.set('found', new Highlight(...ranges));
  clearTimeout(foundTimer);
  foundTimer = setTimeout(() => CSS.highlights.delete('found'), 6000);
  const box = history.getBoundingClientRect();
  const r = (ranges[0] || el).getBoundingClientRect();
  history.scrollTop += r.top - box.top - box.height / 3;
}
rm.on('jump', jumpTo);

// ---------- Slash commands ----------

const APP_COMMANDS = [
  { name: 'clear', alias: 'new', run: () => rm.newSession(id) },
  { name: 'export', run: () => rm.exportChat(id) },
  { name: 'nudge', run: () => rm.nudge(id) },
];
// Shown before Claude Code has reported its own list for the first time.
const FALLBACK_COMMANDS = ['compact', 'context', 'usage'];
let cliCommands = null; // { names, commands } from the main process
let slashItems = [];
let slashSel = 0;

function allCommands() {
  const out = APP_COMMANDS.map((c) => ({ name: c.name, description: t(`slash.${c.name}`), app: true }));
  if (isCodex()) return out;
  const info = new Map((cliCommands?.commands || []).map((c) => [c.name, c]));
  const names = cliCommands?.names?.length ? cliCommands.names : FALLBACK_COMMANDS;
  for (const name of names) {
    if (name.startsWith('__') || APP_COMMANDS.some((c) => c.name === name)) continue;
    const c = info.get(name) || {};
    out.push({ name, description: c.description || (FALLBACK_COMMANDS.includes(name) ? t(`slash.${name}`) : ''), argumentHint: c.argumentHint || '' });
  }
  return out;
}

function closeSlash() {
  $('.slashpop')?.remove();
  slashItems = [];
}

// The list opens while the message is a single word starting with "/".
function updateSlash() {
  const m = /^\/([^\s]*)$/.exec(input.value);
  if (!m || document.activeElement !== input) return closeSlash();
  const q = m[1].toLowerCase();
  const all = allCommands();
  // Plain commands (/context) before plugin ones (/plugin:skill) that start the same way.
  const starts = all.filter((c) => c.name.toLowerCase().startsWith(q)).sort((a, b) => a.name.includes(':') - b.name.includes(':'));
  const contains = all.filter((c) => !starts.includes(c) && c.name.toLowerCase().includes(q));
  const prev = slashItems[slashSel]?.name;
  slashItems = starts.concat(contains);
  slashSel = Math.max(0, slashItems.findIndex((c) => c.name === prev));
  renderSlash();
}

function renderSlash() {
  let pop = $('.slashpop');
  if (!pop) {
    pop = document.createElement('div');
    pop.className = 'popover slashpop';
    document.body.appendChild(pop);
    pop.addEventListener('mousedown', (e) => {
      e.preventDefault(); // keep the focus in the message box
      const b = e.target.closest('[data-i]');
      if (b) pickSlash(Number(b.dataset.i), true);
    });
  }
  let html = `<h4>${esc(t('slash.title'))}</h4>`;
  if (!slashItems.length) html += `<div class="none">${esc(t('slash.none'))}</div>`;
  html += '<div class="items">' + slashItems.map((c, i) => `<div class="item${i === slashSel ? ' on' : ''}" data-i="${i}" title="${esc(c.description)}">
      <span class="nm">/${esc(c.name)}</span>${c.argumentHint ? `<span class="arg">${esc(c.argumentHint)}</span>` : ''}
      ${c.app ? `<span class="tag">${esc(t('slash.app'))}</span>` : ''}
      <span class="ds">${esc(c.description)}</span></div>`).join('') + '</div>';
  pop.innerHTML = html;
  const r = $('.compose').getBoundingClientRect();
  pop.style.left = `${r.left}px`;
  pop.style.width = `${Math.min(r.width, 520)}px`;
  pop.style.top = `${Math.max(6, r.top - pop.getBoundingClientRect().height - 4)}px`;
  pop.querySelector('.item.on')?.scrollIntoView({ block: 'nearest' });
}

// Tab fills the command in; Enter (or a click) also runs it when it needs nothing more.
function pickSlash(i, run) {
  const c = slashItems[i];
  if (!c) return;
  const typedInFull = input.value.trim() === `/${c.name}`;
  input.value = `/${c.name}${c.argumentHint ? ' ' : ''}`;
  closeSlash();
  input.focus();
  if (run && (!c.argumentHint || typedInFull)) send();
}

input.addEventListener('input', updateSlash);
input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) closeSlash(); }, 100));
window.addEventListener('resize', () => { if ($('.slashpop')) renderSlash(); });
rm.on('commands', (c) => { cliCommands = c; if ($('.slashpop')) updateSlash(); });

input.addEventListener('keydown', (e) => {
  if ($('.slashpop') && !e.isComposing) {
    const n = slashItems.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) slashSel = (slashSel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      return renderSlash();
    }
    if (e.key === 'Escape') { e.preventDefault(); return closeSlash(); }
    if (e.key === 'Tab' && n) { e.preventDefault(); return pickSlash(slashSel, false); }
    if (e.key === 'Enter' && !e.shiftKey && n) { e.preventDefault(); return pickSlash(slashSel, true); }
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send();
  }
});
$('#send').onclick = send;
$('#stop').onclick = () => rm.stop(id);
$('#btn-nudge').onclick = () => rm.nudge(id);
$('#btn-folder').onclick = () => rm.reveal(id);
$('#btn-new').onclick = () => rm.newSession(id);
$('#btn-export').onclick = () => rm.exportChat(id);
// ---------- İzin istekleri ----------

const permissions = new Map(); // istek id -> kart elemanı

function permDetail(req) {
  const i = req.input || {};
  const clip = (s, n = 1500) => (String(s).length > n ? String(s).slice(0, n) + '\n…' : String(s));
  switch (req.tool) {
    case 'Bash': return `<pre class="code">${esc(clip(i.command))}</pre>`;
    case 'Edit': {
      const diff = String(i.old_string || '').split('\n').map((l) => '- ' + l)
        .concat(String(i.new_string || '').split('\n').map((l) => '+ ' + l)).join('\n');
      return `<pre class="code">${esc(i.file_path || '')}\n\n${esc(clip(diff))}</pre>`;
    }
    case 'MultiEdit': return `<pre class="code">${esc(i.file_path || '')} (${(i.edits || []).length} edits)</pre>`;
    case 'Write': return `<pre class="code">${esc(i.file_path || '')}\n\n${esc(clip(i.content || '', 800))}</pre>`;
    case 'ExitPlanMode': return `<div class="plan">${fmt(i.plan || '')}</div>`;
    case 'WebFetch': return `<pre class="code">${esc(i.url || '')}</pre>`;
    default: return `<pre class="code">${esc(clip(JSON.stringify(i, null, 2), 800))}</pre>`;
  }
}

// What "always allow" would add, e.g. "Bash(npm test *)" or a folder, shown as the button's tooltip.
function ruleText(suggestions) {
  const out = [];
  for (const sug of suggestions) {
    for (const r of sug.rules || []) out.push(r.ruleContent ? `${r.toolName}(${r.ruleContent})` : r.toolName);
    for (const d of sug.directories || []) out.push(d);
    if (sug.mode) out.push(sug.mode);
  }
  return out.join('\n');
}

// Claude's own questions (AskUserQuestion): options to click, plus a box for another answer.
// One question with one choice is answered by the click itself; otherwise "Send answer" sends everything.
function questionCard(req) {
  const questions = (req.input?.questions || []).filter((q) => q && q.question);
  const quick = questions.length === 1 && !questions[0].multiSelect;
  const card = document.createElement('div');
  card.className = 'perm question';
  card.innerHTML = `<div class="head">🙋 ${esc(t('q.title', { name: chat.name }))}</div>
    ${questions.map((q, i) => `<div class="q" data-q="${i}">
      <div class="what">${q.header ? `<span class="hdr">${esc(q.header)}</span>` : ''}${esc(q.question)}${quick ? '' : ` <span class="how">(${esc(t(q.multiSelect ? 'q.pickMany' : 'q.pickOne'))})</span>`}</div>
      ${(q.options || []).map((o, k) => `<button class="opt${q.multiSelect ? ' many' : ''}" data-o="${k}"><span class="mk"></span><span><b>${esc(o.label)}</b>${o.description ? `<small>${esc(o.description)}</small>` : ''}</span></button>`).join('')}
      <input type="text" maxlength="2000" placeholder="${esc(t('q.other'))}"></div>`).join('')}
    <div class="btns"><button class="xp-btn allow" data-send="1" disabled>${esc(t('q.send'))}</button><button class="xp-btn" data-skip="1">${esc(t('q.skip'))}</button></div>`;
  const boxes = [...card.querySelectorAll('.q')];
  const answerOf = (box, q) => {
    const typed = box.querySelector('input').value.trim();
    const picked = [...box.querySelectorAll('.opt.on')].map((b) => q.options[b.dataset.o].label);
    return (q.multiSelect ? [...picked, typed] : [typed || picked[0]]).filter(Boolean).join(', ');
  };
  const update = () => { card.querySelector('[data-send]').disabled = !boxes.every((b, i) => answerOf(b, questions[i])); };
  const finish = (answers) => {
    card.querySelectorAll('button, input').forEach((x) => (x.disabled = true));
    rm.answerQuestions(id, req.id, answers);
  };
  const sendAll = () => {
    update();
    if (!card.querySelector('[data-send]').disabled) finish(Object.fromEntries(questions.map((q, i) => [q.question, answerOf(boxes[i], q)])));
  };
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.skip) return finish(null);
    if (b.dataset.send) return sendAll();
    const box = b.closest('.q');
    if (questions[box.dataset.q].multiSelect) b.classList.toggle('on');
    else {
      box.querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b));
      box.querySelector('input').value = '';
    }
    if (quick) sendAll(); else update();
  });
  card.addEventListener('input', (e) => {
    const box = e.target.closest('.q');
    if (!questions[box.dataset.q].multiSelect && e.target.value.trim()) box.querySelectorAll('.opt').forEach((x) => x.classList.remove('on'));
    update();
  });
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) sendAll(); });
  return card;
}

function addPermission(req) {
  if (permissions.has(req.id)) return;
  if (req.tool === 'AskUserQuestion') return showCard(req, questionCard(req), 'input'); // the caret in the text box, so a stray Enter never picks an option
  const isPlan = req.tool === 'ExitPlanMode';
  const card = document.createElement('div');
  card.className = 'perm';
  card.innerHTML = `
    <div class="head">🔐 ${esc(t(isPlan ? 'ask.planTitle' : 'ask.title', { name: chat.name }))}</div>
    <div class="what">${esc(isPlan ? t('ask.plan') : req.summary)}</div>
    ${req.description && !isPlan ? `<div class="desc">${esc(req.description)}</div>` : ''}
    ${permDetail(req)}
    <div class="btns">
      <button class="xp-btn allow" data-d="allow">${esc(t(isPlan ? 'ask.approve' : 'ask.allow'))}</button>
      ${!isPlan && req.suggestions?.length ? `<button class="xp-btn" data-d="always" title="${esc(ruleText(req.suggestions))}">${esc(t('ask.always'))}</button>` : ''}
      <button class="xp-btn" data-d="deny">${esc(t('ask.deny'))}</button>
    </div>`;
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    card.querySelectorAll('button').forEach((x) => (x.disabled = true));
    rm.answerPermission(id, req.id, b.dataset.d);
  });
  showCard(req, card, '.allow');
}

function showCard(req, card, focus) {
  permissions.set(req.id, card);
  if (live) history.insertBefore(card, live.nextSibling); else history.appendChild(card);
  scrollDown(true);
  renderStatus();
  // Never take the keyboard away while the user is typing a message.
  if (!input.value) card.querySelector(focus)?.focus({ preventScroll: true });
  if (card.offsetHeight > history.clientHeight) history.scrollTop += card.getBoundingClientRect().top - history.getBoundingClientRect().top - 6; // read it from the top
}

function removePermission(requestId) {
  permissions.get(requestId)?.remove();
  permissions.delete(requestId);
  renderStatus();
}

rm.on('permission', addPermission);
rm.on('permission-done', removePermission);
rm.on('permission-clear', () => [...permissions.keys()].forEach(removePermission));

// ---------- Yazı tipi ve renk (MSN'deki "Yazı tipini değiştir") ----------

const myFont = () => ({ family: '', color: '', bold: false, italic: false, underline: false, strike: false, ...(profile.font || {}) });

function applyInputFont() {
  const s = profile.font;
  input.setAttribute('style', msgStyle(s));
  input.classList.toggle('mc', hasColor(s));
}

function saveFont(patch) {
  profile.font = { ...myFont(), ...patch };
  applyInputFont();
  renderFontPanel();
  rm.updateProfile({ font: profile.font });
}

async function uploadFont() {
  await rm.pickCustomFonts();
  await loadCustomFonts();
  renderFontPanel();
}

function renderFontPanel() {
  const pop = $('.fontpop');
  if (!pop) return;
  const f = myFont();
  const groups = { classic: t('font.classic'), google: 'Google Fonts' };
  let list = '';
  let lastGroup = '';
  for (const [family, , group] of FONTS) {
    if (group !== lastGroup) {
      list += `<div class="grp">${esc(groups[group])}</div>`;
      lastGroup = group;
    }
    const label = family || t('font.default');
    const css = family ? `font-family:'${family}', var(--chat-font)` : '';
    list += `<button data-family="${esc(family)}" class="${f.family === family ? 'on' : ''}" style="${css}">${esc(label)}</button>`;
  }
  list += `<div class="grp">${esc(t('font.customGroup'))}</div>`;
  for (const cf of customFonts) {
    list += `<button data-family="${esc(cf.family)}" class="${f.family === cf.family ? 'on' : ''}" style="font-family:'${esc(cf.family)}', var(--chat-font)">${esc(cf.label)}</button>`;
  }
  list += `<button class="upload" data-upload="1">➕ ${esc(t('font.upload'))}</button>`;
  const tog = (k, label, css) => `<button class="xp-btn tog ${f[k] ? 'on' : ''}" data-tog="${k}" title="${esc(t(`font.${k}`))}" style="${css}">${label}</button>`;
  const swatches = [`<button class="sw auto ${f.color ? '' : 'on'}" data-color="" title="${esc(t('font.auto'))}"></button>`]
    .concat(FONT_COLORS.map((c) => `<button class="sw ${f.color === c ? 'on' : ''}" data-color="${c}" style="background:${c}"></button>`))
    .join('');
  pop.innerHTML = `
    <h4>${esc(t('chat.font'))}</h4>
    <div class="fonts">${list}</div>
    <div class="row">${tog('bold', 'B', 'font-weight:bold')}${tog('italic', 'I', 'font-style:italic')}${tog('underline', 'U', 'text-decoration:underline')}${tog('strike', 'S', 'text-decoration:line-through')}</div>
    <h4>${esc(t('font.color'))}</h4>
    <div class="row">${swatches}<input type="color" title="${esc(t('font.custom'))}" value="${f.color || '#1f5fbf'}"></div>
    <div class="preview"><span class="${hasColor(f) ? 'mc' : ''}" style="${msgStyle(f)}">${esc(t('font.preview'))}</span></div>`;
  const on = pop.querySelector('.fonts .on');
  if (on && !pop.dataset.scrolled) { on.scrollIntoView({ block: 'center' }); pop.dataset.scrolled = '1'; }
}

function openFontPanel(anchor) {
  if ($('.fontpop')) return closePopovers();
  closePopovers();
  const pop = document.createElement('div');
  pop.className = 'popover fontpop';
  document.body.appendChild(pop);
  renderFontPanel();
  const r = anchor.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.top = `${Math.max(6, r.top - pr.height - 4)}px`;
  pop.style.left = `${Math.max(6, Math.min(r.left, innerWidth - pr.width - 6))}px`;
  pop.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.upload) { uploadFont(); return; }
    if ('family' in b.dataset) saveFont({ family: b.dataset.family });
    else if (b.dataset.tog) saveFont({ [b.dataset.tog]: !myFont()[b.dataset.tog] });
    else if ('color' in b.dataset) saveFont({ color: b.dataset.color });
  });
  pop.addEventListener('change', (e) => {
    if (e.target.type === 'color') saveFont({ color: e.target.value });
  });
  const away = (e) => {
    if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) {
      pop.remove();
      document.removeEventListener('mousedown', away);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', away));
}

$('#btn-font').onclick = (e) => {
  e.stopPropagation();
  openFontPanel(e.currentTarget);
};

// ---------- Model, sürüm ve efor ----------

// ---------- Kullanım paneli ----------

let stats = null;

// Turkish writes %27, English 27%.
const pctText = (p) => t('stats.pct', { n: p > 0 && p < 9.95 ? p.toFixed(1) : Math.round(p) });
const kFmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1000 ? (n / 1000).toFixed(n >= 1e5 ? 0 : 1) + 'k' : String(n));

function untilText(seconds) {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 60) return t('stats.min', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? t('stats.hourMin', { h, m: m % 60 }) : t('stats.hour', { n: h });
  return t('stats.day', { n: Math.round(h / 24) });
}

function statBox(label, pct, value, sub) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const cls = p >= 90 ? 'hot' : p >= 70 ? 'warn' : '';
  return `<div class="box">
    <div class="hd"><span>${esc(label)}</span><b>${esc(value)}</b></div>
    ${pct === null ? '' : `<div class="bar"><div class="fill ${cls}" style="width:${p}%"></div></div>`}
    ${sub ? `<div class="sub" title="${esc(sub)}">${esc(sub)}</div>` : ''}
  </div>`;
}

function renderStats() {
  const box = $('#stats');
  if (!box) return;
  const rl = stats?.rateLimit;
  const u = stats?.usage;
  const out = [];

  for (const [key, label] of [['five_hour', t('stats.fiveHour')], ['seven_day', t('stats.sevenDay')]]) {
    const w = rl?.unifiedWindows?.[key];
    if (!w || typeof w.utilization !== 'number') continue;
    const pct = w.utilization * 100;
    const sub = w.resetsAt ? t('stats.resets', { t: untilText(w.resetsAt - Date.now() / 1000) }) : '';
    out.push(statBox(label, pct, pctText(pct), sub));
  }

  if (u?.context) {
    const win = u.contextWindow || 0;
    const pct = win ? (u.context / win) * 100 : null;
    out.push(statBox(t('stats.context'), pct, kFmt(u.context), win ? `${pctText(pct)} · ${kFmt(win)}` : ''));
  }

  if (u?.totalTokens) {
    // Below a cent the figure says nothing, so it is left out.
    const cost = u.totalCost >= 0.01 ? t('stats.cost', { c: '$' + u.totalCost.toFixed(u.totalCost < 10 ? 2 : 1) }) : '';
    out.push(statBox(t('stats.chat'), null, t('stats.tokens', { n: kFmt(u.totalTokens) }), cost));
  }

  box.innerHTML = out.length ? out.join('') : `<div class="empty">${esc(t('stats.empty'))}</div>`;
}

rm.on('stats', (s) => { stats = s; renderStats(); if ($('.schedpop')) renderSchedPop(); });
setInterval(renderStats, 60000);

const isCodex = () => String(chat.provider).startsWith('codex');
const isChatOnly = () => chat.provider === 'claude-chat' || chat.provider === 'codex-chat';
let codexModels = [];

const PERM_OPTIONS = {
  claude: ['manual', 'plan', 'acceptEdits', 'bypassPermissions'].map((v) => [v, `perm.${v}`]),
  codex: ['read-only', 'workspace-write', 'danger-full-access'].map((v) => [v, `sandbox.${v}`]),
};

function renderPermPicker() {
  const opts = PERM_OPTIONS[isCodex() ? 'codex' : 'claude'];
  $('#perm').innerHTML = opts.map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join('');
  const current = chat.permissionMode === 'default' ? 'manual' : chat.permissionMode;
  $('#perm').value = opts.some(([v]) => v === current) ? current : opts[isCodex() ? 1 : 2][0];
}

// ChatGPT: one list of the models the signed-in account can use, with their own effort levels.
function renderCodexPickers() {
  $('#family').style.display = 'none';
  $('#version').style.display = '';
  $('#version').innerHTML = `<option value="">${esc(t('chat.modelDefault'))}</option>`
    + codexModels.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
  $('#version').value = codexModels.some((m) => m.id === chat.model) ? chat.model : '';
  const model = codexModels.find((m) => m.id === chat.model) || codexModels[0];
  const allowed = model ? model.efforts : [];
  const effortSel = $('#effort');
  effortSel.disabled = allowed.length === 0;
  effortSel.innerHTML = `<option value="">${esc(t('effort.default'))}</option>`
    + allowed.map((e) => `<option value="${e}">${esc(t(`effort.${e}`))}</option>`).join('');
  effortSel.value = allowed.includes(chat.effort) ? chat.effort : '';
}

function renderModelPickers() {
  renderPermPicker();
  // A plain chat has no folder and no permission modes.
  $('#perm').closest('label').style.display = isChatOnly() ? 'none' : '';
  $('#btn-folder').style.display = isChatOnly() ? 'none' : '';
  if (isCodex()) return renderCodexPickers();
  $('#family').style.display = '';
  const { family, version } = MODELS.parse(chat.model);
  $('#family').innerHTML =
    `<option value="">${esc(t('chat.modelDefault'))}</option>` +
    MODELS.FAMILIES.map((f) => `<option value="${f.key}">${f.name}</option>`).join('');
  $('#family').value = family;

  const fam = MODELS.FAMILIES.find((f) => f.key === family);
  $('#version').style.display = fam ? '' : 'none';
  $('#version').innerHTML = fam
    ? `<option value="">${esc(t('chat.latest'))}</option>` +
      fam.versions.map((v) => `<option value="${v.id}">${fam.name} ${v.label}</option>`).join('')
    : '';
  $('#version').value = version;

  const allowed = MODELS.efforts(chat.model);
  const effortSel = $('#effort');
  effortSel.disabled = allowed.length === 0;
  effortSel.title = allowed.length ? '' : t('chat.effortNone');
  effortSel.innerHTML =
    `<option value="">${esc(t('effort.default'))}</option>` +
    allowed.map((e) => `<option value="${e}">${esc(t(`effort.${e}`))}</option>`).join('');
  effortSel.value = allowed.includes(chat.effort) ? chat.effort : '';
}

$('#family').onchange = (e) => rm.updateChat(id, { model: e.target.value });
$('#version').onchange = (e) => rm.updateChat(id, { model: e.target.value || (isCodex() ? '' : $('#family').value) });
$('#effort').onchange = (e) => rm.updateChat(id, { effort: e.target.value });
$('#perm').onchange = (e) => rm.updateChat(id, { permissionMode: e.target.value });
$('#btn-emo').onclick = (e) => {
  e.stopPropagation();
  openGrid(e.currentTarget, EMOTICONS, t('emoticons'), (emo) => {
    const { selectionStart: a, selectionEnd: b, value } = input;
    input.value = value.slice(0, a) + emo + value.slice(b);
    input.focus();
    input.selectionStart = input.selectionEnd = a + emo.length;
  });
};
$('#dp-claude').onclick = (e) => {
  e.stopPropagation();
  openGrid(e.currentTarget, AVATARS.map((a) => a[0]), t('chatAvatar'), (a) => rm.updateChat(id, { avatar: a }), 4);
};

// ---------- Ana süreçten gelen olaylar ----------

rm.on('message', (m) => {
  chat.messages.push(m);
  if (m.from === 'claude' && live) {
    live.remove();
    live = null;
    liveText = '';
  }
  const stick = nearBottom() || m.from === 'me';
  history.appendChild(renderMessage(m));
  applyLinkMode();
  scrollDown(stick);
  if (m.from === 'claude' || m.from === 'me') renderStatus();
});

rm.on('delta', (text) => {
  const stick = nearBottom();
  if (!live) {
    live = document.createElement('div');
    live.className = 'msg claude live';
    live.innerHTML = `<div class="who">${esc(t('says', { name: chat.name }))}</div><div class="text"></div>`;
    history.appendChild(live);
  }
  liveText += text;
  live.querySelector('.text').innerHTML = fmtLive(liveText);
  scrollDown(stick);
});

rm.on('busy', setBusy);
rm.on('asking', (on) => { asking = !!on; renderStatus(); });

rm.on('chat-updated', (c) => {
  chat = c;
  renderStars();
  renderChrome();
  const cards = [...permissions.values()];
  renderAll();
  cards.forEach((card) => history.appendChild(card));
  renderStatus();
});

rm.on('profile', (p) => {
  profile = p;
  renderChrome();
  const cards = [...permissions.values()];
  renderAll();
  cards.forEach((card) => history.appendChild(card));
  applyInputFont();
  renderFontPanel();
  applyLinkMode();
});

rm.on('shake', () => {
  document.body.classList.remove('shake');
  void document.body.offsetWidth;
  document.body.classList.add('shake');
});

(async () => {
  applyI18n();
  initTitlebar();
  const res = await rm.getChat(id);
  chat = res.chat;
  profile = res.profile;
  busy = res.busy;
  asking = !!res.asking;
  codexModels = res.codexModels || [];
  stats = res.stats || null;
  cliCommands = res.commands || null;
  if (!chat) return window.close();
  await loadCustomFonts();
  renderChrome();
  renderAll();
  renderStatus();
  applyInputFont();
  applyLinkMode();
  renderStats();
  renderScheduled();
  renderStars();
  applyWallpaper(res.wallpaper);
  const jump = new URLSearchParams(location.search).get('jump');
  if (jump) jumpTo(JSON.parse(jump));
  input.focus();
  (res.pending || []).forEach(addPermission);
})();
