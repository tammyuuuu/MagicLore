"""Run from project root with Python Playwright, --engine chrome|webkit --screenshots DIR."""
import argparse
import threading
import time
from pathlib import Path
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--engine", choices=["chrome", "webkit"], default="chrome")
parser.add_argument("--screenshots", type=Path, required=True)
args = parser.parse_args()
args.screenshots.mkdir(parents=True, exist_ok=True)
class Delayed(Handler):
    def do_GET(self):
        if "/minor/v1/" in self.path:
            time.sleep(.09)
        super().do_GET()
server = ThreadingHTTPServer(("127.0.0.1", 0), Delayed)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as pw:
    browser = pw.webkit.launch() if args.engine == "webkit" else pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(viewport={"width":390,"height":840})
    page = ctx.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: requests.append(req.url) if "/minor/v1/" in req.url else None)
    def go(path):
        page.goto(base+path)
        page.wait_for_selector("body[data-ml-ready=true]",state="attached")
    def shot(name):
        page.screenshot(path=str(args.screenshots/(args.engine+"-"+name+".png")))
    go("index.html")
    pair = page.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');
        const b=db.savePerson({...a,name:'测试乙',birth:{...a.birth,time:'18:00',date:{...a.birth.date,value:'1993-07-26',gregorian:'1993-07-26'}}});
        return db.saveRelationship({a:a.id,b:b.id}).id}""")
    person="western_web.html?mlPerson=magiclore-default-20000101"
    go(person)
    page.locator("#wWheel svg").first.wait_for()
    assert requests==[]
    page.get_by_role("button",name="星盘设置").click()
    names=["Chiron","Ceres","Pallas","Juno","Vesta"]
    for name in names+["minorAspects"]:
        page.locator(f'input[data-display="{name}"]').first.check()
    page.locator('#wWheel [data-planet-name=Vesta]').wait_for(state="attached")
    assert len(requests)==1,requests
    shot("settings")
    page.get_by_text("特殊天体星历与离线下载",exact=True).first.click()
    shot("offline")
    page.get_by_role("button",name="下载完整离线星历").first.click()
    page.get_by_role("button",name="取消下载").first.click()
    page.get_by_text("已暂停，可继续下载",exact=False).first.wait_for()
    page.get_by_role("button",name="检查或继续下载").first.click()
    page.get_by_text("31/31 已校验",exact=False).first.wait_for(timeout=60000)
    page.get_by_role("button",name="星盘设置").click()
    page.evaluate("scrollTo(0,0)")
    for width in (320,390,1366):
        page.set_viewport_size({"width":width,"height":860})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        shot("natal-"+str(width))
    page.get_by_role("button",name="切换命盘视图").click()
    page.locator("#wWheel table[aria-label='主要相位矩阵'] [aria-label=凯龙星]").first.wait_for()
    shot("matrix")
    page.locator("#wWheel .wheel-params summary").click()
    page.locator("#wWheel .wheel-params").scroll_into_view_if_needed()
    shot("parameters")
    page.set_viewport_size({"width":390,"height":840})
    page.get_by_role("tab",name="次限盘",exact=True).click()
    page.locator(".derived-wheel [data-planet-name=Chiron]").first.wait_for()
    shot("secondary")
    page.get_by_role("button",name="盘型管理").click()
    for key in ["tertiary","sky","lunar","solarArc","draconic","twelfth","thirteenth","harmonic12","harmonic13"]:
        page.locator(f'[data-chart="{key}"] input').check()
    page.get_by_role("button",name="盘型管理").click()
    for kind in ["三限盘","天象盘","日返盘","月返盘","日弧盘","龙首盘","古典十二分","古典十三分","第 12 谐波","第 13 谐波"]:
        page.get_by_role("tab",name=kind,exact=True).click()
        page.locator(".derived-wheel [data-planet-name=Vesta]").wait_for()
        page.get_by_text("行星及交点参数",exact=True).click()
        assert "灶神星" in page.locator(".derived-result table").first.inner_text()
    page.get_by_role("tab",name="行运盘",exact=True).click()
    page.locator(".library-transit-form").evaluate("(form)=>form.requestSubmit()")
    page.wait_for_function("document.querySelectorAll('.library-transit-output [data-planet-name=Vesta]').length>=2")
    page.get_by_role("tab",name="重置盘",exact=True).click()
    form=page.locator(".relocation-form")
    form.get_by_role("textbox",name="重置城市地点名称").wait_for()
    form.get_by_placeholder("输入地点名称").fill("上海")
    coords=form.locator('input[type=number]')
    coords.nth(0).fill("31.23")
    coords.nth(1).fill("121.47")
    form.evaluate("(form)=>form.requestSubmit()")
    # The compact workspace retains the destination panel and removes its duplicate natal panel.
    page.locator(".relocation-output .chart-paper [data-planet-name=Vesta]").wait_for(state="attached")
    assert page.evaluate("""async()=>{
      const api=window.magiccatAstrology,input=api.getInput();
      const chart=api.relocation(input,{latitude:31.23,longitude:121.47,place:'上海'}).relocated;
      const enriched=await MagicLoreMinor.extendChart(chart,['Vesta'],false);
      const row=[...document.querySelectorAll('.relocation-output table[aria-label=星体参数] tr')].find(r=>r.cells[0].textContent==='灶神星');
      return row.cells[2].textContent===enriched.planets.at(-1).house+' 宫';
    }""")
    go("relationship.html?record="+pair)
    page.locator(".pair-wheel svg").wait_for()
    assert not page.locator(".pair-wheel [data-planet-name=Chiron]").count()
    page.get_by_role("button",name="盘面与相位设置").click()
    for name in names+["minorAspects"]:
        page.locator(f'input[data-display="{name}"]').first.check()
    page.wait_for_function("document.querySelectorAll('.pair-wheel [data-planet-name=Vesta]').length===2")
    page.get_by_role("button",name="盘面与相位设置").click()
    page.evaluate("scrollTo(0,0)")
    shot("comparison")
    page.get_by_role("tab",name="对比盘 B",exact=True).click()
    page.wait_for_function("document.querySelectorAll('.pair-wheel [data-planet-name=Vesta]').length===2")
    for label in ["时空盘","马盘 A","马盘 B"]:
        page.get_by_role("tab",name=label,exact=True).click()
        page.locator(".derived-wheel [data-planet-name=Vesta]").wait_for()
    page.get_by_role("tab",name="组合盘",exact=True).click()
    page.locator(".derived-wheel [data-planet-name=Vesta]").wait_for()
    shot("composite")
    page.get_by_role("button",name="盘型管理").click()
    for opt in page.locator('.chart-options [data-chart] input').all():
        opt.check()
    page.get_by_role("button",name="盘型管理").click()
    for family in ["组合","时空","马盘 A","马盘 B"]:
        for rate in ["次限","三限"]:
            label=(family+" "+rate) if family.startswith("马盘") else (family+rate+"盘")
            page.get_by_role("tab",name=label,exact=True).click()
            page.locator(".derived-wheel [data-planet-name=Chiron]").first.wait_for()
            page.get_by_role("button",name="相位矩阵",exact=True).click()
            assert "凯龙星" in page.locator("#pairData").inner_text()
            page.keyboard.press("Escape")
    for label in ["组合行运盘","时空行运盘"]:
        page.get_by_role("tab",name=label,exact=True).click()
        page.wait_for_function("document.querySelectorAll('.derived-wheel [data-planet-name=Vesta]').length===2")
    page.get_by_role("button",name="古典",exact=True).click()
    page.wait_for_function("!document.querySelector('.derived-wheel [data-planet-name=Vesta]')")
    ctx.set_offline(True)
    go(person)
    page.get_by_role("tab",name="本命盘",exact=True).click()
    page.locator("#wWheel [data-planet-name=Chiron]").wait_for(state="attached")
    ctx.set_offline(False)
    page.evaluate("""async()=>{const cache=await caches.open((await caches.keys()).find(k=>k.endsWith('optional-minor-v1')));
      const url=(await cache.keys()).find(r=>r.url.includes('/1990-')||r.url.includes('/2000-'));
      await cache.put(url,new Response('damaged'));}""")
    # Force a full verification pass, including the deliberately corrupted decade.
    before=len(requests)
    count=page.evaluate("MagicLoreMinor.download(new AbortController().signal,()=>{})")
    assert count==31 and len(requests)==before+1
    if args.engine=="chrome":
        page.goto(Path("western_web.html").resolve().as_uri())
        page.locator("#wWheel .western-main-wheel").wait_for()
        page.get_by_role("button",name="星盘设置").click()
        page.locator('input[data-display=Chiron]').first.check()
        page.locator('#wWheel [data-planet-name=Chiron]').wait_for(state="attached")
    # Isolate failures from the successful persistent-cache context.
    fault=browser.new_context(service_workers="block",viewport={"width":320,"height":780})
    f=fault.new_page()
    f.on("pageerror",lambda error: errors.append(str(error)))
    f.goto(base+person)
    f.locator("#wWheel .western-main-wheel").wait_for()
    pending=[]
    f.route("**/minor/v1/*.js",lambda route: pending.append(route))
    f.get_by_role("button",name="星盘设置").click()
    box=f.locator('input[data-display=Chiron]').first
    box.check()
    for _ in range(80):
        if pending: break
        f.wait_for_timeout(50)
    assert pending
    box.uncheck()
    pending.pop().fulfill(status=503,body="offline")
    f.wait_for_timeout(100)
    assert not f.locator("#wWheel [data-planet-name=Chiron],#wWheel button:text-is('重试')").count()
    box.check()
    for _ in range(80):
        if pending: break
        f.wait_for_timeout(50)
    pending.pop().fulfill(status=200,body="corrupt")
    retry=f.locator("#wWheel button",has_text="重试")
    retry.wait_for()
    f.unroute("**/minor/v1/*.js")
    retry.click()
    f.locator("#wWheel [data-planet-name=Chiron]").wait_for(state="attached")
    fault.close()
    assert not errors,errors
    print(args.engine,"passed; requests",len(requests))
    browser.close()
