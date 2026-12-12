"""Run from repo root. Python Playwright + Chrome, synthetic profiles only."""
import gzip, json, sys, threading, subprocess
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

# Usage: python -B tests/mobile/stage_b_performance.py cad1892 3 [offline]
# Replace cad1892 with current to test the current build.
offline = 'offline' in sys.argv
old = sys.argv[1] == 'cad1892'
files = {}
paths = subprocess.check_output(['git','ls-tree','-r','--name-only','cad1892']).decode().splitlines() if old else [str(p).replace(chr(92),'/') for pattern in ['*.*','vendor/*','assets/home/*','icons/*','src/western/aspectOrbs.js'] for p in Path('.').glob(pattern)]
types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png'}
batch=subprocess.Popen(['git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
for path in paths:
    ext=Path(path).suffix
    if ext not in types or ('/' in path and not path.startswith(('vendor/','assets/home/','icons/','src/western/aspectOrbs.js'))):continue
    if old:
        batch.stdin.write(('cad1892:'+path+'\n').encode());batch.stdin.flush()
        body=batch.stdout.read(int(batch.stdout.readline().split()[2]));batch.stdout.read(1)
    else:body=Path(path).read_bytes()
    files['/'+path]=(types[ext],gzip.compress(body,6,mtime=0))
batch.stdin.close()
files['/']=files['/index.html']
files['/seed']=('text/html',gzip.compress(b'<html></html>'))

class Server(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):pass
    def do_GET(self):
        path=urlsplit(self.path).path
        if path not in files:
            self.send_error(404);return
        typ,body=files[path]
        self.send_response(200)
        self.send_header('Content-Type',typ+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Content-Encoding','gzip')
        self.send_header('Cache-Control','max-age=300')
        self.end_headers()
        self.wfile.write(body)

monitor="""()=>{
const visible=s=>{let n=document.querySelector(s);return !!(n&&n.getBoundingClientRect().height&&getComputedStyle(n).visibility==='visible')};
const log=window.mlbench={long:[]};
new PerformanceObserver(l=>l.getEntries().forEach(e=>log.long.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true});
function frame(){
 let t=Math.round(performance.now()),pair=location.pathname.includes('relationship');
 if(!log.shell && visible('.ml-nav a:nth-child(4)') && visible(pair?'#personA':'.mc-person-row select') && document.querySelector(pair?'#personA':'.mc-person-row select').value && visible(pair?'#chartNav button, .ml-nav [aria-current]':'.mc-mode-row button[role=tab],.mc-mode-row [aria-selected]'))log.shell=t;
 if(!log.chart && ['#wWheel svg','#d1Chart>*','#chart>*','.nm-unified-node','.pair-wheel svg','.pair-evidence table','.nr-report'].some(visible))log.chart=t;
 if(!log.shell||!log.chart)requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}"""
pages=['western_web.html','bazi_web.html','vedic_web.html','destiny_book_web.html']
modules=['western','bazi','vedic','life']
def sample(label):
    p.wait_for_function('!!window.mlbench?.chart',timeout=20000)
    p.wait_for_timeout(350)
    info=p.evaluate("""()=>{let b=mlbench,entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].filter(e=>e.startTime<=b.chart&&!e.name.endsWith('favicon.ico'));
    return {...b,fcp:Math.round(performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')?.startTime||0),n:entries.length,kb:Math.round(entries.reduce((s,r)=>s+r.transferSize,0)/1024),files:entries.map(e=>e.name.split('/').pop().split('?')[0]),ready:document.body.dataset.mlReady,nav:document.querySelector('.mc-mode-row button')?.outerHTML.slice(0,130)}}""")
    if not info.get('shell'):print('NO SHELL',info.get('nav'))
    print(label,json.dumps(info if debug else {k:v for k,v in info.items() if k not in ['files','nav']}),flush=True)

debug=len(sys.argv)<3
server=ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    for run in range(1 if debug else int(sys.argv[2])):
        ctx=browser.new_context(viewport={'width':390,'height':820},is_mobile=True,service_workers='allow' if offline else 'block')
        p=ctx.new_page()
        p.goto(url+'seed')
        p.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.ensureDefaultPerson(),b=db.savePerson({...a,name:'Example',sex:'female',birth:{...a.birth,time:'18:30'}});sessionStorage.magiclore_pair_scene_v1=JSON.stringify({a:a.id,b:b.id,chart:'compareA'})}""")
        c=ctx.new_cdp_session(p)
        c.send('Network.enable')
        c.send('Network.emulateNetworkConditions',dict(offline=False,latency=120,downloadThroughput=375000,uploadThroughput=125000))
        c.send('Emulation.setCPUThrottlingRate',{'rate':4})
        p.add_init_script('('+monitor+')()')
        if offline:
            p.goto(url+'index.html')
            p.wait_for_function('!!navigator.serviceWorker.controller',timeout=60000)
            p.goto(url+pages[0])
            p.wait_for_selector('#wWheel svg')
            p.wait_for_timeout(900)
            c.send('Network.setCacheDisabled',{'cacheDisabled': True})
            hits=[]
            p.on('response',lambda r:hits.append((r.url,r.from_service_worker)))
            ctx.set_offline(True)
            p.goto(url+pages[0]+'?offline=1',wait_until='commit')
            sample('offline-west')
            print('worker responses',sum(hit for _,hit in hits),len(hits))
            assert hits and all(hit for _,hit in hits),hits
            ctx.close()
            continue
        for path in pages+['relationship.html']:
            c.send('Network.clearBrowserCache')
            p.goto(url+path,wait_until='commit')
            sample('cold-'+path)
            if path==pages[0]:
                p.goto(url+path,wait_until='commit')
                sample('hot-west')
        for mod in modules[1:]+modules[:1]:
            p.evaluate("""m=>{mlbench.t=performance.now();document.querySelector('.ml-nav a[href="?module='+m+'"]').click()}""",mod)
            p.wait_for_selector({'life':'.nr-report','western':'.pair-wheel svg'}.get(mod,'.pair-evidence table'),timeout=20000)
            print('switch-'+mod,p.evaluate("Math.round(performance.now()-mlbench.t)"),flush=True)
        for i in [0,1,2,3,0]:
            if i==0 and 'relationship' in p.url:
                p.goto(url+pages[0],wait_until='commit')
            else:
                p.locator('.ml-nav a').nth(i).click()
                p.wait_for_url('**/'+pages[i]+'**')
            sample('nav-'+modules[i])
        ctx.close()
    browser.close()
