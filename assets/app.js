(function(){
  "use strict";
  const D=window.ATLAS_DATA, suppliedTerrain=window.ATLAS_TERRAIN, T=suppliedTerrain?.meta?.atlas_dataset_sha256===D.meta.sha256?suppliedTerrain:null, $=id=>document.getElementById(id), graph=D.graph, engine=AtlasRouting.createEngine(graph,T);
  const contextHash="2735f557c16b9c9f7e128131f67ea8761a31d6abe28e040eab61570097c1b171",C=window.ATLAS_CONTEXT,asPoint=p=>({type:"Feature",geometry:{type:"Point",coordinates:p.xy},properties:p});
  const inventory=C.sites.map(asPoint),crossings=C.crossings.map(asPoint),crossIndex=AtlasRouteSites.createIndex(crossings);
  D.settlements.features=inventory.concat(crossings);
  let crossMatches=[];
  const profileMatches=()=>routeSiteMatches.concat(crossMatches);
  const R=AtlasResearch,E=window.ATLAS_EVIDENCE, dataVersion=R.DATA_VERSION, siteById=new Map(D.settlements.features.map(f=>[String(f.properties.fid),f]));
  const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
  const sourceColors={"LCP":"#ad805b","RIR":"#7f5a9a","OR":"#457b88","FIELDWORK":"#b6493b","LCP; RIR":"#a15e79","LCP; OR":"#5f9676","RIR; OR":"#566ca0","LCP; RIR; OR":"#775437","LCP; FIELDWORK":"#d09334","OR; FIELDWORK":"#587f46","LCP; OR; FIELDWORK":"#b47a2c"};
  const nameOf=f=>f.properties.name||"Unnamed place";
  const point=f=>L.latLng(f.geometry.coordinates[1],f.geometry.coordinates[0]);
  const topById=new Map(D.toparchies.features.map(f=>[String(f.properties.fid),f]));
  const topByName=new Map(D.toparchies.features.map(f=>[nameOf(f),f]));
  const map=L.map("map",{zoomControl:true,attributionControl:true,minZoom:6,maxZoom:17,maxBounds:[[28.1,32.1],[35.7,39.5]],maxBoundsViscosity:.5,preferCanvas:false});
  map.attributionControl.setPrefix("Leaflet");
  map.attributionControl.addAttribution("Natural Earth / QGIS");
  L.control.scale({position:"bottomleft",imperial:false,maxWidth:110}).addTo(map);
  for(const [name,z] of [["base",210],["dem",215],["terrain",220],["water",230],["waterNames",235],["roads",410],["sources",421],["sites",425],["toparchies",440],["alternatives",445],["access",447],["route",450],["routeSites",452],["selection",455],["ends",460],["selectionPoints",465]]){
    const p=map.createPane(name);p.style.zIndex=z;
  }
  map.getPane("base").style.pointerEvents="none";
  if(D.coast)L.geoJSON(D.coast,{pane:"base",interactive:false,style:{stroke:true,color:"#b0bbb1",weight:.65,opacity:.55,fillColor:"#ebe7d8",fillOpacity:1}}).addTo(map);
  if(!D.coast)$("map").style.background="#ebe7d8";
  map.getPane("dem").style.pointerEvents="none";
  map.getPane("terrain").style.pointerEvents="none";
  for(const name of ["roads","sources","sites","routeSites","toparchies","route","alternatives","access","selection","ends","selectionPoints"])map.getPane(name).style.pointerEvents="none";
  const demLayer=T?.dem_relief?.image?L.imageOverlay(T.dem_relief.image,T.dem_relief.bounds,{pane:"dem",opacity:1,interactive:false,alt:"SRTM elevation colours"}).addTo(map):null;
  const terrainLayer=T?.hillshade?.image?L.imageOverlay(T.hillshade.image,T.hillshade.bounds,{pane:"terrain",opacity:T.hillshade.default_opacity??0.35,interactive:false,alt:"SRTM shaded relief"}).addTo(map):null;
  $("terrain-controls").hidden=!(demLayer||terrainLayer);
  $("dem-controls").hidden=!demLayer;$("hillshade-controls").hidden=!terrainLayer;
  $("terrain-pending").hidden=!!(demLayer||terrainLayer);
  if(suppliedTerrain&&!T)$("terrain-pending").textContent="Terrain data do not match this network.";
  if(terrainLayer){const percent=Math.round((T.hillshade.default_opacity??.35)*100);$("hillshade-opacity").value=percent;$("hillshade-opacity-value").textContent=percent+"%";}
  function updateTerrainCaption(){
    const demOn=demLayer&&map.hasLayer(demLayer),shadeOn=terrainLayer&&map.hasLayer(terrainLayer)&&Number($("hillshade-opacity").value)>0;
    $("map-note").textContent=demOn&&shadeOn?"SRTM elevation + hillshade · no modern roads or borders":demOn?"SRTM elevation · no modern roads or borders":shadeOn?"SRTM hillshade · no modern roads or borders":"Modern coastline · no administrative borders";
  }
  const availableObjectives=engine.availableObjectives();
  $("optimisation-wrap").hidden=availableObjectives.length<=1;
  for(const opt of $("optimisation").options){opt.disabled=!availableObjectives.includes(opt.value);opt.hidden=opt.disabled;}
  if(T){
    $("terrain-caption").textContent="SRTM terrain · offline";
    updateTerrainCaption();
    $("terrain-method").textContent="Moving time uses signed grade g (rise divided by horizontal distance) between successive DEM samples in the direction of travel. Speed is nominal speed × max(0.1, exp(−3.5 × (|g + 0.05| − 0.05))). This adapted Tobler model keeps level speed unchanged, favours gentle descents and slows steep descents. Animal and cart modes use the same curve as a scenario assumption. The supplied SRTM was processed at "+T.meta.resolution_m+" m in UTM36N. Least ascent uses directional positive elevation changes sampled along each edge at intervals no greater than the processing cell size. Both objectives are enabled only with complete relevant coverage.";
    if(T.meta?.source)map.attributionControl.addAttribution("SRTM DEM"+(T.meta.hillshade_filename?" & hillshade":"")+" (supplied)");
  }
  const hydro=L.layerGroup().addTo(map),minor=L.layerGroup(),waterNames=L.layerGroup().addTo(map);
  for(const name of ["water","waterNames"])map.getPane(name).style.pointerEvents="none";
  const waterRenderer=L.canvas({pane:"water",padding:.4});
  for(const rank of [0,1,2,3])L.geoJSON(C.water.filter(f=>f.properties.rank===rank),{renderer:waterRenderer,pane:"water",interactive:false,style:{interactive:false,pane:"water",renderer:waterRenderer,color:rank>1?"#367c99":"#528ba5",opacity:[.53,.68,.9,.95][rank],weight:[.95,1.35,2.1,1.1][rank],dashArray:rank===0?"4 3":null,fill:rank===3,fillColor:"#adcfda",fillOpacity:1}}).addTo(rank?hydro:minor);
  function waterLabels(){
    waterNames.clearLayers();if(!$("water-layer").checked)return;
    for(const [name,y,x,z] of [["Sea of Galilee",32.82,35.59,9],["Dead Sea",31.48,35.48,9],["Jordan",32.04,35.56,9],["Yarmouk",32.70,35.72,10],["Jabbok / Zarqa",32.18,35.73,10]]){
      if(map.getZoom()<z||map.getZoom()>11)continue;
      L.tooltip({pane:"waterNames",permanent:true,direction:"center",className:"water-name",opacity:1,interactive:false}).setLatLng([y,x]).setContent(el("span","",name)).addTo(waterNames);
    }
  }
  map.on("zoomend",waterLabels);
  function waterToggle(){const on=$("water-layer").checked;toggleLayer(hydro,on);toggleLayer(minor,on&&$("wadi").checked);$("wadi").disabled=!on;waterLabels();}
  $("water-layer").onchange=waterToggle;$("wadi").onchange=waterToggle;
  map.attributionControl.addAttribution("HydroRIVERS · Natural Earth · DAAHL");
  const roadsRenderer=L.canvas({pane:"roads",padding:.4});
  const sourcesRenderer=L.canvas({pane:"sources",padding:.4});
  const sitesRenderer=L.canvas({pane:"sites",padding:.4});
  const topoRenderer=L.canvas({pane:"toparchies",padding:.4});
  const labels=L.layerGroup().addTo(map);
  let picking=null, route=null,journeyIndex=null,currentProfile=[],selectedFeature=null, currentEndpoints={start:null,end:null}, resultEndpoints=null,candidateRoutes={},routeSiteMatches=[],routeSiteLimit=8;
  const routeGroup=L.layerGroup().addTo(map),endsGroup=L.layerGroup().addTo(map),routeSiteGroup=L.layerGroup().addTo(map),selectionGroup=L.layerGroup().addTo(map);
  let waypoints=[],activeTab="journey",accessOrigin=null,accessResult=null,accessTopos=[],evidenceResult=null;
  const altGroup=L.layerGroup().addTo(map),accessGroup=L.layerGroup(),accessOriginGroup=L.layerGroup(),accessRenderer=L.canvas({pane:"access",padding:.4});
  const altColors={distance:"#b58831",time:"#7654a2",ascent:"#187c83"},accessColors=["#28756b","#709d75","#d4a449","#b86542"];
  const profileMarker=L.circleMarker([0,0],{pane:"ends",radius:6,color:"#fffaf0",weight:2.5,fillColor:"#b04b35",fillOpacity:1,interactive:false});
  const profileChart=AtlasElevation.create($("elevation-canvas"),{onInspect(p,site){
    if(!p){profileMarker.remove();$("profile-inspect").textContent="Move over the profile to locate a point on the map.";return;}
    profileMarker.setLatLng([p.coord[1],p.coord[0]]).addTo(map);
    $("profile-inspect").textContent=(p.distanceM/1000).toFixed(2)+" km · "+(Number.isFinite(p.elevationM)?Math.round(p.elevationM).toLocaleString("en")+" m":"No elevation data")+(site?" · "+site:"");
  }});
  function clearProfile(){currentProfile=[];$("export-profile-png").disabled=true;$("export-profile-csv").disabled=true;profileChart.set([]);$("profile-content").hidden=true;$("profile-empty").hidden=false;$("profile-range").textContent="";}
  function updateProfile(){
    const profile=AtlasElevation.build(route,T);
    if(!profile.length||!profile.some(p=>Number.isFinite(p.elevationM))){clearProfile();$("profile-empty").textContent="Elevation samples are unavailable for this journey.";return;}
    currentProfile=profile;$("export-profile-png").disabled=false;$("export-profile-csv").disabled=false;
    $("profile-content").hidden=false;$("profile-empty").hidden=true;
    const fmt=v=>Number.isFinite(v)?Math.round(v).toLocaleString("en")+" m":"—";
    $("profile-origin").textContent=resultEndpoints.start.name;$("profile-destination").textContent=resultEndpoints.end.name;
    $("profile-origin-elev").textContent=fmt(profile[0].elevationM);$("profile-destination-elev").textContent=fmt(profile.at(-1).elevationM);
    const zs=profile.map(p=>p.elevationM).filter(Number.isFinite),min=zs.reduce((a,b)=>Math.min(a,b),Infinity),max=zs.reduce((a,b)=>Math.max(a,b),-Infinity);
    $("profile-range").textContent=fmt(min)+" – "+fmt(max);
    $("elevation-canvas").setAttribute("aria-label","Elevation profile from "+resultEndpoints.start.name+" ("+fmt(profile[0].elevationM)+") to "+resultEndpoints.end.name+" ("+fmt(profile.at(-1).elevationM)+"). Use arrow keys to inspect the route.");
    $("profile-waypoint-key").hidden=route.stops.length<=2;profileChart.set(profile,profileMatches(),route.stops.slice(1,-1));
  }
  const routeSiteRenderer=L.canvas({pane:"routeSites",padding:.4});
  const routeSiteIndex=AtlasRouteSites.createIndex(inventory);
  const topoMarkers=new Map(),siteMarkers=new Map();

  function row(parent,key,value){if(value==null||String(value).trim()==="")return;const r=el("div","popup-row");r.append(el("strong","",key),el("span","",String(value)));parent.append(r);}
  function popup(title,sub){const panel=el("div","popup-panel");panel.append(el("h3","popup-title",title));if(sub)panel.append(el("div","popup-sub",sub));return panel;}
  function showPopup(latlng,node){L.popup({autoPan:true,maxWidth:320}).setLatLng(latlng).setContent(node).openOn(map);}
  const roadIndex=AtlasIdentify.indexLines(D.roads.features),sourceIndex=AtlasIdentify.indexLines(D.sources.features);
  function clearSelection(){selectionGroup.clearLayers();selectedFeature=null;}
  function highlightLine(f,kind){
    clearSelection();selectedFeature={feature:f,kind};
    for(const style of [{color:"#fffaf0",weight:9,opacity:.95},{color:"#28777b",weight:5,opacity:1}])L.geoJSON(f,{pane:"selection",interactive:false,style:{...style,lineCap:"round",lineJoin:"round",interactive:false}}).addTo(selectionGroup);
  }
  function highlightPoint(f,kind){
    clearSelection();selectedFeature={feature:f,kind};
    L.circleMarker(point(f),{pane:"selectionPoints",radius:9,color:"#fffaf0",weight:5,fill:false,interactive:false}).addTo(selectionGroup);
    L.circleMarker(point(f),{pane:"selectionPoints",radius:9,color:"#28777b",weight:2.5,fill:false,interactive:false}).addTo(selectionGroup);
  }
  function choices(dom,title,items,render,choose){
    if(!items.length)return;
    const d=el("details","popup-overlaps");d.append(el("summary","",title+" ("+items.length+")"));
    for(const item of items){const b=el("button","popup-overlap-choice",render(item));b.type="button";b.addEventListener("click",()=>choose(item));d.append(b);}
    dom.append(d);
  }
  function roadPopup(f,location,sourceMode,alternatives=[],journey=null){
    if(picking)return;
    const p=f.properties,dom=popup(String((sourceMode?p.road:p.name)|| (sourceMode?"Unnamed source section":"Unnamed road")).replaceAll("_"," "),sourceMode?"Reconstruction-source section":"Named road corridor");
    highlightLine(f,sourceMode?"source":"road");
    row(dom,sourceMode?"Section length":"Corridor length",Number(p.length_km).toLocaleString("en",{maximumFractionDigits:2})+" km");
    if(sourceMode)row(dom,"Reconstruction evidence",p.source);
    row(dom,"Record",p.fid);
    if(journey){row(dom,"Journey position",(journey.chainageM/1000).toFixed(2)+" km along route");if(Number.isFinite(journey.elevationM))row(dom,"Route elevation",Math.round(journey.elevationM)+" m");}
    choices(dom,"Other overlapping sections",alternatives,h=>String(h.feature.properties.road||h.feature.properties.name||"Unnamed").replaceAll("_"," ")+" · "+(h.feature.properties.source||"road corridor")+" · #"+h.feature.properties.fid,h=>roadPopup(h.feature,location,!!h.feature.properties.source,[{feature:f},...alternatives.filter(x=>x.feature!==h.feature)],journey));
    const actions=el("div","popup-actions"),zoom=el("button","","Zoom to section");zoom.type="button";zoom.addEventListener("click",()=>{const bounds=L.geoJSON(f).getBounds();if(bounds.isValid())map.fitBounds(bounds,{padding:[35,35],maxZoom:15});});actions.append(zoom);dom.append(actions);
    showPopup(location,dom);
  }
  const roads=L.geoJSON(D.roads,{pane:"roads",renderer:roadsRenderer,interactive:false,style:{color:"#9c794c",opacity:.78,weight:2.1,lineJoin:"round",lineCap:"round",interactive:false}}).addTo(map);
  const sourceLayers={};for(const f of D.sources.features){let source=f.properties.source; if(!sourceLayers[source])sourceLayers[source]=L.layerGroup();}
  for(const f of D.sources.features){
    const s=f.properties.source;
    L.geoJSON(f,{pane:"sources",renderer:sourcesRenderer,interactive:false,style:{color:sourceColors[s]||"#806f54",weight:3.1,opacity:.92,interactive:false}}).addTo(sourceLayers[s]);
  }

  function showTopo(f,alternatives=[]){
    if(picking){chooseEndpoint(picking,endpointForTopo(f));stopPick();return;}
    highlightPoint(f,"toparchy");const p=f.properties,dom=popup(nameOf(f),"Centre of toparchy");
    row(dom,"Network","Connected road-network node");row(dom,"Record",p.fid);
    const actions=el("div","popup-actions");
    for(const [type,txt] of [["start","Set as departure"],["end","Set as destination"]]){
      let b=el("button","",txt);b.addEventListener("click",()=>{chooseEndpoint(type,endpointForTopo(f));map.closePopup();switchTab("journey");});
      actions.append(b);
    }
    addPlaceActions(actions,f,false);dom.append(actions);choices(dom,"Nearby records",alternatives,h=>nameOf(h.feature)+" · "+(h.kind==="toparchy"?"Toparchy":"Archaeological site"),h=>showPointChoice(h,[{feature:f,kind:"toparchy"},...alternatives.filter(x=>x.feature!==h.feature)]));showPopup(point(f),dom);
  }
  function showSite(f,alternatives=[]){
    if(picking){try{chooseEndpoint(picking,endpointForSite(f));stopPick();}catch(e){$("pick-message").textContent=e.message;}return;}
    highlightPoint(f,"site");const p=f.properties,dom=popup(nameOf(f),p.cross?"Historical Jordan crossing · 1918":"DAAHL · Archaeological site");
    row(dom,"Type",p.type);row(dom,"Size class",p.size);row(dom,"Dating",p.dating||"Not specified");row(dom,"Century",p.century);row(dom,"Area",p.area);row(dom,"Source",p.source);row(dom,"Comments",p.comments);row(dom,"Record",p.id);row(dom,"Features",p.features);
    if(p.link&&p.link.startsWith("https://gaialab.terrawatchers.org/")){const link=el("a","","DAAHL record ↗");link.href=p.link;link.target="_blank";link.rel="noopener";dom.append(link);}
    if(p.cross){row(dom,"Nearest road",Math.round(nearestEdge(point(f)).distance)+" m");dom.append(el("p","result-detail","The historical map does not establish ancient use or the exact type of crossing."));}
    const coords=f.geometry.coordinates;row(dom,"Coordinates",coords[1].toFixed(5)+", "+coords[0].toFixed(5));const actions=el("div","popup-actions");addPlaceActions(actions,f,true);dom.append(actions);
    choices(dom,"Nearby records",alternatives,h=>nameOf(h.feature)+" · "+(h.kind==="toparchy"?"Toparchy":"Archaeological site"),h=>showPointChoice(h,[{feature:f,kind:"site"},...alternatives.filter(x=>x.feature!==h.feature)]));
    showPopup(point(f),dom);refreshLabels();
  }
  function addPlaceActions(actions,f,isSite){
    for(const [type,label] of [...(isSite?[["start","Set as departure"],["end","Set as destination"]]:[]),["via","Add as stop"],["access","Accessibility from here"]]){
      const b=el("button","",label);b.type="button";b.onclick=()=>{switchTab(type==="access"?"access":"journey");try{const ep=isSite?endpointForSite(f):endpointForTopo(f);if(type==="via")addWaypoint(ep);else chooseEndpoint(type,ep);map.closePopup();}catch(e){$(type==="access"?"access-status":"route-status").textContent=e.message;}};actions.append(b);
    }
  }
  function showPointChoice(item,alternatives=[]){if(item.kind==="toparchy")showTopo(item.feature,alternatives);else showSite(item.feature,alternatives);}
  const topoGroup=L.layerGroup();
  for(const f of D.toparchies.features){
    const m=L.circleMarker(point(f),{renderer:topoRenderer,pane:"toparchies",radius:4.7,color:"#fff9e9",weight:1.3,fillColor:"#5f553b",fillOpacity:1,interactive:false});
    topoMarkers.set(f.properties.fid,m);topoGroup.addLayer(m);
  }
  topoGroup.addTo(map);
  const sitesGroup=L.layerGroup(),crossGroup=L.layerGroup().addTo(map);
  const palette=["#38666a","#a44637","#b66d24","#2579b0","#79563f","#845d97","#776d62"],categoryChecks=[];
  C.labels.forEach((name,i)=>{const label=el("label","layer-option"),check=el("input"),dot=el("span","point-key");check.type="checkbox";check.checked=i===0;dot.style.background=palette[i];categoryChecks.push(check);check.onchange=syncSites;label.append(check,dot,el("span","",name));$("category-list").append(label);});
  function syncSites(){
    sitesGroup.clearLayers();
    for(const f of inventory){const p=f.properties;if($("focus-only").checked&&!p.focus)continue;
      const i=C.labels.findIndex((tag,k)=>categoryChecks[k].checked&&p.tags.includes(tag));if(i<0)continue;
      const m=siteMarkers.get(p.fid);m.setStyle({fillColor:palette[i]});sitesGroup.addLayer(m);}
    refreshLabels();
  }
  $("focus-only").onchange=syncSites;$("cross-layer").onchange=()=>{toggleLayer(crossGroup,$("cross-layer").checked);refreshLabels();};
  function visibleSite(f,marker){return f.properties.cross?map.hasLayer(crossGroup):map.hasLayer(sitesGroup)&&sitesGroup.hasLayer(marker);}

  for(const f of D.settlements.features){
    const m=L.circleMarker(point(f),{renderer:sitesRenderer,pane:"sites",radius:3,color:"#fff9eb",weight:.85,opacity:1,fillColor:"#38666a",fillOpacity:.92,interactive:false});
    siteMarkers.set(f.properties.fid,m);if(f.properties.cross){m.setStyle({fillColor:"#19548a",weight:1.6});crossGroup.addLayer(m);}
  }
  sitesGroup.addTo(map);
  function siteRadius(){return map.getZoom()>=15?5.8:map.getZoom()>=13?5:map.getZoom()>=11?4.4:map.getZoom()>=9?3.2:2.1;}
  function updateSiteSymbols(){for(const [id,m] of siteMarkers){m.setRadius(id>=900000?siteRadius()+(map.getZoom()<10?1:2):siteRadius());m.setStyle({weight:map.getZoom()>=11?1.15:.85});}}
  map.on("zoomend",updateSiteSymbols);

  function overview(){map.fitBounds(D.meta.bounds,{paddingTopLeft:[32,35],paddingBottomRight:[35,40],animate:false});}
  const defaultLabels=["Jerusalem","Jericho","Sebaste","Sepphoris","Gaza","Beersheba","Caesarea Maritima","Gadara","Canatha","Heshbon","Bethsaida (Khirbet el-Araj)","Caesarea-Paneas","Machaerus","Lydda"];
  function refreshLabels(){
    labels.clearLayers();
    const size=map.getSize(),used=[],zoom=map.getZoom(),mapRect=$("map").getBoundingClientRect();
    const toolRect=document.querySelector(".map-tools").getBoundingClientRect(),topRect=document.querySelector(".map-top-left").getBoundingClientRect();
    const blocked=[toolRect,topRect].map(r=>[r.left-mapRect.left,r.top-mapRect.top,r.right-mapRect.left,r.bottom-mapRect.top]);
    const intersects=(a,b)=>!(a[2]<b[0]||a[0]>b[2]||a[3]<b[1]||a[1]>b[3]);
    const selected=(activeTab==="access"?[accessOrigin?.name]:activeTab==="explore"?[]:[currentEndpoints.start?.name,currentEndpoints.end?.name,...waypoints.map(e=>e?.name)]).filter(Boolean);
    const candidates=[];
    if(map.hasLayer(topoGroup))for(const f of D.toparchies.features){const name=nameOf(f);if(zoom>=9||defaultLabels.includes(name)||selected.includes(name))candidates.push({f,kind:"toparchy",priority:selected.includes(name)?0:defaultLabels.includes(name)?1:2});}
    if(zoom>=10){
      const routeIds=new Set(activeTab==="access"&&$("mark-access").checked?reached.map(m=>m.f.properties.fid):map.hasLayer(routeSiteGroup)&&$("highlight-route-sites").checked?routeSiteMatches.map(m=>m.feature.properties.fid):[]);
      for(const f of D.settlements.features){if(zoom<12&&!f.properties.cross)continue;const marker=siteMarkers.get(f.properties.fid);if(!(visibleSite(f,marker)||routeIds.has(f.properties.fid)))continue;candidates.push({f,kind:"site",priority:selectedFeature?.feature===f?2.1:routeIds.has(f.properties.fid)?3:4});}
    }
    candidates.sort((a,b)=>a.priority-b.priority||nameOf(a.f).localeCompare(nameOf(b.f)));
    for(const {f,kind} of candidates){
      const name=nameOf(f),p=map.latLngToContainerPoint(point(f));
      if(p.x<5||p.y<8||p.y>size.y-27||p.x>size.x-15)continue;
      const clean=kind==="toparchy"?name.split(" (")[0]:name,r=kind==="toparchy"?8:siteRadius()+4,w=clean.length*(kind==="toparchy"?6.5:6.1)+8;
      const box=[p.x+r,p.y-8,p.x+r+w,p.y+9];
      if(box[2]>size.x-4||blocked.some(b=>intersects(b,box))||used.some(b=>intersects(b,box)))continue;
      used.push(box);
      L.tooltip({permanent:true,direction:"right",offset:[r,0],className:kind==="toparchy"?"toparchy-label":"settlement-label",interactive:false,opacity:1}).setLatLng(point(f)).setContent(el("span","",clean)).addTo(labels);
    }
  }
  map.on("moveend zoomend",refreshLabels);
  function toggleLayer(layer,on){if(on&&!map.hasLayer(layer))layer.addTo(map);if(!on&&map.hasLayer(layer))map.removeLayer(layer);}
  $("layer-roads").addEventListener("change",e=>{toggleLayer(roads,e.target.checked);if(!e.target.checked&&(selectedFeature?.kind==="road"||selectedFeature?.kind==="source")&&!$("layer-sources").checked&&!route){clearSelection();map.closePopup();}});
  $("layer-toparchies").addEventListener("change",e=>{toggleLayer(topoGroup,e.target.checked);refreshLabels();});
  $("layer-sites").addEventListener("change",e=>{toggleLayer(sitesGroup,e.target.checked);if(!e.target.checked&&selectedFeature?.kind==="site"){clearSelection();map.closePopup();}refreshLabels();});
  $("layer-dem").addEventListener("change",e=>{if(demLayer)toggleLayer(demLayer,e.target.checked);$("dem-legend").hidden=!e.target.checked;updateTerrainCaption();});
  $("layer-terrain").addEventListener("change",e=>{if(terrainLayer)toggleLayer(terrainLayer,e.target.checked);$("hillshade-opacity").disabled=!e.target.checked;updateTerrainCaption();});
  $("hillshade-opacity").addEventListener("input",e=>{const value=Number(e.target.value);if(terrainLayer)terrainLayer.setOpacity(value/100);$("hillshade-opacity-value").textContent=value+"%";updateTerrainCaption();});
  const sourceChecks={};
  for(const [s,n] of Object.entries(D.meta.source_counts).sort((a,b)=>b[1]-a[1])){
    const lab=el("label","source-filter"),check=el("input");check.type="checkbox";check.checked=true;sourceChecks[s]=check;
    const line=el("span","line-key");line.style.borderColor=sourceColors[s]||"#806f54";
    lab.append(check,line,el("span","",s+" ("+n+")"));$("source-classes").append(lab);
    check.addEventListener("change",()=>refreshSources());
  }
  function refreshSources(){
    const on=$("layer-sources").checked;$("source-legend").hidden=!on;
    if(on)$("source-legend").open=true;
    for(const s in sourceLayers)toggleLayer(sourceLayers[s],on&&sourceChecks[s].checked);
  }
  $("layer-sources").addEventListener("change",refreshSources);
  $("layers-toggle").addEventListener("click",()=>{
    const opened=$("layers-panel").hidden;
    $("layers-panel").hidden=!opened;$("layers-toggle").setAttribute("aria-expanded",String(opened));$("layers-toggle").querySelector("span").textContent=opened?"−":"+";
    refreshLabels();
  });

  function endpointForTopo(f){return {name:nameOf(f),node:f.properties.node,coord:graph.nodes[f.properties.node],fid:String(f.properties.fid),ref:"t:"+f.properties.fid};}
  function endpointForSite(f){const c=nearestEdge(point(f));if(c.distance>2000)throw Error(nameOf(f)+" is "+Math.round(c.distance)+" m from the road network (2 km maximum).");return {name:nameOf(f),siteId:String(f.properties.fid),ref:"s:"+f.properties.fid,coord:c.coord,edge:c.edge,t:c.t,snapM:c.distance};}
  const selectIds={start:"departure",end:"destination",access:"access-origin"};
  const sortedSites=D.settlements.features.filter(f=>f.properties.cross||f.properties.focus).sort((a,b)=>nameOf(a).localeCompare(nameOf(b))||Number(a.properties.fid)-Number(b.properties.fid));
  const namesCount=new Map();for(const f of sortedSites)namesCount.set(nameOf(f),(namesCount.get(nameOf(f))||0)+1);
  function populateSelect(select,placeholder=false){
    if(placeholder){const o=el("option","","Choose a site or toparchy");o.value="";select.append(o);}
    for(const [label,features,isSite] of [["Toparchies",D.toparchies.features,false],["Hellenistic / Early Roman sites & 1918 crossings",sortedSites,true]]){
      const group=el("optgroup");group.label=label;for(const f of features){const o=el("option","",nameOf(f)+(isSite&&namesCount.get(nameOf(f))>1?" · #"+f.properties.fid:""));o.value=(isSite?"site:":"")+f.properties.fid;group.append(o);}select.append(group);
    }
  }
  function fromSelect(value){if(value.startsWith("site:"))return endpointForSite(siteById.get(value.slice(5)));const f=topById.get(value);return f?endpointForTopo(f):null;}
  function showSelect(select,ep){select.querySelector('option[value="custom"]')?.remove();if(!ep){select.value="";return;}if(ep.fid)select.value=ep.fid;else if(ep.siteId&&select.querySelector('option[value="site:'+ep.siteId+'"]'))select.value="site:"+ep.siteId;else{const o=el("option","",ep.name);o.value="custom";select.prepend(o);select.value="custom";}}
  function snapNote(node,ep){node.hidden=!ep?.siteId;node.textContent=ep?.siteId?"Snapped "+Math.round(ep.snapM)+" m to network · off-network movement excluded.":"";}
  for(const type of Object.keys(selectIds)){const select=$(selectIds[type]);populateSelect(select);select.addEventListener("change",()=>{try{chooseEndpoint(type,fromSelect(select.value));}catch(e){showSelect(select,type==="access"?accessOrigin:currentEndpoints[type]);$(type==="access"?"access-status":"route-status").textContent=e.message;}});}
  function chooseEndpoint(type,ep,clearResult=true){
    if(type.startsWith("via:")){waypoints[Number(type.slice(4))]=ep;renderWaypoints();removeResult();}
    else if(type==="access"){accessOrigin=ep;showSelect($(selectIds[type]),ep);snapNote($("access-origin-snap"),ep);if(clearResult)clearAccess();updateAccessOrigin();}
    else {currentEndpoints[type]=ep;showSelect($(selectIds[type]),ep);snapNote($(selectIds[type]+"-snap"),ep);if(clearResult){removeResult();$("route-status").textContent="";}}
    updateEndpoints();refreshLabels();
  }
  function renderWaypoints(){
    const list=$("waypoint-list");list.replaceChildren();
    waypoints.forEach((ep,i)=>{const container=el("div","waypoint-row"),header=el("div","waypoint-header"),label=el("label","","Stop "+(i+1)),actions=el("div","waypoint-actions"),select=el("select");select.id="waypoint-"+i;label.htmlFor=select.id;
      for(const [txt,title,fn,disabled] of [["↑","Move stop up",()=>{[waypoints[i-1],waypoints[i]]=[waypoints[i],waypoints[i-1]];},i===0],["↓","Move stop down",()=>{[waypoints[i+1],waypoints[i]]=[waypoints[i],waypoints[i+1]];},i===waypoints.length-1],["×","Remove stop",()=>waypoints.splice(i,1),false]]){const b=el("button","",txt);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.disabled=disabled;b.onclick=()=>{stopPick();fn();renderWaypoints();removeResult();updateEndpoints();};actions.append(b);}
      header.append(label,actions);populateSelect(select,true);showSelect(select,ep);select.onchange=()=>{try{chooseEndpoint("via:"+i,fromSelect(select.value));}catch(e){showSelect(select,ep);$("route-status").textContent=e.message;}};
      const input=el("div","endpoint-input"),pick=el("button","pick-button","⌖");pick.type="button";pick.dataset.pick="via:"+i;pick.title="Pick stop on map";pick.setAttribute("aria-label",pick.title);pick.onclick=()=>startPick(pick.dataset.pick);input.append(select,pick);const note=el("p","snap-note");snapNote(note,ep);container.append(header,input,note);list.append(container);
    });$("add-waypoint").disabled=waypoints.length>=R.MAX_STOPS;
  }
  function addWaypoint(ep=null){if(waypoints.length>=R.MAX_STOPS){$("route-status").textContent="Maximum "+R.MAX_STOPS+" intermediate stops.";return;}waypoints.push(ep);renderWaypoints();removeResult();updateEndpoints();if(!ep)$("waypoint-"+(waypoints.length-1)).focus();}
  $("add-waypoint").onclick=()=>addWaypoint();
  function updateEndpoints(){
    endsGroup.clearLayers();
    for(const [type,ep,i] of [["start",currentEndpoints.start,0],...waypoints.map((e,i)=>["via",e,i]),["end",currentEndpoints.end,0]]){if(!ep)continue;
      const p=[ep.coord[1],ep.coord[0]],color=type==="start"?"#384e43":type==="end"?"#b04b35":"#8a693b";
      const m=L.circleMarker(p,{pane:"ends",radius:type==="via"?7:10,color:"#fffaf0",weight:3,fillColor:color,fillOpacity:1,interactive:false}).addTo(endsGroup);
      if(type==="via")m.bindTooltip(el("span","",(i+1)+". "+ep.name),{permanent:true,direction:"top",className:"toparchy-label",offset:[0,-6],interactive:false});
      else L.circleMarker(p,{pane:"ends",radius:2.5,color:"#fffaf0",weight:0,fillColor:"#fffaf0",fillOpacity:1,interactive:false}).addTo(endsGroup);
    }
  }
  function removeResult(){clearSelection();map.closePopup();journeyIndex=null;routeGroup.clearLayers();altGroup.clearLayers();routeSiteGroup.clearLayers();route=null;resultEndpoints=null;candidateRoutes={};routeSiteMatches=[];crossMatches=[];evidenceResult=null;$("share-journey-panel").hidden=true;$("result").hidden=true;$("result-placeholder").hidden=activeTab==="access";clearProfile();$("profile-empty").textContent="Calculate a journey to explore the terrain along your route.";displayResults();}
  const resultsScroll=document.querySelector(".results-scroll"),outState={journey:"summary",access:"area"};
  function displayResults(reset=false){
    const journey=activeTab==="journey",access=activeTab==="access",explore=activeTab==="explore";
    $("results-heading").textContent=explore?"Matching places":access?"Accessibility results":"Journey results";
    $("explore-results").hidden=$("search-count").hidden=!explore;
    $("nav-journey").hidden=$("result").hidden=!journey||!route;
    $("nav-access").hidden=$("access-result").hidden=!access||!accessResult;
    $("result-placeholder").hidden=!journey||!!route;$("access-placeholder").hidden=!access||!!accessResult;
    $("route-sites-panel").hidden=!["analysis","sites"].includes(outState.journey);
    for(const mode of ["journey","access"])for(const button of $("nav-"+mode).children){
      const on=button.id==="out-"+outState[mode];
      button.setAttribute("aria-selected",String(on));button.tabIndex=on?0:-1;
      $(button.getAttribute("aria-controls")).hidden=!on;
    }
    if(reset)resultsScroll.scrollTop=0;
  }
  for(const mode of ["journey","access"]){
    const tabs=Array.from($("nav-"+mode).children);
    tabs.forEach((b,i)=>{
      b.onclick=()=>{outState[mode]=b.id.slice(4);displayResults(true)};
      b.onkeydown=e=>{const n=tabs.length,k={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];if(k!==undefined){e.preventDefault();tabs[k].click();tabs[k].focus()}};
    });
  }
  const mapViews={};
  function switchTab(type){
    const changed=type!==activeTab;
    if(changed)mapViews[activeTab]={center:map.getCenter(),zoom:map.getZoom()};
    stopPick();activeTab=type;const access=type==="access",journey=type==="journey";
    for(const tab of ["journey","explore","access"]){$(tab+"-tab").classList.toggle("active",tab===type);$(tab+"-tab").setAttribute("aria-selected",String(tab===type));$(tab+"-panel").hidden=tab!==type;}
    profileMarker.remove();clearSelection();map.closePopup();
    for(const layer of [routeGroup,endsGroup,routeSiteGroup,altGroup])toggleLayer(layer,journey);
    for(const layer of [accessGroup,accessOriginGroup,accessMarkers])toggleLayer(layer,access);
    document.querySelector(".profile-panel").hidden=!journey;
    displayResults(true);
    map.invalidateSize({pan:false});
    if(changed&&mapViews[type])map.setView(mapViews[type].center,mapViews[type].zoom,{animate:false});
    requestAnimationFrame(()=>{map.invalidateSize();refreshLabels();if(journey)profileChart.draw();});
    if(type==="explore")renderSearch(false);
  }
  for(const tab of ["journey","explore","access"])$(tab+"-tab").addEventListener("click",()=>switchTab(tab));

  const crs=L.CRS.EPSG3857;
  const mercNodes=graph.nodes.map(([lon,lat])=>crs.project(L.latLng(lat,lon)));
  function nearestEdge(latlng){
    const p=crs.project(latlng);let best={d2:Infinity};
    for(let i=0;i<graph.edges.length;i++){
      const [a,b]=graph.edges[i],u=mercNodes[a],v=mercNodes[b],dx=v.x-u.x,dy=v.y-u.y,den=dx*dx+dy*dy;
      if(!den)continue;
      const t=Math.max(0,Math.min(1,((p.x-u.x)*dx+(p.y-u.y)*dy)/den));
      const x=u.x+t*dx,y=u.y+t*dy,d2=(p.x-x)**2+(p.y-y)**2;
      if(d2<best.d2)best={edge:i,t,x,y,d2};
    }
    const snapped=crs.unproject(L.point(best.x,best.y));
    return {edge:best.edge,t:best.t,coord:[snapped.lng,snapped.lat],distance:map.distance(latlng,snapped),pixelDistance:map.latLngToContainerPoint(latlng).distanceTo(map.latLngToContainerPoint(snapped))};
  }
  function startPick(type){
    if(picking===type){stopPick();return;}
    picking=type;clearSelection();map.closePopup();$("pick-instruction").hidden=false;
    $("pick-message").textContent="Select a road for the "+(type==="start"?"departure.":type==="end"?"destination.":type==="access"?"accessibility origin.":"intermediate stop.");
    $("map").classList.add("picking");
    document.querySelectorAll("[data-pick]").forEach(b=>b.classList.toggle("is-active",b.dataset.pick===type));
    if(matchMedia("(max-width:680px)").matches)$("map").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function stopPick(){picking=null;$("pick-instruction").hidden=true;$("map").classList.remove("picking");document.querySelectorAll("[data-pick]").forEach(b=>b.classList.remove("is-active"));}
  document.querySelectorAll("[data-pick]").forEach(b=>b.addEventListener("click",()=>startPick(b.dataset.pick)));
  $("cancel-pick").addEventListener("click",stopPick);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&picking)stopPick();});
  function pointHits(location,pickOnly=false){
    const p=map.latLngToContainerPoint(location),hits=[];
    if(map.hasLayer(topoGroup))for(const f of D.toparchies.features){const d=p.distanceTo(map.latLngToContainerPoint(point(f)));if(d<=9)hits.push({feature:f,kind:"toparchy",distance:d});}
    if(!pickOnly||map.hasLayer(sitesGroup)||map.hasLayer(crossGroup)){
      const routeIds=new Set(activeTab==="access"&&$("mark-access").checked?reached.map(m=>m.f.properties.fid):map.hasLayer(routeSiteGroup)&&$("highlight-route-sites").checked?routeSiteMatches.map(m=>m.feature.properties.fid):[]);
      for(const f of D.settlements.features){const id=f.properties.fid,marker=siteMarkers.get(id);if(!(visibleSite(f,marker)||routeIds.has(id)))continue;const d=p.distanceTo(map.latLngToContainerPoint(point(f)));if(d<=Math.max(siteRadius()+3,routeIds.has(id)?8:0))hits.push({feature:f,kind:"site",distance:d});}
    }
    return hits.sort((a,b)=>a.distance-b.distance||(a.kind===b.kind?Number(a.feature.properties.fid)-Number(b.feature.properties.fid):a.kind==="toparchy"?-1:1));
  }
  function identifyLine(location){
    const p=AtlasIdentify.project([location.lng,location.lat]),mpp=40075016.68557849/(256*2**map.getZoom()),tol=7*mpp;
    const r=map.hasLayer(roads)?roadIndex.find(p,tol):[];
    const s=$("layer-sources").checked?sourceIndex.find(p,tol,f=>!!sourceChecks[f.properties.source]?.checked):[];
    const j=map.hasLayer(routeGroup)&&route&&journeyIndex?journeyIndex.find(p,tol)[0]:null;
    // The clicked visible line governs identification. Resolve section evidence at its snapped point.
    const options=[...(r[0]?[{hit:r[0],kind:"road"}]:[]),...(s[0]?[{hit:s[0],kind:"source"}]:[]),...(j?[{hit:j,kind:"journey"}]:[])].sort((a,b)=>a.hit.distance-b.hit.distance||({source:0,journey:1,road:2}[a.kind]-{source:0,journey:1,road:2}[b.kind]));
    if(!options.length)return false;
    const chosen=options[0],hit=chosen.hit,xy=hit.xy;
    const nearTol=Math.max(2,Math.min(25,mpp*.65));
    const jAt=j&&Math.hypot(j.xy[0]-xy[0],j.xy[1]-xy[1])<=Math.max(nearTol,1.5*mpp)?j:null;
    const chain=jAt?AtlasIdentify.chainage(route,jAt):null,journey=chain==null?null:{chainageM:chain,elevationM:AtlasElevation.at(currentProfile,chain)?.elevationM};
    let matching=sourceIndex.find(xy,nearTol);
    if(chosen.kind==="source"){matching=[hit,...matching.filter(x=>x.feature!==hit.feature)];}
    if(matching.length){roadPopup(matching[0].feature,location,true,matching.slice(1),journey);return true;}
    const corridors=chosen.kind==="road"?[hit,...roadIndex.find(xy,nearTol).filter(x=>x.feature!==hit.feature)]:roadIndex.find(xy,nearTol);
    if(corridors.length){roadPopup(corridors[0].feature,location,false,corridors.slice(1),journey);return true;}
    if(j){
      const i=j.segment,f={type:"Feature",properties:{name:"Calculated journey segment",fid:"Route segment "+(i+1),length_km:route.segmentLengthsM[i]/1000},geometry:{type:"LineString",coordinates:route.coordinates.slice(i,i+2)}};
      roadPopup(f,location,false,[],journey);return true;
    }
    return false;
  }
  map.on("click",e=>{
    if(picking){
      const topo=pointHits(e.latlng,true)[0];if(topo){showPointChoice(topo);return;}
      const candidate=nearestEdge(e.latlng);
      if(candidate.distance>1500||candidate.pixelDistance>28){$("pick-message").textContent="Choose a point closer to a reconstructed road. Zoom in for precision.";return;}
      const type=picking;chooseEndpoint(type,{name:"Map point ("+candidate.coord[1].toFixed(4)+", "+candidate.coord[0].toFixed(4)+")",coord:candidate.coord,edge:candidate.edge,t:candidate.t});stopPick();return;
    }
    const hits=pointHits(e.latlng);if(hits.length){showPointChoice(hits[0],hits.slice(1,21));refreshLabels();return;}
    if(identifyLine(e.latlng))return;
    clearSelection();map.closePopup();refreshLabels();
  });
  $("swap").addEventListener("click",()=>{let a=currentEndpoints.start,b=currentEndpoints.end;chooseEndpoint("start",b,false);chooseEndpoint("end",a,false);waypoints.reverse();renderWaypoints();calculate(false);});
  function fitRoute(){
    if(!route||route.coordinates.length<2)return;
    const bounds=L.latLngBounds(route.coordinates.map(c=>[c[1],c[0]]));if($("show-alternatives").checked)for(const r of Object.values(candidateRoutes))if(r)bounds.extend(L.latLngBounds(r.coordinates.map(c=>[c[1],c[0]])));
    map.fitBounds(bounds,{paddingTopLeft:[38,45],paddingBottomRight:[40,45],maxZoom:13,animate:false});
  }
  function calculate(fit=true){
    if(fit||!route)outState.journey="summary";stopPick();removeResult();const a=currentEndpoints.start,b=currentEndpoints.end;if(!a||!b||waypoints.some(x=>!x)){$("route-status").textContent="Choose all journey stops.";return;}
    try{
      for(const objective of availableObjectives)candidateRoutes[objective]=R.solveJourney(engine,[a,...waypoints,b],objective);
      route=candidateRoutes[$("optimisation").value]||candidateRoutes.distance;
    }catch(err){$("route-status").textContent="Could not calculate the route.";console.error(err);return;}
    if(!route){$("route-status").textContent="No connected route between these points.";return;}
    if(route.distanceM<0.001){$("route-status").textContent="Choose two different network points.";route=null;return;}
    $("route-status").textContent="";resultEndpoints={start:{...a},end:{...b},stops:[a,...waypoints,b].map(x=>({...x}))};
    journeyIndex=AtlasIdentify.indexJourney(route);
    const latlngs=route.coordinates.map(c=>[c[1],c[0]]);
    L.polyline(latlngs,{pane:"route",weight:8,color:"#fff9e7",opacity:.94,lineCap:"round",lineJoin:"round",interactive:false}).addTo(routeGroup);
    L.polyline(latlngs,{pane:"route",weight:4.2,color:"#b94f35",opacity:1,lineCap:"round",lineJoin:"round",interactive:false}).addTo(routeGroup);
    $("route-title").textContent=a.name+" → "+b.name+(waypoints.length?" · via "+waypoints.length+" stop"+(waypoints.length===1?"":"s"):"");
    $("route-distance").textContent=(route.distanceM/1000).toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2});
    $("route-kicker").textContent=AtlasRouting.OBJECTIVES[route.metric];
    $("elevation-summary").hidden=route.ascentM==null||route.descentM==null;
    $("route-ascent").textContent=route.ascentM!=null?Math.round(route.ascentM).toLocaleString("en")+" m":"—";
    $("route-descent").textContent=route.descentM!=null?Math.round(route.descentM).toLocaleString("en")+" m":"—";
    updateTravelResult();
    const topoByNode=new Map(D.toparchies.features.map(f=>[f.properties.node,nameOf(f)]));
    const passed=route.path.map(i=>topoByNode.get(i)).filter(n=>n&&n!==a.name&&n!==b.name);
    $("route-stops-wrap").hidden=!passed.length;$("route-stops").textContent=[...new Set(passed)].join(" · ");
    $("result").hidden=false;$("result-placeholder").hidden=true;updateRouteSites();updateProfile();renderEvidence();renderAlternatives();displayResults(true);if(fit)fitRoute();updateEndpoints();
  }
  function formatHours(h){
    const minutes=Math.round(h*60);if(minutes===0&&h>0)return "< 1 min";
    const whole=Math.floor(minutes/60),rem=minutes%60;
    return whole?whole+" h"+(rem?" "+rem+" min":""):rem+" min";
  }
  function updateTravelResult(){
    if(!route)return;
    const modeId=$("travel-mode").value,budget=Number($("hours-per-day").value);
    const travel=AtlasRouting.travelStats(route,modeId,budget);
    $("route-time").textContent=formatHours(travel.timeHours);
    $("route-mode").textContent=travel.label+" · "+travel.speed+" km/h nominal";
    $("travel-days").textContent=travel.travelDays.toFixed(2)+" days @ "+budget+" h/day";
    $("time-model-note").textContent=travel.terrainAdjusted?"Directional slope-adjusted moving time · excludes rest and overnight stops.":"Flat-terrain moving-time estimate · no slope correction; excludes rests and overnight stops.";
    renderRouteComparison();renderLegs();if(crossMatches.length)renderCrossings();updateShareIfOpen("journey");
    const comparison=$("mode-comparison-rows");comparison.replaceChildren();
    for(const [id,m] of Object.entries(AtlasRouting.MODES)){
      const stats=AtlasRouting.travelStats(route,id,budget);
      const r=el("div","comparison-row"+(id===modeId?" active":""));
      r.append(el("span","",m.label+" ("+m.speed+" km/h)"),el("span","",formatHours(stats.timeHours)));comparison.append(r);
    }
  }
  function renderRouteComparison(){
    const out=$("route-comparison-rows");out.replaceChildren();
    $("route-comparison").hidden=availableObjectives.length<=1;
    const seen=[];
    for(const objective of availableObjectives){
      const option=candidateRoutes[objective];if(!option)continue;
      const stats=AtlasRouting.travelStats(option,$("travel-mode").value,Number($("hours-per-day").value));
      const b=el("button","route-option"+(route.metric===objective?" selected":""));
      b.type="button";b.setAttribute("aria-pressed",String(route.metric===objective));
      b.append(el("strong","",AtlasRouting.OBJECTIVES[objective]),el("span","route-option-time",formatHours(stats.timeHours)),el("span","",(option.distanceM/1000).toFixed(2)+" km"),el("span","",option.ascentM!=null?"↑ "+Math.round(option.ascentM).toLocaleString("en")+" m":""));
      const key=R.signature(option),same=seen.find(o=>o.key===key);
      if(same)b.append(el("span","same-path","Same network path as "+same.label.toLowerCase()+"."));
      seen.push({key,label:AtlasRouting.OBJECTIVES[objective]});
      b.addEventListener("click",()=>{$("optimisation").value=objective;calculate(false);});out.append(b);
    }
    $("route-comparison-note").textContent="Least ascent minimises total climbing; a gentler route may require a longer journey.";
  }
  const A=SiteAnalysis,waterIndex=AtlasRouteSites.createIndex(inventory.filter(f=>f.properties.tags.includes("Water supply")));
  waterIndex.project=AtlasRouteSites.project;
  const accessMarkers=L.layerGroup(),accessSitesRenderer=L.canvas({pane:"routeSites",padding:.4});
  let reached=[],more=10,analysisRows=[],gapRows=[];
  function option(select,key,name){const o=el("option","",name);o.value=key;select.append(o)}
  for(const id of ["route-theme","access-theme"]){option($(id),"all","All categories");C.labels.forEach((v,i)=>option($(id),String(i),v))}
  for(const id of ["route-site-dating","access-date"]){
    const select=$(id);select.replaceChildren();option(select,"early","Hellenistic or Early Roman");option(select,"all","All records");
    for(const [key,name] of Object.entries(A.periods))option(select,key,name);option(select,"roman","Roman · any mention");
  }
  function inTheme(f,key){return key==="all"||f.properties.tags.includes(C.labels[Number(key)])}
  function showAnalysis(all,dated,radius){
    const theme=$("route-theme").value,period=$("route-site-dating").value,scope=all.filter(m=>inTheme(m.feature,theme)),km=route.distanceM/1000;
    const density=n=>(10*n/km).toFixed(2);
    $("density").textContent=density(routeSiteMatches.length)+" sites / 10 km";
    analysisRows=[];
    function breakdown(id,entries,kind){
      const box=$(id);box.replaceChildren();
      for(const [key,name,n] of entries){
        const b=el("button","metric-row");b.type="button";b.append(el("span","",name),el("strong","",String(n)));b.setAttribute("aria-pressed",String(key===(kind==="category"?theme:period)));
        b.onclick=()=>{$(kind==="category"?"route-theme":"route-site-dating").value=key;updateRouteSites()};box.append(b);
        analysisRows.push([kind,name,n,density(n),kind==="category"?period:"all",kind==="category"?"all":theme]);
      }
    }
    breakdown("theme-counts",[["all","Unique records",dated.length],...C.labels.map((v,i)=>[String(i),v,dated.filter(m=>inTheme(m.feature,String(i))).length])],"category");
    breakdown("period-counts",[["all","All records",scope.length],...Object.entries(A.periods).map(([k,v])=>[k,v,scope.filter(m=>A.dated(m.feature.properties,k)).length])],"period");
    gapRows=A.gaps(route,waterIndex,radius,f=>A.dated(f.properties,period));
    const max=Math.max(...gapRows.map(x=>x.length)),box=$("gap-list");box.replaceChildren();
    $("water-info").textContent=gapRows.length===1?"No matching water records along "+km.toFixed(2)+" km.":(gapRows.length-1)+" encounters · longest gap "+(max/1000).toFixed(2)+" km";
    gapRows.forEach(({a,b,length},i)=>{
      const r=el("div","leg-row");r.append(el("strong","",(i===0?"Start · ":"")+a.p.name+" → "+(i===gapRows.length-1?"End · ":"")+b.p.name),el("span","",(a.at/1000).toFixed(2)+"–"+(b.at/1000).toFixed(2)+" km · gap "+(length/1000).toFixed(2)+" km"));box.append(r);
    });
  }
  function saveTable(rows,name){downloadFile("\uFEFF"+csvRows(rows),"text/csv;charset=utf-8",name+".csv")}
  function journeyTable(header,rows,name){
    const meta=[route.distanceM/1000,$("site-radius").value,route.metric,JSON.stringify(route.stops),contextHash,...versionValues()];
    saveTable([[...header,"journey_km","radius_m","objective","stops","context_sha256",...versionFields],...rows.map(r=>[...r,...meta])],routeBasename()+name);
  }
  $("save-analysis").onclick=()=>journeyTable(["group","label","records","per_10km","dating","category"],analysisRows.map(r=>[...r.slice(0,5),r[5]==="all"?"all":C.labels[+r[5]]]),"-analysis");
  $("save-gaps").onclick=()=>journeyTable(["from","to","from_id","to_id","start_km","end_km","gap_km","from_offset_m","to_offset_m","dating"],gapRows.map(({a,b,length})=>[a.p.name,b.p.name,a.p.id,b.p.id,a.at/1000,b.at/1000,length/1000,a.distanceM,b.distanceM,$("route-site-dating").value]),"-water");
  $("route-theme").onchange=updateRouteSites;
  function showReached(){
    const list=$("reached-list");list.replaceChildren();
    for(const {f,h,snap} of reached.slice(0,more)){
      const b=el("button","route-site-item"),body=el("span","route-site-body");
      body.append(el("strong","",nameOf(f)),el("span","",f.properties.type),el("span","",formatHours(h)+" · "+Math.round(snap[2])+" m from road"));
      b.append(el("span","","◆"),body);b.onclick=()=>{map.setView(point(f),13);showSite(f)};list.append(b);
    }
    $("more-access").hidden=more>=reached.length;
  }
  function updateReached(){
    if(!accessResult)return;
    const r=accessResult,mode=AtlasRouting.MODES[r.mode],radius=+$("access-offset").value;
    reached=[];more=10;accessMarkers.clearLayers();
    for(const f of inventory){
      const snap=window.SITE_SNAPS[f.properties.fid];
      if(!snap||snap[2]>radius||!inTheme(f,$("access-theme").value)||!A.dated(f.properties,$("access-date").value))continue;
      const h=A.arrival(snap,graph,T,mode.speed,accessOrigin,r);
      if(h<=r.hours+1e-9){reached.push({f,h,snap});if($("mark-access").checked)L.circleMarker(point(f),{renderer:accessSitesRenderer,pane:"routeSites",radius:4.7,color:"#fff9df",weight:1.3,fillColor:"#974772",fillOpacity:1,interactive:false}).addTo(accessMarkers);}
    }
    reached.sort((a,b)=>a.h-b.h);$("reached-count").textContent=reached.length;$("access-save").disabled=!reached.length;showReached();updateShareIfOpen("access");
  }
  $("more-access").onclick=()=>{more+=25;showReached()};
  for(const id of ["access-theme","access-date","access-offset","mark-access"])$(id).onchange=updateReached;
  $("access-save").onclick=()=>saveTable([["id","site","tags","periods","lon","lat","hours_to_road_point","offset_m","edge","fraction","origin","mode","hours","radius_m","period_filter","category","source","context_sha256",...versionFields],...reached.map(({f,h,snap})=>[f.properties.id,nameOf(f),f.properties.type,f.properties.dating,...f.geometry.coordinates,h,snap[2],snap[0],snap[1],R.endpointRef(accessOrigin),accessResult.mode,accessResult.hours,$("access-offset").value,$("access-date").value,$("access-theme").selectedOptions[0].textContent,f.properties.link,contextHash,...versionValues()])],"accessible-sites");
  function updateRouteSites(){
    if(!route)return;
    routeSiteLimit=8;
    const radius=Number($("site-radius").value);
    const all=routeSiteIndex.find(route,radius),dated=all.filter(m=>A.dated(m.feature.properties,$("route-site-dating").value));
    routeSiteMatches=dated.filter(m=>inTheme(m.feature,$("route-theme").value));showAnalysis(all,dated,radius);crossMatches=crossIndex.find(route,radius);renderCrossings();
    $("route-site-count").textContent=routeSiteMatches.length.toLocaleString("en");
    $("jump-sites").textContent=routeSiteMatches.length+" site"+(routeSiteMatches.length===1?"":"s")+" within "+(radius<1000?radius+" m":radius/1000+" km")+" →";
    $("route-site-model-note").textContent="Within "+(radius<1000?radius+" m":radius/1000+" km")+" of the route; proximity does not imply a historical visit. All dating is taken from source descriptions.";
    $("export-sites-csv").disabled=!routeSiteMatches.length;$("export-sites-geojson").disabled=!routeSiteMatches.length;
    renderRouteSiteList();refreshRouteSiteHighlights();profileChart.setSites(profileMatches());refreshLabels();updateShareIfOpen("journey");
  }
  function renderCrossings(){
    $("cross-panel").hidden=!crossMatches.length;$("cross-title").textContent="Jordan crossings nearby ("+crossMatches.length+")";
    const list=$("cross-results");list.replaceChildren();
    for(const m of crossMatches){let remaining=m.chainageM,effort=0;
      for(const seg of route.segments){const d=Math.min(remaining,seg.distanceM);if(seg.distanceM>0)effort+=engine.effortBetween(seg.edgeIndex,seg.fromFraction,seg.fromFraction+(seg.toFraction-seg.fromFraction)*Math.min(1,d/seg.distanceM));remaining-=d;if(remaining<=0)break;}
      const p=m.feature.properties;m.hours=effort/1000/AtlasRouting.MODES[$("travel-mode").value].speed;
      const b=el("button","route-site-item"),body=el("span","route-site-body");body.append(el("strong","",p.name),el("span","",(m.chainageM/1000).toFixed(2)+" km · "+formatHours(m.hours)+" · "+Math.round(m.distanceM)+" m away"));
      b.append(el("span","", "◆"),body);b.onclick=()=>{map.setView(point(m.feature),13);showSite(m.feature);};list.append(b);}
  }
  for(const fmt of ["csv","geo"])$("cross-"+fmt).onclick=()=>{if(!route)return;
    const context={...siteExportContext(),chronology:"Historical cartography · 1918",dataset:"Jordan_fords",mode:$("travel-mode").value};
    downloadFile(fmt==="csv"?AtlasRouteSites.csv(crossMatches,context):JSON.stringify(AtlasRouteSites.geojson(crossMatches,context)),fmt==="csv"?"text/csv;charset=utf-8":"application/geo+json",routeBasename()+"-crossings."+(fmt==="csv"?"csv":"geojson"));};
  function renderRouteSiteList(){
    const list=$("route-site-results");list.replaceChildren();
    routeSiteMatches.slice(0,routeSiteLimit).forEach((m,i)=>{
      const p=m.feature.properties,b=el("button","route-site-item"),body=el("span","route-site-body");
      b.type="button";b.append(el("span","route-site-index",i+1));
      body.append(el("strong","",p.name||"Unnamed site"));
      if(p.type||p.dating)body.append(el("span","",[p.type,p.dating].filter(Boolean).join(" · ")));
      body.append(el("span","route-position",(m.chainageM/1000).toFixed(2)+" km along journey · "+Math.round(m.distanceM)+" m from route"));
      b.append(body);b.addEventListener("click",()=>{const location=point(m.feature);map.setView(location,Math.max(map.getZoom(),12),{animate:false});showSite(m.feature);refreshLabels();if(matchMedia("(max-width:680px)").matches)$("map").scrollIntoView({behavior:"smooth",block:"start"});});list.append(b);
    });
    if(!routeSiteMatches.length)list.append(el("p","result-detail","No sites match these criteria."));
    $("more-route-sites").hidden=routeSiteLimit>=routeSiteMatches.length;
    $("more-route-sites").textContent="Show more sites ("+Math.max(0,routeSiteMatches.length-routeSiteLimit)+" remaining)";
  }
  function refreshRouteSiteHighlights(){
    routeSiteGroup.clearLayers();if(!$("highlight-route-sites").checked)return;
    for(const m of routeSiteMatches){
      const marker=L.circleMarker(point(m.feature),{pane:"routeSites",renderer:routeSiteRenderer,radius:5,color:"#fff9df",weight:1.4,opacity:1,fillColor:"#a36c25",fillOpacity:.95,interactive:false});
      marker.addTo(routeSiteGroup);
    }
  }
  function siteExportContext(){return {radiusM:Number($("site-radius").value),chronology:$("route-site-dating").selectedOptions[0].textContent+" / "+$("route-theme").selectedOptions[0].textContent,departure:resultEndpoints.start.name,destination:resultEndpoints.end.name,objective:AtlasRouting.OBJECTIVES[route.metric],routeKm:+(route.distanceM/1000).toFixed(3),demHash:T?.meta?.sha256||null,dataset:"DAAHL thematic inventory",datasetHash:D.meta.sha256,contextHash,atlasVersion:R.VERSION,datasetVersion:dataVersion,stops:route.stops};}
  function downloadFile(data,mime,name){
    const blob=new Blob([data],{type:mime}),url=URL.createObjectURL(blob),a=el("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function routeBasename(){return (resultEndpoints.start.name+"-"+resultEndpoints.end.name+"-"+route.metric).replace(/[^a-zA-Z0-9_-]+/g,"_");}
  function profileExportMeta(){
    return {departure:resultEndpoints.start.name,destination:resultEndpoints.end.name,objective:AtlasRouting.OBJECTIVES[route.metric],distanceM:route.distanceM,ascent:route.ascentM,descent:route.descentM,demSource:T?.meta?.source??null,resolution:T?.meta?.resolution_m??null,demHash:T?.meta?.sha256??null,datasetHash:D.meta.sha256,contextHash,atlasVersion:R.VERSION,datasetVersion:dataVersion,stops:route.stops};
  }
  $("export-profile-csv").addEventListener("click",()=>{
    if(!route||!currentProfile.length)return;
    downloadFile(AtlasExport.profileCsv(currentProfile,profileExportMeta()),"text/csv;charset=utf-8",routeBasename()+"-elevation.csv");
  });
  $("export-profile-png").addEventListener("click",async()=>{
    if(!route||!currentProfile.length)return;
    const button=$("export-profile-png");button.disabled=true;
    try{const basename=routeBasename(),image=AtlasExport.profilePng(currentProfile,profileMatches(),profileExportMeta(),AtlasElevation.at),blob=await AtlasExport.pngBlob(image);downloadFile(blob,"image/png",basename+"-elevation.png");}
    catch(err){$("profile-inspect").textContent="Profile export failed. Please try again.";console.error(err);}
    finally{button.disabled=!currentProfile.length;}
  });
  function mapExportLegend(){
    const out=[];
    if(demLayer&&map.hasLayer(demLayer))out.push({kind:"gradient",palette:T?.meta?.display_elevation_palette,label:"Elevation −430 to 2,800 m"});
    if(terrainLayer&&map.hasLayer(terrainLayer)&&Number($("hillshade-opacity").value)>0)out.push({kind:"swatch",color:"#b0b0aa",label:"Hillshade ("+$("hillshade-opacity").value+"%)"});
    if(map.hasLayer(roads))out.push({kind:"line",color:"#9c794c",label:"Reconstructed roads"});
    if($("layer-sources").checked)for(const [source,layer] of Object.entries(sourceLayers))if(map.hasLayer(layer))out.push({kind:"line",color:sourceColors[source]||"#806f54",label:source});
    if(map.hasLayer(hydro))out.push({kind:"line",color:"#367c99",label:"Modern hydrography · HydroRIVERS / Natural Earth"});
    if(map.hasLayer(minor))out.push({kind:"line",color:"#528ba5",label:"Minor drainage"});
    if(map.hasLayer(crossGroup))out.push({kind:"point",color:"#19548a",label:"Jordan crossings · 1918"});
    if(map.hasLayer(sitesGroup))categoryChecks.forEach((c,i)=>{if(c.checked)out.push({kind:"point",color:palette[i],label:C.labels[i]});});
    if(map.hasLayer(topoGroup))out.push({kind:"point",color:"#5f553b",label:"Toparchies"});
    if(map.hasLayer(routeSiteGroup)&&routeSiteGroup.getLayers().length)out.push({kind:"point",color:"#a36c25",label:"Sites near route"});
    if(route&&map.hasLayer(routeGroup)){out.push({kind:"line",color:"#b94f35",label:AtlasRouting.OBJECTIVES[route.metric]});if($("show-alternatives").checked)for(const item of distinctAlternatives())out.push({kind:"line",color:altColors[item.metric],label:AtlasRouting.OBJECTIVES[item.metric]});}if(accessResult&&activeTab==="access")accessColors.forEach((color,i)=>out.push({kind:"line",color,label:bandLabel(i,accessResult.hours)}));
    if(activeTab==="access"&&accessMarkers.getLayers().length)out.push({kind:"point",color:"#974772",label:"Accessible sites"});if(selectedFeature)out.push({kind:selectedFeature.kind==="site"||selectedFeature.kind==="toparchy"?"point":"line",color:"#28777b",label:"Selected feature"});
    return out;
  }
  $("export-map").addEventListener("click",async()=>{
    const button=$("export-map"),status=$("map-export-status");button.disabled=true;status.hidden=false;status.textContent="Preparing map…";
    try{
      const hasRoute=route&&activeTab==="journey",hasAccess=accessResult&&activeTab==="access";
      const meta={title:hasAccess?"Accessibility from "+accessOrigin.name:hasRoute?resultEndpoints.start.name+" → "+resultEndpoints.end.name+(waypoints.length?" · via "+waypoints.map(e=>e.name).join(" → "):""):"Reconstructed road network",subtitle:hasAccess?formatHours(accessResult.hours)+" · "+AtlasRouting.MODES[accessResult.mode].label+" · "+(accessResult.reachedLengthM/1000).toFixed(2)+" km reachable · v"+R.VERSION:hasRoute?AtlasRouting.OBJECTIVES[route.metric]+" · "+$("route-distance").textContent+" km · "+$("route-time").textContent+" · "+AtlasRouting.MODES[$("travel-mode").value].label+" · v"+R.VERSION+" · Current map extent":"v"+R.VERSION+" · Current map extent",legend:mapExportLegend(),background:getComputedStyle($("map")).backgroundColor};
      const basename=hasRoute?routeBasename():hasAccess?"ViaePalaestinae-accessibility":"ViaePalaestinae",image=await AtlasExport.mapPng(map,L,meta),blob=await AtlasExport.pngBlob(image);
      downloadFile(blob,"image/png",basename+"-map.png");status.textContent="Map exported";
    }catch(err){console.error(err);status.textContent="Map export failed. Try again.";}
    finally{button.disabled=false;setTimeout(()=>{status.hidden=true;},3000);}
  });
  $("jump-sites").addEventListener("click",()=>{$("out-sites").click();$("out-sites").focus({preventScroll:true});if(matchMedia("(max-width:1100px)").matches)$("nav-journey").scrollIntoView({block:"start"})});
  $("site-radius").addEventListener("change",updateRouteSites);
  $("route-site-dating").addEventListener("change",updateRouteSites);
  $("highlight-route-sites").addEventListener("change",()=>{refreshRouteSiteHighlights();refreshLabels();updateShareIfOpen("journey");});
  $("more-route-sites").addEventListener("click",()=>{routeSiteLimit+=15;renderRouteSiteList();});
  $("export-sites-csv").addEventListener("click",()=>{if(route&&routeSiteMatches.length)downloadFile(AtlasRouteSites.csv(routeSiteMatches,siteExportContext()),"text/csv;charset=utf-8",routeBasename()+"-sites.csv");});
  $("export-sites-geojson").addEventListener("click",()=>{if(route&&routeSiteMatches.length)downloadFile(JSON.stringify(AtlasRouteSites.geojson(routeSiteMatches,siteExportContext()),null,2),"application/geo+json",routeBasename()+"-sites.geojson");});
  $("travel-mode").addEventListener("change",updateTravelResult);
  $("hours-per-day").addEventListener("change",updateTravelResult);
  $("optimisation").addEventListener("change",()=>{if(route)calculate(false);});
  $("calculate").addEventListener("click",()=>calculate(true));
  $("clear").addEventListener("click",()=>{removeResult();$("route-status").textContent="";});
  $("fit-route").addEventListener("click",fitRoute);
  $("export").addEventListener("click",()=>{
    if(!route||!resultEndpoints)return;
    const travel=AtlasRouting.travelStats(route,$("travel-mode").value,Number($("hours-per-day").value));
    const out={type:"FeatureCollection",features:[{type:"Feature",geometry:{type:"LineString",coordinates:route.coordinates},properties:{departure:resultEndpoints.start.name,destination:resultEndpoints.end.name,distance_km:Math.round(route.distanceM)/1000,optimisation:AtlasRouting.OBJECTIVES[route.metric],ascent_m:route.ascentM!=null?Math.round(route.ascentM):null,descent_m:route.descentM!=null?Math.round(route.descentM):null,travel_mode:travel.label,nominal_speed_kmh:travel.speed,estimated_time_h:Number(travel.timeHours.toFixed(4)),travel_hours_per_day:travel.hoursPerDay,estimated_travel_days:Number(travel.travelDays.toFixed(4)),time_model:travel.terrainAdjusted?"directional Tobler, flat-normalized, 10% speed floor":"flat-terrain scenario (no slope correction)",dem:travel.terrainAdjusted?T?.meta?.source:null,dem_sha256:travel.terrainAdjusted?T?.meta?.sha256:null,dem_processing_resolution_m:T?.meta?.resolution_m??null,dataset:D.meta.dataset,dataset_sha256:D.meta.sha256,atlas_version:R.VERSION,dataset_version:dataVersion,context_sha256:contextHash,ordered_stops:route.stops,legs:route.legs,warning:"Modelled route; not a verified historical itinerary. Moving time excludes rests."}}]};
    downloadFile(JSON.stringify(out,null,2),"application/geo+json",routeBasename()+".geojson");
  });
  $("network-view").addEventListener("click",overview);$("brand").addEventListener("click",e=>{e.preventDefault();overview();});

  const typeNames=C.labels;
  for(const t of typeNames){let opt=el("option","",t);opt.value=t;$("type-filter").append(opt);}
  let limit=60,lastSiteFilter=null;
  const norm=s=>String(s||"").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  function renderSearch(reset=true){
    if(reset){limit=60;resultsScroll.scrollTop=0;}
    const q=norm($("place-search").value),kind=$("place-kind").value,typ=$("type-filter").value,d=$("dating-filter").value;
    const siteMatch=f=>norm(nameOf(f)).includes(q)&&(f.properties.cross?(kind==="all"||kind==="cross")&&!typ&&!d:kind!=="cross"&&(!typ||f.properties.tags.includes(typ))&&(!d||(d==="focus"?f.properties.focus:d==="unknown"?!f.properties.dating:norm(f.properties.dating).includes(d))));
    const topoMatch=f=>norm(nameOf(f)).includes(q);
    const topo=kind!=="settlements"&&kind!=="cross"&&!typ&&!d?D.toparchies.features.filter(topoMatch).map(f=>({f,kind:"toparchies"})):[];
    const sites=kind!=="toparchies"?D.settlements.features.filter(siteMatch).map(f=>({f,kind:"settlements"})):[];
    const matching=topo.concat(sites).sort((a,b)=>(a.kind===b.kind?nameOf(a.f).localeCompare(nameOf(b.f)):a.kind==="toparchies"?-1:1));
    $("search-count").textContent=matching.length.toLocaleString("en")+(matching.length===1?" matching place":" matching places");
    $("go-matches").textContent="View results ("+matching.length.toLocaleString("en")+") ↓";
    const list=$("search-results");list.replaceChildren();
    for(const {f,kind} of matching.slice(0,limit)){
      const b=el("button","search-item"),sym=el("span","search-icon"+(kind==="settlements"?" site":"")),body=el("span","");
      body.append(el("span","search-name",nameOf(f)),el("span","search-desc",kind==="toparchies"?"Toparchy centre":[f.properties.type,f.properties.dating].filter(Boolean).join(" · ")||"Archaeological site"));b.append(sym,body);
      b.addEventListener("click",()=>{
        stopPick();const location=point(f);
        if(!L.latLngBounds(map.options.maxBounds).contains(location)){map.setMaxBounds([[Math.min(28.1,location.lat-.4),Math.min(32.1,location.lng-.4)],[Math.max(35.7,location.lat+.4),Math.max(39.5,location.lng+.4)]]);}
        if(f.properties.cross){$("cross-layer").checked=true;toggleLayer(crossGroup,true);}else if(kind!=="toparchies"){categoryChecks[C.labels.indexOf(f.properties.tags[0])].checked=true;if(!f.properties.focus)$("focus-only").checked=false;syncSites();}if(!f.properties.cross){const id=kind==="toparchies"?"layer-toparchies":"layer-sites";$(id).checked=true;toggleLayer(kind==="toparchies"?topoGroup:sitesGroup,true);}
        map.setView(location,Math.max(map.getZoom(),12),{animate:false});kind==="toparchies"?showTopo(f):showSite(f);refreshLabels();
        if(matchMedia("(max-width:680px)").matches)$("map").scrollIntoView({behavior:"smooth",block:"start"});
      });const item=el("div","");item.setAttribute("role","listitem");item.append(b);list.append(item);
    }
    if(!matching.length)list.append(el("p","search-desc","No places match these filters."));
    $("more-results").hidden=limit>=matching.length;
    const filterKey=JSON.stringify([q,kind,typ,d]);
    if(filterKey!==lastSiteFilter){lastSiteFilter=filterKey;refreshLabels();}
  }
  $("go-matches").onclick=()=>document.querySelector(".results-sidebar").scrollIntoView({block:"start"});
  $("place-search").addEventListener("input",()=>renderSearch());
  for(const id of ["place-kind","type-filter","dating-filter"])$(id).addEventListener("change",()=>renderSearch());
  $("reset-search").addEventListener("click",()=>{$("place-search").value="";$("place-kind").value="all";$("type-filter").value="";$("dating-filter").value="";renderSearch();});
  $("more-results").addEventListener("click",()=>{limit+=60;renderSearch(false);});
  $("about-button").addEventListener("click",()=>$("about-dialog").showModal());$("close-about").addEventListener("click",()=>$("about-dialog").close());
  $("about-dialog").addEventListener("click",e=>{if(e.target===$("about-dialog"))$("about-dialog").close();});

  function legendRow(parent,color,label,value=""){
    const r=el("div","analysis-legend-row"),swatch=el("i");swatch.style.background=color;r.append(swatch,el("span","",label),el("span","",value));parent.append(r);
  }
  function distinctAlternatives(){
    if(!route)return [];const seen=new Set([R.signature(route)]),out=[];
    for(const objective of availableObjectives){const r=candidateRoutes[objective];if(!r)continue;const sig=R.signature(r);if(!seen.has(sig)){seen.add(sig);out.push(r);}}
    return out;
  }
  function renderAlternatives(){
    altGroup.clearLayers();const legend=$("alternative-legend");legend.replaceChildren();legend.hidden=!route||!$("show-alternatives").checked;
    if(legend.hidden)return;legendRow(legend,"#b94f35",AtlasRouting.OBJECTIVES[route.metric]+" (selected)");
    const alts=distinctAlternatives();for(const r of alts){L.polyline(r.coordinates.map(c=>[c[1],c[0]]),{pane:"alternatives",color:altColors[r.metric],weight:5.5,dashArray:"8 5",opacity:.95,interactive:false}).addTo(altGroup);legendRow(legend,altColors[r.metric],AtlasRouting.OBJECTIVES[r.metric]);}
    if(!alts.length)legend.append(el("p","result-detail","All objectives follow the same network path."));
  }
  $("show-alternatives").onchange=()=>{renderAlternatives();updateShareIfOpen("journey");};
  function renderLegs(){
    $("legs-panel").hidden=route.legs.length<=1;const list=$("legs-results");list.replaceChildren();
    route.legs.forEach((leg,i)=>{const r=el("div","leg-row"),stats=AtlasRouting.travelStats(leg,$("travel-mode").value,Number($("hours-per-day").value));r.append(el("strong","",(i+1)+". "+leg.from+" → "+leg.to),el("span","",(leg.distanceM/1000).toFixed(2)+" km · "+formatHours(stats.timeHours)));list.append(r);});
  }
  function renderEvidence(){
    const valid=E?.meta?.atlas_dataset_sha256===D.meta.sha256&&E?.edges?.length===graph.edges.length;
    $("evidence-panel").hidden=!valid;if(!valid)return;
    evidenceResult=R.evidenceStats(route,E);const result=evidenceResult;
    $("evidence-coverage").textContent=(result.coveredM/result.totalM*100).toFixed(2)+"% of travelled distance matched to source geometry. Repeat traversals count each time.";
    for(const [id,rows] of [["evidence-combinations",result.combos],["evidence-codes",result.byCode]]){
      const out=$(id);out.replaceChildren();for(const item of rows){const row=el("div","evidence-row"),bar=el("div","evidence-bar"),fill=el("div","evidence-fill");fill.style.width=Math.max(0,Math.min(100,item.percent))+"%";fill.style.background=sourceColors[item.code.replaceAll(" + ","; ")]||(item.code==="Unmatched"?"#a7a7a0":"#738e7b");bar.append(fill);row.append(el("span","",item.code),el("strong","",(item.lengthM/1000).toFixed(2)+" km · "+item.percent.toFixed(1)+"%"),bar);out.append(row);}
    }
  }
  const csvCell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  const csvRows=rows=>rows.map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n";
  const versionFields=["atlas_version","dataset_version","dataset_sha256","dem_sha256"], versionValues=()=>[R.VERSION,dataVersion,D.meta.sha256,T?.meta?.sha256??null];
  $("export-evidence").onclick=()=>{if(!route||!evidenceResult)return;const rows=[["statistic","source_code","length_km","percent","total_route_km","ordered_stops","objective","method",...versionFields]];
    for(const [type,items] of [["exclusive_combination",evidenceResult.combos],["individual_code_overlapping",evidenceResult.byCode]])for(const item of items)rows.push([type,item.code,(item.lengthM/1000).toFixed(6),item.percent.toFixed(6),(route.distanceM/1000).toFixed(6),JSON.stringify(route.stops),route.metric,E.meta.method,...versionValues()]);
    downloadFile(csvRows(rows),"text/csv;charset=utf-8",routeBasename()+"-evidence.csv");
  };
  function updateAccessOrigin(){
    accessOriginGroup.clearLayers();if(!accessOrigin)return;L.circleMarker([accessOrigin.coord[1],accessOrigin.coord[0]],{pane:"ends",radius:10,color:"#fffaf0",weight:3,fillColor:"#384e43",fillOpacity:1,interactive:false}).addTo(accessOriginGroup);
  }
  function clearAccess(){
    accessMarkers.clearLayers();reached=[];accessGroup.clearLayers();accessResult=null;accessTopos=[];$("access-result").hidden=true;$("access-placeholder").hidden=activeTab!=="access";$("share-access-panel").hidden=true;$("access-status").textContent="";displayResults();
  }
  function bandLabel(i,hours){return (i===0?"0 h":formatHours(i*hours/4))+" – "+formatHours((i+1)*hours/4);}
  function fitAccess(){const bounds=L.latLngBounds([]);for(const l of accessGroup.getLayers())bounds.extend(l.getBounds());if(bounds.isValid())map.fitBounds(bounds,{padding:[35,40],maxZoom:13,animate:false});}
  function calculateAccess(fit=true){
    stopPick();clearAccess();const hours=Number($("access-hours").value),mode=$("access-mode").value;
    if(!accessOrigin||!Number.isFinite(hours)||hours<1||hours>72){$("access-status").textContent="Choose an origin and a moving-time budget between 1 and 72 hours.";return;}
    try{accessResult=engine.accessibility(accessOrigin,mode,hours);}catch(e){$("access-status").textContent=e.message;return;}
    const r=accessResult,lines=[[],[],[],[]];
    for(const seg of r.bands){const a=R.edgeCoord(graph,seg.edgeIndex,seg.fromFraction),b=R.edgeCoord(graph,seg.edgeIndex,seg.toFraction);lines[seg.band].push([[a[1],a[0]],[b[1],b[0]]]);}
    for(let i=3;i>=0;i--)if(lines[i].length)L.polyline(lines[i],{renderer:accessRenderer,pane:"access",color:accessColors[i],weight:4,opacity:.95,interactive:false,lineCap:"butt"}).addTo(accessGroup);
    accessTopos=D.toparchies.features.map(f=>({f,h:r.nodeHours[f.properties.node]})).filter(x=>x.h!=null&&x.h<=hours+1e-8).sort((a,b)=>a.h-b.h||nameOf(a.f).localeCompare(nameOf(b.f)));
    $("access-title").textContent="From "+accessOrigin.name;$("access-length").textContent=(r.reachedLengthM/1000).toFixed(2)+" km";$("access-topo-count").textContent=String(accessTopos.length);$("access-budget-label").textContent=AtlasRouting.MODES[mode].label+" · "+formatHours(hours);
    const legend=$("access-legend");legend.replaceChildren();accessColors.forEach((color,i)=>legendRow(legend,color,bandLabel(i,hours),(r.bandLengthsM[i]/1000).toFixed(2)+" km"));
    const list=$("access-topos");list.replaceChildren();for(const {f,h} of accessTopos){const b=el("button","route-site-item");b.type="button";b.append(el("strong","",nameOf(f)),el("span","access-time",formatHours(h)));b.onclick=()=>{map.setView(point(f),Math.max(map.getZoom(),12),{animate:false});showTopo(f);};list.append(b);}
    if(!accessTopos.length)list.append(el("p","result-detail","No toparchy centres reached within the budget."));
    outState.access="area";updateReached();displayResults(true);$("access-result").hidden=false;$("access-placeholder").hidden=true;if(fit)requestAnimationFrame(()=>{map.invalidateSize();fitAccess();});updateAccessOrigin();
  }
  $("calculate-access").onclick=()=>calculateAccess();$("clear-access").onclick=clearAccess;$("fit-access").onclick=fitAccess;
  for(const id of ["access-mode","access-hours"])$(id).onchange=clearAccess;
  function accessMetadata(){return {origin:accessOrigin.name,origin_ref:R.endpointRef(accessOrigin),mode:accessResult.mode,budget_h:accessResult.hours,atlas_version:R.VERSION,dataset_version:dataVersion,dataset_sha256:D.meta.sha256,dem_sha256:T?.meta?.sha256??null,warning:"Modelled minimum moving time along reconstructed roads; excludes off-network movement, resting and overnight stops."};}
  $("export-access").onclick=()=>{if(!accessResult)return;const meta=accessMetadata(),features=accessResult.bands.map(seg=>({type:"Feature",geometry:{type:"LineString",coordinates:[R.edgeCoord(graph,seg.edgeIndex,seg.fromFraction),R.edgeCoord(graph,seg.edgeIndex,seg.toFraction)]},properties:{...meta,edge_index:seg.edgeIndex,from_fraction:seg.fromFraction,to_fraction:seg.toFraction,band_start_h:seg.band*accessResult.hours/4,band_end_h:(seg.band+1)*accessResult.hours/4,length_m:seg.distanceM}}));downloadFile(JSON.stringify({type:"FeatureCollection",properties:meta,features}),"application/geo+json","ViaePalaestinae-accessible-roads.geojson");};
  $("export-access-topos").onclick=()=>{if(!accessResult)return;const rows=[["origin","origin_ref","mode","budget_h","toparchy","record_id","moving_time_h",...versionFields],...accessTopos.map(({f,h})=>[accessOrigin.name,R.endpointRef(accessOrigin),accessResult.mode,accessResult.hours,nameOf(f),f.properties.fid,h.toFixed(6),...versionValues()])];downloadFile(csvRows(rows),"text/csv;charset=utf-8","ViaePalaestinae-accessible-toparchies.csv");};
  function scenario(kind){
    const base={kind,dataHash:D.meta.sha256+"."+contextHash,demHash:T?.meta?.sha256};
    if(kind==="access")return accessResult&&{...base,stops:[accessOrigin],mode:accessResult.mode,hours:accessResult.hours};
    return route&&{...base,stops:resultEndpoints.stops,mode:$("travel-mode").value,objective:route.metric,day:Number($("hours-per-day").value),radius:Number($("site-radius").value),dating:$("route-site-dating").value,alternatives:$("show-alternatives").checked,highlights:$("highlight-route-sites").checked};
  }
  function openShare(kind){
    const state=scenario(kind);if(!state)return;const url=new URL(location.href),args=new URLSearchParams(R.encode(state).slice(1));args.set("theme",$(kind==="access"?"access-theme":"route-theme").value);if(kind==="access"){args.set("period",$("access-date").value);args.set("offset",$("access-offset").value);args.set("mark",$("mark-access").checked?"1":"0");}url.hash=args.toString();$(kind+"-link").value=url.href;$("share-"+kind+"-panel").hidden=false;$("share-"+kind+"-status").textContent=location.protocol==="file:"?"Local preview link; the same atlas files must be hosted before others can open it.":"The URL records the ordered stops, settings and input fingerprints.";
  }
  function updateShareIfOpen(kind){if(!$("share-"+kind+"-panel").hidden)openShare(kind);}
  async function copyValue(input,status){try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(input.value);else{input.focus();input.select();if(!document.execCommand("copy"))throw Error("Copy failed");}status.textContent="Copied.";return;}catch(e){input.focus();input.select();status.textContent="Select and copy the text manually.";}}
  for(const kind of ["journey","access"]){$("share-"+kind).onclick=()=>openShare(kind);$("copy-"+kind+"-link").onclick=()=>copyValue($(kind+"-link"),$("share-"+kind+"-status"));}
  function resolveRef(v){const [kind,id,frac]=v.split(":");if(kind==="t"&&topById.has(id))return endpointForTopo(topById.get(id));if(kind==="s"&&siteById.has(id))return endpointForSite(siteById.get(id));if(kind==="e"){
      const edge=Number(id),t=Number(frac);if(!Number.isInteger(edge)||edge<0||edge>=graph.edges.length||!Number.isFinite(t)||t<0||t>1)throw Error("Invalid network position in link.");
      const [a,b]=graph.edges[edge],u=mercNodes[a],w=mercNodes[b],p=crs.unproject(L.point(u.x+(w.x-u.x)*t,u.y+(w.y-u.y)*t)),coord=[p.lng,p.lat];
      return {name:"Map point ("+coord[1].toFixed(4)+", "+coord[0].toFixed(4)+")",coord,edge,t};
    }throw Error("Unknown place in shared link.");}
  function restoreShared(){
    let state;try{state=R.decode(location.hash,D.meta.sha256+"."+contextHash,T?.meta?.sha256);if(!state)return false;
      const stops=state.refs.map(resolveRef),args=new URLSearchParams(location.hash.slice(1));
      function restoreFilter(id,key,fallback){const value=args.get(key)??fallback;if(!Array.from($(id).options).some(o=>o.value===value))throw Error("Invalid site filter");$(id).value=value;}
      restoreFilter(state.kind==="access"?"access-theme":"route-theme","theme","all");
      if(state.kind==="access"){restoreFilter("access-date","period","early");restoreFilter("access-offset","offset","500");$("mark-access").checked=args.get("mark")!=="0";}
      if(state.kind==="access"){switchTab("access");chooseEndpoint("access",stops[0],false);$("access-mode").value=state.mode;$("access-hours").value=state.hours;calculateAccess();}
      else{if(!availableObjectives.includes(state.objective))throw Error("This objective is unavailable.");switchTab("journey");waypoints=stops.slice(1,-1);renderWaypoints();chooseEndpoint("start",stops[0],false);chooseEndpoint("end",stops.at(-1),false);$("travel-mode").value=state.mode;$("optimisation").value=state.objective;$("hours-per-day").value=String(state.day);$("site-radius").value=String(state.radius);$("route-site-dating").value=state.dating;$("show-alternatives").checked=state.alternatives;$("highlight-route-sites").checked=state.highlights;calculate(true);}
    }catch(e){switchTab("journey");removeResult();$("route-status").textContent=e.message;}
    return true;
  }
  $("dataset-fingerprint").textContent=D.meta.sha256;$("dem-fingerprint").textContent=T?.meta?.sha256||"Unavailable";
  $("citation-text").value="Sobczyński, D. (2026). Viae Palaestinae: Pre-Roman Road Atlas of the Kingdom of Herod the Great (v"+R.VERSION+"; "+dataVersion+"). Research prototype based on the TRAMP project, NCN grant 2020/38/E/HS3/00031 (https://projekty.ncn.gov.pl/en/?projekt_id=491106). Confirm author and dataset credits before publication."+(location.protocol==="http:"||location.protocol==="https:"?" "+location.origin+location.pathname:"");
  $("copy-citation").onclick=()=>copyValue($("citation-text"),$("citation-status"));

  overview();syncSites();waterLabels();
  chooseEndpoint("start",endpointForTopo(topByName.get("Jerusalem")),false);
  chooseEndpoint("end",endpointForTopo(topByName.get("Jericho")),false);
  chooseEndpoint("access",endpointForTopo(topByName.get("Jerusalem")),false);
  renderWaypoints();if(!restoreShared())calculate(false);displayResults();
  window.addEventListener("hashchange",restoreShared);
  updateSiteSymbols();refreshLabels();
  window.addEventListener("resize",()=>{map.invalidateSize();refreshLabels();profileChart.draw();});
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{map.invalidateSize({pan:false});refreshLabels();}).observe($("map"));
  window.ATLAS_READY=true;
})();
