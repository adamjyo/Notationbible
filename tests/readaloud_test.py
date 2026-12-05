import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Read for me: a sleep timer, and the page follows the reading unless you've just scrolled away
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":700}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    # a stand-in voice: each verse "ends" after 300 ms, so reading moves on without real speech
    p.add_init_script("""(()=>{const s=window.speechSynthesis;s.speak=u=>{s._u=u;setTimeout(()=>u.onstart&&u.onstart(),10);setTimeout(()=>u.onend&&u.onend(),300)};s.cancel=()=>{};s.pause=()=>{};s.resume=()=>{};Object.defineProperty(s,'speaking',{get:()=>true})})()""")
    p.goto("http://localhost:8765/#psalms-119"); p.evaluate("localStorage.clear()"); p.evaluate("localStorage.setItem('notationbible:v1',JSON.stringify({set:{voice:'sys'}}))"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#playbtn"); p.wait_for_timeout(300)
    ok("the reading bar has a sleep timer", p.locator("#asleep").is_visible() and p.locator("#asleep option").count()==5)
    p.wait_for_timeout(3000)
    v=p.evaluate("document.querySelector('.vb.speaking')?.id")
    ok("the page follows along", v and p.evaluate("(()=>{const r=document.querySelector('.vb.speaking').getBoundingClientRect();return r.top>0&&r.bottom<innerHeight})()"), v)
    p.mouse.wheel(0,-3000); p.wait_for_timeout(1500)
    ok("scrolling away yourself is respected", not p.evaluate("(()=>{const r=document.querySelector('.vb.speaking').getBoundingClientRect();return r.top>0&&r.bottom<innerHeight})()"))
    p.select_option("#asleep","ch"); p.wait_for_timeout(200)
    ok("stop after this chapter is set", "end of this chapter" in p.inner_text("#toast"))
    p.evaluate("window.__speech.v = 176"); p.wait_for_timeout(1500)
    ok("reading stops at the chapter's end", not p.evaluate("window.__speech.on") and "psalms-119" in p.evaluate("location.hash"), p.evaluate("location.hash"))
    ok("the timer resets after stopping", p.input_value("#asleep")=="0")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
