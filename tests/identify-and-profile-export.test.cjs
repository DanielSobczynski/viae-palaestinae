const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const identify=require("../assets/identify"),routing=require("../assets/routing"),elev=require("../assets/elevation-profile"),exp=require("../assets/atlas-export");
const context={window:{}};
for(const name of ["atlas-data","terrain-data"])vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../data/"+name+".js"),"utf8"),context);
const D=context.window.ATLAS_DATA,T=context.window.ATLAS_TERRAIN,engine=routing.createEngine(D.graph,T);
const ri=identify.indexLines(D.roads.features),si=identify.indexLines(D.sources.features);
for(const f of D.sources.features){
 const part=f.geometry.coordinates[0],p=identify.project(part[Math.floor(part.length/2)]);
 const hits=si.find(p,2);assert(hits.some(h=>h.feature===f),"Feature not identifiable "+f.properties.fid);
 assert(si.find(p,2,x=>x===f).every(h=>h.feature===f));
}
const f=D.roads.features[0],p=identify.project(f.geometry.coordinates[0][5]);
assert(ri.find(p,2).some(h=>h.feature===f));
assert.equal(ri.find([1e10,1e10],100).length,0);
const top=new Map(D.toparchies.features.map(f=>[f.properties.name,{node:f.properties.node}]));
const route=engine.solve(top.get("Jerusalem"),top.get("Jericho"),"distance"),prof=elev.build(route,T);
const ji=identify.indexJourney(route),coord=route.coordinates[30],hit=ji.find(identify.project(coord),.5)[0];
assert(hit);const chain=identify.chainage(route,hit);assert(chain>=0&&chain<=route.distanceM);
assert(Math.abs(chain-route.segmentLengthsM.slice(0,30).reduce((a,b)=>a+b,0))<.001);
const meta={departure:"Jerusalem",destination:"Jericho",objective:"Shortest distance",distanceM:route.distanceM,ascent:route.ascentM,descent:route.descentM,demSource:T.meta.source,resolution:T.meta.resolution_m,demHash:T.meta.sha256,datasetHash:D.meta.sha256};
const csv=exp.profileCsv(prof,meta),rows=csv.trim().split("\r\n");
assert.equal(rows.length,prof.length+1);assert(rows[0].includes("elevation_m"));assert(rows[1].startsWith("0,0,"));assert(csv.includes(meta.demHash));assert(csv.includes('"Jerusalem","Jericho"'));
const last=rows.at(-1).split(",");assert(Math.abs(+last[0]-route.distanceM)<.001);assert(Math.abs(+last[2]-prof.at(-1).elevationM)<.001);
const rev=engine.solve(top.get("Jericho"),top.get("Jerusalem"),"distance"),r=elev.build(rev,T);
assert(Math.abs(r[0].elevationM-prof.at(-1).elevationM)<.001);
console.log("PASS: all 387 source sections identifiable at their real geometry; nearest-road match; filter; route chainage; CSV fields and DEM fingerprint; direction.");
