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

