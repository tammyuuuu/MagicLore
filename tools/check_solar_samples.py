"""Independent JPL holdouts, offset by two days. Use a local JSON path and --download once."""
import json, sys
from pathlib import Path
from urllib.request import Request, urlopen

url = 'https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=10&OBJ_DATA=NO&MAKE_EPHEM=YES&EPHEM_TYPE=OBSERVER&CENTER=500%40399&START_TIME=1800-01-04&STOP_TIME=2101-01-01&STEP_SIZE=364d&QUANTITIES=31&CSV_FORMAT=YES&CAL_FORMAT=JD&EXTRA_PREC=YES&TIME_TYPE=UT'
path = Path(sys.argv[1])
if '--download' in sys.argv and not path.exists():
    with urlopen(Request(url,headers={'User-Agent':'MagicLore/1.0 (+https://github.com/tammyuuuu/MagicLore/issues)'}),timeout=120) as stream:
        path.write_bytes(stream.read())
obj = json.loads(path.read_bytes())
header,data = obj['result'].split('$$SOE')
assert obj['signature']['version']=='1.2' and 'DE441' in header and 'ObsEcLon' in header and 'JDUT' in header
pairs = [[int((float(row[0])-2440587.5)*86400000),float(row[3])] for row in
         (line.split(',') for line in data.split('$$EOE')[0].strip().splitlines())]
assert len(pairs)==303
Path('tests/western/solar-check.json').write_text(json.dumps(pairs)+'\n',encoding='utf8')
