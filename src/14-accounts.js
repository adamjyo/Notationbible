/* ---------- reader accounts (only when served by the WordPress plugin) ----------
   Readers sign in to a Notation Bible account (separate from WordPress users). Their
   settings, highlights, notes, NoteTrees, reading plan and place are saved to it and merged
   across devices with a three-way merge against the last copy both sides agreed on:
   whichever side changed an item wins, and an item deleted on either side stays deleted. */
var ACCT = { api: (window.NB_CONFIG && window.NB_CONFIG.api) || '', signups: !!(window.NB_CONFIG && window.NB_CONFIG.signups), reader: null, rev: 0, timer: 0, busy: false, again: false, applying: false, status: '', synced: 0 };
const SYNC_KEY = 'notationbible:sync';
const jeq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const docOf = () => ({ set: S.set, ann: S.ann, trees: S.trees || {}, plan: S.plan || null, last: S.last || '' });
const byId = a => Object.fromEntries((Array.isArray(a) ? a : []).filter(x => x && x.id).map(x => [x.id, x]));
function mergeKeyed(B, L, R) {
  const out = {};
  for (const k of new Set([...Object.keys(L), ...Object.keys(R)])) {
    const inB = k in B, inL = k in L, inR = k in R;
    if (inB && (!inL || !inR)) continue; // deleted on one side
    out[k] = !inB ? (inL ? L[k] : R[k]) : jeq(L[k], B[k]) ? R[k] : L[k];
  }
  return out;
}
function merge3(B, L, R) {
  B = B || {}; R = R || {};
  const fresh = !Object.keys(B).length; // first sync on this device: the account's settings win
  const pick = (b, l, r) => r === undefined ? l : fresh ? r : jeq(l, b) ? r : l;
  const set = {}, bs = B.set || {}, ls = L.set || {}, rs = R.set || {};
  for (const k of new Set([...Object.keys(ls), ...Object.keys(rs)])) set[k] = pick(bs[k], ls[k], rs[k]);
  return {
    set, plan: pick(B.plan, L.plan, R.plan), last: pick(B.last, L.last, R.last),
    ann: Object.values(mergeKeyed(byId(B.ann), byId(L.ann), byId(R.ann))),
    trees: mergeKeyed(B.trees || {}, L.trees || {}, R.trees || {}),
  };
}
const loadBase = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)); } catch { return null; } };
const setBase = (rev, doc) => { ACCT.rev = rev; ACCT.synced = Date.now(); ACCT.status = 'ok'; try { localStorage.setItem(SYNC_KEY, JSON.stringify({ rid: ACCT.reader.id, rev, doc })); } catch {} };
function applyDoc(d) {
  if (jeq(d, docOf())) return;
  ACCT.applying = true;
  const before = JSON.stringify({ c: S.set, a: S.ann, t: S.trees });
  S.set = Object.assign({}, SET_DEFAULTS, d.set || {});
  S.set.layers = Object.assign({}, PRESETS.study, S.set.layers || {}); if (S.set.layers.notes === 'markers') S.set.layers.notes = 'inline'; // notes always sit in the text (Markers opened them in a panel)
  S.ann = d.ann || []; S.trees = d.trees || {}; S.plan = d.plan || null; S.last = d.last || S.last;
  save(); ACCT.applying = false;
  applyTheme();
  if (before !== JSON.stringify({ c: S.set, a: S.ann, t: S.trees })) render();
}
async function api(path, method = 'GET', body, params) {
  let url = ACCT.api + path;
  // a unique stamp on every read so no page cache (host, plugin or CDN) can hand back an old answer
  if (method === 'GET') params = Object.assign({}, params, { _: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  if (params) url += (url.includes('?') ? '&' : '?') + new URLSearchParams(params);
  try {
    const r = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', keepalive: method === 'PUT' && body && JSON.stringify(body).length < 60000, headers: { 'Content-Type': 'application/json', 'X-NB-Request': '1' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data: data || {} };
  } catch { return { ok: false, status: 0, data: {} }; }
}
function queuePush() {
  if (!ACCT || !ACCT.reader || ACCT.applying) return;
  clearTimeout(ACCT.timer); ACCT.timer = setTimeout(push, 2000);
}
async function pull() {
  if (!ACCT.reader) return;
  const r = await api('data');
  if (r.status === 401) return signedOutElsewhere();
  if (!r.ok) { ACCT.status = 'offline'; return; }
  const base = loadBase(), B = base && base.rid === ACCT.reader.id ? base.doc : {};
  if (base && base.rid === ACCT.reader.id && (r.data.rev || 0) < base.rev) {
    // an out-of-date copy (served from a cache): never let it remove anything; just send ours
    ACCT.rev = base.rev; return push();
  }
  const merged = merge3(B, docOf(), r.data.doc || {});
  applyDoc(merged);
  ACCT.rev = r.data.rev || 0;
  if (!r.data.doc || !jeq(merged, r.data.doc)) await push(); else setBase(ACCT.rev, merged);
}
async function push() {
  clearTimeout(ACCT.timer);
  if (!ACCT.reader) return;
  if (ACCT.busy) { ACCT.again = true; return; }
  ACCT.busy = true;
  try {
    for (let tries = 0; tries < 4; tries++) {
      const doc = docOf();
      const r = await api('data', 'PUT', { rev: ACCT.rev, doc });
      if (r.ok) { setBase(r.data.rev, JSON.parse(JSON.stringify(doc))); break; }
      if (r.status === 409) { // changed on another device since: merge and try again
        const base = loadBase();
        applyDoc(merge3(base && base.rid === ACCT.reader.id ? base.doc : {}, docOf(), r.data.doc || {}));
        ACCT.rev = r.data.rev || 0; continue;
      }
      if (r.status === 401) { signedOutElsewhere(); break; }
      ACCT.status = r.status === 413 ? 'toobig' : 'offline';
      if (r.status === 413) toast('Your notes are too large to save to your account.');
      break;
    }
  } finally {
    ACCT.busy = false;
    if (ACCT.again) { ACCT.again = false; queuePush(); }
  }
}
function syncLabel() {
  if (ACCT.status === 'offline') return 'offline, will sync';
  if (ACCT.status === 'toobig') return 'not synced';
  return ACCT.synced ? 'synced' : 'syncing…';
}
function clearAccountData() {
  try { localStorage.removeItem(SYNC_KEY); } catch {}
  ACCT.reader = null; ACCT.rev = 0; ACCT.synced = 0; ACCT.status = ''; GRP.list = null; GRP.cache.clear();
  S.ann = []; S.trees = {}; S.plan = null; save(); render();
}
function signedOutElsewhere() {
  // Keep this device's notes (some may not be saved to the account yet); syncing resumes, merged, after signing in again.
  ACCT.reader = null; ACCT.rev = 0; ACCT.status = ''; clearTimeout(ACCT.timer);
  toast('Sign in again to keep your notes syncing. Your notes on this device are kept.');
}
async function signedIn(reader, msg) {
  const prev = loadBase();
  if (prev && prev.rid !== reader.id) { // notes left here by a different account belong to that account, not this one
    try { localStorage.removeItem(SYNC_KEY); } catch {}
    S.ann = []; S.trees = {}; S.plan = null; ACCT.applying = true; save(); ACCT.applying = false;
  }
  const had = S.ann.length + Object.keys(S.trees || {}).length;
  GRP.list = null; GRP.cache.clear();
  ACCT.reader = reader; closeSheet();
  await pull(); syncBooks();
  toast(msg || (had ? `Signed in. Notes from this device were added to your account.` : `Signed in as ${reader.name}.`));
}
async function accountStart() {
  if (!ACCT.api) return;
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); else if (ACCT.timer) push(); });
  addEventListener('online', () => ACCT.reader && push());
  addEventListener('pagehide', () => { if (ACCT.timer) push(); });
  const token = new URLSearchParams(location.search).get('nbreset');
  const st = await api('state');
  if (st.ok) { ACCT.signups = !!st.data.signups; if (!st.data.accounts) { ACCT.api = ''; return; } }
  if (st.ok && st.data.reader) { ACCT.reader = st.data.reader; await pull(); syncBooks(); }
  else if (st.ok && loadBase() && (S.ann.length || Object.keys(S.trees || {}).length)) toast('Sign in to keep your notes syncing. Your notes on this device are kept.');
  if (token) openReset(token);
}

/* account screens */
const NB_ICON = '<svg class="nbicon" viewBox="0 0 120 100" aria-hidden="true"><path d="M24 12 H13 V88 H24 M96 12 H107 V88 H96" fill="none" stroke="#c9a227" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/> <path d="M59 29 C49 22 37 21 26 24 V76 C37 73 49 74 59 81 Z" fill="#c8323a"/> <path d="M61 29 C71 22 83 21 94 24 V76 C83 73 71 74 61 81 Z" fill="#e5484d"/> <path fill="#fff" d="M40.5 37.5 H53.5 L71.5 62 V41 Q71.5 39.6 69.6 39.4 L66.5 39 V37.5 H80 V39 L77.6 39.4 Q75.6 39.7 75.6 41.2 V72 H72.4 L48 39.6 V67.2 Q48 68.8 50 69 L53.5 69.5 V71 H40 V69.5 L42.6 69 Q44.4 68.7 44.4 67 V40.8 Q43.6 39.3 42 39.1 L40.5 38.9 Z"/></svg>';
const NB_LOGO = `<div class="nblogo" role="img" aria-label="NotationBible.Com">${NB_ICON}<div class="l1"><span class="nbhl"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M4 8 C22 4 58 6 96 3 C99 14 98 27 97 35 C70 38 33 35 5 38 C1 29 2 17 4 8 Z" fill="#7c4dcc" opacity=".92"/></svg><b>Notation</b></span>Bible<span class="com">.Com</span></div></div>`;
const aerr = (m) => { const e = $('#aerr'); if (e) { e.textContent = m || ''; e.hidden = !m; } };
const field = (name, type, label, ac, extra = '') => `<label class="afl">${label}<span class="field"><input name="${name}" type="${type}" autocomplete="${ac}" required ${extra}></span></label>`;
function form(title, inner, submit, onSubmit, back) {
  openSheet(title, `<form class="acct" novalidate>${inner}<p id="aerr" class="aerr" role="alert" hidden></p><button class="btn primary" type="submit">${submit}</button></form>`, back);
  const f = $('#sheetbody form');
  f.onsubmit = async e => {
    e.preventDefault(); aerr('');
    const bad = [...f.elements].find(x => x.required && !x.value.trim()); if (bad) { bad.focus(); return aerr('Fill in every box.'); }
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try { await onSubmit(Object.fromEntries(new FormData(f))); } finally { btn.disabled = false; }
  };
  return f;
}
function openAccount() {
  if (!ACCT.reader) return openSignIn();
  const r = ACCT.reader, when = ACCT.synced ? new Date(ACCT.synced).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const status = ACCT.status === 'offline' ? 'Offline. Your changes are kept here and will sync when you\'re back online.' : ACCT.status === 'toobig' ? 'Your notes are too large to save to your account.' : when ? `Your highlights, notes, NoteTrees and settings are saved to your account. Last synced at ${when}.` : 'Syncing…';
  openSheet('Account', `<div class="acct">
    <p class="who"><strong>${esc(r.name)}</strong><span class="meta">@${esc(r.username)}</span></p>
    <p class="hint">${status}</p>
    <div class="row"><button class="btn" id="async">Sync now</button><button class="btn" id="aname">Change name</button><button class="btn" id="apass">Change password</button></div>
    <div class="row"><button class="btn primary" id="aout">Sign out</button><button class="btn" id="adel">Delete account</button></div>
    <p class="hint">Signing out removes your account's notes from this device; they stay safe in your account.</p></div>`);
  $('#async').onclick = async () => { await pull(); await push(); openAccount(); };
  $('#aout').onclick = async () => { await push(); await api('logout', 'POST'); clearAccountData(); closeSheet(); toast('Signed out. Your notes are saved in your account.'); };
  $('#aname').onclick = () => { const f = form('Change name', field('name', 'text', 'Name', 'name', `value="${esc(r.name)}" maxlength="100" autofocus`), 'Save', async v => {
    const res = await api('account', 'POST', { name: v.name }); if (!res.ok) return aerr(res.data.message || 'Could not save.');
    ACCT.reader = res.data.reader; openAccount(); toast('Name saved'); }, openAccount); };
  $('#apass').onclick = () => form('Change password', field('current', 'password', 'Current password', 'current-password', 'autofocus') + field('password', 'password', 'New password (8 or more characters)', 'new-password', 'minlength="8"'), 'Change password', async v => {
    const res = await api('password', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not change the password.');
    openAccount(); toast('Password changed. Other devices were signed out.'); }, openAccount);
  $('#adel').onclick = () => form('Delete account', `<p class="hint">This deletes your account and every highlight, note and NoteTree saved to it, on every device. It can't be undone.</p>` + field('password', 'password', 'Your password', 'current-password', 'autofocus'), 'Delete my account', async v => {
    const res = await api('delete', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not delete the account.');
    clearAccountData(); closeSheet(); toast('Your account was deleted.'); }, openAccount);
}
function openSignIn() {
  const site = window.NB_CONFIG && window.NB_CONFIG.site ? ` on ${esc(window.NB_CONFIG.site)}` : '';
  form('Sign in', `${NB_LOGO}<p class="hint">Sign in to your Notation Bible account${site} to keep your highlights, notes and NoteTrees on every device.</p>`
    + field('username', 'text', 'Username', 'username', 'autofocus autocapitalize="none" spellcheck="false"') + field('password', 'password', 'Password', 'current-password'), 'Sign in', async v => {
    const res = await api('login', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not sign in. Check your connection.');
    await signedIn(res.data.reader);
  });
  $('#sheetbody form').insertAdjacentHTML('beforeend', `<p class="alinks"><button type="button" class="linkbtn" id="aforgot">Forgot password?</button>${ACCT.signups ? ' · <button type="button" class="linkbtn" id="anew">Create an account</button>' : ''}</p>`);
  $('#aforgot').onclick = openForgot;
  if ($('#anew')) $('#anew').onclick = openRegister;
}
function openRegister() {
  form('Create an account', `${NB_LOGO}<p class="hint">Your account belongs to this Bible only; it isn't a login for the rest of the site.</p>`
    + field('username', 'text', 'Username (letters and numbers, no spaces)', 'username', 'autofocus autocapitalize="none" spellcheck="false" maxlength="40"') + field('password', 'password', 'Password (8 or more characters)', 'new-password', 'minlength="8"'), 'Create account', async v => {
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(v.username.trim())) return aerr('Usernames are 3 to 40 letters or numbers (dots, dashes and underscores are fine too), with no spaces.');
    if (v.password.length < 8) return aerr('Use at least 8 characters for the password.');
    const res = await api('register', 'POST', v); if (!res.ok) return aerr(res.data.message || 'Could not create the account. Check your connection.');
    await signedIn(res.data.reader, S.ann.length ? 'Account created. Your notes from this device are saved to it.' : 'Account created. Your notes will now save to it.');
  }, openSignIn);
}
function openForgot() {
  openSheet('Forgot password', `<div class="acct"><p class="hint">Ask the site owner for a password link. Opening it lets you choose a new password, and your highlights and notes stay in your account.</p></div>`, openSignIn);
}
async function openReset(token) {
  try { const u = new URL(location.href); u.searchParams.delete('nbreset'); history.replaceState(null, '', u); } catch {}
  const chk = await api('reset', 'GET', null, { token });
  if (!chk.ok) return openSheet('Link expired', `<div class="acct"><p class="hint">${esc(chk.data.message || 'This link has expired or was already used. Ask the site owner for a new one.')}</p></div>`);
  form(chk.data.new ? 'Choose a password' : 'Choose a new password', `${NB_LOGO}<p class="hint">For the account <strong>@${esc(chk.data.username)}</strong>. You'll sign in with this username and password.</p>` + field('password', 'password', 'New password (8 or more characters)', 'new-password', 'minlength="8" autofocus'), 'Save and sign in', async v => {
    if (v.password.length < 8) return aerr('Use at least 8 characters for the password.');
    const res = await api('reset', 'POST', { token, password: v.password }); if (!res.ok) return aerr(res.data.message || 'Could not save the password.');
    await signedIn(res.data.reader, 'Password saved. You\'re signed in.');
  });
}

// A small handle for support and automated tests.
window.NotationBible = { get state() { return S; }, get account() { return ACCT; }, save, push, pull, uid, label, tskLabel, parseBN, version: 1 };

