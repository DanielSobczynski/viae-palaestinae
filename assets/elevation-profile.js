/* Profile samples follow directed graph edges, with fractional endpoint interpolation. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasElevation=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function build(route,terrain){
    const offsets=terrain?.edge_profile_offsets,z=terrain?.edge_profile_elevations_m;
    if(!offsets||!z||!route?.segments?.length)return [];
    let points=[],chain=0;
    for(let i=0;i<route.segments.length;i++){
      const seg=route.segments[i],a=route.coordinates[i],b=route.coordinates[i+1];
      const first=offsets[seg.edgeIndex],last=offsets[seg.edgeIndex+1]-1,n=last-first;
      const from=seg.fromFraction,to=seg.toFraction,lo=Math.min(from,to),hi=Math.max(from,to);
      if(!Number.isInteger(n)||n<1||hi<=lo)return [];
      const value=t=>{let x=Math.max(0,Math.min(n,t*n)),j=Math.floor(x),k=Math.min(j+1,n),v=z[first+j],w=z[first+k];return x-j<1e-10?(Number.isFinite(v)?v:null):Number.isFinite(v)&&Number.isFinite(w)?v+(w-v)*(x-j):null;};
      let fractions=[lo];for(let j=Math.floor(lo*n)+1;j<hi*n-1e-10;j++)fractions.push(j/n);fractions.push(hi);if(to<from)fractions.reverse();
      for(let j=0;j<fractions.length;j++){
        if(i>0&&j===0)continue;
        const t=fractions[j],f=(t-from)/(to-from);
        points.push({distanceM:chain+seg.distanceM*f,elevationM:value(t),coord:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]});
      }
      chain+=seg.distanceM;
    }
    return points;
  }
  function at(points,dist){
    if(!points.length)return null;
    let lo=0,hi=points.length-1;dist=Math.max(points[0].distanceM,Math.min(points[hi].distanceM,dist));
    while(lo<hi){const m=(lo+hi)>>1;if(points[m].distanceM<dist)lo=m+1;else hi=m;}
    const b=points[lo];if(lo===0||Math.abs(b.distanceM-dist)<1e-8)return b;
    const a=points[lo-1],f=(dist-a.distanceM)/(b.distanceM-a.distanceM);
    return {distanceM:dist,elevationM:Number.isFinite(a.elevationM)&&Number.isFinite(b.elevationM)?a.elevationM+(b.elevationM-a.elevationM)*f:null,coord:[a.coord[0]+(b.coord[0]-a.coord[0])*f,a.coord[1]+(b.coord[1]-a.coord[1])*f]};
  }
  function create(canvas,options){
    let points=[],sites=[],waypoints=[],cursor=null,layout=null;
    const ctx=canvas.getContext("2d"),fmt=(v)=>Math.round(v).toLocaleString("en")+" m";
    const text=(s,x,y,align="left",color="#66695e")=>{ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y);};
    const defaultStatus="Move over the profile to locate a point on the map.";
    function draw(){
      if(!points.length||!ctx)return;
      const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
      const dpr=Math.min(window.devicePixelRatio||1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
      if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      const values=points.map(p=>p.elevationM).filter(Number.isFinite);if(!values.length)return;
      const low=values.reduce((a,b)=>Math.min(a,b),Infinity),high=values.reduce((a,b)=>Math.max(a,b),-Infinity);
      const range=Math.max(20,high-low),raw=range/3,base=10**Math.floor(Math.log10(raw)),step=([1,2,5,10].find(v=>v*base>=raw)||10)*base;
      const min=Math.floor((low===high?low-10:low)/step)*step,max=Math.ceil((low===high?high+10:high)/step)*step;if(max<=min)return;
      const left=w<370?42:52,right=13,top=6,bottom=h-20,pw=w-left-right,ph=bottom-top,total=points.at(-1).distanceM;
      if(pw<=0||ph<=0||total<=0)return;
      const x=d=>left+d/total*pw,y=v=>bottom-(v-min)/(max-min)*ph;
      layout={left,right,pw,total,w,x,y};ctx.font="10px system-ui, sans-serif";ctx.lineWidth=1;
      for(let v=min;v<=max+step/100;v+=step){const q=y(v);ctx.strokeStyle="#dfddd4";ctx.beginPath();ctx.moveTo(left,q);ctx.lineTo(w-right,q);ctx.stroke();text(Math.round(v)+" m",left-6,q+3,"right");}
      const count=w<420?3:4;
      for(let i=0;i<=count;i++){const d=total*i/count,q=x(d);ctx.strokeStyle="#ebe8e1";ctx.beginPath();ctx.moveTo(q,top);ctx.lineTo(q,bottom);ctx.stroke();text((d/1000).toFixed(total<10000?1:0)+" km",q,h-5,i===0?"left":i===count?"right":"center");}
      // Preserve nodata gaps rather than drawing a continuous line over missing terrain.
      let groups=[],g=[];for(const p of points){if(Number.isFinite(p.elevationM))g.push(p);else if(g.length){groups.push(g);g=[];}}if(g.length)groups.push(g);
      for(const group of groups){
        ctx.beginPath();ctx.moveTo(x(group[0].distanceM),bottom);for(const p of group)ctx.lineTo(x(p.distanceM),y(p.elevationM));ctx.lineTo(x(group.at(-1).distanceM),bottom);ctx.closePath();ctx.fillStyle="#a5ad8b59";ctx.fill();
        ctx.beginPath();for(let i=0;i<group.length;i++){const p=group[i];if(i)ctx.lineTo(x(p.distanceM),y(p.elevationM));else ctx.moveTo(x(p.distanceM),y(p.elevationM));}ctx.strokeStyle="#49634f";ctx.lineWidth=1.7;ctx.stroke();
      }
      for(const site of sites){const p=at(points,site.chainageM);if(!Number.isFinite(p?.elevationM))continue;ctx.fillStyle=site.feature?.properties?.cross?"#19548a":"#a36c25";ctx.strokeStyle="#fffaf0";ctx.lineWidth=1;ctx.beginPath();ctx.arc(x(p.distanceM),y(p.elevationM),3.1,0,2*Math.PI);ctx.fill();ctx.stroke();}
      for(const [i,stop] of waypoints.entries()){const p=at(points,stop.chainageM);if(!Number.isFinite(p?.elevationM))continue;const q=x(stop.chainageM);ctx.strokeStyle="#7654a2";ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(q,top);ctx.lineTo(q,bottom);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.arc(q,y(p.elevationM),4.3,0,Math.PI*2);ctx.fillStyle="#7654a2";ctx.fill();ctx.strokeStyle="#fffaf0";ctx.stroke();text(String(i+1),q,top+9,"center","#7654a2");}
      for(const [p,color] of [[points[0],"#384e43"],[points.at(-1),"#b04b35"]]){if(!Number.isFinite(p.elevationM))continue;ctx.beginPath();ctx.arc(x(p.distanceM),y(p.elevationM),4.3,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle="#fffaf0";ctx.lineWidth=1.2;ctx.stroke();}
      if(cursor!=null){const p=at(points,cursor),q=x(cursor);ctx.strokeStyle="#b04b35";ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(q,top);ctx.lineTo(q,bottom);ctx.stroke();ctx.setLineDash([]);if(Number.isFinite(p?.elevationM)){ctx.beginPath();ctx.arc(q,y(p.elevationM),4,0,Math.PI*2);ctx.fillStyle="#b04b35";ctx.fill();ctx.strokeStyle="#fff";ctx.stroke();}}
    }
    function inspect(distance){
      if(!points.length||!layout)return;
      cursor=Math.max(0,Math.min(layout.total,distance));const p=at(points,cursor);
      let nearest=null;for(const site of sites){if(Math.abs(site.chainageM-cursor)/layout.total*layout.pw<=7&&(!nearest||Math.abs(site.chainageM-cursor)<Math.abs(nearest.chainageM-cursor)))nearest=site;}
      const stop=waypoints.find(s=>Math.abs(s.chainageM-cursor)/layout.total*layout.pw<=7);options.onInspect(p,stop?.name||nearest?.feature?.properties?.name||null);draw();
    }
    function clear(){cursor=null;options.onInspect(null,null);draw();}
    canvas.addEventListener("pointermove",e=>{if(layout)inspect((e.clientX-canvas.getBoundingClientRect().left-layout.left)/layout.pw*layout.total);});
    canvas.addEventListener("pointerleave",clear);canvas.addEventListener("blur",clear);
    canvas.addEventListener("keydown",e=>{if(!layout)return;const d=cursor??0;const next={ArrowLeft:d-layout.total/100,ArrowRight:d+layout.total/100,Home:0,End:layout.total}[e.key];if(next!==undefined){e.preventDefault();inspect(next);}});
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(draw).observe(canvas);
    else window.addEventListener("resize",draw);
    return {set(profile,matches=[],stops=[]){points=profile;sites=matches;waypoints=stops;cursor=null;layout=null;options.onInspect(null,null);draw();},setSites(matches){sites=matches;draw();},clear,draw};
  }
  return {build,at,create};
});
