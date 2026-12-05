import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Offline reading: the service worker keeps the app and the whole Bible text; it opens and reads with no connection.
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1100,"height":850})
    ctx.add_init_script("window.NB_CONFIG={sw:'/sw.js?v=test1&base=%2F&page=%2F',swScope:'/'}")
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.wait_for_selector(".v")
    p.wait_for_function("navigator.serviceWorker.controller || false", timeout=15000)
    ok("the offline helper is running", p.evaluate("!!navigator.serviceWorker.controller"))
    p.wait_for_function("""(async()=>{const c=await caches.open('nb-data');const k=await c.keys();return k.filter(r=>r.url.includes('/data/bsb/')).length>=66})()""", timeout=60000, polling=1000)
    ok("the whole Bible text is saved on the device", True)
    p.click("#menubtn"); p.wait_for_timeout(200); p.evaluate("document.querySelector('#setbtn').click()"); p.wait_for_timeout(1500)
    ready=True
    try: p.wait_for_function("(document.getElementById('offst')?.textContent||'').startsWith('Ready')", timeout=15000)
    except Exception: ready=False
    ok("settings say offline reading is ready", ready, p.evaluate("document.getElementById('offst')?.textContent"))
    p.keyboard.press("Escape")
    # go offline: reload and read a book never opened online
    ctx.set_offline(True)
    p.reload(); p.wait_for_selector(".v", timeout=15000)
    ok("with no connection the reader still opens", "In the beginning was the Word" in p.inner_text("#reader"))
    p.evaluate("location.hash='#romans-8'"); p.wait_for_function("document.querySelector('#reader')?.innerText.includes('no condemnation')", timeout=10000)
    ok("and any book of the Bible reads", True)
    ctx.set_offline(False)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
