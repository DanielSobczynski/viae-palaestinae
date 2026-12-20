const fs=require('fs'),sites=require('../assets/route-sites');
global.window={}; require('../data/atlas-data'); require('../data/context');
const graph=window.ATLAS_DATA.graph,index=sites.createIndex(window.ATLAS_CONTEXT.sites.map(properties=>({properties,geometry:{type:'Point',coordinates:properties.xy}}))),nearest={};
graph.edges.forEach(([a,b,len],i)=>{
 for(const m of index.find({coordinates:[graph.nodes[a],graph.nodes[b]],segmentLengthsM:[len]},2000)){
  const id=m.feature.properties.fid;
  if(!nearest[id]||nearest[id][2]>m.distanceM)nearest[id]=[i,m.chainageM/len,m.distanceM];
 }
});
fs.writeFileSync('data/snaps.js','window.SITE_SNAPS='+JSON.stringify(nearest)+';\n');
console.log(Object.keys(nearest).length);
