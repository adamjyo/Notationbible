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
    python3 scripts/build_version.py --id asv --text data/tr/asv.json --ref /tmp/packs/kjv --ref /tmp/packs/web --out /tmp/packs
    python3 scripts/build_version.py --id darby --text eng-darby.zefania.xml --ref /tmp/packs/kjv --ref /tmp/packs/web --out /tmp/packs
    python3 scripts/build_version.py --id ult --usfm en_ult/ --out /tmp/packs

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
--text + --ref (ASV, YLT, Darby: plain text with no Strong's): numbers are inferred. Each verse is
  lined up word by word (difflib) with the same verse in tagged versions (--ref, in order: KJV,
  then WEB, then the BSB), and a word takes the numbers of the identical word it lines up with.
  A word left over takes the numbers of an identical tagged word that occurs once in the reference
  verse. Common function words (the, of, and, ...) only take numbers from a lined-up match.
--usfm (ULT): the unfoldingWord Literal Text is hand-aligned to the Hebrew and Greek (zaln
  markers); each English word takes the Strong's numbers of the original words it is aligned to.
  The ULT is CC BY-SA 4.0; converting it is a modification, so the pack does not carry the
  unfoldingWord® trademark in its name and its credit says what was changed.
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
        'strongs': 'tagged',
        'name': 'English Standard Version', 'abbr': 'ESV',
        'about': "The ESV (2011 text) with Strong's numbers on every tagged word, so tap-a-word, the concordance, search and the interlinear work as they do in the BSB.",
        'license': '© Crossway. All rights reserved.',
        'psalm_titles': True,  # the ESV2011 module merges its psalm titles into verse 1
        'credit': 'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, '
                  'a publishing ministry of Good News Publishers. Used by permission. All rights reserved. '
                  'Text and Strong’s tagging from the CrossWire ESV2011 module via Javascripture and lguenth/mdbible.',
    },
    'kjv': {
        'strongs': 'tagged',
        'name': 'King James Version', 'abbr': 'KJV',
        'about': "The Authorized Version (1769 text) with Strong's numbers, so tap-a-word, the concordance, search and the interlinear work as they do in the BSB.",
        'license': 'Public domain',
        'credit': 'King James Version, public domain. Text and Strong’s tagging from the CrossWire KJV module via Javascripture.',
        'dash': True,  # place names are written Beth–el in the source; the KJV prints Beth-el
    },
    'web': {
        'strongs': 'tagged',
        'name': 'World English Bible', 'abbr': 'WEB',
        'about': "A modern public-domain update of the ASV that uses the name Yahweh. Strong's numbers on most New Testament words and many Old Testament words.",
        'license': 'Public domain',
        'credit': '“World English Bible” is a trademark of eBible.org; the text is public domain. Text from eBible.org (via seven1m/open-bibles); '
                  'Strong’s numbers from the CrossWire WEB module via Javascripture.',
    },
    'asv': {
        'strongs': 'inferred',
        'name': 'American Standard Version', 'abbr': 'ASV',
        'about': "The 1901 revision of the KJV that uses the name Jehovah. Strong's numbers are inferred from the KJV and WEB, word by word.",
        'license': 'Public domain',
        'credit': 'American Standard Version (1901), public domain; text via scrollmapper/bible_databases. Strong’s numbers inferred by Notation Bible from the KJV and WEB.',
    },
    'ylt': {
        'strongs': 'inferred',
        'name': "Young's Literal Translation", 'abbr': 'YLT',
        'about': "Robert Young's very literal translation (1898). Strong's numbers are inferred from the KJV, WEB and BSB, so fewer words carry them.",
        'license': 'Public domain',
        'credit': 'Young’s Literal Translation (1898), public domain; text via scrollmapper/bible_databases. Strong’s numbers inferred by Notation Bible from the KJV, WEB and BSB.',
    },
    'darby': {
        'strongs': 'inferred',
        'name': 'Darby Translation', 'abbr': 'DBY',
        'about': "John Nelson Darby's literal translation (1890). Strong's numbers are inferred from the KJV and WEB, word by word.",
        'license': 'Public domain',
        'credit': 'Darby Translation (1890), public domain; text via seven1m/open-bibles. Strong’s numbers inferred by Notation Bible from the KJV and WEB.',
    },
    'ult': {
        'strongs': 'aligned',
        'name': 'Literal Text (ULT)', 'abbr': 'ULT',
        'about': "A modern literal translation based on the ASV, with every word hand-aligned to the Hebrew and Greek, so Strong's and the interlinear are exact.",
        'license': 'CC BY-SA 4.0',
        'credit': 'The original work by unfoldingWord is available from unfoldingword.org/ult. Changes: converted to Notation Bible’s format; '
                  'footnotes, section markers, the alignment markup and the braces around supplied words removed; Strong’s numbers kept from the word alignment. '
                  'This derivative is licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0).',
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


NAME = {'jehovah': 'lord', 'yahweh': 'lord', 'jah': 'lord'}  # the divine name, written differently by version


def norm_word(w):
    w = re.sub(r'[^\w]', '', w.lower().replace('’', '').replace("'", ''))
    return NAME.get(w, w)


TOKRE = re.compile(r'⟨([^¦⟩]*)¦([^⟩]*)⟩')
FUNCTION_WORDS = {'the', 'a', 'an', 'of', 'and', 'to', 'in', 'for', 'is', 'was', 'be', 'that', 'it', 'he', 'his', 'him', 'they', 'them', 'i', 'my',
                  'me', 'you', 'ye', 'thou', 'thee', 'with', 'on', 'at', 'by', 'as', 'unto', 'upon', 'from', 'not', 'but', 'which', 'who', 'shall', 'will'}


def ref_words(verse):
    """[(normalised word, numbers, alone)] for a verse in pack format (fmt 2); alone = the word is a tagged phrase by itself."""
    out, i = [], 0
    for m in TOKRE.finditer(verse or ''):
        out += [(norm_word(w), [], True) for w in verse[i:m.start()].split() if norm_word(w)]
        ns, ws = m.group(2).split('+'), [w for w in m.group(1).split() if norm_word(w)]
        out += [(norm_word(w), ns, len(ws) == 1) for w in ws]
        i = m.end()
    out += [(norm_word(w), [], True) for w in (verse or '')[i:].split() if norm_word(w)]
    return out


def js_words(words, t, stats):
    src = []
    for w in words:
        for part in (w[0] or '').replace('""', '"').split():
            src.append((norm_word(part), nums_of(w, t, stats), True))
    return src


def tag_clean(clean, sources, stats, lo=0.4, infer=False):
    """Clean verse text with Strong's numbers taken from tagged sources (lists of (word, numbers)), in order of trust."""
    # words, split after an em dash ("Son—the" -> "Son—", "the") so each half can match; glue[i]: no space before word i
    cw, glue = [], []
    for tok in clean.split():
        for k, part in enumerate(re.split(r'(?<=—)(?=\w)', tok)):
            cw.append(part)
            glue.append(k > 0)
    a = [norm_word(x) for x in cw]
    tags = [[] for _ in cw]
    alone = [True for _ in cw]
    matched_any = False
    for si, src in enumerate(sources):
        if not src:
            continue
        b = [x[0] for x in src]
        blocks = difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()
        hit = sum(n for _, _, n in blocks)
        # enough of the tagged verse must be found in the clean one: wording differs between editions and
        # versions, and numbers are copied only onto identical words; a verse from the wrong passage matches too little
        if not (hit >= lo * len(b) and hit >= 0.3 * len(a)):
            continue
        matched_any = True
        for i, j, n in blocks:
            for k in range(n):
                if not tags[i + k] and src[j + k][1]:
                    tags[i + k], alone[i + k] = src[j + k][1], src[j + k][2]
        if infer and si == 0:  # a word that occurs once here and once, tagged, in the most trusted reference verse
            once = {}
            for w, ns, _ in src:
                once[w] = None if w in once else ns
            here = {}
            for w in a:
                here[w] = here.get(w, 0) + 1
            for i, w in enumerate(a):
                if not tags[i] and w not in FUNCTION_WORDS and here.get(w) == 1 and once.get(w):
                    tags[i] = once[w]
    if infer:  # a small word that took its number from inside a longer phrase keeps it only beside a word with the same number
        for i, w in enumerate(a):
            if tags[i] and not alone[i] and w in FUNCTION_WORDS and not any(0 <= k < len(a) and tags[k] == tags[i] for k in (i - 1, i + 1)):
                tags[i] = []
    if not matched_any:
        stats['untagged_verses'] += 1
    words_out = []  # [lead, core, numbers, trail, glued] per word; neighbours with the same numbers form one phrase
    for word, ns, g in zip(cw, tags, glue):
        lead, core, trail = WORD_EDGE.match(word).groups()
        prev = words_out[-1] if words_out else None
        if ns and core and prev and prev[2] == ns and not prev[3] and not lead and not g:
            prev[1] += ' ' + core
            prev[3] = trail
            continue
        words_out.append([lead, core, ns if core else [], trail, g])
    stats['tagged'] += sum(1 for w in words_out if w[2])
    stats['words'] += len(cw)
    stats['tagged_words'] += sum(1 for t in tags if t)
    return ''.join(('' if k == 0 or g else ' ') + l + (f'⟨{c}¦{"+".join(n)}⟩' if n else c) + r for k, (l, c, n, r, g) in enumerate(words_out))


def transfer(clean, words, t, cfg, stats):
    """Clean verse text, with Strong's numbers taken from the matching Javascripture words."""
    return tag_clean(clean, [js_words(words, t, stats)], stats)


# ---------- plain texts (ASV, YLT, Darby) ----------
def plain_texts(path):
    """{(book index, c, v): text} from data/tr/<id>.json (scrollmapper) or a Zefania XML file."""
    out = {}
    if path.endswith('.json'):
        d = json.load(open(path, encoding='utf-8'))
        for bi, bid in enumerate(BOOK_IDS):
            for c, vs in ((d.get(bid) or {}).get('chapters') or {}).items():
                for i, v in enumerate(vs):
                    out[(bi, int(c), i + 1)] = v
    else:
        root = ET.parse(path).getroot()
        for bi, book in enumerate(root.iter('BIBLEBOOK')):
            if bi >= 66:
                break
            for c in book.iter('CHAPTER'):
                for v in c.iter('VERS'):
                    out[(bi, int(c.get('cnumber')), int(v.get('vnumber')))] = ''.join(v.itertext())
    return out


def tidy(vid, text):
    text = re.sub(r'\s+', ' ', text or '').strip()
    if vid == 'ylt':
        text = re.sub(r"`", '‘', text)              # Young's quotes are `...'
        text = re.sub(r"(?<=[\w.,;:!?—-])'(?!\w)", '’', text)
        text = text.replace("'", '’').replace('--', '—')
    if vid == 'darby':
        text = re.sub(r'[\[\]{}*]', '', text)       # supplied words, superscription braces, note marks
        text = text.replace("'", '’')
    return re.sub(r'\s+', ' ', text).strip()


# ---------- ULT: USFM hand-aligned to the original languages ----------
USFM_TOK = re.compile(r'\\f .*?\\f\*|\\x .*?\\x\*|\\zaln-s \|([^\\]*)\\\*|(\\zaln-e\\\*)|\\w ([^|\\]*)\|[^\\]*\\w\*'
                      r'|\\(c|v) (\d+)\S*|\\(p|m|pi\d?|nb|q\d?|d|s\d?|ts|ms\d?|mr|cl|b|li\d?|qa|sp|ide|id|h|toc\d|mt\d?|rem|usfm)\b[^\\\n]*|\\[a-z0-9-]*\*?|([^\\]+)', re.S)


def strong_of(x):
    m = re.search(r'([GH])(\d+)', x.split(':')[-1])
    if not m:
        return None
    n = m.group(2)
    if m.group(1) == 'G' and len(n) == 5:
        n = n[:-1]  # UGNT numbers carry a trailing digit (G39720 = G3972)
    return m.group(1), str(int(n))


def ult_verses(folder):
    """{(USFM book, c, v): pack-format text} and paragraph starts from unfoldingWord ULT USFM files."""
    verses, paras = {}, {}
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.usfm') or f[3:6] not in USFM:
            continue
        bid = f[3:6]
        s = open(os.path.join(folder, f), encoding='utf-8').read()
        c = v = 0
        stack, gid, para = [], 0, False
        cur = None  # pieces of the current verse: [text, numbers, alignment group]

        def close():
            if cur is not None:
                verses[(bid, c, v)] = cur

        for m in USFM_TOK.finditer(s):
            attrs, zend, word, cv, num, para_m, text = m.group(1), m.group(2), m.group(3), m.group(4), m.group(5), m.group(6), m.group(7)
            if cv == 'c':
                close(); cur = None
                c, v = int(num), 0
            elif cv == 'v':
                close()
                v, cur = int(num), []
                if para:
                    paras.setdefault((bid, c), []).append(v)
                    para = False
            elif attrs is not None:
                st = strong_of(re.search(r'x-strong="([^"]*)"', attrs).group(1) if 'x-strong' in attrs else '')
                gid += 1
                stack.append((st, gid))
            elif zend:
                if stack:
                    stack.pop()
            elif word is not None:
                if cur is not None:
                    ns = list(dict.fromkeys(st[1] for st, _ in stack if st))
                    cur.append([word, ns, stack[-1][1] if stack else 0])
            elif para_m:
                if para_m in ('p', 'm', 'nb') or para_m.startswith('pi'):
                    para = True
                if cur is not None and cur and para_m.startswith('q'):
                    cur.append([' ', [], 0])
            elif text is not None and cur is not None:
                cur.append([re.sub(r'\s+', ' ', text), [], 0])
        close()
    out = {}
    for key, ps in verses.items():
        # one tagged phrase per alignment group: words of the same group (and the spaces between them) together
        res, k = '', 0
        while k < len(ps):
            text, ns, g = ps[k]
            if ns:
                j, phrase = k + 1, text
                while j < len(ps):
                    if ps[j][1] == ns and ps[j][2] == g:
                        phrase += ps[j][0]; j += 1
                    elif not ps[j][1] and not ps[j][0].strip() and j + 1 < len(ps) and ps[j + 1][1] == ns and ps[j + 1][2] == g:
                        phrase += ' '; j += 1
                    else:
                        break
                res += f'⟨{phrase}¦{"+".join(ns)}⟩'
                k = j
            else:
                res += text
                k += 1
        res = res.replace('{', '').replace('}', '')  # braces mark words supplied in English
        res = re.sub(r'\s+', ' ', res).strip()
        res = re.sub(r'\s+([,.;:?!’”)])', r'\1', res)
        out[key] = res
    return out, paras


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--id', required=True, choices=sorted(VERSIONS))
    a.add_argument('--json', help='Javascripture-format JSON (bibles/<VERSION>.json): ESV, KJV, WEB')
    a.add_argument('--usfx', help='eBible USFX file to use as the master text (WEB)')
    a.add_argument('--text', help='plain text with no Strong\'s: data/tr/<id>.json or a Zefania XML file (ASV, YLT, Darby)')
    a.add_argument('--ref', action='append', default=[], help='tagged pack folder(s) to infer Strong\'s from, most trusted first')
    a.add_argument('--usfm', help='folder of unfoldingWord ULT USFM files')
    a.add_argument('--bsb', default='data/bsb', help='BSB folder (paragraph breaks are taken from it)')
    a.add_argument('--out', required=True)
    a = a.parse_args()
    cfg = VERSIONS[a.id]
    if not (a.json or a.text or a.usfm):
        sys.exit('give --json, --text or --usfm')

    books = [[] for _ in BOOK_IDS]
    if a.json:
        books = list(json.load(open(a.json, encoding='utf-8'))['books'].values())[:66]
        if len(books) != 66:
            sys.exit(f'expected 66 books, found {len(books)}')
    usfx, own_paras = usfx_verses(a.usfx) if a.usfx else (None, None)
    texts = plain_texts(a.text) if a.text else None
    ult = None
    if a.usfm:
        ult, own_paras = ult_verses(a.usfm)
    refs = [{} for _ in a.ref]
    d = os.path.join(a.out, a.id)
    os.makedirs(d, exist_ok=True)
    stats = {'tagged': 0, 'other_testament': 0, 'verses': 0, 'omitted': [], 'trimmed': [], 'titles': 0, 'untagged_verses': 0, 'words': 0, 'tagged_words': 0}
    for bi, (bid, chapters) in enumerate(zip(BOOK_IDS, books)):
        t = 'G' if bi >= 39 else 'H'
        bp = os.path.join(a.bsb, f'{bid}.json')
        bsb = json.load(open(bp, encoding='utf-8')) if os.path.exists(bp) else {}
        rb = [json.load(open(os.path.join(r, f'{bid}.json'), encoding='utf-8'))['chapters'] if os.path.exists(os.path.join(r, f'{bid}.json')) else {} for r in a.ref]
        out = {'fmt': 2, 't': t, 'chapters': {}, 'h': {}, 'p': {}}
        if usfx is not None:
            nch = max([c for (b, c, v) in usfx if b == USFM[bi]], default=0)
        elif texts is not None:
            nch = max([c for (b, c, v) in texts if b == bi], default=0)
        elif ult is not None:
            nch = max([c for (b, c, v) in ult if b == USFM[bi]], default=0)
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
            elif texts is not None:
                nv = max([v for (b, c, v) in texts if b == bi and c == ci], default=0)
                for vi in range(1, nv + 1):
                    clean = tidy(a.id, texts.get((bi, ci, vi), ''))
                    sources = [ref_words((r.get(str(ci)) or [None] * vi)[vi - 1] if vi <= len(r.get(str(ci)) or []) else '') for r in rb]
                    vs.append(tag_clean(clean, sources, stats, infer=True) if clean else '')
                    stats['verses'] += bool(clean)
            elif ult is not None:
                nv = max([v for (b, c, v) in ult if b == USFM[bi] and c == ci], default=0)
                for vi in range(1, nv + 1):
                    v = ult.get((USFM[bi], ci, vi), '')
                    vs.append(v)
                    stats['verses'] += bool(v)
                    stats['tagged'] += v.count('⟨')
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
            key = (USFM[bi], ci)
            p = own_paras.get(key) if own_paras is not None else (bsb.get('p') or {}).get(str(ci))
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
    if stats['words']:
        print(f"  words carrying Strong's numbers: {stats['tagged_words'] / stats['words']:.0%}")


if __name__ == '__main__':
    main()
