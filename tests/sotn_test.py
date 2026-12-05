import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
import json
from playwright.sync_api import sync_playwright
meta=json.load(open(PACKS+'/sil-otn/meta.json'))
meta['url']='http://localhost:8765/packs-test/sil-otn'
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1100,"height":900}); ctx.add_init_script("window.NB_CONFIG={packs:[%s]}" % json.dumps(meta))
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_timeout(800)
    ok("listed in Load Resources", "SIL Open Translator" in p.inner_text("#sheet"))
    p.locator('#sheet .sitem', has_text="SIL Open Translator").locator('button').first.click(); p.wait_for_timeout(800)
    ok("added to the library", 'sil-otn' in p.evaluate("NotationBible.state.set.library"), p.evaluate("NotationBible.state.set.library"))
    p.keyboard.press("Escape"); p.wait_for_timeout(300)
    p.evaluate("(()=>{const S=NotationBible.state;S.set.cmActive='sil-otn';S.set.layers.commentary='inline';NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(1500)
    txt=p.inner_text("#reader")
    ok("notes show inline under John 1", "In the beginning was the Word" in txt and "Here are other ways to translate" in txt, txt[:200])
    ok("section intro once", txt.count("Section 1:1–18")==1, txt.count("Section 1:1–18"))
    ok("bold labels rendered", p.locator("#reader .ib.cm strong").count()>10)
    p.locator("#reader .ib.cm").first.scroll_into_view_if_needed(); p.screenshot(path="/tmp/ic/sotn.png")
    p.evaluate("location.hash='#genesis-1'"); p.wait_for_timeout(1200)
    ok("a book it doesn't cover just has no notes", "In the beginning God created" in p.inner_text("#reader") and not errs, errs)
    p.click("#menubtn"); p.click("#setbtn"); p.click("#credits summary"); p.wait_for_timeout(300)
    ok("credited", "Open Translator" in p.inner_text("#credits") and "Bible Aquifer" in p.inner_text("#credits"))
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
