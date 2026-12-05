import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
import math
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x)
W=lambda js: "(arg) => { with (NotationBible) { var S = state; return (" + js + ") } }"
def ev(p, js): return p.evaluate(W(js))
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1280,"height":900})
    p.goto("http://localhost:8765/#genesis-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    ev(p,"(S.set.layers.studies='off', save())"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(400)
    p.click("#tbtool"); p.click('[data-pick="pen"]'); p.click("#tbcolor"); p.click('.swc[data-c="red"]')
    w=p.locator('#reader [data-anchor="genesis.1.1"] .w').nth(1); b=w.bounding_box()   # "God"
    cx,cy=b["x"]+b["width"]/2, b["y"]+b["height"]/2; rx,ry=b["width"]/2+10, b["height"]/2+8
    p.mouse.move(cx+rx, cy); p.mouse.down()
    for i in range(1,41): t=i/40*2*math.pi*1.05; p.mouse.move(cx+rx*math.cos(t), cy+ry*math.sin(t))
    p.mouse.up(); p.wait_for_timeout(300)
    ink=ev(p,"S.ann.filter(a=>a.k==='ink')"); ok("circling a word saves a red stroke", len(ink)==1 and ink[0]["c"]=="red")
    ok("stroke is tied to that word", ink and ink[0]["a"]=="genesis.1.1", ink and (ink[0]["a"], ink[0]["s"]))
    ok("no text selected and no panel opened", p.evaluate("getSelection().isCollapsed") and p.locator("#sheet").is_hidden())
    ok("no underline mark made", ev(p,"S.ann.filter(a=>a.k==='pen').length")==0)
    # a scribble in the margin
    m=p.locator('#reader [data-anchor="genesis.1.2"]').bounding_box()
    p.mouse.move(m["x"]+m["width"]-60, m["y"]+10); p.mouse.down()
    for i in range(30): p.mouse.move(m["x"]+m["width"]-60+ (i%2)*30, m["y"]+10+i*1.5)
    p.mouse.up(); p.wait_for_timeout(300)
    ok("scribble saved too", ev(p,"S.ann.filter(a=>a.k==='ink').length")==2)
    p.screenshot(path="/tmp/ic/pen_draw.png", clip={"x":300,"y":160,"width":700,"height":260})
    # stays around its word when the text gets bigger
    def centre_offset():
        g=p.evaluate("""()=>{const pth=document.querySelector('#pageink path');const r=pth.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}""")
        wb=p.locator('#reader [data-anchor="genesis.1.1"] .w').nth(1).bounding_box(); return (g[0]-(wb["x"]+wb["width"]/2), g[1]-(wb["y"]+wb["height"]/2), wb["width"])
    before=centre_offset()
    ev(p,"(S.set.size=26, save())"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    after=centre_offset()
    ok("circle stays around its word at a bigger text size", abs(after[0])<after[2]*0.6 and abs(after[1])<20, (before, after))
    p.screenshot(path="/tmp/ic/pen_big.png", clip={"x":300,"y":160,"width":700,"height":260})
    # eraser rubs a stroke out
    ev(p,"(S.set.size=19, save())"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(500)
    p.click("#tbtool"); p.click('[data-pick="eraser"]')
    g=p.evaluate("""()=>{const pth=document.querySelectorAll('#pageink path')[0];const r=pth.getBoundingClientRect();return [r.left,r.top+r.height/2,r.width]}""")
    p.mouse.move(g[0]-5,g[1]); p.mouse.down(); p.mouse.move(g[0]+g[2]/2,g[1], steps=8); p.mouse.up(); p.wait_for_timeout(300)
    ok("eraser rubs out the stroke it crosses", ev(p,"S.ann.filter(a=>a.k==='ink').length")==1)
    p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(400)
    ok("drawings are kept after reopening", ev(p,"S.ann.filter(a=>a.k==='ink').length")==1 and p.locator("#pageink path").count()==1)
    br.close()
    # phone: one finger draws, two fingers scroll
    m=pw.chromium.launch(**CHROME); ctx=m.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True); q=ctx.new_page(); cdp=ctx.new_cdp_session(q)
    q.goto("http://localhost:8765/#genesis-1"); q.evaluate("localStorage.clear()"); q.reload(); q.wait_for_selector(".v")
    q.evaluate(W("(S.set.layers.studies='off', S.set.lastTool='pen', save())")); q.reload(); q.wait_for_selector(".v"); q.wait_for_timeout(300)
    q.click("#tbtool"); q.click('[data-pick="pen"]')
    pts=[(120+i*8, 420+ (i%3)*4) for i in range(15)]
    cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":pts[0][0],"y":pts[0][1]}]})
    for x,y in pts[1:]: cdp.send("Input.dispatchTouchEvent", {"type":"touchMove","touchPoints":[{"x":x,"y":y}]})
    cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]}); q.wait_for_timeout(300)
    ok("phone: one finger draws", q.evaluate(W("S.ann.filter(a=>a.k==='ink').length"))==1)
    y0=q.evaluate("scrollY")
    cdp.send("Input.dispatchTouchEvent", {"type":"touchStart","touchPoints":[{"x":150,"y":600,"id":1},{"x":250,"y":600,"id":2}]})
    for i in range(1,12): cdp.send("Input.dispatchTouchEvent", {"type":"touchMove","touchPoints":[{"x":150,"y":600-i*25,"id":1},{"x":250,"y":600-i*25,"id":2}]})
    cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd","touchPoints":[]}); q.wait_for_timeout(300)
    ok("phone: two fingers scroll and don't draw", q.evaluate("scrollY")>y0 and q.evaluate(W("S.ann.filter(a=>a.k==='ink').length"))==1, (y0, q.evaluate("scrollY")))
    m.close()
print(f"{sum(res)}/{len(res)} passed")
