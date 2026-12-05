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

