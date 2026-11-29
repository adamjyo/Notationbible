#!/usr/bin/env python3
"""Build a Bible-version pack for Resources (kind "bible") from a Javascripture-format JSON file.

Javascripture (github.com/javascripture/javascripture, gh-pages/bibles/) took its files from CrossWire
SWORD modules, so words carry Strong's numbers. The pack uses the same file format as data/bsb/
(fmt 2: exact verse text with tagged phrases written ⟨english¦7225+430⟩), so the app's Strong's,
concordance, lexicon, search and interlinear layers work on it unchanged. Commentary, cross
references, studies and topics are keyed by verse and apply to every version.

    python3 scripts/build_version.py --id kjv --json KJV.json --out /tmp/packs
    python3 scripts/build_version.py --id web --json WEB.json --usfx eng-web.usfx.xml --out /tmp/packs
    python3 scripts/build_version.py --id esv --json ESV.json --out /tmp/packs

writes <out>/<id>/<book>.json, <out>/<id>/meta.json and <out>/<id>.zip, and adds (or replaces) the
entry in <out>/packs.json when that file exists.

Clean-ups, all versions:
  * a verse a version omits is a copy of the verse before it in the SWORD export; it is stored empty
    (as the BSB files do), and empty verses at a chapter's end are dropped;
  * "dvnNm" marks the divine name: Lord -> LORD and God -> GOD, shown in small capitals;
  * neighbouring words with the same Strong's numbers become one tagged phrase ("The LORD");
  * stray tags ("strong:H", a bare "G", "added", morphology codes) are dropped;
  * spacing is rebuilt around punctuation the source keeps as separate pieces;
  * the module's psalm titles and Psalm 119's letter headings are removed (superscriptions such
    as "A Psalm of David" are Scripture text and stay in verse 1, as in the BSB);
  * paragraph breaks follow the BSB's unless the version has its own (--usfx).
--usfx (WEB): Javascripture's WEB has damaged chapters (Zechariah 2 is mixed with Haggai,
  Romans 16:25-27 is missing) and lost its curly quotes, so eBible's USFX is the master text:
  every verse and paragraph comes from it, and Strong's numbers are carried over from the
  Javascripture words that match it (difflib), so a damaged verse is simply left untagged.
"""
import argparse, difflib, json, os, re, sys, zipfile
import xml.etree.ElementTree as ET

BOOK_IDS = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', '1-samuel', '2-samuel',
            '1-kings', '2-kings', '1-chronicles', '2-chronicles', 'ezra', 'nehemiah', 'esther', 'job', 'psalms', 'proverbs',
            'ecclesiastes', 'song-of-solomon', 'isaiah', 'jeremiah', 'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos',
            'obadiah', 'jonah', 'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah', 'malachi', 'matthew', 'mark',
            'luke', 'john', 'acts', 'romans', '1-corinthians', '2-corinthians', 'galatians', 'ephesians', 'philippians',
            'colossians', '1-thessalonians', '2-thessalonians', '1-timothy', '2-timothy', 'titus', 'philemon', 'hebrews', 'james',
            '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude', 'revelation']
USFM = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO '
        'OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS '
        '1PE 2PE 1JN 2JN 3JN JUD REV').split()

VERSIONS = {
    'esv': {
        'name': 'English Standard Version', 'abbr': 'ESV',
        'about': "The ESV (2011 text) with Strong's numbers on every tagged word, so tap-a-word, the concordance, search and the interlinear work as they do in the BSB.",
        'license': '© Crossway. All rights reserved.',
        'psalm_titles': True,  # the ESV2011 module merges its psalm titles into verse 1
        'credit': 'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, '
                  'a publishing ministry of Good News Publishers. Used by permission. All rights reserved. '
                  'Text and Strong’s tagging from the CrossWire ESV2011 module via Javascripture and lguenth/mdbible.',
    },
    'kjv': {
        'name': 'King James Version', 'abbr': 'KJV',
        'about': "The Authorized Version (1769 text) with Strong's numbers, so tap-a-word, the concordance, search and the interlinear work as they do in the BSB.",
        'license': 'Public domain',
        'credit': 'King James Version, public domain. Text and Strong’s tagging from the CrossWire KJV module via Javascripture.',
        'dash': True,  # place names are written Beth–el in the source; the KJV prints Beth-el
    },
    'web': {
        'name': 'World English Bible', 'abbr': 'WEB',
        'about': "A modern public-domain update of the ASV that uses the name Yahweh. Strong's numbers on most New Testament words and many Old Testament words.",
        'license': 'Public domain',
        'credit': '“World English Bible” is a trademark of eBible.org; the text is public domain. Text from eBible.org (via seven1m/open-bibles); '
                  'Strong’s numbers from the CrossWire WEB module via Javascripture.',
    },
}

NO_SPACE_BEFORE = re.compile(r'^[,.;:?!)\]’”—-]')
NO_SPACE_AFTER = re.compile(r'[(\[“‘—-]$')
NUM = re.compile(r'^(?:strong:)?([GH])0*(\d+)[a-z]?$')
SMALL = {'of', 'the', 'and', 'in', 'to', 'for', 'a', 'an', 'on', 'at', 'with', 'from', 'by', 'or'}
SUPERSCRIPTION = {'A', 'To the', 'To', 'Of', 'For the'}
LETTERS = {'Aleph', 'Beth', 'Gimel', 'Daleth', 'He', 'Waw', 'Zayin', 'Heth', 'Teth', 'Yodh', 'Kaph', 'Lamedh', 'Mem', 'Nun',
           'Samekh', 'Ayin', 'Pe', 'Tsadhe', 'Qoph', 'Resh', 'Sin and Shin', 'Taw'}
WORD_EDGE = re.compile(r'^([^\w]*)(.*?)([^\w]*)$', re.S)


def has_num(w):
    return len(w) > 1 and bool(w[1]) and bool(re.search(r'\d', str(w[1])))


def nums_of(w, t, stats):
    out = []
    for n in str(w[1] if len(w) > 1 and w[1] else '').split():
        m = NUM.match(n)
        if not m:
            continue
        if m.group(1) != t:
            stats['other_testament'] += 1
            continue
        out.append(m.group(2))
    return list(dict.fromkeys(out))


def strip_psalm_heading(words, chapter, verse):
    """Leading untagged, title-case pieces of a psalm's first verse are the module's section title."""
    if chapter == 119 and (verse - 1) % 8 == 0 and words and words[0][0] in LETTERS and not has_num(words[0]):
        words = words[1:]
    if verse != 1:
        return words, ''
    k = 0
    for w in words:
        if has_num(w) or w[0] in SUPERSCRIPTION:
            break
        if not all(x.startswith('’') or not x[0].isalpha() or x[0].isupper() or x in SMALL for x in w[0].split()):
            break
        k += 1
    return words[k:], ' '.join(w[0] for w in words[:k])


def pieces(words, t, cfg, stats):
    """The verse as [text, numbers] pieces, with clean-ups applied and same-number neighbours merged."""
    out = []
    for w in words:
        text = w[0]
        if not text:
            continue
        if cfg.get('dash'):
            text = text.replace('–', '-')
        tags = str(w[1] if len(w) > 1 and w[1] else '').split()
        if 'dvnNm' in tags and text in ('Lord', 'God'):
            text = text.upper()
        ns = nums_of(w, t, stats)
        if ns and out and out[-1][1] == ns and not NO_SPACE_BEFORE.match(text):
            out[-1][0] += ' ' + text  # "The" + "LORD", both H3068 -> one phrase
        else:
            out.append([text, ns])
    return out


def render(ps, stats):
    s, prev = [], ''
    for text, ns in ps:
        if s and not NO_SPACE_BEFORE.match(text) and not NO_SPACE_AFTER.search(prev):
            s.append(' ')
        if ns and text.strip():
            stats['tagged'] += 1
            s.append(f'⟨{text}¦{"+".join(ns)}⟩')
        else:
            s.append(text)
        prev = text
    return ''.join(s).strip()


# ---------- WEB: eBible USFX is the master text ----------
def usfx_verses(path):
    """{(usfm, c, v): text} and {(usfm, c): [verses that start a paragraph]} from an eBible USFX file."""
    root = ET.parse(path).getroot()
    verses, paras = {}, {}
    for book in root.iter('book'):
        bid = book.get('id')
        if bid not in USFM:
            continue
        state = {'c': 0, 'v': 0, 'para': False, 'pre': ''}
        HEAD = {'mt', 'mt1', 'mt2', 'is', 'ip', 'ms', 'mr', 's', 's1', 's2', 'r', 'cl', 'd'}

        def walk(el):
            tag = el.tag
            if tag in ('f', 'x', 'toc', 'id', 'h', 'ide', 'rem', 'fig'):
                return  # footnotes, cross references and book furniture
            if tag == 'c':
                state['c'], state['v'], state['pre'] = int(el.get('id')), 0, ''
            elif tag == 'v':
                state['v'] = int(re.match(r'\d+', el.get('id')).group())
                key = (bid, state['c'], state['v'])
                verses[key] = verses.get(key, '') + state['pre']  # a psalm superscription goes into verse 1, as in the BSB
                state['pre'] = ''
                if state['para']:
                    paras.setdefault((bid, state['c']), []).append(state['v'])
                    state['para'] = False
            elif tag == 've':
                state['v'] = 0
            elif tag == 'p' and el.get('sfm') not in HEAD:
                state['para'] = True
            if tag == 'd':
                state['pre'] += ''.join(el.itertext()) + ' '
                return
            add(el.text)
            for ch in el:
                walk(ch)
                add(ch.tail)

        def add(t):
            if t and state['c'] and state['v']:
                verses[(bid, state['c'], state['v'])] += t

        walk(book)
    return {k: re.sub(r'\s+', ' ', v).strip() for k, v in verses.items()}, paras


def norm_word(w):
    return re.sub(r'[^\w]', '', w.lower().replace('’', '').replace("'", ''))


def transfer(clean, words, t, cfg, stats):
    """Clean verse text, with Strong's numbers taken from the matching Javascripture words."""
    src = []
    for w in words:
        for part in (w[0] or '').replace('""', '"').split():
            src.append((norm_word(part), nums_of(w, t, stats)))
    cw = clean.split()
    a, b = [norm_word(x) for x in cw], [x[0] for x in src]
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    tags = [[] for _ in cw]
    blocks = sm.get_matching_blocks()
    hit = sum(n for _, _, n in blocks)
    # enough of the tagged verse must be found in the clean one: older WEB wording differs in places, and numbers
    # are copied only onto identical words; a verse from the wrong passage (damaged chapters) matches too little
    if b and hit >= 0.4 * len(b) and hit >= 0.3 * len(a):
        for i, j, n in blocks:
            for k in range(n):
                tags[i + k] = src[j + k][1]
    else:
        stats['untagged_verses'] += 1
    words_out = []  # [lead, core, numbers, trail] per word; neighbours with the same numbers form one phrase
    for word, ns in zip(cw, tags):
        lead, core, trail = WORD_EDGE.match(word).groups()
        prev = words_out[-1] if words_out else None
        if ns and core and prev and prev[2] == ns and not prev[3] and not lead:
            prev[1] += ' ' + core
            prev[3] = trail
            continue
        words_out.append([lead, core, ns if core else [], trail])
    stats['tagged'] += sum(1 for w in words_out if w[2])
    return ' '.join(l + (f'⟨{c}¦{"+".join(n)}⟩' if n else c) + r for l, c, n, r in words_out)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--id', required=True, choices=sorted(VERSIONS))
    a.add_argument('--json', required=True, help='Javascripture-format JSON (bibles/<VERSION>.json)')
    a.add_argument('--usfx', help='eBible USFX file to use as the master text (WEB)')
    a.add_argument('--bsb', default='data/bsb', help='BSB folder (paragraph breaks are taken from it)')
    a.add_argument('--out', required=True)
    a = a.parse_args()
    cfg = VERSIONS[a.id]

    src = json.load(open(a.json, encoding='utf-8'))
    books = list(src['books'].values())[:66]
    if len(books) != 66:
        sys.exit(f'expected 66 books, found {len(books)}')
    usfx, own_paras = usfx_verses(a.usfx) if a.usfx else (None, None)
    d = os.path.join(a.out, a.id)
    os.makedirs(d, exist_ok=True)
    stats = {'tagged': 0, 'other_testament': 0, 'verses': 0, 'omitted': [], 'trimmed': [], 'titles': 0, 'untagged_verses': 0}
    for bi, (bid, chapters) in enumerate(zip(BOOK_IDS, books)):
        t = 'G' if bi >= 39 else 'H'
        bp = os.path.join(a.bsb, f'{bid}.json')
        bsb = json.load(open(bp, encoding='utf-8')) if os.path.exists(bp) else {}
        out = {'fmt': 2, 't': t, 'chapters': {}, 'h': {}, 'p': {}}
        if usfx is not None:
            nch = max([c for (b, c, v) in usfx if b == USFM[bi]], default=0)
        else:
            nch = len(chapters)
        for ci in range(1, nch + 1):
            verses = chapters[ci - 1] if ci - 1 < len(chapters) else []
            vs = []
            if usfx is not None:
                nv = max([v for (b, c, v) in usfx if b == USFM[bi] and c == ci], default=0)
                for vi in range(1, nv + 1):
                    clean = usfx.get((USFM[bi], ci, vi), '')
                    words = verses[vi - 1] if vi - 1 < len(verses) else []
                    vs.append(transfer(clean, words, t, cfg, stats) if clean else '')
                    stats['verses'] += bool(clean)
            else:
                for vi, words in enumerate(verses, 1):
                    if vi > 1 and words == verses[vi - 2]:
                        vs.append('')
                        stats['omitted'].append(f'{bid} {ci}:{vi}')
                        continue
                    if bid == 'psalms' and cfg.get('psalm_titles'):
                        words, title = strip_psalm_heading(words, ci, vi)
                        stats['titles'] += bool(title)
                    vs.append(render(pieces(words, t, cfg, stats), stats))
                    stats['verses'] += 1
            while vs and vs[-1] == '':
                vs.pop()
                stats['trimmed'].append(f'{bid} {ci}:{len(vs) + 1}')
            out['chapters'][str(ci)] = vs
            p = own_paras.get((USFM[bi], ci)) if own_paras is not None else (bsb.get('p') or {}).get(str(ci))
            if p:
                out['p'][str(ci)] = sorted({n for n in p if 1 <= n <= len(vs)})
        with open(os.path.join(d, f'{bid}.json'), 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

    meta = {'id': a.id, 'kind': 'bible', 'short': cfg['abbr'], **{k: v for k, v in cfg.items() if k not in ('dash', 'psalm_titles')}, 'books': BOOK_IDS, 'verses': stats['verses']}
    meta['paragraphs'] = 'own' if own_paras is not None else 'bsb'
    meta['bytes'] = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))
    with open(os.path.join(d, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    zp = os.path.join(a.out, f'{a.id}.zip')
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        for fn in sorted(os.listdir(d)):
            z.write(os.path.join(d, fn), fn)
    meta['zip_bytes'] = os.path.getsize(zp)

    cat = os.path.join(a.out, 'packs.json')
    if os.path.exists(cat):
        packs = [p for p in json.load(open(cat, encoding='utf-8')) if p.get('id') != a.id]
        packs.append(meta)
        with open(cat, 'w', encoding='utf-8') as f:
            json.dump(packs, f, ensure_ascii=False, indent=1)

    print(f"{cfg['abbr']}: {stats['verses']} verses, {stats['tagged']} tagged words, {meta['bytes'] / 1e6:.1f} MB JSON, {meta['zip_bytes'] / 1e6:.1f} MB zipped")
    if stats['omitted']:
        print(f"  omitted verses stored empty ({len(stats['omitted'])}): {', '.join(stats['omitted'])}")
    print(f"  trailing empty verses dropped: {', '.join(stats['trimmed']) or 'none'}")
    print(f"  psalm titles removed: {stats['titles']}; verses left untagged (no match to the tagged text): {stats['untagged_verses']}")
    print(f"  Strong's numbers from the other testament dropped: {stats['other_testament']}")


if __name__ == '__main__':
    main()
