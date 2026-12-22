/* global rm, t, I18N, LOCALE, $, $$, esc, LOGO_SVG, STATUS, buddySvg, AVATARS, avatarHtml, openGrid, Sounds, initTitlebar, applyShortcuts, applyI18n */

let state = null;
let selected = null;
let renaming = null;
let renamingGroup = null;
let found = null; // { q, items, more }: messages that match the search box
let closedGroups = new Set();

const TIPS = t('list.tips');
let tipIndex = Math.floor(Math.random() * TIPS.length);

function showTip() {
  $('#tip').innerHTML = `<span style="font-size:22px">💡</span><span><b>${t('list.tipLabel')}</b> ${TIPS[tipIndex % TIPS.length]}</span>`;
  tipIndex++;
}

// ---------- Oturum açma ----------

let draftAvatar = '🦊';

function renderSignin() {
  document.body.querySelector('#signin').style.display = 'flex';
  $('#main').style.display = 'none';
  $('#si-logo').innerHTML = LOGO_SVG(40);
  draftAvatar = state.profile.avatar || '🦊';
  $('#si-avatar').innerHTML = avatarHtml(draftAvatar, 'xl');
  $('#si-name').value = state.profile.name || '';
  $('#si-status').value = state.profile.status || 'online';
  const note = $('#si-note');
  if (state.claudePath) {
    note.className = 'si-note';
    note.textContent = t('signin.claudeFound', { path: state.claudePath });
  } else {
    note.className = 'si-note bad';
    note.textContent = t('signin.claudeMissing');
  }
  setTimeout(() => $('#si-name').focus(), 50);
}

function pickAvatar(anchor, onPick) {
  openGrid(anchor, AVATARS.map((a) => a[0]), t('pickAvatar'), onPick, 4);
}

$('#si-avatar').onclick = $('#si-avatar-btn').onclick = (e) => {
  e.stopPropagation();
  pickAvatar(e.currentTarget, (a) => {
    draftAvatar = a;
    $('#si-avatar').innerHTML = avatarHtml(a, 'xl');
  });
};

async function signIn() {
  const name = $('#si-name').value.trim() || t('signin.defaultName');
  $('#si-go').disabled = true;
  $('#si-progress').style.display = 'flex';
  await new Promise((r) => setTimeout(r, 1300));
  await rm.updateProfile({ name, status: $('#si-status').value, avatar: draftAvatar, signedIn: true });
  if (state.profile.sounds !== false) Sounds.play('login');
  $('#si-go').disabled = false;
  $('#si-progress').style.display = 'none';
  state = await rm.getState();
  render();
}
$('#si-go').onclick = signIn;
$('#si-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') signIn(); });

// ---------- Ana liste ----------

function renderHeader() {
  const p = state.profile;
  $('#me-avatar').innerHTML = avatarHtml(p.avatar, 'l');
  $('#me-name').textContent = p.name;
  $('#me-status').value = p.status;
  if (document.activeElement !== $('#me-personal')) $('#me-personal').value = p.personal || '';
}

function renderUsage() {
  const rl = state.rateLimit;
  const box = $('#usage');
  if (!rl || typeof rl.unifiedWindows !== 'object' && typeof rl.utilization !== 'number') {
    box.style.display = 'none';
    return;
  }
  const win = rl.unifiedWindows?.five_hour || rl;
  const util = typeof win.utilization === 'number' ? win.utilization : null;
  if (util === null) { box.style.display = 'none'; return; }
  const pct = Math.round(util * 100);
  box.style.display = 'flex';
  $('#usage-fill').className = `fill ${pct >= 90 ? 'hot' : pct >= 80 ? 'warn' : ''}`;
  $('#usage-fill').style.width = `${Math.min(100, pct)}%`;
  $('#usage-pct').textContent = `${pct}%`;
  const reset = win.resetsAt || rl.resetsAt;
  box.title = reset ? `${t('list.usageTitle')} · ${t('list.resets', { time: new Date(reset * 1000).toLocaleString(LOCALE) })}` : t('list.usageTitle');
}

function contactIcon(c) {
  if (c.waiting) return buddySvg('#e0412f', 'blink');
  if (c.busy && c.asking) return buddySvg('#8a4bd8', 'blink'); // a question card is open
  if (c.busy) return buddySvg('#f0b000', 'pulse');
  if (c.asking) return buddySvg('#8a4bd8', c.unread ? 'blink' : '');
  if (c.unread) return buddySvg('#ff7a1a', 'blink');
  return buddySvg('#43b83a');
}

function contactHtml(c) {
  const cls = ['contact', c.unread ? 'unread' : '', selected === c.id ? 'sel' : ''].join(' ');
  if (renaming === c.id) {
    return `<div class="${cls}" data-id="${c.id}">${contactIcon(c)}<input type="text" class="rename" value="${esc(c.name)}" maxlength="60"></div>`;
  }
  // After a reply: the "while you were away" line, or a note that Claude is waiting for an answer.
  const sub = c.waiting ? t('list.waiting') : c.busy && c.asking ? t('list.asking') : c.busy ? t('list.typing')
    : c.summary && (c.unread || c.asking) ? `- 📝 ${c.summary}`
    : c.asking ? t('list.asking')
    : c.last ? `- ${c.last}` : c.provider === 'claude-chat' || c.provider === 'codex-chat' ? '' : `- ${c.cwd}`;
  const badge = String(c.provider).startsWith('codex') ? `<span class="prov codex">${esc(t('prov.codex'))}</span>` : '';
  return `<div class="${cls}" data-id="${c.id}" draggable="true" title="${c.provider === 'claude-chat' || c.provider === 'codex-chat' ? '' : esc(c.cwd)}">${contactIcon(c)}<span class="cn">${esc(c.name)}</span>${badge}${c.scheduledAt ? `<span class="sch" title="${esc(`${t('sched.sent')}: ${I18N.whenText(t, c.scheduledAt)}`)}">⏰</span>` : ''}<span class="cm">${esc(sub)}</span></div>`;
}

// Messages that contain the search words; a click opens the chat at that message.
function hitsHtml() {
  if (!found?.items.length) return '';
  const day = (ts) => new Date(ts).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return `<div class="group ${closedGroups.has('hits') ? 'closed' : ''}" data-group="hits">
    <div class="group-head"><span class="tri"></span>${esc(t('search.messages'))} (${found.items.length}${found.more ? '+' : ''})</div>
    ${found.items.map((h, i) => `<div class="hit" data-hit="${i}">
      <div class="top"><b>${esc(h.avatar)} ${esc(h.name)}</b><small>${esc(day(h.ts))}</small></div>
      <div class="sn">${h.from === 'me' ? `${esc(t('search.you'))}: ` : ''}${esc(h.before)}<mark>${esc(h.match)}</mark>${esc(h.after)}</div></div>`).join('')}
    ${found.more ? `<div class="hits-more">${esc(t('search.more', { n: found.items.length }))}</div>` : ''}
  </div>`;
}

let searchTimer = null;
function onSearch() {
  clearTimeout(searchTimer);
  const q = $('#search').value.trim();
  if (q.length < 2) found = null;
  else searchTimer = setTimeout(async () => {
    const r = await rm.search(q);
    if ($('#search').value.trim() !== q) return; // typed on meanwhile
    found = r;
    if (!renaming && !renamingGroup) renderGroups();
  }, 150);
  renderGroups();
}

// Wires an inline name box: Enter or clicking away saves, Escape cancels.
function inlineRename(input, done) {
  input.focus();
  input.select();
  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    done(save ? input.value.trim() : '');
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

function renderGroups() {
  const q = I18N.fold($('#search').value.trim());
  const chats = state.chats
    .filter((c) => !q || I18N.fold(c.name).includes(q) || I18N.fold(c.cwd).includes(q))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const box = $('#groups');

  if (!state.chats.length) {
    box.innerHTML = `<div class="empty">${esc(t('list.empty'))}<br><br><button class="xp-btn" id="empty-new">${esc(t('list.newChat'))}</button><br><br><button class="xp-btn" id="empty-import">${esc(t('list.importChat'))}</button><br><br>${esc(t('list.emptyHint'))}</div>`;
    $('#empty-new').onclick = newChat;
    $('#empty-import').onclick = () => rm.openImport();
    return;
  }

  // Pinned chats on top, then the user's own groups, then everything else.
  const own = state.groups || [];
  const groupOf = (c) => (own.some((g) => g.id === c.group) ? c.group : 'all');
  const groups = [
    { key: 'pinned', title: t('list.pinned'), items: chats.filter((c) => c.pinned) },
    ...own.map((g) => ({ key: g.id, title: g.name, own: true, items: chats.filter((c) => !c.pinned && c.group === g.id) })),
    { key: 'all', title: t(own.length ? 'group.others' : 'list.chats'), items: chats.filter((c) => !c.pinned && groupOf(c) === 'all') },
  ];
  box.innerHTML = groups
    .filter((g) => g.items.length || (!q && g.key !== 'pinned'))
    .map((g) => {
      return `<div class="group ${closedGroups.has(g.key) ? 'closed' : ''}" data-group="${g.key}">
        <div class="group-head"><span class="tri"></span>${renamingGroup === g.key
          ? `<input type="text" class="rename-group" value="${esc(g.title)}" maxlength="40">`
          : `<span class="gn">${esc(g.title)}</span> (${g.items.length})`}</div>
        ${g.items.map(contactHtml).join('') || (g.own ? `<div class="gempty">${esc(t('group.empty'))}</div>` : '')}
      </div>`;
    })
    .join('') + hitsHtml() || `<div class="empty">${esc(t('list.noMatch'))}</div>`;

  const input = $('.rename', box);
  if (input) {
    inlineRename(input, (name) => {
      const id = renaming;
      renaming = null;
      if (name) rm.updateChat(id, { name });
      else renderGroups();
    });
  }
  const groupInput = $('.rename-group', box);
  if (groupInput) {
    inlineRename(groupInput, (name) => {
      const gid = renamingGroup;
      renamingGroup = null;
      if (name) rm.renameGroup(gid, name);
      else renderGroups();
    });
  }
}

function render() {
  if (!state.profile.signedIn) return renderSignin();
  $('#signin').style.display = 'none';
  $('#main').style.display = 'flex';
  renderHeader();
  renderUsage();
  renderGroups();
}

$('#groups').addEventListener('click', (e) => {
  const hit = e.target.closest('.hit');
  if (hit) {
    const h = found.items[Number(hit.dataset.hit)];
    return rm.openChat(h.chatId, { ts: h.ts, from: h.from, term: h.term });
  }
  const head = e.target.closest('.group-head');
  if (head) {
    if (renamingGroup) return;
    const key = head.parentElement.dataset.group;
    closedGroups.has(key) ? closedGroups.delete(key) : closedGroups.add(key);
    rm.setClosedGroups([...closedGroups]);
    return renderGroups();
  }
  const c = e.target.closest('.contact');
  if (c && !renaming) {
    selected = c.dataset.id;
    $$('.contact').forEach((el) => el.classList.toggle('sel', el.dataset.id === selected));
  }
});
$('#groups').addEventListener('dblclick', (e) => {
  const c = e.target.closest('.contact');
  if (c && !renaming) rm.openChat(c.dataset.id);
});
$('#groups').addEventListener('contextmenu', (e) => {
  const c = e.target.closest('.contact');
  if (e.target.closest('input, .hit')) return;
  if (!c) {
    e.preventDefault();
    return rm.groupMenu(e.target.closest('.group')?.dataset.group || '');
  }
  e.preventDefault();
  selected = c.dataset.id;
  $$('.contact').forEach((el) => el.classList.toggle('sel', el.dataset.id === selected));
  rm.contextMenu(c.dataset.id);
});
// Drag a chat onto a group to move it there (onto Pinned to pin it).
let dragged = null;
const dropGroup = (e) => {
  const g = dragged && e.target.closest?.('.group');
  return g && g.dataset.group !== 'hits' ? g : null;
};
const clearDrop = () => $$('.group.drop').forEach((g) => g.classList.remove('drop'));
$('#groups').addEventListener('dragstart', (e) => {
  dragged = e.target.closest?.('.contact')?.dataset.id || null;
  if (dragged) e.dataTransfer.effectAllowed = 'move';
});
$('#groups').addEventListener('dragover', (e) => {
  const g = dropGroup(e);
  if (g?.classList.contains('drop')) return;
  clearDrop();
  g?.classList.add('drop');
});
$('#groups').addEventListener('drop', (e) => {
  const g = dropGroup(e);
  if (g) rm.moveChat(dragged, g.dataset.group);
});
document.addEventListener('dragend', () => { dragged = null; clearDrop(); });

document.addEventListener('keydown', (e) => {
  if (renaming || document.activeElement?.tagName === 'INPUT') return;
  if (e.key === 'Enter' && selected) rm.openChat(selected);
});

// Main shows a Claude / ChatGPT menu when both are installed, then asks for the folder.
// "New chat" menu in the app's own XP style: icon, title and a short line per option.
const NEW_CHAT_OPTIONS = [
  { provider: 'claude-chat', icon: '✨', needs: 'claude', title: 'newmenu.chat', desc: 'newmenu.chatDesc' },
  { provider: 'codex-chat', icon: '💬', needs: 'codex', title: 'newmenu.gpt', desc: 'newmenu.gptDesc' },
  { provider: 'claude', icon: '🤖', needs: 'claude', title: 'newmenu.code', desc: 'newmenu.codeDesc' },
  { provider: 'codex', icon: '🧠', needs: 'codex', title: 'newmenu.codex', desc: 'newmenu.codexDesc' },
];

function closeNewMenu() {
  $('#newmenu')?.remove();
  document.removeEventListener('mousedown', newMenuAway, true);
  document.removeEventListener('keydown', newMenuKeys, true);
}
function newMenuAway(e) {
  if (!e.target.closest('#newmenu') && !e.target.closest('#add, #new-chat, #empty-new')) closeNewMenu();
}
function newMenuKeys(e) {
  const items = $$('#newmenu .nm-item:not(.off)');
  const i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); closeNewMenu(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = items.length;
    items[(i + (e.key === 'ArrowDown' ? 1 : n - 1) + (i < 0 ? 1 : 0)) % n]?.focus();
  }
}

function newChat(e) {
  if ($('#newmenu')) return closeNewMenu();
  const have = state.providers || { claude: !!state.claudePath, codex: false };
  const menu = document.createElement('div');
  menu.id = 'newmenu';
  menu.innerHTML = `<div class="nm-head">${esc(t('newmenu.title'))}</div>` + NEW_CHAT_OPTIONS.map((o) => {
    const ok = have[o.needs];
    return `<button class="nm-item${ok ? '' : ' off'}" data-p="${o.provider}" ${ok ? '' : 'disabled'}>
      <span class="nm-ico">${o.icon}</span>
      <span class="nm-txt"><b>${esc(t(o.title))}</b><small>${esc(ok ? t(o.desc) : t('newmenu.missing'))}</small></span>
    </button>`;
  }).join('');
  document.body.appendChild(menu);
  const anchor = (e && e.currentTarget) || $('#new-chat');
  const r = anchor.getBoundingClientRect();
  const h = menu.offsetHeight;
  const w = menu.offsetWidth;
  const below = r.bottom + 4 + h < innerHeight;
  menu.style.top = `${below ? r.bottom + 4 : Math.max(6, r.top - h - 4)}px`;
  menu.style.left = `${Math.max(6, Math.min(r.left, innerWidth - w - 6))}px`;
  menu.classList.add(below ? 'down' : 'up');
  menu.addEventListener('click', (ev) => {
    const b = ev.target.closest('.nm-item:not(.off)');
    if (!b) return;
    closeNewMenu();
    rm.newChat(b.dataset.p);
  });
  document.addEventListener('mousedown', newMenuAway, true);
  document.addEventListener('keydown', newMenuKeys, true);
  menu.querySelector('.nm-item:not(.off)')?.focus();
}
$('#add').onclick = newChat;
$('#new-chat').onclick = newChat;
$('#import-chat').onclick = () => rm.openImport();
$('#search').addEventListener('input', onSearch);

$('#me-avatar').onclick = (e) => {
  e.stopPropagation();
  pickAvatar(e.currentTarget, (a) => rm.updateProfile({ avatar: a }));
};
$('#me-status').onchange = (e) => rm.updateProfile({ status: e.target.value });
$('#me-personal').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#me-personal').addEventListener('blur', (e) => rm.updateProfile({ personal: applyShortcuts(e.target.value.trim()) }));
$('#me-name').ondblclick = () => rm.updateProfile({ signedIn: false });

rm.on('state', (s) => {
  state = s;
  if (!renaming && !renamingGroup) render();
  else { renderHeader(); renderUsage(); }
});
rm.on('rename', (id) => { renaming = id; renderGroups(); });
rm.on('rename-group', (gid) => {
  renamingGroup = gid;
  closedGroups.delete(gid);
  $('#search').value = '';
  found = null;
  renderGroups();
});
rm.on('delete', (id) => rm.deleteChat(id));

// Durum seçeneklerinin parantezli hali (eski usul) ve dil seçimi
$('#me-status').innerHTML = ['online', 'busy', 'away', 'hidden']
  .map((k) => `<option value="${k}">(${esc(t(`status.${k}`))})</option>`)
  .join('');
const langOptions = [`<option value="auto">${esc(t('langAuto'))}</option>`]
  .concat(I18N.LANGS.map((l) => `<option value="${l}">${esc(I18N.STRINGS[l].langName)}</option>`))
  .join('');
$$('.lang-select').forEach((sel) => {
  sel.innerHTML = langOptions;
  sel.onchange = () => rm.updateProfile({ lang: sel.value });
});
$('#open-settings').onclick = () => rm.openSettings();


(async () => {
  applyI18n();
  initTitlebar('Retro Messenger');
  state = await rm.getState();
  $$('.lang-select').forEach((sel) => (sel.value = state.profile.lang || 'auto'));
  closedGroups = new Set(state.closedGroups);
  render();
  showTip();
  setInterval(showTip, 20000);
})();
