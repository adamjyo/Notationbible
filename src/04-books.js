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

