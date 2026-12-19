/* Associate graph edge fractions with nearby, aligned reconstruction-source geometry.
   Reproducible UTM36N interval clipping, not confidence weighting. */
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {project}=require("../assets/route-sites.js"),{CODES}=require("../assets/research.js");
const root=path.join(__dirname,".."),context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,"data/atlas-data.js"),"utf8"),context);
const D=context.window.ATLAS_DATA,graph=D.graph,cellSize=200,tolerance=3,maxAngleDegrees=20,minDot=Math.cos(maxAngleDegrees*Math.PI/180);
const cells=new Map(),key=(x,y)=>x+":"+y,parts=[];
function eachCell(a,b,pad,fn){for(let x=Math.floor((Math.min(a[0],b[0])-pad)/cellSize);x<=Math.floor((Math.max(a[0],b[0])+pad)/cellSize);x++)for(let y=Math.floor((Math.min(a[1],b[1])-pad)/cellSize);y<=Math.floor((Math.max(a[1],b[1])+pad)/cellSize);y++)fn(key(x,y));}
for(const f of D.sources.features){
 const mask=String(f.properties.source).split(";").map(s=>s.trim()).reduce((m,c)=>{const i=CODES.indexOf(c);if(i<0)throw Error("Unknown source code "+c);return m|(1<<i)},0);
 for(const line of f.geometry.coordinates){const pts=line.map(project);for(let j=1;j<pts.length;j++){
  const p=pts[j-1],q=pts[j],len=Math.hypot(q[0]-p[0],q[1]-p[1]);if(len<1e-8)continue;
  const item={p,q,len,mask,id:parts.length};parts.push(item);
  eachCell(p,q,tolerance,k=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);});
 }}
}
const nodes=graph.nodes.map(project);
function clip(interval,f0,f1,min,max){
 const delta=f1-f0;
 if(Math.abs(delta)<1e-12)return f0>=min&&f0<=max?interval:null;
 const a=(min-f0)/delta,b=(max-f0)/delta,lo=Math.max(interval[0],Math.min(a,b)),hi=Math.min(interval[1],Math.max(a,b));
 return hi-lo>1e-10?[lo,hi]:null;
}
let total=0,covered=0,edgeCount=0;
const edges=graph.edges.map(([u,v,len])=>{
 total+=len;const a=nodes[u],b=nodes[v],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),candidates=new Map();
 eachCell(a,b,tolerance,k=>{for(const item of cells.get(k)||[])candidates.set(item.id,item);});
 const matches=[];
 for(const item of candidates.values()){
  const sx=(item.q[0]-item.p[0])/item.len,sy=(item.q[1]-item.p[1])/item.len;
  if(Math.abs((sx*dx+sy*dy)/length)<minDot)continue;
  const ax=a[0]-item.p[0],ay=a[1]-item.p[1],along0=ax*sx+ay*sy,along1=along0+dx*sx+dy*sy,cross0=-ax*sy+ay*sx,cross1=cross0-dx*sy+dy*sx;
  let m=clip([0,1],along0,along1,0,item.len);if(m)m=clip(m,cross0,cross1,-tolerance,tolerance);
  if(m)matches.push([m[0],m[1],item.mask]);
 }
 const breaks=[0,1];for(const m of matches)breaks.push(m[0],m[1]);breaks.sort((x,y)=>x-y);
 const intervals=[];let edgeCovered=0;
 for(let j=1;j<breaks.length;j++){let lo=breaks[j-1],hi=breaks[j];if(hi-lo<1e-10)continue;const mid=(lo+hi)/2,mask=matches.reduce((m,x)=>mid>=x[0]&&mid<=x[1]?m|x[2]:m,0);
   if(mask)edgeCovered+=(hi-lo)*len;
   if(intervals.at(-1)?.[2]===mask)intervals.at(-1)[1]=hi;else intervals.push([lo,hi,mask]);
 }
 covered+=edgeCovered;if(edgeCovered>0)edgeCount++;
 return intervals.map(([lo,hi,mask])=>[+lo.toFixed(10),+hi.toFixed(10),mask]);
});
const data={meta:{atlas_dataset_sha256:D.meta.sha256,projection:"EPSG:32636",tolerance_m:tolerance,max_angle_degrees:maxAngleDegrees,method:"Aligned source-segment interval clipped to 3 m perpendicular distance and source segment extent; union codes by edge fraction.",source_codes:CODES,graph_edges:graph.edges.length,edges_with_match:edgeCount,network_length_m:total,matched_length_m:covered},edges};
fs.writeFileSync(path.join(root,"data/evidence-data.js"),"window.ATLAS_EVIDENCE = "+JSON.stringify(data)+";\n");
console.log(JSON.stringify(data.meta,null,2));console.log("Covered network length:",(covered/total*100).toFixed(2)+"%");
