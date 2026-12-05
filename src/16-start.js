/* ---------- welcome tour: four short cards the first time the reader opens ---------- */
const TOUR = [
  { t: 'Welcome to Notation Bible', b: 'Read the Bible and mark it up like a paper Bible: highlight, write notes, and open commentary right in the text.' },
  { t: 'Highlight by dragging', b: 'Drag your finger or mouse across words to highlight them. Pick the highlighter and its colour in the bar at the bottom.', at: '#toolbar' },
  { t: 'Write a note', b: 'After you highlight, a note box opens under the verse. Write in it and tap Save. Tap a note later to change it.' },
  { t: 'Everything else is in the menu', b: 'Tap the N button for Highlights & notes, Devotionals, commentary and Settings. Settings has bigger text, high contrast and bigger buttons.', at: '#menubtn' },
];
function startTour(step = 0) {
  $('#tour')?.remove(); $$('.tourspot, .tourup').forEach(x => x.classList.remove('tourspot', 'tourup'));
  if (step >= TOUR.length) { S.set.toured = 1; save(); return; }
  const s = TOUR[step], last = step === TOUR.length - 1;
  const el = document.createElement('div'); el.id = 'tour'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tourt');
  el.innerHTML = `<div class="tourcard"><p class="tourstep">${step + 1} of ${TOUR.length}</p><h2 id="tourt">${esc(s.t)}</h2><p>${esc(s.b)}</p>
    <div class="row">${step ? '<button class="btn" data-tour="back">Back</button>' : '<button class="btn" data-tour="skip">Skip</button>'}<button class="btn primary" data-tour="next">${last ? 'Start reading' : 'Next'}</button></div></div>`;
  document.body.appendChild(el);
  if (s.at) { const t = $(s.at); if (t) { t.classList.add('tourspot'); t.closest('.bar')?.classList.add('tourup'); if (t.id === 'toolbar' && t.classList.contains('collapsed')) $('#tbfab')?.click(); } }
  el.onclick = e => { const b = e.target.closest('[data-tour]'); if (!b) return; const k = b.dataset.tour; startTour(k === 'next' ? step + 1 : k === 'back' ? step - 1 : TOUR.length); };
  el.onkeydown = e => { if (e.key === 'Escape') startTour(TOUR.length); };
  $('[data-tour="next"]', el).focus();
}
window.NotationBible.tour = startTour;

/* ---------- start ---------- */
(async () => {
  M = (await getJSON('data/manifest.json')) || M;
  await loadPacks();
  // 1.12.1: Commentary that is switched on is shown in the text, in full (once; a later choice of Markers stands)
  if (!S.set.cmInline) { if (S.set.layers.commentary === 'markers') S.set.layers.commentary = 'inline'; S.set.cmInline = true; save(); }
  studyIdx = (await getJSON('data/studies/index.json')) || [];
  if (synth) synth.onvoiceschanged = () => {};
  setTimeout(recLoad, 5000);
  if (S.set.ipad && window.top === window && innerWidth >= 900) ipadView(true);
  renderToolbar(); bumpIdle(); await render();
  accountStart();
  setTimeout(lexReady, 2500); // Strong's taps are instant once it's in
  // the tour once, for someone new (not for readers who already have marks, nor for automated tests)
  if (!S.set.toured) { if (S.ann.length || navigator.webdriver) { S.set.toured = 1; save(); } else setTimeout(() => startTour(0), 600); }
})();
}
