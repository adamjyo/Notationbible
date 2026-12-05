import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
import json
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
packs=[dict(p, url=f"http://localhost:8765/packs-test/{p['id']}") for p in json.load(open(PACKS+'/packs.json'))]
init = "window.NB_CONFIG = Object.assign(window.NB_CONFIG||{}, {packs: %s});" % json.dumps(packs)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1280,"height":900}); ctx.add_init_script(init)
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(700)
    ok("Commentary on shows comments in the text", p.locator("#reader .ib.cm").count()>=5, p.locator("#reader .ib.cm").count())
    p.click("#menubtn"); p.click('[data-layer="commentary"]'); p.wait_for_timeout(400)
    ok("switching it off hides them", p.locator("#reader .ib.cm").count()==0)
    p.click('[data-layer="commentary"]'); p.wait_for_timeout(500)
    ok("switching it back on shows them in full", p.locator("#reader .ib.cm").count()>=5 and p.locator("#reader .ib.cm .long").count()==0 and p.locator("#reader .ib.cm [data-more]").count()==0)
    p.click("#menubtn"); p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .store"); p.click('#sheet [data-get="pulpit"]'); p.wait_for_timeout(1000); p.keyboard.press("Escape")
    c=p.locator("#reader .ib.cm"); ok("a long Pulpit comment shows in full", c.count()>=1 and max(len(t) for t in c.all_inner_texts())>3500, c.count())
    p.screenshot(path="/tmp/ic/cm_inline.png")
    # existing reader with markers is moved over once
    p.evaluate("(()=>{const S=NotationBible.state;S.set.layers.commentary='markers';delete S.set.cmInline;NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    ok("an existing reader on Markers now sees comments in full", p.evaluate("NotationBible.state.set.layers.commentary")=="inline")
    p.evaluate("(()=>{const S=NotationBible.state;S.set.layers.commentary='markers';NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    ok("choosing Markers again afterwards is kept", p.evaluate("NotationBible.state.set.layers.commentary")=="markers")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
