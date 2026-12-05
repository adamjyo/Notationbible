/* ---------- study groups (on the plugin's site, with an account) ----------
   A reader starts a group or joins one with its code. Each member chooses whether to share their notes
   with the group. Shared notes on the chapter being read appear in the text, with the writer's name. */
const GRP = { list: null, cache: new Map() };
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && GRP.list?.length) { GRP.cache.clear(); drawGroupNotes(); } });
const groupsOn = () => !!(ACCT.api && ACCT.reader);
async function loadGroups(force) {
  if (!groupsOn()) return (GRP.list = null);
  if (GRP.list && !force) return GRP.list;
  const r = await api('groups');
  if (r.status === 401) { signedOutElsewhere(); return (GRP.list = null); }
  GRP.list = r.ok ? r.data.groups || [] : GRP.list || [];
  return GRP.list;
}
async function groupNotesFor(g, b, c) {
  const k = `${g.id}:${b}.${c}`, hit = GRP.cache.get(k);
  if (hit && Date.now() - hit.at < 30000) return hit.notes;
  const r = await api(`groups/${g.id}/notes`, 'GET', null, { b, c });
  const notes = r.ok ? r.data.notes || [] : hit?.notes || [];
  GRP.cache.set(k, { at: Date.now(), notes });
  return notes;
}
async function drawGroupNotes() {
  $$('#reader .ib.gnote').forEach(x => x.remove());
  if (!groupsOn() || S.set.groupNotes === false || cur.bk) return;
  const want = `${cur.b}.${cur.c}`, list = (await loadGroups()) || [];
  if (!list.length) return;
  const all = (await Promise.all(list.map(g => groupNotesFor(g, cur.b, cur.c).then(ns => ns.map(n => ({ ...n, group: g.name })))))).flat();
  if (`${cur.b}.${cur.c}` !== want || cur.bk) return; // moved on meanwhile
  $$('#reader .ib.gnote').forEach(x => x.remove());
  const seen = new Set();
  for (const n of all.sort((a, b) => (a.t || 0) - (b.t || 0))) {
    if (seen.has(n.id)) continue; seen.add(n.id); // the same note through two groups shows once
    const v = +String(n.a).split('.')[2], vb = $(`#reader #v${v}`); if (!vb) continue;
    const box = document.createElement('div'); box.className = 'ib gnote'; box.dataset.skip = '';
    box.innerHTML = `<p class="gwho">${esc(n.who)}${list.length > 1 ? ` · ${esc(n.group)}` : ''}</p>${n.q ? `<p class="gq">“${esc(n.q)}”</p>` : ''}<div class="gbody">${rich(n.n)}</div>`;
    vb.append(box);
  }
}
async function openGroups() {
  if (!ACCT.api) return;
  if (!ACCT.reader) return openSheet('Study groups', `<p class="hint" style="margin-top:0">Study the Bible with others: start a group or join one with its code, and see each other's notes in the text.</p><p><button class="btn primary" data-acct>Sign in to use study groups</button></p>`);
  openSheet('Study groups', '<p class="hint">Loading your groups…</p>');
  GRP.cache.clear(); const list = await loadGroups(true);
  if (sheet.hidden || $('#sheettitle').textContent !== 'Study groups') return;
  const me = ACCT.reader.id;
  const card = g => `<li class="grp" data-gid="${g.id}"><div class="grphead"><b>${esc(g.name)}</b>${g.owner ? '<span class="sub">You started it</span>' : ''}</div>
    <p class="hint" style="margin-top:4px">${g.members.map(m => `${esc(m.id === me ? 'You' : m.name)}${m.shares ? '' : ' <small>(not sharing)</small>'}${g.owner && m.id !== me ? ` <button class="linkbtn" data-gremove="${m.id}" aria-label="Take ${esc(m.name)} out of the group">remove</button>` : ''}`).join(' · ')}</p>
    <div class="set"><div><label>Share my notes with this group</label><div class="seg" role="group"><button data-gshare="0" aria-pressed="${!g.shares}">Off</button><button data-gshare="1" aria-pressed="${g.shares}">On</button></div></div></div>
    <p class="row"><span class="gcode">Join code: <b>${esc(g.code)}</b></span><button class="btn" data-gcopy="${esc(g.code)}">Copy code</button>${g.owner ? '<button class="btn" data-grename>Rename</button>' : ''}<button class="btn" data-gleave>Leave</button></p></li>`;
  $('#sheetbody').innerHTML = `<p class="hint" style="margin-top:0">Members who share their notes see each other's notes in the text, with names. Only notes are shared, never highlights or anything else, and only while sharing is on.</p>
    ${list.length ? `<ul class="list grps">${list.map(card).join('')}</ul>` : '<p class="empty"><b>No groups yet</b>Start one, or join with a code someone gave you.</p>'}
    <h3>Start a group</h3><p class="row"><input class="svq" data-gname placeholder="Group name, like Tuesday Bible study" aria-label="New group name" maxlength="80"><button class="btn primary" data-gcreate>Start</button></p>
    <h3>Join a group</h3><p class="row"><input class="svq" data-gcode placeholder="Join code" aria-label="Join code" maxlength="12" autocapitalize="characters"><button class="btn primary" data-gjoin>Join</button></p>
    <div class="set"><div><label>Show group notes in the text</label><div class="seg" role="group"><button data-gshow="0" aria-pressed="${S.set.groupNotes === false}">Hide</button><button data-gshow="1" aria-pressed="${S.set.groupNotes !== false}">Show</button></div></div></div>`;
}
async function groupAction(e) {
  const q = s => e.target.closest(s); if (!q('#sheet')) return false;
  const gid = q('[data-gid]')?.dataset.gid;
  const done = async (r, msg) => { if (!r.ok) { toast(r.data.message || 'That didn\'t work just now. Try again.'); return; } if (msg) toast(msg); GRP.cache.clear(); await openGroups(); drawGroupNotes(); };
  if (q('[data-gcreate]')) { const name = $('[data-gname]').value.trim(); if (!name) { $('[data-gname]').focus(); return true; } const r = await api('groups', 'POST', { name }); await done(r, r.ok ? `Group started. Its join code is ${r.data.code}.` : ''); return true; }
  if (q('[data-gjoin]')) { const code = $('[data-gcode]').value.trim(); if (!code) { $('[data-gcode]').focus(); return true; } const r = await api('groups/join', 'POST', { code }); await done(r, r.ok ? `You joined ${r.data.name}. Turn on sharing to share your notes with them.` : ''); return true; }
  if (q('[data-gshare]')) { const on = q('[data-gshare]').dataset.gshare === '1'; await done(await api(`groups/${gid}/share`, 'POST', { on }), on ? 'Your notes are shared with this group.' : 'Your notes are no longer shared with this group.'); return true; }
  if (q('[data-gleave]')) { await done(await api(`groups/${gid}/leave`, 'POST', {}), 'You left the group.'); return true; }
  if (q('[data-gremove]')) { await done(await api(`groups/${gid}/remove`, 'POST', { reader: +q('[data-gremove]').dataset.gremove }), 'Taken out of the group.'); return true; }
  if (q('[data-grename]')) { const card = q('[data-gid]'), b = $('.grphead b', card); const inp = document.createElement('input'); inp.className = 'svq'; inp.value = b.textContent; inp.setAttribute('aria-label', 'Group name'); b.replaceWith(inp); inp.focus(); inp.select(); inp.onkeydown = async ev => { if (ev.key === 'Enter') await done(await api(`groups/${gid}/rename`, 'POST', { name: inp.value }), 'Renamed.'); if (ev.key === 'Escape') openGroups(); }; return true; }
  if (q('[data-gcopy]')) { const c = q('[data-gcopy]').dataset.gcopy; const ok = await doCopy(c); toast(ok ? `Copied ${c}. Send it to anyone you'd like to join.` : `The code is ${c}`); return true; }
  if (q('[data-gshow]')) { S.set.groupNotes = q('[data-gshow]').dataset.gshow === '1'; save(); openGroups(); drawGroupNotes(); return true; }
  return false;
}
