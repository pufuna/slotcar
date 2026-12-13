"""Offline geometry validation, no Unreal, renderer or third-party packages."""
import json
from pathlib import Path
import math
import struct
import ast

root = Path(__file__).resolve().parents[1]
stage = root / 'Content/Stage'
ast.parse((root / 'Tools/prepare.py').read_text(encoding='utf8'))
project = json.loads((root / 'SlotLab.uproject').read_text())
assert project['Modules'][0]['Name'] == 'SlotLab'
textures = json.loads((root / 'Art/materials.json').read_text())
for item in textures.values():
    data = (root / 'Art' / (item['image']+'.png')).read_bytes()
    assert data.startswith(b'\x89PNG\r\n\x1a\n') and len(data)>200
assert textures['Body']['image']==textures['Glass']['image']
reader = (stage / 'Club.bin').open('rb')
assert reader.read(4)==b'UFA1'
def uint():
    return struct.unpack('<I',reader.read(4))[0]
sections={}
triangles=0
for _ in range(uint()):
    key = reader.read(uint()).decode('ascii')
    group,material=key.split(':')
    assert group in ('Hall','Ceiling','Car','Axle')
    assert material in textures or material in ('Lamp','Paint','Metal','Matte','Satin')
    nv,ni=uint(),uint()
    assert nv>0 and ni>0 and ni%3==0
    points=list(struct.iter_unpack('<5f8B',reader.read(nv*28)))
    assert all(all(map(math.isfinite,p[:5])) for p in points)
    assert all(abs(math.hypot(*(v/127.5-1 for v in p[5:8]))-1)<.01 for p in points)
    indices=struct.unpack('<%dI'%ni,reader.read(ni*4))
    assert max(indices)<nv
    triangles+=ni//3
    assert key not in sections
    sections[key]=points
assert not reader.read(1)
body=sections['Car:Body']
assert 16.8<max(p[0] for p in body)-min(p[0] for p in body)<17
assert max(p[2] for p in body if p[0]>8.399)<.17
wheel=sections['Axle:Matte']
assert abs(max(math.hypot(p[0],p[2]) for p in wheel)-.865)<.001
road=sections['Hall:T_Club0']
assert len(road)==4802 and len(textures)==16
for a,b in zip(road[::2],road[1::2]):
    assert abs(math.dist(a[:3],b[:3])-108)<.001
    assert a[7]>245 and b[7]>245
assert max(p[2] for p in road)==21
samples=struct.unpack('<76808d',(stage/'Track.bin').read_bytes())
error=0
for lane in range(8):
    assert 36.49<samples[lane]<36.51
    for i in range(2400):
        at=8+4*(lane*2400+i)
        x,h,y,u=samples[at:at+4]
        j=math.floor(2400*u)
        f=2400*u-j
        for axis,v in enumerate([x,y,h]):
            def interp(k):
                t=(lane+1)/9
                return road[2*k][axis]*(1-t)+road[2*k+1][axis]*t
            error=max(error,abs(interp(j)*(1-f)+interp(j+1)*f-v*100))
assert error<.001, error
print(f'{len(sections)} sections, {triangles} triangles. Max lane alignment error {error*10:.6f} mm.')
