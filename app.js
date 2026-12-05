// Notation Bible — layered BSB reader, plain browser JS. app.js is built from src/: edit the files there, then run node scripts/build_app.mjs.
{
const $ = s => document.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const BOOKS = window.BOOKS, ALIASES = window.ALIASES;
const BY = Object.fromEntries(BOOKS.map(b => [b.id, b]));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- layers & settings ---------- */
const LAYERS = [
  { k: 'strongs', name: "Strong's", modes: ['off', 'tap', 'inline'], labels: { off: 'Off', tap: 'Tap words', inline: 'Numbers' }, help: 'Concordance numbers for every tagged word.' },
  { k: 'interlinear', name: 'Interlinear', modes: ['off', 'inline'], labels: { off: 'Off', inline: 'On' }, help: 'Greek or Hebrew, transliteration and number under each English word.' },
  { k: 'footnotes', name: 'Footnotes', modes: ['off', 'markers', 'inline'], labels: { off: 'Off', markers: 'Markers', inline: 'Inline' }, help: 'Translator notes and manuscript readings.' },
  { k: 'xrefs', name: 'Cross refs', modes: ['off', 'markers', 'inline'], labels: { off: 'Off', markers: 'Markers', inline: 'Inline' }, help: 'Related passages.' },
  { k: 'commentary', name: 'Commentary', modes: ['off', 'markers', 'inline'], labels: { off: 'Off', markers: 'Markers', inline: 'Inline' }, help: 'Classic commentaries, verse by verse. Choose which ones under Commentaries below.' },
  { k: 'compare', name: 'Compare', modes: ['off', 'inline'], labels: { off: 'Off', inline: 'On' }, help: 'Another translation under each verse (KJV, ASV, WEB or YLT; choose below).' },
  { k: 'studies', name: 'Studies', modes: ['off', 'markers', 'inline'], labels: { off: 'Off', markers: 'Markers', inline: 'Inline' }, help: 'Bible-study sections anchored to verses.' },
  { k: 'notes', name: 'My notes', modes: ['off', 'inline'], labels: { off: 'Off', inline: 'In the text' }, help: 'Your own notes, shown in the text where you wrote them.' },
];
const PRESETS = {
  reading: { strongs: 'off', interlinear: 'off', footnotes: 'off', xrefs: 'off', commentary: 'off', compare: 'off', studies: 'off', notes: 'inline' },
  study: { strongs: 'tap', interlinear: 'off', footnotes: 'markers', xrefs: 'markers', commentary: 'inline', compare: 'off', studies: 'inline', notes: 'inline' },
  original: { strongs: 'inline', interlinear: 'inline', footnotes: 'markers', xrefs: 'off', commentary: 'off', compare: 'off', studies: 'off', notes: 'inline' },
};
const KEY = 'notationbible:v1';
let S = {};
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { S = {}; }
const SET_DEFAULTS = { addr: 'trad', version: 'bsb', compareTr: 'kjv', commentaries: ['jfb'], library: ['jfb'], cmActive: 'jfb', theme: 'dark', size: 19, font: 'sans', layout: 'para', nums: true, markup: true, rate: 1, voice: '', cont: true };
S.set = Object.assign({}, SET_DEFAULTS, S.set || {});
// appearance: dark by default; 'system' follows the device (and the claude.ai viewer's theme when previewed there)
const applyTheme = () => {
  document.documentElement.dataset.mode = ['dark', 'light', 'system'].includes(S.set.theme) ? S.set.theme : 'dark';
  // the phone's status bar and the home-screen app's frame take the page colour
  const light = S.set.theme === 'light' || (S.set.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#ffffff' : S.set.contrast ? '#000000' : '#141414');
  // easier to see: stronger contrast, and bigger buttons and labels
  document.documentElement.classList.toggle('hc', !!S.set.contrast);
  document.documentElement.classList.toggle('bigui', !!S.set.big);
};
const isDark = () => S.set.theme === 'dark' || (S.set.theme === 'system' && (document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)));
applyTheme();
S.set.layers = Object.assign({}, PRESETS.study, S.set.layers || {}); if (S.set.layers.notes === 'markers') S.set.layers.notes = 'inline'; // notes always sit in the text (Markers opened them in a panel)
if (!S.set.fontV) { S.set.font = 'sans'; S.set.fontV = 2; } // the Bible text's font is now Source Sans 3 (Source Serif is still in Typeface)
if ((S.set.fontV || 0) < 3) { S.set.font = 'sans'; S.set.fontV = 3; }
if ((S.set.fontV || 0) < 4) { S.set.font = 'sans'; S.set.fontV = 4; } // 1.31.0: one typeface (the Typeface choice is gone) // 1.19.0: Sofia Sans Extra Condensed throughout (Source Serif is still in Typeface)
S.lastOn = S.lastOn || {};
S.ann = S.ann || [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} queuePush(); };

/* ---------- data ---------- */
const cache = {};
// window.__DATA is filled only in the single-file preview build (scripts/bundle.mjs)
const getJSON = p => cache[p] ??= (window.__DATA && p in window.__DATA ? Promise.resolve(window.__DATA[p]) : fetch((/^https?:/.test(p) ? '' : (window.NB_BASE || '')) + p).then(r => r.ok ? r.json() : null).catch(() => null));
let M = { books: {}, layers: { footnotes: { books: [] }, xrefs: { books: [] }, commentary: [] } };
// Full-Bible files (fmt 2) store each verse as its exact text with tagged phrases written ⟨english¦7225+430⟩;
// they are turned into tokens here, once per book. Interlinear details live in data/il/ and load only when needed.
const TOKRE = /⟨([^¦⟩]*)¦([^⟩]*)⟩/g;
function parseVerse(v, pre) {
  const out = []; let i = 0;
  for (const m of v.matchAll(TOKRE)) {
    if (m.index > i) out.push(v.slice(i, m.index));
    out.push([m[1], m[2].split('+').map(n => pre + n).join(' ')]); i = m.index + m[0].length;
  }
  if (i < v.length) out.push(v.slice(i));
  return out;
}
// Bible versions: the BSB is built in; others (KJV, WEB) are Resources packs of the same format that a reader adds to their library.
const BSB = { id: 'bsb', abbr: 'BSB', name: 'Berean Standard Bible', about: 'Built in, with the interlinear, section headings and footnotes.', license: 'Public domain (dedicated April 30, 2023)', builtin: true };
const allVersions = () => [{ ...BSB, ...(M.translation || {}), id: 'bsb', builtin: true }, ...(M.versions || [])];
const myVersions = () => allVersions().filter(x => x.builtin || (S.set.library || []).includes(x.id));
const ver = () => myVersions().find(x => x.id === S.set.version) || myVersions()[0];
const isBSB = () => ver().id === 'bsb';
const verseAnchor = a => /^[\w-]+\.\d+\.\d+$/.test(a);
const trOf = a => a.tr || 'bsb'; // highlights and ink on verses belong to the version they were made in
const bookCache = {};
const getBook = (b, vid = ver().id) => bookCache[vid + '/' + b] ??= getJSON(vid === 'bsb' ? `data/bsb/${b}.json` : `${allVersions().find(x => x.id === vid)?.url}/${b}.json`).then(d => {
  if (!d || d.fmt !== 2) return d && { chapters: d.chapters, h: {}, p: {} };
  const chapters = {}; for (const [c, vs] of Object.entries(d.chapters)) chapters[c] = vs.map(v => parseVerse(v, d.t));
  return { chapters, h: d.h || {}, p: d.p || {} };
});
const ilCache = {};
const getIL = b => ilCache[b] ??= getJSON(`data/il/${b}.json`).then(d => {
  if (!d) return null; const out = {};
  for (const [c, vs] of Object.entries(d.chapters)) out[c] = vs.map(v => v ? v.split('~').map(w => w.split('¦')) : []);
  return out;
});
// The interlinear follows the version being read. data/il/ lists the original word, transliteration and parsing for
// each BSB tagged phrase; for another version each of its tagged words takes the original word with the same Strong's
// number from that verse (each used once, in order). Words with no match show the lexicon's dictionary form.
// older Strong's numbers for word forms (the SWORD modules') -> the lemma number the BSB uses
const IL_ALIAS = Object.entries({ G1510: '2076 2258 2071 5607 1488 2070 2075 2252 2468 5600 5604 5605 5606 2277 1498 1511 3801', G4771: '5213 5209 5216 5210 4675 4671 4571',
  G1473: '3450 3427 3165 1691 1698 1700 2257 2254 2248 2249', G846: '848', G3004: '2036 2046 4483', G3708: '3700 1492', H1980: '3212' })
  .reduce((o, [lem, forms]) => { forms.split(' ').forEach(f => { o[lem[0] + f] = lem; }); return o; }, {});
async function ilFor(b, c) {
  const il = (await getIL(b))?.[c]; if (!il || isBSB()) return il || null;
  const [mine, base] = await Promise.all([getBook(b), getBook(b, 'bsb')]);
  const vs = mine?.chapters?.[c], bv = base?.chapters?.[c]; if (!vs || !bv) return null;
  return vs.map((toks, i) => {
    const pool = (bv[i] || []).filter(t => typeof t !== 'string').map((t, k) => ({ n: nums(t), w: il[i]?.[k] })).filter(x => x.w);
    return toks.filter(t => typeof t !== 'string').map(t => {
      // try the content word first: the KJV often tags "the world" with the article (G3588) and the noun
      const ns = nums(t).flatMap(n => IL_ALIAS[n] ? [n, IL_ALIAS[n]] : [n]).sort((a, b) => (a === 'G3588') - (b === 'G3588'));
      let k = -1; for (const n of ns) { k = pool.findIndex(x => x.n.includes(n)); if (k >= 0) break; }
      return k < 0 ? [] : pool.splice(k, 1)[0].w;
    });
  });
}
// Small layers are packed into one file per folder (manifest.packed); big ones stay one file per book.
const bookData = (path, b) => (M.packed || []).includes(path) ? getJSON(`data/${path}.json`).then(d => d?.[b] ?? null) : getJSON(`data/${path}/${b}.json`);
// the translations to compare with: the reader's other Bible versions, then the KJV, ASV and YLT
const compareList = () => {
  const mine = myVersions(), ids = new Set(mine.map(x => x.id)); // a downloaded version replaces the built-in Compare copy of the same text (KJV)
  return [...mine.filter(x => x.id !== ver().id).map(x => ({ ...x, books: x.books || BOOKS.map(y => y.id), version: true })), ...(M.layers.translations || []).filter(t => !ids.has(t.id))];
};
const getTr = (id, b) => {
  const t = compareList().find(x => x.id === id);
  if (!t || !t.books.includes(b)) return Promise.resolve(null);
  if (t.version) return getBook(b, id).then(d => d && Object.fromEntries(Object.entries(d.chapters).map(([c, vs]) => [c, vs.map(v => plain(v))])));
  return bookData(`tr/${id}`, b).then(d => d?.chapters);
};
const trName = id => compareList().find(t => t.id === id);
const compareId = () => trName(S.set.compareTr) ? S.set.compareTr : compareList()[0]?.id;
const lay = (name, b) => (M.layers[name]?.books || []).includes(b) ? bookData(name, b) : null;
const lexFile = n => getJSON(n[0] === 'H' ? 'data/lexicon/hebrew.json' : 'data/lexicon/greek.json');
let LEX = {};
async function loadLex() { const [g, h] = await Promise.all([lexFile('G'), lexFile('H')]); LEX = { ...(g || {}), ...(h || {}) }; }
// The lexicons are 4 MB: fetched once, when first needed (or shortly after the page is up), not before the first chapter shows.
let LEX_P = null; const lexReady = () => LEX_P ??= loadLex().catch(() => { LEX_P = null; });
const plain = toks => toks.map(t => typeof t === 'string' ? t : t[0]).join('');
const nums = t => t[1].split(' ');

/* ---------- references ---------- */
const tradLabel = (b, c, v) => `${b === 'psalms' ? 'Psalm' : BY[b]?.name || b} ${c}${v ? ':' + v : ''}`;
// Every address in the app goes through label(): "John 3:16" traditionally, "43:003:016" with Bible Numbers on.
// c may carry a range ("3:1–21", "3:16–4:2"); v may too ("16–18").
function bnLabel(b, c, v) {
  const m = (String(c) + (v != null && v !== '' ? ':' + v : '')).match(/^(\d+)(?::(\d+))?(?:\s*[–-]\s*(\d+)(?::(\d+))?)?$/);
  if (!m) return tradLabel(b, c, v);
  const [, c1, v1, x, y] = m;
  return bnOf(b, +c1, v1 != null ? +v1 : null) + (y != null ? '-' + p3(x) + ':' + p3(y) : x != null ? '-' + p3(x) : '');
}
const label = (b, c, v) => showBN() ? bnLabel(b, c, v) : tradLabel(b, c, v);
// Treasury of Scripture Knowledge references: "b.c.v", "b.c.v-w", "b.c.v-c2.w", joined with "+"
const useTSK = () => S.set.xrefSrc !== 'openbible' && !!M.layers.tsk;
const tskPart = r => { const m = r.match(/^([\w-]+)\.(\d+)\.(\d+)(?:-(\d+)(?:\.(\d+))?)?$/); if (!m) return null; const [, b, c, v, x, y] = m; return { b, c, v, txt: label(b, c, v + (y ? `–${x}:${y}` : x ? `–${x}` : '')) }; };
const tskLabel = r => showBN() ? r.split('+').map(tskPart).filter(Boolean).map(p => p.txt).join('; ') : r.split('+').map(tskPart).filter(Boolean).map((p, i, a) => i && p.b === a[0].b && p.c === a[0].c ? p.txt.split(':').pop() : p.txt).join(', ');
const tskFirst = r => { const p = tskPart(r.split('+')[0]); return p ? `${p.b}.${p.c}.${p.v}` : null; };
// cross references of one verse as plain "b.c.v" ids (markers and inline list)
const xrefsOf = (ch, key) => useTSK() ? [...new Set((ch.tsk[key] || []).flatMap(([, refs]) => refs.map(tskFirst)).filter(Boolean))] : ch.xr[key] || [];
const TSK_CREDIT = 'Treasury of Scripture Knowledge, matched to the BSB by CrossReferences.org (CC BY 4.0).';
const anchorLabel = a => { const p = a.split('.'); return p.length === 3 && BY[p[0]] ? label(p[0], p[1], p[2]) : a; };
const norm = s => s.toLowerCase().replace(/[\s.]/g, '');
// abbreviations the commentaries use for references ("Psa 23:1", "Jn 6:33", "Co1 8:6", "1 Cor. 13:4")
const REF_ABBR = Object.entries({
  genesis: 'Gen Ge', exodus: 'Exo Exod Ex', leviticus: 'Lev Le', numbers: 'Num Nu', deuteronomy: 'Deu Deut De', joshua: 'Jos Josh', judges: 'Jdg Judg', ruth: 'Rut Ru',
  '1-samuel': '1Sa Sa1 1Sam', '2-samuel': '2Sa Sa2 2Sam', '1-kings': '1Ki Kg1 1Kgs 1Kin', '2-kings': '2Ki Kg2 2Kgs 2Kin', '1-chronicles': '1Ch Ch1 1Chr 1Chron', '2-chronicles': '2Ch Ch2 2Chr 2Chron',
  ezra: 'Ezr', nehemiah: 'Neh', esther: 'Est Esth', psalms: 'Psa Ps Pss Psalms', proverbs: 'Pro Prov Pr', ecclesiastes: 'Ecc Eccl Ecclus', 'song-of-solomon': 'Sol Song Son Cant',
  isaiah: 'Isa', jeremiah: 'Jer', lamentations: 'Lam', ezekiel: 'Eze Ezek', daniel: 'Dan Da', hosea: 'Hos', joel: 'Joe', amos: 'Amo', obadiah: 'Oba Obad', jonah: 'Jon',
  micah: 'Mic', nahum: 'Nah', habakkuk: 'Hab', zephaniah: 'Zep Zeph', haggai: 'Hag', zechariah: 'Zec Zech Zac', malachi: 'Mal',
  matthew: 'Mat Matt Mt', mark: 'Mar Mk', luke: 'Luk Lk', john: 'Joh Jn Jhn', acts: 'Act Ac', romans: 'Rom Ro', '1-corinthians': '1Co Co1 1Cor', '2-corinthians': '2Co Co2 2Cor',
  galatians: 'Gal Ga', ephesians: 'Eph', philippians: 'Phi Php Phil', colossians: 'Col', '1-thessalonians': '1Th Th1 1Thess 1Thes', '2-thessalonians': '2Th Th2 2Thess 2Thes',
  '1-timothy': '1Ti Ti1 1Tim', '2-timothy': '2Ti Ti2 2Tim', titus: 'Tit', philemon: 'Phm Phlm Philem', hebrews: 'Heb', james: 'Jam Jas', '1-peter': '1Pe Pe1 1Pet', '2-peter': '2Pe Pe2 2Pet',
  '1-john': '1Jo Jo1 1Jn 1Joh', '2-john': '2Jo Jo2 2Jn 2Joh', '3-john': '3Jo Jo3 3Jn 3Joh', jude: 'Jde Jud', revelation: 'Rev Re Apoc',
}).reduce((o, [id, list]) => { list.split(' ').forEach(a => { o[a.toLowerCase()] = id; }); return o; }, {});
const bookByName = n => { const k = norm(n); return BOOKS.find(b => norm(b.name) === k) || (k === 'psalm' ? BY.psalms : null) || BY[REF_ABBR[k]] || null; };
// full names, "Psalm", then the abbreviations (a leading 1-3 may stand apart: "1 Cor", "1Cor"), each optionally with a dot
const REF_NAMES = [...BOOKS.map(b => b.name), 'Psalm'].map(n => n.replace(/ /g, '\\s+'))
  .concat(Object.keys(REF_ABBR).map(a => (/^[1-3]/.test(a) ? a[0] + '\\s?' + a[1].toUpperCase() + a.slice(2) : a[0].toUpperCase() + a.slice(1)) + '\\.?'));
const REF_RE = new RegExp(`(?<![\\w-])(${REF_NAMES.sort((a, b) => b.length - a.length).join('|')})\\s*(\\d+):(\\d+)(?:[–-](\\d+))?`, 'g');
function parseRef(q) {
  if (/^\s*\d{2}(:|\d{5,6}\b)|^\s*\d{2}\s*$/.test(q)) { const bn = parseBN(q); if (bn) return bn; }
  const m = q.trim().toLowerCase().match(/^((?:[1-3]\s*)?[a-z][a-z .]*?)\s*(\d+)?(?:\s*[:.]\s*(\d+))?$/);
  if (!m) return null;
  const key = m[1].replace(/[\s.]/g, '');
  if (key.length < 2) return null;
  const b = BY[ALIASES[key]] || BOOKS.find(x => x.id.replace(/-/g, '') === key) || BOOKS.find(x => x.id.replace(/-/g, '').startsWith(key));
  if (!b) return null;
  return { b: b.id, c: Math.min(+(m[2] || 1), b.ch), v: m[3] ? +m[3] : null };
}
// standard short names, used in the passage bar on phones so it stays centred
const SHORT = { 'Deuteronomy': 'Deut', '1 Chronicles': '1 Chr', '2 Chronicles': '2 Chr', 'Ecclesiastes': 'Eccl', 'Song of Solomon': 'Song', 'Lamentations': 'Lam',
  '1 Corinthians': '1 Cor', '2 Corinthians': '2 Cor', 'Philippians': 'Phil', 'Colossians': 'Col', '1 Thessalonians': '1 Thess', '2 Thessalonians': '2 Thess', 'Revelation': 'Rev',
  'Zephaniah': 'Zeph', 'Zechariah': 'Zech', 'Leviticus': 'Lev', 'Galatians': 'Gal', 'Ephesians': 'Eph', 'Habakkuk': 'Hab', 'Nehemiah': 'Neh', 'Philemon': 'Phlm' };
// small marker icons after a verse: a book for commentary, a chain link for cross references
const MK_ICON = {
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.6C10 5.1 7.4 4.6 3.8 4.9v13.4c3.6-.3 6.2.2 8.2 1.7 2-1.5 4.6-2 8.2-1.7V4.9c-3.6-.3-6.2.2-8.2 1.7z"/><path d="M12 6.6V20"/></svg>',
  xref: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.1 1.1"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.1-1.1"/></svg>',
};
const hashOf = (b, c, v) => `#${b}-${c}${v ? '-' + v : ''}`;
/* ---------- Bible Numbers 1.0 (github.com/adamjyo/biblenumbers): John 3:16 = 43:003:016 ---------- */
const BN_SPEC = 'https://github.com/adamjyo/biblenumbers';
const p3 = n => String(n).padStart(3, '0');
const bnOf = (b, c, v) => { const i = BOOKS.findIndex(x => x.id === b); return i < 0 ? '' : String(i + 1).padStart(2, '0') + (c != null ? ':' + p3(c) : '') + (v != null ? ':' + p3(v) : ''); };
// a verse range in one chapter, shortened as the standard writes it: 43:003:016-018
const bnRange = (b, c, v1, v2) => bnOf(b, c, v1) + (v2 && v2 > v1 ? '-' + p3(v2) : '');
const showBN = () => S.set.addr === 'bn';
// "43:003:016", "43:003", "43", "43:003:016-018", "43003016" (the 8-digit form) -> { b, c, v }
function parseBN(q) {
  q = String(q).trim();
  let m = q.match(/^(\d{2})(?::(\d{3})(?::(\d{3}))?)?(?:-[\d:]+)?(?:;.*)?$/) || q.match(/^(\d{1,2})(\d{3})(\d{3})(?:-\d{7,8})?$/);
  if (!m) return null;
  const bk = BOOKS[+m[1] - 1]; if (!bk || +m[1] < 1) return null;
  const c = m[2] === undefined ? 1 : +m[2], v = m[3] === undefined ? null : +m[3];
  if (c > bk.ch) return null;
  return { b: bk.id, c: Math.max(1, c), v: v || null };
}
function parseHash(h) {
  h = h.replace(/^#/, '');
  const bkm = h.match(/^book\/([\w-]+)\/(\d+)(?:\/(\d+))?$/); if (bkm) return { bk: bkm[1], c: +bkm[2], v: bkm[3] ? +bkm[3] : null };
  const bn = /^\d/.test(h) ? parseBN(decodeURIComponent(h)) : null; if (bn) return bn;
  let m = h.match(/^(.+)-(\d+)-(\d+)$/);
  if (m && BY[m[1]]) return { b: m[1], c: +m[2], v: +m[3] };
  m = h.match(/^(.+)-(\d+)$/);
  if (m && BY[m[1]]) return { b: m[1], c: +m[2], v: null };
  return null;
}
// Light markup for notes, commentary and studies: **bold**, *italic*, ==highlight==, refs and Strong's numbers become links.
function rich(t) {
  return esc(t).split(/\n{2,}/).map(p => '<p>' + p
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/==(.+?)==/g, '<mark class="hl c-yellow hcap hs s0"></mark><mark class="hl c-yellow">$1</mark><mark class="hl c-yellow hcap he e1"></mark>')
    // the author's wording stays in the text (so highlight offsets never move); with Bible Numbers on, CSS shows data-bn in its place
    .replace(REF_RE, (m, bk, c, v, e) => { const b = bookByName(bk); return b ? `<a class="ref" href="${hashOf(b.id, c, v)}" data-bn="${bnLabel(b.id, c, v + (e ? '–' + e : ''))}"><span class="rt">${m}</span></a>` : m; })
    .replace(/\b([GH]\d{1,4})\b/g, '<button class="sref" data-s="$1">$1</button>')
    .replace(/\n/g, '<br>') + '</p>').join('');
}
const lord = s => esc(s).replace(/\bLORD\b/g, '<span class="sc">Lord</span>').replace(/\bGOD\b/g, '<span class="sc">God</span>');

// The browser tab's title. Safari can leave a tab "Untitled" after the address's #part changes
// (each change is a new history entry) when the title text stays the same, because it only
// picks a title up when it changes. So change it, then put it back.
const TAB_TITLE = (window.NB_CONFIG && window.NB_CONFIG.title) || 'NotationBible.Com';
function setTitle() {
  document.title = TAB_TITLE + '\u200B';
  requestAnimationFrame(() => { document.title = TAB_TITLE; });
}
addEventListener('hashchange', setTitle);
addEventListener('pageshow', setTitle);

/* ---------- state ---------- */
// A host page (the WordPress plugin) can pass a starting passage: ?ref=John 3:16 or window.NB_CONFIG.start.
const startRef = (() => { try { const q = new URLSearchParams(location.search).get('ref'); return q && parseRef(q); } catch { return null; } })();
const cfgRef = window.NB_CONFIG && window.NB_CONFIG.start ? parseRef(String(window.NB_CONFIG.start)) : null;
let cur = parseHash(location.hash) || startRef || parseHash(S.last || '') || cfgRef || { b: 'john', c: 1, v: null };
let chap = null; // data for the rendered chapter
let studyIdx = [];
const reader = $('#reader');

/* ---------- text-offset engine (shared by verses and every note-like text) ---------- */
function textNodes(el) {
  const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: n => { const s = n.parentElement.closest('[data-skip]'); return s && el.contains(s) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; }
  });
  let n; while ((n = w.nextNode())) out.push(n);
  return out;
}
const plainLen = el => textNodes(el).reduce((a, n) => a + n.length, 0);
function offsetIn(el, node, off) {
  const r = document.createRange(); r.setStart(el, 0);
  try { r.setEnd(node, off); } catch { return 0; }
  const f = r.cloneContents(); f.querySelectorAll('[data-skip]').forEach(x => x.remove());
  return f.textContent.length;
}
const hashOf32 = str => { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; }; // picks a highlight's brush ends
function wrap(el, s, e, cls, aid) {
  let pos = 0; const made = [];
  for (const n of textNodes(el)) {
    const L = n.length, a = Math.max(s, pos), z = Math.min(e, pos + L);
    // In the interlinear, skip the bare spaces between word blocks so no slivers of colour appear between them.
    const gap = a < z && !n.data.trim() && [n.previousSibling, n.nextSibling].some(x => x && x.classList && x.classList.contains('il'));
    if (a < z && !gap) {
      let t = n;
      if (z < pos + L) t.splitText(z - pos);
      if (a > pos) t = t.splitText(a - pos);
      const m = document.createElement('mark'); m.className = cls; m.dataset.aid = aid;
      t.parentNode.insertBefore(m, t); m.appendChild(t); made.push(m);
    }
    pos += L;
  }
  return made;
}
function insertAt(el, off, node) {
  let pos = 0;
  for (const n of textNodes(el)) {
    if (off <= pos + n.length) { const rest = n.splitText(off - pos); rest.parentNode.insertBefore(node, rest); return; }
    pos += n.length;
  }
  el.appendChild(node);
}
/* ---------- ink: six hand-drawn highlighter and pen colours ---------- */
const INKS = ['black', 'red', 'inkblue'], HILITES = ['yellow', 'green', 'blue', 'pink', 'orange', 'purple'];
const COLORS = [...INKS, ...HILITES];
const CNAME = { black: 'Black', red: 'Red', inkblue: 'Blue ink', yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink', orange: 'Orange', purple: 'Purple' };
const LEGACY = { gold: 'yellow', sage: 'green', sky: 'blue', rose: 'pink' }; // colours saved by earlier versions
const kindOf = a => LEGACY[a.k] ? 'hl' : a.k;
const colorOf = a => a.c || LEGACY[a.k] || 'yellow';
const isInk = a => ['hl', 'pen', 'u', 'b'].includes(kindOf(a));
function annCls(a) {
  const k = kindOf(a), c = colorOf(a);
  return k === 'hl' ? `hl c-${c}` : k === 'pen' ? `pen p-${c}` : k === 'u' ? 'mk-u' : k === 'b' ? 'mk-b' : 'mk-note';
}
(function inkCSS() {
  // pastel brush-highlighter fills, dense enough to read as paint, still translucent so overlaps blend
  // the same colour as its swatch, laid on nearly solid like a real highlighter on paper (dark text sits on it in dark mode too)
  const HLOP = .9;
  const HL = { black: ['20,20,20', .14, .0], red: ['240,120,120', .55, .5], inkblue: ['120,150,235', .5, .5], yellow: ['255,226,110', HLOP, HLOP], green: ['140,226,176', HLOP, HLOP], blue: ['150,206,242', HLOP, HLOP], pink: ['246,172,200', HLOP, HLOP], orange: ['246,182,160', HLOP, HLOP], purple: ['208,178,236', HLOP, HLOP] };
  const PEN = { black: ['#1a1a1a', '#f1efea'], red: ['#d6202f', '#ff6b6b'], inkblue: ['#1f3fbf', '#91a7ff'], yellow: ['#b08800', '#ffd43b'], green: ['#2b8a3e', '#69db7c'], blue: ['#1971c2', '#74c0fc'], pink: ['#d6336c', '#f783ac'], orange: ['#e8590c', '#ffa94d'], purple: ['#6741d9', '#b197fc'] };
  // A real-life brush highlighter: one even coat across the words (solid, so the pieces of a highlight
  // that wrap separate words join without seams), a ragged, bristly start (.hs) and an end that
  // feathers out into streaks (.he) just outside the first and last word.
  const svgOf = (w, x) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} 20' preserveAspectRatio='none'>${x}</svg>`)}")`;
  const svg = x => svgOf(100, x);
  // Real brush ends, drawn only with curves (no hard corners): a highlight starts and ends with one of
  // three shapes each, picked per highlight so neighbouring marks don't repeat. Starts join the coat at x=40.
  const STARTS = [
    // three bristle fingers with deep, curved notches between them
    `M40 0C30 0 20 .2 12 1C6 1.6 1.6 2.6 2 4.4C2.4 6 8 6.2 23 6.7C10 7.3 2.6 8 2 10.1C1.4 12.2 6 12.8 23 13.3C10 13.9 2.8 14.8 3 16.8C3.2 18.8 10 19.7 40 20Z`,
    // a loaded, rounded start, split once where a bristle dragged
    `M40 0C28 0 16-.2 8.4.8C3.6 1.4 1 3.6.8 6.8C.6 9.6 3.4 11 20 11.4C6 11.9 1.4 13 1.6 15.2C1.8 17.6 4.6 19 9 19.4C15 20.1 26 20 40 20Z`,
    // a dry, stepped edge
    `M40 0C31 .2 24 0 17 .6C13 1 13.4 3 10.6 3.4C7.4 3.8 4.6 4.2 5 5.8C5.4 7.4 13 7.4 12.6 8.6C12.2 9.8 3.4 9.6 2.8 11.6C2.2 13.6 9.6 13.4 9.4 14.8C9.2 16.2 1.4 16.2 1.2 17.8C1 19.2 5 19.8 11 19.9C19 20.1 28 20 40 20Z`,
  ];
  const ENDS = [ // drawn like starts, then mirrored to face right
    // feathering out into long strands as the brush lifts
    [`M40 0C30 0 22 .6 16 1.6C10 2.6 4 2.6 .4 3.4C6 4.2 16 4.2 24 5C14 5.8 4 6.6 0 7.8C5 8.8 15 9 24 9.6C14 10.4 5 11.4 1.4 12.6C6 13.6 15 13.8 23 14.4C14 15.2 6 16.2 4.4 17.4C3 18.6 9 19.4 16 19.8C24 20.2 32 20 40 20Z`, 1],
    // a rounded end with a lip of paint
    [`M40 0C28 0 16 0 9 1.2C4 2 1.2 4.4 1.4 8C1.6 11 6 12 12 12.6C5 13.6.8 15.4 2.2 17.6C3.6 19.8 20 20 40 20Z`, 1],
    // the dry, stepped edge, upside down
    [STARTS[2], -1],
  ];
  const fill = (d, rgb, op) => `<path d='${d}' fill='rgb(${rgb})' fill-opacity='${op}' fill-rule='evenodd'/>`;
  // the coat itself is one even layer on every piece of a highlight (so pieces join with no seam);
  // the rounded start and end are drawn just outside the first and last word (see .hl.hcap::before/::after)
  const hlLayers = ([a, b], rgb, op) => {
    const e = Math.min(1, op + .06).toFixed(2), m = (op - .04).toFixed(2);
    const al = x => `calc(${x} * var(--hp, 1))`; // --hp: how firmly this highlight went on
    let css = `background-image:linear-gradient(rgba(${rgb},${al(e)}),rgba(${rgb},${al(m)}) 22%,rgba(${rgb},${al(m)}) 78%,rgba(${rgb},${al(e)}))}`;
    return css;
  };
  // the ends carry the same faint edge-shading as the coat, so they join it invisibly
  const capFill = (d, rgb, op) => { const e = Math.min(1, op + .06).toFixed(2), m = (op - .04).toFixed(2);
    return `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='rgb(${rgb})' stop-opacity='${e}'/><stop offset='.22' stop-color='rgb(${rgb})' stop-opacity='${m}'/><stop offset='.78' stop-color='rgb(${rgb})' stop-opacity='${m}'/><stop offset='1' stop-color='rgb(${rgb})' stop-opacity='${e}'/></linearGradient></defs><path d='${d}' fill='url(#g)' fill-rule='nonzero'/>`; };
  const capCss = (pre, rgb, op) =>
    STARTS.map((d, i) => `${pre}.hs.s${i}::before{background-image:${svgOf(40, capFill(d, rgb, op))}}`).join('') +
    ENDS.map(([d, v], i) => `${pre}.he.e${i}::after{background-image:${svgOf(40, `<g transform='${v < 0 ? 'translate(40 20) scale(-1 -1)' : 'translate(40 0) scale(-1 1)'}'>${capFill(d, rgb, op)}</g>`)}}`).join('');
  const pen = col => svg(`<path d='M0 15.3C22 14.7 38 15.9 56 15.1S86 14.9 100 15.5' fill='none' stroke='${col}' stroke-width='2.2' stroke-linecap='round' vector-effect='non-scaling-stroke'/>`);
  let light = '', dark = '';
  for (const c of COLORS) {
    const [rgb, lo, dk] = HL[c];
    const night = c === 'black' ? ['255,255,255', .18] : [rgb, dk]; // black highlighter reads as a grey wash at night
    light += `.hl.c-${c}{${hlLayers([0, 0], rgb, lo)}` + capCss(`.hl.c-${c}`, rgb, lo);
    dark += `.hl.c-${c}{${hlLayers([0, 0], night[0], night[1])}` + capCss(`.hl.c-${c}`, night[0], night[1]);
    light += `.pen.p-${c}{background-image:${pen(PEN[c][0])}}.tc-${c}{color:${PEN[c][0]}}`; dark += `.pen.p-${c}{background-image:${pen(PEN[c][1])}}.tc-${c}{color:${PEN[c][1]}}`;
  }
  const scope = (css, pre) => css.replace(/(^|})\./g, `$1${pre} .`);
  const st = document.createElement('style');
  st.textContent = light + scope(dark, ':root[data-mode=dark]') + scope(dark, ':root[data-mode=system][data-theme=dark]') + `@media (prefers-color-scheme:dark){${scope(dark, ':root[data-mode=system]:not([data-theme=light])')}}`;
  document.head.appendChild(st);
})();
function anchorText(el) { return textNodes(el).map(n => n.data).join(''); }
// where a note box goes after a passage: after the paragraph its words end in, when the passage has paragraphs
function noteSpot(el, off) {
  let pos = 0, node = null;
  for (const n of textNodes(el)) { if (pos + n.data.length >= off) { node = n; break; } pos += n.data.length; }
  const blk = node?.parentElement.closest('p, li, blockquote');
  return blk && el.contains(blk) && blk !== el ? blk : el;
}
function applyMarks() {
  $$('.sticky, .nbr').forEach(x => { const p = x.parentNode; x.remove(); p?.normalize(); });
  $$('.ib.mynote.xnote:not(.editing)').forEach(x => x.remove());
  const xboxes = [];
  $$('mark[data-aid]').forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
  const byA = {}, lastOfGroup = {}, firstOfGroup = {}, span = {};
  for (const a of S.ann) {
    (byA[a.a] ||= []).push(a); lastOfGroup[a.g] = a.id; firstOfGroup[a.g] ??= a.id;
    const sp = span[a.g] ||= { len: 0, n: 0 }; sp.len += Math.max(0, a.e - a.s); sp.n++;
  }
  const order = a => kindOf(a) === 'hl' ? 0 : kindOf(a) === 'note' ? 2 : 1; // highlighter under pen under notes
  const hasNote = new Set(S.ann.filter(x => x.k === 'note' && x.hg).map(x => x.hg));
  for (const el of $$('[data-anchor]')) {
    const list = (byA[el.dataset.anchor] || []).slice().sort((x, y) => order(x) - order(y));
    const own = !verseAnchor(el.dataset.anchor) || null;
    for (const a of list) {
      const here = own || trOf(a) === ver().id; // made in another version: the words differ, so only its note shows, at the verse end
      if (a.e > a.s && here) {
        const ms = wrap(el, a.s, a.e, annCls(a) + (kindOf(a) === 'hl' && hasNote.has(a.g) ? ' hasnote' : ''), a.id);
        if (ms.length && kindOf(a) === 'hl') {
          // the brush ends hang on two empty anchors right at the first and last letter, so they always sit on
          // the line where the highlight starts and ends, even when its words wrap
          const h = hashOf32(a.g || a.id), cap = (k, v) => { const c = document.createElement('mark'); c.className = `${annCls(a)}${hasNote.has(a.g) ? ' hasnote' : ''} hcap ${k} ${v}`; c.dataset.aid = a.id; c.setAttribute('aria-hidden', 'true'); return c; };
          ms[0].before(cap('hs', 's' + h % 3)); ms[ms.length - 1].after(cap('he', 'e' + (h >>> 3) % 3));
          if (a.p) $$(`mark[data-aid="${a.id}"]`, el).forEach(m => m.style.setProperty('--hp', a.p));
        }
      }
      // notes on verses and book paragraphs are drawn with the text; a note anywhere else (commentary,
      // a devotional, a study, a footnote) gets the same box right after the passage it was written on
      if (kindOf(a) === 'note' && noteShown(a.g) && lastOfGroup[a.g] === a.id && !verseAnchor(el.dataset.anchor) && !el.dataset.anchor.startsWith('bk:') && !el.closest('.ib.mynote')) xboxes.push([el, a]);
    }
  }
  for (const [el, a] of xboxes.reverse()) {
    if ($(`.ib.mynote [data-anchor="nt:${CSS.escape(a.g)}"], .ib.mynote.editing[data-g="${CSS.escape(a.g)}"]`)) continue;
    const g = groups().find(x => x.g === a.g); if (!g) continue;
    const box = document.createElement('div'); box.className = 'ib mynote xnote'; box.dataset.g = a.g; box.dataset.skip = ''; box.style.setProperty('--nc', `var(--sw-${noteColor(g)})`);
    box.innerHTML = `<div data-anchor="nt:${esc(a.g)}">${noteBody(g)}</div>`;
    noteSpot(el, a.e).after(box);
  }
  document.body.classList.toggle('nomarkup', !S.set.markup);
  drawInk();
}

/* ---------- render chapter ---------- */
async function loadChapter(b, c) {
  const [t, fn, xr, cms] = await Promise.all([
    getBook(b), lay('footnotes', b), useTSK() ? lay('tsk', b) : lay('xrefs', b),
    Promise.all((M.layers.commentary || []).filter(s => s.id === activeCm()?.id).map(s => s.books.includes(b) ? (s.url ? getJSON(s.split === 'chapter' ? `${s.url}/${b}/${c}.json` : `${s.url}/${b}.json`) : bookData(`commentary/${s.id}`, b)).then(d => ({ s, d })) : null)),
  ]);
  const cm = [];
  for (const x of cms) if (x?.d) for (const [r, txt] of Object.entries(x.d)) {
    const m = r.match(/^(\d+):(\d+)(?:-(\d+))?$/); if (!m || +m[1] !== c) continue;
    cm.push({ src: x.s, r, s: +m[2], e: +(m[3] || m[2]), txt, anchor: `cm:${x.s.id}:${b}:${r}` });
  }
  const st = [];
  for (const s of studyIdx) if (s.refs.some(r => r.startsWith(`${b}.${c}.`))) {
    const d = await getJSON(`data/studies/${s.id}.json`);
    d?.sections.forEach((sec, i) => { const p = sec.ref.split('.'); if (p[0] === b && +p[1] === c) st.push({ s, d, sec, i, v: +p[2], anchor: `st:${s.id}:${i}` }); });
  }
  const il = S.set.layers.interlinear === 'inline' ? (await lexReady(), await ilFor(b, c)) : null;
  const tr = S.set.layers.compare === 'inline' ? (await getTr(compareId(), b))?.[c] : null;
  return { b, c, verses: t?.chapters?.[c] || null, h: t?.h || {}, p: t?.p?.[c] || [], il, tr, fn: fn || {}, xr: useTSK() ? {} : xr || {}, tsk: useTSK() ? xr || {} : {}, cm, st };
}
const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4.5l4 4L8.5 19.5 3.8 20.2l.7-4.7z"/><path d="M13.5 6.5l4 4"/></svg>';
// the note's text with a small pencil at its very end, inline, to edit it
const noteBody = g => { const h = rich(g.n || ''), pen = `<button class="npen" data-note="${g.g}" aria-label="Edit note" title="Edit note">${PENCIL}</button>`; return h.endsWith('</p>') ? h.slice(0, -4) + pen + '</p>' : h + pen; };
const notesFor = id => groups().filter(g => g.k === 'note' && g.items.some(a => a.a === id));
// Each note can be shown or hidden on its own by clicking its highlighted words. The Notes switch in the menu and in
// Settings is the default for all of them (and clears the individual choices); S.set.noteOv holds a note's own choice.
const noteShown = g => { const o = (S.set.noteOv || {})[g]; return o === undefined ? S.set.layers.notes !== 'off' : !!o; };
function setNotesShown(gs, on) {
  const ov = S.set.noteOv ||= {}, base = S.set.layers.notes !== 'off';
  for (const g of gs) { if (on === base) delete ov[g]; else ov[g] = on ? 1 : 0; }
  save(); return render();
}
// Commentary: a key at the start of a verse opens and closes the commentary written on it. The Commentary switch is the
// default for all of them (and clears the individual choices); S.set.cmOv holds a passage's own choice.
const KEY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="15.5" r="3.8"/><path d="M10.3 12.7L20 3M16.5 6.5l3 3M13.8 9.2l2.2 2.2"/></svg>';
const cmShown = anchor => { const o = (S.set.cmOv || {})[anchor]; return o === undefined ? S.set.layers.commentary === 'inline' : !!o; };
function toggleCm(anchors) {
  const ov = S.set.cmOv ||= {}, open = anchors.some(cmShown), base = S.set.layers.commentary === 'inline';
  for (const a of anchors) { if (!open === base) delete ov[a]; else ov[a] = open ? 0 : 1; }
  save(); return render();
}
// the notes that hang on a highlight: tied to it, or written over the same words
function notesOnHighlight(h) {
  const out = new Set();
  for (const a of S.ann) if (a.k === 'note' && (a.hg === h.g || (a.a === h.a && a.s < h.e && a.e > h.s))) out.add(a.g);
  return [...out];
}
// A note's box takes the colour of the highlight it sits on.
function noteColor(g) {
  const items = g.items || S.ann.filter(a => a.g === g.g);
  const first = items[0] || g;
  const hgId = g.hg || first.hg;
  if (hgId) { const h = S.ann.find(a => a.g === hgId && kindOf(a) === 'hl'); if (h && HILITES.includes(h.c)) return h.c; }
  for (const it of items) {
    const h = S.ann.find(a => kindOf(a) === 'hl' && a.a === it.a && HILITES.includes(a.c) && (a.s < Math.max(it.e, it.s + 1) && a.e > it.s || a.s <= it.s && a.e >= it.e));
    if (h) return h.c;
  }
  const c = g.c || first.c;
  return HILITES.includes(c) ? c : 'yellow';
}
function groups() {
  const m = new Map();
  for (const a of S.ann) { if (a.k === 'ink') continue; if (!m.has(a.g)) m.set(a.g, { g: a.g, k: a.k, n: a.n, c: a.c, t: a.t, q: a.q, items: [] }); const g = m.get(a.g); g.items.push(a); if (a.n) g.n = a.n; }
  return [...m.values()];
}
const ICON = {
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M5 19l1-4L16 5l3 3L9 18z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
};

// Re-drawing the page you are already on (a note shown or hidden, a highlight, a setting) leaves you where you were;
// only opening a different chapter or verse scrolls.
let lastRenderKey = '';
const sameSpot = () => { const k = `${cur.bk || ''}|${cur.b || ''}|${cur.c}|${cur.v || ''}`, same = k === lastRenderKey; lastRenderKey = k; return same; };
async function render() {
  verPicker(); // the version, in the top bar: pick another here
  if (cur.bk) return renderBook();
  const y0 = scrollY, same = sameSpot();
  const { b, c } = cur, book = BY[b];
  { const full = label(b, c), name = BY[b]?.name || '', short = SHORT[name] ? full.replace(name, SHORT[name]) : full;
    document.documentElement.classList.toggle('bnmode', showBN()); $('#reflabel').title = showBN() ? tradLabel(b, c) : ''; $('#reflabel').innerHTML = `<span class="lfull">${esc(full)}</span><span class="lshort" aria-hidden="true">${esc(short)}</span>`; }
  setTitle();
  chap = await loadChapter(b, c);
  if (haveTTB()) await loadTTB();
  const L = S.set.layers;
  const pr = prevOf(b, c), nx = nextOf(b, c);
  $('#pprev').textContent = pr ? '← ' + label(pr.b, pr.c) : ''; $('#pprev').href = pr ? hashOf(pr.b, pr.c) : '#';
  $('#pnext').textContent = nx ? label(nx.b, nx.c) + ' →' : ''; $('#pnext').href = nx ? hashOf(nx.b, nx.c) : '#';
  const head = `<header class="chead"><h1 class="cbook">${esc(book.name)}</h1><p class="csub"><span class="cnum">${b === 'psalms' ? 'Psalm' : 'Chapter'} ${c}</span>${showBN() ? ` <span class="cbn" title="Bible Number">${bnOf(b, c)}</span>` : ''}</p></header>` +
    ttbBar(b, c) + (M.demoNote ? `<p class="sample">${esc(M.demoNote)}</p>` : '') + (M.sample ? `<p class="sample">Preview data: a few sample chapters with hand-entered Strong's tags. Footnotes, commentary and the study here are samples; the import scripts bring in the full BSB and real sources.</p>` : '');
  if (!chap.verses) {
    const have = Object.entries(M.books).flatMap(([bk, chs]) => Object.keys(chs).map(ch => `<a href="${hashOf(bk, ch)}">${label(bk, ch)}</a>`));
    reader.className = 'reader';
    reader.innerHTML = head + `<div class="missing"><h3>${esc(label(b, c))} isn't in this data set yet</h3><p>${M.demoNote ? esc(M.demoNote) + ' Books here: ' : 'Run the import in <code>scripts/</code> to add the full Berean Standard Bible. Chapters available now: '}${M.demoNote ? Object.keys(M.books).map(bk => `<a href="${hashOf(bk, 1)}">${esc(BY[bk].name)}</a>`).join(' · ') : have.join(' · ')}</p></div>`;
    return;
  }
  // Paragraph layout keeps flowing; an inline note or other layer block breaks the text only where it sits.
  const verseMode = S.set.layout === 'verse';
  reader.className = 'reader' + (verseMode ? ' verse' : '') + (S.set.nums ? '' : ' nonum') + (L.interlinear === 'inline' ? ' interlinear' : '');
  reader.style.setProperty('--size', S.set.size + 'px');
  document.documentElement.style.setProperty('--text', S.set.font === 'serif' ? 'var(--serif)' : 'var(--textsans)');
  let fnLetter = 0;
  const html = chap.verses.map((toks, i) => {
    const n = i + 1, id = `${b}.${c}.${n}`, key = `${c}:${n}`;
    const ilv = chap.il?.[i] || []; let k = 0;
    const words = toks.map(t => {
      if (typeof t === 'string') return esc(t);
      const [en, s] = t, w = ilv[k++] || [], orig = w[0] || t[2];
      if (L.interlinear === 'inline') {
        const lx = LEX[nums(t)[0]] || [];
        const lang = s[0] === 'H' ? 'he' : 'gr';
        return `<span class="il" data-s="${esc(s)}"><span class="w">${lord(en)}</span><span class="og ${lang}${orig ? '' : ' lemma'}" data-skip title="${orig ? 'Original word' : 'Lexical form'}">${esc(orig || lx[0] || '')}</span><span class="tl" data-skip>${esc(w[1] || lx[1] || '')}</span>${w[2] ? `<span class="mo" data-skip>${esc(w[2])}</span>` : ''}<span class="snl" data-skip>${esc(s)}</span></span>`;
      }
      const sup = L.strongs === 'inline' ? `<sup class="sn" data-skip data-s="${esc(s)}">${esc(s.replace(/[GH]/g, ''))}</sup>` : '';
      return `<span class="w${L.strongs !== 'off' ? ' tag' : ''}" data-s="${esc(s)}">${lord(en)}</span>${sup}`;
    }).join('');
    const fns = chap.fn[key] || [], xrs = xrefsOf(chap, key);
    const cmStart = chap.cm.filter(x => x.s === n), cmEnd = chap.cm.filter(x => x.e === n);
    const sts = chap.st.filter(x => x.v === n), nts = notesFor(id).filter(g => g.items[g.items.length - 1].a === id); // a note shows once, after the last verse it covers
    let mk = Object.entries(S.trees || {}).filter(([k, x]) => k.startsWith(`${b}.${c}.`) && x.from === n).map(([k]) => `<span class="mk" role="button" tabindex="0" data-skip data-tree="${esc(k)}" title="NoteTree ${esc(treeLabel(k))}">NT</span>`).join('');
    if (L.xrefs === 'markers' && xrs.length) mk += `<span class="mk" role="button" tabindex="0" data-skip data-panel="${n}" title="Cross references" aria-label="Cross references">${MK_ICON.xref}</span>`;
    if (L.commentary === 'markers' && cmStart.length) mk += `<span class="mk" role="button" tabindex="0" data-skip data-panel="${n}" title="Commentary" aria-label="Commentary">${MK_ICON.book}</span>`;
    if (L.studies === 'markers' && sts.length) mk += `<span class="mk" role="button" tabindex="0" data-skip data-panel="${n}" title="Study">S</span>`;
    let ib = '';
    if (L.footnotes === 'inline' && fns.length) ib += fns.map((f, j) => `<div class="ib fn"><h4>${isBSB() ? 'Footnote' : 'BSB footnote'} ${String.fromCharCode(97 + fnLetter + j)} · ${esc(label(b, c, n))}</h4><span data-anchor="fn:${id}:${j}">${rich(f[1])}</span></div>`).join('');
    if (L.footnotes !== 'off') fnLetter += fns.length;
    if (L.xrefs === 'inline' && xrs.length) ib += useTSK() && chap.tsk[key]
      ? `<div class="ib xr tskx"><h4>Cross references · ${esc(label(b, c, n))}</h4>${chap.tsk[key].map(([ph, refs]) => `<p><b>${esc(ph || 'Whole verse')}</b> ${refs.map(r => `<a href="${hashOf(...tskFirst(r).split('.'))}">${esc(tskLabel(r))}</a>`).join('')}</p>`).join('')}</div>`
      : `<div class="ib xr"><h4>Cross references · ${esc(label(b, c, n))}</h4>${xrs.map(r => `<a href="${hashOf(...r.split('.'))}">${esc(anchorLabel(r))}</a>`).join('')}</div>`;
    if (L.commentary !== 'markers') ib += cmEnd.filter(x => cmShown(x.anchor)).map(x => `<section class="ib cm"><h4>Commentary · ${esc(label(b, x.r.replace('-', '–')))} · ${esc(x.src.short || x.src.name)}</h4><div class="cmtext" data-anchor="${x.anchor}">${rich(x.txt)}</div>${x.src.credit ? `<p class="hint">${esc(x.src.credit)}</p>` : ''}</section>`).join('');
    if (L.studies === 'inline') ib += sts.map(x => `<section class="ib st"><h4>Study · ${esc(x.d.title)} · ${esc(x.sec.heading)}</h4><div data-anchor="${x.anchor}">${rich(x.sec.body)}</div><button class="lnk" data-study="${x.s.id}">Open the full study</button></section>`).join('');
    if (L.compare === 'inline' && chap.tr?.[i]) ib += `<div class="ib trc"><h4>${esc(trName(compareId())?.abbr || '')} · ${esc(label(b, c, n))}</h4><span class="trt">${lord(chap.tr[i])}</span></div>`;
    ib += nts.filter(g => noteShown(g.g)).map(g => `<div class="ib mynote" style="--nc:var(--sw-${noteColor(g)})"><div data-anchor="nt:${g.g}">${noteBody(g)}</div></div>`).join('');
    const hd = chap.h[key], pstart = n > 1 && chap.p.includes(n) && !hd;
    const pre = (hd ? `<h3 class="shd">${esc(hd[0])}${hd[1] ? `<small>${rich(hd[1]).replace(/^<p>|<\/p>$/g, '')}</small>` : ''}</h3>` : '') + (pstart && !verseMode ? '<span class="pbr"></span>' : '');
    return pre + `<div class="vb" id="v${n}" data-v="${n}"><span class="v" data-anchor="${id}" data-v="${n}">${L.commentary !== 'markers' && cmStart.length ? `<span class="mk ckey" role="button" tabindex="0" data-skip data-cmkey="${esc(cmStart.map(x => x.anchor).join('|'))}" aria-pressed="${cmStart.some(x => cmShown(x.anchor))}" title="${cmStart.some(x => cmShown(x.anchor)) ? 'Hide' : 'Show'} the commentary on this verse" aria-label="Commentary on this verse">${KEY_ICON}</span>` : ''}<a class="vn" data-skip href="${hashOf(b, c, n)}" data-panel="${n}">${n}</a>${words}</span>${mk ? '&#8288;' + mk : ''}${verseMode ? '' : ' '}</div>${ib}`;
  }).join('');
  reader.innerHTML = head + `<div class="text">${html}</div>`;
  // footnote letters sit right after the phrase they annotate
  if (L.footnotes !== 'off') {
    let k = 0;
    chap.verses.forEach((toks, i) => {
      const n = i + 1, fns = chap.fn[`${c}:${n}`] || []; const el = reader.querySelector(`#v${n} .v`);
      fns.forEach(f => {
        const at = typeof f[0] === 'number' ? (isBSB() ? f[0] : -1) : plain(toks).indexOf(f[0]); // BSB notes: in another version, by phrase or at the verse end
        const btn = document.createElement('span'); btn.className = 'fm'; btn.setAttribute('role', 'button'); btn.tabIndex = 0; btn.dataset.skip = ''; btn.dataset.panel = n; btn.title = f[1];
        btn.textContent = String.fromCharCode(97 + k++);
        insertAt(el, at < 0 ? plainLen(el) : typeof f[0] === 'number' ? at : at + f[0].length, btn);
      });
    });
  }
  applyMarks();
  if (same) window.scrollTo(0, y0);
  else if (cur.v) { const el = $('#v' + cur.v); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1900); } }
  else window.scrollTo(0, 0);
  if (speech.on) highlightSpeaking();
  drawGroupNotes(); // study groups: other members' notes on this chapter (not awaited: they come from the site)
}
const prevOf = (b, c) => c > 1 ? { b, c: c - 1 } : BY[b].i > 0 ? { b: BOOKS[BY[b].i - 1].id, c: BOOKS[BY[b].i - 1].ch } : null;
const nextOf = (b, c) => c < BY[b].ch ? { b, c: c + 1 } : BY[b].i < 65 ? { b: BOOKS[BY[b].i + 1].id, c: 1 } : null;
const go = (b, c, v) => { const h = hashOf(b, c, v); if (location.hash === h) { cur = { b, c: +c, v: v ? +v : null }; render(); } else location.hash = h; };

/* ---------- books: other books, read and marked up like the Bible ----------
   A book is { id, title, author, kind: 'store' | 'epub' | 'pdf', toc: [chapter titles], ch: [[[tag, html], …], …] }
   (tags: p paragraph, h heading, q quotation, li list item, r Scripture proofs as plain text), plus for PDFs
   pg: the page each paragraph came from. Paragraph n of chapter c has the address bk:<id>:<c>:<n>, so
   highlights, notes, the pen and NoteTrees work on it as they do on verses. Books live on this device
   (IndexedDB); S.set.books lists them so the library and other devices know what you have. With a reader
   account, a compressed copy of each book's text is saved to the account, so the book opens on any device. */
const BOOKDB = (() => {
  let db; const open = () => db || (db = new Promise((res, rej) => {
    const r = indexedDB.open('notationbible-books', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('books'); r.result.createObjectStore('files'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); }); };
  return { get: (s, k) => tx(s, 'readonly', o => o.get(k)), put: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)), del: (s, k) => tx(s, 'readwrite', o => o.delete(k)) };
})();
const bkCache = new Map();
const myBooks = () => S.set.books || [];
const bookHash = (id, c, n) => `#book/${id}/${c}${n ? '/' + n : ''}`;
let BOOK_INDEX = null; // the free books in Load Resources (data/books/index.json)
const loadBookIndex = async () => BOOK_INDEX ??= await getJSON('data/books/index.json').catch(() => []) || [];
// a book's text, gzip-compressed and base64-encoded, for the account copy
async function bookPack(bk) {
  const gz = new Uint8Array(await new Response(new Blob([JSON.stringify(bk)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin = ''; for (let i = 0; i < gz.length; i += 0x8000) bin += String.fromCharCode.apply(null, gz.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function bookUnpack(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
const cloudable = x => x && x.kind !== 'store'; // free books come from this site; everything else is copied to the account
async function uploadBook(bk) {
  if (!ACCT?.reader || !cloudable(bk) || typeof CompressionStream === 'undefined') return false;
  const r = await api('books/' + encodeURIComponent(bk.id), 'PUT', { data: await bookPack(bk) });
  if (r.status === 401) { signedOutElsewhere(); return false; }
  if (!r.ok) { if (r.status === 413) toast(r.data.message || `${bk.title} is too large to save to your account. It stays on this device.`); return false; }
  const x = myBooks().find(b => b.id === bk.id);
  if (x && !x.cloud) { S.set.books = myBooks().map(b => b.id === bk.id ? { ...b, cloud: 1 } : b); save(); }
  return true;
}
async function fetchBookCopy(id) {
  if (!ACCT?.reader || typeof DecompressionStream === 'undefined') return null;
  const r = await api('books/' + encodeURIComponent(id));
  if (!r.ok || !r.data.data) return null;
  try { const bk = await bookUnpack(r.data.data); return bk && bk.id === id && Array.isArray(bk.ch) ? bk : null; } catch { return null; }
}
// after signing in: books opened on this device before the account knew about them are copied up
let booksSyncing = false;
async function syncBooks() {
  if (!ACCT?.reader || booksSyncing) return; booksSyncing = true;
  try {
    for (const x of myBooks().filter(b => cloudable(b) && !b.cloud)) {
      const bk = await BOOKDB.get('books', x.id).catch(() => null);
      if (bk) await uploadBook(bk);
    }
  } finally { booksSyncing = false; }
}
async function loadBook(id) {
  if (bkCache.has(id)) return bkCache.get(id);
  let bk = await BOOKDB.get('books', id).catch(() => null);
  if (!bk && cloudable(myBooks().find(x => x.id === id))) { // opened on another device: bring the account's copy here
    bk = await fetchBookCopy(id);
    if (bk) await BOOKDB.put('books', id, bk).catch(() => {});
  }
  if (!bk && (await loadBookIndex()).some(x => x.id === id)) { // a free book: fetch it once, keep it on this device
    bk = await getJSON(`data/books/${id}.json`).catch(() => null);
    if (bk) { bk.kind = 'store'; await BOOKDB.put('books', id, bk).catch(() => {}); }
  }
  if (bk) bkCache.set(id, bk);
  return bk;
}
async function addBook(bk) { // keep a book and list it in the library
  bkCache.set(bk.id, bk); await BOOKDB.put('books', bk.id, bk);
  const was = myBooks().find(x => x.id === bk.id);
  S.set.books = [...myBooks().filter(x => x.id !== bk.id), { id: bk.id, title: bk.title, author: bk.author || '', kind: bk.kind, n: bk.ch.length, t: Date.now(), ...(was?.cloud ? { cloud: 1 } : {}) }];
  save();
  if (cloudable(bk) && !was?.cloud) uploadBook(bk);
}
async function dropBook(id) {
  const x = myBooks().find(b => b.id === id);
  S.set.books = myBooks().filter(x => x.id !== id); save();
  if (ACCT?.reader && cloudable(x)) api('books/' + encodeURIComponent(id), 'DELETE');
  bkCache.delete(id); await BOOKDB.del('books', id).catch(() => {}); await BOOKDB.del('files', id).catch(() => {});
}
// Imported files are not trusted: their paragraphs keep only text and a few inline styles.
const KEEP = new Set(['EM', 'I', 'STRONG', 'B', 'SUP', 'SUB', 'BR', 'SMALL', 'U']);
function cleanInline(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const walk = n => [...n.childNodes].map(c => c.nodeType === 3 ? esc(c.data) : c.nodeType !== 1 ? '' : KEEP.has(c.tagName) ? (c.tagName === 'BR' ? '<br>' : `<${c.tagName.toLowerCase()}>${walk(c)}</${c.tagName.toLowerCase()}>`) : walk(c)).join('');
  return walk(t.content);
}
const bookPara = (tag, html, a, n) => {
  const body = tag === 'r' ? rich(html).replace(/^<p>|<\/p>$/g, '').replace(/\[(\d{1,2})\]/g, '<b class="pfn">$1</b>') : cleanInline(html).replace(/\[(\d{1,2})\]/g, '<sup class="pf">$1</sup>'); // proof markers
  const cls = { h: 'bkh', q: 'bkq', li: 'bkli', r: 'bkr' }[tag] || 'bkp';
  return `<div class="vb bkb" id="v${n}" data-v="${n}"><p class="${cls}"><span class="v" data-anchor="${a}" data-v="${n}">${body}</span></p></div>`;
};
async function renderBook() {
  const y0 = scrollY, same = sameSpot();
  const { bk: id, c } = cur, bk = await loadBook(id), L = S.set.layers;
  closePages();
  if (!bk) {
    $('#reflabel').innerHTML = '<span class="lfull">Book</span><span class="lshort" aria-hidden="true">Book</span>';
    reader.className = 'reader book';
    const listed = myBooks().find(x => x.id === id);
    reader.innerHTML = listed && ACCT?.reader
      ? `<div class="missing"><h3>${esc(listed.title)} couldn't be brought to this device</h3><p>It may not have finished saving to your account from the device you opened it on, or you're offline. Try again in a moment, or open the file again from <button class="linkbtn" data-mybooks>My books</button>.</p></div>`
      : `<div class="missing"><h3>This book isn't on this device</h3><p>${listed && ACCT?.api ? 'Sign in to bring your books from your other devices, or open' : 'Books you open live on the device you opened them on. Open'} it again from <button class="linkbtn" data-mybooks>My books</button>.</p></div>`;
    chap = null; return;
  }
  if (bk.kind === 'store' && !myBooks().some(x => x.id === id)) addBook(bk); // reading a free book adds it to My books
  const n = Math.min(Math.max(1, c), bk.ch.length), title = bk.toc[n - 1] || `Chapter ${n}`, paras = bk.ch[n - 1] || [];
  const shortT = bk.title.length > 28 ? bk.title.slice(0, 26) + '…' : bk.title;
  document.documentElement.classList.remove('bnmode');
  $('#reflabel').title = `${bk.title} · ${title}`;
  $('#reflabel').innerHTML = `<span class="lfull">${esc(shortT)} · ${esc(n)}</span><span class="lshort" aria-hidden="true">${esc(shortT.split(/[:,]/)[0])} · ${esc(n)}</span>`;
  setTitle();
  const pv = n > 1 ? n - 1 : 0, nx = n < bk.ch.length ? n + 1 : 0;
  $('#pprev').textContent = pv ? '← ' + (bk.toc[pv - 1] || `Chapter ${pv}`) : ''; $('#pprev').href = pv ? bookHash(id, pv) : '#';
  $('#pnext').textContent = nx ? (bk.toc[nx - 1] || `Chapter ${nx}`) + ' →' : ''; $('#pnext').href = nx ? bookHash(id, nx) : '#';
  const back = S.last && !S.last.startsWith('#book/') ? S.last : '#john-1';
  const head = `<header class="chead bkhead"><p class="bkof">${esc(bk.title)}${bk.author ? ` · ${esc(bk.author)}` : ''}</p><h1 class="cbook">${esc(title)}</h1>
    <p class="bkbar"><button class="btn" data-bktoc>Contents</button>${bk.kind === 'pdf' ? '<button class="btn" data-bkpages>Original pages</button>' : ''}<a class="btn" href="${esc(back)}">Back to the Bible</a></p></header>`;
  reader.className = 'reader book' + (S.set.nums ? '' : ' nonum');
  reader.style.setProperty('--size', S.set.size + 'px');
  document.documentElement.style.setProperty('--text', S.set.font === 'serif' ? 'var(--serif)' : 'var(--textsans)');
  const html = paras.map(([tag, h], i) => {
    const a = `bk:${id}:${n}:${i + 1}`;
    const nts = notesFor(a).filter(g => g.items[g.items.length - 1].a === a && noteShown(g.g));
    return bookPara(tag, h, a, i + 1) + nts.map(g => `<div class="ib mynote" style="--nc:var(--sw-${noteColor(g)})"><div data-anchor="nt:${g.g}">${noteBody(g)}</div></div>`).join('');
  }).join('');
  reader.innerHTML = head + `<div class="text">${html || '<p class="hint">This chapter has no text.</p>'}</div>`;
  // Read for me reads a book's paragraphs the way it reads verses
  chap = { book: bk, verses: paras.map(([, h]) => { const t = document.createElement('template'); t.innerHTML = h; return [t.content.textContent]; }) };
  applyMarks();
  if (same) window.scrollTo(0, y0);
  else if (cur.v) { const el = $('#v' + cur.v); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1900); } }
  else window.scrollTo(0, 0);
  if (speech.on) highlightSpeaking();
}
const goBook = (id, c, n) => { const h = bookHash(id, c, n); if (location.hash === h) { cur = { bk: id, c: +c, v: n ? +n : null }; render(); } else location.hash = h; };
async function openBookToc() {
  const bk = await loadBook(cur.bk); if (!bk) return;
  openSheet(bk.title, `${bk.author ? `<p class="hint" style="margin-top:0">${esc(bk.author)}</p>` : ''}<ol class="bktoc">${bk.toc.map((t, i) => `<li><a href="${bookHash(bk.id, i + 1)}"${i + 1 === cur.c ? ' aria-current="true"' : ''}>${esc(t || `Chapter ${i + 1}`)}</a></li>`).join('')}</ol>`);
}
async function openMyBooks() {
  const idx = await loadBookIndex(), mine = myBooks().slice().sort((a, b) => (b.t || 0) - (a.t || 0));
  const kind = k => k === 'pdf' ? 'PDF' : k === 'epub' ? 'ePub' : 'Free book';
  openSheet('My books', `<p class="hint" style="margin-top:0">Read, highlight and write notes in other books the same way as in the Bible.</p>
    <p class="bkimport"><label class="btn primary">Open a PDF or ePub<input type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" data-bkfile hidden></label><button class="btn" data-gutenberg>Import from Gutenberg</button>${idx.length ? '<button class="btn" data-store="books">Creeds &amp; confessions</button>' : ''}</p>
    ${mine.length ? `<ul class="store">${mine.map(x => `<li class="sitem"><div><b><a href="${bookHash(x.id, 1)}">${esc(x.title)}</a></b><span>${esc(x.author || '')}</span><small>${kind(x.kind)} · ${x.n} chapter${x.n === 1 ? '' : 's'}</small></div><button class="linkbtn" data-bkdrop="${esc(x.id)}">Remove</button></li>`).join('')}</ul>` : '<p class="hint">No books yet. Open a PDF or ePub from your device, or add a free book.</p>'}
    <p class="hint">${ACCT?.reader ? 'Your books are saved to your account with your highlights and notes, so they open on your other devices too. (A PDF\'s original pages stay on the device you opened it on.)' : ACCT?.api ? 'Sign in and your books follow you to your other devices, with your highlights and notes.' : 'Your files stay on this device.'}</p>`);
}
async function importBookFile(file) {
  if (!file) return;
  const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  toast(`Opening ${file.name}…`);
  try {
    const bk = isPdf ? await pdfToBook(file) : await epubToBook(file);
    if (!bk.ch.length || !bk.ch.some(c => c.length)) throw new Error('no readable text was found in it');
    await addBook(bk);
    if (isPdf) await BOOKDB.put('files', bk.id, file).catch(() => {});
    closeSheet(); goBook(bk.id, 1);
    toast(`${bk.title} is in My books.`);
  } catch (err) { console.error(err); toast(`Couldn't open ${file.name}: ${err.message || err}`); }
}

const strHash = s => (hashOf32(s) >>> 0).toString(36);
async function getFreeBook(id) {
  const x = (await loadBookIndex()).find(b => b.id === id); if (!x) return;
  toast(`Adding ${x.title}…`);
  const bk = await loadBook(id);
  if (!bk) return toast(`Couldn't download ${x.title}. Check your connection and try again.`);
  await addBook(bk); storeBooks('books');
  toast(`${x.title} is in My books.`, 'Read', () => { closeSheet(); goBook(id, 1); });
}
const BOOK_GROUPS = [['creeds', 'Creeds, confessions and catechisms']];
async function storeBooks(focus) {
  const box = $('#storebooks'); if (!box) return;
  const idx = await loadBookIndex(), mine = new Set(myBooks().map(b => b.id));
  if (!$('#storebooks')) return;
  const card = x => `<li class="sitem"><div><b>${esc(x.title)}</b><span>${esc([x.author, x.about].filter(Boolean).join(' · '))}</span><small>${[`${x.n} chapter${x.n === 1 ? '' : 's'}`, x.license || 'Public domain', x.bytes ? mb(x.bytes) : ''].filter(Boolean).map(esc).join(' · ')}</small></div>
    ${mine.has(x.id) ? `<span class="sgot"><span>In your library <a class="linkbtn" href="${bookHash(x.id, 1)}">Read</a></span><button class="btn sdrop" data-bkstoredrop="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">Remove</button></span>` : `<button class="btn primary sfree" data-bkget="${esc(x.id)}">Free</button>`}</li>`;
  box.innerHTML = `<h3 id="store-books">Books</h3><p class="hint">Read and mark up other books the same way as the Bible.</p><p class="bkimport"><button class="btn primary" data-gutenberg>Import from Gutenberg</button><label class="btn">Open a PDF or ePub<input type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" data-bkfile hidden></label></p>`
    + (idx.length ? BOOK_GROUPS.map(([g, t]) => { const xs = idx.filter(x => x.group === g); return xs.length ? `<h4 class="sgroup">${t}</h4><ul class="store">${xs.map(card).join('')}</ul>` : ''; }).join('') : '');
  if (focus === 'books') $('#store-books')?.scrollIntoView({ block: 'start' });
}

/* ePub: a zip of web pages. Unzipped here with the browser's own decompression (no library). */
async function unzip(buf) {
  const dv = new DataView(buf), td = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("it isn't a valid ePub file");
  const files = new Map(); let p = dv.getUint32(e + 16, true);
  for (let i = 0, n = dv.getUint16(e + 10, true); i < n && dv.getUint32(p, true) === 0x02014b50; i++) {
    const nlen = dv.getUint16(p + 28, true), name = td.decode(new Uint8Array(buf, p + 46, nlen));
    files.set(name, { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true) });
    p += 46 + nlen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  const read = async name => {
    const f = files.get(name) || files.get(decodeURIComponent(name)); if (!f) return null;
    const data = new Uint8Array(buf, f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true), f.size);
    if (f.method === 0) return td.decode(data);
    if (typeof DecompressionStream === 'undefined') throw new Error('this browser is too old to open ePubs');
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
  return { read };
}
const xml = (t, type = 'application/xml') => new DOMParser().parseFromString(t, type);
const joinPath = (dir, href) => { const out = []; for (const part of (dir + href).split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); } return out.join('/'); };
const BLOCKS = new Set(['P', 'LI', 'DD', 'DT', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'DIV', 'SECTION', 'ARTICLE', 'UL', 'OL', 'DL', 'TABLE', 'TBODY', 'TR', 'TD', 'TH', 'ASIDE', 'HEADER', 'FOOTER', 'MAIN', 'FIGURE', 'CENTER', 'NAV']);
function htmlParas(body) { // a chapter's web page, as paragraphs
  const out = [], up = s => s.toUpperCase();
  const walk = (el, quote) => {
    for (const c of el.children) {
      const t = up(c.localName || c.tagName);
      if (/pg-(header|footer|boilerplate)/i.test((c.getAttribute?.('id') || '') + ' ' + (c.getAttribute?.('class') || ''))) continue; // Project Gutenberg's notices
      if (/^H[1-6]$/.test(t)) { const h = c.textContent.trim(); if (h && !/project gutenberg/i.test(h)) out.push(['h', esc(h)]); continue; }
      if (t === 'BLOCKQUOTE') { walk(c, true); continue; }
      if (t === 'SCRIPT' || t === 'STYLE' || t === 'NAV') continue;
      const hasBlock = [...c.children].some(k => BLOCKS.has(up(k.localName || k.tagName)));
      if (hasBlock) { walk(c, quote); continue; }
      if (!BLOCKS.has(t) && t !== 'SPAN' && t !== 'A') continue;
      const inner = cleanInline(new XMLSerializer().serializeToString(c).replace(/^<[^>]+>|<\/[^>]+>$/g, ''));
      if (/project gutenberg|gutenberg\.org|gutenberg-tm|\*\*\* ?(start|end) of/i.test(inner)) continue;
      if (inner.replace(/<[^>]+>|&nbsp;|\s/g, '')) out.push([quote ? 'q' : t === 'LI' ? 'li' : 'p', inner.trim()]);
    }
  };
  if (body) walk(body, false);
  return out;
}
async function epubToBook(file) {
  const z = await unzip(await file.arrayBuffer());
  const cont = await z.read('META-INF/container.xml'); if (!cont) throw new Error("it isn't an ePub (no container)");
  const opfPath = xml(cont).querySelector('rootfile')?.getAttribute('full-path'); const opf = xml(await z.read(opfPath));
  const dir = opfPath.includes('/') ? opfPath.replace(/[^/]*$/, '') : '';
  const meta = tag => opf.getElementsByTagNameNS('*', tag)[0]?.textContent.trim() || '';
  const man = new Map([...opf.getElementsByTagNameNS('*', 'item')].map(i => [i.getAttribute('id'), { href: joinPath(dir, i.getAttribute('href') || ''), type: i.getAttribute('media-type') || '', props: i.getAttribute('properties') || '' }]));
  // chapter titles from the table of contents (ePub 3 nav page, or the ePub 2 NCX)
  const titles = new Map(), note = (href, t) => { const k = href.split('#')[0]; if (t && !titles.has(k)) titles.set(k, t.replace(/\s+/g, ' ').trim()); };
  const nav = [...man.values()].find(m => m.props.split(' ').includes('nav'));
  if (nav) { const d = xml(await z.read(nav.href) || '', 'text/html'), nd = nav.href.replace(/[^/]*$/, ''); d.querySelectorAll('nav a[href], a[href]').forEach(a => note(joinPath(nd, a.getAttribute('href')), a.textContent)); }
  const ncxId = opf.getElementsByTagNameNS('*', 'spine')[0]?.getAttribute('toc'), ncx = ncxId && man.get(ncxId);
  if (ncx && !titles.size) { const d = xml(await z.read(ncx.href) || '<x/>'), nd = ncx.href.replace(/[^/]*$/, ''); [...d.getElementsByTagNameNS('*', 'navPoint')].forEach(np => note(joinPath(nd, np.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('src') || ''), np.getElementsByTagNameNS('*', 'text')[0]?.textContent)); }
  const toc = [], ch = [];
  for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
    const m = man.get(ref.getAttribute('idref')); if (!m || !/html|xml/.test(m.type)) continue;
    const src = await z.read(m.href); if (!src) continue;
    let d = xml(src, 'application/xhtml+xml'); if (d.getElementsByTagName('parsererror').length) d = xml(src, 'text/html');
    const paras = htmlParas(d.body || d.getElementsByTagNameNS('*', 'body')[0]); if (!paras.length) continue;
    if (/license|^the full project gutenberg/i.test(titles.get(m.href) || '')) continue;
    const t = titles.get(m.href) || (paras[0][0] === 'h' ? paras[0][1].replace(/<[^>]+>/g, '') : '') || `Section ${ch.length + 1}`;
    toc.push(t); ch.push(paras);
  }
  const title = meta('title') || file.name.replace(/\.epub$/i, '');
  return { id: 'epub-' + strHash(title + meta('creator') + file.size), title, author: meta('creator'), kind: 'epub', toc, ch };
}

/* PDF: pdf.js (Mozilla, Apache 2.0) reads the text, which is rebuilt into paragraphs that flow like the
   Bible text; "Original pages" shows the pages themselves. Chapters come from the PDF's outline, or 10 pages each. */
const nbBase = () => window.NB_BASE || '';
let PDFJS = null;
async function pdfjs() {
  const url = f => new URL(nbBase() + 'vendor/pdfjs/' + f, location.href).href;
  PDFJS ??= import(url('pdf.module.js')).catch(() => { PDFJS = null; throw new Error("the PDF reader isn't available here"); });
  const lib = await PDFJS; lib.GlobalWorkerOptions.workerSrc = url('pdf.worker.module.js');
  return lib;
}
const openPdf = async data => (await pdfjs()).getDocument({ data, isEvalSupported: false, enableXfa: false }).promise; // files from anywhere: no code from inside a PDF ever runs
function pageLines(items) {
  const its = items.filter(i => i.str && i.str.trim() || i.hasEOL).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], h: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10, w: i.width }));
  its.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of its) {
    if (!it.s) continue;
    const L = lines.find(l => Math.abs(l.y - it.y) < Math.max(l.h, it.h) * .45);
    if (L) L.it.push(it), L.h = Math.max(L.h, it.h); else lines.push({ y: it.y, h: it.h, it: [it] });
  }
  return lines.map(l => {
    l.it.sort((a, b) => a.x - b.x); let t = '', end = null;
    for (const it of l.it) { if (end != null && it.x - end > l.h * .12 && !/\s$/.test(t) && !/^\s/.test(it.s)) t += ' '; t += it.s; end = it.x + it.w; }
    return { y: l.y, h: l.h, x0: l.it[0].x, x1: end, t: t.replace(/\s+/g, ' ').trim() };
  }).filter(l => l.t).sort((a, b) => b.y - a.y);
}
async function pdfToBook(file) {
  const doc = await openPdf(new Uint8Array(await file.arrayBuffer()));
  const info = (await doc.getMetadata().catch(() => null))?.info || {};
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    if (i % 25 === 0) toast(`Reading page ${i} of ${doc.numPages}…`);
    pages.push(pageLines((await (await doc.getPage(i)).getTextContent()).items));
  }
  // running heads, footers and page numbers repeat from page to page: leave them out
  const norm = t => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ');
  const seen = new Map(); for (const ls of pages) for (const l of [ls[0], ls[1], ls[ls.length - 2], ls[ls.length - 1]]) if (l) seen.set(norm(l.t), (seen.get(norm(l.t)) || 0) + 1);
  const junk = l => /^[\divxlc\-–\s.]+$/i.test(l.t) || l.t.length < 70 && pages.length >= 4 && (seen.get(norm(l.t)) || 0) >= pages.length * .4; // running heads are short
  const paras = []; let last = null;
  pages.forEach((ls, pi) => {
    ls = ls.filter((l, i) => !((i < 2 || i >= ls.length - 2) && junk(l)));
    if (!ls.length) return;
    const hs = ls.map(l => l.h).sort((a, b) => a - b), bodyH = hs[hs.length >> 1];
    const gaps = ls.slice(1).map((l, i) => ls[i].y - l.y).filter(g => g > 0).sort((a, b) => a - b), gap = gaps[gaps.length >> 1] || bodyH * 1.3;
    const left = Math.min(...ls.map(l => l.x0)), right = Math.max(...ls.map(l => l.x1));
    ls.forEach((l, i) => {
      const prev = ls[i - 1], head = l.h > bodyH * 1.25 && l.t.length < 90;
      const brk = !prev || head || prev.head || prev.y - l.y > gap * 1.45 || l.x0 > left + bodyH * .8 || prev.x1 < right - bodyH * 3 && /[.!?:"”’)]$/.test(prev.t);
      l.head = head;
      const contPage = !prev && last && last.tag === 'p' && !head && !/[.!?:"”’)]$/.test(last.t) && /^[a-z]/.test(l.t);
      if (brk && !contPage) { last = { tag: head ? 'h' : 'p', t: l.t, pg: pi + 1 }; paras.push(last); }
      else last.t = /[A-Za-z]-$/.test(last.t) && /^[a-z]/.test(l.t) ? last.t.slice(0, -1) + l.t : last.t + ' ' + l.t;
    });
  });
  // chapters: the outline's top level, else ten pages at a time
  let starts = [];
  const outline = await doc.getOutline().catch(() => null) || [];
  for (const o of outline) {
    try { const dest = typeof o.dest === 'string' ? await doc.getDestination(o.dest) : o.dest; if (dest) starts.push({ t: o.title, pg: await doc.getPageIndex(dest[0]) + 1 }); } catch {}
  }
  starts = starts.filter((s, i, a) => i === 0 || s.pg > a[i - 1].pg);
  if (starts.length < 2) { starts = []; for (let p = 1; p <= doc.numPages; p += 10) starts.push({ t: `Pages ${p}–${Math.min(p + 9, doc.numPages)}`, pg: p }); }
  else if (starts[0].pg > 1) starts.unshift({ t: 'Opening pages', pg: 1 });
  const toc = [], ch = [], pg = [], range = [];
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].pg - 1 : doc.numPages;
    const ps = paras.filter(p => p.pg >= s.pg && p.pg <= end);
    toc.push(s.t); ch.push(ps.map(p => [p.tag, esc(p.t)])); pg.push(ps.map(p => p.pg)); range.push([s.pg, end]);
  });
  const title = (info.Title || '').trim() || file.name.replace(/\.pdf$/i, '');
  return { id: 'pdf-' + strHash(file.name + file.size), title, author: (info.Author || '').trim(), kind: 'pdf', toc, ch, pg, range, pages: doc.numPages };
}
// Original pages: the PDF itself, page by page, for the chapter being read
let pagesEl = null;
function closePages() { if (pagesEl) { pagesEl.remove(); pagesEl = null; document.body.classList.remove('pagesopen'); } }
async function openPages() {
  const bk = await loadBook(cur.bk); if (!bk || bk.kind !== 'pdf') return;
  const file = await BOOKDB.get('files', bk.id).catch(() => null);
  if (!file) return toast('The original PDF is not on this device. Open the file again to see its pages.');
  const doc = await openPdf(new Uint8Array(await file.arrayBuffer()));
  const [from, to] = bk.range?.[cur.c - 1] || [1, doc.numPages];
  closePages();
  pagesEl = document.createElement('div'); pagesEl.className = 'pages'; pagesEl.setAttribute('role', 'dialog'); pagesEl.setAttribute('aria-label', 'Original pages');
  pagesEl.innerHTML = `<div class="pgbar"><b>${esc(bk.toc[cur.c - 1] || '')}</b><span>Pages ${from}–${to}</span><button class="btn" data-pgclose>Back to the text</button></div><div class="pglist">${Array.from({ length: to - from + 1 }, (_, i) => `<figure class="pg" data-pg="${from + i}"><canvas></canvas><figcaption>${from + i}</figcaption></figure>`).join('')}</div>`;
  document.body.append(pagesEl); document.body.classList.add('pagesopen');
  pagesEl.querySelector('[data-pgclose]').onclick = closePages;
  const draw = async fig => {
    if (fig.dataset.done) return; fig.dataset.done = 1;
    const page = await doc.getPage(+fig.dataset.pg), w = Math.min(900, pagesEl.clientWidth - 24), vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: w / vp1.width * (devicePixelRatio || 1) }), cv = fig.querySelector('canvas');
    cv.width = vp.width; cv.height = vp.height; cv.style.width = w + 'px';
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  };
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && draw(e.target)), { root: pagesEl, rootMargin: '600px' });
  pagesEl.querySelectorAll('.pg').forEach(f => io.observe(f));
}

/* Import from Gutenberg: on a site running the plugin, it searches Project Gutenberg's catalogue and
   fetches the ePub for the reader (browsers can't download from gutenberg.org themselves). */
const gtBase = () => window.NB_CONFIG?.gutenberg || '';
let gtT = 0;
function openGutenberg() {
  if (!gtBase()) return openSheet('Import from Gutenberg', `<p class="hint" style="margin-top:0">Project Gutenberg has over 70,000 free books. Download one as an <b>ePub</b> from ${'<a href="https://www.gutenberg.org" target="_blank" rel="noopener">gutenberg.org</a>'}, then open it here:</p>
    <p class="bkimport"><label class="btn primary">Open an ePub<input type="file" accept=".epub,application/epub+zip" data-bkfile hidden></label></p>
    <p class="hint">On notationbible.com you can search Gutenberg and import a book in one tap.</p>`, openMyBooks);
  openSheet('Import from Gutenberg', `<p class="hint" style="margin-top:0">Search Project Gutenberg's 70,000 free books by title or author. A book you import is yours to read and mark up like the Bible.</p>
    <p class="gtsearch"><input type="search" data-gtq placeholder="Title or author, e.g. Spurgeon" autocomplete="off" autofocus aria-label="Search Project Gutenberg"></p>
    <div id="gtres" aria-live="polite"></div>`, openMyBooks);
}
async function gtSearch(q) {
  const box = $('#gtres'); if (!box) return;
  if (q.trim().length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<p class="hint">Searching…</p>';
  try {
    const r = await fetch(gtBase() + 'search?q=' + encodeURIComponent(q.trim())), d = await r.json();
    if ($('[data-gtq]')?.value !== q) return; // a newer search is under way
    if (!r.ok) throw new Error(d.message || 'Search failed');
    const mine = new Set(myBooks().map(b => b.id));
    box.innerHTML = d.results.length ? `<ul class="store">${d.results.map(x => `<li class="sitem"><div><b>${esc(x.title)}</b><span>${esc(x.author || '')}</span>${x.subj ? `<small>${esc(x.subj)}</small>` : ''}</div>
      ${mine.has('pg-' + x.id) ? `<span class="sgot">In your library <a class="linkbtn" href="${bookHash('pg-' + x.id, 1)}">Read</a></span>` : `<button class="btn primary sfree" data-gtimp="${x.id}">Import</button>`}</li>`).join('')}</ul>${d.total > d.results.length ? `<p class="hint">${d.total} found; the first ${d.results.length} shown. Add a word to narrow it.</p>` : ''}`
      : '<p class="hint">Nothing found. Try fewer words, or the author\'s last name.</p>';
  } catch (err) { box.innerHTML = `<p class="hint">${esc(err.message || 'Search failed')}</p>`; }
}
async function gtImport(n, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Importing…'; }
  try {
    const r = await fetch(gtBase() + 'book/' + n);
    if (!r.ok) { let m = 'Gutenberg could not be reached'; try { m = (await r.json()).message || m; } catch {} throw new Error(m); }
    const bk = await epubToBook(new File([await r.blob()], `pg${n}.epub`, { type: 'application/epub+zip' }));
    if (!bk.ch.length) throw new Error('no readable text was found in it');
    bk.id = 'pg-' + n; bk.source = `Project Gutenberg eBook #${n}`;
    await addBook(bk);
    closeSheet(); goBook(bk.id, 1); toast(`${bk.title} is in My books.`);
  } catch (err) { toast(`Couldn't import that book: ${err.message || err}`); if (btn) { btn.disabled = false; btn.textContent = 'Import'; } }
}
document.addEventListener('input', e => { const q = e.target.closest('[data-gtq]'); if (q) { clearTimeout(gtT); gtT = setTimeout(() => gtSearch(q.value), 350); } });

/* ---------- feature menu ---------- */
const menu = $('#menu'), menuBtn = $('#menubtn');
const MI = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/></svg>',
  read: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  goto: '<svg viewBox="0 0 24 24"><path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/></svg>',
  study: '<svg viewBox="0 0 24 24"><path d="M3.5 5.5c3-1 6-1 8.5 1v13c-2.5-2-5.5-2-8.5-1zM20.5 5.5c-3-1-6-1-8.5 1v13c2.5-2 5.5-2 8.5-1z"/></svg>',
  saved: '<svg viewBox="0 0 24 24"><path d="M7 3.5h10v17l-5-3.6-5 3.6z"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4M8 13.5l2.2 2.2L16 12"/></svg>',
  tree: '<svg viewBox="0 0 24 24"><rect x="7.5" y="4" width="9" height="12" rx="1"/><path d="M3 8c2 0 3 1 4.5 2M21 8c-2 0-3 1-4.5 2M3 15c1.5 0 3-.5 4.5-1.5M21 15c-1.5 0-3-.5-4.5-1.5"/></svg>',
  store: '<svg viewBox="0 0 24 24"><path d="M4.5 8.5h15l-1.2 11h-12.6z"/><path d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5"/></svg>',
  listen: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="14.5" width="4" height="6" rx="1.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  books: '<svg viewBox="0 0 24 24"><path d="M5 4.5h3.5v15H5zM10 4.5h3.5v15H10zM15.2 5.3l3.3-.9 3.2 14.5-3.3.8z"/></svg>',
  devo: '<svg viewBox="0 0 24 24"><path d="M3.5 17.5h17M7 17.5a5 5 0 0 1 10 0M12 6.5V4M5.6 9.6 4 8M18.4 9.6 20 8"/></svg>',
  set: '<svg viewBox="0 0 24 24"><path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/></svg>',
};
// one Devotionals item in the menu; the sheet switches between the devotionals in the library
const myDevos = () => DEVOS().filter(d => (S.set.library || []).includes(d.id));
const lastDevo = () => myDevos().find(d => d.id === S.set.devoLast) || myDevos()[0];
// a menu row with a dropdown and a toggle: Commentary (which one), Studies (open one), Reading plans (which plan)
const ddRow = (k, name, on, select, sub = '') => `<div class="mi mdd" role="group"><span class="lab">${name}</span>${sub ? `<span class="sub">${sub}</span>` : ''}${select}<button class="mtog" role="switch" aria-checked="${on}" aria-label="${on ? 'Turn off' : 'Turn on'}" data-layer="${k}"><span class="sw" aria-hidden="true"></span></button></div>`;
const studySelect = () => studyIdx.length ? `<select class="cmsel" data-stsel aria-label="Open a study"><option value="">Open a study</option>${studyIdx.map(x => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}<option value="*">All studies</option></select>` : '';
const planSelect = () => { const id = (S.plan || S.set.planOff)?.id; return `<select class="cmsel" data-plsel aria-label="Reading plan">${id ? '' : '<option value="" selected>Choose</option>'}${PLANS.map(p => `<option value="${p.id}"${p.id === id ? ' selected' : ''}>${esc(p.short || p.name)}${S.plan && p.id === S.plan.id ? ` · day ${Math.max(1, dayIndex(S.plan.start) + 1)}` : ''}</option>`).join('')}</select>`; };
// the Show switches, in the order the reader asked for
const MENU_LAYERS = ['commentary', 'studies', 'notes', 'footnotes', 'xrefs', 'strongs', 'interlinear', 'compare'];
const planSub = () => { const P = S.plan && PLANS.find(p => p.id === S.plan.id); return P ? `${P.short || P.name} · day ${Math.max(1, dayIndex(S.plan.start) + 1)}` : S.set.planOff ? 'Paused' : 'Choose a plan'; };
function renderMenu() {
  const L = S.set.layers, n = groups().length;
  const sw = (k, on, name, sub) => `<button class="mi" role="menuitemcheckbox" aria-checked="${on}" data-layer="${k}"><span class="lab">${name}</span>${sub ? `<span class="sub">${sub}</span>` : ''}<span class="sw" aria-hidden="true"></span></button>`;
  menu.innerHTML = `${ACCT.api ? `<button class="mi" role="menuitem" id="acctbtn">${MI.user}<span class="lab">${ACCT.reader ? esc(ACCT.reader.name) : 'Sign in'}</span><span class="sub">${ACCT.reader ? syncLabel() : 'save notes to an account'}</span></button><hr>` : ''}<h4>Tools</h4>
    <button class="mi${speech.on ? ' live' : ''}" role="menuitem" id="playbtn">${MI.read}<span class="lab">${speech.on ? 'Stop reading' : 'Read for me'}</span></button>
    <button class="mi" role="menuitem" id="savedbtn">${MI.saved}<span class="lab">Highlights &amp; notes</span>${n ? `<span class="sub">${n}</span>` : ''}</button>
    ${myDevos().length ? `<button class="mi" role="menuitem" data-devo="${esc(lastDevo().id)}||">${MI.devo}<span class="lab">Devotionals</span><span class="sub">${esc(myDevos().map(d => d.short || d.name).join(' · '))}</span></button>` : ''}
    <button class="mi" role="menuitem" data-mybooks>${MI.books}<span class="lab">My books</span><span class="sub">${myBooks().length ? `${myBooks().length} book${myBooks().length === 1 ? '' : 's'}` : 'PDF, ePub &amp; free books'}</span></button>
    <button class="mi" role="menuitem" data-plopen>${MI.plan || MI.devo}<span class="lab">Reading plans</span><span class="sub">${planSub()}</span></button>
    <button class="mi" role="menuitem" id="treesbtn">${MI.tree}<span class="lab">NoteTrees</span>${Object.keys(S.trees || {}).length ? `<span class="sub">${Object.keys(S.trees).length}</span>` : ''}</button>
    ${ACCT.api ? `<button class="mi" role="menuitem" data-groups>${MI.user}<span class="lab">Study groups</span><span class="sub">${GRP.list?.length ? `${GRP.list.length} group${GRP.list.length === 1 ? '' : 's'}` : 'Study with others'}</span></button>` : ''}
    <button class="mi" role="menuitem" id="storebtn">${MI.store}<span class="lab">Load Resources</span><span class="sub">Bibles, commentaries, devotionals &amp; books</span></button>
    <hr><h4>Show</h4>
    ${MENU_LAYERS.map(k => LAYERS.find(l => l.k === k)).filter(Boolean).map(l => l.k === 'commentary' ? ddRow('commentary', 'Commentary', L.commentary !== 'off', myCms().length ? cmSelect() : '') : l.k === 'studies' ? ddRow('studies', 'Studies', L.studies !== 'off', studySelect()) : sw(l.k, L[l.k] !== 'off', l.name, L[l.k] !== 'off' && l.modes.length > 2 ? l.labels[L[l.k]] : '')).join('')}
    <hr><button class="mi" role="menuitem" id="setbtn">${MI.set}<span class="lab">Settings</span></button>`;
}
function openMenu() { renderMenu(); menu.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); menu.querySelector('.mi').focus(); }
function closeMenu(focus) { if (menu.hidden) return; menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); if (focus) menuBtn.focus(); }
function toggleLayer(k) {
  const L = S.set.layers;
  if (k === 'markup') S.set.markup = !S.set.markup;
  else if (k === 'bnaddr') S.set.addr = showBN() ? 'trad' : 'bn';
  else if (k === 'plan') { // off pauses the plan with its progress; on picks it up again (or asks for a plan)
    if (S.plan) { S.set.planOff = S.plan; S.plan = null; }
    else if (S.set.planOff) { S.plan = S.set.planOff; S.set.planOff = null; }
    else { closeMenu(); return openPlans(); }
  }
  else if (k === 'darkmode') { S.set.theme = isDark() ? 'light' : 'dark'; applyTheme(); }
  else { const l = LAYERS.find(x => x.k === k); if (L[k] === 'off') L[k] = k === 'commentary' || k === 'notes' ? 'inline' : S.lastOn[k] || l.modes[1]; else { S.lastOn[k] = L[k]; L[k] = 'off'; } if (k === 'notes') S.set.noteOv = {}; if (k === 'commentary') S.set.cmOv = {}; }
  save(); render(); renderMenu();
  const el = menu.querySelector(`[data-layer="${k}"]`); el && el.focus();
}
menu.addEventListener('keydown', e => {
  const items = $$('.mi, .seg button', menu), i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { e.stopPropagation(); closeMenu(true); }
});

// While a selection takes in English words, paint it on the English row only (not the Greek/Hebrew rows under each word).
document.addEventListener('selectionchange', () => {
  const sel = getSelection(), r = sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0) : null;
  reader.classList.toggle('selw', !!r && [...reader.querySelectorAll('.il .w')].some(w => r.intersectsNode(w)));
});
/* ---------- sheet ---------- */
const sheet = $('#sheet'), scrim = $('#scrim'); let backFn = null;
function openSheet(title, html, back) {
  closeSearch();
  sheet.classList.remove('picker');
  $('#sheettitle').textContent = title; $('#sheetbody').innerHTML = html; $('#sheetbody').scrollTop = 0;
  backFn = back || null; $('#sheetback').hidden = !back;
  sheet.hidden = scrim.hidden = false; applyMarks();
  setTimeout(() => { if (!sheet.contains(document.activeElement) || document.activeElement === sheet) (sheet.querySelector('[autofocus]') || $('#sheetclose')).focus(); }, 30);
}
function closeSheet() { sheet.hidden = scrim.hidden = true; stopDictation(); }
$('#sheetclose').onclick = closeSheet; scrim.onclick = closeSheet; $('#sheetback').onclick = () => backFn && backFn();
let toastT; function toast(msg, action, fn) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('act', !!action);
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { t.classList.remove('on'); fn(); }; t.append(' ', b); }
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), action ? 6000 : 2600);
}

/* ---------- picker ---------- */
// Address picker: three wheels, Book · Chapter · Verse, that spin and snap to the middle row.
const WROW = 44;
function openPicker() {
  const sel = { b: cur.b, c: cur.c || 1, v: cur.v || 1 };
  const chN = b => BY[b].ch, vN = (b, c) => +(M.books[b]?.[c]) || (b === chap?.b && c === chap?.c ? chap.verses.length : 0) || 50;
  const col = (w, label) => `<div class="wwrap"><div class="wlab">${label}</div><div class="wcol" data-w="${w}" role="listbox" tabindex="0" aria-label="${label}"></div><div class="wband"></div></div>`;
  openSheet('Go to', `<div class="wheels">${col('b', 'Book')}${col('c', 'Chapter')}${col('v', 'Verse')}</div>
    <div class="wbtns"><button class="btn" id="wcancel">Cancel</button><button class="btn primary" id="wgo">Go</button></div>`);
  sheet.classList.add('picker');
  const C = { b: $('[data-w="b"]', sheet), c: $('[data-w="c"]', sheet), v: $('[data-w="v"]', sheet) };
  const items = { b: BOOKS.map(x => x.id) };
  const idxOf = w => w === 'b' ? items.b.indexOf(sel.b) : sel[w] - 1;
  const fill = (w, labels) => {
    C[w].innerHTML = `<div class="wpad"></div>${labels.map((t, i) => `<div class="wi" role="option" data-i="${i}">${esc(t)}</div>`).join('')}<div class="wpad"></div>`;
    C[w]._n = labels.length; C[w].scrollTop = idxOf(w) * WROW; mark(w);
  };
  const mark = w => { const i = idxOf(w); C[w].querySelectorAll('.wi').forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-selected', String(k === i)); }); };
  const fillC = () => { sel.c = Math.min(sel.c, chN(sel.b)); fill('c', Array.from({ length: chN(sel.b) }, (_, i) => i + 1)); };
  const fillV = () => { const n = vN(sel.b, sel.c); sel.v = Math.min(sel.v, n); fill('v', Array.from({ length: n }, (_, i) => i + 1)); };
  const label = () => { $('#sheettitle').textContent = `${BY[sel.b].name} ${sel.c}:${sel.v}`; };
  const setIdx = (w, i) => {
    i = Math.max(0, Math.min(C[w]._n - 1, i));
    if (i === idxOf(w)) return mark(w);
    if (w === 'b') { sel.b = items.b[i]; mark('b'); fillC(); fillV(); }
    else if (w === 'c') { sel.c = i + 1; mark('c'); fillV(); }
    else { sel.v = i + 1; mark('v'); }
    label();
  };
  for (const w of ['b', 'c', 'v']) {
    const el = C[w]; let t;
    el.addEventListener('scroll', () => {
      const i = Math.round(el.scrollTop / WROW);
      el.querySelectorAll('.wi').forEach((x, k) => x.classList.toggle('near', k === i));
      clearTimeout(t); t = setTimeout(() => setIdx(w, i), 110);
    }, { passive: true });
    el.addEventListener('click', e => { const it = e.target.closest('.wi'); if (it) el.scrollTo({ top: +it.dataset.i * WROW, behavior: 'smooth' }); });
    el.addEventListener('keydown', e => {
      const i = Math.round(el.scrollTop / WROW), step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
      let to = step != null ? i + step : e.key === 'Home' ? 0 : e.key === 'End' ? el._n - 1 : null;
      if (to == null && w === 'b' && /^[1-3a-z]$/i.test(e.key)) { // type a letter or number to jump to a book
        const k = e.key.toLowerCase(), list = BOOKS.map(x => x.name.toLowerCase());
        to = list.findIndex((n, j) => j > i && n.startsWith(k)); if (to < 0) to = list.findIndex(n => n.startsWith(k)); if (to < 0) to = null;
      }
      if (e.key === 'Enter') { e.preventDefault(); return $('#wgo').click(); }
      if (to == null) return;
      e.preventDefault(); to = Math.max(0, Math.min(el._n - 1, to)); el.scrollTop = to * WROW; setIdx(w, to);
    });
  }
  fill('b', BOOKS.map(x => x.name)); fillC(); fillV(); label();
  $('#wcancel').onclick = closeSheet;
  $('#wgo').onclick = () => { closeSheet(); go(sel.b, sel.c, sel.v > 1 ? sel.v : null); };
  setTimeout(() => C.b.focus({ preventScroll: true }), 50);
}
function openChapters(b) {
  const have = M.books[b] || {};
  openSheet(BY[b].name, `<p class="big3">${esc(BY[b].name)}</p><div class="chs">${Array.from({ length: BY[b].ch }, (_, i) => i + 1).map(c => `<button data-ch="${c}" data-b="${b}" class="${have[c] ? 'has' : ''} ${b === cur.b && c === cur.c ? 'cur' : ''}">${c}</button>`).join('')}</div>${Object.keys(have).length < BY[b].ch ? '<p class="hint">Bold chapters have text in this data set.</p>' : ''}`, () => openPicker(BY[b].t));
}

/* ---------- verse panel: every layer for one verse ---------- */
// The reader's commentaries: the ones in their library that this site has; one is shown at a time.
const myCms = () => (M.layers.commentary || []).filter(c => (S.set.library || ['jfb']).includes(c.id));
const activeCm = () => { const l = myCms(); return l.find(c => c.id === S.set.cmActive) || l[0] || null; };
const cmSelect = (cls = '') => { const l = myCms(), a = activeCm(); return l.length ? `<select class="cmsel ${cls}" data-cmsel aria-label="Commentary">${l.map(c => `<option value="${esc(c.id)}"${c.id === a?.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''; };
const LONG = 2400;
const cmBody = (b, x) => `<p class="cmhd">${esc(x.src.name)} · ${esc(label(b, x.r.replace('-', '–')))}</p><div class="prose cmtext${x.txt.length > LONG ? ' long' : ''}" data-anchor="${x.anchor}">${rich(x.txt)}</div>${x.txt.length > LONG ? '<button class="btn more" data-more>Read all</button>' : ''}${x.src.credit ? `<p class="hint">${esc(x.src.credit)}</p>` : ''}`;
function commentaryBlock(b, n, cms) {
  const a = activeCm(); if (!a) return '';
  const here = cms.filter(x => x.src.id === a.id);
  return `<h3 class="cmrow">Commentary ${cmSelect()}</h3>${here.length ? here.map(x => cmBody(b, x)).join('') : `<p class="hint">${esc(a.name)} has no comment on this verse${a.books.includes(b) ? '' : ` or on ${esc(BY[b].name)}`}.</p>`}
    <p class="hint"><button class="linkbtn" data-store="commentary">More commentaries in Resources</button></p>`;
}
async function versePanel(n) {
  if (!chap?.verses) return;
  await lexReady();
  const ilv = (await ilFor(chap.b, chap.c))?.[n - 1] || []; let wi = 0;
  const { b, c } = chap, id = `${b}.${c}.${n}`, key = `${c}:${n}`, toks = chap.verses[n - 1];
  const tagged = toks.filter(t => typeof t !== 'string');
  const fns = chap.fn[key] || [], xrs = xrefsOf(chap, key), tsk = useTSK() ? chap.tsk[key] || [] : [];
  const cms = chap.cm.filter(x => x.s <= n && x.e >= n), sts = chap.st.filter(x => x.v === n), nts = notesFor(id);
  let h = `<div class="row"><button class="btn" data-read="${n}">${ICON.play}Read from here</button><button class="btn" data-copy="${n}">Copy</button><button class="btn" data-newnote="${n}">${ICON.note}Note</button><button class="btn rec" data-voicenote="${n}">${ICON.mic}Dictate note</button>${canEditTrees() ? `<button class="btn" data-ntopen="${n}">${MI.tree}NoteTree</button>` : ''}${treeHas(b, c, n).map(([k]) => `<button class="btn" data-tree="${esc(k)}">${MI.tree}${canEditTrees() ? 'Open' : 'View'} NoteTree ${esc(treeLabel(k).split(' ').pop())}</button>`).join('')}</div>
  <p class="quote" style="margin-top:16px">${lord(plain(toks))}</p>
  ${showBN() ? `<p class="bnrow"><span class="trad">${esc(tradLabel(b, c, n))}</span><span class="bn" title="Bible Number: book, chapter, verse">${bnOf(b, c, n)}</span><button class="linkbtn" data-copybn="${bnOf(b, c, n)}">Copy number</button><a class="linkbtn" href="${BN_SPEC}" target="_blank" rel="noopener">What is this?</a></p>` : ''}`;
  if (tagged.length) h += `<h3>Words · Strong's concordance</h3><div class="words">${tagged.map(t => { const x = LEX[nums(t)[0]] || [], w = ilv[wi++] || []; return `<button data-s="${esc(t[1])}"><span class="en">${lord(t[0])}</span><span class="og ${t[1][0] === 'H' ? 'he' : 'gr'}">${esc(w[0] || t[2] || x[0] || '')}</span><span class="gl">${esc(t[1])} · ${esc(w[1] || x[1] || '')}${w[2] ? ' · ' + esc(w[2]) : ''} · ${esc(x[2] || '')}</span></button>`; }).join('')}</div>`;
  if (fns.length) h += `<h3>${isBSB() ? 'Footnotes' : 'BSB footnotes'}</h3>${fns.map((f, j) => `<div class="prose"><b>${esc(f[2] ?? f[0])}:</b> <span data-anchor="fn:${id}:${j}">${rich(f[1])}</span></div>`).join('')}`;
  if (tsk.length) h += `<h3>Cross references · Treasury of Scripture Knowledge</h3><div class="tsk">${tsk.map(([ph, refs]) => `<div class="tskg"><b>${esc(ph || 'Whole verse')}</b><span>${refs.map(r => `<a href="${hashOf(...tskFirst(r).split('.'))}">${esc(tskLabel(r))}</a>`).join('')}</span></div>`).join('')}</div><p class="hint">${TSK_CREDIT}</p>`;
  else if (xrs.length) h += `<h3>Cross references</h3><ul class="list">${xrs.map(r => `<li><a href="${hashOf(...r.split('.'))}"><b>${esc(anchorLabel(r))}</b><span class="xprev" data-ref="${r}"></span></a></li>`).join('')}</ul>`;
  if (myCms().length) h += commentaryBlock(b, n, cms);
  if (haveTTB()) { const eps = ttbFor(b, c, n); if (eps.length) h += `<h3>Listen · Dr. J. Vernon McGee</h3><div class="chips">${eps.map(ttbChip).join('')}</div>`; }
  if (sts.length) h += sts.map(x => `<h3>Study · ${esc(x.d.title)}</h3><div class="prose"><b>${esc(x.sec.heading)}</b><div data-anchor="${x.anchor}">${rich(x.sec.body)}</div></div><button class="btn" data-study="${x.s.id}">Open the full study</button>`).join('');
  h += `<div id="vpx" data-b="${b}" data-c="${c}" data-v="${n}"></div>`;
  if (nts.length) h += `<h3>My notes</h3>${nts.map(g => `<div class="ib mynote" style="margin-left:0;--nc:var(--sw-${noteColor(g)})"><div data-anchor="nt:${g.g}">${noteBody(g)}</div></div>`).join('')}`;
  openSheet(label(b, c, n), h);
  versePanelExtras(b, c, n, plain(toks));
  // fill cross-reference previews when that text is available
  $$('.xprev').forEach(async el => { const [rb, rc, rv] = el.dataset.ref.split('.'); const d = await getBook(rb); const v = d?.chapters?.[rc]?.[rv - 1]; el.textContent = v ? plain(v) : 'Not in this data set yet'; });
}

/* ---------- lexicon + concordance ---------- */
let lexToken = 0, searchToken = 0;
async function lexPanel(s, back) {
  await lexReady();
  const list = s.split(' ');
  if (list.length > 1) { openSheet('Strong\'s numbers', `<div class="words">${list.map(n => { const x = LEX[n] || []; return `<button data-s="${n}"><span class="en">${esc(x[2] || n)}</span><span class="og ${n[0] === 'H' ? 'he' : 'gr'}">${esc(x[0] || '')}</span><span class="gl">${n} · ${esc(x[1] || '')}</span></button>`; }).join('')}</div>`, back); return; }
  const n = list[0], x = LEX[n];
  const occ = [], tally = {}, SHOW = 400;
  openSheet(n, '<p class="hint">Gathering every occurrence across the Bible…</p>', back);
  const token = ++lexToken;
  // Old Testament numbers (H) only occur in the OT and New Testament numbers (G) only in the NT
  for (const bk of Object.keys(M.books).filter(bk => (BY[bk].t === 'ot') === (n[0] === 'H'))) {
    const d = await getBook(bk); if (!d) continue;
    if (token !== lexToken) return; // another word was opened meanwhile
    for (const [c, vs] of Object.entries(d.chapters)) vs.forEach((toks, i) => {
      if (!toks.some(t => typeof t !== 'string' && nums(t).includes(n))) return;
      toks.forEach(t => { if (typeof t !== 'string' && nums(t).includes(n)) { const w = t[0].toLowerCase(); tally[w] = (tally[w] || 0) + 1; } });
      occ.push({ b: bk, c, v: i + 1, toks });
    });
  }
  if (token !== lexToken) return;
  const lang = n[0] === 'H' ? 'he' : 'gr';
  const h = x ? `<div class="lexhead"><span class="og ${lang}">${esc(x[0])}</span><span class="tl">${esc(x[1])}</span><span class="snl">${n}</span></div>
    <p class="gloss">${esc(x[2])}</p><div class="prose" data-anchor="lx:${n}">${rich(x[3])}</div><p class="hint">${esc(M.layers.lexicon?.source || '')}</p>` : `<p class="empty">No lexicon entry for ${esc(n)} in this data set.</p>`;
  openSheet(n, h + `<h3>Translated in the ${esc(ver().abbr)} as</h3><div class="tally">${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([w, k]) => `<span>${esc(w)}<b>${k}</b></span>`).join('')}</div>
    <h3>Concordance · ${occ.length} verse${occ.length === 1 ? '' : 's'}${M.sample ? ' in the preview chapters' : ''}${occ.length > SHOW ? ` · first ${SHOW} shown` : ''}</h3>
    <ul class="list">${occ.slice(0, SHOW).map(o => `<li><a href="${hashOf(o.b, o.c, o.v)}"><b>${esc(label(o.b, o.c, o.v))}</b><span>${o.toks.map(t => typeof t === 'string' ? esc(t) : nums(t).includes(n) ? `<mark>${lord(t[0])}</mark>` : lord(t[0])).join('')}</span></a></li>`).join('')}</ul>`, back);
}

/* ---------- search ---------- */
// Search: the header's search icon opens out into a floating field; results grow in a window under it.
let fsearch = null;
function openSearch(q = '') {
  if (!sheet.hidden) closeSheet();
  closeMenu?.();
  if (!fsearch) {
    fsearch = document.createElement('div'); fsearch.className = 'fsearch'; fsearch.id = 'fsearch'; fsearch.setAttribute('role', 'search'); fsearch.hidden = true;
    fsearch.innerHTML = `<div class="field fsf"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="q" type="search" aria-label="Search" placeholder="Words, a reference, or a Strong's number" autocomplete="off" enterkeyhint="search"><button class="ico" id="qmic" aria-label="Search by voice">${ICON.mic}</button><button class="ico" id="qclose" aria-label="Close search">${ICON.x}</button></div>
      <div class="fsres" id="qres" aria-live="polite"></div>`;
    document.body.append(fsearch);
    const inp = $('#q', fsearch); let t;
    inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => runSearch(inp.value), 180); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return closeSearch(); }
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); const first = $('#qres .goto, #qres .list a', fsearch); if (first && inp.value.trim()) first.click(); else runSearch(inp.value); }
    });
    $('#qmic', fsearch).onclick = () => dictate(txt => { inp.value = txt; runSearch(txt); }, $('#qmic', fsearch));
    $('#qclose', fsearch).onclick = () => closeSearch();
    fsearch.addEventListener('click', e => {
      if (e.target.closest('#qres a[href^="#"]')) setTimeout(closeSearch, 0);
      const lx = e.target.closest('[data-lexq]'); if (lx) { const v = $('#q', fsearch).value; closeSearch(); lexPanel(lx.dataset.lexq, () => openSearch(v)); }
    });
  }
  placeSearch();
  const inp = $('#q', fsearch), wasOpen = !fsearch.hidden;
  fsearch.hidden = false; $('#hsearch').setAttribute('aria-expanded', 'true');
  if (!wasOpen) { fsearch.classList.remove('opening'); void fsearch.offsetWidth; fsearch.classList.add('opening'); }
  if (q || !inp.value) { inp.value = q; runSearch(q); }
  inp.focus(); inp.select();
}
function placeSearch() {
  if (!fsearch) return;
  const r = $('#hsearch').getBoundingClientRect(), vw = document.documentElement.clientWidth;
  const narrow = vw < 641, top = Math.max(4, r.top + r.height / 2 - 24);
  const right = narrow ? 8 : Math.max(8, vw - r.right);
  fsearch.style.top = top + 'px'; fsearch.style.right = right + 'px';
  fsearch.style.width = Math.min(560, vw - right - 8) + 'px';
  fsearch.style.setProperty('--from', Math.max(0, Math.min(560, vw - right - 8) - (narrow ? vw - 8 - r.left : r.width)) + 'px');
  $('#qres', fsearch).style.maxHeight = `calc(100dvh - ${top + 64}px)`;
}
function closeSearch() {
  if (!fsearch || fsearch.hidden) return;
  fsearch.hidden = true; $('#hsearch').setAttribute('aria-expanded', 'false'); searchToken++;
  if (document.activeElement === document.body || fsearch.contains(document.activeElement)) $('#hsearch').focus({ preventScroll: true });
}
window.addEventListener('resize', () => { if (fsearch && !fsearch.hidden) placeSearch(); });
document.addEventListener('pointerdown', e => { if (fsearch && !fsearch.hidden && !fsearch.contains(e.target) && !e.target.closest('#hsearch')) closeSearch(); });
async function runSearch(q) {
  const out = $('#qres'); if (!out) return; q = q.trim();
  if (!q) { out.innerHTML = '<p class="hint fshint">Try <b>light</b>, <b>"grace and truth"</b>, <b>jn 1:14</b> or <b>G3056</b>.</p>'; return; }
  if (/^[GH]\d{1,4}$/i.test(q)) { out.innerHTML = `<button class="goto" data-lexq="${esc(q.toUpperCase())}">Look up ${esc(q.toUpperCase())} in the lexicon<span>→</span></button>`; return; }
  const ref = parseRef(q);
  let h = ref ? `<a class="goto" href="${hashOf(ref.b, ref.c, ref.v)}">Go to ${esc(label(ref.b, ref.c, ref.v))} <small class="bn">${esc(showBN() ? tradLabel(ref.b, ref.c, ref.v) : bnOf(ref.b, ref.c, ref.v))}</small><span>→</span></a>` : '';
  const phrase = q.match(/^"(.+)"$/)?.[1]?.toLowerCase();
  const words = phrase ? [phrase] : q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  const hits = [], token = ++searchToken;
  out.innerHTML = h + '<p class="hint">Searching all 66 books…</p>';
  for (const bk of Object.keys(M.books)) {
    const d = await getBook(bk); if (!d) continue;
    if (token !== searchToken) return; // the query changed while books were loading
    for (const [c, vs] of Object.entries(d.chapters)) vs.forEach((toks, i) => { const p = plain(toks), l = p.toLowerCase(); if (words.length && words.every(w => l.includes(w))) hits.push({ b: bk, c, v: i + 1, p }); });
  }
  if (token !== searchToken) return;
  const extra = await searchResources(q);
  if (token !== searchToken) return;
  h += extra;
  const re = words.length ? new RegExp('(' + words.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi') : null;
  h += `<p class="hint">${hits.length} verse${hits.length === 1 ? '' : 's'}${M.sample ? ' in the preview chapters' : ''}</p><ul class="list">${hits.slice(0, 300).map(x => `<li><a href="${hashOf(x.b, x.c, x.v)}"><b>${esc(label(x.b, x.c, x.v))}</b><span>${re ? esc(x.p).replace(re, '<mark>$1</mark>') : esc(x.p)}</span></a></li>`).join('')}</ul>`;
  if (!hits.length && !ref) h += `<p class="empty"><b>No matches in the Bible</b>Check spelling, or search fewer words.</p>`;
  out.innerHTML = h + (words.length ? '<div id="qmore"><p class="hint">Searching your books, devotionals and commentary…</p></div>' : '');
  if (words.length) searchMore(words, re, token);
}

/* Search everything: after the Bible, the reader's own books, their devotionals, and the commentary they
   have chosen on the book they are reading (one book at a time keeps it quick). */
const plainOf = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/[*_=#>`\[\]]/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function snippet(text, words, re) {
  const l = text.toLowerCase(), i = Math.max(0, l.indexOf(words[0]));
  const from = Math.max(0, i - 70), cut = text.slice(from, from + 200);
  return (from ? '…' : '') + esc(cut).replace(re, '<mark>$1</mark>') + (from + 200 < text.length ? '…' : '');
}
async function searchMore(words, re, token) {
  const has = t => { const l = t.toLowerCase(); return words.every(w => l.includes(w)); };
  const parts = [];
  // your books
  const bh = [];
  for (const x of myBooks()) {
    const bk = await loadBook(x.id).catch(() => null); if (token !== searchToken) return; if (!bk) continue;
    bk.ch.forEach((paras, ci) => paras.forEach(([, html], pi) => { if (bh.length < 60) { const t = plainOf(html); if (has(t)) bh.push({ bk, c: ci + 1, n: pi + 1, t }); } }));
  }
  if (bh.length) parts.push(`<h3>In your books</h3><ul class="list">${bh.slice(0, 40).map(x => `<li><a href="${bookHash(x.bk.id, x.c, x.n)}"><b>${esc(x.bk.title)} · ${esc(x.bk.toc[x.c - 1] || 'Chapter ' + x.c)}</b><span>${snippet(x.t, words, re)}</span></a></li>`).join('')}</ul>`);
  // devotionals
  const dh = [];
  for (const dv of myDevos()) {
    const d = await getJSON(`data/devotional/${dv.id}.json`); if (token !== searchToken) return; if (!d) continue;
    for (const [day, slots] of Object.entries(d)) for (const [slot, r] of Object.entries(slots || {})) { if (dh.length >= 40 || !r) continue; const t = plainOf(`${r.title || ''} ${r.text || ''}`); if (has(t)) dh.push({ dv, day, slot, title: r.title || '', t }); }
  }
  if (dh.length) parts.push(`<h3>In your devotionals</h3><ul class="list">${dh.map(x => `<li><button data-devo="${esc(x.dv.id)}|${esc(x.day)}|${esc(x.slot)}"><b>${esc(x.dv.short || x.dv.name)} · ${esc(dayName(x.day))}${(x.dv.slots || ['m', 'e']).length > 1 ? ' ' + (SLOT[x.slot] || '').toLowerCase() : ''}</b><span>${snippet(x.t, words, re)}</span></button></li>`).join('')}</ul>`);
  // commentary on the book being read
  const src = activeCm(), b = cur.b && BY[cur.b] ? cur.b : null;
  if (src && b && src.books?.includes(b)) {
    let data = {};
    if (src.url && src.split === 'chapter') { const all = await Promise.all(Array.from({ length: BY[b].ch }, (_, i) => getJSON(`${src.url}/${b}/${i + 1}.json`))); all.forEach(d => Object.assign(data, d || {})); }
    else data = (src.url ? await getJSON(`${src.url}/${b}.json`) : await bookData(`commentary/${src.id}`, b)) || {};
    if (token !== searchToken) return;
    const ch = Object.entries(data).filter(([, t]) => has(plainOf(t))).slice(0, 40);
    if (ch.length) parts.push(`<h3>In ${esc(src.short || src.name)} on ${esc(BY[b].name)}</h3><ul class="list">${ch.map(([r, t]) => { const [c, v] = r.split(':'); return `<li><a href="${hashOf(b, c, parseInt(v))}"><b>${esc(label(b, c, v.replace('-', '–')))}</b><span>${snippet(plainOf(t), words, re)}</span></a></li>`; }).join('')}</ul>`);
  }
  const box = $('#qmore'); if (!box || token !== searchToken) return;
  box.innerHTML = parts.join('') || '<p class="hint">Nothing in your books, devotionals or commentary.</p>';
}

async function searchResources(q) {
  const ql = q.replace(/"/g, '').trim().toLowerCase(); if (ql.length < 3) return '';
  let h = '';
  if (M.layers.topics) {
    const idx = await loadTopics(), hits = Object.values(idx).filter(t => t[1].toLowerCase().includes(ql)).sort((a, b) => (a[1].toLowerCase().startsWith(ql) ? 0 : 1) - (b[1].toLowerCase().startsWith(ql) ? 0 : 1) || b[3] - a[3]).slice(0, 8);
    if (hits.length) h += `<h3>Topics</h3><div class="chips">${hits.map(t => `<button class="chip" data-topic="${esc(t[0])}">${esc(t[1])}<small>${t[2] === 'nave' ? 'Nave' : 'Torrey'}</small></button>`).join('')}</div>`;
  }
  if (M.layers.dictionary) {
    const { d, lower } = await loadDict();
    const keys = Object.keys(lower).filter(x => x === ql || x.startsWith(ql + ' ') || x.startsWith(ql + ',') || (x.startsWith(ql) && x.length < ql.length + 3))
      .sort((a, b) => (a === ql ? -1 : b === ql ? 1 : a.length - b.length)).slice(0, 4).map(x => lower[x]);
    if (keys.length) h += `<h3>Easton's Bible Dictionary</h3>${keys.map((k, i) => `<details class="dict"${i ? '' : ' open'}><summary>${esc(k)}</summary><div class="prose">${d[k].map(rich).join('')}</div></details>`).join('')}`;
  }
  return h ? h + '<h3>Verses</h3>' : '';
}

/* ---------- studies ---------- */
function openStudies() {
  openSheet('Studies', studyIdx.length ? `<ul class="list">${studyIdx.map(s => `<li><button data-study="${s.id}"><b>${esc(s.title)}</b><span>${esc(s.summary)}</span><span class="meta">${s.refs.map(anchorLabel).join(' · ')}</span></button></li>`).join('')}</ul>` : '<p class="empty">No studies in this data set.</p>');
}
async function openStudy(id) {
  const d = await getJSON(`data/studies/${id}.json`); if (!d) return toast('Study not found');
  openSheet(d.title, `<p class="hint" style="margin-top:0">${esc(d.author)} · select any words to highlight or annotate them</p>${d.sections.map((s, i) => `<h3>${esc(s.heading)} · <a class="ref" href="${hashOf(...s.ref.split('.'))}">${esc(anchorLabel(s.ref))}</a></h3><div class="prose" data-anchor="st:${id}:${i}">${rich(s.body)}</div>`).join('')}`, openStudies);
}

/* ---------- saved ---------- */
// Highlights & notes: everything you've marked, to search, filter by kind or colour, and sort.
const SV = { f: 'all', q: '', c: '', sort: 'new' };
function savedKind(g) { const k = kindOf(g.items[0]); return k === 'note' ? 'Note' : k === 'pen' ? 'Pen' : k === 'u' ? 'Underline' : k === 'b' ? 'Bold' : 'Highlight'; }
function savedList() {
  const words = SV.q.toLowerCase().split(/\s+/).filter(Boolean);
  let gs = groups().filter(g => SV.f === 'all' || (SV.f === 'notes' ? g.k === 'note' : g.k !== 'note'));
  if (SV.c) gs = gs.filter(g => (g.k === 'note' ? noteColor(g) : colorOf(g.items[0])) === SV.c);
  if (words.length) gs = gs.filter(g => { const hay = `${where(g.items[0].a)} ${g.q || ''} ${g.n || ''} ${savedKind(g)}`.toLowerCase(); return words.every(w => hay.includes(w)); });
  if (SV.sort === 'bible') gs = gs.map(g => ({ g, k: annOrder(g.items[0].a, Math.min(...g.items.map(x => x.s || 0))) })).sort((x, y) => cmpOrder(x.k, y.k)).map(x => x.g);
  else gs.sort((a, b) => (b.t || 0) - (a.t || 0));
  return gs;
}
function savedItems() {
  const gs = savedList(), total = groups().length;
  const mark = (txt, cls) => { // the searched words stand out in each result
    let h = esc(txt); for (const w of SV.q.toLowerCase().split(/\s+/).filter(x => x.length > 1)) h = h.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<u>$1</u>');
    return cls ? `<mark class="${cls}">${h}</mark>` : h;
  };
  if (!total) return '<p class="empty"><b>Nothing saved yet</b>Select words in a verse, note, commentary or study to mark them up.</p>';
  if (!gs.length) return `<p class="empty"><b>Nothing found</b>${SV.q ? 'Try fewer or different words.' : 'Nothing of that kind or colour yet.'}</p>`;
  let last = '';
  return `<p class="hint svcount">${gs.length === total ? `${total} saved` : `${gs.length} of ${total}`}</p><ul class="list">${gs.map(g => {
    const a = g.items[0].a;
    let head = '';
    if (SV.sort === 'bible') { const v = /^([\w-]+)\.\d+\.\d+$/.exec(a) || /^cm:[^:]+:([\w-]+):/.exec(a) || /^fn:([\w-]+)\./.exec(a); const h = v ? BY[v[1]]?.name || '' : a.startsWith('bk:') ? where(a).split(',')[0] : 'Other places'; if (h !== last) { head = `<li class="svhead">${esc(h)}</li>`; last = h; } }
    return `${head}<li><button data-open="${esc(a)}" data-g="${g.g}"><b>${mark(where(a))} · ${savedKind(g)}</b>${g.q ? `<span>${mark(g.q, annCls(g.items[0]) + ' hs he')}</span>` : ''}${g.n ? `<span class="meta">${mark(g.n)}</span>` : ''}</button></li>`;
  }).join('')}</ul>`;
}
function openSaved(filter) {
  if (filter) SV.f = filter;
  const total = groups().length;
  const used = new Set(groups().map(g => g.k === 'note' ? noteColor(g) : colorOf(g.items[0])));
  const cols = COLORS.filter(c => used.has(c));
  openSheet('Highlights & notes', `${total ? `<input type="search" class="svq" data-svq placeholder="Search your notes and highlights" aria-label="Search your notes and highlights" value="${esc(SV.q)}" autocomplete="off">
  <div class="seg" role="group" aria-label="Show">${['all', 'highlights', 'notes'].map(f => `<button data-saved="${f}" aria-pressed="${f === SV.f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
  <div class="svrow">${cols.length > 1 ? `<div class="swrow svcols" role="group" aria-label="Colour"><button class="swc all" data-svc="" aria-pressed="${!SV.c}" aria-label="All colours" title="All colours"></button>${cols.map(c => `<button class="swc" data-svc="${c}" style="--s:var(--sw-${c})" aria-pressed="${SV.c === c}" aria-label="${CNAME[c]} only" title="${CNAME[c]} only"></button>`).join('')}</div>` : ''}
  <label class="svsort">Sort <select data-svsort aria-label="Sort"><option value="new"${SV.sort === 'new' ? ' selected' : ''}>Newest first</option><option value="bible"${SV.sort === 'bible' ? ' selected' : ''}>Bible order</option></select></label></div>` : ''}
  <div id="svlist">${savedItems()}</div>
  <h3>Keep a copy</h3><p class="hint">A journal is a page of your highlights and notes in Bible order, to read or print. A backup holds everything you've marked, to bring back on this or another device.</p>
  <div class="row exportrow"><button class="btn primary" data-journal${total ? '' : ' disabled'}>Save journal</button><button class="btn" data-backup>Back up</button><label class="btn">Restore a backup<input type="file" accept=".json,application/json" data-restore hidden></label></div>`);
}
const refreshSaved = () => { const el = $('#svlist'); if (el) { el.innerHTML = savedItems(); applyMarks(); } };
function where(a) {
  if (/^[\w-]+\.\d+\.\d+$/.test(a)) return anchorLabel(a);
  const p = a.split(':');
  if (p[0] === 'bk') { const x = myBooks().find(b => b.id === p[1]), bk = bkCache.get(p[1]); return `${x?.title || bk?.title || 'A book'}, ${bk?.toc[p[2] - 1] || 'chapter ' + p[2]}`; }
  if (p[0] === 'cm') return `Commentary, ${label(p[2], p[3], p[4])}`;
  if (p[0] === 'st') return `Study: ${studyIdx.find(s => s.id === p[1])?.title || p[1]}`;
  if (p[0] === 'fn') return `Footnote, ${anchorLabel(p[1])}`;
  if (p[0] === 'nt') return 'In a note';
  if (p[0] === 'dv') { const d = DEVOS().find(x => x.id === p[1]); return `${d?.short || d?.name || 'Devotional'}, ${dayName(p[2])}${p[3] && (d?.slots || ['m', 'e']).length > 1 ? ' ' + (SLOT[p[3]] || '').toLowerCase() : ''}`; }
  if (p[0] === 'lx') return `Lexicon ${p[1]}`;
  return a;
}
/* ---------- offline reading ----------
   On the plugin's site a service worker (sw.js, served from the site's root) keeps the app and the
   whole BSB text on the device, and everything else once it has been read, so the reader opens and
   reads with no connection. Notes made offline are kept here and sync when the connection is back. */
const OFF = { on: false, books: 0, of: 66 };
const offlineText = () => OFF.books >= OFF.of ? 'Ready. The app and the whole Bible text are saved on this device, so it opens and reads with no internet. Commentary, devotionals and books you have opened are kept too.'
  : `Saving the Bible text on this device for reading with no internet: ${OFF.books} of ${OFF.of} books…`;
(function offline() {
  const C = window.NB_CONFIG || {};
  if (!C.sw || !('serviceWorker' in navigator)) return;
  OFF.on = true;
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data?.type !== 'nb-status') return;
    OFF.books = e.data.books; OFF.of = e.data.of;
    const el = document.getElementById('offst'); if (el) el.textContent = offlineText();
  });
  const go = async () => {
    try {
      await navigator.serviceWorker.register(C.sw, { scope: C.swScope || './' });
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({ type: 'nb-status' });
      setTimeout(() => reg.active?.postMessage({ type: 'nb-save-bible' }), 4000); // after the first chapter has loaded
    } catch (err) { OFF.on = false; }
  };
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  addEventListener('offline', () => toast("You're offline. Reading still works; your notes are kept here and sync when you're back online."));
})();

/* ---------- export: a readable study journal, and a backup to restore ---------- */
const ymd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// Bible order for verse anchors, then books, then everything else (commentary, studies, notes in notes)
const BIDX = Object.fromEntries(BOOKS.map((b, i) => [b.id, i]));
function annOrder(a, s) {
  const v = /^([\w-]+)\.(\d+)\.(\d+)$/.exec(a);
  if (v) return [0, BIDX[v[1]] ?? 99, +v[2], +v[3], s || 0, ''];
  const p = a.split(':');
  if (p[0] === 'cm') return [0, BIDX[p[2]] ?? 99, +p[3], parseInt(p[4]) || 0, 1e6 + (s || 0), ''];
  if (p[0] === 'fn') { const f = p[1].split('.'); return [0, BIDX[f[0]] ?? 99, +f[1], +f[2], 2e6, '']; }
  if (p[0] === 'bk') return [1, 0, +p[2] || 0, +p[3] || 0, s || 0, p[1]];
  return [2, 0, 0, 0, s || 0, a];
}
const cmpOrder = (x, y) => { for (let i = 0; i < 6; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
function journalEntries() {
  return groups().map(g => { const a = g.items[0]; return { g, a: a.a, key: annOrder(a.a, Math.min(...g.items.map(x => x.s || 0))) }; }).sort((x, y) => cmpOrder(x.key, y.key));
}
function journalHTML() {
  const RGB = { black: '220,220,220', red: '240,120,120', inkblue: '120,150,235', yellow: '255,226,110', green: '140,226,176', blue: '150,206,242', pink: '246,172,200', orange: '246,182,160', purple: '208,178,236' };
  const KIND = { note: 'Note', pen: 'Pen', u: 'Underline', b: 'Bold', hl: 'Highlight' };
  const site = /^https?:/.test(location.href) ? location.href.split('#')[0] : '';
  const ents = journalEntries(), trees = Object.entries(S.trees || {}).filter(([, x]) => x.strokes?.length || x.boxes?.length);
  let h = '', sect = '';
  for (const { g, a, key } of ents) {
    const v = /^([\w-]+)\.\d+\.\d+$/.exec(a) || /^cm:[^:]+:([\w-]+):/.exec(a) || /^fn:([\w-]+)\./.exec(a);
    const head = key[0] === 0 && v ? BY[v[1]]?.name || 'Bible' : key[0] === 1 ? where(a).split(',')[0] : 'Other places';
    if (head !== sect) { h += `<h2>${esc(head)}</h2>`; sect = head; }
    const it = g.items[0], k = kindOf(it), c = colorOf(it), when = it.t ? new Date(it.t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    const hrefable = site && (/^[\w-]+\.\d+\.\d+$/.test(a) || a.startsWith('cm:') || a.startsWith('bk:'));
    const link = hrefable ? (a.startsWith('bk:') ? site + bookHash(...a.split(':').slice(1, 3)) : site + hashOf(...(a.startsWith('cm:') ? a.split(':').slice(2, 5) : a.split('.')))) : '';
    const place = esc(where(a));
    h += `<article><p class="where">${link ? `<a href="${esc(link)}">${place}</a>` : place} <span>· ${KIND[k] || 'Highlight'}${when ? ' · ' + esc(when) : ''}</span></p>`
      + (g.q ? `<blockquote style="--c:${RGB[c] || RGB.yellow}"><span class="${k === 'u' ? 'u' : k === 'b' ? 'b' : k === 'pen' ? 'pen' : 'hl'}">${esc(g.q)}</span></blockquote>` : '')
      + (g.n ? `<div class="note" style="--c:${RGB[c] || RGB.yellow}">${rich(g.n)}</div>` : '') + '</article>';
  }
  if (trees.length) h += `<h2>NoteTrees</h2><ul class="trees">${trees.map(([k]) => `<li>${esc(treeLabel(k))}</li>`).join('')}</ul><p class="small">NoteTrees are drawings; open them in Notation Bible to see them.</p>`;
  const nNotes = ents.filter(e => e.g.n).length, nMarks = ents.length - nNotes;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My study journal · ${ymd()}</title><style>
body{margin:0;background:#fff;color:#1b1b1b;font:19px/1.6 Georgia,"Iowan Old Style","Times New Roman",serif}
main{max-width:760px;margin:0 auto;padding:40px 24px 80px}
h1{font:600 34px/1.2 -apple-system,system-ui,"Segoe UI",sans-serif;margin:0 0 6px}
.sub{font:16px/1.4 -apple-system,system-ui,sans-serif;color:#555;margin:0 0 28px}
h2{font:600 24px/1.3 -apple-system,system-ui,sans-serif;margin:40px 0 12px;padding-bottom:6px;border-bottom:2px solid #2f6fdf;break-after:avoid}
article{margin:0 0 22px;break-inside:avoid}
.where{font:600 16px/1.4 -apple-system,system-ui,sans-serif;margin:0 0 4px}.where span{font-weight:400;color:#666}
.where a{color:#1f5fcf;text-decoration:none}
blockquote{margin:0 0 6px}
.hl{background:rgba(var(--c),.75);padding:1px 3px;border-radius:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.u{text-decoration:underline 2px}.b{font-weight:700}.pen{color:rgb(var(--c))}
.note{border-left:5px solid rgb(var(--c));background:rgba(var(--c),.18);padding:8px 12px;border-radius:4px;font:17px/1.5 -apple-system,system-ui,sans-serif}
.note p{margin:0 0 6px}.note p:last-child{margin:0}
.trees{padding-left:22px}.small{font-size:15px;color:#666}
@media print{body{font-size:12pt}main{padding:0;max-width:none}.where a{color:inherit}}
</style></head><body><main><h1>My study journal</h1><p class="sub">Notation Bible · saved ${esc(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))} · ${nNotes} note${nNotes === 1 ? '' : 's'}, ${nMarks} highlight${nMarks === 1 ? '' : 's'} and marks</p>${h || '<p>Nothing saved yet.</p>'}</main></body></html>`;
}
function saveJournal() { download(`Notation Bible journal ${ymd()}.html`, journalHTML(), 'text/html'); toast('Journal saved. Open it to read or print.'); }
// a backup is the reader's own marks and settings; downloaded books and packs come back from the Store
function backupData() { return { app: 'notationbible', kind: 'backup', v: 1, saved: new Date().toISOString(), version: window.NB_VERSION || '', data: { ann: S.ann, trees: S.trees || {}, set: S.set, plan: S.plan || null, lastOn: S.lastOn || {} } }; }
function saveBackup() { download(`Notation Bible backup ${ymd()}.json`, JSON.stringify(backupData()), 'application/json'); toast('Backup saved. Keep the file somewhere safe.'); }
// Restoring adds what the backup has that this device doesn't; nothing here is overwritten or lost.
function mergeBackup(o) {
  const d = o && o.app === 'notationbible' && o.data;
  if (!d || !Array.isArray(d.ann)) throw new Error("that file isn't a Notation Bible backup");
  const ids = new Set(S.ann.map(a => a.id)), add = d.ann.filter(a => a && a.id && a.g && typeof a.a === 'string' && !ids.has(a.id));
  const trees = Object.entries(d.trees || {}).filter(([k, x]) => x && Array.isArray(x.strokes) && !(k in (S.trees || {})));
  return { add, trees, plan: !S.plan && d.plan && d.plan.id ? d.plan : null };
}
async function restoreBackup(f) {
  if (!f) return;
  let m; try { m = mergeBackup(JSON.parse(await f.text())); } catch (err) { return toast(`Couldn't restore: ${err.message || 'the file couldn\'t be read'}`); }
  const n = new Set(m.add.map(a => a.g)).size;
  if (!n && !m.trees.length && !m.plan) return toast('Everything in that backup is already here.');
  const before = { ann: S.ann, trees: { ...S.trees }, plan: S.plan };
  S.ann = [...S.ann, ...m.add]; S.trees = S.trees || {}; for (const [k, x] of m.trees) S.trees[k] = x; if (m.plan) S.plan = m.plan;
  save(); render(); if (!sheet.hidden && $('#sheettitle').textContent === 'Highlights & notes') openSaved();
  const parts = [n && `${n} highlight${n === 1 ? '' : 's'} and notes`, m.trees.length && `${m.trees.length} NoteTree${m.trees.length === 1 ? '' : 's'}`, m.plan && 'your reading plan'].filter(Boolean);
  toast(`Restored ${parts.join(', ')}`, 'Undo', () => { S.ann = before.ann; S.trees = before.trees; S.plan = before.plan; save(); render(); toast('Restore undone'); });
}
function openAnchor(a) {
  if (/^[\w-]+\.\d+\.\d+$/.test(a)) { closeSheet(); go(...a.split('.')); return; }
  const p = a.split(':');
  if (p[0] === 'bk') { closeSheet(); return goBook(p[1], p[2], p[3]); }
  if (p[0] === 'st') return openStudy(p[1]);
  if (p[0] === 'cm') { closeSheet(); return go(p[2], p[3], p[4].split('-')[0]); }
  if (p[0] === 'fn') { closeSheet(); return go(...p[1].split('.')); }
  if (p[0] === 'lx') return lexPanel(p[1]);
  if (p[0] === 'nt') return noteEditor({ g: p[1] });
  if (p[0] === 'dv') return openDevotional(p[1], p[2], p[3]);
}

/* ---------- marking up: shared by the selection bar and the bottom toolbar ---------- */
let targets = [], selT, toolT, tool = null, ptrDown = false;
S.set.color = COLORS.includes(S.set.color) ? S.set.color : 'yellow';
// each tool keeps its own colour; S.set.color follows the tool last picked (the NoteTree uses it too)
S.set.toolColor = Object.assign({ hl: HILITES.includes(S.set.color) ? S.set.color : 'yellow', pen: 'black', note: 'yellow' }, S.set.toolColor || {});
if (!HILITES.includes(S.set.toolColor.note)) S.set.toolColor.note = 'yellow';
S.set.lastTool = ['select', 'hl', 'pen', 'eraser'].includes(S.set.lastTool) ? S.set.lastTool : 'hl';
const markbar = $('#markbar'), toolbar = $('#toolbar'), tbpane = $('#tbpane');
const INK = ['hl', 'pen', 'eraser'];
function selTargets() {
  const sel = getSelection(), out = [];
  if (!sel.rangeCount || sel.isCollapsed) return out;
  const r = sel.getRangeAt(0);
  for (const el of $$('[data-anchor]')) {
    if (!r.intersectsNode(el)) continue;
    const s = el.contains(r.startContainer) ? offsetIn(el, r.startContainer, r.startOffset) : 0;
    const e = el.contains(r.endContainer) ? offsetIn(el, r.endContainer, r.endOffset) : plainLen(el);
    if (e > s) out.push({ a: el.dataset.anchor, s, e });
  }
  out.q = sel.toString().replace(/\s+/g, ' ').trim().slice(0, 280);
  return out;
}
// How firmly a highlight goes on (thickness and depth of colour, 0–1): with an Apple Pencil or other stylus,
// from how hard it pressed while marking; with a finger or mouse, a little different each time (80–100%),
// as a real highlighter never lays down two strokes alike. One value per highlight, so its words join evenly.
let inkPtr = { type: '', pr: [] };
document.addEventListener('pointerdown', e => { inkPtr = { type: e.pointerType, pr: e.pointerType === 'pen' && e.pressure > 0 ? [e.pressure] : [] }; }, true);
document.addEventListener('pointermove', e => {
  if (!e.buttons || e.pointerType !== 'pen' || inkPtr.pr.length > 600) return;
  for (const c of e.getCoalescedEvents?.() || [e]) if (c.pressure > 0) inkPtr.pr.push(c.pressure);
}, true);
function inkStrength() {
  if (inkPtr.type === 'pen' && inkPtr.pr.length) {
    const p = inkPtr.pr.reduce((x, y) => x + y, 0) / inkPtr.pr.length; // light touch ≈ .2, firm ≈ .7, hard 1
    return Math.round(Math.min(1, Math.max(.55, .5 + .65 * p)) * 100) / 100;
  }
  return Math.round((.8 + Math.random() * .2) * 100) / 100;
}
function addInk(kind, tg, color) {
  if (kind === 'hl') { // a highlight laid over highlighted words replaces what was under it (one mark per word, so erasing is predictable)
    const hit = (a, t) => a.k === 'hl' && t.a === a.a && a.s < t.e && a.e > t.s, out = [];
    for (const a of S.ann) { const t = tg.find(t => hit(a, t)); if (!t) { out.push(a); continue; } if (a.s < t.s) out.push({ ...a, id: uid(), e: t.s }); if (a.e > t.e) out.push({ ...a, id: uid(), s: t.e }); }
    S.ann = out;
  }
  const g = uid(), p = kind === 'hl' ? inkStrength() : undefined; for (const t of tg) S.ann.push({ id: uid(), g, a: t.a, s: t.s, e: t.e, k: kind, c: color, ...(p ? { p } : {}), q: tg.q, tr: ver().id, t: Date.now() }); if (kind === 'hl') lastHl = g; return g; }
let lastHl = null;
// Erases only the rubbed-over part. With an eraser colour set, only marks of that colour go.
// With no colour set (all colours), rubbing over a note's words or its sticky deletes the note, with Undo.
function eraseRange(tg, only = '') {
  const before = S.ann.slice(), gone = new Set(), out = [];
  const hits = (a, t) => t.a === a.a && (a.s < t.e && a.e > t.s || (a.s === a.e && a.s >= t.s && a.s <= t.e));
  for (const a of S.ann) {
    const t = tg.find(t => hits(a, t));
    if (!t) { out.push(a); continue; }
    if (kindOf(a) === 'note') { if (!only || a.c === only) gone.add(a.g); out.push(a); continue; }
    if (!isInk(a) || (only && a.c !== only)) { out.push(a); continue; }
    if (a.s < t.s) out.push({ ...a, id: uid(), e: t.s });
    if (a.e > t.e) out.push({ ...a, id: uid(), s: t.e });
  }
  const next = out.filter(a => !gone.has(a.g)), changed = next.length !== before.length || next.some((a, i) => a !== before[i]);
  S.ann = next;
  if (gone.size) {
    render();
    toast(gone.size > 1 ? `${gone.size} notes deleted` : 'Note deleted', 'Undo', () => { S.ann = before; save(); render(); toast('Note restored'); });
  }
  return changed;
}
const commit = () => { save(); getSelection().removeAllRanges(); markbar.hidden = true; targets = []; applyMarks(); bumpIdle(); nudgeSignIn(); if (lastHl) { const g = lastHl; lastHl = null; offerNote(g); } };
// On a site with reader accounts, the first mark made while signed out gets a one-time reminder:
// without an account, notes live only in this browser.
function nudgeSignIn() {
  if (!ACCT.api || ACCT.reader || localStorage.getItem('notationbible:nudged')) return;
  try { localStorage.setItem('notationbible:nudged', '1'); } catch {}
  setTimeout(() => toast('Sign in to save your notes to your account, so they stay safe on every device.', 'Sign in', openSignIn), 900);
}
document.addEventListener('selectionchange', () => { clearTimeout(selT); selT = setTimeout(readSelection, 140); });
function readSelection() {
  targets = selTargets();
  if (tool !== 'select' || !targets.length) hideCopy();
  markbar.hidden = true; // the toolbar does the selection bar's jobs now
  if (!targets.length) { if (selLabel) { selLabel = ''; renderToolbar(); } return; }
  if (tool === 'select') { markbar.hidden = true; return showCopy(); } // plain selection, with a Copy button
  if (tool === 'tree') { markbar.hidden = true; if (!ptrDown) { clearTimeout(toolT); toolT = setTimeout(() => { const tg = selTargets(); if (tg.length) { getSelection().removeAllRanges(); treeFrom(tg); } }, 500); } return; }
  if (tool === 'pen') return; // the pen draws (see page ink)
  if (INK.includes(tool)) { markbar.hidden = true; if (!ptrDown) { clearTimeout(toolT); toolT = setTimeout(toolOnSelection, 700); } return; } // touch handles: apply once they settle
  // No tool in hand: the toolbar acts on the selection. Bring it out and say what's selected.
  selLabel = targets.length > 1 ? `${where(targets[0].a)} +${targets.length - 1}` : where(targets[0].a);
  if (toolbar.classList.contains('collapsed')) expandToolbar(); else { pane = pane === 'tools' || pane === 'colors' ? pane : 'main'; renderToolbar(); }
  $('#audiobar').hidden = true;
}
let selLabel = '';
function toolOnSelection() {
  clearTimeout(toolT);
  if (tool === 'pen') return;
  if (tool === 'tree') { const tg = selTargets(); if (tg.length) { getSelection().removeAllRanges(); treeFrom(tg); } return; }
  if (!INK.includes(tool)) return;
  const tg = selTargets(); if (!tg.length) return;
  if (tool === 'eraser') eraseRange(tg, S.set.eraseColor || ''); else addInk(tool, tg, S.set.toolColor[tool]);
  commit();
}
document.addEventListener('pointerdown', e => { if (e.target.closest('[data-anchor]')) ptrDown = true; });
document.addEventListener('pointerup', () => { if (ptrDown) { ptrDown = false; setTimeout(toolOnSelection, 0); } });
/* Touch screens: drag a finger sideways across the text to select it (in place of press-and-hold).
   Up-and-down drags still scroll. The selection snaps to whole words, and then works like any
   other selection: the tool in hand marks it, or the selection bar or Copy button appears. */
let dragSel = false;
(function touchDragSelect() {
  const W = /[\p{L}\p{N}’'-]/u;
  const snap = (c, back) => { // to the start (back) or end of the word the point is in
    if (c.node.nodeType !== 3) return c; const tx = c.node.data; let o = c.off;
    if (back) while (o > 0 && W.test(tx[o - 1])) o--; else while (o < tx.length && W.test(tx[o])) o++;
    return { node: c.node, off: o };
  };
  const inText = c => c && c.node.nodeType === 3 && c.node.parentElement.closest('#reader [data-anchor]') && !c.node.parentElement.closest('[data-skip]');
  let st = null;
  reader.addEventListener('touchstart', e => {
    st = null; if (e.touches.length !== 1 || tool === 'pen') return;
    const t = e.touches[0], c = caretAt(t.clientX, t.clientY);
    if (inText(c)) st = { x: t.clientX, y: t.clientY, c, on: false };
  }, { passive: true });
  reader.addEventListener('touchmove', e => {
    if (!st) return;
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.on) {
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { st = null; return; } // that's a scroll
      if (Math.abs(dx) < 10) return;
      st.on = dragSel = true; ptrDown = true; closeNotePop();
    }
    e.preventDefault(); // we're selecting, not scrolling
    const c = caretAt(t.clientX, t.clientY); if (!inText(c)) return;
    const fwd = st.c.node === c.node ? st.c.off <= c.off : !!(st.c.node.compareDocumentPosition(c.node) & Node.DOCUMENT_POSITION_FOLLOWING);
    const a = snap(fwd ? st.c : c, true), b = snap(fwd ? c : st.c, false);
    const r = document.createRange();
    try { r.setStart(a.node, a.off); r.setEnd(b.node, b.off); } catch { return; }
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }, { passive: false });
  const end = () => { if (st?.on) { dragSel = false; if (ptrDown) { ptrDown = false; setTimeout(toolOnSelection, 0); } } st = null; };
  reader.addEventListener('touchend', end); reader.addEventListener('touchcancel', end);
  // the drag replaces press-and-hold, so a long press doesn't start a selection on touch screens
  document.addEventListener('selectstart', e => {
    const el = e.target.nodeType === 3 ? e.target.parentElement : e.target;
    if (!dragSel && matchMedia('(pointer: coarse)').matches && el?.closest?.('#reader')) e.preventDefault();
  });
})();
// Press and hold a word (about half a second) to open its Strong's number and lexicon entry, even with the Strong's layer off.
(function longPressStrongs() {
  let timer = null, x0 = 0, y0 = 0, fired = false;
  const clear = () => { clearTimeout(timer); timer = null; };
  reader.addEventListener('pointerdown', e => {
    clear(); fired = false;
    if (e.button > 0 || tool === 'pen' || tool === 'eraser' || tool === 'sticky' || tool === 'tree' || !e.isPrimary) return;
    const w = e.target.closest?.('.w[data-s], .sn[data-s]'); if (!w || !w.dataset.s || !reader.contains(w)) return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => { timer = null; fired = true; getSelection().removeAllRanges(); lexPanel(w.dataset.s); }, 550);
  });
  reader.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) clear(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) reader.addEventListener(t, clear);
  addEventListener('scroll', clear, { passive: true });
  reader.addEventListener('click', e => { if (fired) { fired = false; e.preventDefault(); e.stopPropagation(); } }, true); // the release after a long press is not a tap
  reader.addEventListener('contextmenu', e => { if ((timer || fired) && e.target.closest?.('.w[data-s], .sn[data-s]')) e.preventDefault(); });
})();
markbar.addEventListener('pointerdown', e => e.preventDefault()); // keep the text selection alive
markbar.addEventListener('click', e => {
  const b = e.target.closest('[data-k]'); if (!b || !targets.length) return;
  const k = b.dataset.k;
  if (k === 'note') { const t = targets; getSelection().removeAllRanges(); markbar.hidden = true; return noteEditor({ targets: t }); }
  if (k === 'tree') { // the verses touched by the selection
    const vs = targets.map(t => t.a.split('.')).filter(p => p.length === 3 && p[0] === chap?.b && +p[1] === chap?.c).map(p => +p[2]);
    getSelection().removeAllRanges(); markbar.hidden = true;
    return vs.length ? openNoteTree(Math.min(...vs), Math.max(...vs)) : toast('Select verses to put them in a NoteTree');
  }
  if (k === 'erase') eraseRange(targets);
  else { if (b.dataset.c) { S.set.toolColor.hl = b.dataset.c; syncColor(); renderToolbar(); } addInk(k, targets, b.dataset.c || S.set.toolColor[k === 'pen' ? 'pen' : 'hl']); }
  commit();
});

/* bottom toolbar: three buttons, always the same size.
   [current tool] [current colour] [note]. Tool swaps the bar for pen / highlighter / eraser,
   Colour swaps it for that tool's colours; picking one brings the three buttons back.
   After a few idle seconds it tucks into a round button: the current tool over a line of its colour. */
const HINTS = { hl: 'Select words, or tap a word, to highlight', pen: 'Draw on the page: circle, underline, scribble. Two fingers scroll', eraser: 'Rub over marks, or tap a word, to erase', sticky: 'Tap the word where the note goes', select: 'Select text to copy it', tree: 'Select the verses for your NoteTree, or tap a verse' };
const TOOL_ICON = {
  hl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.8l5.7 5.7-8.4 8.4H6.1v-5.7z"/><path class="tip" d="M6.1 12.2v5.7h5.7z"/></svg>',
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3.5l4.5 4.5L9 19.5l-5.5 1 1-5.5z"/><path d="M13.5 6l4.5 4.5"/></svg>',
  eraser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 20h11.5"/><path d="M4.6 14.4l8.6-8.6a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L11.5 19.5H9.7z"/><path d="M9.2 9.8l5 5"/></svg>',
  sticky: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 4.5h15v9.8l-5.2 5.2H4.5z"/><path d="M14.3 19.5v-5.2h5.2"/><path d="M8 9h8M8 12.5h4"/></svg>',
  select: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h2.2a.8.8 0 0 1 .8.8v15.4a.8.8 0 0 1-.8.8H9M15 3.5h-2.2a.8.8 0 0 0-.8.8v15.4a.8.8 0 0 0 .8.8H15"/><path d="M12 12h0"/></svg>',
  // a tree with sticky notes on its branches
  tree: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.5v-9M12 14.5l-4.6-3.4M12 13l4.6-3.6M12 12.5V7.5M8.5 21.5h7"/><rect class="stk s1" x="2.6" y="7.3" width="5.4" height="5.2" rx=".7" transform="rotate(-8 5.3 9.9)"/><rect class="stk s2" x="15.8" y="5.4" width="5.4" height="5.2" rx=".7" transform="rotate(7 18.5 8)"/><rect class="stk s3" x="9.3" y="2" width="5.4" height="5" rx=".7" transform="rotate(-3 12 4.5)"/></svg>',
};
let pane = 'main';
const toolColorOf = t => t === 'eraser' ? (S.set.eraseColor || '') : S.set.toolColor[t === 'pen' || t === 'note' ? t : 'hl'];
function syncColor() { if (S.set.lastTool === 'hl' || S.set.lastTool === 'pen') S.set.color = S.set.toolColor[S.set.lastTool]; }
// NoteTree button: with verses selected, make the NoteTree now; otherwise wait for a selection or a tapped verse
function treeButton() {
  if (!canEditTrees()) { toast('NoteTrees are made on a tablet or computer. On a phone you can open the ones you have made.'); return; }
  const tg = selTargets(); getSelection().removeAllRanges();
  if (tg.length && treeFrom(tg)) return;
  setTool('tree');
}
function treeFrom(tg) {
  const vs = tg.map(t => t.a.split('.')).filter(p => p.length === 3 && p[0] === chap?.b && +p[1] === chap?.c).map(p => +p[2]);
  if (!vs.length) return false;
  if (tool === 'tree') tool = null;
  openNoteTree(Math.min(...vs), Math.max(...vs)); renderToolbar(); return true;
}
function renderToolbar() {
  // the Colour button belongs to whatever is in hand: the Note has its own colour, apart from the pen and highlighter
  const t = S.set.lastTool, ct = t === 'select' && !tool && selLabel ? 'hl' : t; // with text selected, Colour highlights even when Select was the last tool
  const c = ct === 'select' ? 'black' : toolColorOf(ct), cname = c ? CNAME[c] : 'All colours';
  document.documentElement.style.setProperty('--tc', c ? `var(--sw-${c})` : 'var(--soft)');
  toolbar.classList.toggle('allc', !c);
  let h;
  if (pane === 'tools') h = ['select', 'pen', 'hl', 'eraser'].map(k => `<button data-pick="${k}" aria-pressed="${tool === k}">${TOOL_ICON[k]}<span>${TOOLNAME[k]}</span></button>`).join('');
  else if (pane === 'colors') {
    const list = ct === 'note' ? HILITES : (ct === 'eraser' ? [''] : []).concat(INKS, HILITES);
    h = `<div class="swrow" role="group" aria-label="${ct === 'note' ? 'Colour for notes' : t === 'eraser' ? 'Colour the eraser removes' : 'Colour for the ' + TOOLNAME[t].toLowerCase()}">` +
      list.map(k => `<button class="swc${k ? '' : ' all'}" data-c="${k}" style="--s:var(--sw-${k || 'yellow'})" aria-pressed="${k === c}" aria-label="${k ? CNAME[k] : 'All colours, and notes'}" title="${k ? CNAME[k] : 'All colours, and notes'}"></button>`).join('') + '</div>';
  } else h = `<button id="tbtool" aria-pressed="${tool === t}" aria-label="Tool: ${TOOLNAME[t]}${tool === t ? ', in hand' : ''}. Choose a tool">${TOOL_ICON[t]}<span>${TOOLNAME[t]}</span></button>`
    + (ct === 'select' ? `<button id="tbcolor" disabled aria-label="No colour for the select tool"><span class="cdot none"></span><span>No colour</span></button>`
      : `<button id="tbcolor" aria-label="Colour: ${cname}. Choose a colour"><span class="cdot${c ? '' : ' all'}"></span><span>${ct === 'eraser' && !c ? 'All' : cname}</span></button>`)
    + `<button id="tbtree" aria-pressed="${tool === 'tree'}" aria-label="NoteTree: make one from the selected verses">${TOOL_ICON.tree}<span>NoteTree</span></button>`;
  tbpane.innerHTML = h; tbpane.dataset.pane = pane;
  $('#tbfab').innerHTML = `${TOOL_ICON[tool === 'tree' ? 'tree' : t]}<span class="fabline"></span>`;
  toolbar.classList.toggle('nocolor', t === 'select' || tool === 'tree');
  const erasing = tool === 'eraser';
  $('#toolhint').textContent = erasing ? (c ? `Rub over marks, or tap a word, to erase ${CNAME[c].toLowerCase()} only` : HINTS.eraser + ' (all colours, and notes)') : HINTS[tool] || '';
  $('#toolhint').hidden = !tool || pane !== 'main' || toolbar.classList.contains('collapsed');
  if (!tool && selLabel && !toolbar.classList.contains('collapsed')) {
    $('#toolhint').textContent = pane === 'tools' ? `${selLabel} selected: pick what to do with it` : pane === 'colors' ? `${selLabel} selected: pick a colour` : `${selLabel} selected: pick a colour to highlight, or a tool`;
    $('#toolhint').hidden = false;
  }
  document.body.dataset.activeTool = tool || '';
  if (tool === 'pen' || tool === 'eraser') getSelection().removeAllRanges(); // a selection left over from before would make the first stroke select text
}
function setTool(t) {
  tool = tool === t ? null : t; hideCopy();
  if (t && t !== 'sticky' && t !== 'tree') { S.set.lastTool = t; syncColor(); save(); }
  pane = 'main'; renderToolbar();
}
const IDLE_MS = 4000, TOOLNAME = { hl: 'Highlighter', pen: 'Pen', eraser: 'Eraser', sticky: 'Note', select: 'Select', tree: 'NoteTree' };
let idleT;
function bumpIdle() { clearTimeout(idleT); idleT = setTimeout(collapseToolbar, IDLE_MS); }
function collapseToolbar() {
  if (pane !== 'main' || selLabel || toolbar.querySelector(':focus-visible:not(.tbfab)')) return bumpIdle(); // not while choosing, with text selected, or tabbing through it
  toolbar.classList.add('collapsed'); toolbar.classList.toggle('holding', !!tool);
  $('#tbfab').setAttribute('aria-label', tool ? `Show markup tools (${TOOLNAME[tool]} in hand)` : 'Show markup tools');
  renderToolbar();
}
function expandToolbar(focus) {
  toolbar.classList.remove('collapsed', 'holding'); pane = 'main'; renderToolbar(); bumpIdle();
  if (focus) $('#tbtool').focus({ preventScroll: true });
}
toolbar.addEventListener('pointerdown', e => { bumpIdle(); if (e.target.closest('#tbpane')) e.preventDefault(); });
toolbar.addEventListener('focusin', () => { if (!toolbar.classList.contains('collapsed')) bumpIdle(); });
toolbar.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'tbfab') return expandToolbar(e.detail === 0); // keyboard activation moves focus into the toolbar
  bumpIdle();
  const t = S.set.lastTool;
  if (b.id === 'tbtool') pane = 'tools';
  else if (b.id === 'tbcolor') pane = 'colors';
  else if (b.id === 'tbtree') return treeButton();
  else if (b.dataset.pick && !tool && selLabel) return actOnSelection(b.dataset.pick, null);
  else if ('c' in b.dataset && !tool && selLabel) return actOnSelection(t === 'select' ? 'hl' : t, b.dataset.c);
  else if (b.dataset.pick) { const k = b.dataset.pick; tool = tool === k ? null : k; hideCopy(); S.set.lastTool = k; syncColor(); save(); pane = 'main'; } // picking the tool in hand puts it down
  else if ('c' in b.dataset) { if (t === 'eraser') S.set.eraseColor = b.dataset.c; else S.set.toolColor[t] = b.dataset.c; syncColor(); tool = t; save(); pane = 'main'; } // a colour picks the tool up
  renderToolbar();
  if (e.detail === 0) tbpane.querySelector('[aria-pressed=true], button')?.focus({ preventScroll: true });
});
// With text selected and no tool in hand, a tool or colour acts on the selection once (it isn't picked up).
async function actOnSelection(k, color) {
  const tg = selTargets(); pane = 'main';
  if (!tg.length) { selLabel = ''; return renderToolbar(); }
  if (color !== null) { if (k === 'eraser') S.set.eraseColor = color; else S.set.toolColor[k === 'pen' ? 'pen' : 'hl'] = color; }
  if (k === 'select') { const txt = copyText(tg); if (txt && await doCopy(txt)) toast('Copied'); getSelection().removeAllRanges(); selLabel = ''; return renderToolbar(); }
  if (k === 'pen') { getSelection().removeAllRanges(); selLabel = ''; tool = 'pen'; S.set.lastTool = 'pen'; syncColor(); save(); renderToolbar(); return toast('Pen in hand: draw on the page'); }
  S.set.lastTool = k; syncColor();
  if (k === 'eraser') eraseRange(tg, S.set.eraseColor || ''); else addInk(k, tg, S.set.toolColor[k]);
  selLabel = ''; commit(); renderToolbar();
}
// tapping anywhere else, or Escape, brings the three buttons back
document.addEventListener('pointerdown', e => { if (pane !== 'main' && !toolbar.contains(e.target)) { pane = 'main'; renderToolbar(); } }, true);
function caretAt(x, y) {
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && { node: p.offsetNode, off: p.offset }; }
  const r = document.caretRangeFromPoint?.(x, y); return r && { node: r.startContainer, off: r.startOffset };
}
function wordAt(e, t) { // the word (or tagged phrase) under a tap, as an anchor range
  const anchor = t.closest('[data-anchor]'); if (!anchor) return null;
  const w = t.closest('.il')?.querySelector('.w') || t.closest('.w');
  if (w && anchor.contains(w)) { const s = offsetIn(anchor, w, 0); return { a: anchor.dataset.anchor, s, e: s + plainLen(w), el: anchor }; }
  const c = caretAt(e.clientX, e.clientY);
  if (!c || c.node.nodeType !== 3 || !anchor.contains(c.node) || c.node.parentElement.closest('[data-skip]')) return null;
  const tx = c.node.data, W = /[\p{L}\p{N}’'-]/u; let i = c.off, j = c.off;
  while (i > 0 && W.test(tx[i - 1])) i--;
  while (j < tx.length && W.test(tx[j])) j++;
  if (i === j && tool !== 'sticky') return null;
  return { a: anchor.dataset.anchor, s: offsetIn(anchor, c.node, i), e: offsetIn(anchor, c.node, j), el: anchor };
}
// a tap on highlighted words shows or hides the note that hangs on them
function toggleNotesOnMark(m) {
  const a = S.ann.find(x => x.id === m.dataset.aid);
  const gs = !a ? [] : a.k === 'note' ? [a.g] : kindOf(a) === 'hl' ? notesOnHighlight(a) : [];
  if (!gs.length) return false;
  setNotesShown(gs, !gs.some(noteShown)); return true;
}
function toolTap(e, t) {
  // a tap never marks words with the highlighter or select: a tap toggles, a drag selects and highlights, a hold shows Strong's
  if (tool === 'hl' || tool === 'select') { const m = t.closest('mark[data-aid]'); if (m && toggleNotesOnMark(m)) e.preventDefault(); return; }
  if (tool === 'pen') return; // selecting text, or drawing: taps don't mark words
  const w = wordAt(e, t); if (!w) return;
  if (tool === 'tree') return treeFrom([{ a: w.a }]);
  const text = anchorText(w.el);
  if (tool === 'sticky') {
    const q = (w.e > 60 ? '…' : '') + text.slice(Math.max(0, w.e - 60), w.e).trim() + ' ✎';
    const tg = Object.assign([{ a: w.a, s: w.e, e: w.e }], { q });
    setTool(null); return noteEditor({ targets: tg });
  }
  if (tool === 'eraser') { const [s2, e2] = padGap(text, w.s, w.e); w.s = s2; w.e = e2; }
  const tg = Object.assign([{ a: w.a, s: w.s, e: w.e }], { q: text.slice(w.s, w.e) });
  if (tool === 'eraser') eraseRange(tg, S.set.eraseColor || ''); else addInk(tool, tg, S.set.toolColor[tool]);
  commit();
}

/* Select tool: a Copy button pops up by the selection. It copies the Bible text only (no verse
   numbers, note markers or interlinear rows) followed by the reference. */
let copyBtn = null;
function hideCopy() { if (copyBtn) copyBtn.hidden = true; }
function copyText(tg) {
  const parts = tg.map(t => { const el = document.querySelector(`#reader [data-anchor="${CSS.escape(t.a)}"]`); return el ? anchorText(el).slice(t.s, t.e) : ''; });
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  const vs = tg.map(t => t.a.split('.')).filter(p => p.length === 3).map(p => +p[2]);
  const p0 = tg[0].a.split('.');
  const vr = vs.length ? Math.min(...vs) + (Math.max(...vs) > Math.min(...vs) ? '–' + Math.max(...vs) : '') : '';
  const ref = p0.length === 3 && vs.length ? label(p0[0], +p0[1], vr) : where(tg[0].a);
  // with Bible Numbers on, the traditional address rides along so anyone can read it
  const bn = showBN() && p0.length === 3 && vs.length ? ` · ${tradLabel(p0[0], +p0[1], vr)}` : '';
  return text ? `“${text}”\n— ${ref} (${ver().abbr})${bn}` : '';
}
async function doCopy(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch {}
  const ta = Object.assign(document.createElement('textarea'), { value: txt }); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
}
function showCopy() {
  const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return hideCopy();
  if (!copyBtn) {
    copyBtn = document.createElement('button'); copyBtn.className = 'copypop'; copyBtn.hidden = true;
    copyBtn.setAttribute('aria-label', 'Copy the selected text');
    copyBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/></svg><span>Copy</span>';
    copyBtn.addEventListener('pointerdown', e => e.preventDefault()); // keep the selection
    copyBtn.onclick = async () => { const tg = selTargets(); const txt = tg.length ? copyText(tg) : getSelection().toString(); if (txt && await doCopy(txt)) { toast('Copied'); hideCopy(); getSelection().removeAllRanges(); } else toast('Could not copy. Use your device’s Copy instead.'); };
    document.body.appendChild(copyBtn);
  }
  const rects = [...sel.getRangeAt(0).getClientRects()].filter(r => r.width || r.height); if (!rects.length) return hideCopy();
  const first = rects[0];
  copyBtn.hidden = false;
  const w = copyBtn.offsetWidth, h = copyBtn.offsetHeight, above = first.top - h - 10 > 64;
  copyBtn.style.left = Math.round(Math.max(8, Math.min(first.left, innerWidth - w - 8)) + scrollX) + 'px';
  copyBtn.style.top = Math.round((above ? first.top - h - 10 : rects[rects.length - 1].bottom + 10) + scrollY) + 'px';
}

/* ---------- pen: free drawing on the page ----------
   With the pen in hand, a finger, Apple Pencil or mouse draws straight onto the page: circle words,
   underline, scribble in the margin. Each stroke is saved as an annotation of kind 'ink', tied to the
   word nearest its middle (a = verse anchor, s = the word's first character) with its points in em from
   that word's top-left, so a circle stays around its word when the text reflows. Two fingers scroll.
   The eraser rubs strokes out (only its colour, when it has one). */
const SVGNS = 'http://www.w3.org/2000/svg';
const inkLayer = document.createElementNS(SVGNS, 'svg'); inkLayer.id = 'pageink'; inkLayer.setAttribute('aria-hidden', 'true');
const inkGeom = new Map(); // stroke id -> points on the page (reader px), for the eraser
const readerEm = () => parseFloat(getComputedStyle(reader).fontSize) || 19;
function refPoint(a, s) { // top-left of the character at offset s of an anchor, in reader px
  const el = reader.querySelector(`[data-anchor="${CSS.escape(a)}"]`); if (!el) return null;
  let pos = 0, hit = null;
  for (const n of textNodes(el)) { if (s < pos + n.length) { hit = [n, s - pos]; break; } pos += n.length; }
  const R = reader.getBoundingClientRect(); let r;
  if (hit) { const rg = document.createRange(); rg.setStart(hit[0], hit[1]); rg.setEnd(hit[0], Math.min(hit[1] + 1, hit[0].length)); r = rg.getClientRects()[0] || rg.getBoundingClientRect(); }
  else r = el.getBoundingClientRect();
  return r ? { x: r.left - R.left, y: r.top - R.top } : null;
}
function drawInk() {
  if (inkLayer.parentNode !== reader) reader.appendChild(inkLayer);
  inkLayer.setAttribute('width', reader.scrollWidth); inkLayer.setAttribute('height', reader.scrollHeight);
  const em = readerEm(); inkGeom.clear(); let h = '';
  for (const a of S.ann) {
    if (a.k !== 'ink' || (verseAnchor(a.a) && trOf(a) !== ver().id)) continue;
    const ref = refPoint(a.a, a.s); if (!ref) continue;
    const pts = a.p.map(([x, y, pr]) => [ref.x + x * em, ref.y + y * em, pr]);
    inkGeom.set(a.id, pts);
    h += `<path data-id="${a.id}" class="tc-${a.c}" d="${inkOutline(pts, (a.w || .17) * em)}"/>`;
  }
  inkLayer.innerHTML = h + (inkLive ? inkLive.outerHTML : '');
}
let inkLive = null, inkCur = null, inkScroll = null, inkErasing = false, inkErased = false;
const inkTouches = new Map();
const readerPt = e => { const R = reader.getBoundingClientRect(); return [e.clientX - R.left, e.clientY - R.top, e.pointerType === 'mouse' ? .5 : (e.pressure || .5)]; };
function inkAnchor(cx, cy) { // the word under the stroke's middle, or the nearest verse
  const c = caretAt(cx, cy);
  if (c && c.node.nodeType === 3 && !c.node.parentElement.closest('[data-skip]')) {
    const el = c.node.parentElement.closest('#reader [data-anchor]');
    if (el) { const tx = c.node.data, W = /[\p{L}\p{N}’'-]/u; let i = c.off; while (i > 0 && W.test(tx[i - 1])) i--; return { a: el.dataset.anchor, s: offsetIn(el, c.node, i) }; }
  }
  let best = null, bd = Infinity;
  for (const el of reader.querySelectorAll('[data-anchor]')) {
    if (el.closest('[data-skip]') || !/^[\w-]+\.\d+\.\d+$/.test(el.dataset.anchor)) continue;
    const r = el.getBoundingClientRect(), d = cy < r.top ? r.top - cy : cy > r.bottom ? cy - r.bottom : 0;
    if (d < bd) { bd = d; best = el; }
  }
  return best ? { a: best.dataset.anchor, s: 0 } : null;
}
function finishStroke() {
  const cur = inkCur; inkCur = null; inkLive = null;
  if (!cur || !cur.pts.length) return drawInk();
  const R = reader.getBoundingClientRect(), xs = cur.pts.map(p => p[0]), ys = cur.pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2 + R.left, cy = (Math.min(...ys) + Math.max(...ys)) / 2 + R.top;
  const anc = inkAnchor(cx, cy); if (!anc) return drawInk();
  const ref = refPoint(anc.a, anc.s); if (!ref) return drawInk();
  const em = readerEm(), r3 = v => Math.round(v * 1000) / 1000;
  S.ann.push({ id: cur.id, g: cur.id, k: 'ink', tr: ver().id, a: anc.a, s: anc.s, c: cur.c, w: r3(PEN_W / em), p: cur.pts.map(([x, y, pr]) => [r3((x - ref.x) / em), r3((y - ref.y) / em), Math.round(pr * 100) / 100]), t: Date.now() });
  save(); drawInk(); bumpIdle(); nudgeSignIn();
}
// Rubbing the eraser over words takes the marks off the words it passes over (the points between two moves are covered too).
// An erased word takes its spaces and punctuation with it, so no slivers of colour are left between the words.
function padGap(tx, i, j) { const W = /[\p{L}\p{N}]/u; while (i > 0 && !W.test(tx[i - 1])) i--; while (j < tx.length && !W.test(tx[j])) j++; return [i, j]; }
let eraseLast = null;
function eraseWordsAt(x, y) {
  const c = caretAt(x, y); if (!c || c.node.nodeType !== 3 || c.node.parentElement.closest('[data-skip]')) return false;
  const el = c.node.parentElement.closest('#reader [data-anchor]'); if (!el) return false;
  const tx = c.node.data, W = /[\p{L}\p{N}’'-]/u; let i = c.off, j = c.off;
  while (i > 0 && W.test(tx[i - 1])) i--;
  while (j < tx.length && W.test(tx[j])) j++;
  if (i === j) return false;
  const [s2, e2] = padGap(anchorText(el), offsetIn(el, c.node, i), offsetIn(el, c.node, j));
  const hit = eraseRange([{ a: el.dataset.anchor, s: s2, e: e2 }], S.set.eraseColor || '');
  if (hit) { inkErased = true; applyMarks(); }
  return hit;
}
function eraseWordsTo(e) {
  const to = [e.clientX, e.clientY], from = eraseLast || to; eraseLast = to;
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 5));
  for (let k = 1; k <= n; k++) eraseWordsAt(from[0] + (to[0] - from[0]) * k / n, from[1] + (to[1] - from[1]) * k / n);
}
function eraseInkAt(pt) {
  const em = readerEm(), reach = .55 * em, only = S.set.eraseColor || '';
  const gone = [];
  for (const [id, pts] of inkGeom) {
    const a = S.ann.find(x => x.id === id); if (!a || (only && a.c !== only)) continue;
    for (let i = 0; i < pts.length; i++) if (segDist(pt, pts[i], pts[Math.min(i + 1, pts.length - 1)]) < reach) { gone.push(id); break; }
  }
  if (gone.length) { S.ann = S.ann.filter(a => !gone.includes(a.id)); inkErased = true; drawInk(); }
}
reader.addEventListener('pointerdown', e => {
  if (tool === 'eraser' && e.button === 0) { inkErasing = true; inkErased = false; eraseLast = null; eraseInkAt(readerPt(e)); if (e.pointerType !== 'touch' && !e.target.closest?.('a, button, [role=button], textarea, input, .vn')) eraseWordsTo(e); return; }
  if (tool !== 'pen' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  inkTouches.set(e.pointerId, [e.clientX, e.clientY]);
  if (inkTouches.size > 1) { // a second finger: scroll instead of drawing
    inkCur = null; inkLive = null; drawInk();
    inkScroll = [...inkTouches.values()].reduce((s, p) => s + p[1], 0) / inkTouches.size; return;
  }
  e.preventDefault(); closeNotePop();
  try { reader.setPointerCapture(e.pointerId); } catch {}
  inkCur = { id: uid(), c: S.set.toolColor.pen, pts: [readerPt(e)] };
  inkLive = document.createElementNS(SVGNS, 'path'); inkLive.setAttribute('class', 'tc-' + inkCur.c);
  inkLive.setAttribute('d', inkOutline(inkCur.pts)); inkLayer.appendChild(inkLive);
});
reader.addEventListener('pointermove', e => {
  if (inkErasing && tool === 'eraser') { eraseInkAt(readerPt(e)); if (e.buttons && e.pointerType !== 'touch') eraseWordsTo(e); return; }
  if (tool !== 'pen') return;
  if (inkTouches.has(e.pointerId)) inkTouches.set(e.pointerId, [e.clientX, e.clientY]);
  if (inkTouches.size > 1 && inkScroll != null) {
    const y = [...inkTouches.values()].reduce((s, p) => s + p[1], 0) / inkTouches.size;
    scrollBy(0, inkScroll - y); inkScroll = y; return;
  }
  if (!inkCur) return;
  const evs = e.getCoalescedEvents?.() || []; for (const ev of (evs.length ? evs : [e])) {
    const p = readerPt(ev), l = inkCur.pts[inkCur.pts.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 1.2) inkCur.pts.push(p);
  }
  inkLive.setAttribute('d', inkOutline(inkCur.pts));
});
const inkUp = e => {
  if (inkErasing) { inkErasing = false; eraseLast = null; if (inkErased) { save(); inkErased = false; } }
  inkTouches.delete(e.pointerId);
  if (inkTouches.size < 2) inkScroll = null;
  if (inkCur && tool === 'pen') finishStroke();
};
reader.addEventListener('pointerup', inkUp); reader.addEventListener('pointercancel', inkUp);
// With the pen (or eraser) in hand a drag draws, it never selects text: Safari starts the selection on the mouse press,
// which cancelling the pointer event does not stop, so the mouse press, the selection and the drag are stopped too.
const inking = e => (tool === 'pen' || tool === 'eraser') && !e.target.closest?.('a, button, [role=button], textarea, input');
reader.addEventListener('mousedown', e => { if (e.button === 0 && inking(e)) { e.preventDefault(); getSelection().removeAllRanges(); } });
reader.addEventListener('selectstart', e => { if (tool === 'pen' || tool === 'eraser') e.preventDefault(); });
reader.addEventListener('dragstart', e => { if (tool === 'pen' || tool === 'eraser') e.preventDefault(); });
let inkResizeT; addEventListener('resize', () => { clearTimeout(inkResizeT); inkResizeT = setTimeout(drawInk, 120); });
document.fonts?.ready.then(() => drawInk());

/* ---------- notes (with dictation) ---------- */
// After something is highlighted, a note box opens in the text under it, in the highlight's colour.
// Writing in it adds a note tied to the same words; Close (or leaving it empty) keeps just the highlight.
let notePop = null;
function closeNotePop() { if (notePop) { stopDictation(); notePop.remove(); notePop = null; } }
function offerNote(g) {
  closeNotePop();
  const items = S.ann.filter(a => a.g === g); if (!items.length) return;
  return newNoteBox({ targets: Object.assign(items.map(a => ({ a: a.a, s: a.s, e: a.e, tr: a.tr, q: a.q })), { q: items[0].q }), hg: g, c: items[0].c });
}

/* Notes are written and edited in place, in the text where they sit: no panel. */
const anchorEl = a => document.querySelector(`[data-anchor="${CSS.escape(a)}"]`);
const inSheet = el => !!el && sheet.contains(el);
async function noteEditor({ targets: t, g, verse, listen }) {
  if (document.body.classList.contains('nt-open')) return noteSheet({ targets: t, g, verse, listen }); // inside a NoteTree there is no page to write on
  if (verse && chap?.verses) { const id = `${chap.b}.${chap.c}.${verse}`; t = [{ a: id, s: 0, e: plain(chap.verses[verse - 1]).length }]; t.q = plain(chap.verses[verse - 1]); }
  // a note on something in the open panel (commentary, a devotional, a study) is written there; otherwise the panel closes
  const where0 = g ? $(`.ib.mynote [data-anchor="nt:${CSS.escape(g)}"]`) : t?.length ? anchorEl(t[t.length - 1].a) : null;
  if (!sheet.hidden && !inSheet(where0)) closeSheet();
  if (g) return editNoteInline(g, { listen });
  if (!t?.length) return;
  if (!newNoteBox({ targets: t, focus: true, listen })) noteSheet({ targets: t, listen });
}
// A new note is a box in the text, in the place and look it will have once saved. Nothing is kept
// until words are written in it; an empty box goes away when you click elsewhere or press Escape.
function newNoteBox({ targets: t, hg, c, focus, listen }) {
  if (noteEdit) noteEdit.commit();
  const last = t[t.length - 1], el = anchorEl(last.a); if (!el) return false;
  const nc = c && HILITES.includes(c) ? c : HILITES.includes(S.set.toolColor.hl) ? S.set.toolColor.hl : 'yellow';
  const host = document.createElement('div');
  host.className = 'ib mynote xnote editing isnew'; host.dataset.skip = ''; host.style.setProperty('--nc', `var(--sw-${nc})`);
  host.innerHTML = `<div><textarea class="ntin" rows="2" aria-label="New note" placeholder="Add a note… **bold**, *italic*, and references like John 3:16 become links."></textarea>
    <div class="ntrow"><button type="button" class="btn rec" data-ntmic>${ICON.mic}<span>Dictate</span></button><span class="hint" data-ntstate></span><button type="button" class="btn" data-ntx aria-label="Close without a note">Close</button><button type="button" class="btn primary" data-ntsave>Save</button></div></div>`;
  const vb = verseAnchor(last.a) && el.closest('.vb');
  if (vb) vb.append(host); else if (last.a.startsWith('bk:')) (el.closest('p, li, blockquote, h2, h3, h4') || el).after(host); else noteSpot(el, last.e).after(host);
  const ta = $('textarea', host), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px'; };
  ta.addEventListener('input', grow);
  let closed = false;
  const finish = keep => {
    if (closed) return; closed = true; if (noteEdit?.host === host) noteEdit = null; stopDictation();
    const n = ta.value.trim();
    host.remove();
    if (!keep || !n) return;
    const gg = uid();
    for (const x of t) S.ann.push({ id: uid(), g: gg, a: x.a, s: x.s, e: x.e, k: 'note', n, c: nc, q: t.q || x.q, ...(hg ? { hg } : {}), ...(x.tr || verseAnchor(x.a) ? { tr: x.tr || ver().id } : {}), t: Date.now() });
    (S.set.noteOv ||= {})[gg] = 1;
    save(); render(); toast('Note saved'); nudgeSignIn();
  };
  noteEdit = { host, commit: () => finish(true) };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
  });
  host.addEventListener('focusout', () => setTimeout(() => { if (!closed && !host.contains(document.activeElement)) finish(true); }, 0));
  for (const b of $$('button', host)) b.addEventListener('mousedown', e => e.preventDefault());
  $('[data-ntx]', host).onclick = () => finish(false);
  $('[data-ntsave]', host).onclick = () => { if (!ta.value.trim()) return ta.focus(); finish(true); };
  $('[data-ntmic]', host).onclick = e => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; grow(); }, e.currentTarget, $('[data-ntstate]', host));
  if (focus) { ta.focus(); host.scrollIntoView({ block: 'nearest' }); }
  if (listen) $('[data-ntmic]', host).click();
  return true;
}
let noteEdit = null;
async function editNoteInline(g, { isNew, listen } = {}) {
  if (noteEdit) noteEdit.commit();
  const grp = groups().find(x => x.g === g); if (!grp) return false;
  const find = () => $(`.ib.mynote [data-anchor="nt:${CSS.escape(g)}"]`);
  let box = find();
  if (!box) { if (!isNew) { await setNotesShown([g], true); box = find(); } }
  if (!box) { if (!isNew) noteSheet({ g, listen }); return false; } // a note on commentary or a study has no box in the text
  const host = box.closest('.ib.mynote'), old = grp.n || '';
  host.classList.add('editing'); box.removeAttribute('data-anchor');
  box.innerHTML = `<textarea class="ntin" rows="2" aria-label="Note" placeholder="Write a note. **bold**, *italic*, ==highlight==, and references like John 3:16 become links."></textarea>
    <div class="ntrow"><button type="button" class="btn rec" data-ntmic>${ICON.mic}<span>Dictate</span></button><span class="hint" data-ntstate></span>${isNew ? '' : '<button type="button" class="btn" data-ntdel>Delete</button>'}</div>`;
  const ta = $('textarea', box), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px'; };
  ta.value = old; grow(); ta.addEventListener('input', grow);
  let closed = false;
  const finish = async keep => {
    if (closed) return; closed = true; noteEdit = null; stopDictation();
    const n = ta.value.trim();
    if (keep && n) { if (n !== old) { S.ann.forEach(a => { if (a.g === g) a.n = n; }); save(); if (isNew) { toast('Note saved'); nudgeSignIn(); } } }
    else if (isNew) { S.ann = S.ann.filter(a => a.g !== g); delete (S.set.noteOv || {})[g]; }
    await render();
  };
  noteEdit = { commit: () => finish(true) };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
  });
  host.addEventListener('focusout', () => setTimeout(() => { if (!closed && !host.contains(document.activeElement)) finish(true); }, 0));
  $('[data-ntmic]', box).addEventListener('mousedown', e => e.preventDefault());
  $('[data-ntmic]', box).onclick = e => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; grow(); }, e.currentTarget, $('[data-ntstate]', box));
  const del = $('[data-ntdel]', box);
  if (del) { del.addEventListener('mousedown', e => e.preventDefault()); del.onclick = () => { closed = true; noteEdit = null; stopDictation(); const before = S.ann; S.ann = S.ann.filter(a => a.g !== g); save(); render(); toast('Note deleted', 'Undo', () => { S.ann = before; save(); render(); toast('Note restored'); }); }; }
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  if (listen) $('[data-ntmic]', box).click();
  return true;
}
function noteSheet({ targets: t, g, verse, listen }) {
  const existing = g ? groups().find(x => x.g === g) : null;
  if (verse && chap?.verses) { const id = `${chap.b}.${chap.c}.${verse}`; t = [{ a: id, s: 0, e: plain(chap.verses[verse - 1]).length }]; t.q = plain(chap.verses[verse - 1]); }
  const quote = existing ? existing.q : t?.q;
  openSheet(existing ? 'Edit note' : 'New note', `<p class="quote">${esc(quote || '')}</p>
    <textarea id="ntext" autofocus placeholder="Write a note. **bold**, *italic*, ==highlight==, and references like John 3:16 or G3056 become links.">${esc(existing?.n || '')}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn rec" id="nmic">${ICON.mic}<span>Dictate</span></button><span class="hint" id="nmicstate" style="margin:0"></span></div>
    <div class="preview prose" id="nprev"></div>
    <div class="row end">${existing ? '<button class="btn" id="ndel">Delete</button>' : ''}<button class="btn primary" id="nsave">Save note</button></div>`);
  const ta = $('#ntext'), pv = $('#nprev');
  let nc = existing ? noteColor(existing) : (HILITES.includes(S.set.toolColor.hl) ? S.set.toolColor.hl : 'yellow');
  const upd = () => {
    pv.className = 'preview prose notebg'; pv.style.setProperty('--nc', `var(--sw-${nc})`);
    pv.innerHTML = ta.value.trim() ? rich(ta.value) : '<span class="hint">Preview</span>';
    $$('[data-nc]', sheet).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nc === nc)));
  };
  ta.addEventListener('input', upd); upd();
  $('#nmic').onclick = () => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; upd(); }, $('#nmic'), $('#nmicstate'));
  $('#nsave').onclick = () => {
    const n = ta.value.trim(); if (!n) return toast('Write something first');
    if (existing) S.ann.forEach(a => { if (a.g === g) { a.n = n; a.c = nc; } });
    else { const gg = uid(); for (const x of t) S.ann.push({ id: uid(), g: gg, a: x.a, s: x.s, e: x.e, k: 'note', n, c: nc, q: t.q, t: Date.now() }); }
    save(); closeSheet(); render(); toast('Note saved'); nudgeSignIn();
  };
  if (existing) $('#ndel').onclick = () => { S.ann = S.ann.filter(a => a.g !== g); save(); closeSheet(); render(); toast('Note deleted'); };
  if (listen) $('#nmic').click();
}

/* ---------- speech to text ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopDictation() { if (rec) { try { rec.stop(); } catch {} rec = null; } $$('.btn.rec.live, .ico.on').forEach(b => b.classList.remove('live', 'on')); }
function dictate(onText, btn, state) {
  if (rec) { stopDictation(); return; }
  if (!SR) { toast('Voice typing needs a browser with speech recognition, such as Chrome, Edge or Safari.'); return; }
  try { rec = new SR(); } catch { toast('Voice typing is not available here.'); return; }
  rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true;
  let finalText = '';
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) { finalText = r[0].transcript.trim(); onText(finalText); } else interim += r[0].transcript; }
    if (state) state.textContent = interim ? '… ' + interim : 'Listening';
  };
  rec.onerror = e => { toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone access is blocked. Allow it in your browser, or open the hosted app.' : 'Voice typing stopped: ' + e.error); stopDictation(); if (state) state.textContent = ''; };
  rec.onend = () => { if (state) state.textContent = ''; stopDictation(); };
  try { rec.start(); btn?.classList.add(btn.classList.contains('ico') ? 'on' : 'live'); if (state) state.textContent = 'Listening'; } catch { toast('Could not start the microphone.'); rec = null; }
}

/* ---------- read aloud (text to speech) ---------- */
const speech = window.__speech = { on: false, paused: false, v: 1, tok: 0 };
const synth = window.speechSynthesis;
function voices() { return synth ? synth.getVoices().filter(v => /^en/i.test(v.lang)) : []; }
// The page follows the reading; scroll away yourself and it waits 10 seconds before following again.
let userScrollT = 0;
['wheel', 'touchmove', 'keydown'].forEach(t => addEventListener(t, e => { if (speech.on && (t !== 'keydown' || ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))) userScrollT = Date.now(); }, { passive: true }));
const followOK = () => Date.now() - userScrollT > 10000;
function highlightSpeaking() { $$('.vb.speaking').forEach(e => e.classList.remove('speaking')); const el = $('#v' + speech.v); if (el) { el.classList.add('speaking'); if (followOK()) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } $('#aulabel').textContent = label(cur.b, cur.c, speech.v); }
// iPhone: speech follows the silent switch unless the page declares it plays audio. Say so, and hold the session open with a silent clip.
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
function claimAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  try { if (!speech.keep) { const a = new Audio(SILENT_WAV); a.loop = true; a.setAttribute('playsinline', ''); speech.keep = a; } speech.keep.play().catch(() => {}); } catch {}
}
function releaseAudio() { try { speech.keep?.pause(); } catch {} }
function readState(msg) { const el = $('#aulabel'); if (el) el.textContent = label(cur.b, cur.c, speech.v) + (msg ? ' · ' + msg : ''); }
/* Human recording (free BSB reading from LibriVox, public domain): data/audio/timings.json says where each verse starts. */
let TIM = null;
const recOn = () => !!(TIM && !cur.bk && TIM.t[cur.b]?.[cur.c] && !S.set.voice && !speech.recBad);
function recLoad() { getJSON('data/audio/timings.json').then(t => { if (t?.t) TIM = t; }); }
function recChapter() { const [n, arr] = TIM.t[cur.b][cur.c]; return { n, arr, url: (TIM.base || `https://archive.org/download/${TIM.item}/`) + TIM.files[n] }; }
function recEnd(n, arr) { // where this chapter stops in its file: the next chapter's start, else the end of the file
  const bk = Object.keys(TIM.t).flatMap(b => Object.entries(TIM.t[b]).filter(([, x]) => x[0] === n).map(([c, x]) => x[1][0])).filter(t => t > arr[0]);
  return bk.length ? Math.min(...bk) : (TIM.dur[n] || 1e9);
}
function recAudio() {
  if (speech.au) return speech.au;
  const a = speech.au = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', '');
  a.addEventListener('timeupdate', () => {
    if (!speech.on || !speech.rec || speech.paused) return;
    const { arr, end } = speech.rec, t = a.currentTime;
    if (t >= end - 0.05) { speech.v = chap.verses.length + 1; return speakVerse(); }
    let i = 0; while (i + 1 < arr.length && arr[i + 1] <= t + 0.1) i++;
    if (i + 1 !== speech.v) { speech.v = i + 1; highlightSpeaking(); readState('recording'); }
  });
  a.addEventListener('ended', () => { if (speech.on && speech.rec) { speech.v = chap.verses.length + 1; speakVerse(); } });
  a.addEventListener('error', () => { if (!speech.on || !speech.rec) return; toast('Could not load the recording, so the system voice will read instead.'); speech.recBad = true; speech.rec = null; speakVerse(); });
  return a;
}
function playRec() {
  const { n, arr, url } = recChapter(), a = recAudio(), at = arr[Math.min(speech.v, arr.length) - 1] || 0;
  speech.rec = { n, arr, end: recEnd(n, arr) };
  highlightSpeaking(); readState('recording');
  const seek = () => { if (Math.abs(a.currentTime - at) > 1.2) a.currentTime = at; a.playbackRate = +S.set.rate || 1; a.play().catch(e => { if (e.name === 'NotAllowedError') toast('Tap play to start the recording.'); }); };
  if (speech.auUrl !== url) { speech.auUrl = url; a.src = url; a.play().catch(() => {}); a.addEventListener('loadedmetadata', function f() { a.removeEventListener('loadedmetadata', f); seek(); }); }
  else seek();
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: label(cur.b, cur.c, speech.v), artist: 'Berean Standard Bible', album: 'Notation Bible' }); navigator.mediaSession.setActionHandler('previoustrack', () => jump(-1)); navigator.mediaSession.setActionHandler('nexttrack', () => jump(1)); navigator.mediaSession.setActionHandler('play', () => $('#apause').click()); navigator.mediaSession.setActionHandler('pause', () => $('#apause').click()); } catch {} }
}
function speakVerse(delay = 0) {
  if (!speech.on || !chap?.verses) return;
  if (speech.v > chap.verses.length) {
    if (cur.bk) { // a book: on to its next chapter
      if (speech.sleepCh) { toast('Sleep timer: reading stopped at the end of the chapter.'); return stopReading(); }
      if (S.set.cont && chap.book && cur.c < chap.book.ch.length) { speech.v = 1; speech.wait = true; goBook(cur.bk, cur.c + 1); return; }
      return stopReading();
    }
    if (speech.sleepCh) { toast('Sleep timer: reading stopped at the end of the chapter.'); return stopReading(); }
    const nx = nextOf(cur.b, cur.c);
    if (S.set.cont && nx && M.books[nx.b]?.[nx.c]) { speech.v = 1; speech.wait = true; go(nx.b, nx.c); return; }
    return stopReading();
  }
  if (recOn()) return playRec();
  speech.rec = null; try { speech.au?.pause(); } catch {}
  highlightSpeaking();
  const u = new SpeechSynthesisUtterance(plain(chap.verses[speech.v - 1]).replace(/\bLORD\b/g, 'Lord'));
  u.rate = +S.set.rate || 1; const vv = voices().find(v => v.voiceURI === S.set.voice); if (vv) u.voice = vv;
  u.lang = vv?.lang || 'en-US'; // without a language Safari can stay silent
  speech.u = u; // keep a reference: a spoken utterance that is garbage-collected never reports its end, and reading stalls
  const tok = ++speech.tok;
  clearTimeout(speech.dog);
  u.onstart = () => { clearTimeout(speech.dog); readState('speaking'); };
  speech.dog = setTimeout(() => { if (speech.on && tok === speech.tok && !synth.speaking) { readState('no sound: ' + (synth.getVoices().length) + ' voices'); toast('Nothing is being read. Turn the volume up and the silent switch off (side of an iPhone), then try again.'); } }, 4500);
  u.onend = () => { if (speech.on && tok === speech.tok && !speech.paused) { speech.v++; speakVerse(); } };
  u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') { toast('Read aloud stopped: ' + e.error); readState('error ' + e.error); stopReading(); } };
  const fire = () => { if (!speech.on || tok !== speech.tok) return; try { synth.resume(); } catch {} synth.speak(u); };
  // right after cancel() Chrome and Safari drop a new utterance, so wait a moment; the first one from a tap goes at once, inside the tap
  delay ? setTimeout(fire, delay) : fire();
}
function startReading(v) {
  if (!synth) return toast('Read aloud needs a browser with speech synthesis.');
  if (!chap?.verses) return toast('Nothing to read in this chapter yet.');
  if (!recOn()) claimAudio(); const busy = synth.speaking || synth.pending; synth.cancel(); Object.assign(speech, { on: true, paused: false, v: v || 1 });
  $('#audiobar').hidden = false; markbar.hidden = true; setPauseIcon(); $('#arate').value = String(S.set.rate);
  speakVerse(busy ? 150 : 0);
}
function stopReading() { releaseAudio(); try { speech.au?.pause(); } catch {} speech.rec = null; speech.on = false; speech.tok++; clearTimeout(speech.dog); synth?.cancel(); $('#audiobar').hidden = true; $$('.vb.speaking').forEach(e => e.classList.remove('speaking')); setSleep(0); }
const setPauseIcon = () => { $('#apause').innerHTML = speech.paused ? ICON.play : ICON.pause; $('#apause').setAttribute('aria-label', speech.paused ? 'Resume' : 'Pause'); };
function jump(d) { if (!speech.on) return; speech.tok++; synth?.cancel(); speech.paused = false; setPauseIcon(); speech.v = Math.max(1, speech.v + d); speakVerse(150); }
$('#apause').onclick = () => { if (speech.paused) { speech.rec ? speech.au.play().catch(() => {}) : synth.resume(); speech.paused = false; } else { speech.rec ? speech.au.pause() : synth.pause(); speech.paused = true; } setPauseIcon(); };
$('#astop').onclick = stopReading;
$('#aprev').onclick = () => jump(-1); $('#anext').onclick = () => jump(1);
// Sleep timer: stop reading after a while, or at the end of this chapter
function setSleep(v) {
  clearTimeout(speech.sleepT); clearInterval(speech.sleepTick); speech.sleepCh = v === 'ch'; speech.sleepAt = 0;
  const sel = $('#asleep'); if (sel) { sel.value = String(v); [...sel.options].forEach(o => { o.textContent = o.dataset.t ||= o.textContent; }); }
  if (+v > 0) {
    speech.sleepAt = Date.now() + v * 60000;
    speech.sleepT = setTimeout(() => { if (speech.on) { stopReading(); toast('Sleep timer: reading stopped.'); } setSleep(0); }, v * 60000);
    const opt = sel?.selectedOptions[0];
    speech.sleepTick = setInterval(() => { const m = Math.max(1, Math.ceil((speech.sleepAt - Date.now()) / 60000)); if (opt) opt.textContent = `Stops in ${m} min`; }, 30000);
  }
}
$('#asleep').onchange = e => { setSleep(e.target.value); if (e.target.value !== '0') toast(e.target.value === 'ch' ? 'Reading will stop at the end of this chapter.' : `Reading will stop in ${e.target.value >= 60 ? '1 hour' : e.target.value + ' minutes'}.`); };
$('#arate').onchange = e => { S.set.rate = +e.target.value; save(); if (speech.on) jump(0); };

/* ---------- settings ---------- */
/* ---------- Credits: every author, text and data source the app uses ---------- */
const VIA = {
  helloao: ['HelloAO Free Use Bible API', 'https://bible.helloao.org'],
  crosswire: ['CrossWire Bible Society SWORD modules', 'https://crosswire.org/sword/'],
  sermonindex: ['SermonIndex.net', 'https://www.sermonindex.net/commentary/'],
  ccel: ['Christian Classics Ethereal Library', 'https://ccel.org'],
  pillar: ['pillar-commentary-data (MIT licence)', 'https://github.com/thefrenchpressed/pillar-commentary-data'],
  aquifer: ['Bible Aquifer', 'https://github.com/BibleAquifer/SILOpenTranslatorsNotes'],
};
const CM_VIA = { jfb: 'helloao', 'matthew-henry': 'helloao', tyndale: 'helloao', calvin: 'helloao', gill: 'helloao', barnes: 'helloao', geneva: 'helloao',
  meyer: 'pillar', 'treasury-of-david': 'crosswire', 'spurgeon-expositions': 'sermonindex', poole: 'sermonindex', pulpit: 'sermonindex',
  ellicott: 'sermonindex', maclaren: 'sermonindex', 'spurgeon-sermons': 'ccel', 'sil-otn': 'aquifer' };
// every commentary pack, so Credits are complete even when the catalogue cannot be reached
const PACK_CREDITS = {"matthew-henry": {"name": "Matthew Henry", "about": "Commentary on the Whole Bible (1706–21). Warm, devotional and practical.", "license": "Public domain"}, "tyndale": {"name": "Tyndale Open Study Notes", "about": "Modern study-Bible notes.", "license": "CC BY-SA 4.0", "credit": "Tyndale Open Study Notes © 2022 Tyndale House Publishers, licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0). Free at tyndaleopenresources.com."}, "calvin": {"name": "John Calvin", "about": "Calvin's Commentaries (1540s–1560s), on the books he wrote about.", "license": "Public domain"}, "gill": {"name": "John Gill", "about": "Exposition of the Entire Bible (1746–63). A Baptist scholar's verse-by-verse commentary, rich in Hebrew, Greek and rabbinic learning.", "license": "Public domain"}, "barnes": {"name": "Barnes' Notes", "about": "Albert Barnes, Notes on the New Testament (1832–51). Plain and clear.", "license": "Public domain"}, "geneva": {"name": "Geneva Bible Notes (1599)", "about": "The marginal notes of the 1599 Geneva Bible.", "license": "Public domain"}, "meyer": {"name": "F. B. Meyer", "about": "Through the Bible Day by Day (1914–18). Short devotional readings.", "license": "Public domain"}, "treasury-of-david": {"name": "Spurgeon's Treasury of David", "about": "C. H. Spurgeon's exposition of the Psalms (1869–85).", "license": "Public domain"}, "spurgeon-expositions": {"name": "Spurgeon's Expositions", "about": "C. H. Spurgeon's comments as he read Scripture aloud to his congregation, verse by verse, with his commentary on Matthew, The Gospel of the Kingdom (1893). Compiled by SermonIndex.", "license": "Public domain"}, "spurgeon-sermons": {"name": "Spurgeon's Sermons", "about": "The New Park Street and Metropolitan Tabernacle Pulpit (1855–1917): every sermon, under the verse it preaches on. Text from CCEL.", "license": "Public domain"}, "poole": {"name": "Matthew Poole", "about": "Annotations upon the Holy Bible (1683–85).", "license": "Public domain"}, "pulpit": {"name": "Pulpit Commentary", "about": "The Pulpit Commentary (1880–1919), exposition.", "license": "Public domain"}, "ellicott": {"name": "Ellicott's Commentary", "about": "Commentary for English Readers (1878–84).", "license": "Public domain"}, "maclaren": {"name": "MacLaren's Expositions", "about": "Alexander MacLaren, Expositions of Holy Scripture (1904–10): sermons on passages.", "license": "Public domain"}, "sil-otn": {"name": "SIL Open Translator's Notes", "about": "Verse-by-verse notes written for Bible translators, following the Berean Standard Bible's wording: what the Greek and Hebrew mean, how sentences connect, other ways to say each phrase. 36 books so far.", "license": "CC BY-SA 4.0", "credit": "Open Translator's Notes © 2024 SIL International (opentn.bible), licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0); data from Bible Aquifer. Reformatted for Notation Bible; this pack is shared under the same license."}};
const DV_VIA = { 'spurgeon-morning-evening': 'crosswire', 'faiths-checkbook': 'ccel' };
const ext = (t, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
const via = k => VIA[k] ? ` Text via ${ext(...VIA[k])}.` : '';
function creditsHTML() {
  const li = (name, body) => `<li><b>${esc(name)}</b> ${body}</li>`;
  const grp = (title, items) => items.length ? `<h4>${title}</h4><ul class="credits">${items.join('')}</ul>` : '';
  const versions = typeof allVersions === 'function' ? allVersions().filter(v => v.id !== 'bsb') : [];
  const have = new Set((M.layers.commentary || []).map(c => c.id));
  const cms = [...(M.layers.commentary || []), ...Object.entries(PACK_CREDITS).filter(([id]) => !have.has(id)).map(([id, c]) => ({ id, ...c }))];
  return `<details class="creditsbox" id="credits"><summary><h3>Credits</h3></summary>
  <p class="hint">Notation Bible is built on the work of many people. Thank you to every translator, author, editor and project below.</p>
  ${grp('The Bible', [
    li('Berean Standard Bible (BSB)', `The Holy Bible, Berean Standard Bible, BSB, is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com and the Berean Bible Translation Committee. Dedicated to the public domain on April 30, 2023. Text, headings, footnotes and the interlinear translation tables from ${ext('BereanBible.com', 'https://berean.bible')}.`),
    ...versions.map(v => li(v.name, esc(v.credit || v.license || ''))),
  ])}
  ${grp('Original languages', [
    li('Greek and Hebrew lexicons', `STEPBible.org brief lexicons (TBESG, TBESH) by Tyndale House, Cambridge, licensed ${ext('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')}. ${ext('stepbible.org', 'https://www.stepbible.org')}`),
    li("Strong's numbers", 'James Strong, Exhaustive Concordance of the Bible (1890), public domain.'),
  ])}
  ${grp('Cross references', [
    li('Treasury of Scripture Knowledge', `Compiled in the 19th century (R. A. Torrey edition), public domain; matched phrase by phrase to the BSB by ${ext('CrossReferences.org', 'https://github.com/CrossReferences-org/bible-cross-references')}, licensed CC BY 4.0.`),
    li('OpenBible.info cross references', `By ${ext('OpenBible.info', 'https://www.openbible.info/labs/cross-references/')}, licensed CC BY.`),
  ])}
  ${grp('Commentaries', cms.map(c => li(c.name, `${esc(c.about || '')} ${esc(c.credit || c.license || '')}.${via(CM_VIA[c.id])}`.replace(/\.\./g, '.'))))}
  ${grp('Devotionals', DEVOS().map(d => li(d.name, `${esc(d.about || '')} Public domain.${via(DV_VIA[d.id])}`)))}
  ${M.ttb ? grp('Audio', [li('Thru the Bible with Dr. J. Vernon McGee', `© Thru the Bible Radio Network, ${ext('ttb.org', 'https://ttb.org')}. Episodes are listed by ${ext('OnePlace', 'https://www.oneplace.com/ministries/thru-the-bible-with-j-vernon-mcgee/')} and play from Thru the Bible's own podcast feed; nothing is copied. The way to list them follows ${ext('optio50/Thru-The-Bible', 'https://github.com/optio50/Thru-The-Bible')}.`)]) : ''}
  ${grp('Books', [
    li('Creeds, confessions and catechisms', `Public-domain texts from ${ext('Creeds.json', 'https://github.com/NonlinearFruit/Creeds.json')} by NonlinearFruit (Unlicense); only texts it marks public domain are included.`),
    li('Import from Gutenberg', `Free public-domain books from ${ext('Project Gutenberg', 'https://www.gutenberg.org')}, prepared by its volunteers; searched and fetched through this site.`),
    li('PDF reader', `${ext('pdf.js', 'https://github.com/mozilla/pdf.js')} by Mozilla, Apache License 2.0. Your own PDFs and ePubs stay on your device.`),
  ])}
  ${grp('Verse addresses', [li('Bible Numbers 1.0', `The numeric verse address standard used here (John 3:16 = 43:003:016), by Adam (adamjyo) for Notation Bible. Specification and data dedicated to the public domain (CC0 1.0). ${ext('github.com/adamjyo/biblenumbers', BN_SPEC)}`)])}
  ${grp('Study tools', [
    li("Easton's Bible Dictionary", `M. G. Easton (1897), public domain; data from ${ext('eastons-bible-dictionary-json', 'https://github.com/garydavenport73/eastons-bible-dictionary-json')} (MIT licence).`),
    li("Nave's Topical Bible and Torrey's New Topical Textbook", `Orville J. Nave (1896) and R. A. Torrey (1897), public domain; data from ${ext('topical-bible-search', 'https://github.com/j86schroeder/topical-bible-search')} (MIT licence).`),
    li('Bible places', `${ext('OpenBible.info Bible Geocoding Data', 'https://github.com/openbibleinfo/Bible-Geocoding-Data')}, licensed CC BY 4.0.`),
    li('Parallel texts (KJV, ASV, WEB, YLT)', `Public domain; text via ${ext('scrollmapper/bible_databases', 'https://github.com/scrollmapper/bible_databases')} (MIT licence).`),
  ])}
  ${grp('Fonts', [
    li('Sofia Sans Extra Condensed', 'Lettersoup (Botio Nikoltchev and Ani Petrova).'),
    li('Source Serif 4 and Source Sans 3', 'Frank Grießhammer and Paul D. Hunt for Adobe.'),
    li('IBM Plex Sans', 'Mike Abbink and Bold Monday for IBM.'),
    li('Gentium Book Plus', 'Victor Gaultney and SIL International.'),
    li('Noto Serif Hebrew', 'Google.'),
    li('Architects Daughter', 'Kimberly Geswein.'),
    li('Caveat', 'Impallari Type.'),
    `<li class="hint">All under the SIL Open Font License 1.1, served by Google Fonts.</li>`,
  ])}
  ${grp('Collections that made the texts available', Object.values(VIA).map(([t, u]) => `<li>${ext(t, u)}</li>`))}
  </details>`;
}
function openSettings() {
  const L = S.set.layers;
  const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-set="${name}" data-val="${v}" aria-pressed="${String(val) === String(v)}">${t}</button>`).join('')}</div>`;
  const vs = voices();
  const vers = myVersions(), more = allVersions().length > vers.length;
  openSheet('Settings', `<div class="set">
    <h3 class="setg">Text</h3>
    <div><label for="bver">Version</label><select id="bver">${vers.map(x => `<option value="${esc(x.id)}" ${x.id === ver().id ? 'selected' : ''}>${esc(x.abbr)} · ${esc(x.name)}</option>`).join('')}</select>
      <p class="hint">${ver().strongs === 'inferred' ? `Strong’s numbers in the ${esc(ver().abbr)} are inferred word by word from the KJV and WEB, so a few may be missing or approximate. ` : ''}${isBSB() ? '' : 'Strong’s numbers, the concordance and search use this version. The interlinear lines up the Greek or Hebrew under this version’s words; footnotes are the BSB’s. Highlights stay with the version they were made in; notes show in every version. '}<button class="linkbtn" data-store="bible">${more ? 'Get more versions in Resources' : 'Bible versions in Resources'}</button></p></div>
    <div><label for="sz">Text size</label><div class="range"><input id="sz" type="range" min="15" max="40" step="1" value="${S.set.size}"><output id="szo">${S.set.size}px</output></div></div>
    <div><label>Layout</label>${seg('layout', S.set.layout, [['para', 'Paragraph'], ['verse', 'Verse by verse']])}<p class="hint">In paragraph layout, inline notes and layers break the text only where they appear.</p></div>
    <div><label>Verse numbers</label>${seg('nums', S.set.nums, [[true, 'Show'], [false, 'Hide']])}</div>
    <div><label>Verse addresses</label>${seg('addr', showBN() ? 'bn' : 'trad', [['trad', 'Traditional'], ['bn', 'Bible Numbers']])}<p class="hint">Traditional writes <b>John 3:16</b>; Bible Numbers write the same verse as <b>43:003:016</b> (book : chapter : verse) everywhere in the app: the passage bar, verse panels, cross references, commentary, search and copied verses. Links like <code>#43:003:016</code> and searches for them work either way. <a href="${BN_SPEC}" target="_blank" rel="noopener">The standard</a>.</p></div>
    <h3 class="setg">Look</h3>
    <div><label>Appearance</label>${seg('theme', S.set.theme, [['dark', 'Dark'], ['light', 'Light'], ['system', 'Match system']])}</div>
    <div><label>High contrast</label>${seg('contrast', !!S.set.contrast, [[false, 'Off'], [true, 'On']])}<p class="hint">Brighter text, stronger lines and colours, for easier reading.</p></div>
    <div><label>Bigger buttons</label>${seg('big', !!S.set.big, [[false, 'Off'], [true, 'On']])}<p class="hint">Larger menu items, buttons and labels, easier to see and tap.</p></div>
    <div><label>Highlights and markup</label>${seg('markup', S.set.markup, [[true, 'Show'], [false, 'Hide']])}</div>
    ${window.top !== window || innerWidth >= 900 ? `<div><label>iPad view</label>${seg('ipad', !!S.set.ipad, [[false, 'Off'], [true, 'On']])}<p class="hint">Shows the mobile layout in an iPad frame, so you can see it on a computer. Use the mouse where you would use a finger.</p></div>` : ''}
    <div><label>Welcome tour</label><button class="btn" data-tourstart>Show the welcome tour again</button></div>
    <h3 class="setg">Read aloud</h3>
    <div><label for="voice">Voice</label><select id="voice"><option value="">Human recording (when available)</option><option value="sys" ${S.set.voice === 'sys' ? 'selected' : ''}>Computer voice, system default</option>${vs.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === S.set.voice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}</select></div>
    <div><label>When a chapter ends</label>${seg('cont', S.set.cont, [[true, 'Keep reading'], [false, 'Stop']])}</div>
    ${OFF.on ? `<h3 class="setg">Offline</h3><div><p class="hint" id="offst" style="margin:0">${offlineText()}</p></div>` : ''}
    <details class="setmore"><summary>How each layer shows</summary>
    ${LAYERS.map(l => `<div class="lrow"><span>${l.name}</span><small>${l.help}</small>${seg('layer:' + l.k, L[l.k], l.modes.map(m => [m, l.labels[m]]))}</div>`).join('')}
    ${compareList().length ? `<div><label>Compare with</label>${seg('compareTr', compareId(), compareList().map(t => [t.id, t.abbr]))}<p class="hint">${esc(trName(compareId())?.name || '')}. Turn on with the Compare layer.</p></div>` : ''}
    ${M.layers.tsk ? `<div><label>Cross references from</label>${seg('xrefSrc', useTSK() ? 'tsk' : 'openbible', [['tsk', 'Treasury of Scripture Knowledge'], ['openbible', 'OpenBible.info']])}<p class="hint">${useTSK() ? 'Grouped by the words in the verse they explain.' : 'A single list, ranked by readers’ votes.'}</p></div>` : ''}
    </details>
    <p class="hint">${esc(ver().name)}: ${esc(ver().credit || ver().license || '')}${isBSB() ? '' : ` Paragraph breaks follow the BSB.`} Full acknowledgements are under Credits below.</p>
  </div>
    ${creditsHTML()}`);
  $('#sz').oninput = e => { S.set.size = +e.target.value; $('#szo').textContent = S.set.size + 'px'; reader.style.setProperty('--size', S.set.size + 'px'); save(); };
  $('#voice').onchange = e => { S.set.voice = e.target.value; speech.recBad = false; save(); };
  $('#bver').onchange = e => setVersion(e.target.value, true);
  if (OFF.on) navigator.serviceWorker.controller?.postMessage({ type: 'nb-status' });
}
// the top bar's version dropdown: full names, abbreviations on a phone
const phoneMQ = matchMedia('(max-width: 600px)');
function verPicker() {
  const hv = $('#hver'); if (!hv) return;
  hv.hidden = !!cur.bk;
  const short = phoneMQ.matches;
  hv.innerHTML = myVersions().map(x => `<option value="${esc(x.id)}"${x.id === ver().id ? ' selected' : ''}>${esc(short ? x.abbr : x.name)}</option>`).join('') + `<option value="+more">${short ? 'More…' : 'Get more versions…'}</option>`;
  hv.title = ver().name;
}
phoneMQ.addEventListener?.('change', verPicker);
function openVersions() { // the top bar's (BSB): switch between your versions
  const vs = myVersions();
  openSheet('Version', `<ul class="store">${vs.map(x => `<li class="sitem"><div><b>${esc(x.name)}</b><span>${esc(x.abbr)}</span></div>${x.id === ver().id ? '<span class="sgot">Reading</span>' : `<button class="btn" data-setver="${esc(x.id)}">Read</button>`}</li>`).join('')}</ul>
    <p class="hint"><button class="linkbtn" data-store="bible">Get more versions in Load Resources</button></p>`);
}
function setVersion(id, reopen) {
  S.set.version = id; save();
  render().then(() => { if (!menu.hidden) renderMenu(); if (reopen) openSettings(); });
}
sheet.addEventListener('click', e => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  const name = b.dataset.set, raw = b.dataset.val, val = raw === 'true' ? true : raw === 'false' ? false : raw;
  if (name === 'ipad') { S.set.ipad = val; save(); closeSheet(); return ipadView(val); }
  if (name === 'preset') { Object.assign(S.set.layers, PRESETS[val]); S.set.noteOv = {}; S.set.cmOv = {}; }
  else if (name.startsWith('layer:')) { S.set.layers[name.slice(6)] = val; if (name === 'layer:notes') S.set.noteOv = {}; if (name === 'layer:commentary') S.set.cmOv = {}; }
  else S.set[name] = val;
  if (name === 'theme' || name === 'contrast' || name === 'big') applyTheme();
  const y = $('#sheetbody').scrollTop; save(); render(); openSettings(); $('#sheetbody').scrollTop = y;
});

/* ---------- iPad view: the whole app, at iPad size, inside a device frame (a page inside a page, so the mobile layout really applies) ---------- */
function ipadView(on) {
  if (window.top !== window) { parent.postMessage({ nbIpad: on }, location.origin); return; } // inside the frame: ask the outer page
  if (!on) { location.reload(); return; } // back to the plain page, which re-reads what the frame saved
  if ($('#ipadview')) return;
  const land = () => !!S.set.ipadLand, W = () => land() ? 1180 : 820, H = () => land() ? 820 : 1180, BZ = 24;
  const v = document.createElement('div'); v.id = 'ipadview';
  v.innerHTML = `<div class="ipbar"><button id="iprot" type="button">Rotate</button><button id="ipexit" type="button">Exit iPad view</button></div><div class="ipwrap"><div class="ipdev"><iframe title="Notation Bible on an iPad" src="${esc(location.href)}" allow="autoplay; clipboard-write"></iframe></div></div>`;
  document.body.appendChild(v);
  const fr = v.querySelector('iframe'), dev = v.querySelector('.ipdev'), wrap = v.querySelector('.ipwrap');
  const fit = () => {
    const w = W(), h = H(), k = Math.min(1, (innerWidth - 40) / (w + BZ * 2), (innerHeight - 80) / (h + BZ * 2));
    fr.style.width = w + 'px'; fr.style.height = h + 'px'; dev.style.width = w + BZ * 2 + 'px'; dev.style.height = h + BZ * 2 + 'px';
    dev.style.transform = `scale(${k})`; wrap.style.width = (w + BZ * 2) * k + 'px'; wrap.style.height = (h + BZ * 2) * k + 'px';
  };
  fit(); addEventListener('resize', fit);
  v.querySelector('#iprot').onclick = () => { S.set.ipadLand = !S.set.ipadLand; save(); fit(); };
  v.querySelector('#ipexit').onclick = () => { S.set.ipad = false; save(); location.reload(); };
  fr.addEventListener('load', () => fr.contentWindow?.focus());
}
addEventListener('message', e => { if (e.origin === location.origin && window.top === window && e.data && 'nbIpad' in e.data) { S.set.ipad = !!e.data.nbIpad; save(); ipadView(S.set.ipad); } });

/* ---------- NoteTree: a passage centred on a letter page with free canvas around it ---------- */
// Canvas units are CSS px at 96/in: 3 in margin + 8.5 x 11 in page + 3 in margin.
const NTW = 3 * 96 * 2 + 816, NTH = 1056, PAGE_X = 288, PAGE_W = 816;
const ntEl = $('#nt'), ntCanvas = $('#ntcanvas'), ntInk = $('#ntink'), ntBoxes = $('#ntboxes');
const canEditTrees = () => matchMedia('(min-width: 700px)').matches; // desktops and tablets; phones view only
let nt = null, ntTool = 'pen', ntScale = 1, ntHist = [], ntFut = [], ntSaveT;
S.trees = S.trees || {};
const treeKey = (b, c, f, t) => `${b}.${c}.${f}-${t}`;
const treeLabel = k => { const [b, c, r] = k.split('.'); const [f, t] = r.split('-'); return label(b, c, f + (t !== f ? '–' + t : '')); };
const treeHas = (b, c, v) => Object.entries(S.trees).filter(([k, x]) => k.startsWith(`${b}.${c}.`) && v >= x.from && v <= x.to && (x.strokes.length || x.boxes.length));
function openNoteTree(from, to) {
  if (!chap?.verses) return toast('Open a chapter with text first');
  const n = chap.verses.length; from = Math.max(1, Math.min(from, n)); to = Math.max(from, Math.min(to, n));
  const key = treeKey(chap.b, chap.c, from, to);
  nt = S.trees[key] ? JSON.parse(JSON.stringify(S.trees[key])) : { b: chap.b, c: chap.c, from, to, strokes: [], boxes: [] };
  nt.key = key; ntHist = []; ntFut = [];
  closeSheet(); closeMenu(); markbar.hidden = true; if (tool) setTool(tool);
  const edit = canEditTrees();
  ntEl.classList.toggle('readonly', !edit); ntEl.hidden = false; document.body.classList.add('nt-open');
  $('#ntref').textContent = treeLabel(key) + (edit ? '' : ' · view only on phones');
  const opts = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  $('#ntfrom').innerHTML = opts; $('#ntto').innerHTML = opts; $('#ntfrom').value = from; $('#ntto').value = to;
  $('#ntfrom').disabled = $('#ntto').disabled = !edit;
  $$('[data-ntc]', ntEl).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ntc === S.set.color)));
  $('#ntpencil').hidden = !(navigator.maxTouchPoints > 0 || ntPencil); setPencilOnly(ntPencil, true);
  ntSetTool(edit ? ntTool : 'view'); ntRenderText(); ntRender(); ntFit();
}
function closeNoteTree() { ntFlush(); ntEl.hidden = true; document.body.classList.remove('nt-open'); nt = null; render(); }
function ntRenderText() {
  const vs = chap.verses.slice(nt.from - 1, nt.to);
  $('#nttext').innerHTML = `<p class="ntcap">${esc(treeLabel(nt.key))}</p>` + vs.map((toks, i) => {
    const n = nt.from + i, id = `${chap.b}.${chap.c}.${n}`;
    return `<span class="v" data-anchor="${id}"><sup class="vn" data-skip>${n}</sup>${toks.map(t => typeof t === 'string' ? esc(t) : lord(t[0])).join('')}</span> `;
  }).join('');
  applyMarks();
  // shrink the type until the passage fits inside the page's 1-inch margins
  const box = $('#nttext'); let size = 24; box.style.fontSize = size + 'px';
  while (box.scrollHeight > NTH - 192 && size > 11) box.style.fontSize = --size + 'px';
}
const ntPath = p => { // smooth a point list into a quadratic curve
  if (p.length < 3) return `M${p[0][0]} ${p[0][1]}L${(p[1] || p[0])[0] + .1} ${(p[1] || p[0])[1]}`;
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${p[i][0]} ${p[i][1]} ${(p[i][0] + p[i + 1][0]) / 2} ${(p[i][1] + p[i + 1][1]) / 2}`;
  return d + `L${p[p.length - 1][0]} ${p[p.length - 1][1]}`;
};
// Pen strokes are drawn as filled outlines so their width follows Apple Pencil pressure
// (points are [x, y, pressure]; mouse and finger strokes have no pressure and draw at an even width).
const PEN_W = 3.2;
function inkOutline(pts, W = PEN_W) {
  const n = pts.length, pr = i => { // pressure, smoothed over neighbours so the edge doesn't wobble
    let t = 0, c = 0; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { t += pts[k][2] ?? .5; c++; } return t / c;
  };
  const half = i => W * (.3 + 1.4 * pr(i)) / 2;
  if (n < 2) { const [x, y] = pts[0], r = half(0); return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const w = half(i); L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  const f = v => Math.round(v * 10) / 10, side = q => q.slice(1, -1).map((p, i) => `Q${f(p[0])} ${f(p[1])} ${f((p[0] + q[i + 2][0]) / 2)} ${f((p[1] + q[i + 2][1]) / 2)}`).join('') + `L${f(q[q.length - 1][0])} ${f(q[q.length - 1][1])}`;
  const Rr = R.slice().reverse(), re = half(n - 1), rs = half(0);
  return `M${f(L[0][0])} ${f(L[0][1])}${side(L)}A${f(re)} ${f(re)} 0 0 1 ${f(Rr[0][0])} ${f(Rr[0][1])}${side(Rr)}A${f(rs)} ${f(rs)} 0 0 1 ${f(L[0][0])} ${f(L[0][1])}Z`;
}
const strokeSVG = s => s.tool === 'hl'
  ? `<path data-id="${s.id}" class="nths ${s.c === 'black' ? 'tc-black' : ''}" d="${ntPath(s.p)}" style="stroke:${s.c === 'black' ? 'currentColor' : `var(--sw-${s.c})`}"/>`
  : `<path data-id="${s.id}" class="ntpf tc-${s.c}" d="${inkOutline(s.p)}"/>`;
function ntRender() {
  ntInk.innerHTML = nt.strokes.map(strokeSVG).join('');
  ntBoxes.innerHTML = nt.boxes.map(x => `<div class="ntbox" data-id="${x.id}" style="left:${x.x}px;top:${x.y}px;width:${x.w}px">
    <div class="ntgrip" title="Drag to move" aria-hidden="true"></div><button class="ntdel" data-boxdel="${x.id}" aria-label="Delete text box">×</button>
    <div class="ntbody tc-${x.c}" ${ntEl.classList.contains('readonly') ? '' : 'contenteditable="true"'} spellcheck="true" aria-label="Text box">${esc(x.text).replace(/\n/g, '<br>')}</div></div>`).join('');
}
function ntSave() { if (!nt) return; const { key, ...rest } = nt; if (rest.strokes.length || rest.boxes.length) S.trees[key] = rest; else delete S.trees[key]; save(); }
function ntFlush() { clearTimeout(ntSaveT); if (nt) ntSave(); }
const ntSnap = () => JSON.stringify({ strokes: nt.strokes, boxes: nt.boxes });
function ntPush() { ntHist.push(ntSnap()); if (ntHist.length > 60) ntHist.shift(); ntFut = []; }
function ntRestore(s) { const o = JSON.parse(s); nt.strokes = o.strokes; nt.boxes = o.boxes; ntRender(); ntSave(); }
function ntSetTool(t) {
  ntTool = t; ntEl.dataset.tool = t;
  $$('[data-nt]', ntEl).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nt === t)));
}
function ntSetScale(s) {
  ntScale = Math.max(.25, Math.min(3, s));
  ntCanvas.style.transform = `scale(${ntScale})`;
  $('#ntsize').style.width = NTW * ntScale + 'px'; $('#ntsize').style.height = NTH * ntScale + 'px';
  $('#ntzoom').textContent = Math.round(ntScale * 100) + '%';
}
function ntFit() { const r = $('#ntscroll').getBoundingClientRect(); ntSetScale(Math.min((r.width - 32) / NTW, (r.height - 32) / NTH)); }
const ntPoint = e => { const r = ntCanvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / ntScale * 10) / 10, Math.round((e.clientY - r.top) / ntScale * 10) / 10]; };
// eraser: removes any stroke that comes within a few points of the path the eraser travels
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function ntEraseAt(e) {
  const p = ntPoint(e), prev = ntDraw?.last || p; if (ntDraw) ntDraw.last = p;
  const n = Math.max(1, Math.ceil(Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 4));
  const samples = Array.from({ length: n + 1 }, (_, i) => [prev[0] + (p[0] - prev[0]) * i / n, prev[1] + (p[1] - prev[1]) * i / n]);
  const hits = nt.strokes.filter(s => {
    const r = s.tool === 'hl' ? 14 : 8;
    return samples.some(q => s.p.length === 1 ? Math.hypot(q[0] - s.p[0][0], q[1] - s.p[0][1]) < r : s.p.some((a, i) => i && segDist(q, s.p[i - 1], a) < r));
  });
  if (!hits.length) return;
  if (!ntDraw?.pushed) { ntPush(); if (ntDraw) ntDraw.pushed = true; }
  nt.strokes = nt.strokes.filter(s => !hits.includes(s)); ntRender(); ntSave();
}
let ntDraw = null;
// Apple Pencil: once a pen is seen, only the pen draws. Fingers scroll (one) and pinch-zoom (two), and a
// resting palm is ignored while the pen is down.
let ntPencil = !!S.set.pencilOnly, penDown = false;
const fingers = new Map();
const capture = e => { try { ntInk.setPointerCapture(e.pointerId); } catch {} };
function setPencilOnly(on, quiet) {
  ntPencil = on; S.set.pencilOnly = on; save();
  $('#ntpencil').setAttribute('aria-pressed', String(on));
  if (!quiet) toast(on ? 'Pencil only: Apple Pencil draws, fingers scroll and zoom' : 'Fingers draw too');
}
const pressureOf = e => e.pointerType === 'pen' && e.pressure > 0 ? Math.round(e.pressure * 100) / 100 : undefined;
const ntPointP = e => { const p = ntPoint(e), pr = pressureOf(e); if (pr !== undefined) p.push(pr); return p; };
function fingerGesture(e, phase) {
  if (phase === 'down') { fingers.set(e.pointerId, [e.clientX, e.clientY]); capture(e); return; }
  if (phase === 'up') { fingers.delete(e.pointerId); return; }
  const prev = fingers.get(e.pointerId); if (!prev) return;
  const sc = $('#ntscroll');
  if (fingers.size === 1) { sc.scrollLeft -= e.clientX - prev[0]; sc.scrollTop -= e.clientY - prev[1]; }
  else if (fingers.size === 2) { // pinch: zoom by the change in distance between the two fingers
    const [o] = [...fingers].filter(([id]) => id !== e.pointerId).map(([, v]) => v);
    const d0 = Math.hypot(prev[0] - o[0], prev[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    if (d0 > 10) ntSetScale(ntScale * d1 / d0);
  }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
}
ntInk.addEventListener('pointerdown', e => {
  if (!nt || ntEl.classList.contains('readonly')) return;
  if (e.pointerType === 'pen' && !ntPencil) setPencilOnly(true);
  if (e.pointerType === 'touch' && ntPencil) { e.preventDefault(); if (!penDown) fingerGesture(e, 'down'); return; } // palm or finger
  $('#nthover').hidden = true;
  const tool = e.buttons & 32 ? 'eraser' : ntTool; // a stylus's eraser end erases
  if (tool === 'text') {
    e.preventDefault();
    if (document.activeElement?.matches('.ntbody')) { document.activeElement.blur(); return; } // first tap just finishes the box being typed in
    ntPush();
    const [x, y] = ntPoint(e), id = uid();
    nt.boxes.push({ id, x: Math.min(x, NTW - 240), y: Math.min(y - 14, NTH - 60), w: 240, text: '', c: S.set.color });
    ntRender(); ntBoxes.querySelector(`[data-id="${id}"] .ntbody`).focus(); return; // iPadOS Scribble can handwrite straight into it
  }
  if (tool === 'eraser') { e.preventDefault(); capture(e); ntDraw = { erase: true, id: e.pointerId }; penDown = e.pointerType === 'pen'; ntEraseAt(e); return; }
  if (tool !== 'pen' && tool !== 'hl') return;
  e.preventDefault(); capture(e); ntPush(); penDown = e.pointerType === 'pen';
  const s = { id: uid(), tool, c: S.set.color, p: [ntPointP(e)] };
  nt.strokes.push(s); ntInk.insertAdjacentHTML('beforeend', strokeSVG(s));
  ntDraw = { s, el: ntInk.lastElementChild, id: e.pointerId };
});
ntInk.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && ntPencil) { if (!penDown) fingerGesture(e, 'move'); return; }
  if (e.pointerType === 'pen' && !e.buttons && !ntDraw) return ntHover(e); // Pencil hovering above the screen
  if (!ntDraw || e.pointerId !== ntDraw.id) return;
  if (ntDraw.erase) return ntEraseAt(e);
  const co = e.getCoalescedEvents?.();
  for (const ev of co && co.length ? co : [e]) { // the Pencil reports up to 240 points a second
    const p = ntPointP(ev), last = ntDraw.s.p[ntDraw.s.p.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1.2) ntDraw.s.p.push(p);
  }
  ntDraw.el.setAttribute('d', ntDraw.s.tool === 'hl' ? ntPath(ntDraw.s.p) : inkOutline(ntDraw.s.p));
});
const ntEnd = e => {
  if (e.pointerType === 'touch' && ntPencil) { fingerGesture(e, 'up'); return; }
  if (ntDraw && e.pointerId === ntDraw.id) { ntDraw = null; penDown = false; ntSave(); }
};
ntInk.addEventListener('pointerup', ntEnd); ntInk.addEventListener('pointercancel', ntEnd);
ntInk.addEventListener('pointerleave', () => { $('#nthover').hidden = true; });
function ntHover(e) { // a ring the size and colour of the nib, under a hovering Pencil
  const h = $('#nthover'), [x, y] = ntPoint(e), d = ntTool === 'hl' ? 22 : ntTool === 'eraser' ? 16 : PEN_W * 2.2;
  if (!['pen', 'hl', 'eraser'].includes(ntTool)) { h.hidden = true; return; }
  h.hidden = false; h.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;--hc:${ntTool === 'eraser' ? 'var(--soft)' : `var(--sw-${S.set.color})`}`;
}
// text boxes: type, drag by the grip, resize from the corner, delete
ntBoxes.addEventListener('focusin', e => { if (e.target.matches('.ntbody')) { ntPush(); e.target.closest('.ntbox').classList.add('editing'); } });
ntBoxes.addEventListener('focusout', e => {
  if (!e.target.matches('.ntbody')) return;
  const box = e.target.closest('.ntbox'), x = nt?.boxes.find(b => b.id === box.dataset.id); box.classList.remove('editing');
  if (box.contains(getSelection().anchorNode)) getSelection().removeAllRanges(); // don't leave the typed text selected
  if (x) { x.text = e.target.innerText.replace(/\n$/, ''); x.w = Math.round(box.offsetWidth); if (!x.text.trim()) { nt.boxes = nt.boxes.filter(b => b !== x); ntRender(); } ntSave(); }
});
ntBoxes.addEventListener('input', e => { const box = e.target.closest('.ntbox'), x = nt?.boxes.find(b => b.id === box.dataset.id); if (x) { x.text = e.target.innerText; clearTimeout(ntSaveT); ntSaveT = setTimeout(ntSave, 400); } });
ntBoxes.addEventListener('pointerdown', e => {
  if (!nt || ntEl.classList.contains('readonly')) return;
  const box = e.target.closest('.ntbox'); if (!box) return;
  const x = nt.boxes.find(b => b.id === box.dataset.id);
  if (ntTool === 'eraser') { e.preventDefault(); ntPush(); nt.boxes = nt.boxes.filter(b => b !== x); ntRender(); ntSave(); return; }
  if (!e.target.matches('.ntgrip')) return;
  e.preventDefault(); ntPush(); e.target.setPointerCapture(e.pointerId);
  const start = ntPoint(e), ox = x.x, oy = x.y;
  const mv = ev => { const p = ntPoint(ev); x.x = Math.max(0, Math.min(NTW - 60, ox + p[0] - start[0])); x.y = Math.max(0, Math.min(NTH - 30, oy + p[1] - start[1])); box.style.left = x.x + 'px'; box.style.top = x.y + 'px'; };
  const up = () => { e.target.removeEventListener('pointermove', mv); e.target.removeEventListener('pointerup', up); ntSave(); };
  e.target.addEventListener('pointermove', mv); e.target.addEventListener('pointerup', up);
});
const boxRO = new ResizeObserver(es => { for (const en of es) { const x = nt?.boxes.find(b => b.id === en.target.dataset.id); const w = en.target.offsetWidth; if (x && w && Math.abs(x.w - w) > 2) { x.w = Math.round(w); clearTimeout(ntSaveT); ntSaveT = setTimeout(ntSave, 400); } } });
new MutationObserver(() => ntBoxes.querySelectorAll('.ntbox').forEach(b => boxRO.observe(b))).observe(ntBoxes, { childList: true });
ntEl.addEventListener('click', e => {
  const t = e.target, q = s => t.closest(s);
  if (q('#ntclose')) return closeNoteTree();
  if (q('#ntpencil')) return setPencilOnly(!ntPencil);
  if (q('[data-nt]')) return ntSetTool(q('[data-nt]').dataset.nt);
  if (q('[data-ntc]')) { S.set.color = q('[data-ntc]').dataset.ntc; save(); renderToolbar(); $$('[data-ntc]', ntEl).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ntc === S.set.color))); if (ntTool === 'select' || ntTool === 'eraser') ntSetTool('pen'); return; }
  if (q('#ntundo')) { if (ntHist.length) { ntFut.push(ntSnap()); ntRestore(ntHist.pop()); } return; }
  if (q('#ntredo')) { if (ntFut.length) { ntHist.push(ntSnap()); ntRestore(ntFut.pop()); } return; }
  if (q('#ntzoomin')) return ntSetScale(ntScale * 1.2);
  if (q('#ntzoomout')) return ntSetScale(ntScale / 1.2);
  if (q('#ntfit')) return ntFit();
  if (q('#ntclear')) { if (!nt.strokes.length && !nt.boxes.length) return; ntPush(); nt.strokes = []; nt.boxes = []; ntRender(); ntSave(); toast('Cleared. Undo brings it back.'); return; }
  if (q('[data-boxdel]')) { ntPush(); nt.boxes = nt.boxes.filter(b => b.id !== q('[data-boxdel]').dataset.boxdel); ntRender(); ntSave(); return; }
  if (q('[data-note]')) return noteEditor({ g: q('[data-note]').dataset.note });
});
$('#ntfrom').onchange = $('#ntto').onchange = () => { ntFlush(); const f = +$('#ntfrom').value, t = +$('#ntto').value; openNoteTree(Math.min(f, t), Math.max(f, t)); };
$('#ntscroll').addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); ntSetScale(ntScale * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
addEventListener('resize', () => { if (nt) ntFit(); });
document.addEventListener('keydown', e => {
  if (!nt || e.target.closest('input, textarea, select, [contenteditable]') || !sheet.hidden) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); return closeNoteTree(); }
  if (ntEl.classList.contains('readonly')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopImmediatePropagation(); return $(e.shiftKey ? '#ntredo' : '#ntundo').click(); }
  const k = { v: 'select', p: 'pen', h: 'hl', t: 'text', e: 'eraser' }[e.key.toLowerCase()];
  if (k && !e.ctrlKey && !e.metaKey) { e.stopImmediatePropagation(); ntSetTool(k); }
}, true);
function openTreesList() {
  const list = Object.entries(S.trees);
  openSheet('NoteTrees', (canEditTrees() ? '' : '<p class="hint" style="margin-top:0">On a phone NoteTrees open to view. Edit them on a tablet or computer.</p>') +
    (list.length ? `<ul class="list">${list.map(([k, x]) => `<li><button data-tree="${esc(k)}"><b>${esc(treeLabel(k))}</b><span class="meta">${x.strokes.length} stroke${x.strokes.length === 1 ? '' : 's'} · ${x.boxes.length} text box${x.boxes.length === 1 ? '' : 'es'}</span></button></li>`).join('')}</ul>`
      : `<p class="empty"><b>No NoteTrees yet</b>${canEditTrees() ? 'Tap a verse and choose NoteTree, or select verses and press NoteTree.' : 'Make one on a tablet or computer.'}</p>`));
}
async function openTree(k) {
  const [b, c, r] = k.split('.'), [f, t] = r.split('-').map(Number);
  if (chap?.b !== b || chap?.c !== +c) { go(b, c); await new Promise(res => { const w = () => chap?.b === b && chap?.c === +c ? res() : setTimeout(w, 50); w(); }); }
  openNoteTree(f, t);
}

/* ---------- study resources: translations, topics, places, dictionary ---------- */
const STOP = new Set('a an and are as at be but by for from had has have he her him his i in is it its of on or our she so that the their them then there they this to was we were what when which who will with you your all not no shall unto upon thee thou thy ye lord god'.split(' '));
let topicIdx = null, placeIdx = null, dictIdx = null;
const loadTopics = async () => topicIdx ??= Object.fromEntries(((await getJSON('data/topics/index.json')) || []).map(t => [t[0], t]));
const loadPlaces = async () => placeIdx ??= (await getJSON('data/places/index.json')) || {};
async function loadDict() {
  if (dictIdx) return dictIdx;
  const d = (await getJSON('data/dictionary/easton.json')) || {};
  dictIdx = { d, lower: Object.fromEntries(Object.keys(d).map(k => [k.toLowerCase(), k])) };
  return dictIdx;
}
async function versePanelExtras(b, c, n, text) {
  const box = $('#vpx'); if (!box) return;
  const key = `${c}:${n}`, parts = [];
  // the verse in every other translation
  const trs = compareList().filter(t => t.books.includes(b));
  if (trs.length) {
    const vs = await Promise.all(trs.map(async t => [t, (await getTr(t.id, b))?.[c]?.[n - 1]]));
    const rows = vs.filter(([, v]) => v).map(([t, v]) => `<div class="cmp"><b title="${esc(t.name)}">${esc(t.abbr)}</b><span>${lord(v)}</span></div>`).join('');
    if (rows) parts.push(`<h3>Compare translations</h3><div class="cmps">${rows}</div>`);
  }
  // topical Bibles
  if (M.layers.topics) {
    const [idx, vmap] = await Promise.all([loadTopics(), bookData('topics/v', b)]);
    const ids = (vmap?.[key] || []).filter(id => idx[id]);
    if (ids.length) parts.push(`<h3>Topics · Nave's &amp; Torrey's</h3><div class="chips">${ids.map(id => `<button class="chip" data-topic="${esc(id)}">${esc(idx[id][1])}<small>${idx[id][2] === 'nave' ? 'Nave' : 'Torrey'}</small></button>`).join('')}</div>`);
  }
  // places
  if (M.layers.places) {
    const [idx, vmap] = await Promise.all([loadPlaces(), bookData('places/v', b)]);
    const ids = (vmap?.[key] || []).filter(id => idx[id]);
    if (ids.length) parts.push(`<h3>Places</h3><ul class="list places">${ids.map(id => placeRow(idx[id])).join('')}</ul><p class="hint">Locations: OpenBible.info Bible Geocoding Data (CC BY 4.0)</p>`);
  }
  // Easton's entries for names and key words in the verse
  if (M.layers.dictionary) {
    const { d, lower } = await loadDict(), seen = new Set(), hits = [];
    const words = text.replace(/[’']s\b/g, '').match(/[A-Za-z][A-Za-z-]+/g) || [];
    for (let i = 0; i < words.length && hits.length < 8; i++) {
      for (const cand of [words[i] + ' ' + (words[i + 1] || ''), words[i]]) {
        const k = lower[cand.toLowerCase()];
        if (k && !seen.has(k) && !STOP.has(cand.toLowerCase()) && (cand[0] === cand[0].toUpperCase() || cand.length > 4)) { seen.add(k); hits.push(k); break; }
      }
    }
    if (hits.length) parts.push(`<h3>Easton's Bible Dictionary</h3>${hits.map(k => `<details class="dict"><summary>${esc(k)}</summary><div class="prose" data-anchor="dx:${esc(k)}">${d[k].map(rich).join('')}</div></details>`).join('')}`);
  }
  if (!$('#vpx')) return;
  box.innerHTML = parts.join(''); applyMarks();
}
function placeRow(p) {
  const [name, slug, ll] = p, [lon, lat] = (ll || '').split(',');
  const map = ll ? `<a href="https://www.openstreetmap.org/?mlat=${lat}&amp;mlon=${lon}#map=10/${lat}/${lon}" target="_blank" rel="noopener">Map</a>` : '';
  const info = slug ? `<a href="https://www.openbible.info/geo/ancient/${encodeURIComponent(slug)}" target="_blank" rel="noopener">About</a>` : '';
  return `<li class="prow"><b>${esc(name)}</b><span class="meta">${ll ? `${(+lat).toFixed(3)}°, ${(+lon).toFixed(3)}°` : 'Location uncertain'} ${map} ${info}</span></li>`;
}
async function openTopic(id, back) {
  const shard = (id.replace(/^(nave|torrey)-/, '').replace(/[^a-z]/g, '')[0]) || 'x';
  const t = (await getJSON(`data/topics/t/${shard}.json`))?.[id];
  if (!t) return toast('Topic not found');
  const [name, src, rows, see] = t;
  openSheet(name, `<p class="hint" style="margin-top:0">${src === 'nave' ? "Nave's Topical Bible" : "Torrey's New Topical Textbook"} · ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}</p>
    <ul class="list topic">${rows.map(([text, refs]) => `<li><span class="tt">${esc(text.replace(/\s+(?:[1-3]\s?)?[A-Z][a-z]{0,5}\.?\s+\d+:\d+.*$/, '').replace(/^[\s.,;:-]+/, '') || text)}</span><span class="meta">${refs.map(r => rich(r).replace(/^<p>|<\/p>$/g, '')).join(' · ')}</span></li>`).join('')}</ul>
    ${see?.length ? `<p class="hint">See also: ${see.map(esc).join(', ')}</p>` : ''}`, back);
}

/* ---------- reading plans ---------- */
const PLANS = [
  { id: 'bible-year', short: 'Bible in a year', name: 'Whole Bible in a year', days: 365, books: () => BOOKS },
  { id: 'ot-nt-year', short: 'OT and NT in a year', name: 'Old and New Testament together, one year', days: 365, split: true },
  { id: 'nt-90', short: 'NT in 90 days', name: 'New Testament in 90 days', days: 90, books: () => BOOKS.filter(b => b.t === 'nt') },
  { id: 'gospels-30', short: 'Gospels in 30 days', name: 'The four Gospels in 30 days', days: 30, books: () => BOOKS.filter(b => ['matthew', 'mark', 'luke', 'john'].includes(b.id)) },
  { id: 'psalms-proverbs', short: 'Psalms and Proverbs', name: 'Psalms and Proverbs in a month', days: 31, books: () => BOOKS.filter(b => ['psalms', 'proverbs'].includes(b.id)) },
];
const chaptersOf = bs => bs.flatMap(b => Array.from({ length: b.ch }, (_, i) => ({ b: b.id, c: i + 1, w: Object.keys(M.books[b.id] || {}).length ? (M.books[b.id][i + 1] || 25) : 25 })));
function splitDays(chs, days) { // balance days by verse count, keeping order
  const total = chs.reduce((a, x) => a + x.w, 0), out = Array.from({ length: days }, () => []); let acc = 0;
  for (const x of chs) { const d = Math.min(days - 1, Math.floor((acc + x.w / 2) / total * days)); out[d].push(x); acc += x.w; }
  return out;
}
function planDays(p) {
  if (!p.split) return splitDays(chaptersOf(p.books()), p.days);
  const ot = splitDays(chaptersOf(BOOKS.filter(b => b.t === 'ot')), p.days), nt = splitDays(chaptersOf(BOOKS.filter(b => b.t === 'nt')), p.days);
  return ot.map((d, i) => d.concat(nt[i]));
}
function rangeLabel(day) {
  const groups = []; for (const x of day) { const g = groups[groups.length - 1]; if (g && g.b === x.b && g.e === x.c - 1) g.e = x.c; else groups.push({ b: x.b, s: x.c, e: x.c }); }
  return groups.map(g => ({ text: `${g.b === 'psalms' ? (g.s === g.e ? 'Psalm' : 'Psalms') : BY[g.b].name} ${g.s}${g.e > g.s ? '–' + g.e : ''}`, href: hashOf(g.b, g.s) }));
}
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const dayIndex = start => Math.floor((today() - new Date(start + 'T00:00:00')) / 864e5);
function openPlans() {
  const P = S.plan && PLANS.find(p => p.id === S.plan.id);
  if (!P) {
    const off = S.set.planOff && PLANS.find(p => p.id === S.set.planOff.id);
    openSheet('Reading plans', `${off ? `<p class="row"><button class="btn primary" id="planresume">Resume ${esc(off.name)}</button></p>` : ''}<p class="hint" style="margin-top:0">Pick a plan. Days are balanced by length, and progress is saved on this device.</p><ul class="list">${PLANS.map(p => `<li><button data-plan="${p.id}"><b>${esc(p.name)}</b><span class="meta">${p.days} days</span></button></li>`).join('')}</ul>`);
    if (off) $('#planresume').onclick = () => { S.plan = S.set.planOff; S.set.planOff = null; save(); openPlans(); };
    return;
  }
  const days = planDays(P), done = new Set(S.plan.done || []), di = Math.max(0, Math.min(days.length - 1, dayIndex(S.plan.start)));
  const pct = Math.round(done.size / days.length * 100), behind = [...Array(di).keys()].filter(i => !done.has(i));
  const dayRow = i => `<li class="pday${done.has(i) ? ' done' : ''}"><button class="pcheck" data-pday="${i}" aria-pressed="${done.has(i)}" aria-label="Mark day ${i + 1} ${done.has(i) ? 'not done' : 'done'}">${done.has(i) ? '✓' : ''}</button><b>Day ${i + 1}</b><span>${rangeLabel(days[i]).map(r => `<a class="ref" href="${r.href}">${esc(r.text)}</a>`).join(', ')}</span></li>`;
  openSheet(P.name, `<div class="pbar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <p class="hint" style="margin-top:6px">${done.size} of ${days.length} days read · ${pct}%${behind.length ? ` · ${behind.length} day${behind.length > 1 ? 's' : ''} to catch up` : ''}</p>
    <h3>Today · day ${di + 1}</h3><ul class="list plan">${dayRow(di)}</ul>
    ${behind.length ? `<h3>Catch up</h3><ul class="list plan">${behind.slice(-7).map(dayRow).join('')}</ul>` : ''}
    <h3>Coming up</h3><ul class="list plan">${[...Array(6).keys()].map(k => di + 1 + k).filter(i => i < days.length).map(dayRow).join('')}</ul>
    <div class="row end"><button class="btn" id="planpause">Pause plan</button><button class="btn" id="planreset">Change plan</button></div>`);
  $('#planreset').onclick = () => { S.plan = null; S.set.planOff = null; save(); openPlans(); };
  $('#planpause').onclick = () => { S.set.planOff = S.plan; S.plan = null; save(); openPlans(); toast('Plan paused. Your progress is kept; resume it from Reading plans.'); };
}

/* ---------- global clicks ---------- */
document.addEventListener('click', async e => {
  const t = e.target;
  const q = s => t.closest(s);
  if (q('#nt')) return; // NoteTree handles its own clicks
  if (q('.ib.mynote.editing')) return; // writing a note in place
  if (q('[data-more]')) { const m = q('[data-more]'); m.previousElementSibling?.classList.remove('long'); m.remove(); return; }
  if (q('[data-store]')) { closeMenu(); return openStore(q('[data-store]').dataset.store); }
  if (q('[data-get]')) return storeGet(q('[data-get]').dataset.get);
  if (q('[data-drop]')) return storeDrop(q('[data-drop]').dataset.drop);
  if (q('[data-cmsel],[data-stsel],[data-plsel]')) return; // a dropdown: its change event does the work
  if (q('[data-copybn]')) { const n = q('[data-copybn]').dataset.copybn; return doCopy(n).then(ok => toast(ok ? `Copied ${n}` : 'Could not copy')); }
  if (q('[data-ttb]')) return playTTB(q('[data-ttb]').dataset.ttb);
  if (q('[data-ttbclose]')) { $('#ttbplayer')?.remove(); return; }
  if (q('[data-devo]')) { const [id, dd, sl] = q('[data-devo]').dataset.devo.split('|'); closeMenu(); return openDevotional(id, dd, sl); }
  if (q('[data-groups]')) { closeMenu(); return openGroups(); }
  if (q('[data-acct]')) return openAccount();
  if (q('#sheet') && (q('[data-gcreate],[data-gjoin],[data-gshare],[data-gleave],[data-gremove],[data-grename],[data-gcopy],[data-gshow]'))) return groupAction(e);
  if (q('[data-tourstart]')) { closeSheet(); return startTour(0); }
  if (q('#menubtn')) return menu.hidden ? openMenu() : closeMenu(true);
  if (menu.contains(t) && q('[data-cmsel],[data-stsel],[data-plsel]')) return; // dropdowns stay open in the menu
  if (q('[data-plopen]')) { closeMenu(); return openPlans(); }
  if (menu.contains(t) && q('.mdd') && !q('[data-layer]')) return; // a click beside a row's dropdown and toggle does nothing
  if (menu.contains(t)) {
    if (q('[data-layer]')) return toggleLayer(q('[data-layer]').dataset.layer);
    closeMenu();
    if (q('#playbtn')) return speech.on ? stopReading() : startReading(cur.v || 1);
    if (q('#treesbtn')) return openTreesList();
    if (q('#plansbtn')) return openPlans();
    if (q('#storebtn')) return openStore();
    if (q('#acctbtn')) return openAccount();
  } else closeMenu();
  if (q('#refbtn')) return cur.bk ? openBookToc() : openPicker();
  if (q('[data-setver]')) { closeSheet(); return setVersion(q('[data-setver]').dataset.setver); }
  if (q('[data-test]')) return openPicker(q('[data-test]').dataset.test);
  if (q('[data-book]')) return openChapters(q('[data-book]').dataset.book);
  if (q('[data-ch]')) { const x = q('[data-ch]'); closeSheet(); return go(x.dataset.b, x.dataset.ch); }
  if (q('#prev')) { if (cur.bk) return cur.c > 1 && goBook(cur.bk, cur.c - 1); const p = prevOf(cur.b, cur.c); return p && go(p.b, p.c); }
  if (q('#next')) { if (cur.bk) return chap?.book && cur.c < chap.book.ch.length && goBook(cur.bk, cur.c + 1); const p = nextOf(cur.b, cur.c); return p && go(p.b, p.c); }
  if (q('[data-bktoc]')) return openBookToc();
  if (q('.bktoc a') || q('.sitem a[href^="#book/"]') || q('.sgot a[href^="#book/"]')) closeSheet(); // a chapter or book picked: the link opens it
  if (q('[data-bkpages]')) return openPages();
  if (q('[data-mybooks]')) { closeMenu(); return openMyBooks(); }
  if (q('[data-bkstoredrop]')) { const id = q('[data-bkstoredrop]').dataset.bkstoredrop, t = myBooks().find(b => b.id === id)?.title || 'The book'; return dropBook(id).then(() => { if (cur.bk === id) location.hash = S.last && !S.last.startsWith('#book/') ? S.last : '#john-1'; storeBooks('books'); toast(`${t} removed from My books. Your highlights and notes in it are kept.`); }); }
  if (q('[data-bkdrop]')) { const id = q('[data-bkdrop]').dataset.bkdrop; return dropBook(id).then(() => { if (cur.bk === id) location.hash = S.last && !S.last.startsWith('#book/') ? S.last : '#john-1'; openMyBooks(); }); }
  if (q('[data-bkget]')) return getFreeBook(q('[data-bkget]').dataset.bkget);
  if (q('[data-gutenberg]')) return openGutenberg();
  if (q('[data-gtimp]')) return gtImport(+q('[data-gtimp]').dataset.gtimp, q('[data-gtimp]'));
  if (q('#hsearch')) return fsearch && !fsearch.hidden ? closeSearch() : openSearch();
  if (q('#studybtn')) return openStudies();
  if (q('#savedbtn')) return openSaved();
  if (q('#setbtn')) return openSettings();
  if (q('#home')) { e.preventDefault(); return cur.bk ? goBook(cur.bk, cur.c) : go(cur.b, cur.c); }
  if (q('[data-saved]')) { SV.f = q('[data-saved]').dataset.saved; $$('[data-saved]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.saved === SV.f))); return refreshSaved(); }
  if (q('[data-svc]')) { SV.c = q('[data-svc]').dataset.svc; $$('[data-svc]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.svc === SV.c))); return refreshSaved(); }
  if (q('[data-journal]')) return saveJournal();
  if (q('[data-backup]')) return saveBackup();
  if (q('[data-tree]')) { e.preventDefault(); return openTree(q('[data-tree]').dataset.tree); }
  if (q('[data-topic]')) { const v = sheet.hidden ? null : $('#sheettitle').textContent; return openTopic(q('[data-topic]').dataset.topic, v && /:\d+$/.test(v) ? () => versePanel(+v.split(':').pop()) : null); }
  if (q('[data-plan]')) { S.plan = { id: q('[data-plan]').dataset.plan, start: today().toISOString().slice(0, 10), done: [] }; save(); return openPlans(); }
  if (q('[data-pday]')) { const i = +q('[data-pday]').dataset.pday, d = new Set(S.plan.done); d.has(i) ? d.delete(i) : d.add(i); S.plan.done = [...d]; save(); return openPlans(); }
  if (q('.plan a.ref')) { closeSheet(); return; }
  if (q('[data-ntopen]')) { const v = +q('[data-ntopen]').dataset.ntopen; return openNoteTree(v, v); }
  if (q('[data-open]')) return openAnchor(q('[data-open]').dataset.open);
  if (q('[data-study]')) return openStudy(q('[data-study]').dataset.study);
  if (q('[data-cmkey]')) { e.preventDefault(); return toggleCm(q('[data-cmkey]').dataset.cmkey.split('|')); }
  if (q('[data-note]')) { e.preventDefault(); return noteEditor({ g: q('[data-note]').dataset.note }); }
  if (tool === 'pen' && q('#reader') && !q('.mynote .npen')) return; // drawing: taps on the page don't open panels
  if (tool && q('[data-anchor]') && getSelection().isCollapsed && !q('a, button, [role=button], .vn')) return toolTap(e, t);
  // a note box: click its words to write in it. Clicking the highlighted words it hangs on shows or hides it.
  if (!tool && q('.ib.mynote:not(.editing)') && getSelection().isCollapsed && !q('a, button, [role=button]')) { const g = $('[data-anchor^="nt:"]', q('.ib.mynote'))?.dataset.anchor.slice(3); if (g) return editNoteInline(g); }
  if (!tool && q('mark[data-aid]') && getSelection().isCollapsed && toggleNotesOnMark(q('mark[data-aid]'))) { e.preventDefault(); return; }
  if (q('[data-read]')) { const v = +q('[data-read]').dataset.read; closeSheet(); return startReading(v); }
  if (q('[data-newnote]')) return noteEditor({ verse: +q('[data-newnote]').dataset.newnote });
  if (q('[data-voicenote]')) return noteEditor({ verse: +q('[data-voicenote]').dataset.voicenote, listen: true });
  if (q('[data-copy]')) { const n = +q('[data-copy]').dataset.copy; const txt = `${label(chap.b, chap.c, n)} (${ver().abbr})${showBN() ? ` · ${tradLabel(chap.b, chap.c, n)}` : ''}\n${plain(chap.verses[n - 1])}`; try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch { toast('Copying is blocked here. Select the text and copy it instead.'); } return; }
  if (q('a.ref') && sheet.contains(t)) return closeSheet();
  if (q('.list a') && sheet.contains(t)) return closeSheet();
  if (q('.sref, .words [data-s]')) { const s = q('[data-s]').dataset.s; const panelV = sheet.hidden ? null : $('#sheettitle').textContent; return lexPanel(s, panelV && /:\d+$/.test(panelV) ? () => versePanel(+panelV.split(':').pop()) : null); }
  if (!reader.contains(t)) return;
  if (!getSelection().isCollapsed) return;
  if (q('[data-panel]')) { e.preventDefault(); return versePanel(+q('[data-panel]').dataset.panel); }
  const L = S.set.layers;
  if ((L.strongs !== 'off' || L.interlinear !== 'off') && q('.tag, .sn, .il')) return lexPanel(q('[data-s]').dataset.s);
  if (q('.v')) return versePanel(+q('.v').dataset.v);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('span[role=button]')) { e.preventDefault(); e.target.click(); return; }
  if (e.target.matches('input, textarea, select')) { if (e.key === 'Escape') closeSheet(); return; }
  if (e.key === 'Escape') { if (notePop) closeNotePop(); else if (!menu.hidden) closeMenu(true); else if (!sheet.hidden) closeSheet(); else if (pane !== 'main') { pane = 'main'; renderToolbar(); } else if (tool) setTool(tool); else { markbar.hidden = true; getSelection().removeAllRanges(); } }
  else if (!sheet.hidden) return;
  else if (e.key === 'ArrowLeft') $('#prev').click();
  else if (e.key === 'ArrowRight') $('#next').click();
  else if (e.key === '/') { e.preventDefault(); openSearch(); }
});
window.addEventListener('hashchange', () => {
  closeNotePop();
  const h = parseHash(location.hash); if (!h) return;
  const changed = h.b !== cur.b || h.bk !== cur.bk || h.c !== cur.c;
  cur = h; S.last = location.hash; save();
  if (speech.on && changed && !speech.wait) stopReading();
  render().then(() => { if (speech.wait) { speech.wait = false; speakVerse(); } });
});

/* ---------- reader accounts (only when served by the WordPress plugin) ----------
   Readers sign in to a Notation Bible account (separate from WordPress users). Their
   settings, highlights, notes, NoteTrees, reading plan and place are saved to it and merged
   across devices with a three-way merge against the last copy both sides agreed on:
   whichever side changed an item wins, and an item deleted on either side stays deleted. */
var ACCT = { api: (window.NB_CONFIG && window.NB_CONFIG.api) || '', signups: !!(window.NB_CONFIG && window.NB_CONFIG.signups), reader: null, rev: 0, timer: 0, busy: false, again: false, applying: false, status: '', synced: 0 };
const SYNC_KEY = 'notationbible:sync';
const jeq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const docOf = () => ({ set: S.set, ann: S.ann, trees: S.trees || {}, plan: S.plan || null, last: S.last || '' });
const byId = a => Object.fromEntries((Array.isArray(a) ? a : []).filter(x => x && x.id).map(x => [x.id, x]));
function mergeKeyed(B, L, R) {
  const out = {};
  for (const k of new Set([...Object.keys(L), ...Object.keys(R)])) {
    const inB = k in B, inL = k in L, inR = k in R;
    if (inB && (!inL || !inR)) continue; // deleted on one side
    out[k] = !inB ? (inL ? L[k] : R[k]) : jeq(L[k], B[k]) ? R[k] : L[k];
  }
  return out;
}
function merge3(B, L, R) {
  B = B || {}; R = R || {};
  const fresh = !Object.keys(B).length; // first sync on this device: the account's settings win
  const pick = (b, l, r) => r === undefined ? l : fresh ? r : jeq(l, b) ? r : l;
  const set = {}, bs = B.set || {}, ls = L.set || {}, rs = R.set || {};
  for (const k of new Set([...Object.keys(ls), ...Object.keys(rs)])) set[k] = pick(bs[k], ls[k], rs[k]);
  return {
    set, plan: pick(B.plan, L.plan, R.plan), last: pick(B.last, L.last, R.last),
    ann: Object.values(mergeKeyed(byId(B.ann), byId(L.ann), byId(R.ann))),
    trees: mergeKeyed(B.trees || {}, L.trees || {}, R.trees || {}),
  };
}
const loadBase = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)); } catch { return null; } };
const setBase = (rev, doc) => { ACCT.rev = rev; ACCT.synced = Date.now(); ACCT.status = 'ok'; try { localStorage.setItem(SYNC_KEY, JSON.stringify({ rid: ACCT.reader.id, rev, doc })); } catch {} };
function applyDoc(d) {
  if (jeq(d, docOf())) return;
  ACCT.applying = true;
  const before = JSON.stringify({ c: S.set, a: S.ann, t: S.trees });
  S.set = Object.assign({}, SET_DEFAULTS, d.set || {});
  S.set.layers = Object.assign({}, PRESETS.study, S.set.layers || {}); if (S.set.layers.notes === 'markers') S.set.layers.notes = 'inline'; // notes always sit in the text (Markers opened them in a panel)
  S.ann = d.ann || []; S.trees = d.trees || {}; S.plan = d.plan || null; S.last = d.last || S.last;
  save(); ACCT.applying = false;
  applyTheme();
  if (before !== JSON.stringify({ c: S.set, a: S.ann, t: S.trees })) render();
}
async function api(path, method = 'GET', body, params) {
  let url = ACCT.api + path;
  // a unique stamp on every read so no page cache (host, plugin or CDN) can hand back an old answer
  if (method === 'GET') params = Object.assign({}, params, { _: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  if (params) url += (url.includes('?') ? '&' : '?') + new URLSearchParams(params);
  try {
    const r = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', keepalive: method === 'PUT' && body && JSON.stringify(body).length < 60000, headers: { 'Content-Type': 'application/json', 'X-NB-Request': '1' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data: data || {} };
  } catch { return { ok: false, status: 0, data: {} }; }
}
function queuePush() {
  if (!ACCT || !ACCT.reader || ACCT.applying) return;
  clearTimeout(ACCT.timer); ACCT.timer = setTimeout(push, 2000);
}
async function pull() {
  if (!ACCT.reader) return;
  const r = await api('data');
  if (r.status === 401) return signedOutElsewhere();
  if (!r.ok) { ACCT.status = 'offline'; return; }
  const base = loadBase(), B = base && base.rid === ACCT.reader.id ? base.doc : {};
  if (base && base.rid === ACCT.reader.id && (r.data.rev || 0) < base.rev) {
    // an out-of-date copy (served from a cache): never let it remove anything; just send ours
    ACCT.rev = base.rev; return push();
  }
  const merged = merge3(B, docOf(), r.data.doc || {});
  applyDoc(merged);
  ACCT.rev = r.data.rev || 0;
  if (!r.data.doc || !jeq(merged, r.data.doc)) await push(); else setBase(ACCT.rev, merged);
}
async function push() {
  clearTimeout(ACCT.timer);
  if (!ACCT.reader) return;
  if (ACCT.busy) { ACCT.again = true; return; }
  ACCT.busy = true;
  try {
    for (let tries = 0; tries < 4; tries++) {
      const doc = docOf();
      const r = await api('data', 'PUT', { rev: ACCT.rev, doc });
      if (r.ok) { setBase(r.data.rev, JSON.parse(JSON.stringify(doc))); break; }
      if (r.status === 409) { // changed on another device since: merge and try again
        const base = loadBase();
        applyDoc(merge3(base && base.rid === ACCT.reader.id ? base.doc : {}, docOf(), r.data.doc || {}));
        ACCT.rev = r.data.rev || 0; continue;
      }
      if (r.status === 401) { signedOutElsewhere(); break; }
      ACCT.status = r.status === 413 ? 'toobig' : 'offline';
      if (r.status === 413) toast('Your notes are too large to save to your account.');
      break;
    }
  } finally {
    ACCT.busy = false;
    if (ACCT.again) { ACCT.again = false; queuePush(); }
  }
}
function syncLabel() {
  if (ACCT.status === 'offline') return 'offline, will sync';
  if (ACCT.status === 'toobig') return 'not synced';
  return ACCT.synced ? 'synced' : 'syncing…';
}
function clearAccountData() {
  try { localStorage.removeItem(SYNC_KEY); } catch {}
  ACCT.reader = null; ACCT.rev = 0; ACCT.synced = 0; ACCT.status = ''; GRP.list = null; GRP.cache.clear();
  S.ann = []; S.trees = {}; S.plan = null; save(); render();
}
function signedOutElsewhere() {
  // Keep this device's notes (some may not be saved to the account yet); syncing resumes, merged, after signing in again.
  ACCT.reader = null; ACCT.rev = 0; ACCT.status = ''; clearTimeout(ACCT.timer);
  toast('Sign in again to keep your notes syncing. Your notes on this device are kept.');
}
async function signedIn(reader, msg) {
  const prev = loadBase();
  if (prev && prev.rid !== reader.id) { // notes left here by a different account belong to that account, not this one
    try { localStorage.removeItem(SYNC_KEY); } catch {}
    S.ann = []; S.trees = {}; S.plan = null; ACCT.applying = true; save(); ACCT.applying = false;
  }
  const had = S.ann.length + Object.keys(S.trees || {}).length;
  GRP.list = null; GRP.cache.clear();
  ACCT.reader = reader; closeSheet();
  await pull(); syncBooks();
  toast(msg || (had ? `Signed in. Notes from this device were added to your account.` : `Signed in as ${reader.name}.`));
}
async function accountStart() {
  if (!ACCT.api) return;
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); else if (ACCT.timer) push(); });
  addEventListener('online', () => ACCT.reader && push());
  addEventListener('pagehide', () => { if (ACCT.timer) push(); });
  const token = new URLSearchParams(location.search).get('nbreset');
  const st = await api('state');
  if (st.ok) { ACCT.signups = !!st.data.signups; if (!st.data.accounts) { ACCT.api = ''; return; } }
  if (st.ok && st.data.reader) { ACCT.reader = st.data.reader; await pull(); syncBooks(); }
  else if (st.ok && loadBase() && (S.ann.length || Object.keys(S.trees || {}).length)) toast('Sign in to keep your notes syncing. Your notes on this device are kept.');
  if (token) openReset(token);
}

/* account screens */
const NB_ICON = '<svg class="nbicon" viewBox="0 0 120 100" aria-hidden="true"><path d="M24 12 H13 V88 H24 M96 12 H107 V88 H96" fill="none" stroke="#c9a227" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/> <path d="M59 29 C49 22 37 21 26 24 V76 C37 73 49 74 59 81 Z" fill="#c8323a"/> <path d="M61 29 C71 22 83 21 94 24 V76 C83 73 71 74 61 81 Z" fill="#e5484d"/> <path fill="#fff" d="M40.5 37.5 H53.5 L71.5 62 V41 Q71.5 39.6 69.6 39.4 L66.5 39 V37.5 H80 V39 L77.6 39.4 Q75.6 39.7 75.6 41.2 V72 H72.4 L48 39.6 V67.2 Q48 68.8 50 69 L53.5 69.5 V71 H40 V69.5 L42.6 69 Q44.4 68.7 44.4 67 V40.8 Q43.6 39.3 42 39.1 L40.5 38.9 Z"/></svg>';
const NB_LOGO = `<div class="nblogo" role="img" aria-label="NotationBible.Com">${NB_ICON}<div class="l1"><span class="nbhl"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M4 8 C22 4 58 6 96 3 C99 14 98 27 97 35 C70 38 33 35 5 38 C1 29 2 17 4 8 Z" fill="#7c4dcc" opacity=".92"/></svg><b>Notation</b></span>Bible<span class="com">.Com</span></div></div>`;
const aerr = (m) => { const e = $('#aerr'); if (e) { e.textContent = m || ''; e.hidden = !m; } };
const field = (name, type, label, ac, extra = '') => `<label class="afl">${label}<span class="field"><input name="${name}" type="${type}" autocomplete="${ac}" required ${extra}></span></label>`;
function form(title, inner, submit, onSubmit, back) {
  openSheet(title, `<form class="acct" novalidate>${inner}<p id="aerr" class="aerr" role="alert" hidden></p><button class="btn primary" type="submit">${submit}</button></form>`, back);
  const f = $('#sheetbody form');
  f.onsubmit = async e => {
    e.preventDefault(); aerr('');
    const bad = [...f.elements].find(x => x.required && !x.value.trim()); if (bad) { bad.focus(); return aerr('Fill in every box.'); }
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try { await onSubmit(Object.fromEntries(new FormData(f))); } finally { btn.disabled = false; }
  };
  return f;
}
function openAccount() {
  if (!ACCT.reader) return openSignIn();
  const r = ACCT.reader, when = ACCT.synced ? new Date(ACCT.synced).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const status = ACCT.status === 'offline' ? 'Offline. Your changes are kept here and will sync when you\'re back online.' : ACCT.status === 'toobig' ? 'Your notes are too large to save to your account.' : when ? `Your highlights, notes, NoteTrees and settings are saved to your account. Last synced at ${when}.` : 'Syncing…';
  openSheet('Account', `<div class="acct">
    <p class="who"><strong>${esc(r.name)}</strong><span class="meta">@${esc(r.username)}</span></p>
    <p class="hint">${status}</p>
    <div class="row"><button class="btn" id="async">Sync now</button><button class="btn" id="aname">Change name</button><button class="btn" id="apass">Change password</button></div>
    <div class="row"><button class="btn primary" id="aout">Sign out</button><button class="btn" id="adel">Delete account</button></div>
    <p class="hint">Signing out removes your account's notes from this device; they stay safe in your account.</p></div>`);
  $('#async').onclick = async () => { await pull(); await push(); openAccount(); };
  $('#aout').onclick = async () => { await push(); await api('logout', 'POST'); clearAccountData(); closeSheet(); toast('Signed out. Your notes are saved in your account.'); };
  $('#aname').onclick = () => { const f = form('Change name', field('name', 'text', 'Name', 'name', `value="${esc(r.name)}" maxlength="100" autofocus`), 'Save', async v => {
    const res = await api('account', 'POST', { name: v.name }); if (!res.ok) return aerr(res.data.message || 'Could not save.');
    ACCT.reader = res.data.reader; openAccount(); toast('Name saved'); }, openAccount); };
  $('#apass').onclick = () => form('Change password', field('current', 'password', 'Current password', 'current-password', 'autofocus') + field('password', 'password', 'New password (8 or more characters)', 'new-password', 'minlength="8"'), 'Change password', async v => {
    const res = await api('password', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not change the password.');
    openAccount(); toast('Password changed. Other devices were signed out.'); }, openAccount);
  $('#adel').onclick = () => form('Delete account', `<p class="hint">This deletes your account and every highlight, note and NoteTree saved to it, on every device. It can't be undone.</p>` + field('password', 'password', 'Your password', 'current-password', 'autofocus'), 'Delete my account', async v => {
    const res = await api('delete', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not delete the account.');
    clearAccountData(); closeSheet(); toast('Your account was deleted.'); }, openAccount);
}
function openSignIn() {
  const site = window.NB_CONFIG && window.NB_CONFIG.site ? ` on ${esc(window.NB_CONFIG.site)}` : '';
  form('Sign in', `${NB_LOGO}<p class="hint">Sign in to your Notation Bible account${site} to keep your highlights, notes and NoteTrees on every device.</p>`
    + field('username', 'text', 'Username', 'username', 'autofocus autocapitalize="none" spellcheck="false"') + field('password', 'password', 'Password', 'current-password'), 'Sign in', async v => {
    const res = await api('login', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not sign in. Check your connection.');
    await signedIn(res.data.reader);
  });
  $('#sheetbody form').insertAdjacentHTML('beforeend', `<p class="alinks"><button type="button" class="linkbtn" id="aforgot">Forgot password?</button>${ACCT.signups ? ' · <button type="button" class="linkbtn" id="anew">Create an account</button>' : ''}</p>`);
  $('#aforgot').onclick = openForgot;
  if ($('#anew')) $('#anew').onclick = openRegister;
}
function openRegister() {
  form('Create an account', `${NB_LOGO}<p class="hint">Your account belongs to this Bible only; it isn't a login for the rest of the site.</p>`
    + field('username', 'text', 'Username (letters and numbers, no spaces)', 'username', 'autofocus autocapitalize="none" spellcheck="false" maxlength="40"') + field('password', 'password', 'Password (8 or more characters)', 'new-password', 'minlength="8"'), 'Create account', async v => {
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(v.username.trim())) return aerr('Usernames are 3 to 40 letters or numbers (dots, dashes and underscores are fine too), with no spaces.');
    if (v.password.length < 8) return aerr('Use at least 8 characters for the password.');
    const res = await api('register', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not create the account. Check your connection.');
    await signedIn(res.data.reader, S.ann.length ? 'Account created. Your notes from this device are saved to it.' : 'Account created. Your notes will now save to it.');
  }, openSignIn);
}
function openForgot() {
  openSheet('Forgot password', `<div class="acct"><p class="hint">Ask the site owner for a password link. Opening it lets you choose a new password, and your highlights and notes stay in your account.</p></div>`, openSignIn);
}
async function openReset(token) {
  try { const u = new URL(location.href); u.searchParams.delete('nbreset'); history.replaceState(null, '', u); } catch {}
  const chk = await api('reset', 'GET', null, { token });
  if (!chk.ok) return openSheet('Link expired', `<div class="acct"><p class="hint">${esc(chk.data.message || 'This link has expired or was already used. Ask the site owner for a new one.')}</p></div>`);
  form(chk.data.new ? 'Choose a password' : 'Choose a new password', `${NB_LOGO}<p class="hint">For the account <strong>@${esc(chk.data.username)}</strong>. You'll sign in with this username and password.</p>` + field('password', 'password', 'New password (8 or more characters)', 'new-password', 'minlength="8" autofocus'), 'Save and sign in', async v => {
    if (v.password.length < 8) return aerr('Use at least 8 characters for the password.');
    const res = await api('reset', 'POST', { token, password: v.password }); if (!res.ok) return aerr(res.data.message || 'Could not save the password.');
    await signedIn(res.data.reader, 'Password saved. You\'re signed in.');
  });
}

// A small handle for support and automated tests.
window.NotationBible = { get state() { return S; }, get account() { return ACCT; }, save, push, pull, uid, label, tskLabel, parseBN, version: 1 };

/* ---------- study groups (on the plugin's site, with an account) ----------
   A reader starts a group or joins one with its code. Each member chooses whether to share their notes
   with the group. Shared notes on the chapter being read appear in the text, with the writer's name. */
const GRP = { list: null, cache: new Map() };
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && GRP.list?.length) { GRP.cache.clear(); drawGroupNotes(); } });
const groupsOn = () => !!(ACCT.api && ACCT.reader);
async function loadGroups(force) {
  if (!groupsOn()) return (GRP.list = null);
  if (GRP.list && !force) return GRP.list;
  const r = await api('groups');
  if (r.status === 401) { signedOutElsewhere(); return (GRP.list = null); }
  GRP.list = r.ok ? r.data.groups || [] : GRP.list || [];
  return GRP.list;
}
async function groupNotesFor(g, b, c) {
  const k = `${g.id}:${b}.${c}`, hit = GRP.cache.get(k);
  if (hit && Date.now() - hit.at < 30000) return hit.notes;
  const r = await api(`groups/${g.id}/notes`, 'GET', null, { b, c });
  const notes = r.ok ? r.data.notes || [] : hit?.notes || [];
  GRP.cache.set(k, { at: Date.now(), notes });
  return notes;
}
async function drawGroupNotes() {
  $$('#reader .ib.gnote').forEach(x => x.remove());
  if (!groupsOn() || S.set.groupNotes === false || cur.bk) return;
  const want = `${cur.b}.${cur.c}`, list = (await loadGroups()) || [];
  if (!list.length) return;
  const all = (await Promise.all(list.map(g => groupNotesFor(g, cur.b, cur.c).then(ns => ns.map(n => ({ ...n, group: g.name })))))).flat();
  if (`${cur.b}.${cur.c}` !== want || cur.bk) return; // moved on meanwhile
  $$('#reader .ib.gnote').forEach(x => x.remove());
  const seen = new Set();
  for (const n of all.sort((a, b) => (a.t || 0) - (b.t || 0))) {
    if (seen.has(n.id)) continue; seen.add(n.id); // the same note through two groups shows once
    const v = +String(n.a).split('.')[2], vb = $(`#reader #v${v}`); if (!vb) continue;
    const box = document.createElement('div'); box.className = 'ib gnote'; box.dataset.skip = '';
    box.innerHTML = `<p class="gwho">${esc(n.who)}${list.length > 1 ? ` · ${esc(n.group)}` : ''}</p>${n.q ? `<p class="gq">“${esc(n.q)}”</p>` : ''}<div class="gbody">${rich(n.n)}</div>`;
    vb.append(box);
  }
}
async function openGroups() {
  if (!ACCT.api) return;
  if (!ACCT.reader) return openSheet('Study groups', `<p class="hint" style="margin-top:0">Study the Bible with others: start a group or join one with its code, and see each other's notes in the text.</p><p><button class="btn primary" data-acct>Sign in to use study groups</button></p>`);
  openSheet('Study groups', '<p class="hint">Loading your groups…</p>');
  GRP.cache.clear(); const list = await loadGroups(true);
  if (sheet.hidden || $('#sheettitle').textContent !== 'Study groups') return;
  const me = ACCT.reader.id;
  const card = g => `<li class="grp" data-gid="${g.id}"><div class="grphead"><b>${esc(g.name)}</b>${g.owner ? '<span class="sub">You started it</span>' : ''}</div>
    <p class="hint" style="margin-top:4px">${g.members.map(m => `${esc(m.id === me ? 'You' : m.name)}${m.shares ? '' : ' <small>(not sharing)</small>'}${g.owner && m.id !== me ? ` <button class="linkbtn" data-gremove="${m.id}" aria-label="Take ${esc(m.name)} out of the group">remove</button>` : ''}`).join(' · ')}</p>
    <div class="set"><div><label>Share my notes with this group</label><div class="seg" role="group"><button data-gshare="0" aria-pressed="${!g.shares}">Off</button><button data-gshare="1" aria-pressed="${g.shares}">On</button></div></div></div>
    <p class="row"><span class="gcode">Join code: <b>${esc(g.code)}</b></span><button class="btn" data-gcopy="${esc(g.code)}">Copy code</button>${g.owner ? '<button class="btn" data-grename>Rename</button>' : ''}<button class="btn" data-gleave>Leave</button></p></li>`;
  $('#sheetbody').innerHTML = `<p class="hint" style="margin-top:0">Members who share their notes see each other's notes in the text, with names. Only notes are shared, never highlights or anything else, and only while sharing is on.</p>
    ${list.length ? `<ul class="list grps">${list.map(card).join('')}</ul>` : '<p class="empty"><b>No groups yet</b>Start one, or join with a code someone gave you.</p>'}
    <h3>Start a group</h3><p class="row"><input class="svq" data-gname placeholder="Group name, like Tuesday Bible study" aria-label="New group name" maxlength="80"><button class="btn primary" data-gcreate>Start</button></p>
    <h3>Join a group</h3><p class="row"><input class="svq" data-gcode placeholder="Join code" aria-label="Join code" maxlength="12" autocapitalize="characters"><button class="btn primary" data-gjoin>Join</button></p>
    <div class="set"><div><label>Show group notes in the text</label><div class="seg" role="group"><button data-gshow="0" aria-pressed="${S.set.groupNotes === false}">Hide</button><button data-gshow="1" aria-pressed="${S.set.groupNotes !== false}">Show</button></div></div></div>`;
}
async function groupAction(e) {
  const q = s => e.target.closest(s); if (!q('#sheet')) return false;
  const gid = q('[data-gid]')?.dataset.gid;
  const done = async (r, msg) => { if (!r.ok) { toast(r.data.message || 'That didn\'t work just now. Try again.'); return; } if (msg) toast(msg); GRP.cache.clear(); await openGroups(); drawGroupNotes(); };
  if (q('[data-gcreate]')) { const name = $('[data-gname]').value.trim(); if (!name) { $('[data-gname]').focus(); return true; } const r = await api('groups', 'POST', { name }); await done(r, r.ok ? `Group started. Its join code is ${r.data.code}.` : ''); return true; }
  if (q('[data-gjoin]')) { const code = $('[data-gcode]').value.trim(); if (!code) { $('[data-gcode]').focus(); return true; } const r = await api('groups/join', 'POST', { code }); await done(r, r.ok ? `You joined ${r.data.name}. Turn on sharing to share your notes with them.` : ''); return true; }
  if (q('[data-gshare]')) { const on = q('[data-gshare]').dataset.gshare === '1'; await done(await api(`groups/${gid}/share`, 'POST', { on }), on ? 'Your notes are shared with this group.' : 'Your notes are no longer shared with this group.'); return true; }
  if (q('[data-gleave]')) { await done(await api(`groups/${gid}/leave`, 'POST', {}), 'You left the group.'); return true; }
  if (q('[data-gremove]')) { await done(await api(`groups/${gid}/remove`, 'POST', { reader: +q('[data-gremove]').dataset.gremove }), 'Taken out of the group.'); return true; }
  if (q('[data-grename]')) { const card = q('[data-gid]'), b = $('.grphead b', card); const inp = document.createElement('input'); inp.className = 'svq'; inp.value = b.textContent; inp.setAttribute('aria-label', 'Group name'); b.replaceWith(inp); inp.focus(); inp.select(); inp.onkeydown = async ev => { if (ev.key === 'Enter') await done(await api(`groups/${gid}/rename`, 'POST', { name: inp.value }), 'Renamed.'); if (ev.key === 'Escape') openGroups(); }; return true; }
  if (q('[data-gcopy]')) { const c = q('[data-gcopy]').dataset.gcopy; const ok = await doCopy(c); toast(ok ? `Copied ${c}. Send it to anyone you'd like to join.` : `The code is ${c}`); return true; }
  if (q('[data-gshow]')) { S.set.groupNotes = q('[data-gshow]').dataset.gshow === '1'; save(); openGroups(); drawGroupNotes(); return true; }
  return false;
}
/* ---------- commentary packs ---------- */
// Big commentaries come as packs. The catalogue is packs.json on the project's "resources" branch
// (manifest.packsBase); on WordPress, packs the site has installed (NB_CONFIG.packs) are read from
// the site instead of GitHub. Readers add the ones they want to their library from Resources.
async function loadPacks() {
  const site = window.NB_CONFIG && Array.isArray(window.NB_CONFIG.packs) ? window.NB_CONFIG.packs : [];
  const idx = M.packsBase ? await getJSON(M.packsBase + 'packs.json') : null;
  const remote = Array.isArray(idx) ? idx.map(p => ({ ...p, url: M.packsBase + p.id })) : [];
  const local = new Map(site.filter(p => p && p.id && p.url).map(p => [p.id, p]));
  const list = [...remote.map(p => local.has(p.id) ? { ...p, ...local.get(p.id) } : p), ...[...local.values()].filter(p => !remote.some(r => r.id === p.id))];
  const have = new Set((M.layers.commentary || []).map(c => c.id)), ok = list.filter(p => Array.isArray(p.books));
  M.layers.commentary = [...(M.layers.commentary || []), ...ok.filter(p => p.kind !== 'bible' && !have.has(p.id))];
  M.versions = ok.filter(p => p.kind === 'bible' && p.id !== 'bsb');
  // older settings kept a list of switched-on commentaries; the library starts from it
  if (!Array.isArray(S.set.library)) S.set.library = ['jfb'];
}

/* ---------- Resources (the store): free commentaries and devotionals for the reader's library ---------- */
const mb = n => n ? `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB` : '';
function storeItems() {
  const cms = (M.layers.commentary || []).map(c => ({ ...c, kind: 'commentary', builtin: !c.url }));
  const bibles = allVersions().map(x => ({ ...x, kind: 'bible' }));
  const dv = DEVOS().map(d => ({ ...d, kind: 'devotional', license: d.license || 'Public domain' }));
  const audio = M.ttb ? [{ id: 'ttb', kind: 'audio', name: M.ttb.name, about: M.ttb.about, license: M.ttb.license }] : [];
  return { cms, dv, bibles, audio };
}
function openStore(focus) {
  const { cms, dv, bibles, audio } = storeItems(), lib = new Set(S.set.library || ['jfb']);
  const card = x => { const got = x.builtin && x.kind === 'bible' || lib.has(x.id), incl = x.id === 'jfb' || x.kind === 'bible' && x.builtin;
    return `<li class="sitem"><div><b>${esc(x.name)}</b><span>${esc(x.about || '')}</span><small>${[x.books ? `${x.books.length} book${x.books.length === 1 ? '' : 's'}` : '', x.license, x.zip_bytes ? mb(x.zip_bytes) : ''].filter(Boolean).map(esc).join(' · ')}</small></div>
      ${got ? `<span class="sgot">${incl ? 'Included' : `<span>In your library</span><button class="btn sdrop" data-drop="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">Remove</button>`}</span>` : `<button class="btn primary sfree" data-get="${esc(x.id)}">${x.kind === 'bible' ? 'Download' : 'Free'}</button>`}</li>`; };
  const sec = (k, title, items) => items.length ? `<h3 id="store-${k}">${title}</h3><ul class="store">${items.map(card).join('')}</ul>` : '';
  const order = focus === 'commentary' ? ['commentary', 'bible'] : ['bible', 'commentary'];
  const parts = { bible: sec('bible', 'Bible versions', bibles), commentary: sec('commentary', 'Commentaries', cms) };
  openSheet('Resources', `<p class="hint" style="margin-top:0">Add what you want to your library: Bible versions then appear under Bible version in settings, commentaries in the Commentary list, devotionals and books in the menu.</p>
    ${order.map(k => parts[k]).join('')}
    ${dv.length ? `<h3>Devotionals</h3><ul class="store">${dv.map(card).join('')}</ul>` : ''}
    ${audio.length ? `<h3>Audio</h3><ul class="store">${audio.map(card).join('')}</ul>` : ''}
    <div id="storebooks"></div>
    ${M.packsBase && !cms.some(c => c.url) && !bibles.some(c => c.url) ? '<p class="hint">The full catalogue could not be reached just now. Check your connection and open Resources again.</p>' : ''}`);
  storeBooks(focus);
}
function storeGet(id) {
  const { cms, dv, bibles, audio } = storeItems(), x = [...bibles, ...cms, ...dv, ...audio].find(i => i.id === id); if (!x) return;
  S.set.library = [...new Set([...(S.set.library || ['jfb']), id])];
  if (x.kind === 'commentary') { S.set.cmActive = id; S.set.layers.commentary = 'inline'; }
  if (x.kind === 'bible') S.set.version = id;
  save(); render(); openStore(x.kind);
  toast(x.kind === 'audio' ? `${x.name} added. Episodes show under each chapter's heading.` : x.kind === 'bible' ? `${x.abbr || x.name} added. You are reading it now; switch versions in settings.` : x.kind === 'commentary' ? `${x.name} added. It is now the commentary shown.` : `${x.name} added to the menu.`);
}
function storeDrop(id) {
  const { cms, dv, bibles, audio } = storeItems(), x = [...bibles, ...cms, ...dv, ...audio].find(i => i.id === id);
  const before = { library: S.set.library, cmActive: S.set.cmActive, version: S.set.version };
  S.set.library = (S.set.library || ['jfb']).filter(i => i !== id || i === 'jfb');
  if (S.set.cmActive === id) S.set.cmActive = 'jfb';
  if (S.set.version === id) S.set.version = 'bsb';
  const y = $('#sheetbody').scrollTop; save(); render(); openStore(x?.kind || 'commentary'); $('#sheetbody').scrollTop = y;
  // your highlights and notes made in it are kept, and come back if you add it again
  toast(`${x?.abbr || x?.name || 'That'} removed from your library`, 'Undo', () => { Object.assign(S.set, before); save(); render(); if (!sheet.hidden) openStore(x?.kind || 'commentary'); });
}
let svT; document.addEventListener('input', e => { if (e.target.matches?.('[data-svq]')) { SV.q = e.target.value; clearTimeout(svT); svT = setTimeout(refreshSaved, 120); } });
document.addEventListener('change', e => {
  const hv = e.target.closest('#hver');
  if (hv) { if (hv.value === '+more') { hv.value = ver().id; return openStore('bible'); } return setVersion(hv.value); }
  const bf = e.target.closest('[data-bkfile]'); if (bf) { const f = bf.files[0]; bf.value = ''; return importBookFile(f); }
  if (e.target.closest('[data-svsort]')) { SV.sort = e.target.value; return refreshSaved(); }
  const rf = e.target.closest('[data-restore]'); if (rf) { const f = rf.files[0]; rf.value = ''; return restoreBackup(f); }
  const st = e.target.closest('[data-stsel]');
  if (st && st.value) { const v = st.value; closeMenu(); return v === '*' ? openStudies() : openStudy(v); }
  const pl = e.target.closest('[data-plsel]');
  if (pl && pl.value) {
    const cur = S.plan || S.set.planOff;
    if (cur?.id === pl.value) { S.plan = cur; S.set.planOff = null; }
    else S.plan = { id: pl.value, start: today().toISOString().slice(0, 10), done: [] }, S.set.planOff = null;
    save(); closeMenu(); return openPlans();
  }
  const sel = e.target.closest('[data-cmsel]'); if (!sel) return;
  S.set.cmActive = sel.value; if (S.set.layers.commentary === 'off') S.set.layers.commentary = 'inline';
  save();
  const v = !sheet.hidden && /:\d+$/.test($('#sheettitle').textContent) ? +$('#sheettitle').textContent.split(':').pop() : 0;
  render().then(() => { if (!menu.hidden) renderMenu(); if (v && sel.closest('#sheet')) versePanel(v); });
});

/* ---------- Thru the Bible with Dr. J. Vernon McGee: radio episodes by passage ---------- */
// data/ttb/episodes.json (scripts/build_ttb.py) lists each episode's passage, title, OnePlace page and
// MP3 name on Thru the Bible's own podcast feed. Nothing is copied: episodes play from that feed.
let TTB = null;
const haveTTB = () => !!M.ttb && (S.set.library || []).includes('ttb');
async function loadTTB() { if (!TTB) TTB = (await getJSON(M.ttb.path)) || { books: {} }; return TTB; }
// episodes covering chapter c (and verse v, if given): rows are [c1, v1, c2, v2, title, page, mp3 name, date]
const ttbFor = (b, c, v) => (TTB?.books?.[b] || []).filter(([c1, v1, c2, v2]) => c >= c1 && c <= c2
  && (!v || ((c > c1 || !v1 || v >= v1) && (c < c2 || !v2 || v <= v2))));
const ttbChip = e => `<button class="chip" data-ttb="${esc(e[6])}" title="Play: ${esc(e[4])}">${MI.play}${esc(e[4])}</button>`;
function ttbBar(b, c) {
  if (!haveTTB()) return '';
  const eps = ttbFor(b, c); if (!eps.length) return '';
  return `<div class="ttbbar"><span class="ttblab">${MI.listen}Dr. McGee · Thru the Bible</span>${eps.map(ttbChip).join('')}</div>`;
}
function playTTB(slug) {
  const e = Object.values(TTB?.books || {}).flat().find(x => x[6] === slug); if (!e) return;
  let p = $('#ttbplayer'); if (!p) { p = document.createElement('div'); p.id = 'ttbplayer'; p.setAttribute('role', 'region'); p.setAttribute('aria-label', 'Thru the Bible player'); document.body.append(p); }
  p.innerHTML = `<div class="ttbinfo"><b>${esc(e[4])}</b><small>Thru the Bible with Dr. J. Vernon McGee${e[7] ? ` · aired ${esc(e[7])}` : ''}</small></div>
    <audio controls autoplay preload="none" src="${esc(TTB.feed + e[6] + '.mp3')}"></audio>
    <a class="ttblink" href="${esc(e[5])}" target="_blank" rel="noopener" title="Open on OnePlace">OnePlace ↗</a>
    <button class="ico" data-ttbclose aria-label="Close the player">${ICON.x}</button>`;
}

/* ---------- devotionals: Spurgeon's Morning and Evening, Faith's Checkbook ---------- */
// manifest.layers.devotionals: [{ id, name, short, about, slots: ['m', 'e'] or ['d'], source }]
const DEVOS = () => M.layers.devotionals || (M.layers.devotional ? [{ ...M.layers.devotional, short: 'Morning & Evening', slots: ['m', 'e'] }] : []);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayName = k => { const [m, d] = k.split('-'); return `${MONTHS[+m - 1]} ${+d}`; };
const SLOT = { m: 'Morning', e: 'Evening' };
async function openDevotional(id, day, slot) {
  const dv = DEVOS().find(x => x.id === id) || DEVOS()[0]; if (!dv) return;
  if (S.set.devoLast !== dv.id) { S.set.devoLast = dv.id; save(); }
  const d = await getJSON(`data/devotional/${dv.id}.json`);
  if (!d) return toast(`${dv.name} is not in this data set`);
  const now = new Date(), keys = Object.keys(d).sort(), two = (dv.slots || ['m', 'e']).length > 1;
  day = day && d[day] ? day : `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!d[day]) day = keys.find(k => k >= day) || keys[0];
  if (two) { slot = slot || (now.getHours() < 17 ? 'm' : 'e'); if (!d[day][slot]) slot = d[day].m ? 'm' : 'e'; } else slot = Object.keys(d[day])[0];
  const r = d[day][slot], i = keys.indexOf(day), prev = keys[(i - 1 + keys.length) % keys.length], next = keys[(i + 1) % keys.length];
  const title = two ? r.title || `${SLOT[slot]}, ${dayName(day)}` : `${dv.short || dv.name} · ${dayName(day)}`;
  const mine = myDevos(), pick = mine.length > 1 ? `<div class="seg dvpick" role="group" aria-label="Devotional">${mine.map(x => `<button data-devo="${x.id}|${day}|" aria-pressed="${x.id === dv.id}">${esc(x.short || x.name)}</button>`).join('')}</div>` : '';
  openSheet(title, `${pick}${two ? `<div class="seg" role="group">${['m', 'e'].map(k => `<button data-devo="${dv.id}|${day}|${k}" aria-pressed="${k === slot}"${d[day][k] ? '' : ' disabled'}>${SLOT[k]}</button>`).join('')}</div>` : ''}
    <div class="prose devo" data-anchor="dv:${dv.id}:${day}:${slot}">${rich(r.text)}</div>
    <div class="row devonav"><button class="btn" data-devo="${dv.id}|${prev}|${two ? slot : ''}">‹ ${esc(dayName(prev))}</button><button class="btn" data-devo="${dv.id}||">Today</button><button class="btn" data-devo="${dv.id}|${next}|${two ? slot : ''}">${esc(dayName(next))} ›</button></div>
    <p class="hint">${esc(dv.source || '')}</p>`);
  $('#sheetbody').scrollTop = 0;
}

/* ---------- welcome tour: four short cards the first time the reader opens ---------- */
const TOUR = [
  { t: 'Welcome to Notation Bible', b: 'Read the Bible and mark it up like a paper Bible: highlight, write notes, and open commentary right in the text.' },
  { t: 'Highlight by dragging', b: 'Drag your finger or mouse across words to highlight them. Pick the highlighter and its colour in the bar at the bottom.', at: '#toolbar' },
  { t: 'Write a note', b: 'After you highlight, a note box opens under the verse. Write in it and tap Save. Tap a note later to change it.' },
  { t: 'Everything else is in the menu', b: 'Tap the N button for Highlights & notes, Devotionals, commentary and Settings. Settings has bigger text, high contrast and bigger buttons.', at: '#menubtn' },
];
function startTour(step = 0) {
  $('#tour')?.remove(); $$('.tourspot, .tourup').forEach(x => x.classList.remove('tourspot', 'tourup'));
  if (step >= TOUR.length) { S.set.toured = 1; save(); return; }
  const s = TOUR[step], last = step === TOUR.length - 1;
  const el = document.createElement('div'); el.id = 'tour'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tourt');
  el.innerHTML = `<div class="tourcard"><p class="tourstep">${step + 1} of ${TOUR.length}</p><h2 id="tourt">${esc(s.t)}</h2><p>${esc(s.b)}</p>
    <div class="row">${step ? '<button class="btn" data-tour="back">Back</button>' : '<button class="btn" data-tour="skip">Skip</button>'}<button class="btn primary" data-tour="next">${last ? 'Start reading' : 'Next'}</button></div></div>`;
  document.body.appendChild(el);
  if (s.at) { const t = $(s.at); if (t) { t.classList.add('tourspot'); t.closest('.bar')?.classList.add('tourup'); if (t.id === 'toolbar' && t.classList.contains('collapsed')) $('#tbfab')?.click(); } }
  el.onclick = e => { const b = e.target.closest('[data-tour]'); if (!b) return; const k = b.dataset.tour; startTour(k === 'next' ? step + 1 : k === 'back' ? step - 1 : TOUR.length); };
  el.onkeydown = e => { if (e.key === 'Escape') startTour(TOUR.length); };
  $('[data-tour="next"]', el).focus();
}
window.NotationBible.tour = startTour;

/* ---------- start ---------- */
(async () => {
  M = (await getJSON('data/manifest.json')) || M;
  await loadPacks();
  // 1.12.1: Commentary that is switched on is shown in the text, in full (once; a later choice of Markers stands)
  if (!S.set.cmInline) { if (S.set.layers.commentary === 'markers') S.set.layers.commentary = 'inline'; S.set.cmInline = true; save(); }
  studyIdx = (await getJSON('data/studies/index.json')) || [];
  if (synth) synth.onvoiceschanged = () => {};
  setTimeout(recLoad, 5000);
  if (S.set.ipad && window.top === window && innerWidth >= 900) ipadView(true);
  renderToolbar(); bumpIdle(); await render();
  accountStart();
  setTimeout(lexReady, 2500); // Strong's taps are instant once it's in
  // the tour once, for someone new (not for readers who already have marks, nor for automated tests)
  if (!S.set.toured) { if (S.ann.length || navigator.webdriver) { S.set.toured = 1; save(); } else setTimeout(() => startTour(0), 600); }
})();
}