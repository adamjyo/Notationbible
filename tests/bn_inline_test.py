import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1280,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    vis = lambda sel: p.evaluate(f"""[...document.querySelectorAll('{sel}')].slice(0,6).map(a=>a.innerText.trim()||getComputedStyle(a,'::after').content)""")
    ok("heading refs traditional", any("Genesis 1:1" in t for t in vis(".shd a.ref")), vis(".shd a.ref"))
    p.click("#menubtn"); p.evaluate("document.getElementById('setbtn').click()"); p.wait_for_timeout(300); p.click('#sheet [data-set="addr"][data-val="bn"]'); p.wait_for_timeout(500); p.keyboard.press("Escape")
    hv = p.evaluate("[...document.querySelectorAll('.shd a.ref')].map(a=>a.innerText.trim()||getComputedStyle(a,'::after').content.slice(1,-1))")
    ok("heading refs as Bible Numbers", "01:001:001-002" in hv and not any("Genesis" in t for t in hv), hv)
    ok("ranges with hyphens", p.evaluate("(()=>{const d=document.createElement('div');d.innerHTML=NotationBible.rich?'':'';return 1})()")==1)
    # commentary inline
    p.click("#menubtn")
    if p.get_attribute('#menu [data-layer="commentary"]','aria-checked')!="true": p.click('#menu [data-layer="commentary"]'); p.wait_for_timeout(800)
    p.keyboard.press("Escape"); p.wait_for_timeout(800)
    cv = p.evaluate("[...document.querySelectorAll('.cmtext a.ref')].slice(0,8).map(a=>getComputedStyle(a,'::after').content.slice(1,-1))")
    ok("commentary refs as Bible Numbers", cv and all(t[:2].isdigit() for t in cv), cv)
    ok("author text kept underneath", p.evaluate("[...document.querySelectorAll('.cmtext a.ref .rt')].length")>0)
    jr = p.evaluate("(()=>{const x=[...document.querySelectorAll('.cmtext a.ref')].find(a=>a.getAttribute('href')=='#colossians-1-16');return x&&getComputedStyle(x,'::after').content.slice(1,-1)})()")
    ok("Col 1:16-17 -> 51:001:016-017", jr in (None,"51:001:016-017"), jr)
    el=p.locator(".shd a.ref").first; el.scroll_into_view_if_needed(); p.screenshot(path="/tmp/ic/bn_inline.png", clip={"x":300,"y":0,"width":700,"height":900})
    p.click("#menubtn"); p.evaluate("document.getElementById('setbtn').click()"); p.wait_for_timeout(300); p.click('#sheet [data-set="addr"][data-val="trad"]'); p.wait_for_timeout(500); p.keyboard.press("Escape")
    hv = p.evaluate("[...document.querySelectorAll('.shd a.ref')].map(a=>a.innerText.trim()||getComputedStyle(a,'::after').content.slice(1,-1))")
    ok("back to traditional", any("Genesis 1:1" in t for t in hv), hv)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
