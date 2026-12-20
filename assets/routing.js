/* Dijkstra routing with geodesic distance, terrain friction and directional elevation gain. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AtlasRouting=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const MODES=Object.freeze({
    walking:{label:"Walking",speed:4},
    ox:{label:"Ox cart",speed:2},
    pack:{label:"Pack animal",speed:4.5},
    horse:{label:"Horse courier",speed:6}
  });
  const OBJECTIVES=Object.freeze({distance:"Shortest distance",time:"Fastest journey",ascent:"Least ascent"});
  const passability=grade=>Number.isFinite(grade)&&grade>=0?(grade<=.06?1:Math.max(.1,Math.min(1,Math.exp(-3.5*grade)))):null;
  const before=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&(a[1]<b[1]||(a[1]===b[1]&&a[2]<b[2])));
  class Heap {
    constructor(){this.a=[];}
    push(item){let a=this.a,i=a.length;a.push(item);while(i){let p=(i-1)>>1;if(!before(item,a[p]))break;a[i]=a[p];i=p;}a[i]=item;}
    pop(){let a=this.a,top=a[0],last=a.pop();if(a.length){let i=0;while(true){let l=i*2+1,r=l+1;if(l>=a.length)break;let j=r<a.length&&before(a[r],a[l])?r:l;if(!before(a[j],last))break;a[i]=a[j];i=j;}a[i]=last;}return top;}
    get size(){return this.a.length;}
  }
  function createEngine(graph,terrain=null){
    const n=graph.nodes.length,adj=Array.from({length:n},()=>[]);
    const penalties=terrain?.passability,gl=terrain?.gainloss_m;
    if(penalties&&penalties.length!==graph.edges.length)throw Error("Terrain edge count mismatch");
    if(gl&&gl.length!==graph.edges.length)throw Error("Elevation edge count mismatch");
    // Equivalent flat metres per interval, normalized to the nominal flat speed.
    // Preserve the old scalar fallback only for legacy graphs without profiles.
    const zSamples=terrain?.edge_profile_elevations_m, offsets=terrain?.edge_profile_offsets;
    const profiles=graph.edges.map(([, ,len],i)=>{
      if(!offsets||!zSamples)return null;
      const start=offsets[i], count=offsets[i+1]-start-1;
      if(!(count>0))throw Error("Empty elevation profile");
      const dx=len/count, forward=[0],reverse=[0];
      const factor=g=>Math.min(10,Math.exp(3.5*(Math.abs(g+.05)-.05)));
      for(let j=0;j<count;j++){
        const a=zSamples[start+j],b=zSamples[start+j+1];
        if(!Number.isFinite(a)||!Number.isFinite(b))throw Error("Invalid elevation profile");
        const grade=(b-a)/dx;
        forward.push(forward[j]+dx*factor(grade));
        reverse.push(reverse[j]+dx*factor(-grade));
      }
      return [forward,reverse];
    });
    function effortBetween(i,from,to){
      if(!profiles[i])return graph.edges[i][2]*Math.abs(to-from)/(penalties?.[i]||1);
      const c=profiles[i][to<from?1:0],n=c.length-1;
      function at(t){
        const x=t*n,j=Math.min(n-1,Math.floor(x));
        return c[j]+(x-j)*(c[j+1]-c[j]);
      }
      return Math.abs(at(to)-at(from));
    }
    const weights=graph.edges.map(([a,b,d],i)=>{
      if(!Number.isFinite(d)||d<=0)throw Error("Invalid edge weight");
      const m=penalties?penalties[i]:null, known=Number.isFinite(m)&&m>=.1&&m<=1;
      const pair=gl?gl[i]:null, zknown=Array.isArray(pair)&&pair.length===2&&pair.every(z=>Number.isFinite(z)&&z>=0);
      const w={edgeIndex:i,fromFraction:0,toFraction:1,distance:d,effort:known?effortBetween(i,0,1):d,missing:known?0:d,ascent:zknown?pair[0]:0,descent:zknown?pair[1]:0,zmissing:zknown?0:d};
      const rev={...w,effort:known?effortBetween(i,1,0):d,fromFraction:1,toFraction:0,ascent:w.descent,descent:w.ascent};
      adj[a].push([b,w]);adj[b].push([a,rev]);return [w,rev];
    });
    const terrainComplete=weights.every(([w])=>w.missing===0);
    const elevationComplete=weights.every(([w])=>w.zmissing===0);
    const scale=(w,from,to)=>{
      const f=Math.abs(to-from),part={...w,fromFraction:from,toFraction:to,distance:w.distance*f,effort:effortBetween(w.edgeIndex,from,to),missing:w.missing*f,ascent:w.ascent*f,descent:w.descent*f,zmissing:w.zmissing*f};
      const z=terrain?.edge_profile_elevations_m,off=terrain?.edge_profile_offsets;
      if(z&&off&&w.zmissing===0){
        const i=off[w.edgeIndex],n=off[w.edgeIndex+1]-i-1;if(n<1)return part;
        const lo=Math.min(from,to)*n,hi=Math.max(from,to)*n;
        const sample=x=>{const j=Math.floor(x),k=Math.min(n,j+1);return z[i+j]+(z[i+k]-z[i+j])*(x-j);};
        let values=[sample(lo)];for(let j=Math.floor(lo)+1;j<hi;j++)values.push(z[i+j]);values.push(sample(hi));if(to<from)values.reverse();
        if(values.every(Number.isFinite)){part.ascent=0;part.descent=0;for(let j=1;j<values.length;j++){let d=values[j]-values[j-1];part.ascent+=Math.max(d,0);part.descent+=Math.max(-d,0);}}
      }
      return part;
    };
    const cost=(w,metric)=>metric==="time"?w.effort:metric==="ascent"?w.ascent:w.distance;
    function solve(start,end,metric="distance"){
      if(!Object.hasOwn(OBJECTIVES,metric))throw Error("Unknown optimisation");
      if(metric==="time"&&!terrainComplete)throw Error("Fastest journey requires complete slope coverage");
      if(metric==="ascent"&&!elevationComplete)throw Error("Least ascent requires complete elevation coverage");
      let extra=new Map(),coords=new Map(),next=n;
      function link(a,b,fw,rv){if(!extra.has(a))extra.set(a,[]);if(!extra.has(b))extra.set(b,[]);extra.get(a).push([b,fw]);extra.get(b).push([a,rv]);}
      function addEndpoint(ep){
        if(Number.isInteger(ep.node)&&ep.node>=0&&ep.node<n)return ep.node;
        if(!Number.isInteger(ep.edge)||!graph.edges[ep.edge]||!Number.isFinite(ep.t)||ep.t<0||ep.t>1||!Array.isArray(ep.coord))throw Error("Invalid route endpoint");
        const [a,b]=graph.edges[ep.edge],[fw,rv]=weights[ep.edge];
        if(ep.t<=1e-10)return a;if(ep.t>=1-1e-10)return b;
        const id=next++;coords.set(id,ep.coord);
        link(a,id,scale(fw,0,ep.t),scale(rv,ep.t,0));
        link(id,b,scale(fw,ep.t,1),scale(rv,1,ep.t));return id;
      }
      const s=addEndpoint(start),t=addEndpoint(end);
      if(start.edge!=null&&end.edge===start.edge&&s!==t){
        const [fw,rv]=weights[start.edge],frac=Math.abs(start.t-end.t),increasing=end.t>start.t;
        link(s,t,scale(increasing?fw:rv,start.t,end.t),scale(increasing?rv:fw,end.t,start.t));
      }
      const costs=new Float64Array(next).fill(Infinity),ties=new Float64Array(next).fill(Infinity),prev=new Int32Array(next).fill(-1),byEdge=new Map(),q=new Heap();
      costs[s]=0;ties[s]=0;q.push([0,0,s]);
      while(q.size){
        const [d,dd,u]=q.pop();if(d!==costs[u]||dd!==ties[u])continue;if(u===t)break;
        const ns=adj[u]||[],xs=extra.get(u)||[];
        for(const [v,w] of ns.concat(xs)){
          let nd=d+cost(w,metric),nt=dd+w.distance;
          if(nd<costs[v]||(nd===costs[v]&&nt<ties[v])){costs[v]=nd;ties[v]=nt;prev[v]=u;byEdge.set(v,w);q.push([nd,nt,v]);}
        }
      }
      if(!Number.isFinite(costs[t])) return null;
      let path=[],segmentLengthsM=[],segments=[],distanceM=0,effortM=0,missingM=0,ascentM=0,descentM=0,zmissingM=0;
      for(let u=t;u!==-1;u=prev[u]){path.push(u);if(u===s)break;const w=byEdge.get(u);segmentLengthsM.push(w.distance);segments.push({edgeIndex:w.edgeIndex,fromFraction:w.fromFraction,toFraction:w.toFraction,distanceM:w.distance});distanceM+=w.distance;effortM+=w.effort;missingM+=w.missing;ascentM+=w.ascent;descentM+=w.descent;zmissingM+=w.zmissing;}
      path.reverse();segmentLengthsM.reverse();segments.reverse();
      return {distanceM,effortM,missingM,ascentM:zmissingM<1e-6?ascentM:null,descentM:zmissingM<1e-6?descentM:null,zmissingM,path,segmentLengthsM,segments,coordinates:path.map(i=>i<n?graph.nodes[i]:coords.get(i)),metric};
    }
    // Network service area: Dijkstra in effort metres, symmetric travel costs.
    // Reachable fractions are derived from both edge ends and the origin on a partial edge.
    function accessibility(origin,modeId,hours){
      if(!terrainComplete)throw Error("Accessibility requires complete terrain coverage");
      const mode=MODES[modeId];if(!mode||!Number.isFinite(hours)||hours<=0)throw Error("Invalid accessibility scenario");
      const limit=hours*mode.speed*1000,costs=new Float64Array(n).fill(Infinity),q=new Heap();
      function seed(u,v){if(v<costs[u]&&v<=limit){costs[u]=v;q.push([v,0,u]);}}
      let originEdge=null;
      if(Number.isInteger(origin.node)&&origin.node>=0&&origin.node<n)seed(origin.node,0);
      else if(Number.isInteger(origin.edge)&&graph.edges[origin.edge]&&Number.isFinite(origin.t)&&origin.t>=0&&origin.t<=1){
        const [u,v]=graph.edges[origin.edge];originEdge=origin.edge;
        seed(u,effortBetween(originEdge,origin.t,0));seed(v,effortBetween(originEdge,origin.t,1));
      }else throw Error("Invalid accessibility origin");
      while(q.size){const [d,,u]=q.pop();if(d!==costs[u])continue;for(const [v,w] of adj[u]){const next=d+w.effort;if(next<=limit&&next<costs[v]){costs[v]=next;q.push([next,0,v]);}}}
      const bands=[],bandLengthsM=[0,0,0,0];let reachedLengthM=0;
      function arrivalEffort(i,t){
        const [u,v]=graph.edges[i];
        return Math.min(costs[u]+effortBetween(i,0,t),costs[v]+effortBetween(i,1,t),
          originEdge===i?effortBetween(i,origin.t,t):Infinity);
      }
      for(let i=0;i<graph.edges.length;i++){
        const [u,v,len]=graph.edges[i];
        if(!Number.isFinite(costs[u])&&!Number.isFinite(costs[v])&&originEdge!==i)continue;
        const arrival=t=>arrivalEffort(i,t);
        const breaks=[0,1];if(originEdge===i)breaks.push(origin.t);
        // Each directed arrival curve is monotone away from its starting point.
        function boundaries(from,to,base){
          if(!Number.isFinite(base))return;
          const total=effortBetween(i,from,to);
          for(let band=1;band<=4;band++){
            const budget=limit*band/4-base;
            if(budget<=0||budget>=total)continue;
            let lo=from,hi=to;
            for(let k=0;k<45;k++){
              const mid=(lo+hi)/2;
              if(effortBetween(i,from,mid)<budget)lo=mid;else hi=mid;
            }
            breaks.push((lo+hi)/2);
          }
        }
        boundaries(0,1,costs[u]);boundaries(1,0,costs[v]);
        if(originEdge===i){boundaries(origin.t,0,0);boundaries(origin.t,1,0);}
        breaks.sort((a,b)=>a-b);
        for(let j=1;j<breaks.length;j++){
          const lo=breaks[j-1],hi=breaks[j];if(hi-lo<1e-10)continue;
          const val=arrival((lo+hi)/2);if(val>limit+1e-7)continue;
          const band=Math.max(0,Math.min(3,Math.floor(val/limit*4))),distanceM=(hi-lo)*len;
          bands.push({edgeIndex:i,fromFraction:lo,toFraction:hi,band,distanceM});bandLengthsM[band]+=distanceM;reachedLengthM+=distanceM;
        }
      }
      return {arrivalHours:(i,t)=>arrivalEffort(i,t)/(mode.speed*1000),bands,bandLengthsM,reachedLengthM,nodeHours:Array.from(costs,c=>Number.isFinite(c)?c/(mode.speed*1000):null),hours,mode:modeId,originEdge};
    }
    function availableObjectives(){return ["distance",...(terrainComplete?["time"]:[]),...(elevationComplete?["ascent"]:[])];}
    return {solve,effortBetween,accessibility,terrainComplete,elevationComplete,availableObjectives};
  }
  function travelStats(route,modeId,hoursPerDay=8){
    const mode=MODES[modeId];
    if(!mode||!Number.isFinite(hoursPerDay)||hoursPerDay<=0)throw Error("Invalid travel settings");
    const terrainAdjusted=route.missingM<1e-6;
    const timeHours=(terrainAdjusted?route.effortM:route.distanceM)/1000/mode.speed;
    return {mode:modeId,label:mode.label,speed:mode.speed,timeHours,travelDays:timeHours/hoursPerDay,hoursPerDay,terrainAdjusted};
  }
  return {createEngine,travelStats,passability,MODES,OBJECTIVES};
});
