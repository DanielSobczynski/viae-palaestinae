/* Optional rendering test: npm install @napi-rs/canvas in a test environment.
   Exercises the real PNG renderer with layer/projection adapters and the actual atlas data.
   It is not a browser interaction test. */
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),{createCanvas,loadImage}=require("@napi-rs/canvas");
const identify=require("../assets/identify"),routing=require("../assets/routing"),elev=require("../assets/elevation-profile"),exp=require("../assets/atlas-export"),sites=require("../assets/route-sites");
global.document={createElement(tag){assert.equal(tag,"canvas");return createCanvas(1,1);}};
const context={window:{}};
for(const name of ["atlas-data","terrain-data","context"])vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../data/"+name+".js"),"utf8"),context);
const D=context.window.ATLAS_DATA,T=context.window.ATLAS_TERRAIN,engine=routing.createEngine(D.graph,T);
D.settlements.features=context.window.ATLAS_CONTEXT.sites.map(p=>({type:"Feature",properties:p,geometry:{type:"Point",coordinates:p.xy}}));
const R=require("../assets/research"),top=new Map(D.toparchies.features.map(f=>[f.properties.name,{name:f.properties.name,node:f.properties.node,coord:D.graph.nodes[f.properties.node]}]));
const route=R.solveJourney(engine,[top.get("Jerusalem"),top.get("Herodium"),top.get("Jericho")],"distance"),prof=elev.build(route,T),matches=sites.createIndex(D.settlements.features).find(route,500);
const meta={departure:"Jerusalem",destination:"Jericho",objective:"Shortest distance",distanceM:route.distanceM,ascent:route.ascentM,descent:route.descentM,demSource:T.meta.source,resolution:T.meta.resolution_m,demHash:T.meta.sha256,datasetHash:D.meta.sha256,stops:route.stops};
const output=process.argv[2]||null;
const ll=c=>({lat:c[1],lng:c[0]}),nested=c=>typeof c[0]==="number"?ll(c):c.map(nested);
class Base{constructor(options,z){this.options=options;this.z=z;}getPane(){return {style:{zIndex:String(this.z)}};}}
class Polyline extends Base{constructor(coords,opts,z){super(opts,z);this.coords=coords;}getLatLngs(){return this.coords;}}
class Polygon extends Polyline{}
class CircleMarker extends Base{constructor(coord,radius,opts,z){super(opts,z);this.coord=coord;this.radius=radius;}getRadius(){return this.radius;}getLatLng(){return this.coord;}}
class ImageOverlay extends Base{constructor(img,bounds,opts,z){super(opts,z);this.img=img;this.bounds=bounds;}getElement(){return this.img;}getBounds(){const [[s,w],[n,e]]=this.bounds;return{getNorthWest:()=>({lat:n,lng:w}),getSouthEast:()=>({lat:s,lng:e})};}}
class Tooltip extends Base{constructor(coord,label,opts,z){super(opts,z);this.coord=coord;this.label=label;}getLatLng(){return this.coord;}getContent(){return this.label;}}
const L={Polyline,Polygon,CircleMarker,ImageOverlay,Tooltip,point:([x,y])=>({x,y})};
(async()=>{
const chart=exp.profilePng(prof,matches,meta,elev.at);assert(chart.width===1800&&chart.height===780);
const profilePng=chart.toBuffer("image/png");assert(profilePng.length>10000);
if(output)fs.writeFileSync(path.join(output,"viae-v07-profile-check.png"),profilePng);
const bounds=D.meta.bounds,southWest=identify.project([bounds[0][1],bounds[0][0]]),northEast=identify.project([bounds[1][1],bounds[1][0]]);
const width=1100,height=740,scale=Math.min((width-80)/(northEast[0]-southWest[0]),(height-80)/(northEast[1]-southWest[1])),cx=(northEast[0]+southWest[0])/2,cy=(northEast[1]+southWest[1])/2;
const layers=[];
const coast=D.coast.geometry;
layers.push(new Polygon(nested(coast.coordinates),{fill:true,fillColor:"#ebe7d8",fillOpacity:1,color:"#b0bbb1",weight:.65,opacity:.55},210));
for(const [k,z,opacity] of [["dem_relief",215,1],["hillshade",220,.35]]){
 const img=await loadImage(Buffer.from(T[k].image.split(",")[1],"base64"));
 // Image loading completed; match the DOM image property consumed by the renderer.
 Object.defineProperty(img,"naturalWidth",{value:img.width});Object.defineProperty(img,"complete",{value:true});
 layers.push(new ImageOverlay(img,T[k].bounds,{opacity},z));
}
for(const f of D.roads.features)layers.push(new Polyline(nested(f.geometry.coordinates),{color:"#9c794c",opacity:.78,weight:2.1},410));
for(const f of D.settlements.features)layers.push(new CircleMarker(ll(f.geometry.coordinates),3,{color:"#fff9eb",weight:.85,fill:true,fillColor:"#38666a",fillOpacity:.92},425));
for(const m of matches)layers.push(new CircleMarker(ll(m.feature.geometry.coordinates),5,{color:"#fff9df",weight:1.4,fill:true,fillColor:"#a36c25",fillOpacity:.95},452));
for(const f of D.toparchies.features)layers.push(new CircleMarker(ll(f.geometry.coordinates),4.7,{color:"#fff9e9",weight:1.3,fill:true,fillColor:"#5f553b",fillOpacity:1},440));
layers.push(new Polyline(nested(route.coordinates),{color:"#fff9e7",opacity:.94,weight:8},450),new Polyline(nested(route.coordinates),{color:"#b94f35",opacity:1,weight:4.2},450));
for(const [p,color] of [[route.coordinates[0],"#384e43"],[route.coordinates.at(-1),"#b04b35"]])layers.push(new CircleMarker(ll(p),10,{color:"#fffaf0",weight:3,fill:true,fillColor:color,fillOpacity:1},460));
for(const f of D.toparchies.features.filter(f=>["Jerusalem","Jericho","Canatha","Gadara","Gaza","Sebaste","Sepphoris","Beersheba"].includes(f.properties.name)))layers.push(new Tooltip(ll(f.geometry.coordinates),f.properties.name,{className:"toparchy-label",offset:[8,0]},650));
const map={eachLayer:f=>layers.forEach(f),getSize:()=>({x:width,y:height}),latLngToContainerPoint(ll){const p=identify.project([ll.lng,ll.lat]);return{x:width/2+(p[0]-cx)*scale,y:height/2-(p[1]-cy)*scale};},containerPointToLatLng(p){return ll(identify.unproject([cx+(p[0]-width/2)/scale,cy-(p[1]-height/2)/scale]));},distance(a,b){const rad=Math.PI/180,dl=(b.lng-a.lng)*rad,dp=(b.lat-a.lat)*rad,h=Math.sin(dp/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dl/2)**2;return 6371000*2*Math.asin(Math.sqrt(h));}};
const legend=[{kind:"gradient",palette:T.meta.display_elevation_palette,label:"Elevation −430 to 2,800 m"},{kind:"swatch",color:"#b0b0aa",label:"Hillshade (35%)"},{kind:"line",color:"#9c794c",label:"Reconstructed roads"},{kind:"point",color:"#38666a",label:"Archaeological sites"},{kind:"point",color:"#5f553b",label:"Toparchies"},{kind:"point",color:"#a36c25",label:"Sites near route"},{kind:"line",color:"#b94f35",label:"Modelled journey"}];
const img=await exp.mapPng(map,L,{title:"Jerusalem → Jericho via Herodium",subtitle:"Shortest distance · "+(route.distanceM/1000).toFixed(2)+" km · Walking · Current map extent",legend,background:"#d5e4e6"}),png=img.toBuffer("image/png");
assert(img.width===2264&&img.height>1480);assert(png.length>100000);
if(output)fs.writeFileSync(path.join(output,"viae-v07-map-check.png"),png);
const alternative=R.solveJourney(engine,[top.get("Jerusalem"),top.get("Herodium"),top.get("Jericho")],"ascent");
layers.push(new Polyline(nested(alternative.coordinates),{color:"#187c83",opacity:.95,weight:5.5,dashArray:"8 5"},445));
const comparison=await exp.mapPng(map,L,{title:"Journey comparison",legend:[...legend,{kind:"line",color:"#187c83",label:"Least ascent"}]});if(output)fs.writeFileSync(path.join(output,"viae-v07-alternatives-check.png"),comparison.toBuffer("image/png"));
for(let i=layers.length-1;i>=0;i--)if(layers[i].z>=445&&layers[i].z<650)layers.splice(i,1);
const reach=engine.accessibility(top.get("Jerusalem"),"walking",8),colors=["#28756b","#709d75","#d4a449","#b86542"],bands=[[],[],[],[]];
for(const seg of reach.bands)bands[seg.band].push([R.edgeCoord(D.graph,seg.edgeIndex,seg.fromFraction),R.edgeCoord(D.graph,seg.edgeIndex,seg.toFraction)]);
for(let i=3;i>=0;i--)layers.push(new Polyline(nested(bands[i]),{color:colors[i],weight:4,opacity:.95,lineCap:"butt"},447));
const access=await exp.mapPng(map,L,{title:"Accessibility from Jerusalem",subtitle:"8 h walking · 174.03 km reachable roads",legend:colors.map((color,i)=>({kind:"line",color,label:(i*2)+" – "+((i+1)*2)+" h"}))});assert(access.toBuffer("image/png").length>100000);if(output)fs.writeFileSync(path.join(output,"viae-v07-access-check.png"),access.toBuffer("image/png"));
console.log("PASS: actual terrain, roads, settlement symbols, route and labels rendered to map PNG; sampled profile rendered to 1800 × 780 PNG.");
})().catch(err=>{console.error(err);process.exit(1)});
