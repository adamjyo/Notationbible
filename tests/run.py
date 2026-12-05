#!/usr/bin/env python3
"""Run every browser test against a local copy of the reader.

  python3 tests/run.py            all tests
  python3 tests/run.py bn menu    only bn_test.py and menu_test.py

Needs Playwright (pip install playwright; playwright install chromium) or CHROME=/path/to/chrome.
Tests that need study packs are skipped unless packs-test/ holds the "resources" branch.
"""
import os, sys, glob, subprocess, time, socket
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
PACK_TESTS = {'store', 'spurgeon', 'cm_inline', 'sotn'}

def wait_port(port, t=10):
    end = time.time() + t
    while time.time() < end:
        try: socket.create_connection(('localhost', port), 0.5).close(); return True
        except OSError: time.sleep(0.2)
    return False

def main():
    names = sys.argv[1:] or sorted(os.path.basename(f)[:-8] for f in glob.glob(os.path.join(HERE, '*_test.py')))
    have_packs = os.path.exists(os.path.join(ROOT, 'packs-test', 'packs.json'))
    web = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mock = subprocess.Popen([sys.executable, os.path.join(HERE, 'gt_mock.py')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    bad = []
    try:
        if not (wait_port(8765) and wait_port(8766)): print('could not start the local servers'); return 2
        for n in names:
            if n in PACK_TESTS and not have_packs: print(f'SKIP {n} (no packs-test/)'); continue
            t0 = time.time()
            r = subprocess.run([sys.executable, os.path.join(HERE, n + '_test.py')], cwd=ROOT, capture_output=True, text=True, timeout=600)
            out = r.stdout + r.stderr
            fails = [l for l in out.splitlines() if l.startswith('FAIL')]
            good = r.returncode == 0 and not fails
            print(f"{'ok  ' if good else 'FAIL'} {n} ({time.time()-t0:.0f}s)")
            if not good:
                bad.append(n)
                for l in (fails or out.strip().splitlines()[-6:]): print('     ' + l[:300])
    finally:
        web.terminate(); mock.terminate()
    print(f"\n{len(names)-len(bad)} of {len(names)} test files passed" + (f"; failing: {', '.join(bad)}" if bad else ''))
    return 1 if bad else 0

if __name__ == '__main__':
    sys.exit(main())
