import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
from playwright.sync_api import sync_playwright
# Study groups, against a mock of the plugin's API: Ann starts a group, Ben joins with the code,
# Ann shares; Ann's notes show in Ben's text with her name; turning sharing off hides them.
res=[]
def ok(n,c,x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ")+n, (str(x)[:300] if x!="" else ""), flush=True)
DOCS={7:{'rev':0,'doc':None},8:{'rev':0,'doc':None}}; NAMES={7:'Ann',8:'Ben'}
G={'groups':{}, 'members':{}}  # gid -> {name,code,owner}; gid -> {rid: shares}
def handler(rid):
    def api(route):
        req=route.request; path=req.url.split('/nbapi/')[1].split('?')[0]; m=req.method
        q=dict(x.split('=',1) for x in req.url.split('?',1)[1].split('&')) if '?' in req.url else {}
        J=lambda d,st=200: route.fulfill(status=st, content_type='application/json', body=json.dumps(d))
        body=req.post_data_json if m in ('POST','PUT') and req.post_data else {}
        if path=='state': return J({'accounts':True,'signups':True,'reader':{'id':rid,'name':NAMES[rid],'username':NAMES[rid].lower()}})
        if path=='data':
            D=DOCS[rid]
            if m=='GET': return J({'rev':D['rev'],'doc':D['doc']})
            if body['rev']!=D['rev']: return J({'code':'nb_conflict','rev':D['rev'],'doc':D['doc']},409)
            D['rev']+=1; D['doc']=body['doc']; return J({'rev':D['rev']})
        if path=='groups' and m=='GET':
            out=[]
            for gid,g in G['groups'].items():
                if rid in G['members'][gid]: out.append({'id':gid,'name':g['name'],'code':g['code'],'owner':g['owner']==rid,'shares':G['members'][gid][rid],'members':[{'id':r,'name':NAMES[r],'shares':s,'owner':r==g['owner']} for r,s in G['members'][gid].items()]})
            return J({'groups':out})
        if path=='groups' and m=='POST':
            gid=len(G['groups'])+1; G['groups'][gid]={'name':body['name'],'code':'ABCD2345','owner':rid}; G['members'][gid]={rid:True}; return J({'id':gid,'code':'ABCD2345'})
        if path=='groups/join':
            for gid,g in G['groups'].items():
                if g['code']==body['code'].upper(): G['members'][gid].setdefault(rid,False); return J({'id':gid,'name':g['name']})
            return J({'message':'No group has that code. Check it and try again.'},404)
        parts=path.split('/')
        if parts[0]=='groups' and len(parts)==3:
            gid=int(parts[1]); act=parts[2]
            if act=='share': G['members'][gid][rid]=bool(body['on']); return J({'shares':body['on']})
            if act=='leave': G['members'][gid].pop(rid,None); return J({'ok':True})
            if act=='notes':
                b,c=q['b'],q['c']; out=[]
                for r,s in G['members'][gid].items():
                    if r==rid or not s: continue
                    for a in (DOCS[r]['doc'] or {}).get('ann',[]):
                        if a.get('k')=='note' and a['a'].startswith(f"{b}.{c}."): out.append({'id':f"{r}:{a['g']}",'who':NAMES[r],'a':a['a'],'n':a['n'],'q':a.get('q',''),'t':a.get('t',0)})
                return J({'notes':out})
        return J({},404)
    return api
def device(br, rid, store=None):
    ctx=br.new_context(viewport={"width":1100,"height":900})
    ctx.add_init_script("window.NB_CONFIG={api:'http://localhost:8765/nbapi/'}")
    ctx.route("**/nbapi/**", handler(rid)); p=ctx.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)))
    if store: ctx.add_init_script(f"if(!localStorage.getItem('notationbible:v1'))localStorage.setItem('notationbible:v1',{json.dumps(json.dumps(store))})")
    return p, errs
with sync_playwright() as pw:
    br=pw.chromium.launch(**CHROME)
    a, ea = device(br, 7, {'ann':[{'id':'n1','g':'G1','a':'john.3.16','s':0,'e':10,'k':'note','n':'Love that gives.','c':'yellow','q':'For God so','t':5}]})
    a.goto("http://localhost:8765/#john-3"); a.wait_for_selector(".v"); a.wait_for_timeout(3500)  # first sync pushes Ann's note
    ok("Ann's note reached her account", any(x.get('n')=='Love that gives.' for x in (DOCS[7]['doc'] or {}).get('ann',[])))
    a.click("#menubtn"); a.wait_for_timeout(200)
    ok("Study groups is in the menu", a.locator("#menu [data-groups]").count()==1)
    a.locator("#menu [data-groups]").click(); a.wait_for_selector("[data-gname]")
    a.fill("[data-gname]","Tuesday study"); a.click("[data-gcreate]"); a.wait_for_selector("#sheet .grp")
    ok("Ann starts a group and sees its code", "ABCD2345" in a.inner_text("#sheet .grp") and "Tuesday study" in a.inner_text("#sheet .grp"))
    ok("the starter shares by default", a.get_attribute('#sheet [data-gshare="1"]','aria-pressed')=="true")
    b, eb = device(br, 8)
    b.goto("http://localhost:8765/#john-3"); b.wait_for_selector(".v"); b.wait_for_timeout(1000)
    ok("before joining, Ben sees no group notes", b.locator("#reader .ib.gnote").count()==0)
    b.click("#menubtn"); b.locator("#menu [data-groups]").click(); b.wait_for_selector("[data-gcode]")
    b.fill("[data-gcode]","abcd2345"); b.click("[data-gjoin]"); b.wait_for_selector("#sheet .grp")
    ok("Ben joins with the code, not sharing until he chooses", "Tuesday study" in b.inner_text("#sheet .grp") and b.get_attribute('#sheet [data-gshare="0"]','aria-pressed')=="true")
    b.keyboard.press("Escape"); b.evaluate("location.hash='#john-2'"); b.wait_for_timeout(500); b.evaluate("location.hash='#john-3'"); b.wait_for_selector("#reader #v16"); b.wait_for_timeout(1500)
    box=b.locator("#reader #v16 .ib.gnote")
    ok("Ann's note shows in Ben's text, with her name", box.count()==1 and "Ann" in box.inner_text() and "Love that gives." in box.inner_text(), b.inner_text("#reader #v16")[-200:])
    b.locator("#reader #v16").scroll_into_view_if_needed(); b.screenshot(path="/tmp/ic/groupnote.png")
    # Ann stops sharing
    a.click('#sheet [data-gshare="0"]'); a.wait_for_timeout(500)
    b.evaluate("(()=>{})()"); b.click("#menubtn"); b.locator("#menu [data-groups]").click(); b.wait_for_selector("#sheet .grp"); b.keyboard.press("Escape")
    b.evaluate("location.hash='#john-2'"); b.wait_for_timeout(400); b.evaluate("location.hash='#john-3'"); b.wait_for_selector("#reader #v16"); b.wait_for_timeout(1500)
    ok("when Ann stops sharing, her notes are gone from Ben's text", b.locator("#reader .ib.gnote").count()==0)
    b.click("#menubtn"); b.locator("#menu [data-groups]").click(); b.wait_for_selector("[data-gcode]")
    b.fill("[data-gcode]","ZZZZ9999"); b.click("[data-gjoin]"); b.wait_for_timeout(500)
    ok("a wrong code is refused politely", "No group has that code" in b.inner_text("#toast"))
    b.locator("#sheet [data-gleave]").first.click(); b.wait_for_timeout(500)
    ok("Ben can leave", 8 not in G['members'][1])
    ok("no script errors", not ea and not eb, ea+eb)
    br.close()
print(sum(res),"/",len(res))
