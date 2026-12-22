// Searches the text of every chat's messages. All words must appear; the newest messages come first.
const { fold } = require('../renderer/i18n');

const LIMIT = 50;
const BEFORE = 28;
const AFTER = 90;

const wordsOf = (query) => fold(query).split(/\s+/).filter(Boolean);

function snippet(text, at, len) {
  const clean = (s) => s.replace(/[`*]/g, '').replace(/\s+/g, ' ');
  let from = Math.max(0, at - BEFORE);
  // Start at a whole word when there is one before the match.
  if (from > 0) from += Math.max(0, text.slice(from, at).search(/\s/));
  const to = Math.min(text.length, at + len + AFTER);
  return {
    before: (from > 0 ? '… ' : '') + clean(text.slice(from, at)).trimStart(),
    match: clean(text.slice(at, at + len)),
    after: clean(text.slice(at + len, to)).trimEnd() + (to < text.length ? '…' : ''),
  };
}

function searchMessages(chats, query) {
  const words = wordsOf(query);
  const phrase = words.join(' ');
  if (phrase.length < 2) return { items: [], more: false };
  const hits = [];
  for (const chat of chats) {
    for (const m of chat.messages) {
      if ((m.from !== 'me' && m.from !== 'claude') || !m.text) continue;
      const text = fold(m.text); // same length as the original, so positions match
      if (!words.every((w) => text.includes(w))) continue;
      hits.push({ chat, m, text });
    }
  }
  hits.sort((a, b) => b.m.ts - a.m.ts);
  const items = hits.slice(0, LIMIT).map(({ chat, m, text }) => {
    const whole = text.indexOf(phrase);
    const term = whole >= 0 ? phrase : words[0];
    return { chatId: chat.id, name: chat.name, avatar: chat.avatar, ts: m.ts, from: m.from, term, ...snippet(m.text, whole >= 0 ? whole : text.indexOf(term), term.length) };
  });
  return { items, more: hits.length > LIMIT };
}

module.exports = { searchMessages };
