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
