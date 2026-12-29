# Renders the built app in Chrome and records what the first result heading holds. usage: screen.py SET DIST OUT
import sys,json,http.server,threading,functools
from playwright.sync_api import sync_playwright
S,D,O=sys.argv[1:4]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=D)); threading.Thread(target=s.serve_forever,daemon=True).start()
def build(a,h):
    h=set(h); t=""
    for i,x in enumerate(a): t+=(("\n" if (i in h or i-1 in h) else " ") if i else "")+x
    return t
JS='''()=>{const G=[...document.querySelectorAll('.change-group')];const ed=e=>[...e.children].slice(1).filter(x=>!x.classList.contains('speech-cue')&&x.tagName!=='A').map(x=>x.textContent).join('  ').replace('No corresponding sentence in this version','');
const g=G[0];const h=g?g.querySelector('h3').textContent:'';const first=/^Changes that mention/.test(h)?[...g.querySelectorAll('li')].map(li=>{const e=li.querySelectorAll('.card-edition');return{original:ed(e[0]),revised:ed(e[1])}}):[];
return{headings:[...document.querySelectorAll('h2,h3')].map(x=>x.textContent),notes:G.map(x=>[...x.children].filter(c=>c.tagName==='P').map(c=>c.textContent).join(' ')).join(' '),first,cards:document.querySelectorAll('.change-group li').length}}'''
ps=json.load(open(f"set_{S}.json",encoding="utf-8"))["pairs"]; out=[]
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome"); g=b.new_page(); g.goto(f"http://127.0.0.1:{s.server_port}/?lang=en")
    ta=g.locator("textarea")
    for q in ps:
        ta.nth(0).fill(build(q["original"],q["original_headings"])); ta.nth(1).fill(build(q["revised"],q["revised_headings"]))
        for gr in range(1,7):
            for c in (1,2):
                g.select_option("#grade",str(gr)); g.fill("#classNumber",str(c)); g.locator("button.primary").click(); g.wait_for_timeout(25)
                out.append({"id":q["id"],"grade":gr,"class":c,**g.evaluate(JS)})
    b.close()
json.dump(out,open(O,"w",encoding="utf-8"),ensure_ascii=False); print(len(out),"screens; no cards:",sum(not x["cards"] for x in out),"first empty:",sum(not x["first"] for x in out)); print(json.dumps(out[0],ensure_ascii=False)[:900])
