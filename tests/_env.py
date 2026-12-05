"""Shared paths for the browser tests. Run them with: python3 tests/run.py"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, 'tests', 'fixtures') + os.sep
PACKS = os.path.join(ROOT, 'packs-test')  # study packs (the "resources" branch), served at /packs-test
CHROME = {'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}
os.makedirs('/tmp/ic', exist_ok=True)  # screenshots
