// Kalıcı veri: profil ve sohbetler, kullanıcı veri klasöründe tek bir JSON dosyasında tutulur.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_MESSAGES = 500;
const DEFAULT_PROFILE = { name: '', personal: '', status: 'online', avatar: '🦊', signedIn: false, lang: 'auto', theme: 'system', linkClick: 'click', autoUpdate: true, sounds: true, appSounds: true, awaySummary: true, limitAlert: true, skin: 'blue', tray: true, keepRunning: true };

let file = null;
const empty = () => ({ profile: { ...DEFAULT_PROFILE }, chats: [], groups: [], closedGroups: [], rateLimit: null, limitWarned: 0, wallpaper: null, trayHinted: false });
let data = empty();
let timer = null;

function load(dir) {
  file = path.join(dir, 'data.json');
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    data = {
      profile: { ...DEFAULT_PROFILE, ...(raw.profile || {}) },
      chats: Array.isArray(raw.chats) ? raw.chats : [],
      groups: Array.isArray(raw.groups) ? raw.groups.filter((g) => g && g.id && g.name) : [], // [{ id, name }], in the order shown
      closedGroups: Array.isArray(raw.closedGroups) ? raw.closedGroups : [],
      rateLimit: raw.rateLimit || null, // Claude's last usage report, so "when the limit resets" works after a restart
      wallpaper: raw.wallpaper || null, // conversation background for chats without their own
      limitWarned: raw.limitWarned || 0, // resetsAt of the 5-hour window the user was already warned about
      trayHinted: !!raw.trayHinted, // Windows: told once that the app stays next to the clock
    };
  } catch {
    data = empty();
  }
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 300);
}

function flush() {
  clearTimeout(timer);
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data));
  fs.renameSync(file + '.tmp', file);
}

const profile = () => data.profile;
function updateProfile(patch) {
  Object.assign(data.profile, patch);
  save();
}

// Everything besides the profile and the chats: groups, closedGroups, rateLimit, limitWarned.
const get = (key) => data[key];
function set(key, value) {
  data[key] = value;
  save();
}

const chats = () => data.chats;
const getChat = (id) => data.chats.find((c) => c.id === id) || null;

function createChat({ name, cwd, avatar, provider = 'claude' }) {
  const codex = provider === 'codex' || provider === 'codex-chat';
  const chatOnly = provider === 'claude-chat' || provider === 'codex-chat';
  const chat = {
    id: crypto.randomUUID(),
    provider,
    name,
    cwd,
    avatar: avatar || (provider === 'codex-chat' ? '💬' : codex ? '🧠' : chatOnly ? '✨' : '🤖'),
    sessionId: null,
    model: '',
    effort: '',
    permissionMode: codex ? 'workspace-write' : 'acceptEdits',
    pinned: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
  data.chats.push(chat);
  save();
  return chat;
}

function updateChat(id, patch) {
  const chat = getChat(id);
  if (!chat) return null;
  Object.assign(chat, patch);
  save();
  return chat;
}

function deleteChat(id) {
  data.chats = data.chats.filter((c) => c.id !== id);
  save();
}

function addMessage(id, msg) {
  const chat = getChat(id);
  if (!chat) return null;
  // Every message gets its own time, so it can be found again (search results, stars).
  const m = { ...msg, ts: Math.max(Date.now(), (chat.messages.at(-1)?.ts || 0) + 1) };
  chat.messages.push(m);
  // The oldest messages make room; starred ones stay.
  while (chat.messages.length > MAX_MESSAGES) {
    const i = chat.messages.findIndex((x) => !x.starred);
    chat.messages.splice(Math.max(0, i), 1);
  }
  chat.updatedAt = m.ts;
  save();
  return m;
}

function starMessage(id, key, on) {
  const m = getChat(id)?.messages.find((x) => x.ts === key.ts && x.from === key.from && x.text === key.text);
  if (!m) return false;
  if (on) m.starred = true; else delete m.starred;
  save();
  return true;
}

module.exports = { load, flush, profile, updateProfile, get, set, chats, getChat, createChat, updateChat, deleteChat, addMessage, starMessage };
