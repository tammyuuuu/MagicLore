"""Run in an isolated browser profile from the repository root."""
import argparse
import threading
from pathlib import Path
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("output",type=Path)
parser.add_argument("--webkit",action="store_true")
parser.add_argument("--base")
args=parser.parse_args()
args.output.mkdir(exist_ok=True,parents=True)
if args.base:
    url=args.base.rstrip("/")+"/"
else:
    ThreadingHTTPServer.request_queue_size=128
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as pw:
    browser=pw.webkit.launch() if args.webkit else pw.chromium.launch(channel="chrome")
    ctx=browser.new_context(has_touch=True,viewport={"width":390,"height":800})
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def visit(page):
        p.goto(url+page,wait_until="domcontentloaded",timeout=100000)
    def shot(name):
        p.screenshot(path=args.output/(browser.browser_type.name+"-"+name+".png"))
    def fit():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),p.viewport_size
    def snapshot():
        return p.evaluate("JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage[k]])))")
    visit("index.html")
    rid,bid=p.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');
    const b=db.savePerson({...a,name:'时间轴乙',sex:'female',birth:{...a.birth,date:{...a.birth.date,value:'1990-06-15',gregorian:'1990-06-15'},time:'18:00'}});
    return [db.saveRelationship({a:a.id,b:b.id}).id,b.id]}""")
    visit("bazi_web.html?mlPerson=magiclore-default-20000101")
    chart=p.locator("#chart")
    summary=p.locator(".bz-period-summary")
    summary.wait_for()
    p.wait_for_function("document.body.dataset.mcProfile==='ready'")
    old=snapshot()
    for i in range(4):
        b=chart.locator(f'[data-column="{i}"][data-part=pillar]')
        b.tap()
        assert b.get_attribute("aria-pressed")=="true"
    assert chart.get_attribute("data-owner")=="magiclore-default-20000101"
    # Follow an actual natal relation and highlight every participating column.
    jump=p.locator('#baziPositionReading [data-peers]:not([data-peers=""])').first
    if not jump.count():chart.locator('[data-column="0"][data-part=pillar]').click()
    peers=jump.get_attribute('data-peers').split(',');part=jump.get_attribute('data-kind');jump.click()
    assert all(chart.locator(f'[data-column="{n}"][data-part="{part}"]').get_attribute('aria-pressed')=='true' for n in peers)
    # Same part and same god in two columns must have different source keys.
    duplicate=chart.evaluate("""c=>{const groups={};for(const b of c.querySelectorAll('[data-part^=hiddenGod]')){
    const i=b.dataset.column;if(i>=4)continue;const label=b.textContent;
    if(groups[label]&&groups[label].i!==i)return [groups[label].key,b.dataset.object];groups[label]={i,key:b.dataset.object};}return null}""")
    assert duplicate
    for key in duplicate:
        chart.locator(f'[data-object="{key}"]').tap()
        assert chart.get_attribute("data-selected")==key
    p.get_by_role("button",name="定位所属地支",exact=True).click()
    assert chart.get_attribute("data-selected").endswith(":branch")
    shot("hidden-source")
    p.get_by_role("button",name="返回原局",exact=True).click()
    assert chart.locator("thead th").count()==5
    p.locator(".luck-row [data-cycle]").nth(2).click()
    p.locator(".annual-card").last.click()
    p.locator("[data-month-pillar]").last.click()
    assert chart.locator("thead th").count()==8 and "浏览" in summary.inner_text()
    timing=p.locator(".luck-timing")
    timing.locator("summary").click()
    samples=p.evaluate("""()=>{const r=magicLoreBazi.getResult(),arr=r.luckCycles.cycles[2].years[0].months;
    return [Date.parse(r.luckCycles.startDate),Date.parse(arr[0].instant),Date.parse(arr[1].instant)]}""")
    def query(ms):
        iso=p.evaluate("n=>new Date(n).toISOString()",ms)
        timing.locator("input").first.fill(iso[:10]);timing.locator("input").last.fill(iso[11:23])
        assert chart.get_attribute("data-query")==iso
        return summary.inner_text()
    assert "尚未交运" in query(samples[0]-1)
    assert "大运" in query(samples[0]) and chart.locator("thead th").count()==8
    assert "小寒" in query(samples[1]-1) and "立春" in query(samples[1])
    assert "立春" in query(samples[2]-1) and "惊蛰" in query(samples[2])
    p.locator('[data-month-pillar]').last.click()
    assert chart.get_attribute('data-query')=='' and '浏览' in summary.inner_text()
    assert snapshot()==old
    timing.locator("summary").click()
    for width,height in [(320,350),(390,800),(430,840),(1366,850)]:
        p.set_viewport_size({"width":width,"height":height});fit()
        p.get_by_role("button",name="下一步运",exact=True).click()
        assert chart.locator("thead th").count()==8
        if width in (390,1366):
            summary.scroll_into_view_if_needed();shot(f"period-{width}")
    picker=p.locator('.mc-person-row select').first
    picker.select_option(bid)
    p.wait_for_function("id=>document.body.dataset.mcProfile==='ready'&&document.querySelector('#chart').dataset.owner===id",arg=bid)
    assert not chart.get_attribute('data-selected')
    picker.select_option("magiclore-default-20000101")
    p.wait_for_function("document.body.dataset.mcProfile==='ready'&&document.querySelector('#chart').dataset.owner==='magiclore-default-20000101'")
    visit("relationship.html?module=bazi&record="+rid)
    p.locator(".pair-evidence table").first.wait_for()
    manage=p.get_by_role("button",name="项目管理")
    if not p.get_by_role("tab",name="大运流年",exact=True).count():
        if not manage.count():manage=p.get_by_role("button",name="盘型管理")
        manage.click();p.locator('[data-chart="luck"] input').check();manage.click()
    p.get_by_role("tab",name="大运流年",exact=True).click()
    timeline=p.locator(".bz-pair-time");timeline.wait_for()
    scene=p.get_by_label("关系场景")
    for name in ["朋友","家人","同事","婚恋","通用"]:
        scene.select_option(name);timeline.wait_for()
        assert scene.input_value()==name
    scene.select_option("朋友");timeline.wait_for()
    saved=snapshot()
    for width,height in [(320,350),(390,800),(430,840),(1366,850)]:
        p.set_viewport_size({"width":width,"height":height});fit()
        choices=timeline.locator("select option")
        assert choices.count()>3
        value=choices.nth(2).get_attribute("value")
        timeline.locator("select").select_option(value)
        p.wait_for_function("v=>document.querySelector('.bz-pair-time')?.dataset.query===v",arg=value)
        assert timeline.locator("button[aria-pressed=true]").count()==3
        if width in (320,1366):
            timeline.scroll_into_view_if_needed();shot(f"pair-{width}")
    assert saved==snapshot()
    oldowners=timeline.get_attribute("data-subjects")
    # Two queries in the same event loop: the late response must never restore the older time.
    p.evaluate("""()=>{const form=document.querySelector('.pair-analysis-options'),date=form.querySelector('input[type=date]'),button=[...form.querySelectorAll('button')].find(b=>b.textContent==='查询');for(const day of ['2031-06-01','2024-02-29']){date.value=day;date.dispatchEvent(new Event('input'));button.click();}}""")
    p.wait_for_function("document.querySelector('.bz-pair-time')?.dataset.query && new Date(+document.querySelector('.bz-pair-time').dataset.query).toISOString().startsWith('2024-02-29')")
    p.locator("#swap").click();timeline.wait_for()
    assert timeline.get_attribute("data-subjects")!=oldowners and p.locator("#personA").input_value()==bid
    assert scene.input_value()=="朋友"
    assert not errors,errors
    print(browser.browser_type.name,"four pillars, source, exact periods, overlap, owners, scenes, ephemeral storage and four viewports passed")
    browser.close()
