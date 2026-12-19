const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm"),R=require("../assets/research"),Routing=require("../assets/routing"),Elevation=require("../assets/elevation-profile");
const context={window:{}};for(const f of ["atlas-data.js","terrain-data.js","evidence-data.js"])vm.runInNewContext(fs.readFileSync(__dirname+"/../data/"+f,"utf8"),context);
const {ATLAS_DATA:D,ATLAS_TERRAIN:T,ATLAS_EVIDENCE:E}=context.window,g=D.graph,engine=Routing.createEngine(g,T);
const names=new Map(D.toparchies.features.map(f=>[f.properties.name,{name:f.properties.name,node:f.properties.node,ref:"t:"+f.properties.fid,coord:g.nodes[f.properties.node]}]));
const a=names.get("Jerusalem"),b=names.get("Jericho"),c=names.get("Sebaste");
const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`);
for(const objective of engine.availableObjectives()){
  const direct=engine.solve(a,b,objective),single=R.solveJourney(engine,[a,b],objective);near(direct.distanceM,single.distanceM);assert.equal(R.signature(direct),R.signature(single));
  const multi=R.solveJourney(engine,[a,b,c,a],objective),legs=[[a,b],[b,c],[c,a]].map(([x,y])=>engine.solve(x,y,objective));near(multi.distanceM,legs.reduce((s,r)=>s+r.distanceM,0));near(multi.effortM,legs.reduce((s,r)=>s+r.effortM,0));near(multi.ascentM,legs.reduce((s,r)=>s+r.ascentM,0));near(multi.stops[1].chainageM,legs[0].distanceM);near(multi.stops.at(-1).chainageM,multi.distanceM);assert.equal(multi.stops.length,4);assert.equal(multi.coordinates.length,multi.segments.length+1);near(Elevation.build(multi,T).at(-1).distanceM,multi.distanceM);
  const stats=R.evidenceStats(multi,E);near(stats.totalM,multi.distanceM);near(stats.combos.reduce((sum,o)=>sum+o.lengthM,0),multi.distanceM,1e-4);near(stats.combos.reduce((sum,o)=>sum+o.percent,0),100,1e-6);assert(stats.byCode.every(x=>x.percent<=100+1e-6));assert(stats.coveredM<=stats.totalM+1e-6);
  console.log(objective,"round trip via Jericho & Sebaste",(multi.distanceM/1000).toFixed(2)+" km",(stats.coveredM/stats.totalM*100).toFixed(3)+"% source coverage");
}
const z=R.solveJourney(engine,[a,a,b],"distance");assert.equal(z.legs[0].distanceM,0);near(z.distanceM,engine.solve(a,b).distanceM);
const point=t=>({name:"Map point",edge:100,t,coord:R.edgeCoord(g,100,t)});
const partial=R.solveJourney(engine,[point(.2),point(.7),point(.2)],"distance");near(partial.distanceM,g.edges[100][2]);near(R.evidenceStats(partial,E).totalM,partial.distanceM);
const state={kind:"journey",dataHash:D.meta.sha256,demHash:T.meta.sha256,stops:[a,{siteId:12},point(1e-7),b],mode:"walking",objective:"time",day:8,radius:500,dating:"early",alternatives:true,highlights:false};
const decoded=R.decode(R.encode(state),D.meta.sha256,T.meta.sha256);assert.deepEqual(decoded.refs,[a.ref,"s:12","e:100:1e-7",b.ref]);assert.equal(decoded.alternatives,true);assert.equal(decoded.highlights,false);assert.throws(()=>R.decode(R.encode(state),"changed",T.meta.sha256),/different atlas/);assert.throws(()=>R.decode(R.encode(state),D.meta.sha256,"changed"),/different atlas/);
const acState={kind:"access",dataHash:D.meta.sha256,demHash:T.meta.sha256,stops:[a],mode:"walking",hours:8};assert.deepEqual(R.decode(R.encode(acState),D.meta.sha256,T.meta.sha256),{kind:"access",refs:[a.ref],mode:"walking",hours:8});
assert.equal(E.edges.length,g.edges.length);for(const arr of E.edges){near(arr.reduce((s,[x,y])=>s+y-x,0),1);let end=0;for(const [x,y,mask] of arr){near(x,end);assert(y>=x&&mask>=0&&mask<=15);end=y;}}
const access=engine.accessibility(a,"walking",8),small=engine.accessibility(a,"walking",4);assert(access.reachedLengthM>small.reachedLengthM);assert(access.reachedLengthM<=E.meta.network_length_m);near(access.bandLengthsM.reduce((x,y)=>x+y,0),access.reachedLengthM);
const reached=[...names.values()].filter(x=>access.nodeHours[x.node]!=null);for(const dest of names.values()){const route=engine.solve(a,dest,"time"),hours=Routing.travelStats(route,"walking",8).timeHours;assert.equal(access.nodeHours[dest.node]!=null,hours<=8+1e-8,dest.name);if(hours<=8)near(access.nodeHours[dest.node],hours);}
const sums=new Map();for(const seg of access.bands){const prev=sums.get(seg.edgeIndex);assert(!prev||seg.fromFraction>=prev.toFraction-1e-10,"interval overlap");sums.set(seg.edgeIndex,seg);}
console.log("Jerusalem, walking 8 h:",(access.reachedLengthM/1000).toFixed(2)+" km reachable;",reached.length+" toparchies:",reached.map(x=>x.name).join(", "));
const fake=Routing.createEngine({nodes:[[0,0],[1,0]],edges:[[0,1,10000]]},{passability:[1],gainloss_m:[[0,0]]});
const service=fake.accessibility({edge:0,t:.5},"walking",.5);near(service.reachedLengthM,4000);near(service.bands[0].fromFraction,.3);near(service.bands.at(-1).toFraction,.7);assert.equal(service.nodeHours[0],null);assert.equal(service.nodeHours[1],null);service.bandLengthsM.forEach(m=>near(m,1000));const fromNode=fake.accessibility({node:0},"walking",.5);near(fromNode.reachedLengthM,2000);
console.log("PASS: ordered legs and loops, partial edges, exact fingerprints, evidence partition, disjoint service-area bands, node reachability and virtual-origin clipping.");
