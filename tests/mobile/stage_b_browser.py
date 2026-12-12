"""Run from repository root with Playwright. Simulate a delayed or failed engine."""
import sys
import threading
from pathlib import Path
from stage_a_browser import Handler, ThreadingHTTPServer, sync_playwright


class Delay(Handler):
    gate = threading.Event()
    blocked = None

    def do_GET(self):
        if self.path.split('?')[0] == self.blocked:
            self.gate.wait(20)
        super().do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), Delay)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%s/" % server.server_port
charts = [
    ("western_web.html", "western_app.js", "#wWheel svg"),
    ("bazi_web.html", "bazi_app.js", "#chart tbody"),
    ("vedic_web.html", "vedic_formal_app.js", "#d1Chart > *"),
    ("destiny_book_web.html", "numerology-page.js", ".nm-unified-node"),
]
with sync_playwright() as pw:
    browser = pw.webkit.launch() if "webkit" in sys.argv else pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(viewport={"width": 320, "height": 760}, service_workers="block")
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base + "index.html")
    p.wait_for_selector("body[data-ml-ready=true]", state="attached")
    person = p.evaluate("""async()=>{
      const db=await import('./person-store.js'), people=db.listPeople();
      const original=people[0], birth={...original.birth,time:'19:20',date:{...original.birth.date,value:'1992-06-15',gregorian:'1992-06-15'}};
      return db.savePerson({...original,name:'Second',birth}).id
    }""")
    for page, engine, result in charts:
        Delay.gate.clear()
        Delay.blocked = "/" + engine
        p.goto(base + page + "?mlPerson=magiclore-default-20000101", wait_until="commit")
        p.wait_for_selector('.mc-mode-row [aria-selected=true]', timeout=7000)
        assert not p.locator(".ml-startup").count()
        assert p.locator(".ml-nav a").count() == 4
        assert p.locator(".ml-nav a").last.is_visible()
        p.select_option(".mc-person-row select", person)
        assert p.evaluate("id=>[...document.querySelectorAll('.ml-nav a')].every(a=>a.href.includes(id))", person)
        assert not p.evaluate("document.body.dataset.mlReady")
        if page.startswith("vedic"):
            p.locator(".vm-tabs button").nth(1).click()
        if page.startswith("western"):
            p.locator(".mc-mode-row [role=tab]").nth(1).click()
        Delay.gate.set()
        p.wait_for_selector("body[data-ml-ready=true]", state="attached")
        if page.startswith("vedic"):
            p.wait_for_selector('.vm-tabs [data-key=D9][aria-selected=true]')
        if page.startswith("western"):
            p.wait_for_function("location.hash==='#transit'")
            p.wait_for_selector(".finance-scan",state="attached")
            p.locator(".mc-mode-row [role=tab]").first.click()
        p.wait_for_selector(result)
        assert p.input_value(".mc-person-row select") == person
        assert p.evaluate("""()=> (window.magicLoreBazi?.getInput()||window.magiccatAstrology?.getInput()||{date:document.getElementById('birthDate').value}).date""") == "1992-06-15"
        if page.startswith("bazi"):
            assert not p.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('bazi_methods.js'))")
            p.locator(".bm-tabs button").last.click()
            p.wait_for_selector("#baziReading")
            p.locator(".bm-tabs button").first.click()
        for width in (320, 390, 1366):
            p.set_viewport_size({"width":width, "height":800})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (page,width)
        print(page,"early controls, latest selection, layout OK",flush=True)
    p.goto(base+"relationship.html")
    p.select_option("#personA","magiclore-default-20000101")
    p.select_option("#personB",person)
    for module in ["western","bazi","vedic","life"]:
        p.locator('.ml-nav a[href="?module='+module+'"]').click()
        p.wait_for_selector({"western":".pair-wheel svg","life":".nr-report"}.get(module,".pair-evidence table"))
        for width in (320,390,1366):
            p.set_viewport_size({"width":width,"height":800})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (module,width)
    print("all relationship layouts OK")
    p.route("**/western_app.js*",lambda route:route.abort())
    p.goto(base+"western_web.html")
    p.wait_for_selector(".mc-status button",timeout=5000)
    p.unroute("**/western_app.js*")
    p.locator(".mc-status button").click()
    p.wait_for_selector("#wWheel svg")
    assert not errors, errors
    print("engine failure and retry OK")
    if "webkit" not in sys.argv:
        p = browser.new_page()
        for page, engine, result in charts:
            p.goto(Path(page).resolve().as_uri())
            p.wait_for_selector("body[data-ml-ready=true]",state="attached",timeout=8000)
            p.wait_for_selector(result,timeout=8000)
            print(page,"file preview OK")
    browser.close()
