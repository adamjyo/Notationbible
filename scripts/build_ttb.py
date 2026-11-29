"""Index of "Thru the Bible with Dr. J. Vernon McGee" radio episodes, by passage.

Only an index is built: each episode's title, its passage, the OnePlace page and the
episode's MP3 address on Thru the Bible's own public podcast feed. No audio is copied
or re-hosted; the app plays episodes from that feed and links to the OnePlace page.
How to list the episodes (OnePlace's series-episodes API for show 378, one request a
book, and the feed's MP3 address pattern) follows optio50/Thru-The-Bible on GitHub.

    python3 scripts/build_ttb.py --out data/ttb/episodes.json [--report docs/TTB_REPORT.md]

Output: {"source": ..., "books": {"john": [[c, v, c2, v2, "title", "page path", "mp3 slug", "date"], ...]}}
(v = 0 when an episode covers whole chapters).
"""
import argparse, json, os, re, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from sword import IDS
from build_commentaries import NAMES, book_id

SHOW_ID = 378
BASE = 'https://www.oneplace.com'
FEED = ('https://dts.podtrac.com/redirect.mp3/media.blubrry.com/1473260/'
        'www.oneplace.com/ministries/thru-the-bible-with-j-vernon-mcgee/subscribe/podcast/')
HEADERS = {'User-Agent': 'Mozilla/5.0 (compatible; NotationBibleIndex/1.0; +https://notationbible.com)',
           'Accept': 'application/json', 'Referer': BASE + '/'}
SLUG = {b: b for b in IDS}
SLUG['psalms'] = 'psalm'

# "John 10:1-10", "Genesis 1:1-2:3", "Psalm 23", "1 Corinthians 13"
PASSAGE = re.compile(r'^\s*([1-3]?\s?[A-Za-z]+(?: of [A-Za-z]+)?)\s+(\d+|Intro(?: \(cont\.\))?)(?::(\d+))?(?:\s*[-–—]\s*(?:[1-3]?\s?[A-Za-z]+\s+)?(\d+)(?::(\d+))?)?')


def get(url):
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=30) as r:
                return json.load(r)
        except Exception as e:
            err = e; time.sleep(2 + 3 * i)
    raise err


def parse(title, book):
    m = PASSAGE.match(title or '')
    if not m or book_id(m.group(1)) != book: return None
    if m.group(2).startswith('Intro'):          # "Ruth Intro", "Ruth Intro—1:9": the start of chapter 1
        return (1, 0, 1, 0) if not m.group(4) else (1, 0, int(m.group(4)), int(m.group(5) or 0))
    c, v = int(m.group(2)), int(m.group(3) or 0)
    a, b2 = m.group(4), m.group(5)
    if b2: c2, v2 = int(a), int(b2)          # 1:1-2:3
    elif a and v: c2, v2 = c, int(a)         # 10:1-10
    elif a: c2, v2 = int(a), 0               # chapters 1-3
    else: c2, v2 = c, v
    return c, v, c2, v2


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True); ap.add_argument('--report', default='')
    a = ap.parse_args()
    books, rep, unparsed, total = {}, [], [], 0
    for b in IDS:
        try:
            d = get(f'{BASE}/api/series-episodes?showId={SHOW_ID}&slug={SLUG[b]}')
            if not (d or {}).get('episodes') and b == 'psalms':
                d = get(f'{BASE}/api/series-episodes?showId={SHOW_ID}&slug=psalms')
        except Exception as e:
            rep.append(f'- {b}: failed ({e})'); continue
        if b == 'genesis': rep.append(f'- response keys for genesis: {list(d)[:12] if isinstance(d, dict) else type(d).__name__}')
        rows = []
        eps = (d.get('episodes') if isinstance(d, dict) else d) or []
        if not eps: rep.append(f'- {b}: no episodes'); continue
        for ep in eps:
            m = re.search(r'/listen/(.+-(\d+))\.html$', ep.get('url', ''))
            if not m: continue
            p = parse(ep.get('title', ''), b)
            if not p: unparsed.append(f"{b}: {ep.get('title')}"); continue
            rows.append([*p, ep.get('title', '').strip(), ep['url'], m.group(1), ep.get('liveDateFriendly', '')])
        rows.sort(key=lambda r: (r[0], r[1]))
        if rows: books[b] = rows
        total += len(rows)
        time.sleep(0.5)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump({'source': 'Thru the Bible with Dr. J. Vernon McGee, Thru the Bible Radio Network (ttb.org). '
                         'Episodes listed by OnePlace (oneplace.com) and played from Thru the Bible\'s public podcast feed.',
               'page': BASE, 'feed': FEED, 'books': books},
              open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    rep = [f'# Thru the Bible index', '', f'{total} episodes in {len(books)} books; {len(unparsed)} titles not read as a passage.', ''] + rep
    rep += ['', '## Samples'] + [f'- {b}: {books[b][:3]}' for b in ('genesis', 'psalms', 'john', 'romans') if b in books]
    rep += ['', '## Titles not read', ''] + [f'- {u}' for u in unparsed[:60]]
    # check that a few episodes really play from the podcast feed (follows the redirects)
    rep += ['', '## Feed check']
    for b in ('john', 'genesis', 'psalms'):
        if b not in books: continue
        e = books[b][min(1, len(books[b]) - 1)]
        try:
            req = urllib.request.Request(FEED + e[6] + '.mp3', headers={**HEADERS, 'Range': 'bytes=0-1023', 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=30) as r:
                rep.append(f'- {e[4]}: HTTP {r.status}, {r.headers.get("Content-Type")}, final {r.url[:90]}')
        except Exception as ex:
            rep.append(f'- {e[4]}: {ex}')
    print('\n'.join(rep[:12]))
    if a.report: open(a.report, 'w', encoding='utf-8').write('\n'.join(rep) + '\n')


if __name__ == '__main__':
    main()
