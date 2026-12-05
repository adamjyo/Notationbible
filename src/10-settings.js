/* ---------- settings ---------- */
/* ---------- Credits: every author, text and data source the app uses ---------- */
const VIA = {
  helloao: ['HelloAO Free Use Bible API', 'https://bible.helloao.org'],
  crosswire: ['CrossWire Bible Society SWORD modules', 'https://crosswire.org/sword/'],
  sermonindex: ['SermonIndex.net', 'https://www.sermonindex.net/commentary/'],
  ccel: ['Christian Classics Ethereal Library', 'https://ccel.org'],
  pillar: ['pillar-commentary-data (MIT licence)', 'https://github.com/thefrenchpressed/pillar-commentary-data'],
  aquifer: ['Bible Aquifer', 'https://github.com/BibleAquifer/SILOpenTranslatorsNotes'],
};
const CM_VIA = { jfb: 'helloao', 'matthew-henry': 'helloao', tyndale: 'helloao', calvin: 'helloao', gill: 'helloao', barnes: 'helloao', geneva: 'helloao',
  meyer: 'pillar', 'treasury-of-david': 'crosswire', 'spurgeon-expositions': 'sermonindex', poole: 'sermonindex', pulpit: 'sermonindex',
  ellicott: 'sermonindex', maclaren: 'sermonindex', 'spurgeon-sermons': 'ccel', 'sil-otn': 'aquifer' };
// every commentary pack, so Credits are complete even when the catalogue cannot be reached
const PACK_CREDITS = {"matthew-henry": {"name": "Matthew Henry", "about": "Commentary on the Whole Bible (1706–21). Warm, devotional and practical.", "license": "Public domain"}, "tyndale": {"name": "Tyndale Open Study Notes", "about": "Modern study-Bible notes.", "license": "CC BY-SA 4.0", "credit": "Tyndale Open Study Notes © 2022 Tyndale House Publishers, licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0). Free at tyndaleopenresources.com."}, "calvin": {"name": "John Calvin", "about": "Calvin's Commentaries (1540s–1560s), on the books he wrote about.", "license": "Public domain"}, "gill": {"name": "John Gill", "about": "Exposition of the Entire Bible (1746–63). A Baptist scholar's verse-by-verse commentary, rich in Hebrew, Greek and rabbinic learning.", "license": "Public domain"}, "barnes": {"name": "Barnes' Notes", "about": "Albert Barnes, Notes on the New Testament (1832–51). Plain and clear.", "license": "Public domain"}, "geneva": {"name": "Geneva Bible Notes (1599)", "about": "The marginal notes of the 1599 Geneva Bible.", "license": "Public domain"}, "meyer": {"name": "F. B. Meyer", "about": "Through the Bible Day by Day (1914–18). Short devotional readings.", "license": "Public domain"}, "treasury-of-david": {"name": "Spurgeon's Treasury of David", "about": "C. H. Spurgeon's exposition of the Psalms (1869–85).", "license": "Public domain"}, "spurgeon-expositions": {"name": "Spurgeon's Expositions", "about": "C. H. Spurgeon's comments as he read Scripture aloud to his congregation, verse by verse, with his commentary on Matthew, The Gospel of the Kingdom (1893). Compiled by SermonIndex.", "license": "Public domain"}, "spurgeon-sermons": {"name": "Spurgeon's Sermons", "about": "The New Park Street and Metropolitan Tabernacle Pulpit (1855–1917): every sermon, under the verse it preaches on. Text from CCEL.", "license": "Public domain"}, "poole": {"name": "Matthew Poole", "about": "Annotations upon the Holy Bible (1683–85).", "license": "Public domain"}, "pulpit": {"name": "Pulpit Commentary", "about": "The Pulpit Commentary (1880–1919), exposition.", "license": "Public domain"}, "ellicott": {"name": "Ellicott's Commentary", "about": "Commentary for English Readers (1878–84).", "license": "Public domain"}, "maclaren": {"name": "MacLaren's Expositions", "about": "Alexander MacLaren, Expositions of Holy Scripture (1904–10): sermons on passages.", "license": "Public domain"}, "sil-otn": {"name": "SIL Open Translator's Notes", "about": "Verse-by-verse notes written for Bible translators, following the Berean Standard Bible's wording: what the Greek and Hebrew mean, how sentences connect, other ways to say each phrase. 36 books so far.", "license": "CC BY-SA 4.0", "credit": "Open Translator's Notes © 2024 SIL International (opentn.bible), licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0); data from Bible Aquifer. Reformatted for Notation Bible; this pack is shared under the same license."}};
const DV_VIA = { 'spurgeon-morning-evening': 'crosswire', 'faiths-checkbook': 'ccel' };
const ext = (t, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
const via = k => VIA[k] ? ` Text via ${ext(...VIA[k])}.` : '';
function creditsHTML() {
  const li = (name, body) => `<li><b>${esc(name)}</b> ${body}</li>`;
  const grp = (title, items) => items.length ? `<h4>${title}</h4><ul class="credits">${items.join('')}</ul>` : '';
  const versions = typeof allVersions === 'function' ? allVersions().filter(v => v.id !== 'bsb') : [];
  const have = new Set((M.layers.commentary || []).map(c => c.id));
  const cms = [...(M.layers.commentary || []), ...Object.entries(PACK_CREDITS).filter(([id]) => !have.has(id)).map(([id, c]) => ({ id, ...c }))];
  return `<details class="creditsbox" id="credits"><summary><h3>Credits</h3></summary>
  <p class="hint">Notation Bible is built on the work of many people. Thank you to every translator, author, editor and project below.</p>
  ${grp('The Bible', [
    li('Berean Standard Bible (BSB)', `The Holy Bible, Berean Standard Bible, BSB, is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com and the Berean Bible Translation Committee. Dedicated to the public domain on April 30, 2023. Text, headings, footnotes and the interlinear translation tables from ${ext('BereanBible.com', 'https://berean.bible')}.`),
    ...versions.map(v => li(v.name, esc(v.credit || v.license || ''))),
  ])}
  ${grp('Original languages', [
    li('Greek and Hebrew lexicons', `STEPBible.org brief lexicons (TBESG, TBESH) by Tyndale House, Cambridge, licensed ${ext('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')}. ${ext('stepbible.org', 'https://www.stepbible.org')}`),
    li("Strong's numbers", 'James Strong, Exhaustive Concordance of the Bible (1890), public domain.'),
  ])}
  ${grp('Cross references', [
    li('Treasury of Scripture Knowledge', `Compiled in the 19th century (R. A. Torrey edition), public domain; matched phrase by phrase to the BSB by ${ext('CrossReferences.org', 'https://github.com/CrossReferences-org/bible-cross-references')}, licensed CC BY 4.0.`),
    li('OpenBible.info cross references', `By ${ext('OpenBible.info', 'https://www.openbible.info/labs/cross-references/')}, licensed CC BY.`),
  ])}
  ${grp('Commentaries', cms.map(c => li(c.name, `${esc(c.about || '')} ${esc(c.credit || c.license || '')}.${via(CM_VIA[c.id])}`.replace(/\.\./g, '.'))))}
  ${grp('Devotionals', DEVOS().map(d => li(d.name, `${esc(d.about || '')} Public domain.${via(DV_VIA[d.id])}`)))}
  ${M.ttb ? grp('Audio', [li('Thru the Bible with Dr. J. Vernon McGee', `© Thru the Bible Radio Network, ${ext('ttb.org', 'https://ttb.org')}. Episodes are listed by ${ext('OnePlace', 'https://www.oneplace.com/ministries/thru-the-bible-with-j-vernon-mcgee/')} and play from Thru the Bible's own podcast feed; nothing is copied. The way to list them follows ${ext('optio50/Thru-The-Bible', 'https://github.com/optio50/Thru-The-Bible')}.`)]) : ''}
  ${grp('Books', [
    li('Creeds, confessions and catechisms', `Public-domain texts from ${ext('Creeds.json', 'https://github.com/NonlinearFruit/Creeds.json')} by NonlinearFruit (Unlicense); only texts it marks public domain are included.`),
    li('Import from Gutenberg', `Free public-domain books from ${ext('Project Gutenberg', 'https://www.gutenberg.org')}, prepared by its volunteers; searched and fetched through this site.`),
    li('PDF reader', `${ext('pdf.js', 'https://github.com/mozilla/pdf.js')} by Mozilla, Apache License 2.0. Your own PDFs and ePubs stay on your device.`),
  ])}
  ${grp('Verse addresses', [li('Bible Numbers 1.0', `The numeric verse address standard used here (John 3:16 = 43:003:016), by Adam (adamjyo) for Notation Bible. Specification and data dedicated to the public domain (CC0 1.0). ${ext('github.com/adamjyo/biblenumbers', BN_SPEC)}`)])}
  ${grp('Study tools', [
    li("Easton's Bible Dictionary", `M. G. Easton (1897), public domain; data from ${ext('eastons-bible-dictionary-json', 'https://github.com/garydavenport73/eastons-bible-dictionary-json')} (MIT licence).`),
    li("Nave's Topical Bible and Torrey's New Topical Textbook", `Orville J. Nave (1896) and R. A. Torrey (1897), public domain; data from ${ext('topical-bible-search', 'https://github.com/j86schroeder/topical-bible-search')} (MIT licence).`),
    li('Bible places', `${ext('OpenBible.info Bible Geocoding Data', 'https://github.com/openbibleinfo/Bible-Geocoding-Data')}, licensed CC BY 4.0.`),
    li('Parallel texts (KJV, ASV, WEB, YLT)', `Public domain; text via ${ext('scrollmapper/bible_databases', 'https://github.com/scrollmapper/bible_databases')} (MIT licence).`),
  ])}
  ${grp('Fonts', [
    li('Sofia Sans Extra Condensed', 'Lettersoup (Botio Nikoltchev and Ani Petrova).'),
    li('Source Serif 4 and Source Sans 3', 'Frank Grießhammer and Paul D. Hunt for Adobe.'),
    li('IBM Plex Sans', 'Mike Abbink and Bold Monday for IBM.'),
    li('Gentium Book Plus', 'Victor Gaultney and SIL International.'),
    li('Noto Serif Hebrew', 'Google.'),
    li('Architects Daughter', 'Kimberly Geswein.'),
    li('Caveat', 'Impallari Type.'),
    `<li class="hint">All under the SIL Open Font License 1.1, served by Google Fonts.</li>`,
  ])}
  ${grp('Collections that made the texts available', Object.values(VIA).map(([t, u]) => `<li>${ext(t, u)}</li>`))}
  </details>`;
}
function openSettings() {
  const L = S.set.layers;
  const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-set="${name}" data-val="${v}" aria-pressed="${String(val) === String(v)}">${t}</button>`).join('')}</div>`;
  const vs = voices();
  const vers = myVersions(), more = allVersions().length > vers.length;
  openSheet('Settings', `<div class="set">
    <h3 class="setg">Text</h3>
    <div><label for="bver">Version</label><select id="bver">${vers.map(x => `<option value="${esc(x.id)}" ${x.id === ver().id ? 'selected' : ''}>${esc(x.abbr)} · ${esc(x.name)}</option>`).join('')}</select>
      <p class="hint">${ver().strongs === 'inferred' ? `Strong’s numbers in the ${esc(ver().abbr)} are inferred word by word from the KJV and WEB, so a few may be missing or approximate. ` : ''}${isBSB() ? '' : 'Strong’s numbers, the concordance and search use this version. The interlinear lines up the Greek or Hebrew under this version’s words; footnotes are the BSB’s. Highlights stay with the version they were made in; notes show in every version. '}<button class="linkbtn" data-store="bible">${more ? 'Get more versions in Resources' : 'Bible versions in Resources'}</button></p></div>
    <div><label for="sz">Text size</label><div class="range"><input id="sz" type="range" min="15" max="40" step="1" value="${S.set.size}"><output id="szo">${S.set.size}px</output></div></div>
    <div><label>Layout</label>${seg('layout', S.set.layout, [['para', 'Paragraph'], ['verse', 'Verse by verse']])}<p class="hint">In paragraph layout, inline notes and layers break the text only where they appear.</p></div>
    <div><label>Verse numbers</label>${seg('nums', S.set.nums, [[true, 'Show'], [false, 'Hide']])}</div>
    <div><label>Verse addresses</label>${seg('addr', showBN() ? 'bn' : 'trad', [['trad', 'Traditional'], ['bn', 'Bible Numbers']])}<p class="hint">Traditional writes <b>John 3:16</b>; Bible Numbers write the same verse as <b>43:003:016</b> (book : chapter : verse) everywhere in the app: the passage bar, verse panels, cross references, commentary, search and copied verses. Links like <code>#43:003:016</code> and searches for them work either way. <a href="${BN_SPEC}" target="_blank" rel="noopener">The standard</a>.</p></div>
    <h3 class="setg">Look</h3>
    <div><label>Appearance</label>${seg('theme', S.set.theme, [['dark', 'Dark'], ['light', 'Light'], ['system', 'Match system']])}</div>
    <div><label>High contrast</label>${seg('contrast', !!S.set.contrast, [[false, 'Off'], [true, 'On']])}<p class="hint">Brighter text, stronger lines and colours, for easier reading.</p></div>
    <div><label>Bigger buttons</label>${seg('big', !!S.set.big, [[false, 'Off'], [true, 'On']])}<p class="hint">Larger menu items, buttons and labels, easier to see and tap.</p></div>
    <div><label>Highlights and markup</label>${seg('markup', S.set.markup, [[true, 'Show'], [false, 'Hide']])}</div>
    ${window.top !== window || innerWidth >= 900 ? `<div><label>iPad view</label>${seg('ipad', !!S.set.ipad, [[false, 'Off'], [true, 'On']])}<p class="hint">Shows the mobile layout in an iPad frame, so you can see it on a computer. Use the mouse where you would use a finger.</p></div>` : ''}
    <div><label>Welcome tour</label><button class="btn" data-tourstart>Show the welcome tour again</button></div>
    <h3 class="setg">Read aloud</h3>
    <div><label for="voice">Voice</label><select id="voice"><option value="">Human recording (when available)</option><option value="sys" ${S.set.voice === 'sys' ? 'selected' : ''}>Computer voice, system default</option>${vs.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === S.set.voice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}</select></div>
    <div><label>When a chapter ends</label>${seg('cont', S.set.cont, [[true, 'Keep reading'], [false, 'Stop']])}</div>
    ${OFF.on ? `<h3 class="setg">Offline</h3><div><p class="hint" id="offst" style="margin:0">${offlineText()}</p></div>` : ''}
    <details class="setmore"><summary>How each layer shows</summary>
    ${LAYERS.map(l => `<div class="lrow"><span>${l.name}</span><small>${l.help}</small>${seg('layer:' + l.k, L[l.k], l.modes.map(m => [m, l.labels[m]]))}</div>`).join('')}
    ${compareList().length ? `<div><label>Compare with</label>${seg('compareTr', compareId(), compareList().map(t => [t.id, t.abbr]))}<p class="hint">${esc(trName(compareId())?.name || '')}. Turn on with the Compare layer.</p></div>` : ''}
    ${M.layers.tsk ? `<div><label>Cross references from</label>${seg('xrefSrc', useTSK() ? 'tsk' : 'openbible', [['tsk', 'Treasury of Scripture Knowledge'], ['openbible', 'OpenBible.info']])}<p class="hint">${useTSK() ? 'Grouped by the words in the verse they explain.' : 'A single list, ranked by readers’ votes.'}</p></div>` : ''}
    </details>
    <p class="hint">${esc(ver().name)}: ${esc(ver().credit || ver().license || '')}${isBSB() ? '' : ` Paragraph breaks follow the BSB.`} Full acknowledgements are under Credits below.</p>
  </div>
    ${creditsHTML()}`);
  $('#sz').oninput = e => { S.set.size = +e.target.value; $('#szo').textContent = S.set.size + 'px'; reader.style.setProperty('--size', S.set.size + 'px'); save(); };
  $('#voice').onchange = e => { S.set.voice = e.target.value; speech.recBad = false; save(); };
  $('#bver').onchange = e => setVersion(e.target.value, true);
  if (OFF.on) navigator.serviceWorker.controller?.postMessage({ type: 'nb-status' });
}
// the top bar's version dropdown: full names, abbreviations on a phone
const phoneMQ = matchMedia('(max-width: 600px)');
function verPicker() {
  const hv = $('#hver'); if (!hv) return;
  hv.hidden = !!cur.bk;
  const short = phoneMQ.matches;
  hv.innerHTML = myVersions().map(x => `<option value="${esc(x.id)}"${x.id === ver().id ? ' selected' : ''}>${esc(short ? x.abbr : x.name)}</option>`).join('') + `<option value="+more">${short ? 'More…' : 'Get more versions…'}</option>`;
  hv.title = ver().name;
}
phoneMQ.addEventListener?.('change', verPicker);
function openVersions() { // the top bar's (BSB): switch between your versions
  const vs = myVersions();
  openSheet('Version', `<ul class="store">${vs.map(x => `<li class="sitem"><div><b>${esc(x.name)}</b><span>${esc(x.abbr)}</span></div>${x.id === ver().id ? '<span class="sgot">Reading</span>' : `<button class="btn" data-setver="${esc(x.id)}">Read</button>`}</li>`).join('')}</ul>
    <p class="hint"><button class="linkbtn" data-store="bible">Get more versions in Load Resources</button></p>`);
}
function setVersion(id, reopen) {
  S.set.version = id; save();
  render().then(() => { if (!menu.hidden) renderMenu(); if (reopen) openSettings(); });
}
sheet.addEventListener('click', e => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  const name = b.dataset.set, raw = b.dataset.val, val = raw === 'true' ? true : raw === 'false' ? false : raw;
  if (name === 'ipad') { S.set.ipad = val; save(); closeSheet(); return ipadView(val); }
  if (name === 'preset') { Object.assign(S.set.layers, PRESETS[val]); S.set.noteOv = {}; S.set.cmOv = {}; }
  else if (name.startsWith('layer:')) { S.set.layers[name.slice(6)] = val; if (name === 'layer:notes') S.set.noteOv = {}; if (name === 'layer:commentary') S.set.cmOv = {}; }
  else S.set[name] = val;
  if (name === 'theme' || name === 'contrast' || name === 'big') applyTheme();
  const y = $('#sheetbody').scrollTop; save(); render(); openSettings(); $('#sheetbody').scrollTop = y;
});

/* ---------- iPad view: the whole app, at iPad size, inside a device frame (a page inside a page, so the mobile layout really applies) ---------- */
function ipadView(on) {
  if (window.top !== window) { parent.postMessage({ nbIpad: on }, location.origin); return; } // inside the frame: ask the outer page
  if (!on) { location.reload(); return; } // back to the plain page, which re-reads what the frame saved
  if ($('#ipadview')) return;
  const land = () => !!S.set.ipadLand, W = () => land() ? 1180 : 820, H = () => land() ? 820 : 1180, BZ = 24;
  const v = document.createElement('div'); v.id = 'ipadview';
  v.innerHTML = `<div class="ipbar"><button id="iprot" type="button">Rotate</button><button id="ipexit" type="button">Exit iPad view</button></div><div class="ipwrap"><div class="ipdev"><iframe title="Notation Bible on an iPad" src="${esc(location.href)}" allow="autoplay; clipboard-write"></iframe></div></div>`;
  document.body.appendChild(v);
  const fr = v.querySelector('iframe'), dev = v.querySelector('.ipdev'), wrap = v.querySelector('.ipwrap');
  const fit = () => {
    const w = W(), h = H(), k = Math.min(1, (innerWidth - 40) / (w + BZ * 2), (innerHeight - 80) / (h + BZ * 2));
    fr.style.width = w + 'px'; fr.style.height = h + 'px'; dev.style.width = w + BZ * 2 + 'px'; dev.style.height = h + BZ * 2 + 'px';
    dev.style.transform = `scale(${k})`; wrap.style.width = (w + BZ * 2) * k + 'px'; wrap.style.height = (h + BZ * 2) * k + 'px';
  };
  fit(); addEventListener('resize', fit);
  v.querySelector('#iprot').onclick = () => { S.set.ipadLand = !S.set.ipadLand; save(); fit(); };
  v.querySelector('#ipexit').onclick = () => { S.set.ipad = false; save(); location.reload(); };
  fr.addEventListener('load', () => fr.contentWindow?.focus());
}
addEventListener('message', e => { if (e.origin === location.origin && window.top === window && e.data && 'nbIpad' in e.data) { S.set.ipad = !!e.data.nbIpad; save(); ipadView(S.set.ipad); } });

