/* ---------- start ---------- */
(async () => {
  M = (await getJSON('data/manifest.json')) || M;
  await loadPacks();
  // 1.12.1: Commentary that is switched on is shown in the text, in full (once; a later choice of Markers stands)
  if (!S.set.cmInline) { if (S.set.layers.commentary === 'markers') S.set.layers.commentary = 'inline'; S.set.cmInline = true; save(); }
  studyIdx = (await getJSON('data/studies/index.json')) || [];
  await loadLex();
  if (synth) synth.onvoiceschanged = () => {};
  setTimeout(recLoad, 1500);
  if (S.set.ipad && window.top === window && innerWidth >= 900) ipadView(true);
  renderToolbar(); bumpIdle(); await render();
  accountStart();
})();
}

