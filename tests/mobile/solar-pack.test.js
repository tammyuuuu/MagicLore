import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solarFile} from '../../src/western/solarVersion.js';
import {loadSolarTable} from '../../src/western/solarTable.js';

test('independent optional cache • coalesced requests, corrupt body, offline and quota failures',async t=>{
  const body=readFileSync(new URL('../../'+solarFile,import.meta.url),'utf8');
  const root='https://example.invalid/MagicLore/';
  const valid=new Response(body);
  Object.assign(globalThis,{document:{baseURI:root+'western_web.html'},location:{protocol:'https:'}});
  let deletes=0,puts=0,hits=0;
  globalThis.caches={open:async name=>{
    assert.equal(name,'magiclore-%2FMagicLore%2F-optional-solar');
    return {
      match:async()=>new Response('damaged'),
      delete:async url=>{assert.equal(url.href,root+solarFile);deletes++;},
      put:async()=>{puts++;throw new Error('quota');}
    };
  }};
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;delete globalThis.caches;delete globalThis.location;delete globalThis.document;});
  globalThis.fetch=async url=>{
    assert.equal(url.href,root+solarFile);
    hits++;
    if(hits===1)throw Error('offline');
    return hits===2?new Response(body.slice(0,150)):valid;
  };
  const first=loadSolarTable();
  assert.equal(loadSolarTable(),first);
  await assert.rejects(first,/offline/);
  await assert.rejects(loadSolarTable(),/格式/);
  assert.equal(puts,0);
  const [a,b]=await Promise.all([loadSolarTable(),loadSolarTable()]);
  assert.ok(Number.isFinite(a(Date.UTC(2026,0,1))));
  assert.equal(a,b);
  assert.equal(await loadSolarTable(),a);
  assert.deepEqual([hits,deletes,puts],[3,3,1]);
});
