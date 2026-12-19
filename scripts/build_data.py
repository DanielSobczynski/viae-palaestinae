#!/usr/bin/env python3
"""Build atlas assets from the unmodified research GeoPackage.
Requires GDAL Python bindings, pyproj and scipy.
The optional Natural Earth-derived QGIS world_map.gpkg provides a dissolved contemporary coast outline.
"""
import argparse, json, math, hashlib
from pathlib import Path
from collections import Counter
from osgeo import ogr
from pyproj import Geod, Transformer
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

ogr.UseExceptions()
ROOT = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument("gpkg", type=Path)
parser.add_argument("--world-map", type=Path, default=Path("/usr/share/qgis/resources/data/world_map.gpkg"))
parser.add_argument("--output", type=Path, default=ROOT/"data"/"atlas-data.js")
args=parser.parse_args()
source=ogr.Open(str(args.gpkg),0)
geod=Geod(ellps="WGS84")
ll=Transformer.from_crs(3857,4326,always_xy=True)

def lines(g):
    if g.GetGeometryName()=="LINESTRING":
        yield g
    else:
        for i in range(g.GetGeometryCount()):
            yield from lines(g.GetGeometryRef(i))

def lonlat(p):
    x,y=ll.transform(*p[:2])
    return [round(x,7),round(y,7)]

def feature(g, prop):
    return {"type":"Feature","geometry":g,"properties":prop}
def collection(features):
    return {"type":"FeatureCollection","features":features}

node_map={}
raw_coords=[]
nodes=[]
edges={}
roads=[]
for f in source.GetLayerByName("roads"):
    paths=[]
    for part in lines(f.GetGeometryRef()):
        pts=part.GetPoints()
        ids=[]
        for pt in pts:
            key=tuple(pt[:2])
            if key not in node_map:
                node_map[key]=len(nodes)
                raw_coords.append(key)
                nodes.append(lonlat(key))
            ids.append(node_map[key])
        paths.append([nodes[i] for i in ids])
        for a,b in zip(ids,ids[1:]):
            if a==b: continue
            key=tuple(sorted((a,b)))
            if key not in edges:
                x1,y1=ll.transform(*raw_coords[a]);x2,y2=ll.transform(*raw_coords[b])
                length=geod.inv(x1,y1,x2,y2)[2]
                if length>0:
                    edges[key]=round(length,3)
    roads.append(feature({"type":"MultiLineString","coordinates":paths},
                         {"fid":f.GetFID(),"id":f["ID"],"name":f["Name"],"length_km":f["Length"]}))

sources=[]
for f in source.GetLayerByName("road_sources"):
    paths=[[lonlat(p) for p in part.GetPoints()] for part in lines(f.GetGeometryRef())]
    sources.append(feature({"type":"MultiLineString","coordinates":paths},
                           {"fid":f.GetFID(),"source":f["SOURCE"],"road":f["MERGE_SRC"],"length_km":f["Length"]}))
toparchies=[]
tree=cKDTree(raw_coords)
merc=Transformer.from_crs(4326,3857,always_xy=True)
for f in source.GetLayerByName("toparchies"):
    p=f.GetGeometryRef().GetPoint()[:2]
    dist,node=tree.query(merc.transform(*p))
    toparchies.append(feature({"type":"Point","coordinates":list(p)},
                              {"fid":f.GetFID(),"name":f["name"],"node":int(node),"snap_mercator_m":round(float(dist),5)}))
toparchies.sort(key=lambda f:f["properties"]["name"].casefold())
settlements=[]
for f in source.GetLayerByName("settlements"):
    p=f.GetGeometryRef().GetPoint()[:2]
    props={k.lower(): (str(f[k]).strip().replace("\u200f","") if f[k] is not None else "") for k in ["Name","Size","Type","Dating","Century","Source","Comments","Area"]}
    props["fid"]=f.GetFID()
    settlements.append(feature({"type":"Point","coordinates":[round(x,7) for x in p]},props))

# Geographic reference, not a reconstruction of ancient shorelines.
coast=None
if args.world_map.exists():
    world=ogr.Open(str(args.world_map),0)
    layer=world.GetLayerByName("countries")
    bounds=(32.0,28.0,39.6,35.8)
    layer.SetSpatialFilterRect(*bounds)
    clip=ogr.CreateGeometryFromWkt(f"POLYGON (({bounds[0]} {bounds[1]}, {bounds[2]} {bounds[1]}, {bounds[2]} {bounds[3]}, {bounds[0]} {bounds[3]}, {bounds[0]} {bounds[1]}))")
    merged=None
    for f in layer:
        g=f.GetGeometryRef().Intersection(clip)
        if g.IsEmpty(): continue
        if not g.IsValid(): g=g.MakeValid()
        merged=g if merged is None else merged.Union(g)
    if merged:
        coast=feature(json.loads(merged.ExportToJson()),{})

ij=np.array(list(edges)); vals=np.array(list(edges.values()))
mat=coo_matrix((np.r_[vals,vals],(np.r_[ij[:,0],ij[:,1]],np.r_[ij[:,1],ij[:,0]])),shape=(len(nodes),len(nodes))).tocsr()
nc,lab=connected_components(mat,directed=False)
metadata={"dataset":args.gpkg.name,"sha256":hashlib.sha256(args.gpkg.read_bytes()).hexdigest(),
          "roads":len(roads),"sources":len(sources),"settlements":len(settlements),"toparchies":len(toparchies),
          "nodes":len(nodes),"edges":len(edges),"components":int(nc),
          "unique_km":round(sum(edges.values())/1000,3),
          "bounds":[[min(p[1] for p in nodes),min(p[0] for p in nodes)],[max(p[1] for p in nodes),max(p[0] for p in nodes)]],
          "source_counts":dict(Counter(f["properties"]["source"] for f in sources)),
          "coast":"Natural Earth 1:10m v4.1.0, derived from QGIS world_map.gpkg; clipped and dissolved. Modern geographical reference only." if coast else None}
data={"meta":metadata,"roads":collection(roads),"sources":collection(sources),"toparchies":collection(toparchies),"settlements":collection(settlements),
      "coast":coast,"graph":{"nodes":nodes,"edges":[[a,b,d] for (a,b),d in edges.items()]}}
args.output.parent.mkdir(exist_ok=True,parents=True)
args.output.write_text("window.ATLAS_DATA = "+json.dumps(data,ensure_ascii=False,separators=(",",":"),allow_nan=False).replace("</","<\\/")+";\n",encoding="utf-8")
print(json.dumps(metadata,indent=2))
