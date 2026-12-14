"""Exercise a result from both directions in an isolated browser profile."""
import argparse
import time
from pathlib import Path
from threading import Thread
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--webkit", action="store_true")
parser.add_argument("--base", help="Published site to smoke test")
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
if args.base:
    url = args.base.rstrip("/") + "/"
else:
    ThreadingHTTPServer.request_queue_size = 128
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as pw:
    browser = pw.webkit.launch() if args.webkit else pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(has_touch=True,viewport={"width": 390, "height": 840})
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    engine = browser.browser_type.name

    def visit(path):
        p.goto(url + path, wait_until="domcontentloaded", timeout=90000)

    def shot(name):
        p.screenshot(path=args.output / f"{engine}-{name}.png")

    def tab(name, key):
        button = p.get_by_role("tab", name=name, exact=True)
        if not button.count():
            manage = p.get_by_role("button", name="盘型管理")
            manage.click()
            p.locator(f'[data-chart="{key}"] input').check()
            manage.click()
        button.click()

    def keyed(root, key):
        return root.locator(f'[data-wkey="{key}"]')

    def press(element):
        element.first.focus()
        element.first.press("Enter")

    def event_handoff(wheel):
        # Select against the old result, then replay an event through the normal controls.
        panel=p.locator("details.event-search:visible").first
        panel.locator("summary").first.click()
        panel.get_by_label("开始日期 UTC").fill("2024-07-01")
        panel.get_by_label("结束日期 UTC（不含）").fill("2024-08-01")
        panel.get_by_text("搜索事件",exact=True).click()
        hit=panel.locator("li button").first
        hit.wait_for()
        press(wheel.locator('.western-planet-hit').last)
        previous=wheel.evaluate("s=>s.closest('[data-w-revision]').dataset.wRevision")
        hit.click()
        deadline=time.monotonic()+10
        while wheel.evaluate("s=>s.closest('[data-w-revision]').dataset.wRevision")==previous:
            assert time.monotonic()<deadline
            p.wait_for_timeout(50)
        assert not wheel.locator(".w-selected").count()
        assert "已回到" in panel.locator("[role=status]").inner_text()

    visit("index.html")
    rid = p.evaluate("""async()=>{const d=await import('./person-store.js'),a=d.getPerson('magiclore-default-20000101');
    const b=d.savePerson({...a,name:'跨图层定位长姓名档案乙',birth:{...a.birth,time:'18:30'}});
    return d.saveRelationship({a:a.id,b:b.id}).id}""")
    visit("western_web.html")
    single = p.locator("#wWheel")
    sun = keyed(single.locator("svg").first, "p:chart:Sun")
    press(sun)
    assert single.locator("details.wheel-params[open] .w-selected").count()
    press(keyed(single.locator("details.wheel-params"), "h:chart:2"))
    assert single.locator("svg text.w-selected").count() == 1
    line = single.locator("line.western-aspect").first
    key = line.get_attribute("data-wkey")
    press(line)
    cell = keyed(single.locator(".wv-matrix"), key).first
    assert cell.is_visible() and "w-selected" in cell.get_attribute("class")
    cell.click()
    assert sun.is_visible() and single.locator(".western-planet-hit.w-selected").count() == 2
    shot("single-aspect")
    for key, label in [("harmonic12","第 12 谐波"),("harmonic13","第 13 谐波"),("draconic","龙首盘")]:
        tab(label, key)
        result = p.locator(".derived-result:visible")
        press(keyed(result.locator(".derived-wheel"), "p:chart:Moon"))
        assert result.locator("details[open] .w-selected").count()
        assert bool(result.locator("svg .western-house-number").count()) == (key=="draconic")
    tab("行运盘","transit")
    event_handoff(p.locator(".library-transit-output svg").filter(has=p.locator('[data-layer=transit]')).first)
    visit("relationship.html?module=western&record="+rid)
    host = p.locator("#result")
    for mode, inner, outer in [("compareA","A","B"),("compareB","B","A")]:
        tab("对比盘 "+inner, mode)
        wheel = host.locator(".pair-wheel")
        press(keyed(wheel, "p:"+inner+":Sun"))
        assert "落入 "+outer in host.locator(".pair-selection").inner_text()
        assert not keyed(wheel, "p:"+outer+":Sun").evaluate("e=>e.classList.contains('w-selected')")
        snap = p.evaluate("JSON.stringify(localStorage)")
        keyed(host.locator('details[data-w-panel=planet]'), "p:"+outer+":Sun").tap()
        assert keyed(wheel,"p:"+outer+":Sun").evaluate("e=>e.classList.contains('w-selected')")
        assert p.evaluate("JSON.stringify(localStorage)") == snap
        button = p.get_by_role("button",name="相位矩阵",exact=True)
        button.click()
        grid = p.locator("#pairData .w-grid-scroll").first
        for width in [320,390,430,1366]:
            p.set_viewport_size({"width":width,"height":640})
            drift = grid.evaluate("""s=>{s.scrollLeft=s.scrollTop=0;const h=s.querySelector('thead th'),r=s.querySelector('tbody th');
            const x=r.getBoundingClientRect().left,y=h.getBoundingClientRect().top;s.scrollLeft=440;s.scrollTop=130;
            return [Math.abs(r.getBoundingClientRect().left-x),Math.abs(h.getBoundingClientRect().top-y),s.scrollLeft,
            document.documentElement.scrollWidth-innerWidth]}""")
            assert max(drift[0],drift[1],drift[3])<=1,(width,drift)
            if width==320:
                assert drift[2]>100
                shot("matrix-"+mode)
        moving = grid.locator("tbody tr").evaluate_all("""rs=>rs.find(r=>r.querySelectorAll('button').length>1).querySelector('button').dataset.wkey""")
        moving = keyed(grid,moving).first
        moving.focus()
        moving.press("ArrowRight")
        assert grid.locator("button:focus").count()
        assert not moving.evaluate("b=>b===document.activeElement")
        edge = wheel.locator("line.western-cross-aspect").first.get_attribute("data-wkey")
        keyed(grid,edge).click()
        assert not p.locator("#pairData").is_visible()
        assert wheel.locator(".western-aspect.w-selected").count()==1
        assert wheel.locator(".western-planet-hit.w-selected").count()==2
    p.locator("#swap").click()
    host.locator(".pair-wheel svg").wait_for()
    assert not host.locator(".w-selected").count()
    p.get_by_role("button",name="古典",exact=True).click()
    p.get_by_role("button",name="行星状态表",exact=True).click()
    press(keyed(p.locator("#pairData"),"p:B:Moon"))
    assert keyed(host.locator(".pair-wheel"),"p:B:Moon").evaluate("e=>e.classList.contains('w-selected')")
    p.get_by_role("button",name="现代",exact=True).click()
    families=[("composite","组合"),("davison","时空"),("marksA","马盘 A"),("marksB","马盘 B")]
    derived=[(k, n if k.startswith("marks") else n+"盘") for k,n in families]
    for family,name in families:
        for suffix,phase in [("Secondary","次限"),("Tertiary","三限")]:
            derived.append((family+suffix,name+" "+phase if family.startswith("marks") else name+phase+"盘"))
    for key,label in derived+[("compositeTransit","组合行运盘"),("davisonTransit","时空行运盘")]:
        tab(label,key)
        wheel=host.locator(".derived-wheel")
        layer="行运" if key.endswith("Transit") else "chart"
        press(keyed(wheel,"p:"+layer+":Sun"))
        assert host.locator('details[open] .w-selected').count()
        if key=="composite":
            shot("composite")
        if key=="compositeTransit":
            event_handoff(wheel.locator("svg").first)
        if layer=="行运":
            press(keyed(wheel,"p:基准:Sun"))
            assert host.locator('details[open] [data-wkey="p:基准:Sun"].w-selected').count()
    p.evaluate("""localStorage.magiclore_pair_wheel_v1=JSON.stringify({Chiron:true,Ceres:true,Pallas:true,Juno:true,Vesta:true,minorAspects:true})""")
    p.reload(wait_until="domcontentloaded")
    tab("对比盘 A","compareA")
    for name in ["Chiron","Ceres","Pallas","Juno","Vesta"]:
        press(keyed(host.locator(".pair-wheel"),"p:B:"+name))
        assert keyed(host.locator("details[open]"),"p:B:"+name).first.evaluate("e=>e.classList.contains('w-selected')")
    shot("minor")
    p.set_viewport_size({"width":320,"height":640})
    p.get_by_role("button",name="相位矩阵",exact=True).click()
    grid=p.locator("#pairData .w-grid-scroll")
    grid.evaluate("g=>{g.scrollTop=120;g.scrollLeft=440}")
    assert grid.evaluate("g=>g.scrollTop>=100 && g.scrollLeft===440")
    shot("matrix-440")
    visible_edges=host.locator(".pair-wheel .western-cross-aspect").evaluate_all("ls=>ls.map(l=>l.dataset.wkey)")
    minor_edge=grid.locator('td button[data-wkey*="Chiron"]').first
    edge=minor_edge.get_attribute("data-wkey")
    minor_edge.click()
    assert host.locator(".western-planet-hit.w-selected").count()==2
    assert bool(host.locator(".western-cross-aspect.w-selected").count())==(edge in visible_edges)
    p.evaluate("localStorage.magiclore_pair_wheel_v1=JSON.stringify({Chiron:true,minorAspects:false})")
    p.reload(wait_until="domcontentloaded")
    keyed(host.locator(".pair-wheel"),"p:B:Chiron").wait_for(state="attached")
    p.get_by_role("button",name="相位矩阵",exact=True).click()
    assert not p.locator('#pairData button[data-wkey*="Chiron"]').count()
    p.locator("#pairData").get_by_text("关闭",exact=True).click()
    # Matrix selection still works when the real lines are hidden.
    p.evaluate("localStorage.magiclore_pair_wheel_v1=JSON.stringify({lines:false})")
    p.reload(wait_until="domcontentloaded")
    host.locator(".pair-wheel svg").wait_for()
    p.get_by_role("button",name="相位矩阵",exact=True).click()
    p.locator("#pairData tbody td button").first.click()
    assert not host.locator(".western-aspect").count()
    assert host.locator(".western-planet-hit.w-selected").count()==2
    assert "未绘制" in host.locator(".w-link-status").inner_text()
    p.evaluate("localStorage.magiclore_pair_wheel_v1='{}'")
    p.reload(wait_until="domcontentloaded")
    host.locator(".pair-wheel svg").wait_for()
    assert not keyed(host,"p:B:Chiron").count() and not host.locator(".w-selected").count()
    assert not errors,errors
    print(engine,"single, derived, synastry directions, swap, comparison matrix, four viewports, classical and five minor bodies passed")
    browser.close()
