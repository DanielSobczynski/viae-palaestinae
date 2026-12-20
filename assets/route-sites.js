/* Spatial corridor query using WGS84 / UTM zone 36N (EPSG:32636).
   A site is included by its shortest planar distance to the chosen route polyline.
   Chainage follows exact graph edge lengths with interpolation along the nearest segment. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasRouteSites=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const rad=Math.PI/180,a=6378137,e2=0.0066943799901413165,ep2=e2/(1-e2),k0=.9996,lon0=33*rad;
  function project([lon,lat]){
    const phi=lat*rad,lam=lon*rad,s=Math.sin(phi),c=Math.cos(phi);
    const N=a/Math.sqrt(1-e2*s*s),T=Math.tan(phi)**2,C=ep2*c*c,A=c*(lam-lon0);
    const e4=e2*e2,e6=e4*e2;
    const M=a*((1-e2/4-3*e4/64-5*e6/256)*phi-(3*e2/8+3*e4/32+45*e6/1024)*Math.sin(2*phi)+(15*e4/256+45*e6/1024)*Math.sin(4*phi)-(35*e6/3072)*Math.sin(6*phi));
    return [500000+k0*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep2)*A**5/120),
            k0*(M+N*Math.tan(phi)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep2)*A**6/720))];
  }
  function createIndex(features,cellSize=2500){
    const cells=new Map(),cell=(x,y)=>Math.floor(x/cellSize)+":"+Math.floor(y/cellSize);
    const entries=[];
    features.forEach((f,i)=>{
      if(f.geometry?.type!=="Point"||!Array.isArray(f.geometry.coordinates)||!f.geometry.coordinates.every(Number.isFinite))return;
      const [x,y]=project(f.geometry.coordinates);
      const entry={f,i,x,y};entries.push(entry);const key=cell(x,y);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(entry);
    });
    function find(route,radiusM,predicate=()=>true){
      if(!Number.isFinite(radiusM)||radiusM<=0||!route||route.coordinates.length<2)return [];
      if(!Array.isArray(route.segmentLengthsM)||route.segmentLengthsM.length!==route.coordinates.length-1)throw Error("Route segment lengths missing");
      const coords=route.coordinates.map(project),matches=new Map(),r2=radiusM*radiusM;
      let chain=0;
      for(let i=0;i<coords.length-1;i++){
        const [ax,ay]=coords[i],[bx,by]=coords[i+1],dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy,len=route.segmentLengthsM[i];
        if(!(den>0)){chain+=len;continue;}
        const mx=Math.floor((Math.min(ax,bx)-radiusM)/cellSize),Mx=Math.floor((Math.max(ax,bx)+radiusM)/cellSize);
        const my=Math.floor((Math.min(ay,by)-radiusM)/cellSize),My=Math.floor((Math.max(ay,by)+radiusM)/cellSize);
        for(let x=mx;x<=Mx;x++)for(let y=my;y<=My;y++){
          const group=cells.get(x+":"+y);if(!group)continue;
          for(const s of group){
            if(!predicate(s.f))continue;
            const tx=s.x-ax,ty=s.y-ay,t=Math.max(0,Math.min(1,(tx*dx+ty*dy)/den));
            const dist2=(tx-t*dx)**2+(ty-t*dy)**2;
            if(dist2>r2)continue;
            const old=matches.get(s.i),chainageM=chain+len*t;
            if(!old||dist2<old.dist2-1e-8||(Math.abs(dist2-old.dist2)<=1e-8&&chainageM<old.chainageM))matches.set(s.i,{feature:s.f,chainageM,distanceM:Math.sqrt(dist2),dist2});
          }
        }
        chain+=len;
      }
      return [...matches.values()].sort((a,b)=>a.chainageM-b.chainageM||a.distanceM-b.distanceM||String(a.feature.properties.name).localeCompare(String(b.feature.properties.name)));
    }
    return {find,count:entries.length};
  }
  // Spreadsheet-safe string fields: protect against CSV formula injection from raw site descriptions.
  function csvCell(v){
    if(v==null)return "";
    if(typeof v==="number"&&Number.isFinite(v))return String(v);
    let s=String(v);if(/^[\s]*[=+\-@]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  function exportRows(matches,context){
    return matches.map((m,i)=>{
      const p=m.feature.properties,[lon,lat]=m.feature.geometry.coordinates;
      return {
        sequence:i+1,site_id:p.fid??"",name:p.name??"",type:p.type??"",dating:p.dating??"",century:p.century??"",size_class:p.size??"",area:p.area??"",source:p.source??"",comments:p.comments??"",context_sha256:context.contextHash??"",record_ref:p.id??"",link:p.link??"",features:p.features??"",mode:context.mode??"",time_to_nearest_point_h:m.hours??null,
        longitude:lon,latitude:lat,chainage_km:+(m.chainageM/1000).toFixed(3),distance_from_route_m:+m.distanceM.toFixed(1),corridor_m:context.radiusM,
        chronology_filter:context.chronology,departure:context.departure,destination:context.destination,route_objective:context.objective,route_distance_km:context.routeKm??null,dem_sha256:context.demHash??null,dataset:context.dataset,dataset_sha256:context.datasetHash,atlas_version:context.atlasVersion??null,dataset_version:context.datasetVersion??null,ordered_stops:context.stops?JSON.stringify(context.stops):null
      };
    });
  }
  function csv(matches,context){
    const rs=exportRows(matches,context);
    const keys=Object.keys(rs[0]||exportRows([{feature:{properties:{},geometry:{coordinates:[0,0]}},chainageM:0,distanceM:0}],context)[0]);
    return "\uFEFF"+keys.join(",")+"\r\n"+rs.map(r=>keys.map(k=>csvCell(r[k])).join(",")).join("\r\n");
  }
  function geojson(matches,context){
    const rs=exportRows(matches,context);
    return {type:"FeatureCollection",features:matches.map((m,i)=>({type:"Feature",geometry:m.feature.geometry,properties:rs[i]}))};
  }
  return {project,createIndex,exportRows,csv,geojson};
});
