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

