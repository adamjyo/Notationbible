import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _env import ROOT, FIX, PACKS, CHROME
import http.server, json, urllib.parse
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send(self, code, body, ctype):
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Access-Control-Allow-Origin','*'); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        u=urllib.parse.urlparse(self.path)
        if u.path=='/gt/search':
            q=urllib.parse.parse_qs(u.query).get('q',[''])[0]
            res=[{'id':12345,'title':'All of Grace','author':'Spurgeon, C. H.','subj':'Salvation'},{'id':999,'title':'Around the Wicket Gate','author':'Spurgeon, C. H.','subj':''}] if 'spurgeon' in q.lower() else []
            self.send(200, json.dumps({'results':res,'total':len(res)}).encode(), 'application/json')
        elif u.path=='/gt/book/12345': self.send(200, open(os.path.join(FIX,'gutenberg.epub'),'rb').read(), 'application/epub+zip')
        elif u.path=='/gt/book/999': self.send(502, json.dumps({'message':'That book could not be fetched from Project Gutenberg just now. Try again later.'}).encode(), 'application/json')
        else: self.send(404, b'{}', 'application/json')
http.server.ThreadingHTTPServer(('',8766),H).serve_forever()
