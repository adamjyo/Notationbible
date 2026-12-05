import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Search everything: after the Bible, your books, your devotionals and the commentary on the book you're reading
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME); p=br.new_page(viewport={"width":1100,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.evaluate("indexedDB.deleteDatabase('notationbible-books')")
    p.evaluate("localStorage.setItem('notationbible:v1',JSON.stringify({set:{library:['jfb','spurgeon-morning-evening']}}))"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#menu [data-mybooks]"); p.wait_for_selector("#sheet [data-bkfile]", state="attached")
    p.set_input_files("#sheet [data-bkfile]", FIX+"test.epub"); p.wait_for_selector(".reader.book .bkp", timeout=15000)
    p.evaluate("location.hash='#john-3'"); p.wait_for_selector("#reader .v"); p.wait_for_timeout(500)
    p.click("#hsearch"); p.fill("#q","wilderness"); p.wait_for_selector("#qmore h3, #qmore .hint:not(:has-text('Searching'))", timeout=20000); p.wait_for_timeout(1500)
    more=p.inner_text("#qmore")
    ok("finds words in your books", "In your books" in more and "A Test Pilgrim" in more, more[:300])
    p.fill("#q","Nicodemus"); p.wait_for_timeout(6000)
    more=p.inner_text("#qmore")
    ok("finds words in the commentary on this book", "on John" in more, more[:300])
    p.fill("#q","morning"); p.wait_for_timeout(8000)
    more=p.inner_text("#qmore")
    ok("finds words in your devotionals", "In your devotionals" in more, more[:300])
    p.screenshot(path="/tmp/ic/search_all.png")
    p.locator("#qmore [data-devo]").first.click(); p.wait_for_selector("#sheet .devo", timeout=10000)
    ok("a devotional result opens that day", p.locator("#sheet .devo").count()==1)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
