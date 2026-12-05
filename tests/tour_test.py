import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# The welcome tour: four cards, Back/Next/Skip, remembered, can be shown again from Settings
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(1000)
    ok("not shown to automated tests", p.locator("#tour").count()==0)
    p.evaluate("NotationBible.tour(0)"); p.wait_for_selector("#tour")
    ok("starts with a welcome", "Welcome" in p.inner_text("#tour") and "1 of 4" in p.inner_text("#tour"))
    p.click('[data-tour="next"]'); ok("step 2 points at the toolbar", "Highlight by dragging" in p.inner_text("#tour") and p.evaluate("document.getElementById('toolbar').classList.contains('tourspot')"))
    p.screenshot(path="/tmp/ic/tour2.png"); p.click('[data-tour="next"]'); p.click('[data-tour="next"]'); p.screenshot(path="/tmp/ic/tour4.png"); p.click('[data-tour="back"]'); p.click('[data-tour="back"]')
    p.click('[data-tour="back"]'); ok("Back goes back", "Welcome" in p.inner_text("#tour"))
    for _ in range(4): p.click('[data-tour="next"]')
    ok("the last step closes it", p.locator("#tour").count()==0 and p.evaluate("NotationBible.state.set.toured")==1)
    p.click("#menubtn"); p.evaluate("document.getElementById('setbtn').click()"); p.wait_for_timeout(300)
    p.click("[data-tourstart]"); p.wait_for_selector("#tour"); ok("Settings can show it again", "1 of 4" in p.inner_text("#tour"))
    p.keyboard.press("Escape"); p.wait_for_timeout(200); ok("Escape closes it", p.locator("#tour").count()==0)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
