const state=await fetch('/state').then(r=>{if(!r.ok)throw Error('Comparison is not ready');return r.json();});
const sides=['Right','Left'],models=['original','openai','gemini','deterministic'];
const labels={original:'Original',openai:'OpenAI',gemini:'Gemini',deterministic:'Geometry proof'};
let side='Right',model='original',loaded=false,pending;
const scenes=Object.fromEntries(sides.flatMap(s=>models.filter(m=>state.available[s].includes(m)).map(m=>[m+'-'+s,{type:'equirectangular',panorama:'/assets/'+m+'-'+s+'-viewer.jpg',yaw:state.cameras[s].yaw*180/Math.PI,pitch:state.cameras[s].pitch*180/Math.PI,hfov:45}])));
const viewer=window.pannellum.viewer('panorama',{default:{firstScene:'original-Right',autoLoad:true,showControls:false,minHfov:20,maxHfov:105,sceneFadeDuration:0},scenes});
const error=document.querySelector('#error');
function showError(message){error.textContent=message;error.style.display='block';}
function navigate(nextSide,nextModel){
 if(!state.available[nextSide].includes(nextModel))nextModel='original';
 if(!loaded){pending=[nextSide,nextModel];return;}
 const sameSide=nextSide===side,pose=sameSide?[viewer.getPitch(),viewer.getYaw(),viewer.getHfov()]:[state.cameras[nextSide].pitch*180/Math.PI,state.cameras[nextSide].yaw*180/Math.PI,45];
 side=nextSide;model=nextModel;loaded=false;document.querySelector('#panorama').dataset.loaded='false';viewer.stopMovement();viewer.loadScene(model+'-'+side,...pose);render();
}
function render(){
 document.querySelectorAll('[data-side]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.side===side)));
 document.querySelectorAll('[data-model]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.model===model));b.disabled=!state.available[side].includes(b.dataset.model);});
 document.querySelector('#view-label').textContent=labels[model]+' · '+side+' viewpoint';
 const crops=document.querySelector('#crops');crops.replaceChildren();
 for(const name of ['original','openai','gemini']){
  const card=document.createElement('article'),heading=document.createElement('h3');heading.textContent=labels[name];card.append(heading);
  const info=document.createElement('p');info.className='muted';info.textContent=name==='original'?'Captured room':state.labels[name];card.append(info);
  if(state.available[side].includes(name)){
   const image=document.createElement('img');image.src='/assets/'+name+'-'+side+'-review.png';image.alt=labels[name]+' final artwork crop, '+side+' viewpoint';card.append(image);
   const link=document.createElement('a');link.href='/assets/'+name+'-'+side+'-viewer.jpg';link.download='Room101_'+side+'_'+labels[name]+'.jpg';link.textContent='Download 2:1 JPG';card.append(link);
  }else{const p=document.createElement('p');p.textContent='No completed image for this viewpoint';card.append(p);}
  crops.append(card);
 }
}
function recordCamera(){const element=document.querySelector('#panorama');element.dataset.camera=JSON.stringify({pitch:viewer.getPitch(),yaw:viewer.getYaw(),hfov:viewer.getHfov()});}
viewer.on('load',()=>{loaded=true;document.querySelector('#panorama').dataset.loaded='true';recordCamera();error.style.display='none';if(pending){const next=pending;pending=undefined;setTimeout(()=>navigate(...next),0);}});
viewer.on('animatefinished',recordCamera);
viewer.on('error',()=>showError('This comparison image could not load. Choose another version or reload.'));
new ResizeObserver(()=>viewer.resize()).observe(document.querySelector('#panorama'));
document.querySelectorAll('[data-side]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.side,model)));
document.querySelectorAll('[data-model]').forEach(b=>b.addEventListener('click',()=>navigate(side,b.dataset.model)));
document.querySelector('#focus').addEventListener('click',()=>{if(loaded)viewer.lookAt(state.cameras[side].pitch*180/Math.PI,state.cameras[side].yaw*180/Math.PI,35,300);});
document.querySelector('#zoom-in').addEventListener('click',()=>viewer.setHfov(Math.max(20,viewer.getHfov()-10),200));
document.querySelector('#zoom-out').addEventListener('click',()=>viewer.setHfov(Math.min(105,viewer.getHfov()+10),200));
document.querySelector('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('#stage').requestFullscreen();}catch{showError('Full screen is unavailable in this browser.');}});
document.addEventListener('fullscreenchange',()=>{document.querySelector('#fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';document.querySelector('#stage').dataset.fullscreen=String(!!document.fullscreenElement);});
document.querySelector('#budget').textContent='Confirmed cost $'+state.spent.toFixed(3)+' · Additional unknown charges reserved $'+state.held.toFixed(2)+' · $5 total cap';
document.querySelector('#quality').textContent=state.quality;
render();
