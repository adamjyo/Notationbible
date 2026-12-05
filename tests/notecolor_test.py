import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x)
W=lambda js: "(arg) => { with (NotationBible) { var S = state; return (" + js + ") } }"
def ev(p, js): return p.evaluate(W(js))
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1280,"height":900})
    p.goto("http://localhost:8765/#genesis-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    # legacy: orange highlight + note saved with ink colour, no hg
    ev(p,"(S.set.layers.studies='off', S.ann.push({id:'h1',g:'H',a:'genesis.1.3',s:0,e:20,k:'hl',c:'orange',t:1},{id:'n1',g:'N',a:'genesis.1.3',s:0,e:20,k:'note',c:'black',n:'donde esta la biblioteca',t:2}), save())")
    p.reload(); p.wait_for_selector(".mynote"); p.wait_for_timeout(300)
    bg=p.evaluate("getComputedStyle(document.querySelector('.mynote')).backgroundColor")
    orange=p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--sw-orange')")
    ok("legacy black note over orange highlight shows orange", ev(p,"noteColor({g:'N'})")=='orange' and 'oklab' in bg or 'rgb' in bg, bg+" "+orange)
    ok("helper says orange", ev(p,"noteColor({g:'N'})")=='orange')
    ok("box style uses orange", 'sw-orange' in p.get_attribute(".mynote","style"))
    ok("no note icon beside the box", p.locator("#reader .v .sticky").count()==0); ok("box uses orange", "sw-orange" in (p.locator(".ib.mynote").first.get_attribute("style") or ""))
    # lone note with ink colour falls back to yellow
    ev(p,"(S.ann.push({id:'n2',g:'M',a:'genesis.1.5',s:0,e:5,k:'note',c:'red',n:'x',t:3}), save())")
    ok("lone ink note falls back to yellow", ev(p,"noteColor({g:'M'})")=='yellow')
    p.screenshot(path="/tmp/ic/notecolor.png", clip={"x":250,"y":150,"width":800,"height":400})
    br.close()
print(sum(res),"/",len(res))
