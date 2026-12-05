import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x)
W=lambda js: "(arg) => { with (NotationBible) { var S = state; return (" + js + ") } }"
def ev(p, js, arg=None): return p.evaluate(W(js), arg)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1280,"height":900})
    p.goto("http://localhost:8765/#genesis-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    ev(p, """(() => { S.set.layers.studies='off'; S.ann.push({id:'n1',g:'G1',a:'genesis.1.1',s:28,e:28,k:'note',n:'Creation begins.',c:'black',q:'q',t:1},
      {id:'h1',g:'H1',a:'genesis.1.1',s:0,e:16,k:'hl',c:'yellow',q:'q',t:1},{id:'h2',g:'H2',a:'genesis.1.1',s:7,e:16,k:'hl',c:'green',q:'q',t:1}); save(); })()""")
    p.reload(); p.wait_for_selector(".mynote"); p.wait_for_timeout(500)
    ok("no 'Edit note' link", p.locator(".mynote .lnk").count()==0)
    pen=p.locator(".mynote .npen"); ok("pencil sits inline at the end of the note text", pen.count()==1 and p.evaluate("document.querySelector('.mynote .npen').parentElement.tagName")=="P")
    p.locator('#reader [data-anchor="genesis.1.1"]').scroll_into_view_if_needed()
    p.locator('#reader [data-anchor="genesis.1.1"]').screenshot(path="/tmp/ic/pencil.png") if False else p.screenshot(path="/tmp/ic/pencil.png", clip={"x":300,"y":230,"width":680,"height":200})
    pen.click(); ed=p.wait_for_selector("#ntext, .mynote .ntin, .mynote textarea"); ok("pencil opens the note for editing", ed.input_value()=="Creation begins.", ed.input_value()); p.keyboard.press("Escape"); p.wait_for_timeout(200)
    if p.locator("#sheetclose").is_visible(): p.click("#sheetclose")
    def rub(idx):
        p.evaluate("""(idx)=>{const w=document.querySelectorAll('#reader [data-anchor="genesis.1.1"] .w')[idx];const rg=document.createRange();rg.selectNodeContents(w);getSelection().removeAllRanges();getSelection().addRange(rg);document.dispatchEvent(new Event('selectionchange'));}""", idx)
        p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()"); p.wait_for_timeout(200)
    # eraser, one colour: yellow only
    p.mouse.move(640,880); p.wait_for_timeout(100)
    if p.evaluate("document.getElementById('toolbar').classList.contains('collapsed')"): p.click("#tbfab")
    p.click('#tbtool'); p.click('[data-pick="eraser"]'); p.click("#tbcolor")
    ok("eraser colours offer 'All colours'", p.locator("#tbpane .swc.all").is_visible())
    p.click('#tbpane .swc[data-c="yellow"]')
    ok("toolbar still holds the eraser after picking its colour", p.inner_text("#tbtool").strip()=="Eraser" and p.get_attribute('#tbtool','aria-pressed')=="true")
    rub(0)
    left=ev(p,"S.ann.map(a=>[a.c,a.k,a.s,a.e])")
    word=(0,16)
    ok("yellow eraser removes yellow only", not any(c=='yellow' and s<word[1] and e>word[0] for c,k,s,e in left) and any(c=='green' and s==7 and e==16 for c,k,s,e in left) and any(k=='note' for c,k,s,e in left), left)
    # all colours: rubbing over the sticky deletes the note, Undo brings it back
    p.click("#tbcolor"); p.click('#tbpane .swc.all')
    rub(2)
    ok("all-colour eraser deletes the note it touches", 'black:note' not in ev(p,"S.ann.map(a=>a.c+':'+a.k)"), p.inner_text("#toast"))
    p.click("#toast button"); p.wait_for_timeout(400)
    ok("Undo restores the note", 'black:note' in ev(p,"S.ann.map(a=>a.c+':'+a.k)") and p.locator(".mynote").count()==1)
    p.reload(); p.wait_for_selector(".mynote"); ok("restored note is saved", p.locator(".mynote").count()==1)
    br.close()
print(f"{sum(res)}/{len(res)} passed")
