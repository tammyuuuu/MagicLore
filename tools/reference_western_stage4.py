"""Stage 4 tests only. Supply the SHA-256 pinned Windows Swiss Ephemeris DLL."""
import ctypes as c
import json
from pathlib import Path
from reference_western_stage2 import D, epoch, calc, vector, chart, digest, function, pos, houses

set_mode = function('swe_set_sid_mode', None, c.c_int, D, D)
set_mode(1, 0., 0.)
houses_ex = function('swe_houses_ex', c.c_int, D, c.c_int, D, D, c.c_int, c.POINTER(D), c.POINTER(D))
azalt = function('swe_azalt', None, D, c.c_int, c.POINTER(D), D, D, c.POINTER(D), c.POINTER(D))
def fixture(iso,lat,lon):
    jd=epoch(iso)
    geo=(D*3)(lon,lat,0)
    ecl,az=vector(),vector()
    err=c.create_string_buffer(256)
    assert calc(jd,0,4,ecl,err)>=0
    azalt(jd,0,geo,0,10,ecl,az)
    tropical=chart(jd,lat,lon)
    sun,moon=tropical['planets'][:2]
    fortune=(tropical['asc']+(moon-sun if az[1]>=0 else sun-moon))%360
    sidereal=[]
    for i in range(10):
        assert calc(jd,i,4|65536,ecl,err)>=0
        sidereal.append(ecl[0])
    frames={}
    for system,code in [('whole','W'),('placidus','P'),('equal','A'),('alcabitius','B')]:
        cusps,axes=(D*13)(),(D*10)()
        assert houses_ex(jd,65536,lat,lon,ord(code),cusps,axes)==0
        frames[system]=[axes[0],axes[1],*list(cusps)[1:]]
    return dict(tropical=tropical,north=pos(jd,10),iso=iso,lat=lat,lon=lon,fortune=fortune,day=az[1]>=0,sidereal=sidereal,frames=frames)
samples=[]
for year in [1801,1850,1900,1950,1988,2000,2026,2050,2099]:
    for month in range(1,13):
        stamp=f'{year}-{month:02d}-15T00:00:00+00:00'
        samples.append([stamp,*[pos(epoch(stamp),n) for n in (10,11,12,13)]])
cases=[fixture('2000-01-01T04:00:00+00:00',39.902775,116.401144),
       fixture('1990-06-15T22:20:00+00:00',51.4779,0),
       fixture('1988-02-29T13:22:31+00:00',-35.28,149.13)]
Path('tests/western/stage4-reference.json').write_text(json.dumps(dict(dll=digest,cases=cases,samples=samples),indent=2)+'\n',encoding='utf-8')
