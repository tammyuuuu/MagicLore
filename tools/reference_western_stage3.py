"""Independent Swiss/Moshier stage 3 fixtures. Run with the pinned DLL as argv[1]."""
import ctypes
import json
from pathlib import Path
from reference_western_stage2 import D, chart, digest, epoch, function, middeg, midpoint_place, pos, sidereal

year = 365.2422
month = 27.321661
def full(jd, lat, lon, armc=None):
    result = chart(jd, lat, lon, armc)
    result['north'] = pos(jd, 10)
    return result

def midpoint(a, b):
    return ((a[0]+b[0])/2, *midpoint_place(*a[1:], *b[1:]))

def progressed(origin, target, period):
    jd, lat, lon = origin
    days = (target-jd)/period
    armc = (sidereal(jd)*15+lon+days*0.98564733)%360
    return full(jd+days, lat, lon, armc)

def composite(a, b):
    result = {k: middeg(a[k], b[k]) for k in ('asc', 'mc', 'north')}
    for k in ('cusps', 'planets'):
        result[k] = list(map(middeg, a[k], b[k]))
    result['epochs'] = [a['jd'], b['jd']]
    return result

def directed(origin, target):
    natal = full(*origin)
    epoch_jd = origin[0]+(target-origin[0])/year
    arc = (pos(epoch_jd, 0)-natal['planets'][0])%360
    shift = lambda value: (value+arc)%360
    return dict(arc=arc, epochs=[epoch_jd], **{k:shift(natal[k]) for k in ('asc','mc','north')},
                **{k:list(map(shift, natal[k])) for k in ('cusps','planets')})

def generate(a, b, target, return_place):
    dav = midpoint(a, b)
    derived = dict(davison=dav, marksA=midpoint(a, dav), marksB=midpoint(b, dav))
    results = {key:full(*origin) for key,origin in derived.items() if key.startswith('marks')}
    results['tertiary'] = progressed(a, target, month)
    results['solarArc'] = directed(a, target)
    cross = function('swe_mooncross_ut', D, D, D, ctypes.c_int, ctypes.c_char_p)
    jd = cross(pos(a[0], 1), target, 4, ctypes.create_string_buffer(256))
    assert target <= jd < target+30
    results['lunar'] = full(jd, *return_place)
    for rate,period in [('Secondary',year),('Tertiary',month)]:
        results['composite'+rate] = composite(progressed(a,target,period), progressed(b,target,period))
        for key,origin in derived.items():
            results[key+rate] = progressed(origin,target,period)
    return results

origins = [
    ('2000-01-01T04:00:00+00:00',39.902775,116.401144,'1990-06-15T18:20:00+00:00',51.4779,0,'2026-07-01T12:00:00+00:00',-33.8688,151.2093),
    ('1988-02-29T13:22:31+00:00',-35.28,149.13,'1996-01-05T23:11:58+00:00',-36.85,-174.76,'2025-03-18T15:26:42+00:00',23.55,-46.63)
]
fixtures = []
for a,la,lo,b,lb,lob,target,lr,lor in origins:
    fixtures.append(dict(a=[a,la,lo],b=[b,lb,lob],target=target,place=[lr,lor],
                         charts=generate((epoch(a),la,lo),(epoch(b),lb,lob),epoch(target),(lr,lor))))

nodes = []
for y in (1801,1850,1900,1950,2000,2026,2050,2099):
    for m in (1,4,7,10):
        stamp = f'{y}-{m:02d}-15T00:00:00+00:00'
        jd = epoch(stamp)
        nodes.append(dict(utc=stamp, mean=pos(jd,10), true=pos(jd,11)))
Path('tests/western/stage3-reference.json').write_text(json.dumps(dict(dllSHA256=digest,cases=fixtures,nodes=nodes),indent=2)+'\n',encoding='utf8')
