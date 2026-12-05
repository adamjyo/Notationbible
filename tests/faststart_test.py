import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Faster start: the 4 MB lexicons don't hold up the first chapter, and Strong's still works when tapped
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    seen=[]; p.on("request", lambda r: seen.append(r.url))
    # hold the lexicons back for 3 seconds: the chapter must show without them
    def slow(route): import time; time.sleep(3); route.continue_()
    p.route("**/data/lexicon/**", slow)
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); seen.clear(); p.reload()
    p.wait_for_selector(".v", timeout=2500)
    ok("the chapter shows before the lexicons arrive", True)
    p.unroute("**/data/lexicon/**"); p.wait_for_timeout(4000)
    ok("the lexicons load soon after, in the background", any('lexicon/greek' in u for u in seen))
    p.locator("#reader .w.tag").first.click(); p.wait_for_timeout(200)
    p.evaluate("(()=>{const w=document.querySelector('#reader .w.tag');w.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,clientX:5,clientY:5}))})()"); p.wait_for_timeout(900)
    ok("Strong's still opens from a word", p.locator("#sheet").is_visible() and p.locator("#sheettitle").inner_text().startswith(("G","H")), p.locator("#sheettitle").inner_text() if p.locator("#sheet").is_visible() else "no panel")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
