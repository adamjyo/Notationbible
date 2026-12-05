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

