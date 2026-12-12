"""Exercise all chart workspaces and optionally capture actual Chromium or WebKit pages."""
import argparse
import re
import threading
from pathlib import Path

from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--engine", choices=("chrome", "webkit"), default="chrome")
parser.add_argument("--screenshots", type=Path)
parser.add_argument("--url")
args = parser.parse_args()
if not args.url:
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
base = args.url or ("http://127.0.0.1:%d/" % server.server_port)

with sync_playwright() as pw:
    browser = pw.webkit.launch() if args.engine == "webkit" else pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(viewport={"width": 390, "height": 840}, device_scale_factor=1)
    p = ctx.new_page()
    failures = []
    p.on("pageerror", lambda e: failures.append(str(e)))

    def visit(path):
        p.goto(base + path, wait_until="domcontentloaded")
        p.wait_for_selector("body[data-ml-ready=true]", state="attached", timeout=30000)

    def shot(label, width=390, height=840):
        p.set_viewport_size({"width": width, "height": height})
        p.evaluate("window.scrollTo(0,0)")
        if args.screenshots:
            p.screenshot(path=str(args.screenshots / (label+".png")), animations="disabled", timeout=15000)

    def fit(selector):
        for width in (320, 390, 1366):
            p.set_viewport_size({"width": width, "height": 840})
            p.locator(selector).first.wait_for()
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (p.url, width)
            assert p.evaluate("""()=>[...document.querySelectorAll('.ws-header .ws-icon')].filter(e=>e.offsetWidth).every(e=>{let r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1})"""), (p.url, width)

    visit("index.html")
    a, b, pair = p.evaluate("""async()=>{
      const store=await import('./person-store.js');
      const a=store.getPerson('magiclore-default-20000101');
      const place={...a.birth.place,name:'上海市',latitude:31.23,longitude:121.47};
      const b=store.savePerson({...a,name:'测试档案 · 一份比较长的姓名',sex:'female',
        birth:{...a.birth,place,time:'18:50',date:{...a.birth.date,value:'1993-07-26',gregorian:'1993-07-26'}}});
      return [a.id,b.id,store.saveRelationship({a:a.id,b:b.id}).id]
    }""")
    shot("01-home")
    visit("index.html#profiles")
    p.wait_for_selector("#profileList")
    shot("02-profiles")
    p.locator("#newProfile").click()
    p.locator(".pe-form").wait_for()
    shot("02b-profile-editor")
    visit("index.html#settings")
    shot("03-settings",1366,900)

    for slug,page,result in [
        ("western","western_web","#wWheel svg"),
        ("bazi","bazi_web","#chart tbody"),
        ("vedic","vedic_web","#d1Chart .chart-house"),
        ("life","destiny_book_web",".nm-unified-node")
    ]:
        visit(page+".html?mlPerson="+b)
        fit(result)
        assert "1993-07-26" in p.locator(".ws-birth summary").inner_text()
        p.locator(".ws-birth summary").click()
        assert p.locator(".ws-birth").get_attribute("open") is not None
        p.locator(".ws-birth summary").click()
        shot("single-"+slug)
        if slug=="western":
            shot("desktop-single-western",1366,900)
            p.locator("#wClassical").click()
            p.get_by_role("button",name="切换命盘视图").click()
            p.get_by_role("table",name="古典行星状态表").wait_for()
            shot("single-western-classical")
            p.locator(".mw-view-switch").click()
            p.get_by_role("button",name="星盘设置").click()
            p.locator(".mw-chart-settings[open]").wait_for()
            shot("single-settings",1366,940)
            p.get_by_role("button",name="星盘设置").click()
            p.get_by_role("button",name="盘型管理").click()
            p.locator(".chart-options").wait_for()
            shot("chart-management")
            p.get_by_role("button",name="盘型管理").click()

    visit("relationship.html?record="+pair)
    fit(".pair-wheel svg")
    assert [p.input_value("#personA"),p.input_value("#personB")]==[a,b]
    shot("pair-comparison")
    shot("desktop-pair-comparison",1366,900)
    p.set_viewport_size({"width":390,"height":840})
    p.get_by_role("button",name="相位矩阵",exact=True).click()
    p.locator("#pairData table").wait_for()
    assert "B ／ A" in p.locator("#pairData table").first.inner_text()
    shot("pair-matrix")
    p.get_by_role("button",name="关闭",exact=True).click()
    p.get_by_role("button",name="古典",exact=True).click()
    assert not p.locator(".pair-wheel [data-planet-name=Uranus]").count()
    p.get_by_role("button",name="行星状态表",exact=True).click()
    assert p.locator("#pairData table").count()==2
    shot("pair-classical",1366,940)
    p.keyboard.press("Escape")
    p.get_by_role("tab",name="组合盘",exact=True).click()
    p.locator(".derived-wheel svg").wait_for()
    shot("pair-composite")
    p.get_by_role("button",name="行星状态表",exact=True).click()
    content=p.locator("#pairData").inner_text()
    assert "昼夜及得时不适用" in content and not re.search("顺行|逆行",content)
    shot("pair-composite-classical")
    p.keyboard.press("Escape")

    p.get_by_role("button",name="盘型管理").click()
    available=[
        ("compositeTransit","组合行运盘"),("compositeSecondary","组合次限盘"),("compositeTertiary","组合三限盘"),
        ("davison","时空盘"),("davisonTransit","时空行运盘"),("davisonSecondary","时空次限盘"),
        ("davisonTertiary","时空三限盘"),("marksA","马盘 A"),("marksB","马盘 B"),
        ("marksASecondary","马盘 A 次限"),("marksATertiary","马盘 A 三限"),
        ("marksBSecondary","马盘 B 次限"),("marksBTertiary","马盘 B 三限")
    ]
    for item, _ in available:
        opt=p.locator('[data-chart="'+item+'"] input')
        if opt.count() and not opt.is_checked():
            opt.check()
    p.get_by_role("button",name="盘型管理").click()
    for item, name in available:
        cross=item.endswith(("Transit","Secondary","Tertiary"))
        tab=p.get_by_role("tab",name=name,exact=True)
        tab.click()
        p.locator(".derived-wheel svg").wait_for()
        p.get_by_role("button",name="行星状态表",exact=True).click()
        p.locator("#pairData table").first.wait_for()
        if cross:
            assert "关系基准盘" in p.locator("#pairData").inner_text()
        p.keyboard.press("Escape")
        p.get_by_role("button",name="现代",exact=True).click()
        p.get_by_role("button",name="相位矩阵",exact=True).click()
        assert p.locator("#pairData table").count()==(2 if cross else 1)
        p.keyboard.press("Escape")
        p.get_by_role("button",name="古典",exact=True).click()

    p.get_by_role("tab",name="对比盘 B",exact=True).click()
    p.get_by_role("button",name="古典",exact=True).wait_for()
    assert p.locator("#layers").inner_text()=="内圈 B · 外圈 A"
    p.get_by_role("button",name="行星状态表",exact=True).click()
    assert p.locator("#pairData h3").first.inner_text().startswith("B")
    p.keyboard.press("Escape")
    for system,result in [("bazi",".pair-evidence table"),("vedic",".pair-vargas .chart-house"),("life",".nr-report")]:
        p.locator('.ml-nav a[href="?module='+system+'"]').click()
        fit(result)
        assert [p.input_value("#personA"),p.input_value("#personB")]==[a,b]
        shot("pair-"+system)
    p.get_by_role("tab",name="互补点",exact=True).click()
    assert p.get_by_role("tab",name="互补点",exact=True).get_attribute("aria-selected")=="true"
    p.locator(".ml-nav a").first.click()
    p.get_by_role("button",name="行星状态表",exact=True).wait_for()
    p.locator("#pairArchive summary").click()
    p.locator("#records").wait_for()
    shot("pair-records")
    assert not failures, failures
    print(args.engine, "eight workspaces, widths 320/390/1366, data views and persistence verified")
    browser.close()
