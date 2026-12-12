"""Run from the repo root with Python Playwright and Chrome installed."""
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "application/javascript"}
    version = b"first"

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/sw.js":
            body = re.sub(b"const VERSION='[^']+'", b"const VERSION='" + type(self).version + b"'", Path("sw.js").read_bytes(), count=1)
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()


def exercise(ctx, base, upgrade=False):
    first = "magiclore-default-20000101"
    shared = "localStorage.magiclore_people_v1"
    journal = "localStorage.magiclore_people_recovery_v1"
    errors = []
    a, b = ctx.new_page(), ctx.new_page()
    for page in (a, b):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""window.peopleEvents=0;
          addEventListener('storage',e=>{if(e.key==='magiclore_people_v1')peopleEvents++})""")

    def visit(page, path):
        page.goto(base + path, wait_until="domcontentloaded", timeout=90000)
        try:
            page.wait_for_selector("body[data-ml-ready=true]", state="attached", timeout=15000)
        except Exception:
            print(page.url, page.locator("body").inner_text()[:160], errors)
            raise

    def single(page, person):
        page.wait_for_selector("body[data-mc-profile=ready]", state="attached")
        assert page.input_value(".mc-person-row select") == person, page.url

    def pair(page, left, right, module="western"):
        selector = {"life": ".nr-report", "western": ".pair-wheel svg"}.get(module, ".pair-evidence table")
        page.wait_for_selector(selector, state="attached", timeout=45000)
        assert [page.input_value("#personA"), page.input_value("#personB")] == [left, right]

    visit(a, "index.html")
    a.wait_for_function("!!navigator.serviceWorker.controller", timeout=90000)
    second, third, record = a.evaluate("""async()=>{
      const db=await import('./person-store.js'), p=db.ensureDefaultPerson()||db.getPerson('magiclore-default-20000101');
      const q=db.savePerson({...p,name:'Second',sex:'female'}), r=db.savePerson({...p,name:'Third'});
      const pair=db.saveRelationship({a:p.id,b:q.id});
      return [q.id,r.id,pair.id]
    }""")
    visit(a, "western_web.html?mlPerson=" + second + "#report")
    visit(b, "western_web.html?mlPerson=" + first + "#report")
    single(a, second)
    single(b, first)
    a.evaluate("window.originalWheel=document.querySelector('#wWheel svg')")
    b.evaluate("""async id=>{
      const db=await import('./person-store.js'), p=db.getPerson(id);
      p.birth.time='15:30';db.savePerson({...p,name:'Edited'},id)
    }""", first)
    a.wait_for_function("document.querySelector('.mc-person-row select').innerText.includes('Edited')")
    assert a.evaluate("originalWheel && originalWheel.isConnected")
    a.evaluate("""async id=>{
      const db=await import('./person-store.js'), p=db.getPerson(id);
      p.birth.time='18:45';db.savePerson({...p,name:'Changed'},id)
    }""", first)
    b.wait_for_function("window.magiccatAstrology.getInput().time.startsWith('18:45')")
    before = a.evaluate(journal)
    for _ in range(3):
        a.select_option(".mc-person-row select", second)
    b.reload(wait_until="domcontentloaded")
    single(b, first)
    a.wait_for_timeout(300)
    assert a.evaluate("peopleEvents") == 1
    assert b.evaluate("peopleEvents") == 0
    assert a.evaluate(journal) == before
    print("Independent selections, selective sync, repeated choice and refresh OK", flush=True)
    for i in [1, 2, 3, 0]:
        link = a.locator(".ml-nav a").nth(i)
        target = link.get_attribute("href")
        link.click()
        a.wait_for_url("**/" + target)
        a.wait_for_selector("body[data-ml-ready=true]", state="attached")
        single(a, second)
    assert a.evaluate(journal) == before
    a.evaluate("async()=> (await import('./person-store.js')).recoverProfiles()")
    b.wait_for_function("window.magiccatAstrology.getInput().time.startsWith('15:30')")
    visit(a, "relationship.html?record=" + record)
    visit(b, "relationship.html?record=" + record)
    pair(a, first, second)
    pair(b, first, second)
    a.click("#swap")
    pair(a, second, first)
    b.select_option("#personB", third)
    pair(b, first, third)
    b.click("#save")
    b.wait_for_function("document.querySelector('#records').value.startsWith('pair:')")
    a.reload(wait_until="domcontentloaded")
    pair(a, second, first)
    assert a.input_value("#records") == "pair:" + record
    assert a.evaluate("JSON.parse("+shared+").pairs[0].a") == first
    b.evaluate("""async id=>{
      const db=await import('./person-store.js');
      db.savePerson({...db.getPerson(id),name:'Updated'},id)
    }""", first)
    a.wait_for_function("document.querySelector('#personB').selectedOptions[0].textContent==='Updated'")
    assert not a.evaluate("localStorage.getItem('magiclore_pair_scene_v1')")
    archive = a.evaluate(shared)
    imported = b.evaluate("""async()=>{
      const db=await import('./person-store.js'), backup=db.exportProfiles();
      const data=JSON.parse(backup.peopleRaw);
      data.records.push({...data.records[0],id:'imported-person',name:'Imported'});
      backup.peopleRaw=JSON.stringify(data);
      backup.stores.relationship=JSON.stringify([{isoA:'1990-05-12',isoB:'1995-08-18',generatedYear:2026}]);
      await db.importProfiles(JSON.stringify(backup));
      return localStorage.magiclore_people_recovery_v1;
    }""")
    a.wait_for_function("document.querySelector('#personB').innerText.includes('Imported')")
    visit(a, "western_web.html?mlPerson=imported-person#report")
    single(a, "imported-person")
    a.reload(wait_until="domcontentloaded")
    single(a, "imported-person")
    assert a.evaluate(journal) == imported
    b.evaluate("async()=> (await import('./person-store.js')).recoverProfiles()")
    a.wait_for_function("!document.querySelector('.mc-person-row select').value")
    assert a.evaluate(shared) == archive
    assert not a.evaluate("localStorage.getItem('destiny_relationship_archives_v1')")
    a.select_option(".mc-person-row select", second)
    single(a, second)
    visit(a, "relationship.html")
    pair(a, second, first)
    snapshot = a.evaluate("[localStorage.magiclore_people_v1,localStorage.magiclore_people_recovery_v1]")
    print("All single modules, edit recovery, independent pairs and swap OK", flush=True)
    def cycle():
        for module in ["bazi", "vedic", "life", "western"]:
            a.locator('.ml-nav a[href="?module='+module+'"]').click()
            pair(a, second, first, module)
    cycle()
    pair(b, first, third)
    if upgrade:
        Handler.version = b"second"
        a.evaluate("async()=>{await (await navigator.serviceWorker.ready).update()}")
        for page in (a,b):
            page.wait_for_selector("#mlUpdate button", timeout=90000)
        b.evaluate("window.keepDraft=true")
        with a.expect_navigation(wait_until="domcontentloaded"):
            a.locator("#mlUpdate button").first.click()
        pair(a, second, first)
        b.wait_for_function("caches.keys().then(keys=>keys.some(k=>k.endsWith('second-core'))&&!keys.some(k=>k.endsWith('first-core')))")
        assert b.evaluate("window.keepDraft")
        with b.expect_navigation(wait_until="domcontentloaded"):
            b.locator("#mlUpdate button").first.click()
        pair(b, first, third)
        print("Two-tab upgrade and deferred reload OK", flush=True)
    ctx.set_offline(True)
    for path in ["western_web.html", "bazi_web.html", "vedic_web.html", "destiny_book_web.html"]:
        visit(a, path)
        single(a, second)
    visit(a, "relationship.html")
    pair(a, second, first)
    cycle()
    visit(a, "index.html#profiles")
    a.wait_for_selector("#profileList")
    assert a.evaluate("[localStorage.magiclore_people_v1,localStorage.magiclore_people_recovery_v1]") == snapshot
    assert not errors, errors
    print("Online/offline single + pair 4/4, archives and undo unchanged", flush=True)


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        context = browser.new_context(viewport={"width": 390, "height": 820}, is_mobile=True)
        exercise(context, "http://127.0.0.1:%s/" % server.server_port, upgrade=True)
        browser.close()
