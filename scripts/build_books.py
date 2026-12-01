#!/usr/bin/env python3
"""Free books for Notation Bible's Load Resources (data/books/).

Each book becomes data/books/<id>.json:
  { id, title, author, group, about, license, source, toc: [chapter titles], ch: [[[tag, html], ...], ...] }
  tags: p paragraph, h heading, q quotation, li list item, r Scripture proofs (plain text; the app links them)
and data/books/index.json lists them for the store.

  python3 scripts/build_books.py --creeds /path/to/Creeds.json --out data/books
Other free books come from Project Gutenberg through the app's Import from Gutenberg (see
wordpress/includes/class-nb-gutenberg.php), so they are not built here.
"""
import argparse, html, json, os, re
from html.parser import HTMLParser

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
    ap.add_argument('--creeds'); ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'books'))
    a = ap.parse_args()
    ip = os.path.join(a.out, 'index.json')
    index = {x['id']: x for x in json.load(open(ip))} if os.path.exists(ip) else {}
    if a.creeds: build_creeds(a.creeds, a.out, index)
    order = {g: i for i, g in enumerate(['creeds'])}
    keep = [x for x in index.values() if os.path.exists(os.path.join(a.out, x['id'] + '.json'))]
    json.dump(sorted(keep, key=lambda x: (order.get(x['group'], 9), re.sub(r'^the ', '', x['title'].lower()))), open(ip, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__': main()
