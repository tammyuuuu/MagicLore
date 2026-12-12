"""Generate fixtures with the official Swiss Ephemeris DLL and built-in Moshier ephemeris.
Usage: python tools/reference_western_stage2.py path/to/swedll64.dll
Reference calculations only. No Python or Swiss library is distributed with the web app.
"""
import ctypes as c
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import sys

dll = Path(sys.argv[1]).resolve()
digest = hashlib.sha256(dll.read_bytes()).hexdigest()
if digest != '1d74a36ae877729416383d049b491083bb7c0019d6b6f33e38b2db027e4c53db':
    raise ValueError('Use the pinned DLL documented in tests/western/STAGE2_REFERENCE.md')
swe = c.CDLL(str(dll))
D = c.c_double
vector = D * 6
def function(name, result, *args):
    f = getattr(swe, name)
    f.restype, f.argtypes = result, list(args)
    return f

calc = function('swe_calc_ut', c.c_int, D, c.c_int, c.c_int, c.POINTER(D), c.c_char_p)
houses = function('swe_houses', c.c_int, D, D, D, c.c_int, c.POINTER(D), c.POINTER(D))
armc_houses = function('swe_houses_armc', c.c_int, D, D, D, c.c_int, c.POINTER(D), c.POINTER(D))
sidereal = function('swe_sidtime', D, D)
def pos(jd, planet):
    out, err = vector(), c.create_string_buffer(256)
    assert calc(jd, planet, 4, out, err) >= 0, err.value
    return out[0]

def epoch(iso):
    return dt.datetime.fromisoformat(iso).timestamp()/86400 + 2440587.5

def chart(jd, lat, lon, armc=None):
    cusps, axes = (D*13)(), (D*10)()
    if armc is None:
        ok = houses(jd, lat, lon, ord('P'), cusps, axes)
    else:
        ok = armc_houses(armc, lat, pos(jd, -1), ord('P'), cusps, axes)
    assert ok == 0
    return dict(jd=jd, planets=[pos(jd, i) for i in range(10)], asc=axes[0], mc=axes[1], cusps=list(cusps)[1:])

def middeg(a,b):
    a,b=map(math.radians,(a,b))
    return math.degrees(math.atan2(math.sin(a)+math.sin(b),math.cos(a)+math.cos(b)))%360

def midpoint_place(lat1,lon1,lat2,lon2):
    # Great-circle midpoint from the initial course and half the central angle.
    a,x,b,y=map(math.radians,(lat1,lon1,lat2,lon2))
    bearing=math.atan2(math.sin(y-x)*math.cos(b),math.cos(a)*math.sin(b)-math.sin(a)*math.cos(b)*math.cos(y-x))
    half=math.acos(math.sin(a)*math.sin(b)+math.cos(a)*math.cos(b)*math.cos(y-x))/2
    lat=math.asin(math.sin(a)*math.cos(half)+math.cos(a)*math.sin(half)*math.cos(bearing))
    lon=x+math.atan2(math.sin(bearing)*math.sin(half)*math.cos(a),math.cos(half)-math.sin(a)*math.sin(lat))
    return math.degrees(lat),(math.degrees(lon)+180)%360-180

if __name__ == '__main__':
    a=epoch('2000-01-01T04:00:00+00:00')
    b=epoch('1990-06-15T18:20:00+00:00')
    t=epoch('2026-07-01T12:00:00+00:00')
    la,lo=39.902775,116.401144
    lb,lob=51.4779,0.0
    birth,other=chart(a,la,lo),chart(b,lb,lob)
    age=(t-a)/365.2422
    armc=(sidereal(a)*15+lo+age*0.98564733)%360
    # Swiss solar crossing from late December (first crossing after start).
    cross=function('swe_solcross_ut',D,D,D,c.c_int,c.c_char_p)
    r=cross(pos(a,0),epoch('2025-12-27T00:00:00+00:00'),4,c.create_string_buffer(256))
    mid=midpoint_place(la,lo,lb,lob)
    comp={k:middeg(birth[k],other[k]) for k in ['asc','mc']}
    for k in ['cusps','planets']:
        comp[k]=list(map(middeg,birth[k],other[k]))
    fixture=dict(dllSHA256=digest, sky=chart(t,lb,lob),
        secondary=chart(a+age,la,lo,armc), armc=armc, solar=chart(r,lb,lob), composite=comp,
        davison=chart((a+b)/2,*mid),midpoint=mid)
    # Leap-day birth and a solar longitude near the zodiac wrap, with southern return sites.
    fixture['otherReturns']=[]
    for born,year,lat,lon in [('1988-02-29T03:23:45+05:45',2025,-33.8688,151.2093),
                              ('1995-03-21T06:15:00+00:00',2024,-23.5505,-46.6333)]:
        birth_day=dt.datetime.fromisoformat(born)
        anchor=dt.datetime(year,birth_day.month,1,tzinfo=dt.timezone.utc)+dt.timedelta(days=birth_day.day-5)
        target_jd=cross(pos(epoch(born),0),epoch(anchor.isoformat()),4,c.create_string_buffer(256))
        fixture['otherReturns'].append(dict(born=born,year=year,lat=lat,lon=lon,expected=chart(target_jd,lat,lon)))
    Path('tests/western/stage2-reference.json').write_text(json.dumps(fixture,indent=2)+'\n',encoding='utf8')
