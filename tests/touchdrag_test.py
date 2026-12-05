import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x)
W=lambda js: "(arg) => { with (NotationBible) { var S = state; return (" + js + ") } }"
def drag(cdp, pts, step_ms=16):
    cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":pts[0][0],"y":pts[0][1]}]})
    for x,y in pts[1:]:
        cdp.send("Input.dispatchTouchEvent", {"type":"touchMove","touchPoints":[{"x":x,"y":y}]})
    cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]})
def line(a,b,n=14): return [(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n) for i in range(n+1)]
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True); p=ctx.new_page(); cdp=ctx.new_cdp_session(p)
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    p.evaluate(W("(S.set.layers.studies='off', save())")); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    ws=p.locator('#reader [data-anchor="john.3.16"] .w'); ws.first.scroll_into_view_if_needed(); p.wait_for_timeout(300)
    a=ws.nth(0).bounding_box(); b=ws.nth(3).bounding_box()
    start=(a["x"]+3, a["y"]+a["height"]/2); stop=(b["x"]+b["width"]-3, b["y"]+b["height"]/2)
    # 1. no tool: sideways drag selects whole words and shows the selection bar
    drag(cdp, line(start, stop)); p.wait_for_timeout(500)
    sel=p.evaluate("getSelection().toString()"); ok("sideways drag selects the words", len(sel.split())>=3 and sel.startswith("For"), repr(sel))
    ok("toolbar says what is selected", "selected" in p.inner_text("#toolhint") and p.locator("#markbar").is_hidden())
    p.evaluate("getSelection().removeAllRanges()"); p.wait_for_timeout(300)
    # 2. up-and-down drag scrolls and selects nothing
    y0=p.evaluate("scrollY"); drag(cdp, line((200,600),(205,250))); p.wait_for_timeout(600)
    ok("up-and-down drag scrolls, no selection", p.evaluate("scrollY")!=y0 and p.evaluate("getSelection().isCollapsed"), (y0, p.evaluate("scrollY")))
    # 3. highlighter in hand: sideways drag highlights
    p.click("#tbtool"); p.click('[data-pick="hl"]'); ws.first.scroll_into_view_if_needed(); p.wait_for_timeout(300)
    a=ws.nth(0).bounding_box(); b=ws.nth(3).bounding_box()
    drag(cdp, line((a["x"]+3, a["y"]+a["height"]/2),(b["x"]+b["width"]-3, b["y"]+b["height"]/2))); p.wait_for_timeout(900)
    ok("with the highlighter, sideways drag highlights", p.evaluate(W("S.ann.filter(a=>a.k==='hl' && a.a==='john.3.16').length"))>=1)
    ok("and a note box opens in the text", p.locator(".ib.mynote.isnew").count()==1 and p.locator(".notepop").count()==0)
    p.screenshot(path="/tmp/ic/touchdrag.png")
    br.close()
print(f"{sum(res)}/{len(res)} passed")
