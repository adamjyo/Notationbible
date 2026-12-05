import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Easier to see: larger text, high contrast, bigger buttons; every control has a spoken name
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
NONAME="""()=>[...document.querySelectorAll('button,[role=button],a[href],input,select,textarea')].filter(e=>e.offsetParent!==null).filter(e=>!((e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent||'').trim()||(e.labels&&e.labels[0]?.textContent.trim())||e.getAttribute('placeholder'))).map(e=>e.outerHTML.slice(0,100))"""
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v")
    ok("page controls all have names", p.evaluate(NONAME)==[], p.evaluate(NONAME))
    p.click("#menubtn"); p.wait_for_timeout(200); ok("menu controls all have names", p.evaluate(NONAME)==[], p.evaluate(NONAME))
    p.evaluate("document.getElementById('setbtn').click()"); p.wait_for_timeout(400)
    ok("settings controls all have names", p.evaluate(NONAME)==[], p.evaluate(NONAME))
    ok("text size goes up to 40", p.get_attribute("#sz","max")=="40")
    p.click('#sheet [data-set="contrast"][data-val="true"]'); p.wait_for_timeout(300)
    ok("High contrast turns on", p.evaluate("document.documentElement.classList.contains('hc')"))
    ok("text is pure white on black", p.evaluate("getComputedStyle(document.body).color")=="rgb(255, 255, 255)" and p.evaluate("getComputedStyle(document.body).backgroundColor")=="rgb(0, 0, 0)", p.evaluate("getComputedStyle(document.body).color"))
    ok("settings stay where you were", p.evaluate("document.getElementById('sheetbody').scrollTop")>0 or p.locator('#sheet [data-set="big"]').is_visible())
    p.click('#sheet [data-set="big"][data-val="true"]'); p.wait_for_timeout(300)
    ok("Bigger buttons turns on", p.evaluate("document.documentElement.classList.contains('bigui')"))
    p.keyboard.press("Escape"); p.click("#menubtn"); p.wait_for_timeout(200)
    h=p.evaluate("document.querySelector('#menu .mi').getBoundingClientRect().height")
    ok("menu items are bigger", h>=54, h)
    p.screenshot(path="/tmp/ic/easier.png")
    p.keyboard.press("Escape"); p.reload(); p.wait_for_selector(".v")
    ok("both are remembered from the first moment", p.evaluate("document.documentElement.classList.contains('hc') && document.documentElement.classList.contains('bigui')"))
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
