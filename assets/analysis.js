(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.SiteAnalysis=factory()})(globalThis,function(){
const periods={persian:"Persian",hellenistic:"Hellenistic",er:"Early Roman",general:"Roman · unspecified",late:"Late Roman",byzantine:"Byzantine",unknown:"Undated"};
function dated(p,key){
 const d=(p.dating||'').trim().toLowerCase(),tags=d.split('|').map(x=>x.trim());
 if(key==='all')return true;
 if(key==='early')return p.focus;
 if(key==='unknown')return !d;
 if(key==='roman')return d.includes('roman');
 return tags.some(t=>({persian:/^persian( \(iron iii\))?$/,hellenistic:/^((early|late) )?hellenistic$/,er:/^early roman$/,general:/^roman$/,late:/^late roman$/,byzantine:/^((early|late) )?byzantine$/}[key])?.test(t));
}
function gaps(route,index,radius,accept){
 const last=new Map(),events=[];let chain=0;
 route.segmentLengthsM.forEach((len,i)=>{
  const segment={coordinates:route.coordinates.slice(i,i+2),segmentLengthsM:[len]};
  for(const m of index.find(segment,radius,accept)){
   const id=m.feature.properties.fid,prev=last.get(id),at=chain+m.chainageM;
   if(prev&&prev.i===i-1&&prev.exit){
    prev.i=i;if(m.distanceM<prev.distanceM){prev.at=at;prev.distanceM=m.distanceM;}
   }else{const e={i,at,distanceM:m.distanceM,p:m.feature.properties};last.set(id,e);events.push(e)}
   const point=index.project(segment.coordinates[1]),xy=index.project(m.feature.geometry.coordinates);
   last.get(id).exit=Math.hypot(point[0]-xy[0],point[1]-xy[1])<=radius+1e-6;
  }chain+=len;
 });
 const points=[{at:0,p:{name:route.stops[0].name}},...events.sort((a,b)=>a.at-b.at),{at:chain,p:{name:route.stops.at(-1).name}}];
 return points.slice(1).map((b,i)=>({a:points[i],b,length:b.at-points[i].at}));
}
function arrival(snap,graph,terrain,speed,origin,r){
 const [edge,t]=snap,[a,b,len]=graph.edges[edge],cost=len/terrain.passability[edge]/1000/speed;
 return Math.min((r.nodeHours[a]??Infinity)+t*cost,(r.nodeHours[b]??Infinity)+(1-t)*cost,origin.edge===edge?Math.abs(t-origin.t)*cost:Infinity);
}
return {periods,dated,gaps,arrival};
});
