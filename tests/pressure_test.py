import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1100,"height":800}, device_scale_factor=2); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-10"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    p.evaluate("(()=>{NotationBible.state.set.layers.commentary='off';NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v")
    p.click("#tbtool"); p.wait_for_timeout(250)
    if p.locator('[data-pick="hl"]').count(): p.click('[data-pick="hl"]'); p.wait_for_timeout(250)
    if p.get_attribute("#tbtool","aria-pressed")!="true": p.click("#tbtool"); p.wait_for_timeout(250)
    print("tool on:", p.get_attribute("#tbtool","aria-pressed"))
    def stroke(idx, pressures, kind='pen'):
        # a drag across one word: the pointer (pen with pressure, or mouse), then the text selection it makes
        p.evaluate("""([idx,pr,kind])=>{const w=document.querySelectorAll('#reader .w')[idx];const r=w.getBoundingClientRect();const x=r.left+2,y=r.top+r.height/2;
          const o={bubbles:true,pointerType:kind,clientX:x,clientY:y,buttons:1,isPrimary:true,pointerId:7};
          w.dispatchEvent(new PointerEvent('pointerdown',{...o,pressure:pr[0]}));
          for(const q of pr.slice(1)) w.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x+5,pressure:q}));
          w.dispatchEvent(new PointerEvent('pointerup',{...o,buttons:0,pressure:0}));
          const rg=document.createRange();rg.selectNodeContents(w);getSelection().removeAllRanges();getSelection().addRange(rg);document.dispatchEvent(new Event('selectionchange'));}""", [idx, pressures, kind])
        p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()"); p.wait_for_timeout(150)
    stroke(3, [.15,.2,.18]); stroke(9, [.9,1,.95])
    anns=p.evaluate("NotationBible.state.ann.filter(a=>a.k==='hl').map(a=>a.p)")
    ok("light Pencil press is faint", anns and anns[0] < .7, anns)
    ok("hard press is full", len(anns)>1 and anns[1] >= .99, anns)
    # finger/mouse: random 0.8-1
    vals=[]
    for i in range(14, 30, 2): stroke(i, [.5, .5], 'mouse')
    vals=p.evaluate("NotationBible.state.ann.filter(a=>a.k==='hl').slice(2).map(a=>a.p)")
    ok("mouse highlights vary between 0.8 and 1", vals and all(.8<=v<=1 for v in vals) and len(set(vals))>2, vals)
    hp=p.evaluate("[...document.querySelectorAll('#reader mark.hl')].slice(0,2).map(m=>[m.style.getPropertyValue('--hp'),getComputedStyle(m).backgroundSize])")
    ok("strength reaches the page", hp[0][0] and '%' not in hp[0][1] or hp[0][0], hp)
    p.evaluate("window.scrollTo(0,0)"); p.keyboard.press("Escape"); p.wait_for_timeout(200)
    p.screenshot(path="/tmp/ic/pressure.png", clip={"x":180,"y":180,"width":760,"height":420})
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
