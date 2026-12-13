"""Build offline from the frozen D1 Horizons JSON files. Usage: python tools/build_minor_tables.py D1_DIRECTORY"""
import base64
import datetime
import hashlib
import json
import struct
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
output = root / "assets/ephemeris/minor/v1"
output.mkdir(parents=True, exist_ok=True)
epoch = datetime.date(1799, 12, 1)
targets = [(2060, "Chiron", 171), (1, "Ceres", 48), (2, "Pallas", 74), (3, "Juno", 144), (4, "Vesta", 36)]
expected = json.loads((root / "tools/minor_sources.json").read_bytes())["sha256"]
series = []
for number, name, solution in targets:
    raw = (source / f"j{number}.json").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == expected[f"j{number}.json"]
    payload = json.loads(raw)
    header, rows = payload["result"].split("$$SOE")
    assert payload["signature"]["version"] == "1.2"
    assert f"Target body name: {number} {name}" in header and f"JPL#{solution}" in header
    assert "Earth (399)" in header and "DE441" in header and "GEOCENTRIC" in header
    lines = rows.split("$$EOE")[0].strip().splitlines()
    assert len(lines) == 55001
    values = []
    for index, line in enumerate(lines):
        columns = line.split(",")
        assert float(columns[0]) == 2378465.5 + 2 * index
        if index % 2 == 0:
            values.append(round(float(columns[3]) * 1000000))
    series.append(values)

def days(year):
    return (datetime.date(year, 1, 1) - epoch).days

manifest = {}
for year in range(1800, 2101, 10):
    left = days(year) // 4 - 6
    right = (days(min(year + 10, 2101)) + 3) // 4 + 7
    data = bytearray(struct.pack("<4sIIIII", b"ML1D", year, left, right-left, 1000000, 5))
    for values in series:
        diff = values[left:right]
        for order in range(4):
            data.extend(struct.pack("<i", diff[0]))
            diff = [b-a for a, b in zip(diff, diff[1:])]
            if order == 0:
                diff = [(v+180000000) % 360000000-180000000 for v in diff]
        data.extend(struct.pack(f"<{len(diff)}h", *diff))
    digest = hashlib.sha256(data).hexdigest()
    filename = f"{year}-{digest[:12]}.js"
    manifest[str(year)] = [filename, digest, len(data)]
    (output / filename).write_bytes(b'globalThis.MagicLoreMinorData="'+base64.b64encode(data)+b'";')
assert manifest == json.loads((source / "manifest.json").read_bytes())
(root / "src/western/minorVersion.js").write_bytes(("export const minorManifest = "+json.dumps(manifest,indent=2)+";\n").encode())
