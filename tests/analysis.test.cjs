const assert=require("node:assert/strict"),A=require('../assets/analysis'),S=require('../assets/route-sites'),R=require('../assets/routing');
global.window={};for(const k of ['atlas-data','terrain-data','context','snaps'])require('../data/'+k);
const {ATLAS_DATA:D,ATLAS_CONTEXT:C,ATLAS_TERRAIN:T,SITE_SNAPS:snaps}=window,g=D.graph,engine=R.createEngine(g,T);
const top=name=>({node:D.toparchies.features.find(f=>f.properties.name===name).properties.node,name}),a=top('Jerusalem'),b=top('Jericho'),route=engine.solve(a,b);
route.stops=[a,b];
const fs=C.sites.map(properties=>({properties,geometry:{type:'Point',coordinates:properties.xy}})),index=S.createIndex(fs),water=S.createIndex(fs.filter(f=>f.properties.tags.includes('Water supply')));water.project=S.project;
const focus=f=>A.dated(f.properties,'early'),m=index.find(route,500,focus);
assert.equal(m.length,34);assert.equal(m.filter(x=>x.feature.properties.tags.includes('Water supply')).length,11);
const gaps=A.gaps(route,water,500,focus);assert.equal(gaps.length,12);assert(Math.abs(gaps.reduce((sum,v)=>sum+v.length,0)-route.distanceM)<1e-5);
const service=engine.accessibility(a,'walking',8);
let count=0;
for(const f of fs.filter(focus)){
 const s=snaps[f.properties.fid];if(!s||s[2]>500)continue;
 const h=A.arrival(s,g,T,4,a,service);
 if(h<=8){count++;const [edge,t]=s;const r=engine.solve(a,{edge,t,coord:require('../assets/research').edgeCoord(g,edge,t)},'time');assert(Math.abs(h-r.effortM/4000)<1e-7);}
}
assert.equal(count,138);console.log('PASS: 138 individual arrival times, corridor and water intervals');
for(const metric of ['time','distance','ascent']){
 const out=engine.solve(a,b,metric),back=engine.solve(b,a,metric);
 assert.equal(Math.round(out.effortM*60/4000),384);
 assert.equal(Math.round(back.effortM*60/4000),448);
 assert(Math.abs(out.ascentM-back.descentM)<.01);
 assert(Math.abs(out.distanceM-back.distanceM)<.01);
}
const e=R.createEngine({nodes:[[0,0],[1,0]],edges:[[0,1,1000]]},
 {passability:[1],gainloss_m:[[50,50]],edge_profile_offsets:[0,3],edge_profile_elevations_m:[0,50,0]});
const mid={edge:0,t:.5,coord:[.5,0]},left={edge:0,t:.25,coord:[.25,0]};
assert(Math.abs(e.solve(left,mid,'time').effortM-250*Math.exp(.35))<1e-8);
assert(Math.abs(e.solve(mid,left,'time').effortM-250)<1e-8);
assert(Math.abs(e.accessibility(mid,'walking',.0625).reachedLengthM-500)<1e-7);
