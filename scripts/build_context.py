"""Run from atlas root with paths to sites ZIP, crossings ZIP, HydroRIVERS EU .shp and NE lakes ZIP."""
import sys,json,re,zipfile,hashlib
from pathlib import Path
from osgeo import ogr
ogr.UseExceptions()
sites,fords,rivers,lakes=map(Path,sys.argv[1:])
def read(file,member='',spatial=False):
 ds=ogr.Open(str(file) if file.suffix=='.shp' else '/vsizip/'+str(file.resolve())+'/'+member)
 layer=ds.GetLayer()
 if spatial:layer.SetSpatialFilterRect(34,31,37,34)
 for f in layer:yield f.items(),json.loads(f.geometry().ExportToJson())
def clean(t):return '' if not t or t.strip()=='EMPTY_FIELD' else t.strip()
def pos(g):return tuple(round(x,7) for x in g['coordinates'])
labels=['Settlements','Forts','Watchtowers','Water supply','Road remains','Milestones and inscriptions','Tombs and tumuli']
bucket={}
for file in sorted(zipfile.ZipFile(sites).namelist()):
 if not file.endswith('.shp'):continue
 label=file[15:-4].replace('_',' ').replace('Roads','Road remains')
 assert label in labels
 for a,g in read(sites,file):
  a={k:clean(v) for k,v in a.items() if isinstance(v,str) or not v}
  link=a['Link'];num=re.search('SiteNo=(\\d+)',link)
  key='D'+num[1] if num else 'L'+str((pos(g),a['Name']))
  r=bucket.setdefault(key,{'xy':pos(g),'tags':[],'name':a['Name'],'link':link,'dating':'','features':'','source':'','comments':''})
  assert r['xy']==pos(g),(key,r['xy'],pos(g))
  r['tags'].append(label)
  for k,v in [('dating','Periods'),('features','Features'),('source','References'),('comments','Notes')]:
   if a[v] and a[v] not in r[k]:r[k]=(r[k]+' | '+a[v]).strip(' |')
out=[]
for i,(key,r) in enumerate(sorted(bucket.items())):
 r['tags'].sort(key=labels.index);r['type']=' · '.join(r['tags']);r['fid']=100000+i;r['id']=key if key.startswith('D') else 'local-'+str(i)
 r['focus']=any(t.strip().lower() in ['hellenistic','early hellenistic','late hellenistic','early roman'] for t in r['dating'].split('|'))
 out.append(r)
cross=[]
for i,(a,g) in enumerate(read(fords,'Jordan_fords/Jordan_fords.shp')):
 cross.append(dict(xy=pos(g),name=a['Name'],fid=900000+i,id='J'+str(i+1).zfill(2),type='Jordan crossing',tags=['Jordan crossing'],cross=True,source='Vermessungsabteilung · Palestine, 1918 · 1:50,000',dating=''))
water=[]
for a,g in read(lakes,'',True):
 if a['name'] in ('Dead Sea','Sea of Galilee'):water.append(dict(type='Feature',geometry=g,properties=dict(name=a['name'],rank=3)))
for a,g in read(rivers,'',True):
 if a['UPLAND_SKM']<80:continue
 rank=2 if a['MAIN_RIV']==20765143 and a['UPLAND_SKM']>=1200 else int(a['UPLAND_SKM']>=300)
 g['coordinates']=[[round(x,5),round(y,5)] for x,y in g['coordinates']]
 water.append(dict(type='Feature',geometry=g,properties=dict(rank=rank)))
print(len(out),sum(x['focus'] for x in out),len(cross),len(water))
obj=dict(sites=out,crossings=cross,labels=labels,water=water)
data=json.dumps(obj,ensure_ascii=False,separators=(',',':'))
Path('data/context.js').write_text('window.ATLAS_CONTEXT='+data+';\n')
