/* Multi-leg routing, versioned permalink state and evidence accounting. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasResearch=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 const VERSION="1.0.0",DATA_VERSION="Atlas snapshot 2",MAX_STOPS=12;
 const CODES=["LCP","RIR","OR","FIELDWORK"];
 const sameEndpoint=(a,b)=>Number.isInteger(a.node)&&a.node===b.node||Number.isInteger(a.edge)&&a.edge===b.edge&&Math.abs(a.t-b.t)<1e-10;
 function solveJourney(engine,endpoints,metric){
   if(!Array.isArray(endpoints)||endpoints.length<2||endpoints.length>MAX_STOPS+2||endpoints.some(x=>!x))throw Error("Choose all journey stops");
   const result={metric,path:[],coordinates:[],segments:[],segmentLengthsM:[],distanceM:0,effortM:0,missingM:0,zmissingM:0,ascentM:0,descentM:0,legs:[],stops:[]};
   for(let i=0;i<endpoints.length-1;i++){
     const a=endpoints[i],b=endpoints[i+1];let r;
     if(sameEndpoint(a,b))r={path:[],coordinates:[a.coord||b.coord],segments:[],segmentLengthsM:[],distanceM:0,effortM:0,missingM:0,zmissingM:0,ascentM:0,descentM:0};
     else r=engine.solve(a,b,metric);
     if(!r)return null;
     result.legs.push({from:a.name,to:b.name,distanceM:r.distanceM,effortM:r.effortM,missingM:r.missingM,ascentM:r.ascentM,descentM:r.descentM,startChainageM:result.distanceM});
     result.stops.push({name:a.name,coord:a.coord||r.coordinates[0],chainageM:result.distanceM,snapM:a.snapM??0,ref:a.ref??null});
     for(let j=0;j<r.segments.length;j++){
       if(r.segmentLengthsM[j]<=1e-8)continue;
       if(!result.coordinates.length)result.coordinates.push(r.coordinates[j]);
       result.coordinates.push(r.coordinates[j+1]);result.segments.push(r.segments[j]);result.segmentLengthsM.push(r.segmentLengthsM[j]);
     }
     result.path.push(...r.path);
     for(const k of ["distanceM","effortM","missingM","zmissingM"])result[k]+=r[k];
     for(const k of ["ascentM","descentM"])result[k]=result[k]==null||r[k]==null?null:result[k]+r[k];
   }
   const end=endpoints.at(-1);result.stops.push({name:end.name,coord:end.coord||result.coordinates.at(-1),chainageM:result.distanceM,snapM:end.snapM??0,ref:end.ref??null});
   if(!result.coordinates.length)result.coordinates=[endpoints[0].coord];
   return result;
 }
 function signature(route){return route.segments.map(s=>s.edgeIndex+":"+s.fromFraction.toFixed(9)+":"+s.toFraction.toFixed(9)).join("|");}
 function evidenceStats(route,evidence){
   const combos=new Map(),byCode=Object.fromEntries(CODES.map(c=>[c,0]));let total=0,covered=0;
   for(const seg of route.segments){
     const lo=Math.min(seg.fromFraction,seg.toFraction),hi=Math.max(seg.fromFraction,seg.toFraction),span=hi-lo;if(span<=0)continue;
     let matched=0;
     for(const [a,b,mask] of evidence.edges[seg.edgeIndex]||[]){
       const overlap=Math.max(0,Math.min(hi,b)-Math.max(lo,a));if(!overlap)continue;
       const length=seg.distanceM*overlap/span;matched+=length;
       if(mask){covered+=length;const key=CODES.filter((c,k)=>mask&(1<<k)).join(" + ");combos.set(key,(combos.get(key)||0)+length);CODES.forEach((c,k)=>{if(mask&(1<<k))byCode[c]+=length;});}
       else combos.set("Unmatched",(combos.get("Unmatched")||0)+length);
     }
     const missing=Math.max(0,seg.distanceM-matched);if(missing)combos.set("Unmatched",(combos.get("Unmatched")||0)+missing);total+=seg.distanceM;
   }
   const list=[...combos].filter(x=>x[1]>1e-6).sort((a,b)=>b[1]-a[1]);return {totalM:total,coveredM:covered,combos:list.map(([code,lengthM])=>({code,lengthM,percent:total?100*lengthM/total:0})),byCode:Object.entries(byCode).map(([code,lengthM])=>({code,lengthM,percent:total?100*lengthM/total:0}))};
 }
 function endpointRef(ep){
   if(ep.ref)return ep.ref;
   if(ep.siteId!=null)return "s:"+ep.siteId;
   if(ep.fid!=null)return "t:"+ep.fid;
   if(Number.isInteger(ep.edge)&&Number.isFinite(ep.t))return "e:"+ep.edge+":"+String(ep.t);
   throw Error("Cannot encode this endpoint");
 }
 function encode(state){
   const p=new URLSearchParams();p.set("v",VERSION);p.set("data",state.dataHash);p.set("dem",state.demHash||"none");p.set("kind",state.kind||"journey");
   p.set("stops",state.stops.map(endpointRef).join(","));p.set("mode",state.mode);
   if(state.kind==="access"){p.set("hours",String(state.hours));}
   else{p.set("objective",state.objective);p.set("day",String(state.day));p.set("radius",String(state.radius));p.set("dating",state.dating);p.set("alternatives",state.alternatives?"1":"0");p.set("highlights",state.highlights===false?"0":"1");}
   return "#"+p.toString();
 }
 function decode(hash,dataHash,demHash){
   const p=new URLSearchParams(String(hash).replace(/^#/,""));if(!p.has("stops"))return null;
   if(![VERSION,"0.11.0","0.10.0"].includes(p.get("v"))||p.get("data")!==dataHash||p.get("dem")!==(demHash||"none"))throw Error("This link uses a different atlas or terrain version; results cannot be reproduced safely.");
   const kind=p.get("kind"),refs=p.get("stops").split(","),mode=p.get("mode");
   if(!["journey","access"].includes(kind)||!["walking","ox","pack","horse"].includes(mode)||refs.some(x=>! /^(?:[ts]:\d+|e:\d+:(?:\d+(?:\.\d+)?|\d+(?:\.\d+)?e[-+]?\d+))$/i.test(x)))throw Error("Invalid shared journey parameters");
   if(kind==="access"){
     const hours=Number(p.get("hours"));if(refs.length!==1||!Number.isFinite(hours)||hours<1||hours>72)throw Error("Invalid accessibility link");return {kind,refs,mode,hours};
   }
   const objective=p.get("objective"),day=Number(p.get("day")),radius=Number(p.get("radius")),dating=p.get("dating");
   if(refs.length<2||refs.length>MAX_STOPS+2||!["distance","time","ascent"].includes(objective)||![6,8,10,12].includes(day)||![100,250,500,1000,2000,5000].includes(radius)||!["all","hellenistic","early","roman","unknown","persian","er","general","late","byzantine"].includes(dating))throw Error("Invalid shared journey settings");
   return {kind,refs,mode,objective,day,radius,dating,alternatives:p.get("alternatives")==="1",highlights:p.get("highlights")!=="0"};
 }
 function edgeCoord(graph,index,f){const [a,b]=graph.edges[index],u=graph.nodes[a],v=graph.nodes[b];return [u[0]+(v[0]-u[0])*f,u[1]+(v[1]-u[1])*f];}
 return {VERSION,DATA_VERSION,MAX_STOPS,CODES,solveJourney,signature,evidenceStats,encode,decode,endpointRef,edgeCoord};
});
