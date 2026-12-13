"""Generate deployment integrity metadata. Run after changing any shipped asset."""
from pathlib import Path
import hashlib,json,re
root=Path(__file__).resolve().parents[1]
files={p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in [*root.glob('*.html'),*root.glob('*.js'),*root.glob('*.css'),*root.glob('assets/home/**/*.webp'),*root.glob('icons/*'),*root.glob('vendor/*.js')] if p.is_file() and p.name!='sw.js'}
files['src/western/aspectOrbs.js']=hashlib.sha256((root/'src/western/aspectOrbs.js').read_bytes()).hexdigest()
files['manifest.webmanifest']=hashlib.sha256((root/'manifest.webmanifest').read_bytes()).hexdigest()
modules={}
# The browser loads the HTTP bundles. Their source modules and file-preview
# counterparts are not separate dependencies of a visited page.
for page in ['bazi_web.html','destiny_book_web.html','western_web.html','vedic_web.html','relationship.html']:
    html=(root/page).read_text(encoding='utf-8')
    refs=re.findall(r'<(?:script|link)[^>]*(?:src|href)="([^"?#]+)',html)
    entry=re.search(r'data-entry="([^"]+)"',html)[1]+'.web.js'
    modules[page]=sorted(set([page,entry,*[ref for ref in refs if ref in files]]))
# Explicit download uses the same entry resources as navigation. Shared entry
# bundles also dispatch to other systems. Inspect their Western dispatch paths
# and external imports, then follow shipped JS references transitively.
def script_refs(source):
    return {name.removeprefix('./') for name in re.findall(
        r"""["']([./\w-]+\.js)(?:\?[^"']*)?["']""",source)}

western=set(modules['western_web.html']) | set(modules['relationship.html'])
for path in root.glob('assets/ephemeris/solar-*.js'):
    files[path.relative_to(root).as_posix()]=hashlib.sha256(path.read_bytes()).hexdigest()
shared={'module-mobile.web.js','relationship.web.js'}
entry_sources=['western-mobile.js','derived-loader.js','src/western/minorBridge.js']
# Western-specific lazy bundles are built together by the file-preview build.
build=(root/'tools/build_file_preview.mjs').read_text(encoding='utf8')
western.update(re.findall(r"""\['western/[^']+','([^']+)'""",build))
for source in entry_sources:
    source_text=(root/source).read_text(encoding='utf8')
    runtime=re.sub(r"^import .*?;$",'',source_text,flags=re.MULTILINE)
    western.update(script_refs(runtime) & files.keys())
pending=list(western)
while pending:
    name=pending.pop()
    if not name.endswith('.js'):continue
    source=(root/name).read_text(encoding='utf8')
    if name in shared:
        refs=set(re.findall(r"""import\(["']\./([^"']+\.js)["']\)""",source))
    else:
        refs=script_refs(source)
    for ref in refs & files.keys() - western:
        if ref.endswith('.file.js') or ref=='sw.js' or ref.startswith('src/'):continue
        western.add(ref)
        pending.append(ref)
# GitHub Pages serves Git blobs. Windows previews may serve the same text with CRLF.
git_files={}
for name in files:
    if Path(name).suffix in {'.html','.css','.js','.json','.webmanifest'}:
        digest=hashlib.sha256((root/name).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        if digest!=files[name]: git_files[name]=digest
(root/'asset-manifest.json').write_text(json.dumps({'version':1,'files':files,'gitFiles':git_files,'modules':modules,'westernOffline':sorted(western)},ensure_ascii=False,separators=(',',':')),encoding='utf-8')

# Bind optional-loader recovery to this release's manifest, including on old tabs.
worker=root/'sw.js'
manifest_hash=hashlib.sha256((root/'asset-manifest.json').read_bytes()).hexdigest()
worker.write_text(re.sub(r"const manifestHash='[^']+'",f"const manifestHash='{manifest_hash}'",worker.read_text(encoding='utf-8')),encoding='utf-8')
