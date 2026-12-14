"""Run from repository root with Python Playwright and installed Chrome."""
import os
import threading
import unittest
from pathlib import Path
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright


class Server(Handler):
    def do_GET(self):
        if self.path == '/sw.js':
            hook = """const put=Cache.prototype.put;
            Cache.prototype.put=function(key,response){
              if(String(key.url||key).endsWith('western-minor-v1.js')) throw new DOMException('Cache quota','QuotaExceededError');
              return put.call(this,key,response);
            };"""
            if not self.server.quota:
                hook = ''
            body = (hook + Path('sw.js').read_text(encoding='utf8')).encode()
            self.send_response(200)
            self.send_header('Content-Type','text/javascript')
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()


class Regression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),Server)
        threading.Thread(target=cls.server.serve_forever,daemon=True).start()
        cls.base=f'http://127.0.0.1:{cls.server.server_port}/'
        cls.pw=sync_playwright().start()
        cls.webkit=os.environ.get('D31_BROWSER')=='webkit'
        cls.browser=cls.pw.webkit.launch() if cls.webkit else cls.pw.chromium.launch(channel='chrome')

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()

    def start(self,sw=True,quota=False):
        self.server.quota=quota
        ctx=self.browser.new_context(service_workers='allow' if sw else 'block')
        self.addCleanup(ctx.close)
        p=ctx.new_page()
        p.set_default_timeout(4500)
        p.goto(self.base+'index.html')
        if sw:
            p.wait_for_function('!!navigator.serviceWorker.controller')
        p.evaluate("""localStorage.magiclore_wheel_v1=JSON.stringify({Chiron:true,Ceres:true,Pallas:true,Juno:true,Vesta:true,minorAspects:true})""")
        self.url=self.base+'western_web.html?mlPerson=magiclore-default-20000101'
        return p

    def test_orbs(self):
        p=self.start(False)
        p.goto(self.url)
        p.get_by_role('tab',name='行运盘',exact=True).click()
        p.locator('.library-transit-form').evaluate("""f=>{for(const [k,v] of Object.entries({transitDate:'2026-09-11',transitTime:'06:12:34',transitOffset:'+00:00'}))f.elements[k].value=v;f.requestSubmit()}""")
        p.get_by_role('button',name='星盘设置').click()
        p.get_by_role('button',name='切换命盘视图').click()  # Materialize the current matrix.
        counts=[]
        for orb in ['0','15','0']:
            p.locator('#mwTransitOrb').select_option(orb)
            p.wait_for_function("document.querySelectorAll('.library-transit-output [data-planet-name=Vesta]').length>=2")
            counts.append(p.locator('.library-transit-output .wv-aspect-hit').count())
        self.assertEqual([counts[0],counts[2]],[0,0],counts)
        self.assertGreater(counts[1],0)
        self.assertEqual(p.locator('.library-transit-output .western-cross-aspect').count(),0)

    def panel(self,p):
        p.goto(self.url)
        p.get_by_role('button',name='星盘设置').click()
        self.toggle=p.get_by_text('特殊天体星历与离线下载',exact=True).first
        self.toggle.click()
        self.status=self.toggle.locator('..').locator('[role=status]')
        p.get_by_role('button',name='下载完整离线星历').first.click()

    def test_complete_western_dependencies(self):
        p=self.start()
        self.panel(p)
        self.status.get_by_text('完整离线可用',exact=False).wait_for(timeout=60000)
        for name in ['relationship-western.js','vendor/astronomy-engine.min.js','western-derived.js','relationship.web.js']:
            with self.subTest(name=name):
                p.evaluate("""async file=>{
                  const c=await caches.open((await caches.keys()).find(k=>k.endsWith('-visited')));
                  const url=new URL(file,location.href);
                  if(file.endsWith('.web.js'))await c.put(url,new Response('bad'));
                  else await c.delete(url);
                }""",name)
                self.toggle.click()
                self.toggle.click()
                self.status.get_by_text('未离线保存',exact=False).wait_for()
                p.get_by_role('button',name='检查或继续下载').first.click()
                self.status.get_by_text('完整离线可用',exact=False).wait_for(timeout=60000)

        record=p.evaluate("""async()=>{const db=await import('./person-store.js');
          const a=db.getPerson('magiclore-default-20000101'),b=db.savePerson({...a,name:'离线对照乙'});
          return db.saveRelationship({a:a.id,b:b.id}).id}""")
        if not self.webkit:
            cdp=p.context.new_cdp_session(p)
            cdp.send('Network.enable')
            cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
        p.context.set_offline(True)
        p.goto(self.url)
        p.locator('#wWheel [data-planet-name=Vesta]').first.wait_for(state='attached')
        p.goto(self.base+'relationship.html?record='+record)
        p.locator('.pair-wheel svg').wait_for()
        p.get_by_role('button',name='盘面与相位设置').click()
        p.locator('input[data-display=Vesta]').first.check()
        p.wait_for_function("document.querySelectorAll('.pair-wheel [data-planet-name=Vesta]').length===2")

    def test_loader_quota(self):
        p=self.start(quota=True)
        self.panel(p)
        self.status.get_by_text('加载器',exact=False).wait_for(timeout=30000)
        self.assertNotIn('完整离线可用',self.status.inner_text())
        self.assertGreater(p.locator('#wWheel [data-planet-name=Chiron]').count(),0)

    def test_eviction(self):
        p=self.start()
        self.panel(p)
        p.get_by_text('31/31 已校验',exact=False).first.wait_for(timeout=30000)
        p.evaluate("""async()=>{const c=await caches.open((await caches.keys()).find(k=>k.endsWith('optional-minor-v1')));
        const [a,b]=await c.keys();await c.delete(a);await c.put(b,new Response('bad'))}""")
        self.toggle.click()
        self.toggle.click()
        p.get_by_text('29/31',exact=False).first.wait_for()
        p.evaluate("""async()=>{const keys=await caches.keys();
          for(const [suffix,file] of [['-core','asset-manifest.json'],['-visited','western-minor-v1.js'],['-visited','western_web.html']]){
            const c=await caches.open(keys.find(k=>k.endsWith(suffix)));
            await c.put(new URL(file,location.href),new Response('bad'));
          }}""")
        self.toggle.click()
        self.toggle.click()
        p.get_by_text('加载器、清单或页面资源未离线保存',exact=False).first.wait_for()
        requests=[]
        p.on('request',lambda r:requests.append(r.url) if '/minor/v1/' in r.url else None)
        p.get_by_role('button',name='检查或继续下载').first.click()
        p.get_by_text('完整离线可用',exact=False).first.wait_for(timeout=30000)
        self.assertEqual(len(requests),2)
        ctx=p.context
        if not self.webkit:
            cdp=ctx.new_cdp_session(p)
            cdp.send('Network.enable')
            cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
        ctx.set_offline(True)
        p.reload()
        p.locator('#wWheel [data-planet-name=Vesta]').wait_for(state='attached')
        self.assertEqual(p.evaluate('MagicLoreMinor.download(new AbortController().signal,()=>{})'),31)

    def test_retry(self):
        for code in ['/* empty */','window.MagicLoreMinor={extendChart:1}',"throw Error('registration')", "window.MagicLoreMinor={apiVersion:'old',extendChart(){},download(){},cachedCount(){},markOverlayBoundaries(){}}", "window.MagicLoreMinor={apiVersion:'minor/v1.1',extendChart(){},download(){},cachedCount(){},markOverlayBoundaries(){}};throw Error('partial')"]:
            with self.subTest(code=code):
                p=self.start(False)
                path='**/western-minor-v1.js*'
                p.route(path,lambda r:r.fulfill(status=200,content_type='text/javascript',body=code))
                p.goto(self.url)
                retry=p.locator('#wWheel button',has_text='重试')
                retry.wait_for()
                p.unroute(path)
                retry.click()
                p.locator('#wWheel [data-planet-name=Vesta]').wait_for(state='attached')


if __name__=='__main__':
    unittest.main()
