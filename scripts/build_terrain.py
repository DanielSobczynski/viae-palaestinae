#!/usr/bin/env python3
"""Build a self-contained offline hillshade and edge passability from a real DEM.

Example:
  python scripts/build_terrain.py elevation.tif --source "SRTM, 3 arcsec" --resolution 90

The DEM must be georeferenced and provide elevations in metres. The script never
modifies the input DEM or the road GeoPackage. Hillshade uses contemporary
terrain and coastline; it is not a palaeo-topographic reconstruction.
"""
import argparse, base64, hashlib, io, json, math, sys, tempfile
from pathlib import Path
from osgeo import gdal, ogr, osr
import numpy as np
from pyproj import Transformer
from PIL import Image

gdal.UseExceptions()
ogr.UseExceptions()
ROOT=Path(__file__).resolve().parents[1]
def sha256_file(path):
    digest=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):digest.update(chunk)
    return digest.hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dem",type=Path)
    parser.add_argument("--hillshade",type=Path,help="Optional supplied georeferenced grayscale hillshade (display only)")
    parser.add_argument("--source",required=True,help="Dataset provenance, including resolution/version where known")
    parser.add_argument("--resolution",type=float,default=90,help="Processing cell size in metres (default 90 m)")
    parser.add_argument("--pad",type=float,default=.3,help="Extent padding in decimal degrees")
    parser.add_argument("--image-size",type=int,default=4800,help="Maximum display raster dimension")
    parser.add_argument("--edge-fade-km",type=float,default=24,help="Approximate ground-distance feathering of the raster footprint (km)")
    parser.add_argument("--atlas",type=Path,default=ROOT/"data"/"atlas-data.js")
    parser.add_argument("--output",type=Path,default=ROOT/"data"/"terrain-data.js")
    args=parser.parse_args()
    if args.resolution<=0 or args.image_size<100 or args.pad<0 or args.edge_fade_km<0:parser.error("Invalid resolution, size, or padding")
    if not args.dem.exists():parser.error("DEM not found")
    atlas=json.loads(args.atlas.read_text(encoding="utf-8").split("=",1)[1].strip().rstrip(";"))
    graph=atlas["graph"]
    nodes=np.asarray(graph["nodes"],dtype=float)
    edges=np.asarray(graph["edges"],dtype=float)
    xyidx=edges[:,:2].astype(int)
    weights=edges[:,2]
    southwest,northeast=atlas["meta"]["bounds"]
    w,s,e,n=southwest[1]-args.pad,southwest[0]-args.pad,northeast[1]+args.pad,northeast[0]+args.pad
    t=Transformer.from_crs(4326,32636,always_xy=True)
    tm=t.transform_bounds(w,s,e,n,densify_pts=21)
    dem=gdal.Open(str(args.dem),gdal.GA_ReadOnly)
    if not dem.GetProjection():raise ValueError("DEM lacks a CRS.")
    if dem.RasterCount!=1:raise ValueError("Expected one elevation band.")
    nodata=-99999.0
    with tempfile.TemporaryDirectory() as td:
        td=Path(td)
        elevation=gdal.Warp(str(td/"elevation.tif"),dem,format="GTiff",dstSRS="EPSG:32636",
                            outputBounds=tm,xRes=args.resolution,yRes=args.resolution,
                            resampleAlg="bilinear",outputType=gdal.GDT_Float32,dstNodata=nodata,multithread=True,
                            creationOptions=["COMPRESS=LZW","TILED=YES"])
        if elevation is None:raise RuntimeError("Could not warp elevation raster.")
        band=elevation.GetRasterBand(1)
        z=band.ReadAsArray()
        valid=np.isfinite(z)&(z!=nodata)
        if not valid.any():raise ValueError("The DEM does not cover the atlas extent.")
        slope=gdal.DEMProcessing(str(td/"slope.tif"),elevation,"slope",format="GTiff",slopeFormat="percent",computeEdges=True)
        sb=slope.GetRasterBand(1);sl=sb.ReadAsArray();sn=sb.GetNoDataValue();gt=slope.GetGeoTransform()
        # Samples at midpoints of equal-length intervals, spacing <= half a cell.
        nx,ny=t.transform(nodes[:,0],nodes[:,1]);xy=np.column_stack([nx,ny])
        start=xy[xyidx[:,0]];end=xy[xyidx[:,1]]
        counts=np.maximum(1,np.ceil(weights/(args.resolution/2)).astype(np.int32))
        starts=np.r_[0,np.cumsum(counts[:-1])]
        idx=np.repeat(np.arange(len(weights)),counts)
        fraction=(np.arange(len(idx))-starts[idx]+.5)/counts[idx]
        pts=start[idx]+(end[idx]-start[idx])*fraction[:,None]
        col=np.floor((pts[:,0]-gt[0])/gt[1]).astype(int);row=np.floor((pts[:,1]-gt[3])/gt[5]).astype(int)
        inside=(col>=0)&(col<sl.shape[1])&(row>=0)&(row<sl.shape[0])
        values=np.full(len(idx),np.nan,dtype=float)
        values[inside]=sl[row[inside],col[inside]]/100.0
        ok=np.isfinite(values)&(values>=0)
        if sn is not None:ok&=(values!=sn/100.)
        bad=np.bincount(idx,weights=(~ok).astype(int),minlength=len(weights))
        sums=np.bincount(idx,weights=np.where(ok,values,0),minlength=len(weights))
        avg=sums/counts
        covered=bad==0
        m=np.where(avg<=.06,1,np.clip(np.exp(-3.5*avg),.1,1))
        passability=[round(float(v),6) if c else None for v,c in zip(m,covered)]
        length_coverage=float(weights[covered].sum()/weights.sum())
        edge_coverage=float(covered.mean())
        # Bilinear elevation samples along the direction a->b of each original graph edge.
        # Gain/loss are calculated from an elevation profile, not from isotropic terrain slope.
        egt=elevation.GetGeoTransform()
        def bilinear(points):
            fx=(points[:,0]-egt[0])/egt[1]-.5
            fy=(points[:,1]-egt[3])/egt[5]-.5
            c=np.floor(fx).astype(int);r=np.floor(fy).astype(int)
            result=np.full(len(points),np.nan,dtype=float)
            ins=(c>=0)&(c+1<z.shape[1])&(r>=0)&(r+1<z.shape[0])
            nidx=np.flatnonzero(ins)
            if len(nidx):
                cc=c[nidx];rr=r[nidx]
                vv=np.column_stack([z[rr,cc],z[rr,cc+1],z[rr+1,cc],z[rr+1,cc+1]])
                good=np.isfinite(vv).all(axis=1)&(vv!=nodata).all(axis=1)
                u=(fx[nidx]-cc);v=(fy[nidx]-rr)
                ww=np.column_stack([(1-u)*(1-v),u*(1-v),(1-u)*v,u*v])
                result[nidx[good]]=np.sum(vv[good]*ww[good],axis=1)
            return result
        nseg=np.maximum(1,np.ceil(weights/args.resolution).astype(int))
        npts=nseg+1
        starts_e=np.r_[0,np.cumsum(npts[:-1])]
        idx_e=np.repeat(np.arange(len(weights)),npts)
        fractions=(np.arange(len(idx_e))-starts_e[idx_e])/nseg[idx_e]
        profile_z=bilinear(start[idx_e]+(end[idx_e]-start[idx_e])*fractions[:,None])
        ecovered=np.bincount(idx_e,weights=(~np.isfinite(profile_z)).astype(int),minlength=len(weights))==0
        dz=np.diff(profile_z)
        same=idx_e[1:]==idx_e[:-1]
        ok_d=same&np.isfinite(dz)
        edge_ids=idx_e[1:][ok_d];dz=dz[ok_d]
        rise=np.bincount(edge_ids,weights=np.maximum(dz,0),minlength=len(weights))
        fall=np.bincount(edge_ids,weights=np.maximum(-dz,0),minlength=len(weights))
        gainloss=[[round(float(a),3),round(float(b),3)] if c else None for a,b,c in zip(rise,fall,ecovered)]
        node_z=[round(float(v),2) if np.isfinite(v) else None for v in bilinear(xy)]
        # Display extent uses the complete supplied DEM footprint, independently of
        # the analysis crop. Never extrapolate elevation outside the raster.
        shade=gdal.Open(str(args.hillshade)) if args.hillshade else gdal.DEMProcessing(str(td/"shade.tif"),elevation,"hillshade",format="GTiff",azimuth=315,altitude=45,computeEdges=True)
        shade_nodata=255 if args.hillshade else 0
        geo=dem.GetGeoTransform()
        corners=[gdal.ApplyGeoTransform(geo,c,r) for c,r in [(0,0),(dem.RasterXSize,0),(0,dem.RasterYSize),(dem.RasterXSize,dem.RasterYSize)]]
        raw_bounds=(min(p[0] for p in corners),min(p[1] for p in corners),max(p[0] for p in corners),max(p[1] for p in corners))
        to_geo=Transformer.from_crs(dem.GetProjection(),4326,always_xy=True)
        dw,ds,de,dn=to_geo.transform_bounds(*raw_bounds,densify_pts=21)
        web=Transformer.from_crs(4326,3857,always_xy=True)
        west,south,east,north=web.transform_bounds(dw,ds,de,dn,densify_pts=21)
        scale=min(args.image_size/(east-west),args.image_size/(north-south))
        width=max(1,int(round((east-west)*scale)));height=max(1,int(round((north-south)*scale)))
        warp_options=dict(format="MEM",dstSRS="EPSG:3857",outputBounds=(west,south,east,north),width=width,height=height,resampleAlg="bilinear")
        shown=gdal.Warp("",shade,**warp_options,dstNodata=shade_nodata,outputType=gdal.GDT_Byte)
        shi=shown.ReadAsArray()
        disp_dem=gdal.Warp("",dem,**warp_options,dstNodata=-99999,outputType=gdal.GDT_Float32)
        dz_display=disp_dem.ReadAsArray()
        dem_valid=np.isfinite(dz_display)&(dz_display!=-99999)
        land=np.ones((height,width),dtype=bool)
        # Coastline is a separate modern generalized land mask, not historical water.
        if atlas.get("coast"):
            g=ogr.CreateGeometryFromJson(json.dumps(atlas["coast"]["geometry"]))
            src=osr.SpatialReference();src.ImportFromEPSG(4326);src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
            dst=osr.SpatialReference();dst.ImportFromEPSG(3857);dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
            g.Transform(osr.CoordinateTransformation(src,dst))
            vec=ogr.GetDriverByName("Memory").CreateDataSource("mask")
            lyr=vec.CreateLayer("land",srs=dst)
            ft=ogr.Feature(lyr.GetLayerDefn());ft.SetGeometry(g);lyr.CreateFeature(ft)
            mask_ds=gdal.GetDriverByName("MEM").Create("",width,height,1,gdal.GDT_Byte)
            mask_ds.SetGeoTransform(shown.GetGeoTransform());mask_ds.SetProjection(shown.GetProjection())
            gdal.RasterizeLayer(mask_ds,[1],lyr,burn_values=[1])
            land=mask_ds.ReadAsArray()>0
        # Smoothstep feather covers the outer footprint only, not the coastline.
        # The map below remains a neutral land colour; there is no invented terrain.
        metres_per_display_pixel=(east-west)/width*math.cos(math.radians((ds+dn)/2))
        fade_px=max(1,args.edge_fade_km*1000/metres_per_display_pixel)
        x=np.minimum(np.arange(width),np.arange(width)[::-1]).astype(np.float32)
        y=np.minimum(np.arange(height),np.arange(height)[::-1]).astype(np.float32)
        if args.edge_fade_km:
            ux=np.minimum(1,x/fade_px);uy=np.minimum(1,y/fade_px)
            fade=(255*(uy*uy*(3-2*uy))[:,None]*(ux*ux*(3-2*ux))[None,:]).round().astype(np.uint8)
        else:
            fade=np.full((height,width),255,dtype=np.uint8)
        # Restrained, continuous hypsometric tint: valley greens, warm uplands, pale summits.
        stops=np.array([-430,-200,0,200,500,800,1200,1800,2800],dtype=float)
        colors=np.array([[153,178,160],[172,192,166],[193,204,174],[208,211,183],[220,211,178],[219,198,161],[210,181,143],[224,208,182],[247,239,222]],dtype=np.uint8)
        rgb=np.empty((height,width,3),dtype=np.uint8)
        for channel in range(3):rgb[:,:,channel]=np.interp(dz_display,stops,colors[:,channel]).round().astype(np.uint8)
        def encode(rgb,alpha):
            rgba=np.dstack([rgb,alpha]);stream=io.BytesIO()
            Image.fromarray(rgba).save(stream,format="WEBP",quality=92,method=4)
            return "data:image/webp;base64,"+base64.b64encode(stream.getvalue()).decode("ascii")
        dem_uri=encode(rgb,np.where(land&dem_valid,fade,0).astype(np.uint8))
        shade_rgb=np.repeat(shi[:,:,None],3,axis=2)
        datauri=encode(shade_rgb,np.where(land&dem_valid&(shi!=shade_nodata),fade,0).astype(np.uint8))
        display_bounds=[[ds,dw],[dn,de]]
        out={"meta":{"source":args.source,"filename":args.dem.name,"sha256":sha256_file(args.dem),"atlas_dataset_sha256":atlas["meta"]["sha256"],
                     "hillshade_filename":args.hillshade.name if args.hillshade else None,"hillshade_sha256":sha256_file(args.hillshade) if args.hillshade else None,"hillshade_size_px":[width,height],"hillshade_resampling":"bilinear (EPSG:3857); WebP quality 92","display_edge_fade_km":args.edge_fade_km,"display_fade_pixels":round(fade_px,1),"display_elevation_range_m":[float(dz_display[dem_valid&land].min()),float(dz_display[dem_valid&land].max())],"display_elevation_palette":[[float(v),"#"+"".join(f"{int(c):02x}" for c in col)] for v,col in zip(stops,colors)],
                     "resolution_m":args.resolution,"projection":"EPSG:32636","edge_count":len(weights),"covered_edges":int(covered.sum()),"edge_coverage":round(edge_coverage,6),"length_coverage":round(length_coverage,6),
                     "elevation_covered_edges":int(ecovered.sum()),"elevation_length_coverage":round(float(weights[ecovered].sum()/weights.sum()),6),
                     "elevation_min_m":round(float(z[valid].min()),1),"elevation_max_m":round(float(z[valid].max()),1),
                     "model":"Mean terrain slope (isotropic); M=1 grade<=0.06, else max(0.1, exp(-3.5*grade))."},
             "hillshade":{"image":datauri,"bounds":display_bounds,"default_opacity":0.35},
             "dem_relief":{"image":dem_uri,"bounds":display_bounds},
             "passability":passability,"gainloss_m":gainloss,"node_elevations_m":node_z,
             "edge_profile_offsets":np.r_[starts_e,len(profile_z)].tolist(),
             "edge_profile_elevations_m":[round(float(v),3) if np.isfinite(v) else None for v in profile_z]}
        args.output.parent.mkdir(exist_ok=True,parents=True)
        args.output.write_text("window.ATLAS_TERRAIN = "+json.dumps(out,ensure_ascii=False,separators=(",",":"),allow_nan=False).replace("</","<\\/")+";\n",encoding="utf-8")
        print(json.dumps(out["meta"],indent=2))
        print(f"Output: {args.output} ({args.output.stat().st_size/1024/1024:.2f} MiB)")
        if not covered.all():print("WARNING: incomplete slope coverage; fastest-journey optimisation remains disabled.",file=sys.stderr)
if __name__=="__main__":main()
