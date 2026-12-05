/* ---------- study resources: translations, topics, places, dictionary ---------- */
const STOP = new Set('a an and are as at be but by for from had has have he her him his i in is it its of on or our she so that the their them then there they this to was we were what when which who will with you your all not no shall unto upon thee thou thy ye lord god'.split(' '));
let topicIdx = null, placeIdx = null, dictIdx = null;
const loadTopics = async () => topicIdx ??= Object.fromEntries(((await getJSON('data/topics/index.json')) || []).map(t => [t[0], t]));
const loadPlaces = async () => placeIdx ??= (await getJSON('data/places/index.json')) || {};
async function loadDict() {
  if (dictIdx) return dictIdx;
  const d = (await getJSON('data/dictionary/easton.json')) || {};
  dictIdx = { d, lower: Object.fromEntries(Object.keys(d).map(k => [k.toLowerCase(), k])) };
  return dictIdx;
}
async function versePanelExtras(b, c, n, text) {
  const box = $('#vpx'); if (!box) return;
  const key = `${c}:${n}`, parts = [];
  // the verse in every other translation
  const trs = compareList().filter(t => t.books.includes(b));
  if (trs.length) {
    const vs = await Promise.all(trs.map(async t => [t, (await getTr(t.id, b))?.[c]?.[n - 1]]));
    const rows = vs.filter(([, v]) => v).map(([t, v]) => `<div class="cmp"><b title="${esc(t.name)}">${esc(t.abbr)}</b><span>${lord(v)}</span></div>`).join('');
    if (rows) parts.push(`<h3>Compare translations</h3><div class="cmps">${rows}</div>`);
  }
  // topical Bibles
  if (M.layers.topics) {
    const [idx, vmap] = await Promise.all([loadTopics(), bookData('topics/v', b)]);
    const ids = (vmap?.[key] || []).filter(id => idx[id]);
    if (ids.length) parts.push(`<h3>Topics · Nave's &amp; Torrey's</h3><div class="chips">${ids.map(id => `<button class="chip" data-topic="${esc(id)}">${esc(idx[id][1])}<small>${idx[id][2] === 'nave' ? 'Nave' : 'Torrey'}</small></button>`).join('')}</div>`);
  }
  // places
  if (M.layers.places) {
    const [idx, vmap] = await Promise.all([loadPlaces(), bookData('places/v', b)]);
    const ids = (vmap?.[key] || []).filter(id => idx[id]);
    if (ids.length) parts.push(`<h3>Places</h3><ul class="list places">${ids.map(id => placeRow(idx[id])).join('')}</ul><p class="hint">Locations: OpenBible.info Bible Geocoding Data (CC BY 4.0)</p>`);
  }
  // Easton's entries for names and key words in the verse
  if (M.layers.dictionary) {
    const { d, lower } = await loadDict(), seen = new Set(), hits = [];
    const words = text.replace(/[’']s\b/g, '').match(/[A-Za-z][A-Za-z-]+/g) || [];
    for (let i = 0; i < words.length && hits.length < 8; i++) {
      for (const cand of [words[i] + ' ' + (words[i + 1] || ''), words[i]]) {
        const k = lower[cand.toLowerCase()];
        if (k && !seen.has(k) && !STOP.has(cand.toLowerCase()) && (cand[0] === cand[0].toUpperCase() || cand.length > 4)) { seen.add(k); hits.push(k); break; }
      }
    }
    if (hits.length) parts.push(`<h3>Easton's Bible Dictionary</h3>${hits.map(k => `<details class="dict"><summary>${esc(k)}</summary><div class="prose" data-anchor="dx:${esc(k)}">${d[k].map(rich).join('')}</div></details>`).join('')}`);
  }
  if (!$('#vpx')) return;
  box.innerHTML = parts.join(''); applyMarks();
}
function placeRow(p) {
  const [name, slug, ll] = p, [lon, lat] = (ll || '').split(',');
  const map = ll ? `<a href="https://www.openstreetmap.org/?mlat=${lat}&amp;mlon=${lon}#map=10/${lat}/${lon}" target="_blank" rel="noopener">Map</a>` : '';
  const info = slug ? `<a href="https://www.openbible.info/geo/ancient/${encodeURIComponent(slug)}" target="_blank" rel="noopener">About</a>` : '';
  return `<li class="prow"><b>${esc(name)}</b><span class="meta">${ll ? `${(+lat).toFixed(3)}°, ${(+lon).toFixed(3)}°` : 'Location uncertain'} ${map} ${info}</span></li>`;
}
async function openTopic(id, back) {
  const shard = (id.replace(/^(nave|torrey)-/, '').replace(/[^a-z]/g, '')[0]) || 'x';
  const t = (await getJSON(`data/topics/t/${shard}.json`))?.[id];
  if (!t) return toast('Topic not found');
  const [name, src, rows, see] = t;
  openSheet(name, `<p class="hint" style="margin-top:0">${src === 'nave' ? "Nave's Topical Bible" : "Torrey's New Topical Textbook"} · ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}</p>
    <ul class="list topic">${rows.map(([text, refs]) => `<li><span class="tt">${esc(text.replace(/\s+(?:[1-3]\s?)?[A-Z][a-z]{0,5}\.?\s+\d+:\d+.*$/, '').replace(/^[\s.,;:-]+/, '') || text)}</span><span class="meta">${refs.map(r => rich(r).replace(/^<p>|<\/p>$/g, '')).join(' · ')}</span></li>`).join('')}</ul>
    ${see?.length ? `<p class="hint">See also: ${see.map(esc).join(', ')}</p>` : ''}`, back);
}

/* ---------- reading plans ---------- */
const PLANS = [
  { id: 'bible-year', short: 'Bible in a year', name: 'Whole Bible in a year', days: 365, books: () => BOOKS },
  { id: 'ot-nt-year', short: 'OT and NT in a year', name: 'Old and New Testament together, one year', days: 365, split: true },
  { id: 'nt-90', short: 'NT in 90 days', name: 'New Testament in 90 days', days: 90, books: () => BOOKS.filter(b => b.t === 'nt') },
  { id: 'gospels-30', short: 'Gospels in 30 days', name: 'The four Gospels in 30 days', days: 30, books: () => BOOKS.filter(b => ['matthew', 'mark', 'luke', 'john'].includes(b.id)) },
  { id: 'psalms-proverbs', short: 'Psalms and Proverbs', name: 'Psalms and Proverbs in a month', days: 31, books: () => BOOKS.filter(b => ['psalms', 'proverbs'].includes(b.id)) },
];
const chaptersOf = bs => bs.flatMap(b => Array.from({ length: b.ch }, (_, i) => ({ b: b.id, c: i + 1, w: Object.keys(M.books[b.id] || {}).length ? (M.books[b.id][i + 1] || 25) : 25 })));
function splitDays(chs, days) { // balance days by verse count, keeping order
  const total = chs.reduce((a, x) => a + x.w, 0), out = Array.from({ length: days }, () => []); let acc = 0;
  for (const x of chs) { const d = Math.min(days - 1, Math.floor((acc + x.w / 2) / total * days)); out[d].push(x); acc += x.w; }
  return out;
}
function planDays(p) {
  if (!p.split) return splitDays(chaptersOf(p.books()), p.days);
  const ot = splitDays(chaptersOf(BOOKS.filter(b => b.t === 'ot')), p.days), nt = splitDays(chaptersOf(BOOKS.filter(b => b.t === 'nt')), p.days);
  return ot.map((d, i) => d.concat(nt[i]));
}
function rangeLabel(day) {
  const groups = []; for (const x of day) { const g = groups[groups.length - 1]; if (g && g.b === x.b && g.e === x.c - 1) g.e = x.c; else groups.push({ b: x.b, s: x.c, e: x.c }); }
  return groups.map(g => ({ text: `${g.b === 'psalms' ? (g.s === g.e ? 'Psalm' : 'Psalms') : BY[g.b].name} ${g.s}${g.e > g.s ? '–' + g.e : ''}`, href: hashOf(g.b, g.s) }));
}
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const dayIndex = start => Math.floor((today() - new Date(start + 'T00:00:00')) / 864e5);
function openPlans() {
  const P = S.plan && PLANS.find(p => p.id === S.plan.id);
  if (!P) {
    const off = S.set.planOff && PLANS.find(p => p.id === S.set.planOff.id);
    openSheet('Reading plans', `${off ? `<p class="row"><button class="btn primary" id="planresume">Resume ${esc(off.name)}</button></p>` : ''}<p class="hint" style="margin-top:0">Pick a plan. Days are balanced by length, and progress is saved on this device.</p><ul class="list">${PLANS.map(p => `<li><button data-plan="${p.id}"><b>${esc(p.name)}</b><span class="meta">${p.days} days</span></button></li>`).join('')}</ul>`);
    if (off) $('#planresume').onclick = () => { S.plan = S.set.planOff; S.set.planOff = null; save(); openPlans(); };
    return;
  }
  const days = planDays(P), done = new Set(S.plan.done || []), di = Math.max(0, Math.min(days.length - 1, dayIndex(S.plan.start)));
  const pct = Math.round(done.size / days.length * 100), behind = [...Array(di).keys()].filter(i => !done.has(i));
  const dayRow = i => `<li class="pday${done.has(i) ? ' done' : ''}"><button class="pcheck" data-pday="${i}" aria-pressed="${done.has(i)}" aria-label="Mark day ${i + 1} ${done.has(i) ? 'not done' : 'done'}">${done.has(i) ? '✓' : ''}</button><b>Day ${i + 1}</b><span>${rangeLabel(days[i]).map(r => `<a class="ref" href="${r.href}">${esc(r.text)}</a>`).join(', ')}</span></li>`;
  openSheet(P.name, `<div class="pbar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <p class="hint" style="margin-top:6px">${done.size} of ${days.length} days read · ${pct}%${behind.length ? ` · ${behind.length} day${behind.length > 1 ? 's' : ''} to catch up` : ''}</p>
    <h3>Today · day ${di + 1}</h3><ul class="list plan">${dayRow(di)}</ul>
    ${behind.length ? `<h3>Catch up</h3><ul class="list plan">${behind.slice(-7).map(dayRow).join('')}</ul>` : ''}
    <h3>Coming up</h3><ul class="list plan">${[...Array(6).keys()].map(k => di + 1 + k).filter(i => i < days.length).map(dayRow).join('')}</ul>
    <div class="row end"><button class="btn" id="planpause">Pause plan</button><button class="btn" id="planreset">Change plan</button></div>`);
  $('#planreset').onclick = () => { S.plan = null; S.set.planOff = null; save(); openPlans(); };
  $('#planpause').onclick = () => { S.set.planOff = S.plan; S.plan = null; save(); openPlans(); toast('Plan paused. Your progress is kept; resume it from Reading plans.'); };
}

