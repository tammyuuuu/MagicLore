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
  if not panel.evaluate('d=>d.open'):panel.locator('summary').first.click()
  panel.get_by_label('开始日期 UTC').fill('2024-07-01')
  panel.get_by_label('结束日期 UTC（不含）').fill('2024-10-01')
  return panel
 def run(panel):
  t=time.perf_counter()
  panel.get_by_text('搜索事件',exact=True).click()
  timeout=120000 if panel.get_by_label('行运星体').input_value()=='group' else 20000
  try:panel.locator('li button').first.wait_for(timeout=timeout)
  except Exception:
   print('worker status',panel.locator('[role=status]').inner_text(),'values',panel.locator('input').evaluate_all('ns=>ns.map(n=>[n.value,n.type,n.valueAsNumber])'),'errors',errors,'requests',requests[-3:],flush=True);raise
  print('search ms',round((time.perf_counter()-t)*1000),panel.locator('[role=status]').inner_text(),flush=True)
 def tab(label,key):
  item=p.get_by_role('tab',name=label,exact=True)
  if not item.count():
   manage=p.get_by_role('button',name='盘型管理');manage.click()
   p.locator('[data-chart="'+key+'"] input').check();manage.click()
  item.click()
 def search_mode(panel,mode,body,begin,end):
  panel.get_by_label('开始日期 UTC').fill(begin)
  panel.get_by_label('结束日期 UTC（不含）').fill(end)
  panel.get_by_label('搜索模式').select_option(mode)
  panel.get_by_label('行运星体').select_option(body)
  run(panel)
 def verify_minor(panel):
  search_mode(panel,'minor','Ceres','2019-12-01','2020-08-01')
  assert '谷神星' in panel.locator('li button').first.inner_text()
  panel.locator('li button').first.click()
  assert '已回到' in panel.locator('[role=status]').inner_text() and '黄经' in panel.locator('[role=status]').inner_text()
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
 # Exercise both layers on a real relationship chart and the joint Worker.
 tab('组合行运盘','compositeTransit');p.locator('.derived-wheel svg').first.wait_for();panel=events()
 p.set_viewport_size({'width':320,'height':750})
 mode=panel.get_by_label('搜索模式')
 mode.select_option('candidate')
 assert mode.evaluate("""s=>{const c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(s).font;
 return c.measureText(s.selectedOptions[0].text).width+32<s.clientWidth}""")
 panel.get_by_label('事件类别').select_option('station')
 panel.get_by_label('开始日期 UTC').fill('2005-05-19')
 panel.get_by_label('结束日期 UTC（不含）').fill('2005-05-20')
 for name in ['Neptune','group']:
  panel.get_by_label('行运星体').select_option(name)
  panel.get_by_text('搜索事件',exact=True).click()
  warning=panel.locator('details').filter(has_text='可能有未确认的临界命中').first
  warning.locator('summary').wait_for()
  if not warning.evaluate('d=>d.open'):warning.locator('summary').click()
  for kind in ['模型驻点','盘面顺逆转换']:
   assert '区间外模型时刻' in warning.get_by_text('海王星 · '+kind,exact=False).inner_text()
  assert panel.locator('li').count()==0
 assert '系统质心（9）' in panel.text_content()
 shot('motion-boundary')
 panel.get_by_label('事件类别').select_option('all')
 search_mode(panel,'candidate','group','2000-01-01','2025-01-01')
 assert ' 至 ' in panel.locator('li p').first.inner_text()
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 panel.locator('li button').first.click();assert '已回到' in panel.locator('[role=status]').inner_text()
 shot('slow-candidates')
 panel.get_by_text('搜索事件',exact=True).click()
 panel.get_by_text('取消搜索',exact=True).click()
 p.wait_for_timeout(250);assert panel.locator('[role=status]').inner_text()=='已取消搜索。'
 # A brand-new browser profile has no optional decades until explicitly used.
 assert not any('/minor/v1/' in r for r in requests)
 p.evaluate("localStorage.setItem('magiclore_pair_wheel_v1',JSON.stringify({Ceres:true}))")
 p.reload()
 for key,label in [('compositeTransit','组合行运盘'),('davisonTransit','时空行运盘')]:
  tab(label,key);p.locator('.derived-wheel svg').first.wait_for()
  panel=events();verify_minor(panel)
  p.locator('.derived-wheel [data-planet-name=Ceres]').first.wait_for(state='attached')
 p.goto(western)
 p.evaluate("localStorage.setItem('magiclore_wheel_v1',JSON.stringify({Ceres:true}))")
 p.reload();tab('行运盘','transit');p.locator('.library-transit-output svg').first.wait_for()
 panel=events();verify_minor(panel);shot('minor-ingress')
 p.locator('.library-transit-output [data-planet-name=Ceres]').first.wait_for(state='attached')
 if not args.webkit:
  c=ctx.new_cdp_session(p);c.send('Network.enable');c.send('Network.setCacheDisabled',{'cacheDisabled':True})
 server.shutdown();server.server_close()
 ctx.set_offline(True);p.goto(western)
 p.locator('body[data-mc-profile=ready]').wait_for(state='attached')
 tab('行运盘','transit');p.locator('.library-transit-output svg').first.wait_for()
 panel=events();run(panel)
 verify_minor(panel)
 # 2030s were never requested. No partial results after an offline preflight failure.
 panel.get_by_label('开始日期 UTC').fill('2033-01-01')
 panel.get_by_label('结束日期 UTC（不含）').fill('2033-08-01')
 panel.get_by_text('搜索事件',exact=True).click()
 panel.locator('[role=status]').filter(has_text='年代包').wait_for(timeout=45000)
 assert not panel.locator('li button').count()
 verify_minor(panel)
 assert not errors,errors
 print('offline search OK',engine)
 browser.close()
