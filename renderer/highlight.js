// A small, dependency-free syntax highlighter for code blocks in messages.
// highlight(code, lang) returns safe HTML: every piece of text is escaped, tokens are wrapped in <i class="h-…">.
// k keyword · s string · c comment · n number/constant · f function · t type · a attribute/key · + / - diff lines
/* global esc */
(function (root) {
  const MAX = 30000; // longer blocks stay plain, so a huge file never slows the window down
  const words = (s) => new Set(s.split(' '));

  const JS = words('abstract as async await break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface keyof let namespace new of override private protected public readonly return satisfies set static super switch this throw try type typeof var void while with yield');
  const CLIKE = words('abstract actor alignas any as assert async auto await base bool boolean break byte case catch chan char class const constexpr continue crate data default defer delegate delete do double dyn echo else enum event explicit export extends extension extern fallthrough final finally fixed float fn for foreach friend fun func function get go goto guard if impl implements import in include init inline inout int interface internal is lateinit let lock long loop map match mod module move mut mutable namespace native new object operator out override package partial private protected protocol pub public range readonly record ref register return sealed select self set short signed sizeof some static strictfp string struct super suspend switch synchronized template this throw throws trait transient try type typealias typedef typename union unowned unsafe unsigned use using val var virtual void volatile weak when where while yield');
  const PY = words('and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return self try while with yield');
  const RB = words('alias and begin break case class def do else elsif end ensure extend for if in include module next not or private protected public raise redo require require_relative rescue retry return self super then undef unless until when while yield attr_accessor attr_reader attr_writer');
  const SH = words('if then else elif fi for in do done while until case esac function select return exit export local readonly declare unset source alias set shift trap cd echo printf read eval exec sudo test');
  const SQL = words('add all alter and as asc between by cascade case check column commit constraint create cross database default delete desc distinct drop else end exists foreign from full group having if in index inner insert into is join key left like limit not null offset on or order outer partition primary references returning right rollback select set table then transaction trigger union unique update using values view when where with');
  const CONST = words('true false null undefined NaN Infinity None True False nil NULL nullptr YES NO iota');

  const span = (cls, text) => `<i class="h-${cls}">${esc(text)}</i>`;

  // Runs one big regex with named groups over the code; `pick` turns a match into a class name (or '').
  function scan(code, re, pick) {
    let out = '';
    let last = 0;
    for (const m of code.matchAll(re)) {
      if (!m[0]) continue;
      const cls = pick(m);
      if (!cls) continue;
      out += esc(code.slice(last, m.index)) + span(cls, m[0]);
      last = m.index + m[0].length;
    }
    return out + esc(code.slice(last));
  }

  const DQ = String.raw`"(?:\\.|[^"\\\n])*"?`;
  const SQ = String.raw`'(?:\\.|[^'\\\n])*'?`;
  const NUM = String.raw`(?<![\p{L}\p{N}_$])(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z%]*`;
  const ID = String.raw`[@#]?[\p{L}_$][\p{L}\p{N}_$]*`;
  const re = (com, str) => new RegExp(`(?<c>${com})|(?<s>${str})|(?<n>${NUM})|(?<id>${ID})`, 'gu');

  const BLOCK = String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`;
  const RE = {
    c: re(BLOCK, `${DQ}|${SQ}|\`(?:\\\\[\\s\\S]|[^\`\\\\])*\`?`),
    rust: re(BLOCK, String.raw`${DQ}|'(?:\\.[^'\n]*|[^'\\\n])'`),
    py: re('#[^\\n]*', String.raw`"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|${DQ}|${SQ}`),
    sh: re(String.raw`(?<!\S)#[^\n]*`, String.raw`"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?`),
    sql: re(String.raw`--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`, String.raw`'(?:''|[^'])*'?|"[^"\n]*"?`),
  };

  // Identifiers: keyword, constant, a call "name(", or a Capitalized type name.
  const generic = (rule, keys, { ci = false, types = true } = {}) => (code) => scan(code, rule, (m) => {
    const g = m.groups;
    if (g.c) return 'c';
    if (g.s) return 's';
    if (g.n) return 'n';
    const w = g.id;
    if (keys.has(ci ? w.toLowerCase() : w)) return 'k';
    if (CONST.has(w)) return 'n';
    if (/^[@#]/.test(w)) return 'a';
    if (code[m.index + w.length] === '(') return 'f';
    return types && /^\p{Lu}/u.test(w) ? 't' : '';
  });

  const shell = (code) => scan(code, new RegExp(String.raw`(?<v>\$\{[^}\n]*\}|\$[\w@#?*!-]+)|(?<o>(?<=\s)--?[A-Za-z][\w-]*)|${RE.sh.source}`, 'gu'), (m) => {
    const g = m.groups;
    if (g.v) return 't';
    if (g.o) return 'a';
    if (g.c) return 'c';
    if (g.s) return 's';
    return g.id && SH.has(g.id) ? 'k' : '';
  });

  const json = (code) => scan(code, new RegExp(String.raw`(?<c>\/\/[^\n]*)|(?<a>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<s>${DQ})|(?<n>-?\b\d[\d.eE+-]*|\b(?:true|false|null)\b)`, 'g'),
    (m) => Object.keys(m.groups).find((k) => m.groups[k]));

  const yaml = (code) => scan(code, new RegExp(String.raw`(?<c>(?<!\S)#[^\n]*)|(?<a>(?=[\w./-])(?<![\w./-])(?<=^[ \t]*(?:- +)?)[\w./-]+(?=[ \t]*[:=](?:\s|$))|^\[[^\]\n]+\])|(?<s>${DQ}|${SQ})|(?<n>\b\d[\d._]*\b|\b(?:true|false|null|yes|no)\b)`, 'gm'),
    (m) => Object.keys(m.groups).find((k) => m.groups[k]));

  const css = (code) => scan(code, new RegExp(String.raw`(?<c>\/\*[\s\S]*?(?:\*\/|$))|(?<s>${DQ}|${SQ})|(?<k>@[\w-]+|!important)|(?<a>(?<![\w-])[\w-]+(?=\s{0,9}:[^:;{}]{0,200}[;}]))|(?<n>#[\da-fA-F]{3,8}\b|(?<![\w-])-?\d*\.?\d+(?:[a-z]+|%)?)|(?<f>(?<![\w-])[\w-]+(?=\())|(?<t>[.#][A-Za-z][\w-]*)`, 'g'),
    (m) => Object.keys(m.groups).find((k) => m.groups[k]));

  function markup(code) {
    let out = '';
    let last = 0;
    for (const m of code.matchAll(/<!--[\s\S]*?(?:-->|$)|<[/!?]?[A-Za-z][^<>]*>?/g)) {
      out += esc(code.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[0].startsWith('<!--')) { out += span('c', m[0]); continue; }
      const head = /^<[/!?]?[\w:.-]+/.exec(m[0])[0];
      out += span('k', head) + scan(m[0].slice(head.length), /(?<s>"[^"]*"?|'[^']*'?)|(?<a>[\w:@.-]+)|(?<k>[/?]?>)/g, (x) => Object.keys(x.groups).find((k) => x.groups[k]));
    }
    return out + esc(code.slice(last));
  }

  const diff = (code) => code.split('\n').map((l) => {
    if (/^(\+\+\+|---|diff |index )/.test(l)) return span('c', l);
    if (l.startsWith('@@')) return span('k', l);
    if (l[0] === '+') return span('add', l);
    if (l[0] === '-') return span('del', l);
    return esc(l);
  }).join('\n');

  const js = generic(RE.c, JS);
  const clike = generic(RE.c, CLIKE);
  const LANGS = {
    js, jsx: js, mjs: js, cjs: js, javascript: js, ts: js, tsx: js, typescript: js,
    c: clike, h: clike, cpp: clike, 'c++': clike, cc: clike, hpp: clike, cs: clike, csharp: clike, 'c#': clike, java: clike, kotlin: clike, kt: clike,
    swift: clike, go: clike, golang: clike, php: clike, dart: clike, scala: clike, objc: clike, 'objective-c': clike, proto: clike, groovy: clike, gradle: clike,
    rust: generic(RE.rust, CLIKE), rs: generic(RE.rust, CLIKE),
    py: generic(RE.py, PY), python: generic(RE.py, PY), ruby: generic(RE.py, RB), rb: generic(RE.py, RB),
    sh: shell, bash: shell, zsh: shell, shell: shell, console: shell, dockerfile: shell, powershell: shell, ps1: shell, make: shell, makefile: shell,
    sql: generic(RE.sql, SQL, { ci: true, types: false }),
    json, jsonc: json, json5: json, yaml, yml: yaml, toml: yaml, ini: yaml, env: yaml,
    css, scss: css, less: css,
    html: markup, xml: markup, svg: markup, vue: markup, svelte: markup, plist: markup,
    diff, patch: diff,
  };

  root.highlight = (code, lang) => {
    const fn = Object.hasOwn(LANGS, String(lang || '').toLowerCase()) && LANGS[String(lang).toLowerCase()];
    if (!fn || code.length > MAX) return esc(code);
    try { return fn(code); } catch { return esc(code); }
  };
})(typeof window === 'undefined' ? module.exports : window);
