import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SearchSunLongitude} from 'astronomy-engine';
import {annualSearch} from '../../src/bazi/ui/solarSearchCache.js';
import {MONTH_TERMS,termsForYear} from '../../src/bazi/core/solarTerms.js';

test('年度节气缓存逐项保持原时间，返回副本，容量受限且命中刷新顺序',()=>{
  let calls=0;
  const search=annualSearch((...args)=>{calls++;return SearchSunLongitude(...args);},2);
  function check(year){
    const expected=termsForYear(year);
    for(const {longitude,approx:[month,day]} of MONTH_TERMS){
      const start=new Date(Date.UTC(year,month-1,day));
      const result=search(longitude,start,12);
      assert.equal(+result.date,+expected.find(term=>term.longitude===longitude).instant);
      result.date.setUTCFullYear(1800);
    }
  }
  check(1999);check(2000);check(1999);assert.equal(calls,24);
  check(2001);check(1999);assert.equal(calls,36);
  check(2000);assert.equal(calls,48);
});

test('升级清单包含实际入口及页面样式，按需资源不随基础排盘预下载',()=>{
  const {modules}=JSON.parse(readFileSync(new URL('../../asset-manifest.json',import.meta.url)));
  for(const [page,files] of Object.entries(modules)){
    assert.ok(files.includes(page==='relationship.html'?'relationship.web.js':'module-mobile.web.js'));
    assert.equal(files.filter(name=>name.endsWith('-page.css')).length,1);
    for(const name of ['app.js','module-mobile.js','person-store.js','western-derived.js','bazi_methods.js','bazi_judgment.js','civil-offset.js']){
      assert.ok(!files.includes(name),page+' '+name);
    }
  }
});
