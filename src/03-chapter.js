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

