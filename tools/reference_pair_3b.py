"""Generate independent relationship fixtures. Usage: python tools/reference_pair_3b.py path/to/swedll64.dll"""
import ctypes as c
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
from reference_western_stage2 import D, function, epoch, pos, calc, vector, chart, digest

class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self.cell = [], None
    def handle_starttag(self, tag, attrs):
        if tag == 'table': self.tables.append([])
        if tag == 'tr': self.tables[-1].append([])
        if tag in ('td','th'): self.cell = []
    def handle_data(self, data):
        if self.cell is not None: self.cell.append(data)
    def handle_endtag(self, tag):
        if tag in ('td','th') and self.cell is not None:
            self.tables[-1][-1].append(' '.join(''.join(self.cell).split()))
            self.cell = None

def points_table(name, size):
    url = 'https://saravali.github.io/astrology/koota_' + name + '.html'
    data = urlopen(Request(url,headers={'User-Agent':'MagicLore reference verification'}),timeout=30).read()
    parser = Tables()
    parser.feed(data.decode())
    table = next(t for t in parser.tables if len(t)==size+1 and len(t[0])==size+1)
    return [[float(cell) for cell in row[1:]] for row in table[1:]]

def class_index(number, groups):
    return next(i for i,group in enumerate(groups) if number in group)

def classifications(lon):
    star, sign = int(lon/(360/27))+1,int(lon/30)+1
    vana = class_index(sign,[[2,6,10],[3,7,11],[1,5,9],[4,8,12]])
    vashya = (0 if lon>=255 else 1) if sign==9 else (2 if lon>=285 else 0) if sign==10 else class_index(sign,[[1,2],[3,6,7,11],[4,12],[5],[8]])
    animal = class_index(star,[[1,24],[2,27],[3,8],[4,5],[6,19],[7,9],[10,11],[12,26],[13,15],[14,16],[17,18],[20,22],[21],[23,25]])
    gana = class_index(star,[[1,5,7,8,13,15,17,22,27],[2,4,6,11,12,20,21,25,26],[3,9,10,14,16,18,19,23,24]])
    nadi = class_index(star,[[1,6,7,12,13,18,19,24,25],[2,5,8,11,14,17,20,23,26],[3,4,9,10,15,16,21,22,27]])
    return star,sign,vana,vashya,animal,gana,nadi

def matching():
    v,y,g = [points_table(name,size) for name,size in [('vashya',5),('yoni',14),('gana',3)]]
    # Sun Moon Mars Mercury Jupiter Venus Saturn. F/N/E are natural attitudes, row to column.
    friends=['SFFNFEE','FSNFNNN','FFSEFNN','FENSNFN','FFFESEN','EENFNSF','EEEFNFS']
    lords=[2,5,3,1,0,3,5,2,4,6,6,4]
    maitri={'FF':5,'FN':4,'NN':3,'EF':2,'EN':1,'EE':0}
    digest=hashlib.sha256()
    # All 108 padas plus both sides of the two within-sign Vashya boundaries.
    probes=[(p+0.5)*360/108 for p in range(108)]+[254.999,255,284.999,285]
    for bride in probes:
        a=classifications(bride)
        for groom in probes:
            b=classifications(groom)
            tara=sum(0 if ((n+1)%9) in (3,5,7) else 1.5 for n in ((a[0]-b[0])%27,(b[0]-a[0])%27))
            i,j=lords[a[1]-1],lords[b[1]-1]
            score=[int(b[2]>=a[2]),v[a[3]][b[3]],tara,y[a[4]][b[4]],5 if i==j else maitri[''.join(sorted([friends[i][j],friends[j][i]]))],g[a[5]][b[5]],7 if (a[1]-b[1])%12 in (0,2,3,6,9,10) else 0,8*int(a[6]!=b[6])]
            digest.update(bytes(int(2*x) for x in score))
    return digest.hexdigest()

def vedic_fixture():
    set_mode=function('swe_set_sid_mode',None,c.c_int,D,D)
    ayan=function('swe_get_ayanamsa_ut',D,D)
    set_mode(1,0.,0.)
    data=[]
    for stamp,lat,lon in [('2000-01-01T04:00:00+00:00',39.9042,116.4074),('1990-06-15T18:20:00+00:00',51.4779,0)]:
        jd=epoch(stamp)
        asc=(chart(jd,lat,lon)['asc']-ayan(jd))%360
        planets=[]
        for body in [0,1,4,2,5,3,6,11]:
            out,err=vector(),c.create_string_buffer(256)
            assert calc(jd,body,4|65536,out,err)>=0,err.value
            planets.append(out[0])
        planets.append((planets[-1]+180)%360)
        data.append(dict(utc=stamp,latitude=lat,longitude=lon,asc=asc,planets=planets))
    return data

if __name__=='__main__':
    data=dict(dll=digest,koota=matching(),charts=vedic_fixture())
    Path('tests/vedic/pair-reference.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
