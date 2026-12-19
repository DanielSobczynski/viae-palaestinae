"""Independently verify the 500 m Jerusalem–Jericho corridor with pyproj and NumPy."""
import json, sys, tempfile, subprocess
from pathlib import Path
import numpy as np
from pyproj import Transformer
with tempfile.TemporaryDirectory() as td:
    path=Path(td)/"test.json"
    subprocess.run(["node",str(Path(__file__).with_name("terrain-and-sites.test.cjs")),str(path)],check=True)
    data=json.loads(path.read_text())
route=data["route"];coords=np.asarray(route["coordinates"])
t=Transformer.from_crs(4326,32636,always_xy=True)
x,y=t.transform(coords[:,0],coords[:,1]);pts=np.column_stack([x,y])
a=pts[:-1];delta=pts[1:]-a;den=np.sum(delta**2,axis=1)
length=np.asarray(route["segmentLengthsM"]);chain=np.r_[0,np.cumsum(length[:-1])]
found={}
for f in data["sites"]:
    px,py=t.transform(*f["geometry"]["coordinates"]);r=np.array([px,py])-a
    fraction=np.clip(np.divide(np.sum(r*delta,axis=1),den,out=np.zeros_like(den),where=den>0),0,1)
    dist=np.linalg.norm(r-delta*fraction[:,None],axis=1);i=int(dist.argmin())
    if dist[i]<=500:found[f["properties"]["fid"]]=(float(dist[i]),float(chain[i]+fraction[i]*length[i]))
expected={m["fid"]:(m["offset"],m["chainage"]) for m in data["results"]}
assert found.keys()==expected.keys(),(found,expected)
for k,(offset,chainage) in found.items():
    eo,ec=expected[k]
    assert abs(offset-eo)<.02 and abs(chainage-ec)<.02,(k,offset,eo,chainage,ec)
print("PASS: independent pyproj / NumPy verification of all",len(found),"sites and their offsets / chainages.")
