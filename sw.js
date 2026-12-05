/* Notation Bible offline reading.
   Served by the WordPress plugin at the site's root (…/?nb_sw=1&v=<version>&base=<app folder>&page=<reader page>)
   so it can look after the reader page. It keeps:
   - the reader page and the app's own files (refreshed with each plugin version);
   - the whole BSB text (data/bsb), saved in the background after the first visit;
   - everything else the app reads from its folder or from installed study packs (commentary, lexicon,
     devotionals, books…), as it is read: whatever you've opened once opens again without a connection.
   Accounts (the REST API) are never cached: notes always go to and come from the site itself. */
const P = new URL(self.location.href).searchParams;
const VER = P.get('v') || '0';
const BASE = new URL(P.get('base') || './', self.location.href).href; // the app folder (plugin/app/)
const PAGE = new URL(P.get('page') || './', self.location.href);       // the reader page
const CORE = 'nb-core-' + VER, DATA = 'nb-data', PAGES = 'nb-page';
const BOOKS = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', '1-samuel', '2-samuel', '1-kings', '2-kings', '1-chronicles', '2-chronicles', 'ezra', 'nehemiah', 'esther', 'job', 'psalms', 'proverbs', 'ecclesiastes', 'song-of-solomon', 'isaiah', 'jeremiah', 'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos', 'obadiah', 'jonah', 'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah', 'malachi', 'matthew', 'mark', 'luke', 'john', 'acts', 'romans', '1-corinthians', '2-corinthians', 'galatians', 'ephesians', 'philippians', 'colossians', '1-thessalonians', '2-thessalonians', '1-timothy', '2-timothy', 'titus', 'philemon', 'hebrews', 'james', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude', 'revelation'];
const q = `?ver=${encodeURIComponent(VER)}`;
const START_DATA = ['data/manifest.json', 'data/footnotes.json', 'data/audio/timings.json', 'data/studies/index.json', 'data/topics/index.json', 'data/places/index.json', 'data/books/index.json', 'index.html', 'app.js', 'styles.css', 'books.js'];
const CORE_FILES = ['app.js', 'styles.css', 'books.js', 'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'].map(f => BASE + f + q);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CORE);
    await Promise.all(CORE_FILES.map(u => c.add(u).catch(() => {})));
    await caches.open(PAGES).then(p => p.add(new Request(PAGE.href, { cache: 'reload' }))).catch(() => {});
    // what the app reads as it starts (fetched before this helper was looking after the page)
    const d = await caches.open(DATA);
    await Promise.all(START_DATA.map(f => d.add(BASE + f).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('nb-core-') && k !== CORE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// The page asks for the whole Bible text to be kept (once, in the background), and how far that has got.
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'nb-save-bible') e.waitUntil(saveBible(e.source));
  if (d.type === 'nb-status') e.waitUntil(status().then(s => e.source && e.source.postMessage({ type: 'nb-status', ...s })));
});
const bibleUrl = b => BASE + `data/bsb/${b}.json`;
async function status() {
  const c = await caches.open(DATA);
  let n = 0; for (const b of BOOKS) if (await c.match(bibleUrl(b), { ignoreSearch: true })) n++;
  return { books: n, of: BOOKS.length, ver: VER };
}
let saving = null;
function saveBible(client) {
  return saving ??= (async () => {
    const c = await caches.open(DATA);
    let done = 0;
    for (const b of BOOKS) {
      const u = bibleUrl(b);
      if (!(await c.match(u, { ignoreSearch: true }))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch {} }
      done++;
      if (client && (done % 11 === 0 || done === BOOKS.length)) client.postMessage({ type: 'nb-status', ...(await status()) });
    }
    saving = null;
  })();
}

const isApi = u => u.pathname.includes('/wp-json/') || u.searchParams.has('rest_route');
const isPage = (req, u) => req.mode === 'navigate' && u.origin === PAGE.origin && u.pathname.replace(/\/$/, '') === PAGE.pathname.replace(/\/$/, '');

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (isApi(u) || u.searchParams.has('nb_sw')) return;
  // the reader page: the site first (it carries the current settings), the saved copy when offline
  if (isPage(req, u)) {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) { const c = await caches.open(PAGES); await c.put(PAGE.href, r.clone()); }
        return r;
      } catch {
        return (await caches.match(PAGE.href, { cacheName: PAGES, ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }
  if (u.origin !== self.location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return; // other sites (Gutenberg, audio) aren't kept
  if (req.headers.get('range')) return; // audio and video seek with ranges; let them pass
  // the app's own versioned files: the saved copy, they never change for a version
  if (u.href.startsWith(BASE) && u.searchParams.has('ver')) {
    e.respondWith(caches.match(req, { cacheName: CORE }).then(hit => hit || fetch(req).then(r => { if (r.ok) caches.open(CORE).then(c => c.put(req, r.clone())); return r; })));
    return;
  }
  // everything else the app reads (Bible text, commentary, packs, fonts): the saved copy at once, refreshed behind
  if (u.href.startsWith(BASE) || u.pathname.includes('/notation-bible/') || u.hostname.startsWith('fonts.')) {
    e.respondWith((async () => {
      const c = await caches.open(DATA);
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || (await c.match(req, { ignoreSearch: true })) || Response.error();
    })());
  }
});
