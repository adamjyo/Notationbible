#!/usr/bin/env python3
"""List the LibriVox BSB recording's files (archive.org metadata) and work out which Bible chapters each one holds.
Writes data/audio/sections.json:  [{"n":"001","file":"bible_001_bsb_64kb.mp3","title":"...","parts":[["genesis",1,15]],"ok":true}, ...]"""
import json, os, re, sys, urllib.request
os.makedirs('data/audio', exist_ok=True)
ITEM = 'bereanstandardbible_2607_librivox'
books = re.findall(r"\['([a-z0-9-]+)','([^']+)',(\d+)\]", open('books.js', encoding='utf8').read())
BN = {n.lower(): (i, int(c)) for i, n, c in books}
def book_re():
    return '|'.join(re.escape(n) for n in sorted(BN, key=len, reverse=True))
def parse(title):
    t = re.sub(r'^\s*\d{3}\s*-\s*', '', title).strip()
    parts, last = [], None
    for seg in [s.strip() for s in t.split(',') if s.strip()]:
        m = re.match(rf'^({book_re()})\s+(\d+)(?:\s*-\s*(?:({book_re()})\s+)?(\d+))?$', seg, re.I)
        if not m: return None
        b1, c1, b2, c2 = m.group(1).lower(), int(m.group(2)), (m.group(3) or '').lower(), m.group(4)
        id1, n1 = BN[b1]
        if not c2: parts.append([id1, c1, c1])
        elif not b2 or b2 == b1: parts.append([id1, c1, int(c2)])
        else:  # runs over a book boundary
            parts.append([id1, c1, n1]); id2, _ = BN[b2]; parts.append([id2, 1, int(c2)])
    return parts
meta = json.load(urllib.request.urlopen(f'https://archive.org/metadata/{ITEM}', timeout=60))
out = {}
for f in meta['files']:
    m = re.match(r'^(bible_(\d{3})_bsb)_64kb\.mp3$', f['name'])
    if m: out[m.group(2)] = {'n': m.group(2), 'file': f['name'], 'title': f.get('title', ''), 'size': int(f.get('size', 0))}
for n, s in out.items():
    s['parts'] = parse(s['title']) if s['title'] else None
    s['ok'] = bool(s['parts'])
rows = [out[k] for k in sorted(out)]
json.dump(rows, open('data/audio/sections.json', 'w'), indent=1)
print(len(rows), 'sections;', sum(r['ok'] for r in rows), 'parsed')
for r in rows:
    if not r['ok']: print('UNPARSED', r['n'], repr(r['title']))
