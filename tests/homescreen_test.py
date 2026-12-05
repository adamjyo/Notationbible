import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Opened from the home screen, the reader fills the screen like an app (no browser bar), clear of the notch.
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":390,"height":844}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    m=p.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
    ok("the app manifest asks for full screen", m.get("display")=="standalone" and m.get("start_url") and m.get("scope"), m)
    meta=lambda n: p.evaluate(f"document.querySelector('meta[name=\"{n}\"]')?.content")
    ok("iPhone and iPad open it as an app", meta("apple-mobile-web-app-capable")=="yes" and meta("apple-mobile-web-app-status-bar-style")=="black-translucent")
    ok("the page can reach under the notch", "viewport-fit=cover" in meta("viewport"))
    css=open(os.path.join(ROOT,'styles.css')).read()
    ok("the top bar and panels keep clear of the notch", ".bar{" in css and "safe-area-inset-top" in css.split(".bar{")[1].split("}")[0] and "safe-area-inset-top" in css.split(".sheethead{")[1].split("}")[0])
    ok("the status bar matches dark mode", meta("theme-color")=="#141414")
    p.evaluate("(()=>{NotationBible.state.set.theme='light';NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v")
    ok("and light mode", meta("theme-color")=="#ffffff")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
