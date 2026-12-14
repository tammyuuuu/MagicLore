"""Independent Swiss Moshier event audit. Args: Swiss DLL, product JSON, output JSON."""
import ctypes as c,datetime as dt,hashlib,json,math,statistics,sys
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
dll,product,output=map(Path,sys.argv[1:4])
assert hashlib.sha256(dll.read_bytes()).hexdigest()=='1d74a36ae877729416383d049b491083bb7c0019d6b6f33e38b2db027e4c53db'
calc=c.CDLL(str(dll.resolve())).swe_calc_ut
calc.argtypes=[c.c_double,c.c_int,c.c_int,c.POINTER(c.c_double),c.c_char_p]
calc.restype=c.c_int
def utc(y,m,d):return dt.datetime(y,m,d,tzinfo=dt.timezone.utc).timestamp()
start,end=(tuple(dt.datetime.fromisoformat(x).replace(tzinfo=dt.timezone.utc).timestamp() for x in sys.argv[4:6])
           if len(sys.argv)>4 else (utc(2024,1,1),utc(2025,4,1)))
def arc(x):return (x+180)%360-180
def solve(fn,a,b):
 v=fn(a)
 while b-a>.005:
  mid=(a+b)/2
  if fn(mid)*v<=0:b=mid
  else:a=mid
 return (a+b)/2
ref=defaultdict(list)
for idx,body in enumerate('Sun Moon Mercury Venus Mars Jupiter Saturn Uranus Neptune Pluto'.split()):
 @lru_cache(8192)
 def pos(t):
  data=(c.c_double*6)()
  assert calc(2440587.5+t/86400,idx,260,data,c.create_string_buffer(256))==260
  return data[0],data[3]
 def mark(t):return arc(pos(t+21600)[0]-pos(t-21600)[0])*2
 lines=[]
 for sign in range(12):lines.append((30*sign,'ingress',sign,None))
 for angle in [0,60,90,120,180]:
  for gap in [-3,0,3]:
   level=angle+gap
   if not 0<=level<=180:continue
   for branch in ([1] if level in (0,180) else [-1,1]):
    lines.append(((150+branch*level)%360,'aspect',angle,branch*gap))
 for x in range(int(start),int(end),7200):
  y=min(x+7200,end)
  bounds=[x,y]
  for mode,fn in [('station',lambda t:pos(t)[1]),('turn',mark)]:
   if idx>=2 and fn(x)*fn(y)<0:
    t=solve(fn,x,y);direction=1 if fn(y)>0 else -1
    ref[(body,mode,None,direction)].append(t)
    if mode=='station':bounds.insert(1,t)
  for a,b in zip(bounds,bounds[1:]):
   lon=pos(a)[0];travel=arc(pos(b)[0]-lon);direction=1 if travel>0 else -1
   for value,kind,n,side in lines:
    rel=arc(value-lon)
    if min(0,travel)<=rel<max(0,travel):
     t=solve(lambda u:arc(pos(u)[0]-value),a,b)
     if kind=='ingress':key=(body,kind,(n-(direction<0))%12,direction)
     else:key=(body,'exact' if not side else 'enter' if side*direction<0 else 'leave',n,direction)
     ref[key].append(t)
actual=defaultdict(list)
for e in json.loads(product.read_text('utf-8-sig')):
 actual[(e['body'],e['kind'],e.get('angle',e.get('sign')),e['direction'])].append(e)
errors=[];mismatch=[]
for key in sorted(ref.keys()|actual.keys(),key=str):
 expected=ref[key];found=actual[key]
 if len(expected)!=len(found):
  mismatch.append([key,len(expected),len(found)]);continue
 for t,e in zip(sorted(expected),sorted(found,key=lambda x:x['t'])):
  errors.append(dict(body=key[0],kind=key[1],level=key[2],direction=key[3],ref=t,actual=e['t']/1000,seconds=e['t']/1000-t,residual=e['residual'],near=e['near'],speed=e.get('speed')))
output.write_text(json.dumps(dict(errors=errors,mismatch=mismatch),indent=1),'utf8')
for kind in sorted(set(e['kind'] for e in errors)):
 values=sorted(abs(e['seconds']) for e in errors if e['kind']==kind)
 print(kind,len(values),statistics.median(values),values[math.ceil(len(values)*.95)-1],values[-1])
print('count mismatches',mismatch)


if mismatch:raise SystemExit('Event count or direction mismatch; review raw groups.')
