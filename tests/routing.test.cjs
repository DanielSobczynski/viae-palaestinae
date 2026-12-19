const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createEngine}=require("../assets/routing.js");
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../data/atlas-data.js"),"utf8"),context);
const D=context.window.ATLAS_DATA, g=D.graph, engine=createEngine(g);
assert.equal(g.nodes.length,22774);
assert.equal(g.edges.length,23252);
assert.equal(D.toparchies.features.length,39);
const names=new Map(D.toparchies.features.map(f=>[f.properties.name,{node:f.properties.node}]));
const expected={"Jericho":24.27,"Herodium":15.503,"Sebaste":72.321,"Beersheba":80.399,"Sepphoris":144.718,"Gaza":92.654};
for (const [name,km] of Object.entries(expected)){
 const route=engine.solve(names.get("Jerusalem"),names.get(name));
 assert(route && route.coordinates.length>1);
 assert(Math.abs(route.distanceM/1000-km)<.002, name+" distance");
 const reverse=engine.solve(names.get(name),names.get("Jerusalem"));
 assert(Math.abs(route.distanceM-reverse.distanceM)<.001, name+" symmetry");
 console.log(name, (route.distanceM/1000).toFixed(3)+" km");
}
for(const [name,ep] of names){const result=engine.solve(names.get("Jerusalem"),ep);assert(result&&Number.isFinite(result.distanceM),name+" reachable");}
const [a,b,w]=g.edges[100];
const [x,y]=g.nodes[a],[x2,y2]=g.nodes[b];
const p=t=>({edge:100,t,coord:[x+(x2-x)*t,y+(y2-y)*t]});
const mid=engine.solve(p(.2),p(.7));
assert(Math.abs(mid.distanceM-w*.5)<1e-7);
assert.equal(mid.coordinates.length,2);
assert(Math.abs(engine.solve(p(.25),{node:a}).distanceM-w*.25)<1e-7);
assert.equal(engine.solve({node:a},{node:a}).distanceM,0);
const e2=createEngine({nodes:[[0,0],[1,1],[2,2]],edges:[[0,1,1]]});
assert.equal(e2.solve({node:0},{node:2}),null);
console.log("PASS: known distances, reverse symmetry, all 39 centres reachable, virtual endpoints on one edge and endpoint segment fractions, zero route and disconnected graph.");
const {travelStats,passability,MODES}=require("../assets/routing.js");
const route=engine.solve(names.get("Jerusalem"),names.get("Jericho"));
for(const [mode,speed] of Object.entries({walking:4,ox:2,pack:4.5,horse:6})){
 const stats=travelStats(route,mode,8);
 assert.equal(stats.speed,speed);assert.equal(stats.terrainAdjusted,false);
 assert(Math.abs(stats.timeHours-24.2698/speed)<.002);
 assert(Math.abs(stats.travelDays-stats.timeHours/8)<1e-12);
 console.log(mode,stats.timeHours.toFixed(3)+"h");
}
assert.equal(passability(.05),1);
assert(Math.abs(passability(.1)-Math.exp(-.35))<1e-9);
assert.equal(passability(10),.1);
assert.equal(passability(-1),null);
const withTerrain=createEngine({nodes:[[0,0],[1,1],[2,2]],edges:[[0,1,100],[0,2,70],[2,1,70]]},{passability:[.3,1,1]});
assert.equal(withTerrain.terrainComplete,true);
let short=withTerrain.solve({node:0},{node:1},"distance");
let fast=withTerrain.solve({node:0},{node:1},"time");
assert.equal(short.distanceM,100);assert.equal(fast.distanceM,140);assert.equal(fast.effortM,140);
assert.equal(travelStats(short,"walking").terrainAdjusted,true);
assert(travelStats(short,"walking").timeHours>travelStats(fast,"walking").timeHours);
const partial=createEngine({nodes:[[0,0],[1,1],[2,2]],edges:[[0,1,100],[1,2,100]]},{passability:[.5,null]});
assert.throws(()=>partial.solve({node:0},{node:2},"time"));
assert.equal(travelStats(partial.solve({node:0},{node:1}),"walking").terrainAdjusted,true);
assert.equal(travelStats(partial.solve({node:0},{node:2}),"walking").terrainAdjusted,false);
console.log("PASS: transport time, daily budgets, slope penalty, time optimisation, incomplete-DEM fallback.");
