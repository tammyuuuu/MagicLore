"""Independent Swiss/Moshier test data only. Use the pinned Stage 2 DLL."""
import ctypes as c
import datetime as dt
import json
from pathlib import Path
from reference_western_stage2 import D, digest, function, pos, houses, epoch

cross = function('swe_solcross_ut',D,D,D,c.c_int,c.c_char_p)
places = [(39.902775,116.401144),(51.4779,0),(-35.28,149.13),(65,20)]
def sample(iso,year):
    stamp = dt.datetime.fromisoformat(iso)
    guess = dt.datetime(year,stamp.month,1,tzinfo=dt.timezone.utc)+dt.timedelta(days=stamp.day-7)
    start = epoch(guess.isoformat())
    error = c.create_string_buffer(256)
    jd = cross(pos(epoch(iso),0),start,4,error)
    assert 0 < jd-start < 10,error.value
    frames = []
    for lat,lon in places:
        cusps, axes = (D*13)(), (D*10)()
        assert houses(jd, lat, lon, ord('P'), cusps, axes) == 0
        frames.append([round(v,9) for v in [axes[0],axes[1],*cusps[1:]]])
    return [iso,year,round((jd-2440587.5)*86400000),frames]

# Preserve the assessment's exact ten epochs, 30 years, four locations.
returns = [sample(f'{y}-{m:02d}-15T04:02:10+00:00',y+30)
           for y in [1805,1850,1895,1930,1960,1988,2000,2020,2040,2060] for m in range(1,13)]
edges = [sample(*row) for row in [
    ('2000-01-01T04:00:00+00:00',2026),('1988-02-29T03:23:45+05:45',2025),
    ('1995-03-21T06:15:00+00:00',2024),('2000-02-29T23:59:59-03:30',2032),
    ('1999-12-31T23:59:58-10:00',2022),('2024-03-20T03:06:22+00:00',2031),
    ('2000-01-01T00:00:00+14:00',2026),('1800-01-05T02:30:56+01:00',1801),
    ('2092-02-29T00:00:01+00:00',2100),('2100-12-29T00:00:00+00:00',2100),
    ('1900-01-01T00:00:01+00:00',2100),('2000-01-01T00:00:01+00:00',2099)]]
function('swe_set_sid_mode',None,c.c_int,D,D)(29,0.,0.)
ayan = function('swe_get_ayanamsa_ex',c.c_int,D,c.c_int,c.POINTER(D),c.c_char_p)
def pushya(jde,flags):
    out,error = D(),c.create_string_buffer(256)
    assert ayan(jde,flags,c.byref(out),error)>=0,error.value
    return out.value

anchors = [f'{year}-01-01T00:30:00+00:00' for year in [1700,1800,1900,2000,2014,2100,2200,2300,3000]]
anchors += ['1800-01-01T00:00:00+00:00','2000-02-29T23:59:59+00:00','2100-12-31T23:59:59+00:00']
anchors += [f'{year}-07-01T12:00:00+00:00' for year in range(1800,2101,5)]
# Pass identical numeric TT Julian dates for the frame comparison. Rao UTC tests are separate.
reference = [[iso,*(pushya(epoch(iso),flag) for flag in (4|16|64,4|64,4|16,4))] for iso in anchors]
apogees = []
for y in range(1800,2101,5):
    for m in range(1,13):
        iso = f'{y}-{m:02d}-01T00:00:00+00:00'
        apogees.append([iso,pos(epoch(iso),12),pos(epoch(iso),13)])
out = dict(dll=digest,places=places,returns=returns,edges=edges,pushya=reference,apogees=apogees)
Path('tests/western/stage-c-reference.json').write_text(json.dumps(out,separators=(',',':'))+'\n',encoding='utf8')
