// "While you were away": a one-line summary of the turn that just finished (done / blocked / needs you),
// written by a small model in a separate, throwaway Claude Code call so the chat's own context stays clean.
const os = require('os');
const { spawnCli, killTree } = require('./claude-session');

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { line: { type: 'string' }, needsYou: { type: 'boolean' } },
  required: ['line', 'needsYou'],
});

const PROMPT = {
  en: "Summarize the coding assistant's latest turn for a user coming back to their desk. "
    + "Return `line`: one line under 120 characters in English, like '✅ <what is done> · ⛔ <what is blocked> · 🙋 <what it needs from the user>', "
    + "leaving out the parts that do not apply (never write 'nothing blocked' or 'nothing needed'). "
    + 'Be concrete (file names without folders, test counts) and never invent anything. '
    + '`needsYou`: true only if the assistant ended by waiting for the user\'s answer or decision.',
  tr: 'Kodlama asistanının son turunu masasına geri dönen kullanıcı için özetle. '
    + "`line`: Türkçe, 120 karakteri geçmeyen tek satır; biçimi '✅ <biten> · ⛔ <takılan> · 🙋 <kullanıcıdan istenen>', "
    + "geçerli olmayan kısımları çıkar ('takılan yok' gibi şeyler yazma). "
    + 'Somut ol (klasörsüz dosya adları, test sayıları), hiçbir şey uydurma. '
    + '`needsYou`: yalnızca asistan kullanıcının cevabını ya da kararını bekleyerek bitirdiyse true.',
};

const clip = (s, n) => (s.length > n ? s.slice(0, n) + ' …' : s);

// The turn as plain text: what the user asked, the steps, and the replies. Longest parts are cut.
function transcript({ user, steps }) {
  const parts = [`USER: ${clip(String(user || '').trim(), 1500)}`];
  for (const s of steps) parts.push(s.kind === 'tool' ? `(step) ${clip(s.text, 160)}` : `ASSISTANT: ${clip(s.text, 2500)}`);
  return clip(parts.join('\n'), 9000);
}

// Worth a summary: the turn did some work, or the reply is long enough that one line helps.
function worthSummary(turn) {
  const text = turn.steps.filter((s) => s.kind === 'text').map((s) => s.text).join('\n');
  return !!text && (turn.steps.some((s) => s.kind === 'tool') || text.length > 400);
}

function summarize(env, lang, turn) {
  return new Promise((resolve) => {
    if (!env.claudePath || !worthSummary(turn)) return resolve(null);
    const args = ['-p', '--model', 'haiku', '--tools', '', '--strict-mcp-config', '--no-session-persistence',
      '--setting-sources', '', '--output-format', 'json', '--json-schema', SCHEMA,
      '--system-prompt', PROMPT[lang] || PROMPT.en];
    let out = '';
    let proc;
    try {
      proc = spawnCli(env.claudePath, args, { cwd: os.tmpdir(), env: env.env });
    } catch { return resolve(null); }
    const timer = setTimeout(() => { killTree(proc); resolve(null); }, 60000);
    proc.stdout.on('data', (d) => { out += d; });
    proc.stdin.on('error', () => {});
    proc.on('error', () => { clearTimeout(timer); resolve(null); });
    proc.on('close', () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        const s = r.structured_output;
        if (r.is_error || !s || typeof s.line !== 'string' || !s.line.trim()) return resolve(null);
        resolve({ line: s.line.replace(/\s+/g, ' ').trim().slice(0, 200), needsYou: !!s.needsYou });
      } catch { resolve(null); }
    });
    proc.stdin.end(transcript(turn));
  });
}

// Without the summary: a reply whose last line is a question is waiting for an answer.
function endsWithQuestion(text) {
  const lines = String(text || '').replace(/```[\s\S]*?```/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const last = (lines.pop() || '').replace(/[\s*_`)\]"'”’»]+$/u, '').replace(/[\p{Extended_Pictographic}\u200d\ufe0f\s]+$/u, '');
  return /[?？]$/.test(last);
}

module.exports = { summarize, endsWithQuestion, transcript, worthSummary };
