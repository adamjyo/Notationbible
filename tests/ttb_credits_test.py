import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    p=br.new_page(viewport={"width":1280,"height":900}); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-10"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    ok("no episodes before it is added", p.locator(".ttbbar").count()==0)
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .store")
    ok("Resources has an Audio section with Thru the Bible", "Audio" in p.inner_text("#sheet") and p.locator('#sheet [data-get="ttb"]').count()==1)
    p.click('#sheet [data-get="ttb"]'); p.wait_for_timeout(900); p.keyboard.press("Escape"); p.wait_for_timeout(400)
    chips=p.locator(".ttbbar [data-ttb]").all_inner_texts(); ok("John 10 shows Dr. McGee's episodes", len(chips)>=1 and any('John 10' in c for c in chips), chips)
    p.locator(".ttbbar [data-ttb]").first.click(); p.wait_for_selector("#ttbplayer audio"); 
    src=p.get_attribute("#ttbplayer audio","src"); ok("player streams from the podcast feed", src.startswith("https://dts.podtrac.com/redirect.mp3/media.blubrry.com/1473260/") and src.endswith(".mp3"), src[-60:])
    ok("player links to OnePlace", "oneplace.com/ministries/thru-the-bible-with-j-vernon-mcgee/listen/" in p.get_attribute("#ttbplayer .ttblink","href"))
    p.screenshot(path="/tmp/ic/ttb.png")
    p.click("#ttbplayer [data-ttbclose]"); ok("player closes", p.locator("#ttbplayer").count()==0)
    p.locator('#reader [data-panel="11"]').first.click(); p.wait_for_timeout(700)
    ok("verse panel lists the episode for John 10:11", "Listen · Dr. J. Vernon McGee" in p.inner_text("#sheet"), p.locator("#sheet [data-ttb]").all_inner_texts())
    p.keyboard.press("Escape")
    # credits
    p.click("#menubtn"); p.click("#setbtn"); p.wait_for_selector("#credits")
    p.click("#credits summary"); p.wait_for_timeout(300)
    t=p.inner_text("#credits")
    for k in ["Berean Standard Bible","STEPBible","Treasury of Scripture Knowledge","CrossReferences.org","OpenBible.info","Matthew Henry","Tyndale Open Study Notes","CC BY-SA 4.0","John Gill","Spurgeon's Sermons","Faith's Checkbook","Thru the Bible with Dr. J. Vernon McGee","optio50","Easton","Nave","IBM Plex Sans","Open Font License","Christian Classics Ethereal Library","SermonIndex","CrossWire","HelloAO"]:
        ok(f"credits mention {k}", k in t)
    ok("credit links open in a new tab", p.locator("#credits a[target=_blank]").count()>=10)
    p.screenshot(path="/tmp/ic/credits.png")
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
