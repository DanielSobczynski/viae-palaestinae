/* Deterministic nearest-feature identification independent of renderer stacking. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasIdentify=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 function project(c){const lat=Math.max(-85.05112878,Math.min(85.05112878,c[1]))*Math.PI/180;return [6378137*c[0]*Math.PI/180,6378137*Math.log(Math.tan(Math.PI/4+lat/2))];}
 function unproject(p){return [p[0]/6378137*180/Math.PI,(2*Math.atan(Math.exp(p[1]/6378137))-Math.PI/2)*180/Math.PI];}
 function segment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;const xy=[a[0]+t*dx,a[1]+t*dy];return {t,xy,distance:Math.hypot(p[0]-xy[0],p[1]-xy[1])};}
 function indexLines(features){
   const lines=features.map(feature=>{const parts=(feature.geometry.type==="LineString"?[feature.geometry.coordinates]:feature.geometry.coordinates).map(line=>line.map(project));let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const part of parts)for(const p of part){minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}return{feature,parts,minX,minY,maxX,maxY};});
   function find(p,tolerance,predicate=()=>true){
     const out=[];for(const item of lines){if(!predicate(item.feature)||p[0]<item.minX-tolerance||p[0]>item.maxX+tolerance||p[1]<item.minY-tolerance||p[1]>item.maxY+tolerance)continue;
       let best=null;for(let k=0;k<item.parts.length;k++){const part=item.parts[k];for(let i=1;i<part.length;i++){const hit=segment(p,part[i-1],part[i]);if(hit.distance<=tolerance&&(!best||hit.distance<best.distance))best={...hit,feature:item.feature,part:k,segment:i-1};}}
       if(best)out.push(best);
     }
     return out.sort((a,b)=>a.distance-b.distance||Number(a.feature.properties?.fid??0)-Number(b.feature.properties?.fid??0));
   }
   return {find};
 }
 function indexJourney(route){return indexLines([{type:"Feature",properties:{fid:0},geometry:{type:"LineString",coordinates:route.coordinates}}]);}
 function chainage(route,hit){let d=0;for(let i=0;i<hit.segment;i++)d+=route.segmentLengthsM[i];return d+hit.t*route.segmentLengthsM[hit.segment];}
 return {project,unproject,segment,indexLines,indexJourney,chainage};
});
