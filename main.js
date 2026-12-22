const { app, BrowserWindow, ipcMain, dialog, Menu, shell, screen, clipboard, nativeTheme, nativeImage } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');
const store = require('./src/store');
const { ClaudeSession, resolveEnvironment, describeTool } = require('./src/claude-session');
const { CodexSession, findCodex, listModels: codexModels } = require('./src/codex-session');
const history = require('./src/history');
const exporter = require('./src/export');
const updater = require('./src/updater');
// Update checks run on macOS and Windows (the only platforms this app ships for).
const UPDATES = process.platform === 'darwin' || process.platform === 'win32';
const sounds = require('./src/sounds');
const customFonts = require('./src/customfonts');
const { summarize, endsWithQuestion } = require('./src/summary');
const { searchMessages } = require('./src/search');
const wallpapers = require('./src/wallpapers');
const tray = require('./src/tray');
const I18N = require('./renderer/i18n');
const MODELS = require('./renderer/models');

const isMac = process.platform === 'darwin';
const PRELOAD = path.join(__dirname, 'preload.js');
const page = (name) => path.join(__dirname, 'renderer', name);

let env = { env: process.env, claudePath: null };
let listWin = null;
const toastWins = [null, null]; // [chat notifications, usage limit warning above it]
let importWin = null;
let settingsWin = null;
let rateLimit = null;
const chatWins = new Map(); // sohbet id -> pencere
const sessions = new Map(); // sohbet id -> ClaudeSession
const busy = new Set();
const pending = new Map(); // sohbet id -> Map(istek id -> izin isteği)
const userDenied = new Set(); // bu turda kullanıcının bir isteği reddettiği sohbetler
const unread = new Set();
const asking = new Set(); // chats whose last reply is waiting for the user's answer
const summaries = new Map(); // chat id -> one-line "while you were away" summary
const turns = new Map(); // chat id -> { user, steps } for the turn in progress
const queuedNudge = new Set(); // nudges sent while Claude was busy, answered when the step ends

const alive = (w) => w && !w.isDestroyed();
const currentLang = () => I18N.resolveLang(store.profile().lang, app.getLocale());
const t = (key, vars) => I18N.makeT(currentLang())(key, vars);

// 'system' follows macOS / Windows; 'light' and 'dark' force a theme. The CSS reacts through prefers-color-scheme.
function applyTheme() {
  const pref = store.profile().theme;
  nativeTheme.themeSource = ['light', 'dark'].includes(pref) ? pref : 'system';
}
const windowBg = () => (nativeTheme.shouldUseDarkColors ? '#1c2331' : '#ffffff');

function makeWindow(opts) {
  const win = new BrowserWindow({
    frame: false,
    show: false,
    backgroundColor: windowBg(),
    ...opts,
    webPreferences: { preload: PRELOAD, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.once('ready-to-show', () => win.show());
  return win;
}

// ---------- Durum ----------

function lastSnippet(chat) {
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const m = chat.messages[i];
    if (m.from !== 'claude' && m.from !== 'me') continue;
    const text = m.text.replace(/[`*#]/g, '').replace(/\s+/g, ' ').trim();
    if (text) return text.slice(0, 80);
    if (m.files?.length) return '📎 ' + m.files.map((f) => f.name).join(', ').slice(0, 78);
  }
  return '';
}

// ---------- Dosya ekleri ----------

const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const MAX_INLINE_IMAGE = 5 * 1024 * 1024; // bigger images go to Claude as a path instead
const MAX_FILES = 10;
const attachmentsDir = () => path.join(app.getPath('userData'), 'attachments');

function describeFile(p) {
  try {
    const st = fs.statSync(p);
    const mime = IMAGE_TYPES[path.extname(p).toLowerCase()] || null;
    return { path: p, name: path.basename(p), size: st.size, kind: st.isDirectory() ? 'folder' : mime ? 'image' : 'file', mime };
  } catch {
    return null;
  }
}

// Images small enough are sent inline so Claude sees them right away; everything is also listed by path.
// Claude gets images as base64 blocks; Codex gets them as -i file paths.
function buildContent(text, files, provider = 'claude') {
  if (!files.length) return text;
  const blocks = [];
  const inline = new Set();
  for (const f of files) {
    if (f.kind === 'image' && f.size <= MAX_INLINE_IMAGE) {
      blocks.push(String(provider).startsWith('codex')
        ? { type: 'image', path: f.path }
        : { type: 'image', source: { type: 'base64', media_type: f.mime, data: fs.readFileSync(f.path).toString('base64') } });
      inline.add(f.path);
    }
  }
  const note = (f) => (f.kind === 'folder' ? ' (folder)' : inline.has(f.path) ? ' (image, already included above; no need to open it)' : '');
  const list = files.map((f) => `- ${f.path}${note(f)}`).join('\n');
  blocks.push({ type: 'text', text: `${text}${text ? '\n\n' : ''}[Attached ${files.length === 1 ? 'file' : 'files'}]\n${list}` });
  return blocks;
}

// Requests waiting for the user: Claude's questions (question = true) or permission requests.
const isQuestion = (req) => req.tool === 'AskUserQuestion';
const hasPending = (id, question) => [...(pending.get(id)?.values() || [])].some((r) => isQuestion(r) === question);

function snapshot() {
  return {
    profile: store.profile(),
    claudePath: env.claudePath && env.claudePath.replace(os.homedir(), '~'),
    codexPath: env.codexPath && env.codexPath.replace(os.homedir(), '~'),
    appVersion: require('./package.json').version,
    update: UPDATES ? updater.state : null,
    updatesEnabled: UPDATES,
    providers: { claude: !!env.claudePath, codex: !!env.codexPath },
    rateLimit,
    groups: store.get('groups'),
    closedGroups: store.get('closedGroups'),
    chats: store.chats().map((c) => ({
      id: c.id,
      name: c.name,
      cwd: c.cwd,
      avatar: c.avatar,
      provider: c.provider || 'claude',
      pinned: c.pinned,
      group: c.group || null,
      scheduledAt: c.scheduled?.length ? Math.min(...c.scheduled.map((s) => s.at)) : null,
      updatedAt: c.updatedAt,
      busy: busy.has(c.id),
      waiting: hasPending(c.id, false),
      unread: unread.has(c.id),
      asking: asking.has(c.id) || hasPending(c.id, true),
      summary: summaries.get(c.id) || '',
      last: lastSnippet(c),
    })),
  };
}

function pushState() {
  if (alive(listWin)) listWin.webContents.send('state', snapshot());
  if (alive(settingsWin)) settingsWin.webContents.send('state', snapshot());
  updateTray();
}

// The stats panel in a conversation: account limits (Claude only) and this chat's usage.
function statsFor(id) {
  const chat = store.getChat(id);
  if (!chat) return null;
  return {
    rateLimit: String(chat.provider).startsWith('codex') ? null : rateLimit,
    limitResetAt: limitResetAt(),
    usage: chat.usage || null,
  };
}

// ---------- Slash commands ----------
// The commands Claude Code accepts come with each session's start; they are remembered per kind of chat
// (project chats see skills and plugins, plain chats only the built-ins) so the list is ready next time.
const slashCache = { claude: null, 'claude-chat': null };
const slashFile = () => path.join(app.getPath('userData'), 'slash-commands.json');
function loadSlashCache() {
  try { Object.assign(slashCache, JSON.parse(fs.readFileSync(slashFile(), 'utf8'))); } catch { /* none yet */ }
}
const slashKind = (chat) => (chat.provider === 'claude-chat' ? 'claude-chat' : String(chat.provider).startsWith('codex') ? null : 'claude');
const commandsFor = (chat) => (chat && slashKind(chat) ? slashCache[slashKind(chat)] || null : null);

function updateCommands(chat, ev) {
  const kind = slashKind(chat);
  if (!kind) return;
  const old = slashCache[kind] || { names: [], commands: [] };
  const next = { names: ev.names || old.names, commands: ev.commands || old.commands };
  if (JSON.stringify(next) === JSON.stringify(old)) return;
  slashCache[kind] = next;
  try { fs.writeFileSync(slashFile(), JSON.stringify(slashCache)); } catch { /* not important */ }
  for (const c of store.chats()) if (slashKind(c) === kind) sendToChat(c.id, 'commands', next);
}

function sendStats(id) {
  sendToChat(id, 'stats', statsFor(id));
}

function sendToChat(id, channel, payload) {
  const w = chatWins.get(id);
  if (alive(w)) w.webContents.send(channel, payload);
}

// A 16x16 red dot for the Windows taskbar, drawn pixel by pixel (BGRA) so no image file is needed.
let unreadDot = null;
function redDot() {
  if (unreadDot) return unreadDot;
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      const i = (y * size + x) * 4;
      const inner = d <= 6.2;
      const alpha = Math.max(0, Math.min(1, 7.5 - d));
      buf[i] = inner ? 0x2b : 0xff; // B
      buf[i + 1] = inner ? 0x2b : 0xff; // G
      buf[i + 2] = inner ? 0xd9 : 0xff; // R
      buf[i + 3] = Math.round(alpha * 255);
    }
  }
  unreadDot = nativeImage.createFromBitmap(buf, { width: size, height: size });
  return unreadDot;
}

function updateBadge() {
  if (isMac && app.dock) app.dock.setBadge(unread.size ? String(unread.size) : '');
  else if (process.platform === 'win32') {
    if (alive(listWin)) listWin.setOverlayIcon(unread.size ? redDot() : null, unread.size ? t('badge.unread', { n: unread.size }) : '');
  } else app.setBadgeCount(unread.size);
}

function markRead(id) {
  if (unread.delete(id)) {
    updateBadge();
    pushState();
  }
  const w = chatWins.get(id);
  if (alive(w)) w.flashFrame(false);
}

// Sounds without a visible window of their own (start up, quit, sign out) play in a short-lived hidden window.
const globalSounds = new Map(); // webContents id -> finish()
// Settings → Sounds: everything can be switched off, and the start / quit sounds have their own switch.
// (The ▶ preview buttons in Settings bypass this on purpose.)
function soundOn(name) {
  const p = store.profile();
  if (p.sounds === false) return false;
  if ((name === 'startup' || name === 'shutdown') && p.appSounds === false) return false;
  return true;
}

function playGlobal(name) {
  if (!soundOn(name)) return Promise.resolve();
  return new Promise((resolve) => {
    const w = new BrowserWindow({ show: false, skipTaskbar: true, webPreferences: { preload: PRELOAD, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
    const wcId = w.webContents.id;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      globalSounds.delete(wcId);
      if (!w.isDestroyed()) w.destroy();
      resolve();
    };
    const timer = setTimeout(finish, (sounds.maxOf(name) + 2) * 1000);
    globalSounds.set(wcId, finish);
    w.webContents.once('did-finish-load', () => { if (!w.isDestroyed()) w.webContents.send('play-global', name); });
    w.webContents.once('did-fail-load', finish);
    w.loadFile(page('audio.html'));
  });
}

function playSound(name, id) {
  if (!soundOn(name)) return;
  if (store.profile().status === 'busy' && name !== 'nudge') return;
  const target = alive(chatWins.get(id)) ? chatWins.get(id) : listWin;
  if (alive(target)) target.webContents.send('play-sound', name);
  else playGlobal(name); // every window is closed
}

// ---------- Pencereler ----------

function createListWindow() {
  listWin = makeWindow({ width: 330, height: 680, minWidth: 290, minHeight: 460, title: 'Retro Messenger' });
  listWin.loadFile(page('list.html'));
  listWin.on('closed', () => { listWin = null; });
}

function showList() {
  if (!alive(listWin)) return createListWindow();
  if (listWin.isMinimized()) listWin.restore();
  listWin.show();
  listWin.focus();
}

// jump: { ts, from, term } of a message to scroll to (from a search result).
function openChat(id, jump) {
  const chat = store.getChat(id);
  if (!chat) return;
  let win = chatWins.get(id);
  if (alive(win)) {
    if (jump) win.webContents.send('jump', jump);
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return;
  }
  const offset = (chatWins.size % 6) * 26;
  const { workArea } = screen.getPrimaryDisplay();
  win = makeWindow({
    width: 660,
    height: 620,
    minWidth: 480,
    minHeight: 440,
    x: workArea.x + 380 + offset,
    y: workArea.y + 60 + offset,
    title: chat.name,
  });
  win.loadFile(page('chat.html'), { query: jump ? { id, jump: JSON.stringify(jump) } : { id } });
  win.on('focus', () => markRead(id));
  win.on('closed', () => chatWins.delete(id));
  chatWins.set(id, win);
  markRead(id);
}

function openSettingsWindow() {
  if (alive(settingsWin)) return settingsWin.focus();
  settingsWin = makeWindow({ width: 620, height: 520, minWidth: 520, minHeight: 420, title: t('set.title') });
  settingsWin.loadFile(page('settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}

function openImportWindow(parent) {
  if (alive(importWin)) return importWin.focus();
  importWin = makeWindow({ width: 620, height: 560, minWidth: 460, minHeight: 360, parent: alive(parent) ? parent : undefined });
  importWin.loadFile(page('import.html'));
  importWin.on('closed', () => { importWin = null; });
}

const claudeChatsDir = () => path.join(app.getPath('userData'), 'claude-chats');

const homeLabel = (p) => (p.startsWith(os.homedir()) ? '~' + p.slice(os.homedir().length) : p);

// slot 0 is for chats; slot 1 (just above it) for the usage limit, so a reply doesn't replace the warning.
function showToast(chat, text, slot = 0, ms = 6500) {
  if (alive(toastWins[slot])) toastWins[slot].close();
  const { workArea } = screen.getPrimaryDisplay();
  const w = 270;
  const h = 128;
  const tw = new BrowserWindow({
    width: w,
    height: h,
    x: workArea.x + workArea.width - w - 14,
    y: workArea.y + workArea.height - (h + 14) * (slot + 1),
    frame: false,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: windowBg(),
    webPreferences: { preload: PRELOAD },
  });
  toastWins[slot] = tw;
  tw.loadFile(page('toast.html'), {
    query: { id: chat.id, name: chat.name, avatar: chat.avatar, text: text.replace(/\s+/g, ' ').slice(0, 140) },
  });
  tw.once('ready-to-show', () => tw.showInactive());
  setTimeout(() => { if (alive(tw)) tw.close(); }, ms);
}

function shake(win) {
  if (!alive(win) || win.isMaximized() || win.isFullScreen()) return;
  const [x, y] = win.getPosition();
  const steps = [[-10, 0], [10, -5], [-8, 5], [8, 0], [-6, -3], [6, 3], [-3, 0], [3, 0]];
  let i = 0;
  const timer = setInterval(() => {
    if (!alive(win)) return clearInterval(timer);
    if (i >= steps.length * 2) {
      clearInterval(timer);
      win.setPosition(x, y);
      return;
    }
    const [dx, dy] = steps[i % steps.length];
    win.setPosition(x + dx, y + dy);
    i++;
  }, 28);
}

// ---------- Claude oturumları ----------

function codexEfforts(model) {
  const list = codexModels();
  const m = list.find((x) => x.id === model) || list[0];
  return m ? m.efforts : [];
}

function getSession(chat) {
  let s = sessions.get(chat.id);
  if (s) return s;
  const chatOnly = chat.provider === 'claude-chat' || chat.provider === 'codex-chat';
  if (chatOnly) fs.mkdirSync(chat.cwd, { recursive: true });
  const common = { env, cwd: chat.cwd, sessionId: chat.sessionId, model: chat.model, permissionMode: chat.permissionMode, chatMode: chatOnly, t };
  s = String(chat.provider).startsWith('codex')
    ? new CodexSession({ ...common, codexPath: env.codexPath, effort: codexEfforts(chat.model).includes(chat.effort) ? chat.effort : '' })
    : new ClaudeSession({ ...common, effort: MODELS.efforts(chat.model).includes(chat.effort) ? chat.effort : '' });
  s.on('event', (ev) => handleEvent(chat.id, ev));
  sessions.set(chat.id, s);
  return s;
}

function clearPending(id) {
  if (pending.get(id)?.size) sendToChat(id, 'permission-clear');
  pending.delete(id);
}

function resetSession(id) {
  clearPending(id);
  const s = sessions.get(id);
  if (s) {
    s.removeAllListeners();
    s.kill();
    sessions.delete(id);
  }
  busy.delete(id);
}

function addAndShow(id, msg) {
  const m = store.addMessage(id, msg);
  if (m) sendToChat(id, 'message', m);
}

function handleEvent(id, ev) {
  const chat = store.getChat(id);
  if (!chat) return;
  switch (ev.kind) {
    case 'delta':
      sendToChat(id, 'delta', ev.text);
      return;
    case 'session':
      store.updateChat(id, { sessionId: ev.sessionId });
      return;
    case 'rate':
      rateLimit = ev.info;
      store.set('rateLimit', rateLimit);
      checkLimit();
      for (const c of store.chats()) sendStats(c.id);
      pushState();
      return;
    case 'usage': {
      const old = chat.usage || {};
      store.updateChat(id, { usage: {
        ...old,
        ...ev.usage,
        totalTokens: (old.totalTokens || 0) + (ev.turnTokens || 0),
        totalCost: (old.totalCost || 0) + (ev.costDelta || 0),
      } });
      sendStats(id);
      return;
    }
    case 'commands':
      updateCommands(chat, ev);
      return;
    case 'note':
      addAndShow(id, { from: 'system', text: ev.text });
      break;
    case 'text':
      addAndShow(id, { from: 'claude', text: ev.text });
      turns.get(id)?.steps.push({ kind: 'text', text: ev.text });
      break;
    case 'tool':
      addAndShow(id, { from: 'tool', text: ev.text });
      turns.get(id)?.steps.push({ kind: 'tool', text: ev.text });
      break;
    case 'permission': {
      if (!pending.has(id)) pending.set(id, new Map());
      pending.get(id).set(ev.request.id, ev.request);
      sendToChat(id, 'permission', ev.request);
      askForAttention(chat, ev.request);
      break;
    }
    case 'permission-cancel':
      pending.get(id)?.delete(ev.requestId);
      sendToChat(id, 'permission-done', ev.requestId);
      break;
    case 'error':
      busy.delete(id);
      queuedNudge.delete(id);
      addAndShow(id, { from: 'error', text: ev.text });
      sendToChat(id, 'busy', false);
      break;
    case 'done':
      busy.delete(id);
      if (ev.isError) addAndShow(id, { from: 'error', text: ev.errorText });
      clearPending(id);
      if (ev.denied && !userDenied.has(id)) {
        addAndShow(id, {
          from: 'system',
          text: t('sys.denied', { n: ev.denied }),
        });
      }
      sendToChat(id, 'busy', false);
      turnFinished(chat, ev);
      break;
  }
  pushState();
}

// Returns true when the user wasn't looking (the chat window isn't in front).
function onReplyFinished(chat, question) {
  const win = chatWins.get(chat.id);
  if (alive(win) && win.isFocused()) return false;
  unread.add(chat.id);
  updateBadge();
  if (alive(win)) win.flashFrame(true);
  if (store.profile().status === 'busy') return true;
  playSound('message', chat.id);
  showToast(chat, (question ? '🙋 ' : '') + (lastSnippet(chat) || t('sys.replyReady')));
  if (isMac && app.dock) app.dock.bounce(question ? 'critical' : 'informational');
  return true;
}

function setAsking(id, on) {
  if (on) asking.add(id); else asking.delete(id);
  sendToChat(id, 'asking', on);
}

// Clears what belonged to the last reply once the user writes again (or starts over).
function clearTurnState(id) {
  setAsking(id, false);
  summaries.delete(id);
}

// A reply ended: answer a nudge that came in meanwhile, mark a question, and summarize if the user was away.
function turnFinished(chat, ev) {
  const id = chat.id;
  const turn = turns.get(id);
  turns.delete(id);
  if (queuedNudge.delete(id) && !ev.isError) {
    setTimeout(() => sendToClaude(id, t('nudgePrompt')), 400);
    return;
  }
  const lastText = [...(turn?.steps || [])].reverse().find((s) => s.kind === 'text')?.text || '';
  const question = !ev.isError && endsWithQuestion(lastText);
  setAsking(id, question);
  const away = onReplyFinished(chat, question);
  if (!away || !turn || ev.isError || store.profile().awaySummary === false) return;
  summarize(env, currentLang(), turn).then((r) => {
    // Skip it if the user has already written again.
    if (!r || !store.getChat(id) || busy.has(id) || turns.has(id)) return;
    summaries.set(id, r.line);
    setAsking(id, r.needsYou);
    addAndShow(id, { from: 'system', text: '📝 ' + r.line });
    pushState();
  });
}

// A permission request is urgent: always notify unless the chat window is in front.
function askForAttention(chat, req) {
  const win = chatWins.get(chat.id);
  if (alive(win) && win.isFocused()) return;
  if (alive(win)) win.flashFrame(true);
  if (isMac && app.dock) app.dock.bounce('critical');
  if (store.profile().status === 'busy') return;
  playSound('nudge', chat.id);
  showToast(chat, isQuestion(req) ? `🙋 ${req.input.questions?.[0]?.question || t('chat.asking', { name: chat.name })}` : `🔐 ${t('ask.toast', { what: req.summary })}`);
}

function sendToClaude(id, content) {
  const chat = store.getChat(id);
  if (!chat || busy.has(id)) return false;
  busy.add(id);
  userDenied.delete(id);
  clearTurnState(id);
  const userText = typeof content === 'string' ? content : (content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  turns.set(id, { user: userText, steps: [], since: Date.now() });
  sendToChat(id, 'busy', true);
  if (!getSession(chat).send(content)) {
    busy.delete(id);
    sendToChat(id, 'busy', false);
  }
  pushState();
  return true;
}

// ---------- Usage limit ----------

const LIMIT_WARNING = 0.8;
const limitWindows = () => ['five_hour', 'seven_day'].map((k) => rateLimit?.unifiedWindows?.[k]).filter((w) => w && w.resetsAt * 1000 > Date.now());
const fiveHour = () => rateLimit?.unifiedWindows?.five_hour || (typeof rateLimit?.utilization === 'number' ? rateLimit : null);

// One warning per 5-hour window once 80% of it is used. "Busy" keeps quiet; the warning then comes with a later reply.
function checkLimit() {
  const w = fiveHour();
  const p = store.profile();
  if (!w || !(w.utilization >= LIMIT_WARNING) || p.limitAlert === false || p.status === 'busy') return;
  const resetsAt = w.resetsAt || 0;
  // The same window can be reported with a slightly different reset time.
  if (resetsAt ? Math.abs(resetsAt - store.get('limitWarned')) < 1800 : store.get('limitWarned') === -1) return;
  store.set('limitWarned', resetsAt || -1);
  const pct = Math.round(w.utilization * 100);
  const text = resetsAt ? t('limit.toast', { p: pct, time: I18N.whenText(t, resetsAt * 1000) }) : t('limit.toastNoTime', { p: pct });
  playSound('message');
  showToast({ id: '', name: 'Retro Messenger', avatar: '⏳' }, text, 1, 12000);
}

// When Claude can be used again (ms): the latest reset among the used-up limits, or else the 5-hour one. null = unknown.
function limitResetAt() {
  const full = limitWindows().filter((w) => w.utilization >= 1);
  if (full.length) return Math.max(...full.map((w) => w.resetsAt)) * 1000;
  const w = fiveHour();
  return w?.resetsAt * 1000 > Date.now() ? w.resetsAt * 1000 : null;
}
const limitReached = () => limitWindows().some((w) => w.utilization >= 1);

// ---------- Menu bar / tray icon ----------

const TRAY_ROWS = 6;
const cardFor = (id, question) => [...(pending.get(id)?.values() || [])].find((r) => isQuestion(r) === question);

// What each chat is up to, the most urgent first. Idle chats are left out.
function trayRows() {
  const rows = [];
  for (const c of store.chats()) {
    const permission = cardFor(c.id, false);
    const question = cardFor(c.id, true);
    const row = { id: c.id, name: c.name };
    if (permission) Object.assign(row, { kind: 'waiting', text: permission.target || permission.summary || '' });
    else if (question) Object.assign(row, { kind: 'asking', text: question.input.questions?.[0]?.question || '', fresh: true });
    else if (busy.has(c.id)) {
      const step = turns.get(c.id)?.steps.at(-1);
      Object.assign(row, { kind: 'working', text: step?.kind === 'tool' ? step.text : '', since: turns.get(c.id)?.since || Date.now() });
    } else if (asking.has(c.id)) Object.assign(row, { kind: 'asking', text: summaries.get(c.id) || '', fresh: unread.has(c.id) });
    else if (unread.has(c.id)) Object.assign(row, { kind: 'unread', text: summaries.get(c.id) || lastSnippet(c) || t('sys.replyReady') });
    else continue;
    rows.push(row);
  }
  const order = ['waiting', 'asking', 'working', 'unread'];
  return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

// The usage limits whose window is still open; an old report says nothing about now.
function trayLimits() {
  const now = Date.now();
  const list = ['five_hour', 'seven_day'].map((key) => ({ key, w: rateLimit?.unifiedWindows?.[key] }));
  if (!rateLimit?.unifiedWindows && rateLimit) list[0].w = rateLimit;
  return list.filter(({ w }) => typeof w?.utilization === 'number' && (!w.resetsAt || w.resetsAt * 1000 > now))
    .map(({ key, w }) => ({ key, used: w.utilization, resetsAt: w.resetsAt ? w.resetsAt * 1000 : null }));
}

function trayState(rows = trayRows()) {
  const { signedIn, status } = store.profile();
  return {
    signedIn: !!signedIn,
    status,
    limits: signedIn ? trayLimits() : [],
    now: rows.slice(0, TRAY_ROWS),
    more: Math.max(0, rows.length - TRAY_ROWS),
    scheduled: store.chats().flatMap((c) => (c.scheduled || []).map((s) => ({ id: c.id, name: c.name, at: s.at, missed: !!s.missed, text: s.text || (s.files || []).map((f) => path.basename(f)).join(', ') })))
      .sort((a, b) => a.at - b.at).slice(0, 3),
    update: UPDATES && updater.state.status === 'ready' ? updater.state.version : null,
  };
}

function updateTray() {
  if (!tray.active()) return;
  const signedIn = store.profile().signedIn;
  const rows = signedIn ? trayRows() : [];
  const count = (kind) => rows.filter((r) => r.kind === kind).length;
  // A question that was read but not answered stays in the window without keeping the icon purple.
  const needs = count('waiting') + rows.filter((r) => r.kind === 'asking' && r.fresh).length;
  const five = signedIn && trayLimits().find((l) => l.key === 'five_hour');
  const high = five && five.used >= LIMIT_WARNING && store.profile().limitAlert !== false ? Math.round(five.used * 100) : 0;
  const state = count('waiting') ? 'waiting' : needs ? 'asking' : count('working') ? 'working' : count('unread') ? 'unread' : high ? 'limit' : 'idle';
  const n = needs || count('working') || count('unread');
  const parts = [
    needs && t('tray.tipWaiting', { n: needs }),
    count('working') && t('tray.tipWorking', { n: count('working') }),
    count('unread') && t('tray.tipUnread', { n: count('unread') }),
    five && t('tray.tipLimit', { p: Math.round(five.used * 100) }),
  ].filter(Boolean);
  tray.update({
    state,
    title: [n || '', high ? t('stats.pct', { n: high }) : ''].filter(Boolean).join(' · '),
    tooltip: ['Retro Messenger', ...parts].join('\n'),
  });
  tray.send('tray', trayState(rows));
}

function trayMenu() {
  const { signedIn, status } = store.profile();
  return Menu.buildFromTemplate([
    { label: t('tray.list'), click: showList },
    ...(signedIn ? [{
      label: t('list.changeStatus'),
      submenu: ['online', 'busy', 'away', 'hidden'].map((s) => ({ label: t(`status.${s}`), type: 'radio', checked: (status || 'online') === s, click: () => updateProfile({ status: s }) })),
    }] : []),
    { label: t('set.title'), click: openSettingsWindow },
    { type: 'separator' },
    { label: t('tray.quit'), click: () => app.quit() },
  ]);
}

function setupTray() {
  if (store.profile().tray === false) return tray.destroy();
  tray.create({ preload: PRELOAD, page: page('tray.html'), background: windowBg, onMenu: trayMenu, onDoubleClick: showList });
  updateTray();
}

// Windows: closing the last window leaves the app next to the clock, so scheduled messages still go out.
const staysInTray = () => process.platform === 'win32' && tray.active() && store.profile().keepRunning !== false && !!store.profile().signedIn;

ipcMain.handle('tray:state', () => trayState(store.profile().signedIn ? trayRows() : []));
ipcMain.on('tray:size', (e, height) => tray.resize(e.sender, Number(height)));
ipcMain.handle('list:open', () => showList());
ipcMain.on('app:quit', () => app.quit());

// ---------- Scheduled messages ----------
// chat.scheduled = [{ id, text, style, files, when: 'at' | 'reset', at, due?, missed? }]
// Sent by a timer here, so the app has to be running. A message whose time passed long ago (app closed, computer
// asleep) isn't sent by surprise: it is marked as missed and waits for "Send now".

const MAX_SCHEDULED = 20;
const RESET_MARGIN = 60 * 1000; // a minute after the reset, to be on the safe side
const LATE_OK = { at: 60 * 60 * 1000, reset: 12 * 60 * 60 * 1000 };

function setScheduled(id, list) {
  store.updateChat(id, { scheduled: list });
  sendToChat(id, 'scheduled', list);
  pushState();
}

function runScheduled() {
  if (!store.profile().signedIn) return;
  const now = Date.now();
  for (const chat of store.chats()) {
    const list = chat.scheduled || [];
    let changed = false;
    for (const s of list) {
      if (s.due || s.missed || s.at > now) continue;
      if (now - s.at > LATE_OK[s.when]) {
        s.missed = true;
        if (store.profile().status !== 'busy') showToast(chat, t('sched.missedToast'));
      } else if (s.when === 'reset' && limitReached()) {
        s.at = limitResetAt() + RESET_MARGIN; // another limit is still used up: wait for that one
      } else {
        s.due = true;
      }
      changed = true;
    }
    // While a reply is being written the message waits; the next round tries again.
    const next = busy.has(chat.id) ? null : list.filter((s) => s.due).sort((a, b) => a.at - b.at)[0];
    if (next) {
      setScheduled(chat.id, list.filter((s) => s !== next));
      sendMessage(chat.id, next.text, next.style, next.files, { scheduled: true });
    } else if (changed) {
      setScheduled(chat.id, list);
    }
  }
}

ipcMain.handle('schedule:add', (_e, id, m) => {
  const chat = store.getChat(id);
  if (!chat || !m || typeof m.text !== 'string') return { error: 'invalid' };
  const list = chat.scheduled || [];
  if (list.length >= MAX_SCHEDULED) return { error: 'full' };
  const files = (Array.isArray(m.files) ? m.files : []).filter((p) => typeof p === 'string' && path.isAbsolute(p)).slice(0, MAX_FILES);
  if (!m.text && !files.length) return { error: 'invalid' };
  const when = m.when === 'reset' ? 'reset' : 'at';
  if (when === 'reset' && String(chat.provider).startsWith('codex')) return { error: 'invalid' };
  const reset = limitResetAt();
  const at = when === 'reset' ? reset && reset + RESET_MARGIN : Number(m.at);
  if (!Number.isFinite(at) || at <= Date.now()) return { error: 'past' };
  setScheduled(id, [...list, { id: crypto.randomUUID(), text: m.text, style: cleanStyle(m.style), files, when, at }].sort((a, b) => a.at - b.at));
  return { ok: true };
});

ipcMain.handle('schedule:remove', (_e, id, itemId) => {
  const list = store.getChat(id)?.scheduled || [];
  setScheduled(id, list.filter((s) => s.id !== itemId));
});

ipcMain.handle('schedule:now', (_e, id, itemId) => {
  const list = store.getChat(id)?.scheduled || [];
  setScheduled(id, list.map((s) => (s.id === itemId ? { ...s, due: true, missed: false } : s)));
  runScheduled();
});

// ---------- Conversation backgrounds ----------
// chat.wallpaper = { id, file? }; a chat without its own uses the one chosen for every chat (store 'wallpaper').

const wallpaperFor = (chat) => wallpapers.resolve(chat?.wallpaper || store.get('wallpaper'));

function pruneWallpapers() {
  const all = [store.get('wallpaper'), ...store.chats().map((c) => c.wallpaper)];
  wallpapers.prune(new Set(all.map((w) => w?.file).filter(Boolean)));
}

function setWallpaper(id, wp) {
  if (!store.updateChat(id, { wallpaper: wp })) return;
  pruneWallpapers();
  sendToChat(id, 'wallpaper', wallpaperFor(store.getChat(id)));
}

ipcMain.handle('wallpaper:set', (_e, id, wpId) => {
  if (wallpapers.PRESETS.includes(wpId)) setWallpaper(id, { id: wpId });
});
ipcMain.handle('wallpaper:pick', async (e, id) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, {
    title: t('wp.pickTitle'), buttonLabel: t('dlg.choose'), properties: ['openFile'],
    filters: [{ name: t('wp.pickTitle'), extensions: wallpapers.EXTENSIONS }],
  });
  if (r.canceled) return;
  const file = wallpapers.add(r.filePaths[0]);
  if (file) setWallpaper(id, { id: 'image', file });
  else dialog.showErrorBox(t('wp.title'), t('wp.bad'));
});
// This chat's background becomes everyone's, replacing what other chats had.
ipcMain.handle('wallpaper:all', (_e, id) => {
  store.set('wallpaper', store.getChat(id)?.wallpaper || store.get('wallpaper'));
  for (const c of store.chats()) {
    if (c.wallpaper) store.updateChat(c.id, { wallpaper: null });
    sendToChat(c.id, 'wallpaper', wallpaperFor(c));
  }
  pruneWallpapers();
});

// ---------- Message menu ----------

ipcMain.handle('msg:star', (_e, id, key, on) => store.starMessage(id, key || {}, !!on));
// Right-click on a message; the chosen action goes back to the page, which knows the message.
ipcMain.on('msg:context-menu', (e, id, { own, starred, selection }) => {
  const act = (action) => () => e.sender.send('msg-action', action);
  Menu.buildFromTemplate([
    ...(selection ? [{ label: t('msg.copySelection'), click: act('copySelection') }] : []),
    { label: t('msg.copy'), click: act('copy') },
    { label: t('msg.quote'), click: act('quote') },
    ...(own ? [{ label: t('msg.resend'), enabled: !busy.has(id), click: act('resend') }] : []),
    { type: 'separator' },
    { label: t(starred ? 'msg.unstar' : 'msg.star'), click: act('star') },
  ]).popup({ window: BrowserWindow.fromWebContents(e.sender) });
});

// ---------- Contact groups ----------

const groups = () => store.get('groups');
function setGroups(list) {
  store.set('groups', list);
  pushState();
}

// target: a group id, 'pinned' or 'all' (no group). Moving a pinned chat to a group takes it out of Pinned.
function moveChat(id, target) {
  if (!store.getChat(id)) return;
  if (target === 'pinned') store.updateChat(id, { pinned: true });
  else store.updateChat(id, { pinned: false, group: groups().some((g) => g.id === target) ? target : null });
  pushState();
}

// The new group appears with a default name that can be typed over right away.
function newGroup(sender, chatId) {
  const g = { id: crypto.randomUUID(), name: t('group.newName') };
  store.set('groups', [...groups(), g]);
  if (chatId) moveChat(chatId, g.id);
  else pushState();
  sender.send('rename-group', g.id);
}

ipcMain.handle('group:rename', (_e, gid, name) => {
  const clean = String(name || '').trim().slice(0, 40);
  if (clean) setGroups(groups().map((g) => (g.id === gid ? { ...g, name: clean } : g)));
});
ipcMain.handle('group:closed', (_e, keys) => {
  if (Array.isArray(keys)) store.set('closedGroups', keys.filter((k) => typeof k === 'string'));
});
ipcMain.handle('chat:move', (_e, id, target) => moveChat(id, target));

ipcMain.on('group:context-menu', (e, gid) => {
  const sender = e.sender;
  const list = groups();
  const i = list.findIndex((g) => g.id === gid);
  const swap = (j) => {
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    setGroups(next);
  };
  const own = i < 0 ? [] : [
    { label: t('group.rename'), click: () => sender.send('rename-group', gid) },
    { label: t('group.up'), enabled: i > 0, click: () => swap(i - 1) },
    { label: t('group.down'), enabled: i < list.length - 1, click: () => swap(i + 1) },
    // Only the group goes away; its chats move back to the ungrouped list.
    { label: t('group.delete'), click: () => {
      for (const c of store.chats()) if (c.group === gid) store.updateChat(c.id, { group: null });
      setGroups(list.filter((g) => g.id !== gid));
    } },
    { type: 'separator' },
  ];
  Menu.buildFromTemplate([...own, { label: t('group.new'), click: () => newGroup(sender) }])
    .popup({ window: BrowserWindow.fromWebContents(sender) });
});

// ---------- IPC ----------

ipcMain.handle('state', () => snapshot());

ipcMain.on('lang', (e) => {
  e.returnValue = currentLang();
});

const SKINS = ['blue', 'silver', 'olive'];
const currentSkin = () => (SKINS.includes(store.profile().skin) ? store.profile().skin : 'blue');
ipcMain.on('skin', (e) => { e.returnValue = currentSkin(); });

ipcMain.handle('profile:update', (_e, patch) => updateProfile(patch));
function updateProfile(patch) {
  const langBefore = currentLang();
  const wasSignedIn = store.profile().signedIn;
  store.updateProfile(patch);
  if (wasSignedIn && patch.signedIn === false) playGlobal('logoff');
  if ('theme' in patch) applyTheme();
  if ('skin' in patch) for (const w of BrowserWindow.getAllWindows()) if (alive(w)) w.webContents.send('skin', currentSkin());
  if ('tray' in patch) setupTray();
  if (currentLang() !== langBefore) {
    updateTray();
    for (const w of BrowserWindow.getAllWindows()) if (alive(w)) w.webContents.reload();
    return;
  }
  pushState();
  for (const w of chatWins.values()) if (alive(w)) w.webContents.send('profile', store.profile());
}

ipcMain.handle('folder:pick', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: t('dlg.pickFolder'),
    buttonLabel: t('dlg.choose'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('chat:create', (_e, { cwd, name, avatar, provider }) => {
  const p = provider === 'codex' ? 'codex' : 'claude';
  const chat = store.createChat({ cwd, name: name || path.basename(cwd), avatar, provider: p });
  pushState();
  openChat(chat.id);
  return chat.id;
});

// "New chat": pick who to talk to (when more than one is installed), then a folder.
// provider: 'claude-chat' (no folder), 'claude' or 'codex' (asks for a folder). The renderer shows the menu.
ipcMain.handle('chat:new', async (e, provider) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const pickFolderAndCreate = async (provider) => {
    const r = await dialog.showOpenDialog(win, { title: t('dlg.pickFolder'), buttonLabel: t('dlg.choose'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled) return;
    const cwd = r.filePaths[0];
    const chat = store.createChat({ cwd, name: path.basename(cwd), provider });
    pushState();
    openChat(chat.id);
  };
  // A plain Claude chat needs no folder: it gets a private, empty one inside the app's data folder.
  const createClaudeChat = (kind = 'claude-chat') => {
    const id = crypto.randomUUID();
    const name = t(kind === 'codex-chat' ? 'list.gptChatName' : 'list.claudeChatName');
    const chat = store.createChat({ cwd: path.join(claudeChatsDir(), id), name, provider: kind });
    pushState();
    openChat(chat.id);
  };
  if (provider === 'claude-chat' && env.claudePath) return createClaudeChat();
  if (provider === 'codex-chat' && env.codexPath) return createClaudeChat('codex-chat');
  if (provider === 'claude' && env.claudePath) return pickFolderAndCreate('claude');
  if (provider === 'codex' && env.codexPath) return pickFolderAndCreate('codex');
});

ipcMain.handle('codex:models', () => codexModels());

ipcMain.handle('chat:get', (_e, id) => ({
  stats: statsFor(id),
  commands: commandsFor(store.getChat(id)),
  codexModels: String(store.getChat(id)?.provider).startsWith('codex') ? codexModels() : [],
  chat: store.getChat(id),
  busy: busy.has(id),
  asking: asking.has(id),
  profile: store.profile(),
  wallpaper: wallpaperFor(store.getChat(id)),
  pending: [...(pending.get(id)?.values() || [])],
}));

// answers: { question: answer } for the questions Claude asked, or null to skip them.
ipcMain.handle('question:answer', (_e, id, requestId, answers) => {
  const req = pending.get(id)?.get(requestId);
  const s = sessions.get(id);
  if (!req || !s || !isQuestion(req)) return;
  const clean = {};
  for (const q of answers ? req.input.questions || [] : []) {
    const a = answers[q.question];
    if (typeof a === 'string' && a.trim()) clean[q.question] = a.trim().slice(0, 4000);
  }
  const given = Object.keys(clean).length > 0;
  pending.get(id).delete(requestId);
  s.answerQuestions(requestId, given ? clean : null, req);
  if (!given) userDenied.add(id);
  sendToChat(id, 'permission-done', requestId);
  const what = (req.input.questions || []).filter((q) => clean[q.question]).map((q) => (q.header ? `${q.header}: ` : '') + clean[q.question]).join(' · ');
  const text = given ? t('q.answered', { what }) : t('q.skipped');
  addAndShow(id, { from: 'system', text });
  turns.get(id)?.steps.push({ kind: 'tool', text });
  pushState();
});

ipcMain.handle('perm:answer', (_e, id, requestId, decision) => {
  const req = pending.get(id)?.get(requestId);
  const s = sessions.get(id);
  if (!req || !s) return;
  pending.get(id).delete(requestId);
  s.respond(requestId, decision, req);
  if (decision === 'deny') userDenied.add(id);
  sendToChat(id, 'permission-done', requestId);
  const key = decision === 'deny' ? 'ask.denied' : decision === 'always' ? 'ask.alwaysAllowed' : 'ask.allowed';
  addAndShow(id, { from: 'system', text: t(key, { what: req.target || req.summary }) });
  pushState();
});

ipcMain.handle('chat:update', (_e, id, patch) => {
  const allowed = {};
  for (const k of ['name', 'avatar', 'pinned', 'model', 'effort', 'permissionMode']) if (k in patch) allowed[k] = patch[k];
  const restart = ['model', 'effort', 'permissionMode'].some((k) => k in allowed) && sessions.has(id);
  store.updateChat(id, allowed);
  if (restart) {
    const wasBusy = busy.has(id);
    resetSession(id);
    if (wasBusy) {
      addAndShow(id, { from: 'system', text: t('sys.settingStopped') });
      sendToChat(id, 'busy', false);
    }
  }
  sendToChat(id, 'chat-updated', store.getChat(id));
  pushState();
});

ipcMain.handle('chat:delete', async (e, id) => {
  const chat = store.getChat(id);
  if (!chat) return;
  const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), {
    type: 'question',
    buttons: [t('dlg.delete'), t('dlg.cancel')],
    defaultId: 1,
    cancelId: 1,
    message: t('dlg.deleteMsg', { name: chat.name }),
    detail: t('dlg.deleteDetail'),
  });
  if (response !== 0) return;
  resetSession(id);
  const w = chatWins.get(id);
  if (alive(w)) w.close();
  unread.delete(id);
  updateBadge();
  store.deleteChat(id);
  pruneWallpapers();
  pushState();
});

ipcMain.handle('chat:open', (_e, id, jump) => openChat(id, jump));
ipcMain.handle('search', (_e, q) => searchMessages(store.chats(), String(q || '')));
ipcMain.handle('clipboard:write', (_e, text) => clipboard.writeText(String(text)));

// ---------- Terminalde başlatılmış konuşmaları içe aktarma ----------

ipcMain.handle('history:open', (e) => openImportWindow(BrowserWindow.fromWebContents(e.sender)));
ipcMain.handle('settings:open', () => openSettingsWindow());

ipcMain.handle('history:list', () => {
  const known = new Set(store.chats().map((c) => c.sessionId).filter(Boolean));
  // Windows paths are case-insensitive and may use either slash.
  const norm = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : p);
  const chatsDir = norm(claudeChatsDir());
  return history.listSessions(known).filter((s) => !norm(s.cwd).startsWith(chatsDir)).map((s) => ({
    ...s,
    file: undefined,
    cwdLabel: homeLabel(s.cwd),
    cwdExists: fs.existsSync(s.cwd),
  }));
});

ipcMain.handle('history:import', (_e, sessionId) => {
  const existing = store.chats().find((c) => c.sessionId === sessionId);
  if (existing) {
    openChat(existing.id);
  } else {
    const s = history.listSessions().find((x) => x.sessionId === sessionId);
    if (!s) return false;
    const tr = (b) => describeTool(b, t);
    const messages = history.loadTranscript(s.file, tr).slice(-499);
    messages.push({ from: 'system', text: t('sys.imported'), ts: Date.now() });
    const chat = store.createChat({ cwd: s.cwd, name: s.title || path.basename(s.cwd) });
    store.updateChat(chat.id, { sessionId, messages, updatedAt: Date.now() });
    pushState();
    openChat(chat.id);
  }
  if (alive(importWin)) importWin.close();
  return true;
});

// Only known keys with simple values are kept from the sender's font style.
function cleanStyle(s) {
  if (!s || typeof s !== 'object') return undefined;
  const out = {};
  if (typeof s.family === 'string' && s.family.length < 40) out.family = s.family;
  if (typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color)) out.color = s.color;
  for (const k of ['bold', 'italic', 'underline', 'strike']) if (s[k] === true) out[k] = true;
  return Object.keys(out).length ? out : undefined;
}

function sendMessage(id, text, style, filePaths, extra) {
  if (busy.has(id)) return false;
  const files = (Array.isArray(filePaths) ? filePaths : [])
    .filter((p) => typeof p === 'string' && path.isAbsolute(p))
    .slice(0, MAX_FILES)
    .map(describeFile)
    .filter(Boolean);
  if (!text && !files.length) return false;
  addAndShow(id, { from: 'me', text, style: cleanStyle(style), files: files.length ? files.map(({ mime, ...f }) => f) : undefined, ...extra });
  return sendToClaude(id, buildContent(text, files, store.getChat(id)?.provider));
}
ipcMain.handle('chat:send', (_e, id, text, style, filePaths) => sendMessage(id, text, style, filePaths));

ipcMain.handle('file:pick', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: t('file.pick'),
    buttonLabel: t('file.send'),
    properties: ['openFile', 'multiSelections'],
  });
  return r.canceled ? [] : r.filePaths.map(describeFile).filter(Boolean);
});

ipcMain.handle('file:describe', (_e, paths) => (Array.isArray(paths) ? paths : []).map(describeFile).filter(Boolean));

// A pasted image (e.g. a screenshot) has no file yet: save it so it can be sent and shown later.
ipcMain.handle('file:save-pasted', (_e, name, bytes) => {
  if (!(bytes instanceof Uint8Array) || bytes.length > 25 * 1024 * 1024) return null;
  const ext = path.extname(String(name || '')).toLowerCase();
  const safeExt = IMAGE_TYPES[ext] ? ext : '.png';
  fs.mkdirSync(attachmentsDir(), { recursive: true });
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;
  const p = path.join(attachmentsDir(), `Screenshot ${stamp} ${crypto.randomUUID().slice(0, 4)}${safeExt}`);
  fs.writeFileSync(p, bytes);
  return describeFile(p);
});

ipcMain.handle('sound:get', (_e, name) => sounds.read(String(name)));
ipcMain.handle('sound:list', () => ({ dir: String(sounds.dirPath() || '').replace(os.homedir(), '~'), sounds: sounds.list() }));
ipcMain.handle('sound:open-folder', () => { sounds.ensure(app); return shell.openPath(sounds.dirPath()); });
ipcMain.handle('sound:play', (e, name) => { if (sounds.SOUNDS.some((s) => s.name === String(name))) e.sender.send('play-sound', String(name)); });
ipcMain.on('sound:done', (e) => globalSounds.get(e.sender.id)?.());

ipcMain.handle('font:list', () => ({ dir: String(customFonts.dirPath() || '').replace(os.homedir(), '~'), fonts: customFonts.list() }));
ipcMain.handle('font:data', (_e, id) => customFonts.read(String(id)));
ipcMain.handle('font:open-folder', () => { customFonts.ensure(app); return shell.openPath(customFonts.dirPath()); });
ipcMain.handle('font:remove', (_e, id) => { customFonts.remove(String(id)); return customFonts.list(); });
ipcMain.handle('font:pick', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: t('font.pickTitle'),
    buttonLabel: t('font.pickButton'),
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: t('font.pickTitle'), extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
  });
  if (r.canceled) return customFonts.list();
  for (const p of r.filePaths) customFonts.importFile(p);
  return customFonts.list();
});

ipcMain.handle('update:check', () => (UPDATES ? updater.check() : undefined));
ipcMain.handle('update:install', () => (UPDATES ? updater.installNow() : undefined));

ipcMain.handle('url:open', (_e, u) => {
  if (typeof u === 'string' && /^https?:\/\//.test(u)) shell.openExternal(u);
});

ipcMain.handle('file:open', (_e, p) => {
  if (typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p)) shell.openPath(p);
});

ipcMain.handle('chat:stop', (_e, id) => {
  if (!busy.has(id)) return;
  resetSession(id);
  queuedNudge.delete(id);
  turns.delete(id);
  addAndShow(id, { from: 'system', text: t('sys.stopped') });
  sendToChat(id, 'busy', false);
  pushState();
});

ipcMain.handle('chat:nudge', (e, id) => {
  shake(BrowserWindow.fromWebContents(e.sender));
  sendToChat(id, 'shake');
  playSound('nudge', id);
  addAndShow(id, { from: 'system', text: t('sys.nudged') });
  // While Claude works, the nudge waits for the current step to finish instead of being lost.
  if (busy.has(id)) {
    if (!queuedNudge.has(id)) addAndShow(id, { from: 'system', text: t('sys.nudgeQueued', { name: store.getChat(id)?.name || '' }) });
    queuedNudge.add(id);
    return;
  }
  sendToClaude(id, t('nudgePrompt'));
});

// Save a chat as Markdown or HTML. The format follows the file extension picked in the dialog.
async function exportChat(id, win) {
  const chat = store.getChat(id);
  if (!chat) return false;
  const r = await dialog.showSaveDialog(win, {
    title: t('export.title'),
    buttonLabel: t('export.save'),
    defaultPath: path.join(app.getPath('documents'), exporter.defaultFileName(chat, 'md')),
    filters: [{ name: 'Markdown', extensions: ['md'] }, { name: 'HTML', extensions: ['html'] }],
  });
  if (r.canceled || !r.filePath) return false;
  const html = /\.html?$/i.test(r.filePath);
  const text = html ? exporter.toHtml(chat, store.profile(), t) : exporter.toMarkdown(chat, store.profile(), t);
  try {
    fs.writeFileSync(r.filePath, text);
  } catch (err) {
    dialog.showErrorBox(t('export.title'), String(err.message || err));
    return false;
  }
  shell.showItemInFolder(r.filePath);
  return true;
}
ipcMain.handle('chat:export', (e, id) => exportChat(id, BrowserWindow.fromWebContents(e.sender)));

ipcMain.handle('chat:reveal', (_e, id) => {
  const chat = store.getChat(id);
  if (chat) shell.openPath(chat.cwd);
});

ipcMain.handle('chat:new-session', (_e, id) => {
  resetSession(id);
  queuedNudge.delete(id);
  turns.delete(id);
  clearTurnState(id);
  store.updateChat(id, { sessionId: null });
  addAndShow(id, { from: 'system', text: t('sys.newSession') });
  sendToChat(id, 'busy', false);
  pushState();
});

ipcMain.on('chat:context-menu', (e, id) => {
  const chat = store.getChat(id);
  if (!chat) return;
  const sender = e.sender;
  Menu.buildFromTemplate([
    { label: t('menu.open'), click: () => openChat(id) },
    { label: t('menu.rename'), click: () => sender.send('rename', id) },
    { label: chat.pinned ? t('menu.unpin') : t('menu.pin'), click: () => { store.updateChat(id, { pinned: !chat.pinned }); pushState(); } },
    { label: t('group.move'), submenu: [
      ...groups().map((g) => ({ label: g.name.replace(/&/g, '&&'), type: 'radio', checked: chat.group === g.id, click: () => moveChat(id, g.id) })),
      { label: t('group.none'), type: 'radio', checked: !groups().some((g) => g.id === chat.group), click: () => moveChat(id, 'all') },
      { type: 'separator' },
      { label: t('group.new'), click: () => newGroup(sender, id) },
    ] },
    { label: t('menu.reveal'), enabled: !String(chat.provider).endsWith('-chat'), click: () => shell.openPath(chat.cwd) },
    { label: t('menu.export'), click: () => exportChat(id, BrowserWindow.fromWebContents(sender)) },
    { type: 'separator' },
    { label: t('menu.delete'), click: () => sender.send('delete', id) },
  ]).popup({ window: BrowserWindow.fromWebContents(sender) });
});

ipcMain.on('win', (e, action) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!alive(w)) return;
  if (action === 'min') w.minimize();
  else if (action === 'max') (w.isMaximized() ? w.unmaximize() : w.maximize());
  else if (action === 'close') w.close();
});

ipcMain.on('toast:click', (e, id) => {
  if (id) openChat(id);
  else showList();
  const w = BrowserWindow.fromWebContents(e.sender);
  if (alive(w)) w.close();
});

// ---------- Uygulama ----------

app.setName('Retro Messenger');
// Windows groups taskbar buttons and notifications by this id; it matches build.appId.
if (process.platform === 'win32') app.setAppUserModelId('com.wynfirdolf.retromessenger');

// Only one copy at a time: two would overwrite each other's chats. Starting the app again (easy to do while it
// only shows as a tray icon) brings the running one forward.
const firstCopy = app.requestSingleInstanceLock();
if (!firstCopy) app.exit(0);
app.on('second-instance', () => { if (app.isReady()) showList(); });

app.whenReady().then(() => {
  if (!firstCopy) return;
  store.load(app.getPath('userData'));
  applyTheme();
  env = resolveEnvironment();
  env.codexPath = findCodex(env.env);
  sounds.ensure(app);
  customFonts.ensure(app);
  wallpapers.ensure(app);
  loadSlashCache();
  // The last usage report still counts while its 5-hour window is open.
  if (store.get('rateLimit')?.unifiedWindows?.five_hour?.resetsAt * 1000 > Date.now()) rateLimit = store.get('rateLimit');
  // A message that was waiting for a reply when the app closed is judged by its time again.
  for (const c of store.chats()) for (const s of c.scheduled || []) delete s.due;
  setInterval(runScheduled, 5000);
  updater.on('change', pushState);
  if (UPDATES) updater.start(() => store.profile().autoUpdate !== false);
  createListWindow();
  setupTray();
  setInterval(updateTray, 60000); // a limit may have been reset meanwhile
  playGlobal('startup');
  app.on('activate', () => {
    if (!alive(listWin)) createListWindow();
    else listWin.show();
  });
});

app.on('window-all-closed', () => {
  if (isMac) return;
  if (shutdownSoundDone || !staysInTray()) return app.quit();
  if (store.get('trayHinted')) return;
  store.set('trayHinted', true);
  showToast({ id: '', name: 'Retro Messenger', avatar: '💬' }, t('tray.still'), 0, 12000);
});
app.on('will-quit', () => tray.destroy());

let shutdownSoundDone = false;
app.on('before-quit', (e) => {
  for (const s of sessions.values()) s.kill();
  store.flush();
  // Let the quit sound finish first (not when an update is about to be installed).
  if (!shutdownSoundDone && !updater.installing && app.isReady()) {
    shutdownSoundDone = true;
    e.preventDefault();
    // In a later tick: with sounds off this resolves at once, and quitting again inside this event would hang.
    playGlobal('shutdown').then(() => setTimeout(() => app.quit()));
  }
});
