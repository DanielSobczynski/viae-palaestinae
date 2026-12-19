"""Check the real display assets, without a network or browser."""
from pathlib import Path
from PIL import Image
import base64, io, json
from html.parser import HTMLParser
root=Path(__file__).resolve().parents[1]
t=json.loads((root/'data/terrain-data.js').read_text().split('=',1)[1].strip().rstrip(';'))
a=json.loads((root/'data/atlas-data.js').read_text().split('=',1)[1].strip().rstrip(';'))
assert t['meta']['atlas_dataset_sha256']==a['meta']['sha256']
assert t['hillshade']['default_opacity']==.35
assert t['meta']['hillshade_filename']=='SRTM_HS.tif'
assert t['meta']['display_edge_fade_km']==24
assert t['dem_relief']['bounds']==t['hillshade']['bounds']
assert t['dem_relief']['image']!=t['hillshade']['image']
for key in ('dem_relief','hillshade'):
    im=Image.open(io.BytesIO(base64.b64decode(t[key]['image'].split(',',1)[1]))).convert('RGBA')
    assert list(im.size)==t['meta']['hillshade_size_px']
    w,h=im.size
    al=im.getchannel('A')
    # The boundary fades well before the mapped road network.
    assert al.getpixel((w-1,h//2))==0
    assert 0<al.getpixel((w-150,h//2))<255
    assert al.getpixel((w-450,h//2))==255
    assert al.getpixel((w//2,0))==0
    assert al.getpixel((w//2,h-1))==0
print('PASS: independent DEM and hillshade images, same geoposition and dimensions, transparent footprint edges, smooth transition, and 35% default opacity.')
