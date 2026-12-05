import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:200] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1100,"height":850}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.evaluate("indexedDB.deleteDatabase('notationbible-books')"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#store-books", timeout=10000)
    ok("Books section in Load Resources", p.locator("#storebooks .sitem").count()>=13, p.locator("#storebooks .sitem").count())
    ok("grouped under creeds", "Creeds, confessions and catechisms" in p.inner_text("#storebooks"))
    p.click('#storebooks [data-bkget="westminster-shorter-catechism"]'); p.wait_for_timeout(1200)
    ok("Free adds it to the library", p.evaluate("NotationBible.state.set.books.map(b=>b.id)")==["westminster-shorter-catechism"])
    ok("card now says In your library", "In your library" in p.inner_text('#storebooks'))
    p.locator('#storebooks .sgot a').first.click(); p.wait_for_selector(".reader.book .bkh", timeout=10000)
    ok("reading it", "chief end of man" in p.inner_text("#reader").lower())
    p.click("#next"); p.wait_for_timeout(500); ok("next chapter", "Questions 11" in p.inner_text(".bkhead .cbook"), p.inner_text(".bkhead .cbook"))
    # Westminster Confession proofs link to the Bible
    p.evaluate("location.hash='#book/westminster-confession/1'"); p.wait_for_selector(".reader.book .bkr", timeout=10000)
    links=p.locator("#reader .bkr a.ref").count(); ok("Scripture proofs link to the Bible", links>5, links)
    href=p.get_attribute("#reader .bkr a.ref >> nth=0","href"); ok("first proof is Psalm 19:1", href=="#psalms-19-1", href)
    p.screenshot(path="/tmp/ic/wcf.png")
    # offline: book kept on device
    p.evaluate("location.hash='#john-1'"); p.wait_for_timeout(400); p.reload(); p.wait_for_selector(".v")
    stored=p.evaluate("(async()=>await new Promise(res=>{const q=indexedDB.open('notationbible-books');q.onsuccess=()=>{const g=q.result.transaction('books').objectStore('books').getAllKeys();g.onsuccess=()=>res(g.result)}}))()")
    ok("kept on this device", "westminster-shorter-catechism" in stored, stored)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
