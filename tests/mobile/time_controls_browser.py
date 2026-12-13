"""Run from project root with Chrome or Playwright WebKit. Use only isolated test profiles."""
import argparse
import datetime as dt
import re
import threading
from pathlib import Path
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
parser.add_argument('--webkit', action='store_true')
parser.add_argument('--url')
args = parser.parse_args()
args.output.mkdir(exist_ok=True, parents=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = args.url or f'http://127.0.0.1:{server.server_port}/'
engine = 'webkit' if args.webkit else 'chrome'
with sync_playwright() as pw:
    browser = pw.webkit.launch() if args.webkit else pw.chromium.launch(channel='chrome')
    p = browser.new_page(viewport={'width':390,'height':840}, has_touch=True)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_navigation_timeout(120000 if args.url else 30000)
    p.goto(base+'index.html',wait_until='domcontentloaded')
    p.wait_for_selector('[data-ml-ready]',state='attached')
    p.set_default_timeout(90000 if args.url else 7500)
    pair = p.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101')||db.ensureDefaultPerson();
        const b=db.savePerson({...a,name:'G3.1 乙',birth:{...a.birth,time:'18:30'}});
        return db.saveRelationship({a:a.id,b:b.id}).id}""")
    p.goto(base+'western_web.html?mlPerson=magiclore-default-20000101',wait_until='commit')
    def tab(label,key):
        item = p.get_by_role('tab',name=label,exact=True)
        if not item.count():
            manage=p.get_by_role('button',name='盘型管理')
            manage.click()
            p.locator('[data-chart="'+key+'"] input').check()
            manage.click()
        item.click()
    def photo(name):
        p.screenshot(path=args.output/f'{engine}-{name}.png')
    p.get_by_role('tab',name='行运盘',exact=True).click()
    f=p.locator('.library-transit-form')
    f.locator('.western-time-controls').wait_for()
    for width in (320,390,430,1366):
        p.set_viewport_size({'width':width,'height':840})
        sizes=f.evaluate("""f=>[f.elements.transitDate,f.elements.transitTime].map(n=>{
          const r=n.getBoundingClientRect();return [r.width,n===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)]})""")
        assert all(w>=100 and hit for w,hit in sizes),sizes
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        print(engine,width,sizes,flush=True)
        photo('transit-'+str(width))
    p.set_viewport_size({'width':390,'height':840})
    f.locator('[name=transitDate]').fill('2024-01-31')
    f.get_by_label('时间步长').select_option('month')
    f.get_by_text('下一步',exact=True).evaluate('b=>{b.click();b.click()}')
    assert f.locator('[name=transitDate]').input_value()=='2024-03-31'
    f.get_by_label('时间步长').select_option('day')
    f.evaluate("f=>{window.stepSubmits=0;f.addEventListener('submit',()=>window.stepSubmits++);window.stepStart=performance.now()}")
    f.get_by_text('下一步',exact=True).evaluate('b=>{for(let n=0;n<20;n++)b.click()}')
    p.wait_for_function("document.querySelector('.library-transit-status').textContent.includes('2024-04-20')")
    assert p.evaluate('stepSubmits')==1
    print('20 steps, one submit, visible result observation ms',p.evaluate('Math.round(performance.now()-stepStart)'),flush=True)
    for key,label in [('secondary','次限盘'),('solar','日返盘'),('lunar','月返盘'),('sky','天象盘'),('firdaria','法达')]:
        tab(label,key)
        form=p.locator('.derived-page:visible form')
        form.get_by_text('下一步',exact=True).click()
        p.wait_for_timeout(220)
        result=p.locator('.derived-result')
        if key!='firdaria':result.locator('svg').first.wait_for()
        else:result.get_by_text('时间轴',exact=False).first.wait_for()
        if key=='lunar':
            def root():
                text=result.locator('.ws-convention').first.text_content()
                return dt.datetime.fromisoformat(re.search(r'返照地 [^·]+ · ([\d:T-]+)Z',text)[1])
            first=root()
            form.get_by_text('下次月返',exact=True).click()
            second=root()
            assert 25<(second-first).total_seconds()/86400<30
            form.get_by_text('上次月返').click()
            assert abs((root()-first).total_seconds())<=1
        photo(key)
    p.goto(base+'relationship.html?module=western&record='+pair,wait_until='commit')
    p.locator('.pair-wheel svg').wait_for()
    for key,label in [('compositeTransit','组合行运盘'),('davisonSecondary','时空次限盘')]:
        tab(label,key)
        form=p.locator('.ws-targets')
        form.get_by_text('下一步',exact=True).click()
        p.locator('.derived-wheel svg').wait_for()
        photo(key)
    # A delayed solar resource must render only the newest profile and year.
    isolated=browser.new_context(service_workers='block')
    late=isolated.new_page()
    late.set_default_timeout(90000 if args.url else 7500)
    late.goto(base+'index.html',wait_until='commit')
    late.wait_for_selector('[data-ml-ready]',state='attached')
    other=late.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');
      return db.savePerson({...a,name:'G31 另一人',birth:{...a.birth,time:'18:30'}}).id}""")
    held=[]
    late.route('**/assets/ephemeris/solar-*.js*',lambda route:held.append(route))
    late.goto(base+'western_web.html?mlPerson=magiclore-default-20000101',wait_until='commit')
    solar=late.get_by_role('tab',name='日返盘',exact=True)
    with late.expect_request("**/assets/ephemeris/solar-*.js*",timeout=60000):
        solar.click()
    late.wait_for_function("document.querySelector('.derived-result')?.textContent.includes('校验')")
    for _ in range(100):
        if held:break
        late.wait_for_timeout(25)
    assert len(held)==1
    for person in [other,'magiclore-default-20000101']:
        late.locator('.mc-context select').first.select_option(person)
        late.wait_for_function("document.body.dataset.mcProfile==='ready'")
        solar.click()
    year=late.locator('.derived-page:visible [name=year]')
    year.fill('2028')
    late.get_by_role('button',name='计算日返盘').click()
    year.fill('2029')
    late.get_by_role('button',name='计算日返盘').click()
    held[0].continue_()
    late.wait_for_function("document.querySelector('.derived-result .ws-convention')?.textContent.includes('2029 年周年')")
    assert late.locator('.derived-result svg.western-main-wheel').count()<=1
    assert 'magiclore-default-20000101' in late.url
    isolated.close()
    assert not errors,errors
    browser.close()

