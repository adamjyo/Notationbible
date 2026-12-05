/* ---------- notes (with dictation) ---------- */
// After something is highlighted, a note box opens in the text under it, in the highlight's colour.
// Writing in it adds a note tied to the same words; Close (or leaving it empty) keeps just the highlight.
let notePop = null;
function closeNotePop() { if (notePop) { stopDictation(); notePop.remove(); notePop = null; } }
function offerNote(g) {
  closeNotePop();
  const items = S.ann.filter(a => a.g === g); if (!items.length) return;
  return newNoteBox({ targets: Object.assign(items.map(a => ({ a: a.a, s: a.s, e: a.e, tr: a.tr, q: a.q })), { q: items[0].q }), hg: g, c: items[0].c });
}

/* Notes are written and edited in place, in the text where they sit: no panel. */
const anchorEl = a => document.querySelector(`[data-anchor="${CSS.escape(a)}"]`);
const inSheet = el => !!el && sheet.contains(el);
async function noteEditor({ targets: t, g, verse, listen }) {
  if (document.body.classList.contains('nt-open')) return noteSheet({ targets: t, g, verse, listen }); // inside a NoteTree there is no page to write on
  if (verse && chap?.verses) { const id = `${chap.b}.${chap.c}.${verse}`; t = [{ a: id, s: 0, e: plain(chap.verses[verse - 1]).length }]; t.q = plain(chap.verses[verse - 1]); }
  // a note on something in the open panel (commentary, a devotional, a study) is written there; otherwise the panel closes
  const where0 = g ? $(`.ib.mynote [data-anchor="nt:${CSS.escape(g)}"]`) : t?.length ? anchorEl(t[t.length - 1].a) : null;
  if (!sheet.hidden && !inSheet(where0)) closeSheet();
  if (g) return editNoteInline(g, { listen });
  if (!t?.length) return;
  if (!newNoteBox({ targets: t, focus: true, listen })) noteSheet({ targets: t, listen });
}
// A new note is a box in the text, in the place and look it will have once saved. Nothing is kept
// until words are written in it; an empty box goes away when you click elsewhere or press Escape.
function newNoteBox({ targets: t, hg, c, focus, listen }) {
  if (noteEdit) noteEdit.commit();
  const last = t[t.length - 1], el = anchorEl(last.a); if (!el) return false;
  const nc = c && HILITES.includes(c) ? c : HILITES.includes(S.set.toolColor.hl) ? S.set.toolColor.hl : 'yellow';
  const host = document.createElement('div');
  host.className = 'ib mynote xnote editing isnew'; host.dataset.skip = ''; host.style.setProperty('--nc', `var(--sw-${nc})`);
  host.innerHTML = `<div><textarea class="ntin" rows="2" aria-label="New note" placeholder="Add a note… **bold**, *italic*, and references like John 3:16 become links."></textarea>
    <div class="ntrow"><button type="button" class="btn rec" data-ntmic>${ICON.mic}<span>Dictate</span></button><span class="hint" data-ntstate></span><button type="button" class="btn" data-ntx aria-label="Close without a note">Close</button><button type="button" class="btn primary" data-ntsave>Save</button></div></div>`;
  const vb = verseAnchor(last.a) && el.closest('.vb');
  if (vb) vb.append(host); else if (last.a.startsWith('bk:')) (el.closest('p, li, blockquote, h2, h3, h4') || el).after(host); else noteSpot(el, last.e).after(host);
  const ta = $('textarea', host), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px'; };
  ta.addEventListener('input', grow);
  let closed = false;
  const finish = keep => {
    if (closed) return; closed = true; if (noteEdit?.host === host) noteEdit = null; stopDictation();
    const n = ta.value.trim();
    host.remove();
    if (!keep || !n) return;
    const gg = uid();
    for (const x of t) S.ann.push({ id: uid(), g: gg, a: x.a, s: x.s, e: x.e, k: 'note', n, c: nc, q: t.q || x.q, ...(hg ? { hg } : {}), ...(x.tr || verseAnchor(x.a) ? { tr: x.tr || ver().id } : {}), t: Date.now() });
    (S.set.noteOv ||= {})[gg] = 1;
    save(); render(); toast('Note saved'); nudgeSignIn();
  };
  noteEdit = { host, commit: () => finish(true) };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
  });
  host.addEventListener('focusout', () => setTimeout(() => { if (!closed && !host.contains(document.activeElement)) finish(true); }, 0));
  for (const b of $$('button', host)) b.addEventListener('mousedown', e => e.preventDefault());
  $('[data-ntx]', host).onclick = () => finish(false);
  $('[data-ntsave]', host).onclick = () => { if (!ta.value.trim()) return ta.focus(); finish(true); };
  $('[data-ntmic]', host).onclick = e => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; grow(); }, e.currentTarget, $('[data-ntstate]', host));
  if (focus) { ta.focus(); host.scrollIntoView({ block: 'nearest' }); }
  if (listen) $('[data-ntmic]', host).click();
  return true;
}
let noteEdit = null;
async function editNoteInline(g, { isNew, listen } = {}) {
  if (noteEdit) noteEdit.commit();
  const grp = groups().find(x => x.g === g); if (!grp) return false;
  const find = () => $(`.ib.mynote [data-anchor="nt:${CSS.escape(g)}"]`);
  let box = find();
  if (!box) { if (!isNew) { await setNotesShown([g], true); box = find(); } }
  if (!box) { if (!isNew) noteSheet({ g, listen }); return false; } // a note on commentary or a study has no box in the text
  const host = box.closest('.ib.mynote'), old = grp.n || '';
  host.classList.add('editing'); box.removeAttribute('data-anchor');
  box.innerHTML = `<textarea class="ntin" rows="2" aria-label="Note" placeholder="Write a note. **bold**, *italic*, ==highlight==, and references like John 3:16 become links."></textarea>
    <div class="ntrow"><button type="button" class="btn rec" data-ntmic>${ICON.mic}<span>Dictate</span></button><span class="hint" data-ntstate></span>${isNew ? '' : '<button type="button" class="btn" data-ntdel>Delete</button>'}</div>`;
  const ta = $('textarea', box), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px'; };
  ta.value = old; grow(); ta.addEventListener('input', grow);
  let closed = false;
  const finish = async keep => {
    if (closed) return; closed = true; noteEdit = null; stopDictation();
    const n = ta.value.trim();
    if (keep && n) { if (n !== old) { S.ann.forEach(a => { if (a.g === g) a.n = n; }); save(); if (isNew) { toast('Note saved'); nudgeSignIn(); } } }
    else if (isNew) { S.ann = S.ann.filter(a => a.g !== g); delete (S.set.noteOv || {})[g]; }
    await render();
  };
  noteEdit = { commit: () => finish(true) };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
  });
  host.addEventListener('focusout', () => setTimeout(() => { if (!closed && !host.contains(document.activeElement)) finish(true); }, 0));
  $('[data-ntmic]', box).addEventListener('mousedown', e => e.preventDefault());
  $('[data-ntmic]', box).onclick = e => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; grow(); }, e.currentTarget, $('[data-ntstate]', box));
  const del = $('[data-ntdel]', box);
  if (del) { del.addEventListener('mousedown', e => e.preventDefault()); del.onclick = () => { closed = true; noteEdit = null; stopDictation(); const before = S.ann; S.ann = S.ann.filter(a => a.g !== g); save(); render(); toast('Note deleted', 'Undo', () => { S.ann = before; save(); render(); toast('Note restored'); }); }; }
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  if (listen) $('[data-ntmic]', box).click();
  return true;
}
function noteSheet({ targets: t, g, verse, listen }) {
  const existing = g ? groups().find(x => x.g === g) : null;
  if (verse && chap?.verses) { const id = `${chap.b}.${chap.c}.${verse}`; t = [{ a: id, s: 0, e: plain(chap.verses[verse - 1]).length }]; t.q = plain(chap.verses[verse - 1]); }
  const quote = existing ? existing.q : t?.q;
  openSheet(existing ? 'Edit note' : 'New note', `<p class="quote">${esc(quote || '')}</p>
    <textarea id="ntext" autofocus placeholder="Write a note. **bold**, *italic*, ==highlight==, and references like John 3:16 or G3056 become links.">${esc(existing?.n || '')}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn rec" id="nmic">${ICON.mic}<span>Dictate</span></button><span class="hint" id="nmicstate" style="margin:0"></span></div>
    <div class="preview prose" id="nprev"></div>
    <div class="row end">${existing ? '<button class="btn" id="ndel">Delete</button>' : ''}<button class="btn primary" id="nsave">Save note</button></div>`);
  const ta = $('#ntext'), pv = $('#nprev');
  let nc = existing ? noteColor(existing) : (HILITES.includes(S.set.toolColor.hl) ? S.set.toolColor.hl : 'yellow');
  const upd = () => {
    pv.className = 'preview prose notebg'; pv.style.setProperty('--nc', `var(--sw-${nc})`);
    pv.innerHTML = ta.value.trim() ? rich(ta.value) : '<span class="hint">Preview</span>';
    $$('[data-nc]', sheet).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nc === nc)));
  };
  ta.addEventListener('input', upd); upd();
  $('#nmic').onclick = () => dictate(txt => { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + txt; upd(); }, $('#nmic'), $('#nmicstate'));
  $('#nsave').onclick = () => {
    const n = ta.value.trim(); if (!n) return toast('Write something first');
    if (existing) S.ann.forEach(a => { if (a.g === g) { a.n = n; a.c = nc; } });
    else { const gg = uid(); for (const x of t) S.ann.push({ id: uid(), g: gg, a: x.a, s: x.s, e: x.e, k: 'note', n, c: nc, q: t.q, t: Date.now() }); }
    save(); closeSheet(); render(); toast('Note saved'); nudgeSignIn();
  };
  if (existing) $('#ndel').onclick = () => { S.ann = S.ann.filter(a => a.g !== g); save(); closeSheet(); render(); toast('Note deleted'); };
  if (listen) $('#nmic').click();
}

/* ---------- speech to text ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopDictation() { if (rec) { try { rec.stop(); } catch {} rec = null; } $$('.btn.rec.live, .ico.on').forEach(b => b.classList.remove('live', 'on')); }
function dictate(onText, btn, state) {
  if (rec) { stopDictation(); return; }
  if (!SR) { toast('Voice typing needs a browser with speech recognition, such as Chrome, Edge or Safari.'); return; }
  try { rec = new SR(); } catch { toast('Voice typing is not available here.'); return; }
  rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true;
  let finalText = '';
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) { finalText = r[0].transcript.trim(); onText(finalText); } else interim += r[0].transcript; }
    if (state) state.textContent = interim ? '… ' + interim : 'Listening';
  };
  rec.onerror = e => { toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone access is blocked. Allow it in your browser, or open the hosted app.' : 'Voice typing stopped: ' + e.error); stopDictation(); if (state) state.textContent = ''; };
  rec.onend = () => { if (state) state.textContent = ''; stopDictation(); };
  try { rec.start(); btn?.classList.add(btn.classList.contains('ico') ? 'on' : 'live'); if (state) state.textContent = 'Listening'; } catch { toast('Could not start the microphone.'); rec = null; }
}

/* ---------- read aloud (text to speech) ---------- */
const speech = window.__speech = { on: false, paused: false, v: 1, tok: 0 };
const synth = window.speechSynthesis;
function voices() { return synth ? synth.getVoices().filter(v => /^en/i.test(v.lang)) : []; }
// The page follows the reading; scroll away yourself and it waits 10 seconds before following again.
let userScrollT = 0;
['wheel', 'touchmove', 'keydown'].forEach(t => addEventListener(t, e => { if (speech.on && (t !== 'keydown' || ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))) userScrollT = Date.now(); }, { passive: true }));
const followOK = () => Date.now() - userScrollT > 10000;
function highlightSpeaking() { $$('.vb.speaking').forEach(e => e.classList.remove('speaking')); const el = $('#v' + speech.v); if (el) { el.classList.add('speaking'); if (followOK()) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } $('#aulabel').textContent = label(cur.b, cur.c, speech.v); }
// iPhone: speech follows the silent switch unless the page declares it plays audio. Say so, and hold the session open with a silent clip.
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
function claimAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  try { if (!speech.keep) { const a = new Audio(SILENT_WAV); a.loop = true; a.setAttribute('playsinline', ''); speech.keep = a; } speech.keep.play().catch(() => {}); } catch {}
}
function releaseAudio() { try { speech.keep?.pause(); } catch {} }
function readState(msg) { const el = $('#aulabel'); if (el) el.textContent = label(cur.b, cur.c, speech.v) + (msg ? ' · ' + msg : ''); }
/* Human recording (free BSB reading from LibriVox, public domain): data/audio/timings.json says where each verse starts. */
let TIM = null;
const recOn = () => !!(TIM && !cur.bk && TIM.t[cur.b]?.[cur.c] && !S.set.voice && !speech.recBad);
function recLoad() { getJSON('data/audio/timings.json').then(t => { if (t?.t) TIM = t; }); }
function recChapter() { const [n, arr] = TIM.t[cur.b][cur.c]; return { n, arr, url: (TIM.base || `https://archive.org/download/${TIM.item}/`) + TIM.files[n] }; }
function recEnd(n, arr) { // where this chapter stops in its file: the next chapter's start, else the end of the file
  const bk = Object.keys(TIM.t).flatMap(b => Object.entries(TIM.t[b]).filter(([, x]) => x[0] === n).map(([c, x]) => x[1][0])).filter(t => t > arr[0]);
  return bk.length ? Math.min(...bk) : (TIM.dur[n] || 1e9);
}
function recAudio() {
  if (speech.au) return speech.au;
  const a = speech.au = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', '');
  a.addEventListener('timeupdate', () => {
    if (!speech.on || !speech.rec || speech.paused) return;
    const { arr, end } = speech.rec, t = a.currentTime;
    if (t >= end - 0.05) { speech.v = chap.verses.length + 1; return speakVerse(); }
    let i = 0; while (i + 1 < arr.length && arr[i + 1] <= t + 0.1) i++;
    if (i + 1 !== speech.v) { speech.v = i + 1; highlightSpeaking(); readState('recording'); }
  });
  a.addEventListener('ended', () => { if (speech.on && speech.rec) { speech.v = chap.verses.length + 1; speakVerse(); } });
  a.addEventListener('error', () => { if (!speech.on || !speech.rec) return; toast('Could not load the recording, so the system voice will read instead.'); speech.recBad = true; speech.rec = null; speakVerse(); });
  return a;
}
function playRec() {
  const { n, arr, url } = recChapter(), a = recAudio(), at = arr[Math.min(speech.v, arr.length) - 1] || 0;
  speech.rec = { n, arr, end: recEnd(n, arr) };
  highlightSpeaking(); readState('recording');
  const seek = () => { if (Math.abs(a.currentTime - at) > 1.2) a.currentTime = at; a.playbackRate = +S.set.rate || 1; a.play().catch(e => { if (e.name === 'NotAllowedError') toast('Tap play to start the recording.'); }); };
  if (speech.auUrl !== url) { speech.auUrl = url; a.src = url; a.play().catch(() => {}); a.addEventListener('loadedmetadata', function f() { a.removeEventListener('loadedmetadata', f); seek(); }); }
  else seek();
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: label(cur.b, cur.c, speech.v), artist: 'Berean Standard Bible', album: 'Notation Bible' }); navigator.mediaSession.setActionHandler('previoustrack', () => jump(-1)); navigator.mediaSession.setActionHandler('nexttrack', () => jump(1)); navigator.mediaSession.setActionHandler('play', () => $('#apause').click()); navigator.mediaSession.setActionHandler('pause', () => $('#apause').click()); } catch {} }
}
function speakVerse(delay = 0) {
  if (!speech.on || !chap?.verses) return;
  if (speech.v > chap.verses.length) {
    if (cur.bk) { // a book: on to its next chapter
      if (speech.sleepCh) { toast('Sleep timer: reading stopped at the end of the chapter.'); return stopReading(); }
      if (S.set.cont && chap.book && cur.c < chap.book.ch.length) { speech.v = 1; speech.wait = true; goBook(cur.bk, cur.c + 1); return; }
      return stopReading();
    }
    if (speech.sleepCh) { toast('Sleep timer: reading stopped at the end of the chapter.'); return stopReading(); }
    const nx = nextOf(cur.b, cur.c);
    if (S.set.cont && nx && M.books[nx.b]?.[nx.c]) { speech.v = 1; speech.wait = true; go(nx.b, nx.c); return; }
    return stopReading();
  }
  if (recOn()) return playRec();
  speech.rec = null; try { speech.au?.pause(); } catch {}
  highlightSpeaking();
  const u = new SpeechSynthesisUtterance(plain(chap.verses[speech.v - 1]).replace(/\bLORD\b/g, 'Lord'));
  u.rate = +S.set.rate || 1; const vv = voices().find(v => v.voiceURI === S.set.voice); if (vv) u.voice = vv;
  u.lang = vv?.lang || 'en-US'; // without a language Safari can stay silent
  speech.u = u; // keep a reference: a spoken utterance that is garbage-collected never reports its end, and reading stalls
  const tok = ++speech.tok;
  clearTimeout(speech.dog);
  u.onstart = () => { clearTimeout(speech.dog); readState('speaking'); };
  speech.dog = setTimeout(() => { if (speech.on && tok === speech.tok && !synth.speaking) { readState('no sound: ' + (synth.getVoices().length) + ' voices'); toast('Nothing is being read. Turn the volume up and the silent switch off (side of an iPhone), then try again.'); } }, 4500);
  u.onend = () => { if (speech.on && tok === speech.tok && !speech.paused) { speech.v++; speakVerse(); } };
  u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') { toast('Read aloud stopped: ' + e.error); readState('error ' + e.error); stopReading(); } };
  const fire = () => { if (!speech.on || tok !== speech.tok) return; try { synth.resume(); } catch {} synth.speak(u); };
  // right after cancel() Chrome and Safari drop a new utterance, so wait a moment; the first one from a tap goes at once, inside the tap
  delay ? setTimeout(fire, delay) : fire();
}
function startReading(v) {
  if (!synth) return toast('Read aloud needs a browser with speech synthesis.');
  if (!chap?.verses) return toast('Nothing to read in this chapter yet.');
  if (!recOn()) claimAudio(); const busy = synth.speaking || synth.pending; synth.cancel(); Object.assign(speech, { on: true, paused: false, v: v || 1 });
  $('#audiobar').hidden = false; markbar.hidden = true; setPauseIcon(); $('#arate').value = String(S.set.rate);
  speakVerse(busy ? 150 : 0);
}
function stopReading() { releaseAudio(); try { speech.au?.pause(); } catch {} speech.rec = null; speech.on = false; speech.tok++; clearTimeout(speech.dog); synth?.cancel(); $('#audiobar').hidden = true; $$('.vb.speaking').forEach(e => e.classList.remove('speaking')); setSleep(0); }
const setPauseIcon = () => { $('#apause').innerHTML = speech.paused ? ICON.play : ICON.pause; $('#apause').setAttribute('aria-label', speech.paused ? 'Resume' : 'Pause'); };
function jump(d) { if (!speech.on) return; speech.tok++; synth?.cancel(); speech.paused = false; setPauseIcon(); speech.v = Math.max(1, speech.v + d); speakVerse(150); }
$('#apause').onclick = () => { if (speech.paused) { speech.rec ? speech.au.play().catch(() => {}) : synth.resume(); speech.paused = false; } else { speech.rec ? speech.au.pause() : synth.pause(); speech.paused = true; } setPauseIcon(); };
$('#astop').onclick = stopReading;
$('#aprev').onclick = () => jump(-1); $('#anext').onclick = () => jump(1);
// Sleep timer: stop reading after a while, or at the end of this chapter
function setSleep(v) {
  clearTimeout(speech.sleepT); clearInterval(speech.sleepTick); speech.sleepCh = v === 'ch'; speech.sleepAt = 0;
  const sel = $('#asleep'); if (sel) { sel.value = String(v); [...sel.options].forEach(o => { o.textContent = o.dataset.t ||= o.textContent; }); }
  if (+v > 0) {
    speech.sleepAt = Date.now() + v * 60000;
    speech.sleepT = setTimeout(() => { if (speech.on) { stopReading(); toast('Sleep timer: reading stopped.'); } setSleep(0); }, v * 60000);
    const opt = sel?.selectedOptions[0];
    speech.sleepTick = setInterval(() => { const m = Math.max(1, Math.ceil((speech.sleepAt - Date.now()) / 60000)); if (opt) opt.textContent = `Stops in ${m} min`; }, 30000);
  }
}
$('#asleep').onchange = e => { setSleep(e.target.value); if (e.target.value !== '0') toast(e.target.value === 'ch' ? 'Reading will stop at the end of this chapter.' : `Reading will stop in ${e.target.value >= 60 ? '1 hour' : e.target.value + ' minutes'}.`); };
$('#arate').onchange = e => { S.set.rate = +e.target.value; save(); if (speech.on) jump(0); };

