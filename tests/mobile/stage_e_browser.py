"""Run from the project root. Set E_BROWSER=webkit to use Playwright WebKit."""
import os
import threading
import unittest
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright


class StageE(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = os.environ.get("E_URL", f"http://127.0.0.1:{cls.server.server_port}/")
        cls.playwright = sync_playwright().start()
        cls.browser = (cls.playwright.webkit.launch() if os.environ.get("E_BROWSER") == "webkit"
                       else cls.playwright.chromium.launch(channel="chrome"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()

    def start(self, historical=False):
        ctx = self.browser.new_context(service_workers="block", viewport={"width": 390, "height": 850})
        self.addCleanup(ctx.close)
        p = ctx.new_page()
        p.goto(self.base + "index.html")
        result = p.evaluate("""async historic=>{
          const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101')||db.ensureDefaultPerson();
          const b=db.savePerson({...a,name:'E B',birth:{...a.birth,time:'18:05'}});
          const h=historic&&db.savePerson({...a,name:'E 历史',birth:{...a.birth,
            time:'08:00:00',date:{...a.birth.date,value:'1804-07-06',gregorian:'1804-07-06'},
            zone:{iana:null,fixedOffset:'+08:00',offsetChoice:null}}});
          return {record:db.saveRelationship({a:a.id,b:b.id}).id,old:h?.id};
        }""", historical)
        return p, result

    def test_noop_controls_and_effective_updates(self):
        p, seed = self.start()
        requests = []
        p.on('request', lambda r: requests.append(r.url) if 'minor-v1' in r.url or '/minor/v1/' in r.url else None)
        p.goto(self.base+'relationship.html?record='+seed['record'])
        wheel = p.locator('.pair-wheel svg')
        wheel.wait_for()
        modern = p.get_by_role('button', name='现代', exact=True)
        tab = p.get_by_role('tab', name='对比盘 A', exact=True)
        p.evaluate("""()=>{window.original=document.querySelector('.pair-wheel svg');
          window.svgs=0;new MutationObserver(ms=>{
            window.svgs+=ms.flatMap(m=>[...m.addedNodes]).filter(n=>n.nodeName==='svg').length;
          }).observe(document.querySelector('#result'),{childList:true,subtree:true});}""")
        p.locator('.pair-wheel [data-planet-name=Sun]').first.focus()
        p.keyboard.press('Enter')
        selected = p.locator('.pair-selection').inner_text()
        self.assertTrue(selected)
        modern.click()
        self.assertTrue(p.evaluate("document.querySelector('.pair-wheel svg')===window.original"))
        tab_handle=tab.element_handle()
        tab.click()
        self.assertTrue(tab.evaluate("(tab,previous)=>tab===previous",tab_handle))
        self.assertEqual(p.locator('#records').input_value(),'pair:'+seed['record'])
        p.locator('#personA').dispatch_event('change')
        self.assertEqual(p.locator('#records').input_value(),'pair:'+seed['record'])
        self.assertTrue(p.evaluate("document.querySelector('.pair-wheel svg')===window.original"))
        self.assertEqual(p.locator('.pair-selection').inner_text(),selected)
        self.assertEqual(p.evaluate('window.svgs'),0)
        self.assertFalse(requests)
        for mode,label in [('古典','行星状态表'),('现代','相位矩阵')]:
            before=p.evaluate('window.svgs')
            p.get_by_role('button',name=mode,exact=True).click()
            p.get_by_role('button',name=label,exact=True).wait_for()
            self.assertEqual(p.evaluate('window.svgs')-before,1)
        former_b=p.input_value('#personB')
        p.locator('#swap').click()
        wheel.wait_for()
        self.assertEqual(p.input_value('#personA'),former_b)
        p.get_by_role('button',name='盘面与相位设置').click()
        p.locator('input[data-display=Chiron]').check()
        p.wait_for_function("document.querySelectorAll('.pair-wheel [data-planet-name=Chiron]').length===2")
        p.locator('input[data-display=Chiron]').uncheck()
        self.assertEqual(p.locator('.pair-wheel [data-planet-name=Chiron]').count(),0)
        for angle in (0,60,90,120,180):
            p.locator(f'.wheel-settings input[data-angle="{angle}"]').uncheck()
        self.assertEqual(p.locator('.pair-wheel .western-cross-aspect').count(),0)
        p.get_by_role('button',name='相位矩阵',exact=True).click()
        self.assertIn('跨盘相位矩阵',p.locator('#pairData').inner_text())
        self.assertTrue(all(cell=='—' for cell in p.locator('#pairData tbody td').all_text_contents()))

    def test_pending_load_uses_latest_chart_and_one_preload(self):
        p, seed = self.start()
        pending = []
        p.route("**/vendor/astronomy-engine.min.js", lambda route: pending.append(route))
        p.goto(self.base+'relationship.html?record='+seed['record'],wait_until='domcontentloaded')
        p.get_by_role('tab',name='对比盘 B',exact=True).click()
        p.get_by_role('tab',name='对比盘 A',exact=True).click()
        p.get_by_role('tab',name='对比盘 B',exact=True).click()
        hint=p.locator('head link[rel=preload][href$="relationship-western.js"]')
        self.assertEqual(hint.count(),1)
        p.wait_for_function("!!document.querySelector('script[src$=\"astronomy-engine.min.js\"]')")
        self.assertEqual(len(pending),1)
        pending[0].continue_()
        p.locator('.pair-wheel [data-layer=B]').first.wait_for(state='attached')
        self.assertIn('内圈 B',p.locator('#layers').inner_text())
        self.assertEqual(hint.count(),0)

    def test_harmonic_reference_column(self):
        p,_=self.start()
        person=p.evaluate("""async()=>{
          const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');
          localStorage.magiclore_wheel_v1=JSON.stringify({Chiron:true,minorAspects:true});
          localStorage.magiclore_chart_nav_v1_western_single=JSON.stringify({visible:['harmonic12']});
          return db.savePerson({...a,name:'H12',birth:{...a.birth,time:'12:00',
            date:{...a.birth.date,value:'2000-01-02',gregorian:'2000-01-02'}}}).id;
        }""")
        p.goto(self.base+'western_web.html?mlPerson='+person)
        p.locator('.derived-wheel [data-planet-name=Chiron]').first.wait_for(state='attached')
        p.get_by_text('行星及交点参数',exact=True).click()
        row=p.locator('.derived-result tr',has_text='凯龙星').first.inner_text()
        self.assertIn('20°19′',row)
        self.assertNotIn('接近分界',row)

    def test_short_query_viewport(self):
        p,seed=self.start()
        p.evaluate("localStorage.magiclore_chart_nav_v1_bazi_pair=JSON.stringify({visible:['luck']})")
        p.set_viewport_size({'width':320,'height':740})
        p.goto(self.base+'relationship.html?module=bazi&record='+seed['record'])
        p.wait_for_selector('.pair-evidence table')
        p.locator('.pair-analysis-options input[type=text]').focus()
        p.set_viewport_size({'width':320,'height':350})
        p.wait_for_function("""()=>document.querySelector('.pair-analysis-options button').getBoundingClientRect().bottom
           <=document.querySelector('.ml-nav').getBoundingClientRect().top""")
        p.get_by_role('button',name='查询',exact=True).click()
        p.wait_for_selector('.pair-evidence table')

    def test_geometry_notes(self):
        p, seed = self.start(historical=True)
        p.evaluate("""() => {
          localStorage.magiclore_wheel_v1=JSON.stringify({Chiron:true,Ceres:true,Pallas:true,Juno:true,Vesta:true});
          localStorage.magiclore_chart_nav_v1_western_single=JSON.stringify({visible:['report','solarArc','draconic','harmonic12','harmonic13','twelfth','thirteenth']});
        }""")
        p.goto(self.base+'western_web.html?mlPerson='+seed['old'])
        for label in ['日弧盘','龙首盘','第 12 谐波','第 13 谐波','古典十二分','古典十三分']:
            p.get_by_role('tab', name=label, exact=True).click()
            p.locator('.derived-wheel [data-planet-name=Vesta]').wait_for(state='attached')
            detail=p.locator('details').filter(has=p.get_by_text('行星及交点参数',exact=True))
            detail.locator('summary').click()
            table=detail.locator('table')
            table.wait_for()
            self.assertEqual(table.get_by_role('columnheader',name='星历提示').count(),1,label)
            self.assertEqual(table.get_by_role('columnheader',name='运动').count(),0,label)
            row=table.locator('tr').filter(has_text='灶神星')
            self.assertIn('历史星历',row.inner_text())
            self.assertNotIn('°/日',table.inner_text())
            if '谐波' in label:
                self.assertEqual(table.get_by_role('columnheader',name='落宫').count(),0)
            if label=='古典十二分':
                self.assertIn('派生分支临界',table.locator('tr').filter(has_text='婚神星').inner_text())
        p.get_by_role('tab',name='本命盘',exact=True).click()
        p.get_by_role('button',name='星盘设置').click()
        for name in ['Chiron','Ceres','Pallas','Juno','Vesta']:
            p.locator(f'input[data-display={name}]').first.uncheck()
        p.get_by_role('tab',name='龙首盘',exact=True).click()
        p.get_by_text('行星及交点参数',exact=True).click()
        self.assertEqual(p.get_by_role('columnheader',name='星历提示').count(),0)


if __name__=='__main__':
    unittest.main()
