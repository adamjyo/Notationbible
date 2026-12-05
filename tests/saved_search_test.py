import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Highlights & notes: search by words or place, one colour at a time, newest first or Bible order
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()")
    p.evaluate("""(()=>{const ann=[
      {id:'a',g:'A',a:'john.3.16',s:0,e:20,k:'hl',c:'yellow',q:'For God so loved the',t:3},
      {id:'b',g:'B',a:'genesis.1.1',s:0,e:16,k:'hl',c:'green',q:'In the beginning',t:2},
      {id:'c',g:'C',a:'romans.8.1',s:0,e:30,k:'note',n:'No condemnation, ever.',c:'blue',q:'Therefore, there is now no',t:1}];
      localStorage.setItem('notationbible:v1',JSON.stringify({ann}))})()""")
    p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.evaluate("document.getElementById('savedbtn').click()"); p.wait_for_selector("[data-svq]")
    items=lambda: p.evaluate("[...document.querySelectorAll('#svlist li:not(.svhead) b')].map(b=>b.textContent)")
    ok("all three listed, newest first", [x.split(' ·')[0] for x in items()]==["John 3:16","Genesis 1:1","Romans 8:1"], items())
    p.fill("[data-svq]","condemnation"); p.wait_for_timeout(300)
    ok("search finds a note by its words", len(items())==1 and "Romans" in items()[0], items())
    ok("the search box keeps its focus", p.evaluate("document.activeElement.matches('[data-svq]')"))
    ok("the searched words stand out", p.locator("#svlist u").count()>=1)
    p.fill("[data-svq]","genesis"); p.wait_for_timeout(300)
    ok("search finds by place", len(items())==1 and "Genesis" in items()[0], items())
    p.fill("[data-svq]","zzzz"); p.wait_for_timeout(300)
    ok("nothing found says so", "Nothing found" in p.inner_text("#svlist"))
    p.fill("[data-svq]",""); p.wait_for_timeout(300)
    p.click('[data-svc="green"]'); p.wait_for_timeout(200)
    ok("one colour at a time", len(items())==1 and "Genesis" in items()[0], items())
    p.click('[data-svc=""]'); p.wait_for_timeout(200)
    p.click('[data-saved="notes"]'); p.wait_for_timeout(200)
    ok("notes only", len(items())==1 and "Note" in items()[0], items())
    p.click('[data-saved="all"]'); p.select_option("[data-svsort]","bible"); p.wait_for_timeout(300)
    ok("Bible order", [x.split(' ·')[0] for x in items()]==["Genesis 1:1","John 3:16","Romans 8:1"], items())
    ok("with book headings", p.evaluate("[...document.querySelectorAll('#svlist .svhead')].map(h=>h.textContent)")==["Genesis","John","Romans"])
    p.screenshot(path="/tmp/ic/saved_search.png")
    p.locator("#svlist li:not(.svhead) button").first.click(); p.wait_for_timeout(600)
    ok("tapping one goes there", "genesis-1" in p.evaluate("location.hash"), p.evaluate("location.hash"))
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
