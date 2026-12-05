import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:200] if x!="" else ""), flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1100,"height":850}); ctx.add_init_script("window.NB_CONFIG={gutenberg:'http://localhost:8766/gt/'}")
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-1"); p.evaluate("localStorage.clear()"); p.evaluate("indexedDB.deleteDatabase('notationbible-books')"); p.reload(); p.wait_for_selector(".v")
    p.click("#menubtn"); p.click("#menu [data-mybooks]"); p.wait_for_timeout(300)
    ok("Import from Gutenberg button in My books", p.locator("#sheet [data-gutenberg]").count()==1)
    p.click("#sheet [data-gutenberg]"); p.wait_for_selector("[data-gtq]")
    p.fill("[data-gtq]", "spurgeon"); p.wait_for_selector("#gtres .sitem", timeout=5000)
    ok("search shows results", p.locator("#gtres .sitem").count()==2, p.inner_text("#gtres"))
    p.click('[data-gtimp="999"]'); p.wait_for_timeout(800)
    ok("a failed fetch says so and keeps the button", "could not be fetched" in p.inner_text("#toast") and p.locator('[data-gtimp="999"]').inner_text()=="Import", p.inner_text("#toast"))
    p.click('[data-gtimp="12345"]'); p.wait_for_selector(".reader.book .bkp", timeout=10000)
    ok("imported book opens", p.evaluate("location.hash").startswith("#book/pg-12345"), p.evaluate("location.hash"))
    bk=p.evaluate("(async()=>await new Promise(res=>{const q=indexedDB.open('notationbible-books');q.onsuccess=()=>{const g=q.result.transaction('books').objectStore('books').get('pg-12345');g.onsuccess=()=>res(g.result)}}))()")
    allt=" ".join(h for c in bk['ch'] for _,h in c)
    ok("Gutenberg notices removed", "Gutenberg" not in allt and "use of anyone" not in allt, allt[:200])
    ok("license chapter dropped", bk['toc']==['ALL OF GRACE','TO YOU.','WHAT ARE WE AT?'], bk['toc'])
    ok("in My books", p.evaluate("NotationBible.state.set.books.map(b=>b.id)")==["pg-12345"])
    p.click("#menubtn"); p.click("#menu [data-mybooks]"); p.click("#sheet [data-gutenberg]"); p.fill("[data-gtq]", "spurgeon"); p.wait_for_selector("#gtres .sitem")
    ok("search marks books you have", "In your library" in p.inner_text("#gtres"))
    p.keyboard.press("Escape")
    # without the plugin: explains how to download and open
    p2=br.new_page(); p2.goto("http://localhost:8765/#john-1"); p2.wait_for_selector(".v"); p2.click("#menubtn"); p2.click("#menu [data-mybooks]"); p2.click("#sheet [data-gutenberg]"); p2.wait_for_timeout(300)
    ok("without the plugin it explains downloading an ePub", "gutenberg.org" in p2.inner_text("#sheet") and p2.locator("#sheet [data-bkfile]").count()==1)
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
