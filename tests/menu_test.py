import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1280,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.evaluate("localStorage.setItem('x','1')"); p.reload(); p.wait_for_selector(".v")
    p.evaluate("(()=>{const s=NotationBible.state;s.set.library=[...(s.set.library||[]),'spurgeon-morning-evening','faiths-checkbook'];NotationBible.save()})()")
    p.reload(); p.wait_for_selector(".v"); p.click("#menubtn"); p.wait_for_timeout(300)
    labs=p.evaluate("[...document.querySelectorAll('#menu .mi .lab, #menu h4')].map(e=>e.textContent.trim())")
    print(labs)
    want=["Tools","Read for me","Load Resources","Highlights & notes","Show","Interlinear","Footnotes","Cross refs","Commentary"]
    ok("order and labels", all(w in labs for w in want) and labs.index("Read for me")<labs.index("Load Resources"))
    p.select_option("#menu [data-stsel]","*"); p.wait_for_timeout(300); ok("studies sheet title", p.inner_text("#sheettitle")=="Studies")
    p.keyboard.press("Escape"); p.click("#menubtn"); p.click("#storebtn"); p.wait_for_timeout(400); ok("Load Resources opens", p.locator("#sheet .store, #sheet .sitem").count()>0)
    p.screenshot(path="/tmp/ic/menu.png")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
