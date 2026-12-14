"""Chrome/WebKit event timeline, cancellations, exact-instant handoff and offline repeat."""
import argparse,datetime,re,threading,time
from pathlib import Path
from stage_a_browser import Handler,ThreadingHTTPServer,sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('output',type=Path)
parser.add_argument('--webkit',action='store_true')
args=parser.parse_args()
args.output.mkdir(exist_ok=True,parents=True)
class EventServer(ThreadingHTTPServer):
 request_queue_size=128
server=EventServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
 browser=pw.webkit.launch() if args.webkit else pw.chromium.launch(channel='chrome')
 ctx=browser.new_context(viewport={'width':390,'height':840})
 p=ctx.new_page();errors=[];requests=[]
 p.on('pageerror',lambda error:errors.append(str(error)))
 p.on('console',lambda m:print('console',m.text[:160],flush=True) if m.type=='error' else None)
 ctx.on('request',lambda r:requests.append(r.url))
 engine=browser.browser_type.name
 def shot(name):p.screenshot(path=args.output/f'{engine}-{name}.png')
 def events():
  panel=p.locator('details.event-search:visible').filter(has=p.get_by_text('行运事件时间线',exact=True)).first
  panel.locator('summary').first.click()
  panel.get_by_label('开始日期 UTC').fill('2024-07-01')
  panel.get_by_label('结束日期 UTC（不含）').fill('2024-10-01')
  return panel
 def run(panel):
  t=time.perf_counter()
  panel.get_by_text('搜索事件',exact=True).click()
  try:panel.locator('li button').first.wait_for(timeout=20000)
  except Exception:
   print('worker status',panel.locator('[role=status]').inner_text(),'values',panel.locator('input').evaluate_all('ns=>ns.map(n=>[n.value,n.type,n.valueAsNumber])'),'errors',errors,'requests',requests[-3:],flush=True);raise
  print('search ms',round((time.perf_counter()-t)*1000),panel.locator('[role=status]').inner_text(),flush=True)
 def tab(label,key):
  item=p.get_by_role('tab',name=label,exact=True)
  if not item.count():
   manage=p.get_by_role('button',name='盘型管理');manage.click()
   p.locator('[data-chart="'+key+'"] input').check();manage.click()
  item.click()
 p.goto(url+'index.html');p.wait_for_function('!!navigator.serviceWorker.controller',timeout=90000)
 rid=p.evaluate("""async()=>{const db=await import('./person-store.js'),a=db.getPerson('magiclore-default-20000101');const b=db.savePerson({...a,name:'事件乙',birth:{...a.birth,time:'18:00'}});return db.saveRelationship({a:a.id,b:b.id}).id}""")
 western=url+'western_web.html?mlPerson=magiclore-default-20000101'
 p.goto(western);p.locator('#wWheel svg').first.wait_for()
 tab('行运盘','transit');p.locator('.library-transit-output svg').first.wait_for()
 assert not any('western-event' in r for r in requests)
 panel=events()
 run(panel);shot('single')
 panel.locator('li button').first.evaluate("b=>b.scrollIntoView({block:'center'})");shot('timeline')
 panel.get_by_label('结果类型').select_option('exact')
 panel.get_by_label('行运方向').select_option('1')
 assert panel.locator('li button').count()>0
 panel.locator('li button').first.click();assert '已回到' in panel.locator('[role=status]').inner_text()
 stamp=re.search(r'已回到 (\S+)',panel.locator('[role=status]').inner_text())[1]
 actual=datetime.datetime.fromisoformat(stamp.replace('Z','+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=8)))
 assert p.locator('[name=transitDate]').input_value()==actual.date().isoformat()
 assert p.locator('[name=transitTime]').input_value()==actual.strftime('%H:%M:%S')
 p.locator('.library-transit-output svg').first.wait_for()
 panel.get_by_label('结束日期 UTC（不含）').fill('2048-01-01')
 p.evaluate("window.g32ticks=0;window.g32clock=setInterval(()=>window.g32ticks++,50)")
 start_long=time.perf_counter();panel.get_by_text('搜索事件',exact=True).click()
 p.wait_for_function("document.querySelector('details.event-search [role=status]').textContent.startsWith('共 ')",timeout=120000)
 ticks=p.evaluate("clearInterval(window.g32clock);window.g32ticks")
 assert ticks>0
 print('long search ms',round((time.perf_counter()-start_long)*1000),'50ms UI ticks',ticks,flush=True)
 for width in (320,390,430,1366):
  p.set_viewport_size({'width':width,'height':840})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if width==320:shot('narrow')
 panel.get_by_label('结束日期 UTC（不含）').fill('2048-01-01')
 panel.get_by_text('搜索事件',exact=True).click()
 panel.get_by_text('取消搜索',exact=True).click()
 p.wait_for_timeout(350);assert panel.locator('[role=status]').inner_text()=='已取消搜索。'
 panel.get_by_text('搜索事件',exact=True).click()
 tab('本命盘','natal')
 tab('行运盘','transit')
 assert not p.locator('details.event-search:visible').first.evaluate('d=>d.open')
 for label,key in [('日返盘','solar'),('月返盘','lunar')]:
  tab(label,key)
  history=p.locator('.event-search:visible').filter(has_text='已算返照时间线')
  history.locator('summary').click()
  first=history.locator('li button').first.inner_text()
  p.locator('.derived-page:visible form').get_by_text('下一步' if key=='solar' else '下次月返',exact=True).click()
  p.wait_for_function("document.querySelectorAll('.derived-page details.event-search li button').length>=2")
  history.get_by_role('button',name=first,exact=True).click()
  p.locator('.derived-result .ws-convention').first.wait_for()
  assert first[:19] in p.locator('.derived-result .ws-convention').first.text_content(), (first,p.locator('.derived-result .ws-convention').first.text_content())
  shot(key)
 p.goto(url+'relationship.html?module=western&record='+rid);p.locator('.pair-wheel svg').first.wait_for()
 for key,label in [('compositeTransit','组合行运盘'),('davisonTransit','时空行运盘')]:
  tab(label,key);p.locator('.derived-wheel svg').first.wait_for()
  panel=events();run(panel);shot(key)
  panel.locator('li button').first.click();assert '已回到' in panel.locator('[role=status]').inner_text()
  stamp=re.search(r'已回到 (\S+)',panel.locator('[role=status]').inner_text())[1]
  assert stamp[:19] in p.locator('.derived-result .ws-convention').first.text_content()
  assert '内圈关系基准盘' in p.locator('.derived-result').inner_text()
  form=p.locator('.ws-targets:visible')
  form.locator('[name=date]').fill('2024-01-31')
  form.get_by_text('计算'+label,exact=True).click()
  form.get_by_label('时间步长').select_option('month')
  form.get_by_text('下一步',exact=True).click()
  p.wait_for_timeout(350)
  panel.locator('li button').first.click()
  date=form.locator('[name=date]').input_value()
  status=panel.locator('[role=status]')
  assert '巨蟹座' in status.inner_text() and '12:50:13.000Z' in status.inner_text()
  panel.get_by_text('查看事件后一秒',exact=True).click()
  assert '狮子座' in status.inner_text() and '12:50:14.000Z' in status.inner_text()
  assert form.locator('[name=time]').input_value()=='12:50:14'

  form.get_by_text('下一步',exact=True).click()
  p.wait_for_timeout(350)
  assert date=='2024-07-02'
  assert form.locator('[name=date]').input_value()=='2024-08-02'
  form.get_by_text('上一步',exact=True).click()
  assert form.locator('[name=date]').input_value()=='2024-07-02'
  form.get_by_label('时间步长').select_option('year')
  form.get_by_text('下一步',exact=True).click()
  assert form.locator('[name=date]').input_value()=='2025-07-02'
 tab('对比盘 A','compareA')
 if not args.webkit:
  c=ctx.new_cdp_session(p);c.send('Network.enable');c.send('Network.setCacheDisabled',{'cacheDisabled':True})
 server.shutdown();server.server_close()
 ctx.set_offline(True);p.goto(western)
 p.locator('body[data-mc-profile=ready]').wait_for(state='attached')
 tab('行运盘','transit');p.locator('.library-transit-output svg').first.wait_for()
 panel=events();run(panel)
 assert not errors,errors
 print('offline search OK',engine)
 browser.close()
