import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Notes are written in place, in a box in the text, everywhere: verses, commentary, devotionals.
# Also the study journal, backup and restore in Highlights & notes.
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:200] if x!="" else ""), flush=True)
SEL = """(sel)=>{const el=document.querySelector(sel);const w=document.createTreeWalker(el,4);const ns=[];let tn;while((tn=w.nextNode())&&ns.length<5){if(tn.data.trim()&&!tn.parentElement.closest('[data-skip],.vn,sup'))ns.push(tn)}
  const r=document.createRange();r.setStart(ns[0],0);r.setEnd(ns[ns.length-1],ns[ns.length-1].length);getSelection().removeAllRanges();getSelection().addRange(r);document.dispatchEvent(new Event('selectionchange'))}"""
def pick(p, t):
    if p.evaluate("document.body.dataset.activeTool")==t: return
    js = "(s)=>document.querySelector(s)?.click()"
    if p.evaluate("document.getElementById('toolbar').classList.contains('collapsed')"): p.evaluate(js, "#tbfab"); p.wait_for_timeout(200)
    if not p.evaluate("!!document.querySelector('[data-pick]')"): p.evaluate(js, "#tbtool"); p.wait_for_timeout(150)
    p.evaluate(js, f'[data-pick="{t}"]'); p.wait_for_timeout(150)
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    ctx=br.new_context(viewport={"width":1180,"height":900}, accept_downloads=True); p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto("http://localhost:8765/#john-3"); p.evaluate("localStorage.clear()")
    p.evaluate("(()=>{localStorage.setItem('notationbible:v1',JSON.stringify({set:{library:['jfb','spurgeon-morning-evening'],layers:{commentary:'inline',studies:'off'}}}))})()")
    p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    # 1. highlight a verse: the note is offered in the text, not in a floating card
    pick(p, "hl")
    p.evaluate(SEL, '#reader [data-anchor="john.3.16"]'); p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()")
    ok("highlighting offers a note box in the text", p.locator("#reader .ib.mynote.isnew textarea").count()==1)
    ok("no floating note card", p.locator(".notepop").count()==0)
    ok("the box sits in the verse's place", p.evaluate("!!document.querySelector('#v16 .ib.mynote.isnew')"))
    p.locator("#v16").scroll_into_view_if_needed(); p.screenshot(path="/tmp/ic/na_newbox.png")
    p.fill("#reader .ib.mynote.isnew textarea", "God so loved."); p.click("#reader .ib.mynote.isnew [data-ntsave]"); p.wait_for_timeout(400)
    notes=p.evaluate("NotationBible.state.ann.filter(a=>a.k==='note').map(a=>[a.a,a.n,!!a.hg])")
    ok("saving keeps the note, tied to the highlight", notes==[["john.3.16","God so loved.",True]], notes)
    ok("it shows as a note box", p.locator("#reader .ib.mynote:not(.isnew)").filter(has_text="God so loved").count()==1)
    # an empty offered box leaves nothing behind
    p.evaluate(SEL, '#reader [data-anchor="john.3.17"]'); p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()")
    p.locator("#reader .ib.mynote.isnew textarea").focus(); p.keyboard.press("Escape"); p.wait_for_timeout(200)
    ok("Escape closes an empty new note", p.locator(".ib.mynote.isnew").count()==0 and p.evaluate("NotationBible.state.ann.filter(a=>a.k==='note').length")==1)
    # 2. commentary in the text
    ok("commentary is on", p.locator('#reader [data-anchor^="cm:"]').count()>0)
    p.evaluate(SEL, '#reader [data-anchor^="cm:"]'); p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()")
    box=p.locator("#reader .ib.cm .ib.mynote.isnew, #reader .ib.mynote.isnew").first
    ok("a note on commentary opens in the text too", box.count()==1 and p.evaluate("!!document.querySelector('.ib.mynote.isnew').closest('.ib.cm')"))
    box.locator("textarea").fill("Henry's point here."); box.locator("textarea").press("Control+Enter"); p.wait_for_timeout(400)
    ok("the commentary note shows as a box after the passage", p.evaluate("[...document.querySelectorAll('#reader .ib.mynote.xnote')].some(b=>b.textContent.includes(\"Henry's point\") && !!b.closest('.ib.cm'))"))
    ok("no sticky icons", p.locator(".sticky").count()==0)
    p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(600)
    ok("commentary note is still there after a reload", p.locator("#reader .ib.mynote.xnote").filter(has_text="Henry's point").count()==1)
    # clicking it edits it in place
    p.locator("#reader .ib.mynote.xnote").filter(has_text="Henry's point").locator("p").first.click(); p.wait_for_timeout(300)
    ok("clicking a commentary note edits it in place", p.locator("#reader .ib.mynote.editing textarea").count()==1 and "Henry's point" in p.input_value("#reader .ib.mynote.editing textarea"))
    p.keyboard.press("Escape"); p.wait_for_timeout(300)
    # 3. devotional
    if p.evaluate("document.getElementById('menu').hidden"): p.click("#menubtn")
    p.wait_for_function("!!document.querySelector('#menu [data-devo]')"); p.evaluate("document.querySelector('#menu [data-devo]').click()"); p.wait_for_selector("#sheet .devo"); p.wait_for_timeout(300)
    pick(p, "hl")
    p.evaluate(SEL, '#sheet .devo'); p.wait_for_timeout(1100); p.evaluate("getSelection().removeAllRanges()")
    ok("highlighting a devotional works", p.evaluate("NotationBible.state.ann.some(a=>a.a.startsWith('dv:')&&a.k==='hl')"))
    ok("and offers a note box in the devotional", p.locator("#sheet .ib.mynote.isnew textarea").count()==1)
    p.fill("#sheet .ib.mynote.isnew textarea", "Read this again tonight."); p.click("#sheet .ib.mynote.isnew [data-ntsave]"); p.wait_for_timeout(400)
    ok("the panel stays open", p.locator("#sheet").is_visible())
    p.screenshot(path="/tmp/ic/na_devo.png")
    ok("the devotional note shows in the devotional", p.locator("#sheet .ib.mynote.xnote").filter(has_text="Read this again").count()==1)
    p.keyboard.press("Escape"); p.wait_for_timeout(200)
    # 4. journal, backup, restore
    pick(p, "select")
    p.click("#menubtn"); p.locator('#menu [data-saved], #menu #savedbtn, #menu button:has-text("Highlights")').first.click(); p.wait_for_timeout(300)
    labels=p.inner_text("#sheetbody")
    ok("the devotional note is listed by name", "Morning & Evening" in labels or "Morning" in labels, labels[:300])
    with p.expect_download() as d: p.click("[data-journal]")
    j=open(d.value.path(), encoding="utf-8").read()
    ok("journal downloads as a page", d.value.suggested_filename.startswith("Notation Bible journal") and "My study journal" in j)
    ok("journal holds the notes in order", j.find("God so loved") > 0 and j.find("God so loved") < j.find("Read this again") and "Henry" in j, d.value.suggested_filename)
    ok("journal groups by book", "<h2>John</h2>" in j)
    with p.expect_download() as d2: p.click("[data-backup]")
    bpath=d2.value.path(); b=json.load(open(bpath))
    ok("backup is a Notation Bible backup", b.get("app")=="notationbible" and len(b["data"]["ann"])>=6)
    p.evaluate("(()=>{NotationBible.state.ann.length=0;NotationBible.save()})()"); p.reload(); p.wait_for_selector(".v"); p.wait_for_timeout(400)
    p.click("#menubtn"); p.locator('#menu [data-saved], #menu #savedbtn, #menu button:has-text("Highlights")').first.click(); p.wait_for_timeout(300)
    p.set_input_files("[data-restore]", bpath); p.wait_for_timeout(600)
    ok("restore brings everything back", p.evaluate("NotationBible.state.ann.length")==len(b["data"]["ann"]), p.inner_text("#toast"))
    ok("restore says what came back", "Restored" in p.inner_text("#toast"))
    p.set_input_files("[data-restore]", bpath); p.wait_for_timeout(500)
    ok("restoring twice adds nothing", p.evaluate("NotationBible.state.ann.length")==len(b["data"]["ann"]) and "already here" in p.inner_text("#toast"))
    bad=os.path.join(FIX, "test.pdf"); p.set_input_files("[data-restore]", bad); p.wait_for_timeout(400)
    ok("a wrong file is refused politely", "Couldn't restore" in p.inner_text("#toast"))
    ok("no script errors", not errs, errs)
    br.close()
print(sum(res),"/",len(res))
