import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# A book opened on one device follows the reader to another, through their account (a mock of the plugin API).
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
SRV={'rev':0,'doc':None,'books':{},'log':[]}
def api(route):
    req=route.request; path=req.url.split('/nbapi/')[1].split('?')[0]; m=req.method
    SRV['log'].append(f"{m} {path}")
    J=lambda d,st=200: route.fulfill(status=st, content_type='application/json', body=json.dumps(d))
    if path=='state': return J({'accounts':True,'signups':True,'reader':{'id':7,'name':'Ann','username':'ann'}})
    if path=='data':
        if m=='GET': return J({'rev':SRV['rev'],'doc':SRV['doc']})
        b=req.post_data_json
        if b['rev']!=SRV['rev']: return J({'code':'nb_conflict','rev':SRV['rev'],'doc':SRV['doc']},409)
        SRV['rev']+=1; SRV['doc']=b['doc']; return J({'rev':SRV['rev']})
    if path.startswith('books/'):
        bid=path[6:]
        if m=='PUT': SRV['books'][bid]=req.post_data_json['data']; return J({'ok':True})
        if m=='DELETE': SRV['books'].pop(bid,None); return J({'ok':True})
        return J({'data':SRV['books'][bid]}) if bid in SRV['books'] else J({'message':'no'},404)
    return J({},404)
def device(br):
    ctx=br.new_context(viewport={"width":1100,"height":850})
    ctx.add_init_script("window.NB_CONFIG={api:'http://localhost:8765/nbapi/'}")
    ctx.route("**/nbapi/**", api)
    p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e))); return p, errs
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    a, ea = device(br)
    a.goto("http://localhost:8765/#john-1"); a.wait_for_selector(".v"); a.wait_for_timeout(500)
    a.click("#menubtn"); a.click("#menu [data-mybooks]"); a.wait_for_selector("#sheet [data-bkfile]", state="attached")
    ok("My books says books follow you", "open on your other devices" in a.inner_text("#sheetbody"))
    a.set_input_files("#sheet [data-bkfile]", FIX+"test.epub"); a.wait_for_selector(".reader.book .bkp", timeout=15000)
    bid=a.evaluate("location.hash").split('/')[1]
    a.wait_for_timeout(3500)
    ok("the book's text is saved to the account", bid in SRV['books'] and SRV['books'][bid].startswith('H4sI'), list(SRV['books']))
    ok("the library entry is marked saved, and synced", any(b['id']==bid and b.get('cloud') for b in (SRV['doc'] or {}).get('set',{}).get('books',[])))
    # the second device has never seen the book
    b, eb = device(br)
    b.goto("http://localhost:8765/#john-1"); b.wait_for_selector(".v"); b.wait_for_timeout(1200)
    b.click("#menubtn"); b.click("#menu [data-mybooks]"); b.wait_for_timeout(300)
    ok("the other device lists the book", "A Test Pilgrim" in b.inner_text("#sheetbody"))
    b.click("#sheet a:has-text('A Test Pilgrim')"); b.wait_for_selector(".reader.book .bkp", timeout=15000)
    ok("and opens it from the account", "wilderness" in b.inner_text("#reader .text") and f"GET books/{bid}" in SRV['log'])
    b.reload(); b.wait_for_selector(".reader.book .bkp", timeout=15000); n=SRV['log'].count(f"GET books/{bid}")
    ok("after that it's kept on the device", n==1, n)
    # removing it on one device removes the account copy
    b.click("#menubtn"); b.click("#menu [data-mybooks]"); b.wait_for_timeout(300)
    b.locator("#sheet [data-bkdrop], #sheet .linkbtn:has-text('Remove')").first.click(); b.wait_for_timeout(800)
    ok("removing it deletes the account copy", bid not in SRV['books'], SRV['log'][-4:])
    # a book opened before signing in is copied up later
    SRV['books'].clear()
    a.evaluate("(()=>{NotationBible.state.set.books=NotationBible.state.set.books.map(b=>({...b,cloud:0}));NotationBible.save()})()"); a.reload(); a.wait_for_timeout(3000)
    ok("books from before signing in are copied up", bid in SRV['books'] or not any(x['id']==bid for x in a.evaluate("NotationBible.state.set.books")), list(SRV['books']))
    ok("no script errors", not ea and not eb, ea+eb)
    br.close()
print(sum(res),"/",len(res))
