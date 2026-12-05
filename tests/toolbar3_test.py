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
    for name,vp,mob in [("desk",{"width":1280,"height":860},False),("phone",{"width":390,"height":844},True)]:
        p=br.new_context(viewport=vp,is_mobile=mob,has_touch=mob).new_page()
        p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(400)
        tb=p.locator("#toolbar"); sizes={}
        def shot(tag):
            bb=tb.bounding_box(); sizes[tag]=(round(bb["width"]),round(bb["height"]))
            p.screenshot(path=f"/tmp/ic/tb3_{name}_{tag}.png", clip={"x":max(0,bb["x"]-30),"y":bb["y"]-30,"width":min(vp["width"],bb["width"]+60),"height":bb["height"]+60})
        shot("main")
        ok(f"{name}: three buttons", tb.locator("#tbpane > button").count()==3)
        p.click("#tbtool"); shot("tools"); ok(f"{name}: Tool shows pen, highlighter, eraser", [x.strip() for x in tb.locator("#tbpane button").all_inner_texts()]==["Select","Pen","Highlighter","Eraser"])
        p.click('[data-pick="pen"]'); ok(f"{name}: back to three buttons with Pen in hand", p.inner_text("#tbtool").strip()=="Pen" and p.get_attribute("#tbtool","aria-pressed")=="true")
        p.click("#tbcolor"); shot("colors"); ok(f"{name}: colour bar shows 9 colours", tb.locator(".swc").count()==9)
        p.click('.swc[data-c="red"]'); ok(f"{name}: pen is red", ev(p,"S.set.toolColor.pen")=="red" and "Red" in p.inner_text("#tbcolor"))
        ok(f"{name}: pen in hand for drawing", p.get_attribute("#tbtool","aria-pressed")=="true")
        p.click("#tbtool"); p.click('[data-pick="hl"]'); ok(f"{name}: highlighter kept its own colour (yellow)", "Yellow" in p.inner_text("#tbcolor"))
        p.click("#tbtool"); p.click('[data-pick="eraser"]'); p.click("#tbcolor"); ok(f"{name}: eraser colours include All", tb.locator(".swc.all").count()==1 and tb.locator(".swc").count()==10); shot("eraser")
        p.click('.swc.all')
        p.click("#tbtool"); p.click('[data-pick="hl"]')
        ok(f"{name}: NoteTree button present", p.locator("#tbtree").count()==1)

        p.click("#tbtool"); p.mouse.click(10, 300); ok(f"{name}: tapping elsewhere returns to the three buttons", tb.locator("#tbtool").count()==1)
        ok(f"{name}: same size in every state", len(set(sizes.values()))==1, sizes)
        p.click("#tbtool"); p.click('[data-pick="pen"]'); p.wait_for_timeout(4600)
        bb=p.locator("#tbfab").bounding_box(); p.screenshot(path=f"/tmp/ic/tb3_{name}_fab.png", clip={"x":bb["x"]-20,"y":bb["y"]-20,"width":bb["width"]+40,"height":bb["height"]+40})
        ok(f"{name}: tucked away shows the pen over a red line", p.evaluate("getComputedStyle(document.querySelector('#tbfab .fabline')).backgroundColor").startswith("rgb(224, 49, 49"))
    br.close()
print(f"{sum(res)}/{len(res)} passed")
