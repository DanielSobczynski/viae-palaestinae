/* Offline cartographic PNG and sampled-profile CSV/PNG exports. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasExport=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 const font="Arial, sans-serif",green="#384e43",paper="#fbfaf5";
 const num=(v,d=0)=>Number.isFinite(v)?v.toFixed(d):"";
 function cell(v){return v==null?"":typeof v==="number"?String(v):'"'+String(v).replaceAll('"','""')+'"';}
 function profileCsv(points,meta){
   const fields=["chainage_m","chainage_km","elevation_m","longitude","latitude","departure","destination","objective","dem_source","dem_resolution_m","dem_sha256","dataset_sha256","atlas_version","dataset_version","ordered_stops"];
   return [fields.join(","),...points.map(p=>[+p.distanceM.toFixed(3),+(p.distanceM/1000).toFixed(6),Number.isFinite(p.elevationM)?+p.elevationM.toFixed(3):null,+p.coord[0].toFixed(8),+p.coord[1].toFixed(8),meta.departure,meta.destination,meta.objective,meta.demSource,meta.resolution,meta.demHash,meta.datasetHash,meta.atlasVersion,meta.datasetVersion,meta.stops?JSON.stringify(meta.stops):null].map(cell).join(","))].join("\r\n")+"\r\n";
 }
 function canvas(w,h,ratio=2){const c=document.createElement("canvas");c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);const ctx=c.getContext("2d");if(!ctx)throw Error("Canvas unavailable");ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);return{c,ctx};}
 function text(ctx,s,x,y,{align="left",color=green,size=11,weight=400,serif=false}={}){ctx.font=(weight>=600?"bold":"normal")+" "+size+"px "+(serif?"Georgia, serif":font);ctx.textAlign=align;ctx.textBaseline="alphabetic";ctx.fillStyle=color;ctx.fillText(String(s),x,y);}
 function wrap(ctx,s,width){const lines=[];let line="";for(const word of String(s).split(/\s+/)){const trial=line?line+" "+word:word;if(line&&ctx.measureText(trial).width>width){lines.push(line);line=word;}else line=trial;}if(line)lines.push(line);return lines;}
 function niceStep(span,ticks){const raw=Math.max(span,1)/ticks,p=10**Math.floor(Math.log10(raw));return ([1,2,5,10].find(v=>v*p>=raw)||10)*p;}
 function profilePng(points,sites,meta,at){
   if(points.length<2||!points.some(p=>Number.isFinite(p.elevationM)))throw Error("No valid elevation profile");
   const w=900,h=390,{c,ctx}=canvas(w,h,2);
   text(ctx,"Viae Palaestinae",28,30,{size:17,weight:600,serif:true});
   text(ctx,"Elevation profile",w-28,30,{size:13,align:"right"});
   const title=meta.departure+" → "+meta.destination+(meta.stops?.length>2?" · via "+(meta.stops.slice(1,-1).map(s=>s.name).join(" → ").length<70?meta.stops.slice(1,-1).map(s=>s.name).join(" → "):(meta.stops.length-2)+" stops"):"");
   ctx.font="24px Georgia, serif";const titleLines=wrap(ctx,title,w-56).slice(0,2);
   titleLines.forEach((s,i)=>text(ctx,s,28,60+i*26,{size:24,serif:true}));
   let top=112+(titleLines.length-1)*26;
   const subtitle=meta.objective+" · "+num(meta.distanceM/1000,2)+" km · Ascent "+num(meta.ascent)+" m · Descent "+num(meta.descent)+" m";
   text(ctx,subtitle,28,top-23,{size:12,color:"#626957"});
   const values=points.map(p=>p.elevationM).filter(Number.isFinite),minVal=values.reduce((a,b)=>Math.min(a,b),Infinity),maxVal=values.reduce((a,b)=>Math.max(a,b),-Infinity);
   const step=niceStep(Math.max(20,maxVal-minVal),4),lo=Math.floor((minVal===maxVal?minVal-10:minVal)/step)*step,hi=Math.ceil((minVal===maxVal?maxVal+10:maxVal)/step)*step;
   const left=65,right=w-35,bottom=h-72,total=points.at(-1).distanceM;
   const x=d=>left+d/total*(right-left),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
   for(let v=lo;v<=hi+step/100;v+=step){const q=y(v);ctx.strokeStyle="#dedbd1";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,q);ctx.lineTo(right,q);ctx.stroke();text(ctx,Math.round(v)+" m",left-8,q+4,{align:"right",color:"#66695e",size:11});}
   const distanceStep=niceStep(total/1000,5)*1000,ticks=[0];
   for(let d=distanceStep;d<total-distanceStep*.28;d+=distanceStep)ticks.push(d);ticks.push(total);
   for(const [i,d] of ticks.entries()){const q=x(d);ctx.strokeStyle="#e9e6de";ctx.beginPath();ctx.moveTo(q,top);ctx.lineTo(q,bottom);ctx.stroke();const km=d/1000,label=i===ticks.length-1?km.toFixed(2):String(+km.toFixed(3));text(ctx,label+" km",q,bottom+17,{align:i===0?"left":i===ticks.length-1?"right":"center",size:11,color:"#66695e"});}

   let groups=[],g=[];for(const p of points){if(Number.isFinite(p.elevationM))g.push(p);else if(g.length){groups.push(g);g=[];}}if(g.length)groups.push(g);
   for(const a of groups){ctx.beginPath();ctx.moveTo(x(a[0].distanceM),bottom);for(const p of a)ctx.lineTo(x(p.distanceM),y(p.elevationM));ctx.lineTo(x(a.at(-1).distanceM),bottom);ctx.closePath();ctx.fillStyle="#a5ad8b59";ctx.fill();ctx.beginPath();a.forEach((p,i)=>i?ctx.lineTo(x(p.distanceM),y(p.elevationM)):ctx.moveTo(x(p.distanceM),y(p.elevationM)));ctx.strokeStyle="#49634f";ctx.lineWidth=2;ctx.stroke();}
   function dot(p,r,color){if(!Number.isFinite(p?.elevationM))return;ctx.beginPath();ctx.arc(x(p.distanceM),y(p.elevationM),r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle="#fffaf0";ctx.lineWidth=1.3;ctx.stroke();}
   for(const site of sites)dot(at(points,site.chainageM),3.7,site.feature?.properties?.cross?"#19548a":"#a36c25");for(const [i,stop] of (meta.stops||[]).slice(1,-1).entries()){const p=at(points,stop.chainageM),q=x(stop.chainageM);ctx.strokeStyle="#7654a2";ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(q,top);ctx.lineTo(q,bottom);ctx.stroke();ctx.setLineDash([]);dot(p,4.5,"#7654a2");text(ctx,String(i+1),q,top+10,{align:"center",size:10,color:"#7654a2"});}dot(points[0],5,"#384e43");dot(points.at(-1),5,"#b04b35");
   const ep=p=>Number.isFinite(p.elevationM)?Math.round(p.elevationM)+" m":"No elevation data";
   text(ctx,ep(points[0]),left,top-5,{weight:650,size:11});text(ctx,ep(points.at(-1)),right,top-5,{weight:650,align:"right",size:11,color:"#b04b35"});
   text(ctx,"●",left,bottom+36,{color:"#a36c25",size:11});text(ctx,"Gold: sites · Blue: 1918 crossings (nearest route position)",left+14,bottom+36,{size:10,color:"#66695e"});
   if(meta.stops?.length>2){text(ctx,"●",right-145,bottom+36,{color:"#7654a2",size:11});text(ctx,"Intermediate stops",right-130,bottom+36,{size:10,color:"#66695e"});}
   text(ctx,"Modern SRTM-derived terrain · "+(meta.resolution??"—")+" m processing · TRAMP research dataset (NCN 2020/38/E/HS3/00031)",28,h-12,{size:10,color:"#66695e"});
   return c;
 }
 function legendRows(ctx,legend,width){
   ctx.font="11px "+font;let entries=[],row=[],used=0;
   for(const e of legend){const space=ctx.measureText(e.label).width+(e.kind==="gradient"?82:36);if(row.length&&used+space>width){entries.push(row);row=[];used=0;}row.push({...e,width:space});used+=space;}
   if(row.length)entries.push(row);return entries;
 }
 function drawLegend(ctx,rows,startX,startY){
   rows.forEach((row,i)=>{let x=startX;const y=startY+i*19;for(const e of row){if(e.kind==="gradient"){const gradient=ctx.createLinearGradient(x,0,x+62,0),palette=e.palette||[[0,"#99b2a0"],[1,"#f7efde"]],lo=palette[0][0],hi=palette.at(-1)[0];for(const [v,color] of palette)gradient.addColorStop((v-lo)/(hi-lo),color);ctx.fillStyle=gradient;ctx.fillRect(x,y-10,62,10);ctx.strokeStyle="#b9b8ab";ctx.lineWidth=.5;ctx.strokeRect(x,y-10,62,10);}else if(e.kind==="point"){ctx.beginPath();ctx.arc(x+8,y-4,4,0,Math.PI*2);ctx.fillStyle=e.color;ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=1;ctx.stroke();}else if(e.kind==="swatch"){ctx.fillStyle=e.color;ctx.fillRect(x,y-10,16,10);ctx.strokeStyle="#b9b8ab";ctx.lineWidth=.5;ctx.strokeRect(x,y-10,16,10);}else{ctx.strokeStyle=e.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+17,y-4);ctx.stroke();}
     text(ctx,e.label,x+(e.kind==="gradient"?69:23),y,{size:11,color:"#52584e",weight:500});x+=e.width;}});
 }
 async function mapPng(map,L,meta){
   const layers=[];map.eachLayer(l=>{if(l instanceof L.ImageOverlay||l instanceof L.CircleMarker||l instanceof L.Polyline||l instanceof L.Tooltip)layers.push(l);});
   for(const l of layers){if(l instanceof L.ImageOverlay){const img=l.getElement();if(img&&!img.complete)await img.decode();if(!img?.naturalWidth)throw Error("Terrain image is not ready");}}
   const size=map.getSize(),mw=size.x,mh=size.y;if(mw<100||mh<100)throw Error("Map view too small to export");
   const w=mw+32,headerTitle=meta.title||"Reconstructed road network";
   const measure=document.createElement("canvas").getContext("2d");measure.font="19px Georgia, serif";const titleLines=wrap(measure,headerTitle,w-32);measure.font="11px "+font;const subtitleLines=wrap(measure,meta.subtitle||"Pre-Roman Road Atlas of the Kingdom of Herod the Great",w-32);
   const header=44+titleLines.length*23+subtitleLines.length*14,rows=legendRows(measure,meta.legend,w-32),credits=wrap(measure,"TRAMP research dataset · NCN 2020/38/E/HS3/00031 · SRTM (supplied) · Natural Earth / QGIS · modern terrain",w-32),footer=22+rows.length*19+credits.length*14;
   const total=header+mh+footer,ratio=Math.min(2,8192/Math.max(w,total)),{c,ctx}=canvas(w,total,ratio);
   text(ctx,"Viae Palaestinae",16,24,{size:15,weight:650,serif:true});titleLines.forEach((s,i)=>text(ctx,s,16,48+i*23,{size:19,serif:true}));subtitleLines.forEach((s,i)=>text(ctx,s,16,48+titleLines.length*23+i*14,{size:11,color:"#686b5e"}));
   ctx.save();ctx.translate(16,header);ctx.beginPath();ctx.rect(0,0,mw,mh);ctx.clip();ctx.fillStyle=meta.background||"#d5e4e6";ctx.fillRect(0,0,mw,mh);
   const project=p=>map.latLngToContainerPoint(p);
   function drawPath(l){
     const o=l.options,poly=l instanceof L.Polygon;
     ctx.beginPath();function path(a){if(!a.length)return;if(!Array.isArray(a[0])){a.forEach((v,i)=>{const p=project(v);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});if(poly)ctx.closePath();}else a.forEach(path);}
     path(l.getLatLngs());if(o.fill){ctx.globalAlpha=o.fillOpacity??.2;ctx.fillStyle=o.fillColor||o.color||"#3388ff";ctx.fill("evenodd");}if(o.stroke!==false){ctx.globalAlpha=o.opacity??1;ctx.strokeStyle=o.color||"#3388ff";ctx.lineWidth=o.weight??3;ctx.lineJoin=o.lineJoin||"round";ctx.lineCap=o.lineCap||"round";ctx.setLineDash(o.dashArray?String(o.dashArray).split(/[ ,]+/).map(Number):[]);ctx.stroke();ctx.setLineDash([]);}ctx.globalAlpha=1;
   }
   const z=l=>{const pane=l.getPane();return pane?(parseInt(pane.style.zIndex||getComputedStyle(pane).zIndex,10)||0):0;};
   layers.sort((a,b)=>z(a)-z(b));
   for(const l of layers){
     const o=l.options;
     if(l instanceof L.ImageOverlay){const b=l.getBounds(),nw=project(b.getNorthWest()),se=project(b.getSouthEast());ctx.globalAlpha=o.opacity??1;ctx.drawImage(l.getElement(),nw.x,nw.y,se.x-nw.x,se.y-nw.y);ctx.globalAlpha=1;}
     else if(l instanceof L.CircleMarker){if(l.getRadius()<=0)continue;const p=project(l.getLatLng());ctx.beginPath();ctx.arc(p.x,p.y,l.getRadius(),0,Math.PI*2);if(o.fill!==false){ctx.globalAlpha=o.fillOpacity??.2;ctx.fillStyle=o.fillColor||o.color;ctx.fill();}if(o.stroke!==false&&o.weight>0){ctx.globalAlpha=o.opacity??1;ctx.strokeStyle=o.color||"#fff";ctx.lineWidth=o.weight;ctx.stroke();}ctx.globalAlpha=1;}
     else if(l instanceof L.Polyline)drawPath(l);
     else if(l instanceof L.Tooltip&&(/toparchy-label|settlement-label|water-name/.test(o.className||""))){const p=project(l.getLatLng()),content=l.getContent(),label=typeof content==="string"?content:content.textContent,site=o.className.includes("settlement"),off=L.point(o.offset||[8,0]);ctx.font=(site?"bold 10px ":"bold 11px ")+font;ctx.textAlign=o.className==="water-name"?"center":"left";ctx.textBaseline="middle";ctx.strokeStyle="#fffaf1";ctx.lineWidth=3;ctx.strokeText(label,p.x+off.x,p.y+off.y);ctx.fillStyle=o.className==="water-name"?"#215977":site?"#28575b":"#4b4c3b";ctx.fillText(label,p.x+off.x,p.y+off.y);}
   }
   // Cartographic furniture at the scale of the actual exported viewport.
   const nx=mw-26;ctx.fillStyle="#fffaf0dd";ctx.fillRect(nx-13,6,26,48);text(ctx,"N",nx,20,{size:12,weight:650,align:"center"});ctx.beginPath();ctx.moveTo(nx,24);ctx.lineTo(nx-7,43);ctx.lineTo(nx,38);ctx.lineTo(nx+7,43);ctx.closePath();ctx.fillStyle=green;ctx.fill();
   const sample=Math.min(110,mw/3),ground=map.distance(map.containerPointToLatLng([mw/2,mh/2]),map.containerPointToLatLng([mw/2+sample,mh/2])),power=10**Math.floor(Math.log10(ground)),dist=([5,2,1].find(v=>v*power<=ground)||1)*power,bar=sample*dist/ground;
   if(Number.isFinite(bar)&&bar>0){const y=mh-13;ctx.fillStyle="#fffaf0dd";ctx.fillRect(7,y-23,Math.max(60,bar+12),28);ctx.strokeStyle=green;ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(12,y-5);ctx.lineTo(12,y);ctx.lineTo(12+bar,y);ctx.lineTo(12+bar,y-5);ctx.stroke();text(ctx,dist>=1000?dist/1000+" km":dist+" m",12,y-9,{size:11});}
   ctx.restore();ctx.strokeStyle="#d6d3c7";ctx.lineWidth=1;ctx.strokeRect(16,header,mw,mh);
   drawLegend(ctx,rows,16,header+mh+17);credits.forEach((s,i)=>text(ctx,s,16,header+mh+17+rows.length*19+i*14,{size:10,color:"#77766e"}));
   return c;
 }
 function pngBlob(c){return new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error("PNG export failed")),"image/png"));}
 return {profileCsv,profilePng,mapPng,pngBlob,niceStep,legendRows};
});
