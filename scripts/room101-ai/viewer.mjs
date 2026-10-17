// Pannellum and its scene lifecycle stay inside this adapter.
export function createTour(element,onError,options={}){
 let viewer,scene,side,links,ready=false,pending=null;
 const scenes=new Set();
 const host=document.getElementById(element);
 const defaultFov=()=>Math.max(40,Math.min(80,2*Math.atan(Math.tan(40*Math.PI/180)*(host.clientWidth/host.clientHeight||1.4))*180/Math.PI));
 const loading=document.createElement('span');loading.className='tour-loading';loading.textContent='Loading view…';host.parentElement.append(loading);
 function hotspot(){
  if(!viewer||!ready||!links)return;
  try{viewer.removeHotSpot('connection',scene);}catch{/* A new scene has no marker yet. */}
  const l=links[side];if(!l)return;
  viewer.addHotSpot({id:'connection',yaw:l.yaw,pitch:l.pitch,cssClass:'loci-anchor',createTooltipFunc:anchor=>{
   const button=document.createElement('button');button.className='loci-marker '+l.style;button.setAttribute('aria-label','Walk to '+(side==='Right'?'Left':'Right')+' position');
   const ring=document.createElement('span');ring.className='loci-ring';button.append(ring);
   for(const event of ['mousedown','pointerdown','touchstart','dblclick'])button.addEventListener(event,e=>e.stopPropagation());
   button.onclick=()=>document.getElementById('walk').click();anchor.append(button);
  }},scene);
 }
 function flush(){
  if(!pending||(!ready&&viewer))return;
  const request=pending;pending=null;links=request.connections;side=request.side;
  const camera=viewer?{yaw:viewer.getYaw(),pitch:viewer.getPitch(),hfov:viewer.getHfov()}:null;
  if(viewer&&scene===request.id){hotspot();return;}
  scene=request.id;ready=false;loading.hidden=false;
  if(!viewer){
   viewer=window.pannellum.viewer(element,{default:{firstScene:scene,autoLoad:true,sceneFadeDuration:0,minHfov:40,maxHfov:100,showFullscreenCtrl:options.fullscreenControl!==false},scenes:{[scene]:{type:'equirectangular',panorama:request.url,yaw:side==='Right'?-60:-40,pitch:-8,hfov:defaultFov()}}});
   scenes.add(scene);
   viewer.on('load',()=>{setTimeout(()=>{ready=true;loading.hidden=true;hotspot();flush();},0);});
   viewer.on('error',()=>{setTimeout(()=>{ready=true;loading.hidden=true;onError();flush();},0);});
   new ResizeObserver(()=>viewer.resize()).observe(host);
  }else{
   if(!scenes.has(scene)){viewer.addScene(scene,{type:'equirectangular',panorama:request.url});scenes.add(scene);}
   viewer.loadScene(scene,request.preserve?camera.pitch:-8,request.preserve?camera.yaw:side==='Right'?-60:-40,request.preserve?camera.hfov:defaultFov());
  }
 }
 return {
  load(id,url,nextSide,connections,preserve=false){pending={id,url,side:nextSide,connections,preserve};flush();},
  camera(){if(!viewer||!ready)throw Error('Wait for the panorama to load.');return {yaw:((viewer.getYaw()+180)%360+360)%360-180,pitch:viewer.getPitch()};}
 };
}
