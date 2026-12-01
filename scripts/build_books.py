#!/usr/bin/env python3
"""Free books for Notation Bible's Load Resources (data/books/).

Each book becomes data/books/<id>.json:
  { id, title, author, group, about, license, source, toc: [chapter titles], ch: [[[tag, html], ...], ...] }
  tags: p paragraph, h heading, q quotation, li list item, r Scripture proofs (plain text; the app links them)
and data/books/index.json lists them for the store. Entries built by an earlier run are kept, so the
creeds (built from a local checkout) and the Gutenberg books (built on GitHub's servers) can be made apart.

  python3 scripts/build_books.py --creeds /path/to/Creeds.json --out data/books
  python3 scripts/build_books.py --gutenberg /tmp/pg --out data/books     (after fetching, see --fetch)
  python3 scripts/build_books.py --fetch /tmp/pg                           (downloads the catalogue and books)
"""
import argparse, csv, html, io, json, os, re, sys, time, urllib.parse, urllib.request
from html.parser import HTMLParser

UA = 'Mozilla/5.0 (compatible; NotationBibleImporter/1.0)'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------- Scripture references in the creeds' proofs (OSIS codes) ----------
OSIS = ('Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan '
        'Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess '
        '1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev').split()
def bible_names():
    src = open(os.path.join(ROOT, 'books.js'), encoding='utf-8').read()
    return [m[1] for m in re.findall(r"\['([\w-]+)','([^']+)',\d+\]", src)]
NAMES = dict(zip(OSIS, bible_names()))
NAMES['Ps'] = 'Psalm'

def ref_text(r):
    """'Ps.19.1-Ps.19.3' -> 'Psalm 19:1-3'; 'Rom.1.32-Rom.2.1' -> 'Romans 1:32-2:1'."""
    def one(x):
        p = x.split('.')
        return (NAMES.get(p[0], p[0]), p[1] if len(p) > 1 else '', p[2] if len(p) > 2 else '')
    out = []
    for part in r.split(','):
        part = part.strip()
        if not part: continue
        a, _, b = part.partition('-')
        n1, c1, v1 = one(a)
        s = f'{n1} {c1}' + (f':{v1}' if v1 else '')
        if b:
            n2, c2, v2 = one(b)
            s += '-' + (f'{v2}' if (n2, c2) == (n1, c1) and v2 else f'{c2}:{v2}' if v2 else c2)
        out.append(s)
    return '; '.join(out)

def proofs_line(proofs):
    if not proofs: return None
    items = sorted(proofs, key=lambda p: int(p.get('Id', 0)))
    return '  '.join(f"[{p['Id']}] " + '; '.join(ref_text(r) for r in p.get('References', [])) for p in items if p.get('References'))

esc = html.escape
def paras_of(text):
    return [['p', esc(t.strip()).replace('\n', '<br>')] for t in re.split(r'\n\s*\n', text or '') if t.strip()]

# ---------- creeds, confessions and catechisms (NonlinearFruit/Creeds.json, public-domain texts only) ----------
CREEDS = [  # (file, id, title, about)
    ('westminster_confession_of_faith', 'westminster-confession', 'The Westminster Confession of Faith', '1647, with Scripture proofs'),
    ('westminster_larger_catechism', 'westminster-larger-catechism', 'The Westminster Larger Catechism', '1647, with Scripture proofs'),
    ('westminster_shorter_catechism', 'westminster-shorter-catechism', 'The Westminster Shorter Catechism', '1647'),
    ('london_baptist_1689', 'london-baptist-1689', 'The 1689 London Baptist Confession of Faith', 'Second London Confession, 1677/1689'),
    ('heidelberg_catechism', 'heidelberg-catechism', 'The Heidelberg Catechism', '1563, with Scripture proofs'),
    ('belgic_confession_of_faith', 'belgic-confession', 'The Belgic Confession', '1561'),
    ('canons_of_dort', 'canons-of-dort', 'The Canons of Dort', '1619'),
    ('second_helvetic_confession', 'second-helvetic-confession', 'The Second Helvetic Confession', '1562'),
    ('scots_confession', 'scots-confession', 'The Scots Confession', '1560'),
    ('1695_baptist_catechism', 'baptist-catechism-1695', 'The Baptist Catechism', '1695, with Scripture proofs'),
    ('puritan_catechism', 'puritan-catechism', "Spurgeon's Puritan Catechism", '1855, with Scripture proofs'),
    ('abstract_of_principles', 'abstract-of-principles', 'The Abstract of Principles', '1858'),
]
ECUMENICAL = [('apostles_creed', "The Apostles' Creed"), ('nicene_creed', 'The Nicene Creed'), ('athanasian_creed', 'The Athanasian Creed'), ('chalcedonian_definition', 'The Definition of Chalcedon')]

def creed_book(d):
    data, fmt = d['Data'], d['Metadata'].get('CreedFormat')
    toc, ch = [], []
    if fmt == 'Catechism':
        for i in range(0, len(data), 10):
            grp = data[i:i + 10]
            ps = []
            for q in grp:
                ps.append(['h', esc(f"Q. {q['Number']}. {q['Question']}")])
                ans = q.get('AnswerWithProofs') if q.get('Proofs') else q.get('Answer')
                ps += paras_of(ans or q.get('Answer', ''))
                pl = proofs_line(q.get('Proofs'))
                if pl: ps.append(['r', pl])
            toc.append(f"Questions {grp[0]['Number']}–{grp[-1]['Number']}"); ch.append(ps)
    elif fmt == 'Confession':
        for c in data:
            ps = []
            for s in c.get('Sections', []):
                body = s.get('ContentWithProofs') if s.get('Proofs') else s.get('Content')
                for k, p in enumerate(paras_of(body)):
                    if k == 0 and s.get('Section'): p[1] = f"<b>{esc(str(s['Section']))}.</b> " + p[1]
                    ps.append(p)
                pl = proofs_line(s.get('Proofs'))
                if pl: ps.append(['r', pl])
            toc.append(f"{c.get('Chapter')}. {c.get('Title', '')}".strip(' .')); ch.append(ps)
    elif fmt == 'Canon':
        for a in data:
            toc.append(f"{a.get('Article')}. {a.get('Title', '')}".strip(' .')); ch.append(paras_of(a.get('Content', '')))
    else:  # a creed: one text
        toc.append(d['Metadata'].get('Title', '')); ch.append(paras_of(data.get('Content', '')))
    return toc, ch

def build_creeds(src, out, index):
    cdir = os.path.join(src, 'creeds')
    def load(f): return json.load(open(os.path.join(cdir, f + '.json'), encoding='utf-8'))
    def public(d): return d['Metadata'].get('SourceAttribution', '').lower().startswith('public domain')
    made = []
    # the ecumenical creeds together, one chapter each
    toc, ch = [], []
    for f, t in ECUMENICAL:
        d = load(f)
        if not public(d): continue
        _, c = creed_book(d); toc.append(t); ch.append(c[0])
    made.append(dict(id='ecumenical-creeds', title='The Ecumenical Creeds', author='', about="Apostles', Nicene, Athanasian and Chalcedon", toc=toc, ch=ch))
    for f, bid, title, about in CREEDS:
        d = load(f)
        if not public(d): print('skip (not public domain):', f); continue
        toc, ch = creed_book(d)
        authors = d['Metadata'].get('Authors') or []
        made.append(dict(id=bid, title=title, author=', '.join(authors[:2]) + (' and others' if len(authors) > 2 else ''), about=about, toc=toc, ch=ch))
    for b in made:
        b.update(group='creeds', license='Public domain', source='Creeds.json (github.com/NonlinearFruit/Creeds.json)')
        write(out, b, index)

# ---------- Gutenberg books ----------
GUTENBERG = [  # (id, title must contain, author must contain, group, about)
    ('pilgrims-progress', "pilgrim's progress", 'bunyan', 'classics', 'John Bunyan, 1678'),
    ('grace-abounding', 'grace abounding', 'bunyan', 'classics', "Bunyan's own story, 1666"),
    ('holy-war', 'holy war', 'bunyan', 'classics', 'John Bunyan, 1682'),
    ('jerusalem-sinner-saved', 'jerusalem sinner saved', 'bunyan', 'classics', 'Good news for the vilest of men'),
    ('heavenly-footman', 'heavenly footman', 'bunyan', 'classics', 'John Bunyan'),
    ('confessions', 'confessions of saint augustine', 'augustine', 'classics', 'Tr. E. B. Pusey'),
    ('imitation-of-christ', 'imitation of christ', 'kempis', 'classics', ''),
    ('practice-of-the-presence', 'practice of the presence of god', 'lawrence', 'classics', 'Conversations and letters'),
    ('orthodoxy', 'orthodoxy', 'chesterton', 'classics', '1908'),
    ('saints-everlasting-rest', "everlasting rest", 'baxter', 'classics', 'Richard Baxter, 1650'),
    ('foxes-book-of-martyrs', "book of martyrs", 'fox', 'classics', 'John Foxe'),
    ('humility', 'humility', 'murray, andrew', 'classics', 'Andrew Murray'),
    ('lord-teach-us-to-pray', 'lord, teach us to pray', 'murray, andrew', 'classics', 'Andrew Murray'),
    ('spirit-filled-life', 'spirit-filled life', 'murray, andrew', 'classics', 'Andrew Murray'),
    ('holy-in-christ', 'holy in christ', 'murray, andrew', 'classics', 'Andrew Murray'),
    ('ministry-of-intercession', 'ministry of intercession', 'murray, andrew', 'classics', 'Andrew Murray'),
    ('masters-indwelling', "master's indwelling", 'murray, andrew', 'classics', 'Andrew Murray'),
    ('around-the-wicket-gate', 'around the wicket gate', 'spurgeon', 'spurgeon', 'A friendly talk with seekers'),
    ('gleanings-among-the-sheaves', 'gleanings among the sheaves', 'spurgeon', 'spurgeon', 'Short readings'),
    ('talks-to-farmers', 'talks to farmers', 'spurgeon', 'spurgeon', 'Sermons from the farm'),
    ('art-of-illustration', 'art of illustration', 'spurgeon', 'spurgeon', 'Lectures to his students'),
]
# Spurgeon's best-known books are not on Gutenberg; the Christian Classics Ethereal Library has them.
# (id, title, CCEL book codes to try, about)
CCEL = [
    ('all-of-grace', 'All of Grace', ['grace'], 'An earnest word with those seeking salvation'),
    ('lectures-to-my-students', 'Lectures to My Students', ['lectures', 'lecturesstudents', 'lectures1'], 'On preaching'),
    ('according-to-promise', 'According to Promise', ['promise', 'according'], 'The Lord’s method of dealing with his people'),
    ('the-soul-winner', 'The Soul Winner', ['soulwinner', 'soul_winner', 'winner'], 'How to lead sinners to the Saviour'),
    ('john-ploughmans-talk', "John Ploughman's Talk", ['ploughman', 'talk', 'jpt'], 'Plain advice for plain people'),
    ('till-he-come', 'Till He Come', ['tillhecome', 'till', 'come'], 'Communion meditations'),
    ('commenting-and-commentaries', 'Commenting and Commentaries', ['commenting', 'commentaries'], 'His guide to commentaries'),
]

def get(url, path, tries=3):
    if os.path.exists(path) and os.path.getsize(path) > 0: return True
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r, open(path, 'wb') as f: f.write(r.read())
            return True
        except Exception as e:
            print('  retry', url, e); time.sleep(2 * (attempt + 1))
    if os.path.exists(path): os.remove(path)
    return False

# Gutenberg often refuses cloud servers, so its official mirrors are tried too
HOSTS = ['https://www.gutenberg.org', 'https://gutenberg.pglaf.org', 'https://aleph.gutenberg.org', 'https://mirrors.xmission.com/gutenberg']
KNOWN = {'saints-everlasting-rest': (58135, "The Saint's Everlasting Rest", 'Baxter, Richard'),
         'foxes-book-of-martyrs': (22400, "Fox's Book of Martyrs", 'Foxe, John'),
         'pilgrims-progress': (131, "The Pilgrim's Progress from this world to that which is to come", 'Bunyan, John'),
         'confessions': (3296, 'The Confessions of Saint Augustine', 'Augustine, Saint, Bishop of Hippo'),
         'imitation-of-christ': (1653, 'The Imitation of Christ', 'Thomas, à Kempis'),
         'around-the-wicket-gate': (60669, 'Around the Wicket Gate', 'Spurgeon, C. H. (Charles Haddon)'),
         'gleanings-among-the-sheaves': (42657, 'Gleanings among the Sheaves', 'Spurgeon, C. H. (Charles Haddon)')}

def book_urls(n):
    d = '/'.join(str(n)[:-1]) + '/' + str(n) if n >= 10 else f'0/{n}'
    for h in HOSTS:
        yield f'{h}/cache/epub/{n}/pg{n}-images.html'
        yield f'{h}/files/{n}/{n}-h/{n}-h.htm'
        yield f'{h}/{d}/{n}-h/{n}-h.htm'

def get_any(urls, path):
    for u in urls:
        if get(u, path, tries=1): print('  from', u); return True
    return False

def catalogue(dest):
    cat = os.path.join(dest, 'pg_catalog.csv')
    if get_any([f'{h}/cache/epub/feeds/pg_catalog.csv' for h in HOSTS], cat):
        return [r for r in csv.DictReader(open(cat, encoding='utf-8')) if r.get('Type') == 'Text' and r.get('Language') == 'en']
    rows = []  # the catalogue is out of reach: ask Gutendex, a public search service over it
    for bid, t, a, *_ in GUTENBERG:
        q = urllib.parse.quote(f'{t} {a}')
        p = os.path.join(dest, f'gx-{bid}.json')
        if get(f'https://gutendex.com/books/?search={q}&languages=en', p, tries=2):
            for b in json.load(open(p)).get('results', []):
                rows.append({'Text#': str(b['id']), 'Title': b['title'], 'Authors': '; '.join(x['name'] for x in b.get('authors', []))})
    return rows

def fetch(dest):
    os.makedirs(dest, exist_ok=True)
    rows = catalogue(dest)
    print(f'catalogue: {len(rows)} entries')
    for who in ('spurgeon', 'murray, andrew', 'bunyan', 'baxter', 'foxe'):  # what the catalogue has, to match titles by
        print(f'-- {who}:', ' | '.join(f"{r['Text#']} {r['Title'].splitlines()[0][:70]}" for r in rows if who in r['Authors'].lower()))
    picks = {}
    for bid, t, a, *_ in GUTENBERG:
        best = (None, *KNOWN[bid]) if bid in KNOWN else None
        for r in ([] if best else rows):
            title = r['Title'].lower().replace('’', "'")
            if t in title and a in r['Authors'].lower():
                n = int(r['Text#']); key = (len(title), -n)  # the plain work (shortest title), then the newest edition
                if best is None or key < best[0]: best = (key, n, r['Title'], r['Authors'])
        if not best: print('not found:', bid); continue
        if get_any(book_urls(best[1]), os.path.join(dest, f'{bid}.html')):
            picks[bid] = {'pg': best[1], 'title': best[2], 'authors': best[3]}
        else: print('download failed:', bid, best[1])
        time.sleep(1)
    json.dump(picks, open(os.path.join(dest, 'picks.json'), 'w'), indent=1)
    print(f'{len(picks)} of {len(GUTENBERG)} found')
    got = {}
    for bid, title, codes, _ in CCEL:
        for c in codes:
            if get_any([f'https://ccel.org/ccel/s/spurgeon/{c}/cache/{c}.html', f'https://www.ccel.org/ccel/s/spurgeon/{c}/cache/{c}.html'], os.path.join(dest, f'{bid}.html')):
                got[bid] = c; break
        else: print('not on CCEL:', bid)
        time.sleep(1)
    json.dump(got, open(os.path.join(dest, 'ccel.json'), 'w'), indent=1)
    print(f'CCEL: {len(got)} of {len(CCEL)} found')

class Blocks(HTMLParser):
    """Gutenberg's HTML as a list of blocks: (tag, inner html), headings as h1..h6. Notices are skipped."""
    KEEP = {'em', 'i', 'strong', 'b', 'sup', 'sub', 'small', 'u'}
    BLOCK = {'p', 'li', 'dd', 'dt', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'td', 'th'}
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.buf, self.cur, self.skip, self.quote, self.ignore = [], [], None, 0, 0, 0
    def flush(self):
        if self.cur:
            t = re.sub(r'\s+', ' ', ''.join(self.buf)).strip()
            t = re.sub(r'(<br>\s*)+$', '', t)
            if re.sub(r'<[^>]+>|\s', '', t): self.out.append((self.cur, t))
        self.cur, self.buf = None, []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        ident = (a.get('id', '') + ' ' + a.get('class', '')).lower()
        if self.skip: self.skip += tag in ('section', 'div', 'table'); return
        if tag in ('section', 'div', 'table') and re.search(r'pg-(header|footer|boilerplate)|pgheader|pgfooter', ident): self.skip = 1; return
        if tag in ('script', 'style', 'head'): self.ignore += 1; return
        if a.get('class', '').find('pagenum') >= 0 or tag == 'span' and 'pagenum' in ident: self.ignore += 1; self._pn = True; return
        if tag == 'blockquote': self.flush(); self.quote += 1; return
        if tag in self.BLOCK:
            if tag in ('div', 'td', 'th') and self.cur: return
            self.flush(); self.cur = tag if tag[0] == 'h' and len(tag) == 2 and tag[1].isdigit() else ('q' if self.quote else 'li' if tag == 'li' else 'p'); return
        if tag == 'br' and self.cur: self.buf.append('<br>'); return
        if tag in self.KEEP and self.cur: self.buf.append(f'<{"em" if tag == "i" else "strong" if tag == "b" else tag}>')
    def handle_endtag(self, tag):
        if self.skip:
            if tag in ('section', 'div', 'table'): self.skip -= 1
            return
        if tag in ('script', 'style', 'head'): self.ignore = max(0, self.ignore - 1); return
        if tag == 'span' and getattr(self, '_pn', False): self.ignore = max(0, self.ignore - 1); self._pn = False; return
        if tag == 'blockquote': self.flush(); self.quote = max(0, self.quote - 1); return
        if tag in self.BLOCK and tag not in ('div', 'td', 'th') or tag in ('div', 'td', 'th') and self.cur and not self.buf: self.flush(); return
        if tag in ('div',) and self.cur: self.flush(); return
        if tag in self.KEEP and self.cur: self.buf.append(f'</{"em" if tag == "i" else "strong" if tag == "b" else tag}>')
    def handle_data(self, d):
        if self.skip or self.ignore: return
        if self.cur is None:
            if d.strip(): self.cur = 'q' if self.quote else 'p'
            else: return
        self.buf.append(esc(d))

PG_NOISE = re.compile(r'project gutenberg|gutenberg\.org|gutenberg-tm|\*\*\* ?(start|end) of', re.I)
AUTHORS = {'confessions': 'Saint Augustine', 'imitation-of-christ': 'Thomas à Kempis', 'practice-of-the-presence': 'Brother Lawrence'}
TITLES = {'pilgrims-progress': "The Pilgrim's Progress", 'holy-war': 'The Holy War', 'humility': 'Humility: The Beauty of Holiness'}
SMALL = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'up', 'with'}
def nice_title(t):
    t = re.sub(r'\s+', ' ', t).strip().rstrip('.').strip()
    if t.isupper():  # 'WHAT ARE WE AT?' -> 'What Are We At?'
        ws = t.lower().split(' ')
        t = ' '.join(w if i and w in SMALL else (w[:1].upper() + w[1:]) for i, w in enumerate(ws))
        t = re.sub(r'\b(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)\b', lambda m: m.group(1).upper(), t, flags=re.I)
    return t

def gutenberg_book(path, meta, spec):
    p = Blocks(); p.feed(open(path, encoding='utf-8', errors='replace').read()); p.flush()
    blocks = [(t, h) for t, h in p.out if not PG_NOISE.search(h)]
    # chapters start at the commonest heading level that occurs at least twice (below the book's own title)
    levels = {}
    for t, h in blocks:
        if t[0] == 'h' and len(t) == 2: levels[t] = levels.get(t, 0) + 1
    split = next((lv for lv in ('h2', 'h3', 'h1', 'h4') if levels.get(lv, 0) >= 2), None)
    toc, ch, cur, title = [], [], [], None
    def close():
        if cur and any(t != 'h' for t, _ in cur): toc.append(title or ('Opening pages' if not toc else f'Part {len(toc) + 1}')); ch.append([list(x) for x in cur])
    for t, h in blocks:
        if t == split:
            close(); cur = []; title = re.sub(r'<[^>]+>', '', h).replace('&amp;', '&').strip() or None
            if title: title = re.sub(r'\s+', ' ', html.unescape(title))
            continue
        cur.append(('h' if t[0] == 'h' and len(t) == 2 else t, h))
    close()
    # the printed contents and index pages: the app has its own
    keep = [i for i, t in enumerate(toc) if not re.match(r'^(table of )?contents\.?$|^index\.?$|^list of illustrations', t, re.I)]
    toc, ch = [nice_title(toc[i]) for i in keep], [ch[i] for i in keep]
    if not split:  # no headings at all
        flat = [list(x) for c in ch for x in c]; toc, ch = ['Text'], [flat]
    # a long chapter with headings inside it is split at them ("Book I · Chapter 3")
    t2, c2 = [], []
    for t, c in zip(toc, ch):
        heads = [i for i, x in enumerate(c) if x[0] == 'h']
        if len(c) > 60 and len(heads) >= 3:
            if heads[0] > 0: t2.append(t); c2.append(c[:heads[0]])
            for k, i in enumerate(heads):
                part = c[i + 1:heads[k + 1] if k + 1 < len(heads) else len(c)]
                if part: t2.append(f"{t} · {nice_title(re.sub(r'<[^>]+>', '', html.unescape(c[i][1])))}"); c2.append(part)
        else: t2.append(t); c2.append(c)
    # and a long stretch with no headings is cut into readable parts
    toc, ch = [], []
    for t, c in zip(t2, c2):
        if len(c) > 90:
            n = -(-len(c) // 45)
            for k in range(n): toc.append(f'{t} ({k + 1} of {n})'); ch.append(c[k * len(c) // n:(k + 1) * len(c) // n])
        else: toc.append(t); ch.append(c)
    author = re.sub(r',\s*\d{3,4}-?\d{0,4}.*$', '', meta['authors'].split(';')[0]).strip()
    author = re.sub(r'\s*\([^)]*\)', '', author)
    if ',' in author: last, first = [x.strip() for x in author.split(',', 1)]; author = f'{first} {last}'
    author = AUTHORS.get(spec[0], author)
    title = TITLES.get(spec[0]) or re.sub(r'\s+', ' ', meta['title'].split('\n')[0]).strip()
    return dict(id=spec[0], title=title, author=author, about=spec[4], group=spec[3], toc=toc, ch=ch,
                license='Public domain', source=f'Public-domain text, Project Gutenberg eBook #{meta["pg"]} (Gutenberg notices removed)')

def build_gutenberg(src, out, index):
    pp = os.path.join(src, 'picks.json')
    if not os.path.exists(pp): print('no Gutenberg books fetched'); return
    picks = json.load(open(pp))
    for spec in GUTENBERG:
        meta, path = picks.get(spec[0]), os.path.join(src, spec[0] + '.html')
        if not meta or not os.path.exists(path): continue
        b = gutenberg_book(path, meta, spec)
        n = sum(len(c) for c in b['ch'])
        if n < 20: print('too little text, skipped:', spec[0], n); continue
        write(out, b, index)

def build_ccel(src, out, index):
    cp = os.path.join(src, 'ccel.json')
    if not os.path.exists(cp): return
    got = json.load(open(cp))
    for bid, title, codes, about in CCEL:
        if bid not in got: continue
        b = gutenberg_book(os.path.join(src, bid + '.html'), {'pg': 0, 'title': title, 'authors': 'Spurgeon, C. H.'}, (bid, '', '', 'spurgeon', about))
        # CCEL's indexes (of Scripture, Greek words, pages) are for its own site
        keep = [i for i, t in enumerate(b['toc']) if not re.match(r'^(indexes?|index of|title page|preface to the electronic)', t, re.I)]
        b['toc'], b['ch'] = [b['toc'][i] for i in keep], [b['ch'][i] for i in keep]
        b['source'] = f'Public-domain text from the Christian Classics Ethereal Library (ccel.org/ccel/spurgeon/{got[bid]})'
        if sum(len(c) for c in b['ch']) < 20: print('too little text, skipped:', bid); continue
        write(out, b, index)

def write(out, b, index):
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, b['id'] + '.json')
    json.dump(b, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    entry = {k: b.get(k, '') for k in ('id', 'title', 'author', 'about', 'group', 'license', 'source')}
    entry.update(n=len(b['ch']), bytes=os.path.getsize(path))
    index[b['id']] = entry
    print(f"{b['id']:32} {len(b['ch']):4} chapters {sum(len(c) for c in b['ch']):6} paragraphs  {entry['bytes'] // 1024} KB")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--creeds'); ap.add_argument('--gutenberg'); ap.add_argument('--fetch'); ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'books'))
    a = ap.parse_args()
    if a.fetch: fetch(a.fetch); return
    ip = os.path.join(a.out, 'index.json')
    index = {x['id']: x for x in json.load(open(ip))} if os.path.exists(ip) else {}
    if a.creeds: build_creeds(a.creeds, a.out, index)
    if a.gutenberg: build_gutenberg(a.gutenberg, a.out, index); build_ccel(a.gutenberg, a.out, index)
    order = {g: i for i, g in enumerate(['classics', 'spurgeon', 'creeds'])}
    keep = [x for x in index.values() if os.path.exists(os.path.join(a.out, x['id'] + '.json'))]
    json.dump(sorted(keep, key=lambda x: (order.get(x['group'], 9), re.sub(r'^the ', '', x['title'].lower()))), open(ip, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__': main()
