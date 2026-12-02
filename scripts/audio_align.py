#!/usr/bin/env python3
"""Find where every verse starts in one LibriVox BSB section: transcribe it with faster-whisper (word times),
then line the transcript up with the app's own BSB text.   usage: audio_align.py 088  ->  out/088.json"""
import difflib, json, os, re, subprocess, sys
N = sys.argv[1]
sec = next(s for s in json.load(open('data/audio/sections.json')) if s['n'] == N)
ITEM = 'bereanstandardbible_2607_librivox'
os.makedirs('work', exist_ok=True); os.makedirs('out', exist_ok=True)
mp3 = f"work/{sec['file']}"
if not os.path.exists(mp3):
    subprocess.check_call(['curl', '-sSL', '--retry', '5', '-o', mp3, f"https://archive.org/download/{ITEM}/{sec['file']}"])
def norm(s): return re.sub(r"[^a-z0-9 ]", '', s.lower().replace("'", '').replace('’', '').replace('-', ' ').replace('—', ' ')).split()
def plain(v): return re.sub(r'⟨([^¦⟩]*)¦[^⟩]*⟩', r'\1', v)
exp, tag = [], []          # expected words, and (book, chapter, verse) of each
shape = []                 # (book, chapter, verse count)
for b, c1, c2 in sec['parts']:
    d = json.load(open(f'data/bsb/{b}.json'))['chapters']
    for c in range(c1, c2 + 1):
        vs = d[str(c)]; shape.append((b, c, len(vs)))
        for i, v in enumerate(vs):
            for w in norm(plain(v)): exp.append(w); tag.append((b, c, i + 1))
from faster_whisper import WhisperModel
model = WhisperModel('base.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 2)
import numpy as np
pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
audio = np.frombuffer(pcm, dtype=np.float32)
segs, info = model.transcribe(audio, language='en', word_timestamps=True, beam_size=1, vad_filter=False, condition_on_previous_text=False)
tw, tt = [], []
for s in segs:
    for w in s.words or []:
        for x in norm(w.word): tw.append(x); tt.append(w.start)
print(N, 'audio', round(info.duration), 's; transcript', len(tw), 'words; expected', len(exp), flush=True)
sm = difflib.SequenceMatcher(None, exp, tw, autojunk=False)
at = [None] * len(exp)
for a, b, n in sm.get_matching_blocks():
    for k in range(n): at[a + k] = tt[b + k]
matched = sum(x is not None for x in at) / max(1, len(exp))
# verse start = time of its first matched word (stepped back by the words before it), else interpolate
first = {}
for i, tg in enumerate(tag): first.setdefault(tg, i)
starts = {}
for tg, i0 in first.items():
    j = i0
    while j < len(exp) and tag[j] == tg and at[j] is None: j += 1
    if j < len(exp) and tag[j] == tg: starts[tg] = max(0.0, at[j] - 0.3 * (j - i0))
order = [(b, c, v) for b, c, n in shape for v in range(1, n + 1)]
known = [(k, starts[k]) for k in order if k in starts]
res = {}
for idx, k in enumerate(order):
    if k in starts: t = starts[k]
    else:
        p = max((i for i, (kk, _) in enumerate(known) if order.index(kk) < idx), default=None)
        q = next((i for i, (kk, _) in enumerate(known) if order.index(kk) > idx), None)
        if p is not None and q is not None:
            ip, iq = order.index(known[p][0]), order.index(known[q][0]); t = known[p][1] + (known[q][1] - known[p][1]) * (idx - ip) / (iq - ip)
        elif p is not None: t = known[p][1] + 3 * (idx - order.index(known[p][0]))
        else: t = 0.0
    res.setdefault(f'{k[0]}|{k[1]}', []).append(round(max(t, 0), 1))
# enforce order
for k, arr in res.items():
    for i in range(1, len(arr)):
        if arr[i] < arr[i - 1]: arr[i] = arr[i - 1]
json.dump({'n': N, 'file': sec['file'], 'dur': round(info.duration, 1), 'match': round(matched, 3), 'verses': res}, open(f'out/{N}.json', 'w'))
print(N, 'matched', round(matched * 100), '%')
