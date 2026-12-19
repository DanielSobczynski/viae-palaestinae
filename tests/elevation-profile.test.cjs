const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const routing=require("../assets/routing.js"),profile=require("../assets/elevation-profile.js");
const context={window:{}};
for(const name of ["atlas-data","terrain-data"])vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../data/"+name+".js"),"utf8"),context);
const D=context.window.ATLAS_DATA,T=context.window.ATLAS_TERRAIN,engine=routing.createEngine(D.graph,T);
assert.equal(T.meta.hillshade_filename,"SRTM_HS.tif");
assert.equal(T.edge_profile_offsets.length,D.graph.edges.length+1);
assert.equal(T.edge_profile_offsets.at(-1),T.edge_profile_elevations_m.length);
assert(T.edge_profile_elevations_m.every(Number.isFinite));
const top=new Map(D.toparchies.features.map(f=>[f.properties.name,{node:f.properties.node}]));
function check(r){
 const p=profile.build(r,T);assert(p.length>=2);assert(Math.abs(p.at(-1).distanceM-r.distanceM)<1e-6);
 assert(p.every((q,i)=>Number.isFinite(q.elevationM)&&(i===0||q.distanceM>p[i-1].distanceM)));
 assert.deepEqual(p[0].coord,Array.from(r.coordinates[0]));assert(Math.abs(p.at(-1).coord[0]-r.coordinates.at(-1)[0])<1e-10);
 let up=0,down=0;for(let i=1;i<p.length;i++){const dz=p[i].elevationM-p[i-1].elevationM;up+=Math.max(dz,0);down+=Math.max(-dz,0);}
 assert(Math.abs(up-r.ascentM)<1);assert(Math.abs(down-r.descentM)<1);
 const half=profile.at(p,r.distanceM/2);assert(Math.abs(half.distanceM-r.distanceM/2)<1e-5);
 return p;
}
for(const [a,b] of [["Jerusalem","Gaza"],["Jerusalem","Jericho"],["Jerusalem","Sepphoris"],["Gadara","Heshbon"]])for(const objective of ["distance","time","ascent"]){
 const r=engine.solve(top.get(a),top.get(b),objective),p=check(r),reverse=check(engine.solve(top.get(b),top.get(a),objective));
 if(objective==="distance"){assert(Math.abs(p[0].elevationM-reverse.at(-1).elevationM)<.001);assert(Math.abs(p.at(-1).elevationM-reverse[0].elevationM)<.001);}
 if(a==="Jerusalem"&&b==="Jericho"&&objective==="distance")console.log("Jerusalem → Jericho:", p.length,"profile samples;",p[0].elevationM,"m →",p.at(-1).elevationM,"m");
}
let edge=D.graph.edges.findIndex((e,i)=>T.edge_profile_offsets[i+1]-T.edge_profile_offsets[i]>3);
const e=D.graph.edges[edge],a=D.graph.nodes[e[0]],b=D.graph.nodes[e[1]],pick=t=>({edge,t,coord:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]});
const f=check(engine.solve(pick(.21),pick(.79),"distance")),r=check(engine.solve(pick(.79),pick(.21),"distance"));
assert(Math.abs(f[0].elevationM-r.at(-1).elevationM)<1e-6);
assert(Math.abs(f.at(-1).elevationM-r[0].elevationM)<1e-6);
console.log("PASS: actual hillshade provenance, profile chainage, elevation agreement, objective changes, reversal and fractional road endpoints.");
