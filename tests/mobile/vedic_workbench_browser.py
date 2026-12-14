"""Exercise the shipped Jyotish workspace using isolated profiles and real input."""
import argparse
from pathlib import Path
import threading
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('output',type=Path)
parser.add_argument('--base')
parser.add_argument('--webkit',action='store_true')
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
if args.base:
    base=args.base.rstrip('/')+'/'
else:
    ThreadingHTTPServer.request_queue_size=128
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.webkit.launch() if args.webkit else pw.chromium.launch(channel='chrome')
    ctx=browser.new_context(has_touch=True,viewport=dict(width=390,height=800))
    p=ctx.new_page()
    p.set_default_timeout(75000 if args.base else 10000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def visit(path):
        p.goto(base+path,wait_until='domcontentloaded',timeout=120000)
    def shot(name):
        p.screenshot(path=args.output/(browser.browser_type.name+'-'+name+'.png'))
    def fit():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),p.viewport_size
    def storage():
        return p.evaluate('JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().filter(k=>/people|recover|notes/.test(k)).map(k=>[k,localStorage[k]])))')
    visit('index.html')
    rid,bid=p.evaluate("""async()=>{const d=await import('./person-store.js'),a=d.ensureDefaultPerson()||d.getPerson('magiclore-default-20000101');
      const b=d.savePerson({...a,name:'月宿乙',birth:{...a.birth,date:{...a.birth.date,value:'1990-06-15',gregorian:'1990-06-15'},time:'18:00'}});
      return [d.saveRelationship({a:a.id,b:b.id}).id,b.id];}""")
    visit('vedic_web.html?mlPerson=magiclore-default-20000101')
    row=p.locator('.vm-planet-panel tr[data-name=Sun]')
    wheel=p.locator('#d1Chart')
    facts=p.locator('.vj-facts')
    row.wait_for()
    old=storage()
    def localstate():
        return p.evaluate("JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage[k]])))")
    initial=localstate()
    wheel.locator('[data-graha=Sun]').click();row.locator('[data-kind=house]').click()
    assert localstate()==initial
    def division(id):
        p.locator(f'.vm-tabs [data-key="{id}"]').click()
    for width in [320,390,430,1366]:
        p.set_viewport_size(dict(width=width,height=760))
        division('D1');wheel.locator('[data-graha=Sun]').click()
        for key in ['D9','D2','D10','D1']:
            division(key);fit()
            assert 'vj-selected' in row.get_attribute('class')
            h=wheel.locator('[data-graha=Sun]').locator('xpath=ancestor::*[@data-house][1]').get_attribute('data-house')
            assert row.get_attribute('data-house')==h and key in facts.inner_text()
            if key!='D1':assert 'Pada' not in facts.inner_text()
            if width in [320,1366] and key=='D9':shot('D9-'+str(width))
        row.locator('[data-kind=house]').click()
        facts.locator('[data-kind=planet]').first.click()
        assert wheel.locator('[data-graha].vj-selected').count()==1
    division('D9');wheel.locator('[data-graha=Moon]').click();facts.locator('[data-kind=origin]').click()
    assert p.locator('.vm-d1-facts').get_attribute('open') is not None and 'D1' in facts.inner_text()
    p.locator('.vm-d1-facts summary').click()
    facts.locator('[data-kind=period]').click()
    nav=p.locator('.vj-period')
    nav.locator('input').fill('2250-01-01T00:00')
    assert nav.locator('[data-kind=next]').is_disabled() and nav.locator('[data-kind=lord]').is_disabled()
    nav.locator('[data-kind=prev]').click()
    assert p.locator('#dashaTimeline [data-period="8"]').get_attribute('open') is not None
    nav.locator('input').fill('1950-01-01T00:00');nav.locator('[data-kind=next]').click()
    assert '出生时余额' in nav.locator('output').inner_text()
    nav.locator('input').fill('2025-01-01T00:00');nav.locator('[data-kind=next]').click()
    assert '浏览' in nav.locator('output').inner_text();shot('period')
    nav.locator('[data-kind=lord]').click();assert 'D1' in facts.inner_text()
    p.locator('#ayanamsaMode').evaluate("""el=>{el.value='pushya_paksha';el.dispatchEvent(new Event('change',{bubbles:true}))}""")
    assert not facts.inner_text() and 'pushya_paksha' in facts.get_attribute('data-scope')
    division('transit')
    panel=p.locator('.vj-transit');panel.wait_for()
    p.set_viewport_size(dict(width=320,height=700))
    panel.locator('[data-graha=Sun]').click();fit();shot('transit')
    assert '落本命第' in panel.locator('output').inner_text()
    panel.locator('[data-layer=natal][data-value=Sun]').click()
    assert '本命' in panel.locator('output').inner_text() and '落本命第' not in panel.locator('output').inner_text()
    form=p.locator('.library-transit-form');form.locator('[name=transitDate]').fill('2026-01-01')
    form.locator('[type=submit]').click();panel.wait_for()
    assert not panel.locator('output').inner_text();fit()
    assert storage()==old
    division('D1');p.locator('.mc-person-row select').first.select_option(bid)
    p.wait_for_function("v=>document.querySelector('.vj-facts')?.dataset.scope?.includes(v)",arg=bid)
    assert not facts.inner_text()
    p.evaluate("""()=>{const picker=document.querySelector('.mc-person-row select'),old=picker.value;
      for(const id of ['magiclore-default-20000101',old]){picker.value=id;picker.dispatchEvent(new Event('change',{bubbles:true}));}}""")
    p.wait_for_function("v=>document.body.dataset.mcProfile==='ready'&&document.querySelector('.vj-facts').dataset.scope.includes(v)",arg=bid)
    wheel.locator('[data-graha=Sun]').click()
    p.evaluate("""()=>{for(const v of ['D9','D2','D10'])document.querySelector('.vm-tabs [data-key='+v+']').click()}""")
    assert 'D10' in facts.inner_text() and row.get_attribute('data-house')==wheel.locator('[data-graha=Sun]').locator('xpath=ancestor::*[@data-house][1]').get_attribute('data-house')
    visit('relationship.html?module=vedic&record='+rid)
    out=p.locator('.pair-evidence')
    out.locator('.pair-vargas').wait_for()
    def topic(key,title):
        tab=p.get_by_role('tab',name=title,exact=True)
        if not tab.count():
            b=p.get_by_role('button',name='项目管理');b.click();p.locator(f'[data-chart="{key}"] input').check();b.click()
        tab.click()
    topic('d9','D9 九分对照')
    plots=out.locator('.pair-vargas .north-chart')
    plots.nth(1).locator('[data-graha=Sun]').click()
    assert 'B · D9' in out.locator('.vj-evidence').inner_text() and plots.first.locator('.vj-selected').count()==0
    topic('stars','月宿关系');out.locator('[data-evidence]').first.click()
    topic('drishti','行星互动');out.locator('[data-evidence]').last.click()
    topic('dasha','关系周期');out.locator('[data-evidence]').first.click()
    topic('koota','八项婚配')
    assert not out.locator('table').count()
    p.get_by_label('关系场景').select_option('婚恋');p.get_by_label('传统婚配角色').select_option('a')
    scores=out.locator('tbody tr');assert scores.count()==8
    values=scores.all_inner_texts()
    for width in [320,390,430,1366]:
        p.set_viewport_size(dict(width=width,height=760));fit()
        untouched=localstate()
        scores.nth(1).locator('td').nth(3).locator('button').click()
        assert localstate()==untouched
        assert '新娘 A' in out.locator('.vj-evidence').inner_text() and '新郎 B' in out.locator('.vj-evidence').inner_text()
        if width==390:shot('koota')
    p.locator('#swap').click();assert p.locator('#personA').input_value()==bid
    assert p.get_by_label('传统婚配角色').input_value()=='b'
    assert scores.all_inner_texts()==values
    scores.first.locator('td').nth(3).locator('button').click()
    assert '新娘 B' in out.locator('.vj-evidence').inner_text()
    topic('manglik','火星婚配');out.locator('[data-evidence]').nth(2).click()
    assert '火星' in out.locator('.vj-evidence').inner_text() and '月亮' in out.locator('.vj-evidence').inner_text()
    topic('seventh','第七宫与主星');out.locator('[data-evidence]').first.click()
    assert '第7宫' in out.locator('.vj-evidence').inner_text()
    p.get_by_label('关系场景').select_option('朋友');assert not out.locator('table').count()
    assert not errors,errors
    print(browser.browser_type.name,'cross-varga, sources, four widths, transit layers, dasha, eight pair topics, roles, exchange, scope and storage passed')
    browser.close()
