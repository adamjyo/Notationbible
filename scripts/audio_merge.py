#!/usr/bin/env python3
"""Merge out/NNN.json into data/audio/timings.json:  {"item":..,"files":{"001":"bible_001_bsb_64kb.mp3"},"t":{"genesis":{"1":["001",[0,5.1,..]]}}, "dur":{"001":3010.2}}"""
import glob, json
ITEM = 'bereanstandardbible_2607_librivox'
o = {'item': ITEM, 'files': {}, 'dur': {}, 'match': {}, 't': {}}
for f in sorted(glob.glob('out/*.json')):
    d = json.load(open(f)); o['files'][d['n']] = d['file']; o['dur'][d['n']] = d['dur']; o['match'][d['n']] = d['match']
    for k, arr in d['verses'].items():
        b, c = k.split('|'); o['t'].setdefault(b, {})[c] = [d['n'], arr]
json.dump(o, open('data/audio/timings.json', 'w'), separators=(',', ':'))
low = {n: m for n, m in o['match'].items() if m < .85}
print(len(o['files']), 'sections merged; low match:', low or 'none')
