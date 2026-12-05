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

