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

