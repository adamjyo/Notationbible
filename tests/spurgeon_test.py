import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
import json
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, x, flush=True)
packs=[dict(p, url=f"http://localhost:8765/packs-test/{p['id']}") for p in json.load(open(PACKS+'/packs.json'))]
init = "window.NB_CONFIG = Object.assign(window.NB_CONFIG||{}, {packs: %s});" % json.dumps(packs)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1280,"height":900}); ctx.add_init_script(init)
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    reqs=[]; p.on("request", lambda r: reqs.append(r.url))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(800)
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .store")
    txt=p.inner_text("#sheet")
    ok("Resources lists Spurgeon's Expositions and Sermons", "Spurgeon's Expositions" in txt and "Spurgeon's Sermons" in txt)
    ok("Resources lists both devotionals", "Morning and Evening" in txt and "Faith's Checkbook" in txt)
    p.click('#sheet [data-get="spurgeon-sermons"]'); p.wait_for_timeout(1500); p.keyboard.press("Escape"); p.wait_for_timeout(500)
    ok("sermons load one chapter at a time", any(u.endswith('/spurgeon-sermons/john/3.json') for u in reqs), [u for u in reqs if 'sermons' in u][:3])
    cm=p.locator("#reader .ib.cm").all_inner_texts()
    ok("a Spurgeon sermon on John 3:16 shows in the text", any('Sermon No.' in t for t in cm), [t[:80] for t in cm][:2])
    p.screenshot(path="/tmp/ic/sermon.png")
    # expositions
    p.goto("http://localhost:8765/#matthew-5"); p.wait_for_selector(".v"); p.wait_for_timeout(500)
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .store"); p.click('#sheet [data-get="spurgeon-expositions"]'); p.wait_for_timeout(1500); p.keyboard.press("Escape"); p.wait_for_timeout(500)
    cm=p.locator("#reader .ib.cm").all_inner_texts()
    ok("Expositions: a comment per verse in Matthew 5", len(cm)>=25 and any('salt of the earth' in t for t in cm), len(cm))
    # devotionals
    p.click("#menubtn"); p.click("#storebtn"); p.wait_for_selector("#sheet .store")
    p.click('#sheet [data-get="faiths-checkbook"]'); p.wait_for_timeout(500); p.click('#sheet [data-get="spurgeon-morning-evening"]'); p.wait_for_timeout(500); p.keyboard.press("Escape")
    p.click("#menubtn"); p.wait_for_timeout(200)
    items=p.locator('#menu [data-devo]').all_inner_texts(); ok("one Devotionals item naming both", len(items)==1 and "Faith's Checkbook" in items[0], items)
    p.locator('#menu [data-devo]').click(); p.wait_for_selector("#sheet .devo"); p.wait_for_timeout(300)
    if p.locator('#sheet .dvpick button:has-text("Faith")').count(): p.click('#sheet .dvpick button:has-text("Faith")'); p.wait_for_timeout(500)
    ok("Faith's Checkbook opens on today", "Faith's Checkbook" in p.inner_text("#sheettitle"), p.inner_text("#sheettitle"))
    ok("it has a title and a promise", p.locator("#sheet .devo strong, #sheet .devo b").count()>=1 and p.locator("#sheet .devo a.ref").count()>=1, p.inner_text("#sheet .devo")[:150])
    p.screenshot(path="/tmp/ic/checkbook.png")
    t0=p.inner_text("#sheettitle"); p.click('#sheet .devonav button:last-child'); p.wait_for_timeout(300)
    ok("next day", p.inner_text("#sheettitle")!=t0 and "Faith's Checkbook" in p.inner_text("#sheettitle"), p.inner_text("#sheettitle"))
    ok("no Morning/Evening switch on a one-reading devotional", p.locator("#sheet .seg:not(.dvpick)").count()==0)
    p.click('#sheet .dvpick button:has-text("Morning")'); p.wait_for_selector("#sheet .devo"); p.wait_for_timeout(300)
    ok("Morning and Evening still works", any(x in p.inner_text("#sheettitle") for x in ("Morning,", "Evening,")) and p.locator("#sheet .seg:not(.dvpick) button").count()==2, p.inner_text("#sheettitle"))
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
