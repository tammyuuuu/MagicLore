"""Chrome/WebKit with isolated test-only profile data. Run from repository root."""
import argparse
from pathlib import Path
import threading
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

ap=argparse.ArgumentParser()
ap.add_argument('--webkit',action='store_true')
ap.add_argument('--url')
args=ap.parse_args()
class TestServer(Handler):
    block=False
    def do_GET(self):
        if self.path.startswith('/assets/ephemeris/'):
            packs.append(self.path)
            if type(self).block:
                self.send_error(503)
                return
        super().do_GET()

base=args.url
if not base:
    server=ThreadingHTTPServer(('127.0.0.1',0),TestServer)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base='http://127.0.0.1:%s/'%server.server_port

with sync_playwright() as pw:
    browser=pw.webkit.launch() if args.webkit else pw.chromium.launch(channel='chrome')
    ctx=browser.new_context(viewport={'width':320,'height':760})
    p=ctx.new_page()
    p.set_default_timeout(30000 if args.url else 12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    packs=[]
    if args.url:p.on('request',lambda r:packs.append(r.url) if '/assets/ephemeris/' in r.url else None)
    def fit(selector):
        p.locator(selector).first.wait_for()
        for w in [320,390,1366]:
            p.set_viewport_size({'width':w,'height':810})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(p.url,w,selector)
        p.set_viewport_size({'width':320,'height':760})
    def tab(label):
        p.get_by_role('tab',name=label,exact=True).click()
    def enable(key):
        manage=p.locator('#chartNav .chart-manage')
        manage.click()
        p.locator('[data-chart="'+key+'"] input').check()
        manage.click()
    p.goto(base+'index.html')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    pair=p.evaluate("""async()=>{
        const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');
        const b=db.savePerson({...a,name:'测试乙',sex:'female',birth:{...a.birth,time:'18:00',date:{...a.birth.date,value:'1990-06-15',gregorian:'1990-06-15'}}});
        return db.saveRelationship({a:a.id,b:b.id}).id
    }""")
    p.goto(base+'western_web.html?mlPerson=magiclore-default-20000101')
    fit('#wWheel svg')
    tab('次限盘')
    fit('.derived-wheel svg')
    assert not packs
    if not args.url:
        TestServer.block=True
    tab('日返盘')
    if not args.url:
        retry=p.locator('.derived-result button',has_text='重试')
        retry.wait_for()
        assert not p.locator('.derived-wheel svg').count()
        TestServer.block=False
        packs.clear()
        retry.click()
    fit('.derived-wheel svg')
    assert 'DE441' in p.locator('.derived-result .ws-convention').text_content()
    assert len(packs)==1,packs
    p.locator('.derived-page [name=year]').fill('2025')
    p.get_by_role('button',name='计算日返盘').click()
    p.wait_for_function("document.querySelector('.derived-result .ws-convention')?.textContent.includes('2025 年周年')")
    p.locator('.derived-result .wheel-settings summary').click()
    p.locator('.derived-result [data-display=TrueLilith]').check()
    p.locator('.derived-result [data-display=MeanLilith]').check()
    p.locator('.derived-result details').first.locator('summary').click()
    fit('.derived-result table')
    assert '瞬时黑月（近似）' in p.locator('.derived-result table').first.inner_text()
    assert len(packs)==1
    print('solar single fetch and same-page reuse',packs)
    # Poison only the fixture context's optional pack. Verify an online repair.
    if not args.url:
        p.evaluate("""async()=>{const key=(await caches.keys()).find(k=>k.endsWith('optional-solar'));
          const c=await caches.open(key); await c.put((await c.keys())[0],new Response('damaged'))}""")
        p.reload()
        fit('.derived-wheel svg')
        assert len(packs)==2,packs
    ctx.set_offline(True)
    p.reload()
    fit('.derived-wheel svg')
    assert p.input_value('.derived-page [name=year]')=='2025'
    assert len(packs)==(1 if args.url else 2)
    ctx.set_offline(False)
    print('offline solar reload OK')
    tab('本命盘')
    fit('#wWheel [data-planet-name=TrueLilith]')
    assert p.locator('#wWheel [data-planet-name=MeanLilith]').count()==1
    for key,name in [('sky','天象盘'),('lunar','月返盘')]:
        manage=p.get_by_role('button',name='盘型管理')
        manage.click()
        p.locator('[data-chart="'+key+'"] input').check()
        manage.click()
        tab(name)
        fit('.derived-wheel [data-planet-name=TrueLilith]')
        p.locator('.derived-wheel [data-planet-name=TrueLilith]').press('Enter')
        assert '近似' in p.locator('.derived-result [role=status]').first.inner_text()
    assert len(packs)==(1 if args.url else 2)
    p.goto(base+'bazi_web.html?mlPerson=magiclore-default-20000101')
    p.locator('.luck-timing summary').click()
    fit('.luck-timing output')
    assert p.locator('.luck-timing>div').count()==8
    first=p.evaluate('magicLoreBazi.getResult().luckCycles.startDate')
    for delta in [-1,0]:
        iso=p.evaluate('([iso,d])=>new Date(Date.parse(iso)+d).toISOString()',[first,delta])
        p.locator('.luck-timing input').first.fill(iso[:10])
        p.locator('.luck-timing input').last.fill(iso[11:23])
        assert ('尚未交运' in p.locator('.luck-timing output').inner_text())==(delta==-1)
    p.goto(base+'relationship.html?record='+pair)
    fit('.pair-wheel svg')
    assert not p.locator('.pair-wheel [data-planet-name=TrueLilith]').count()
    p.get_by_role('button',name='盘面与相位设置').click()
    p.locator('.wheel-settings [data-display=TrueLilith]').check()
    p.locator('.wheel-settings [data-display=MeanLilith]').check()
    for name in ['对比盘 A','对比盘 B']:
        tab(name)
        fit('.pair-wheel [data-planet-name=TrueLilith]')
        for layer in ['A','B']:
            p.locator('.pair-wheel [data-layer='+layer+'][data-planet-name=TrueLilith]').press('Enter')
            notice=p.locator('.pair-selection').inner_text()
            assert notice.startswith(layer) and '近似' in notice
    tab('组合盘')
    fit('.derived-wheel svg')
    assert not p.locator('.derived-wheel [data-planet-name=TrueLilith]').count()
    p.locator('.ml-nav a[href="?module=bazi"]').click()
    fit('.pair-evidence table')
    enable('luck')
    tab('大运流年')
    for stamp,pillar in [('03:19:58.814','甲戌'),('03:19:58.815','癸酉')]:
        p.locator('.pair-analysis-options input[type=date]').fill('2028-03-13')
        p.locator('.pair-analysis-options input[type=text]').fill(stamp)
        p.get_by_role('button',name='查询',exact=True).click()
        p.locator('.pair-evidence p',has_text='双方同期大运 '+pillar+' 与 戊寅').wait_for()
    p.locator('.pair-analysis-options input[type=date]').fill('2026-03-01')
    p.locator('.pair-analysis-options input[type=text]').fill('12:00')
    p.get_by_role('button',name='查询',exact=True).click()
    p.locator('.pair-evidence p',has_text='双方同期大运').wait_for()
    p.locator('.pair-evidence summary',has_text='全部大运').click()
    fit('.pair-evidence details table')
    print(p.locator('.pair-evidence p',has_text='双方同期大运').inner_text())
    p.locator('.ml-nav a[href="?module=vedic"]').click()
    fit('.pair-vargas .chart-house')
    p.locator('.pair-analysis-options select').last.select_option('pushya_paksha')
    fit('.pair-vargas .chart-house')
    enable('d9')
    tab('D9 九分对照')
    fit('.pair-vargas .chart-house')
    assert 'Pushya-paksha' in p.locator('.pair-evidence .ws-convention').text_content()
    p.locator('.ml-nav a[href="?module=bazi"]').click()
    fit('.pair-evidence table')
    assert p.input_value('.pair-analysis-options input[type=date]')=='2026-03-01'
    p.locator('.ml-nav a[href="?module=vedic"]').click()
    fit('.pair-vargas .chart-house')
    assert p.locator('.pair-analysis-options select').last.input_value()=='pushya_paksha'
    if not args.url and not args.webkit:
        p.goto(Path('western_web.html').resolve().as_uri())
        p.locator('#wWheel .western-main-wheel').wait_for()
        tab('日返盘')
        fit('.derived-wheel svg')
        print('file preview solar OK')
    assert not errors,errors
    print('Stage C browser checks passed',browser.browser_type.name)
    browser.close()
