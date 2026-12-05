import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    a=p.evaluate("[...document.querySelectorAll('#reader [data-anchor]')].map(e=>e.dataset.anchor).filter(a=>!a.startsWith('fn'))[0]")
    p.evaluate("(a)=>{const S=NotationBible.state;S.set.layers.notes='markers';S.set.layers.commentary='off';S.ann.push({id:'n1',g:'gn',a,s:4,e:28,k:'note',n:'My note about Nicodemus coming at night.',c:'green',tr:'bsb',t:Date.now()});NotationBible.save()}", a)
    p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(500)
    ok("old Markers setting moves notes into the text", p.locator("#reader .ib.mynote").count()==1 and "Nicodemus coming" in p.inner_text("#reader .ib.mynote"))
    p.click("#menubtn"); p.wait_for_timeout(200)
    ok("menu switch is on", p.get_attribute('#menu [data-layer="notes"]','aria-checked')=='true')
    p.click('#menu [data-layer="notes"]'); p.wait_for_timeout(300); ok("off hides them", p.locator("#reader .ib.mynote").count()==0)
    p.click('#menu [data-layer="notes"]'); p.wait_for_timeout(300); ok("on again puts them back in the text", p.locator("#reader .ib.mynote").count()==1)
    p.keyboard.press("Escape"); p.wait_for_timeout(200)
    p.locator("#reader .ib.mynote").scroll_into_view_if_needed(); p.evaluate("window.scrollBy(0,-150)"); p.screenshot(path="/tmp/ic/note_inline.png")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
