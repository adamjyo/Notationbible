import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x)
W=lambda js: "(arg) => { with (NotationBible) { var S = state; return (" + js + ") } }"
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    for name, il in [("plain", "off"), ("interlinear", "inline")]:
        ctx=br.new_context(viewport={"width":1280,"height":900}, permissions=["clipboard-read","clipboard-write"]); p=ctx.new_page()
        p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
        p.evaluate(W(f"(S.set.layers.studies='off', S.set.layers.interlinear='{il}', S.set.layers.footnotes='markers', save())")); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
        p.click("#tbtool"); p.click('[data-pick="select"]')
        # drag-select across verses 1 and 2
        p.evaluate("""()=>{const a=document.querySelector('#reader [data-anchor="john.1.1"]'), b=document.querySelector('#reader [data-anchor="john.1.2"]');const r=document.createRange();r.setStart(a,0);r.setEnd(b,b.childNodes.length);getSelection().removeAllRanges();getSelection().addRange(r)}""")
        p.wait_for_timeout(500)
        ok(f"{name}: Copy button pops up by the selection", p.locator(".copypop").is_visible())
        ok(f"{name}: no note or highlight bar", p.locator("#markbar").is_hidden() and p.locator(".notepop").count()==0)
        if name=="plain": p.screenshot(path="/tmp/ic/copypop.png", clip={"x":300,"y":150,"width":700,"height":260})
        p.click(".copypop"); p.wait_for_timeout(300)
        txt=p.evaluate("navigator.clipboard.readText()")
        ok(f"{name}: copied text and reference", txt.startswith("“In the beginning was the Word") and txt.rstrip().endswith("— John 1:1–2 (BSB)"), repr(txt[:60]+' … '+txt[-30:]))
        ok(f"{name}: no verse numbers, markers or Greek in the copy", not any(ch in txt for ch in "ἐΛόγος") and "1In" not in txt and "2He" not in txt)
        ok(f"{name}: button goes away after copying", p.locator(".copypop").is_hidden())
        ctx.close()
    br.close()
print(f"{sum(res)}/{len(res)} passed")
