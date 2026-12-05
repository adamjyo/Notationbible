import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Resources: anything you've added has a clear Remove button, with Undo
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":1000}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.setItem('notationbible:v1',JSON.stringify({set:{library:['jfb','spurgeon-morning-evening','faiths-checkbook']}}))"); p.evaluate("indexedDB.deleteDatabase('notationbible-books')"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .sdrop"); p.wait_for_timeout(300)
    btns=p.locator('#sheet .sdrop[data-drop]')
    ok("each added devotional has a Remove button", btns.count()==2 and p.locator('#sheet .linkbtn[data-drop]').count()==0)
    ok("the button is a real button, easy to tap", p.evaluate("document.querySelector('#sheet .sdrop').getBoundingClientRect().height")>=34)
    p.click('#sheet [data-drop="faiths-checkbook"]'); p.wait_for_timeout(400)
    ok("Remove takes it out of the library", "faiths-checkbook" not in p.evaluate("NotationBible.state.set.library"))
    ok("and the card offers it again", p.locator('#sheet [data-get="faiths-checkbook"]').count()==1)
    ok("with Undo", "removed" in p.inner_text("#toast") and p.locator("#toast button").count()==1)
    p.click("#toast button"); p.wait_for_timeout(400)
    ok("Undo puts it back", "faiths-checkbook" in p.evaluate("NotationBible.state.set.library") and p.locator('#sheet [data-drop="faiths-checkbook"]').count()==1)
    # a free book
    first=p.locator('#sheet [data-bkget]').first; bid=first.get_attribute("data-bkget"); first.click(); p.wait_for_timeout(1500)
    p.keyboard.press("Escape"); p.click("#menubtn"); p.click("#storebtn"); p.wait_for_timeout(1200)
    ok("an added free book has Remove", p.locator(f'#sheet [data-bkstoredrop="{bid}"]').count()==1)
    p.click(f'#sheet [data-bkstoredrop="{bid}"]'); p.wait_for_timeout(800)
    ok("Remove takes it out of My books", not any(b['id']==bid for b in p.evaluate("NotationBible.state.set.books||[]")) and p.locator(f'#sheet [data-bkget="{bid}"]').count()==1)
    p.screenshot(path="/tmp/ic/store_remove.png")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
