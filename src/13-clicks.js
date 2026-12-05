/* ---------- global clicks ---------- */
document.addEventListener('click', async e => {
  const t = e.target;
  const q = s => t.closest(s);
  if (q('#nt')) return; // NoteTree handles its own clicks
  if (q('.ib.mynote.editing')) return; // writing a note in place
  if (q('[data-more]')) { const m = q('[data-more]'); m.previousElementSibling?.classList.remove('long'); m.remove(); return; }
  if (q('[data-store]')) { closeMenu(); return openStore(q('[data-store]').dataset.store); }
  if (q('[data-get]')) return storeGet(q('[data-get]').dataset.get);
  if (q('[data-drop]')) return storeDrop(q('[data-drop]').dataset.drop);
  if (q('[data-cmsel],[data-stsel],[data-plsel]')) return; // a dropdown: its change event does the work
  if (q('[data-copybn]')) { const n = q('[data-copybn]').dataset.copybn; return doCopy(n).then(ok => toast(ok ? `Copied ${n}` : 'Could not copy')); }
  if (q('[data-ttb]')) return playTTB(q('[data-ttb]').dataset.ttb);
  if (q('[data-ttbclose]')) { $('#ttbplayer')?.remove(); return; }
  if (q('[data-devo]')) { const [id, dd, sl] = q('[data-devo]').dataset.devo.split('|'); closeMenu(); return openDevotional(id, dd, sl); }
  if (q('[data-groups]')) { closeMenu(); return openGroups(); }
  if (q('[data-acct]')) return openAccount();
  if (q('#sheet') && (q('[data-gcreate],[data-gjoin],[data-gshare],[data-gleave],[data-gremove],[data-grename],[data-gcopy],[data-gshow]'))) return groupAction(e);
  if (q('[data-tourstart]')) { closeSheet(); return startTour(0); }
  if (q('#menubtn')) return menu.hidden ? openMenu() : closeMenu(true);
  if (menu.contains(t) && q('[data-cmsel],[data-stsel],[data-plsel]')) return; // dropdowns stay open in the menu
  if (q('[data-plopen]')) { closeMenu(); return openPlans(); }
  if (menu.contains(t) && q('.mdd') && !q('[data-layer]')) return; // a click beside a row's dropdown and toggle does nothing
  if (menu.contains(t)) {
    if (q('[data-layer]')) return toggleLayer(q('[data-layer]').dataset.layer);
    closeMenu();
    if (q('#playbtn')) return speech.on ? stopReading() : startReading(cur.v || 1);
    if (q('#treesbtn')) return openTreesList();
    if (q('#plansbtn')) return openPlans();
    if (q('#storebtn')) return openStore();
    if (q('#acctbtn')) return openAccount();
  } else closeMenu();
  if (q('#refbtn')) return cur.bk ? openBookToc() : openPicker();
  if (q('[data-setver]')) { closeSheet(); return setVersion(q('[data-setver]').dataset.setver); }
  if (q('[data-test]')) return openPicker(q('[data-test]').dataset.test);
  if (q('[data-book]')) return openChapters(q('[data-book]').dataset.book);
  if (q('[data-ch]')) { const x = q('[data-ch]'); closeSheet(); return go(x.dataset.b, x.dataset.ch); }
  if (q('#prev')) { if (cur.bk) return cur.c > 1 && goBook(cur.bk, cur.c - 1); const p = prevOf(cur.b, cur.c); return p && go(p.b, p.c); }
  if (q('#next')) { if (cur.bk) return chap?.book && cur.c < chap.book.ch.length && goBook(cur.bk, cur.c + 1); const p = nextOf(cur.b, cur.c); return p && go(p.b, p.c); }
  if (q('[data-bktoc]')) return openBookToc();
  if (q('.bktoc a') || q('.sitem a[href^="#book/"]') || q('.sgot a[href^="#book/"]')) closeSheet(); // a chapter or book picked: the link opens it
  if (q('[data-bkpages]')) return openPages();
  if (q('[data-mybooks]')) { closeMenu(); return openMyBooks(); }
  if (q('[data-bkstoredrop]')) { const id = q('[data-bkstoredrop]').dataset.bkstoredrop, t = myBooks().find(b => b.id === id)?.title || 'The book'; return dropBook(id).then(() => { if (cur.bk === id) location.hash = S.last && !S.last.startsWith('#book/') ? S.last : '#john-1'; storeBooks('books'); toast(`${t} removed from My books. Your highlights and notes in it are kept.`); }); }
  if (q('[data-bkdrop]')) { const id = q('[data-bkdrop]').dataset.bkdrop; return dropBook(id).then(() => { if (cur.bk === id) location.hash = S.last && !S.last.startsWith('#book/') ? S.last : '#john-1'; openMyBooks(); }); }
  if (q('[data-bkget]')) return getFreeBook(q('[data-bkget]').dataset.bkget);
  if (q('[data-gutenberg]')) return openGutenberg();
  if (q('[data-gtimp]')) return gtImport(+q('[data-gtimp]').dataset.gtimp, q('[data-gtimp]'));
  if (q('#hsearch')) return fsearch && !fsearch.hidden ? closeSearch() : openSearch();
  if (q('#studybtn')) return openStudies();
  if (q('#savedbtn')) return openSaved();
  if (q('#setbtn')) return openSettings();
  if (q('#home')) { e.preventDefault(); return cur.bk ? goBook(cur.bk, cur.c) : go(cur.b, cur.c); }
  if (q('[data-saved]')) { SV.f = q('[data-saved]').dataset.saved; $$('[data-saved]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.saved === SV.f))); return refreshSaved(); }
  if (q('[data-svc]')) { SV.c = q('[data-svc]').dataset.svc; $$('[data-svc]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.svc === SV.c))); return refreshSaved(); }
  if (q('[data-journal]')) return saveJournal();
  if (q('[data-backup]')) return saveBackup();
  if (q('[data-tree]')) { e.preventDefault(); return openTree(q('[data-tree]').dataset.tree); }
  if (q('[data-topic]')) { const v = sheet.hidden ? null : $('#sheettitle').textContent; return openTopic(q('[data-topic]').dataset.topic, v && /:\d+$/.test(v) ? () => versePanel(+v.split(':').pop()) : null); }
  if (q('[data-plan]')) { S.plan = { id: q('[data-plan]').dataset.plan, start: today().toISOString().slice(0, 10), done: [] }; save(); return openPlans(); }
  if (q('[data-pday]')) { const i = +q('[data-pday]').dataset.pday, d = new Set(S.plan.done); d.has(i) ? d.delete(i) : d.add(i); S.plan.done = [...d]; save(); return openPlans(); }
  if (q('.plan a.ref')) { closeSheet(); return; }
  if (q('[data-ntopen]')) { const v = +q('[data-ntopen]').dataset.ntopen; return openNoteTree(v, v); }
  if (q('[data-open]')) return openAnchor(q('[data-open]').dataset.open);
  if (q('[data-study]')) return openStudy(q('[data-study]').dataset.study);
  if (q('[data-cmkey]')) { e.preventDefault(); return toggleCm(q('[data-cmkey]').dataset.cmkey.split('|')); }
  if (q('[data-note]')) { e.preventDefault(); return noteEditor({ g: q('[data-note]').dataset.note }); }
  if (tool === 'pen' && q('#reader') && !q('.mynote .npen')) return; // drawing: taps on the page don't open panels
  if (tool && q('[data-anchor]') && getSelection().isCollapsed && !q('a, button, [role=button], .vn')) return toolTap(e, t);
  // a note box: click its words to write in it. Clicking the highlighted words it hangs on shows or hides it.
  if (!tool && q('.ib.mynote:not(.editing)') && getSelection().isCollapsed && !q('a, button, [role=button]')) { const g = $('[data-anchor^="nt:"]', q('.ib.mynote'))?.dataset.anchor.slice(3); if (g) return editNoteInline(g); }
  if (!tool && q('mark[data-aid]') && getSelection().isCollapsed && toggleNotesOnMark(q('mark[data-aid]'))) { e.preventDefault(); return; }
  if (q('[data-read]')) { const v = +q('[data-read]').dataset.read; closeSheet(); return startReading(v); }
  if (q('[data-newnote]')) return noteEditor({ verse: +q('[data-newnote]').dataset.newnote });
  if (q('[data-voicenote]')) return noteEditor({ verse: +q('[data-voicenote]').dataset.voicenote, listen: true });
  if (q('[data-copy]')) { const n = +q('[data-copy]').dataset.copy; const txt = `${label(chap.b, chap.c, n)} (${ver().abbr})${showBN() ? ` · ${tradLabel(chap.b, chap.c, n)}` : ''}\n${plain(chap.verses[n - 1])}`; try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch { toast('Copying is blocked here. Select the text and copy it instead.'); } return; }
  if (q('a.ref') && sheet.contains(t)) return closeSheet();
  if (q('.list a') && sheet.contains(t)) return closeSheet();
  if (q('.sref, .words [data-s]')) { const s = q('[data-s]').dataset.s; const panelV = sheet.hidden ? null : $('#sheettitle').textContent; return lexPanel(s, panelV && /:\d+$/.test(panelV) ? () => versePanel(+panelV.split(':').pop()) : null); }
  if (!reader.contains(t)) return;
  if (!getSelection().isCollapsed) return;
  if (q('[data-panel]')) { e.preventDefault(); return versePanel(+q('[data-panel]').dataset.panel); }
  const L = S.set.layers;
  if ((L.strongs !== 'off' || L.interlinear !== 'off') && q('.tag, .sn, .il')) return lexPanel(q('[data-s]').dataset.s);
  if (q('.v')) return versePanel(+q('.v').dataset.v);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('span[role=button]')) { e.preventDefault(); e.target.click(); return; }
  if (e.target.matches('input, textarea, select')) { if (e.key === 'Escape') closeSheet(); return; }
  if (e.key === 'Escape') { if (notePop) closeNotePop(); else if (!menu.hidden) closeMenu(true); else if (!sheet.hidden) closeSheet(); else if (pane !== 'main') { pane = 'main'; renderToolbar(); } else if (tool) setTool(tool); else { markbar.hidden = true; getSelection().removeAllRanges(); } }
  else if (!sheet.hidden) return;
  else if (e.key === 'ArrowLeft') $('#prev').click();
  else if (e.key === 'ArrowRight') $('#next').click();
  else if (e.key === '/') { e.preventDefault(); openSearch(); }
});
window.addEventListener('hashchange', () => {
  closeNotePop();
  const h = parseHash(location.hash); if (!h) return;
  const changed = h.b !== cur.b || h.bk !== cur.bk || h.c !== cur.c;
  cur = h; S.last = location.hash; save();
  if (speech.on && changed && !speech.wait) stopReading();
  render().then(() => { if (speech.wait) { speech.wait = false; speakVerse(); } });
});

