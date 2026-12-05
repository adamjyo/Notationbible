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

