// Run from the repository root with the path of the extracted D1 fixtures.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {decodeMinor,decade} from '../src/western/minorTable.js';
import {minorManifest} from '../src/western/minorVersion.js';
const root=process.argv[2],day=86400000,origin=Date.UTC(1799,11,1);
const json=file=>JSON.parse(readFileSync(join(root,file)));
const tables=new Map();
for(const [y,[file]] of Object.entries(minorManifest)){
  const payload=readFileSync('assets/ephemeris/minor/v1/'+file,'utf8').split('"')[1];
  tables.set(+y,await decodeMinor(payload,+y));
}
const gap=(a,b)=>((a-b+540)%360)-180;
const stats=values=>{
  values.sort((a,b)=>a-b);
  return [.5,.95,1].map(q=>{const x=(values.length-1)*q,i=Math.floor(x);return values[i]+(x-i)*((values[i+1]??values[i])-values[i]);});
};
const parse=file=>json(file).result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map(row=>{
  const c=row.split(',');return [(+c[0]-2440587.5)*day,+c[3]];
});
for(const [index,id] of [2060,1,2,3,4].entries()){
  const lookup=t=>tables.get(decade(t))(t,index);
  const common=parse('j'+id+'.json').filter(([t],i)=>i%2===1&&t>=Date.UTC(1800,0,1)&&t<Date.UTC(2101,0,1));
  const report={};
  for(const [name,samples,limits] of [
    ['common',common,[.012,.04,1]],['history',common.filter(([t])=>t<Date.UTC(1900,0,1)),[.012,.04,1]],
    ['modern',common.filter(([t])=>t>=Date.UTC(1900,0,1)),[.012,.04,1]],
    ['nearSun',parse('close'+id+'.json'),[2,2,2]],['irregular',parse('aux'+id+'.json'),[.06,.06,.06]]]){
    const errors=stats(samples.map(([t,lon])=>Math.abs(gap(lookup(t),lon))*3600));
    assert.ok(errors.every((v,i)=>v<=limits[i]));report[name]=errors;
  }
  const aux=parse('aux'+id+'.json'),roots=json('points'+id+'.json')[0];
  let maxSpeed=0,maxJoin=0;
  for(const z of roots)for(const side of [-.125,0,.125]){
    const ms=origin+(z+side)*day;
    const ref=t=>{const p=aux.find(([u])=>Math.abs(u-t)<10);assert.ok(p);return p[1];};
    const speed=f=>gap(f(ms+.05*day),f(ms-.05*day))/.1;
    maxSpeed=Math.max(maxSpeed,Math.abs(speed(ref)-speed(lookup)));
    if(side)assert.equal(Math.sign(speed(ref)),Math.sign(speed(lookup)));else assert.ok(Math.abs(speed(lookup))<=.0001);
  }
  for(let y=1810;y<=2100;y+=10)for(const dt of [-1000,0,1000]){
    const ms=Date.UTC(y,0,1)+dt;
    maxJoin=Math.max(maxJoin,Math.abs(gap(tables.get(y)(ms,index),tables.get(y-10)(ms,index))));
  }
  assert.ok(maxSpeed<=.00002&&maxJoin<1e-9);
  console.log(JSON.stringify({id,...report,maxSpeed,maxJoin}));
}


// IMCCE Miriade ephemcc, a:2, geocenter, apparent date ecliptic, UTC, ASTORB/DE430.
for(const [date,dms] of [["1820-01-13", "+104:07:56.84393"], ["1902-12-24", "+100:58:08.02314"], ["2100-07-01", "+029:51:06.13193"]]){
  const ms=Date.parse(date+'T00:00:00Z'),[d,m,s]=dms.split(':').map(Number);
  const longitude=tables.get(decade(ms))(ms,2);
  console.log(JSON.stringify({body:'Pallas',date,miriade:dms,longitude,differenceArcsec:gap(longitude,d+m/60+s/3600)*3600}));
}
