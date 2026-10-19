const furniture=location.pathname.startsWith('/furniture'),base=furniture?'/furniture':'';
const state=await fetch(base+'/state').then(r=>{if(!r.ok)throw Error('Comparison is not ready');return r.json();});
const asset=name=>base+'/assets/'+name;
const initialHfov=state.focusHfov??45;
document.querySelector('#comparison-title').textContent=state.title??'Room 101 · One artwork, two viewpoints';
document.querySelector('#focus').textContent=furniture?'Focus on furniture':'Focus on artwork';
document.querySelector('#crop-title').textContent=furniture?'Compare the table and chairs':'Inspect the artwork';
document.querySelector('#crop-description').textContent=furniture?'Same furniture brief, two camera positions. Inspect chair count, oak table shape, legs, shadows and whether the designs match across viewpoints.':'These crops come from the final composited panoramas. Compare the frame edges, reflections and the artwork design between viewpoints.';
document.querySelector('.periodic').hidden=furniture;
document.querySelector('[data-model="deterministic"]').hidden=furniture;
const sides=['Right','Left'],models=['original','openai','gemini','deterministic'];
const labels={original:'Original',openai:'OpenAI',gemini:'Gemini',deterministic:'Geometry proof'};
let side='Right',model='original',loaded=false,pending;
const scenes=Object.fromEntries(sides.flatMap(s=>models.filter(m=>state.available[s].includes(m)).map(m=>[m+'-'+s,{type:'equirectangular',panorama:asset(m+'-'+s+'-viewer.jpg'),yaw:state.cameras[s].yaw*180/Math.PI,pitch:state.cameras[s].pitch*180/Math.PI,hfov:initialHfov}])));
const viewer=window.pannellum.viewer('panorama',{default:{firstScene:'original-Right',autoLoad:true,showControls:false,minHfov:20,maxHfov:105,sceneFadeDuration:0},scenes});
const error=document.querySelector('#error');
function showError(message){error.textContent=message;error.style.display='block';}
function navigate(nextSide,nextModel){
 if(!state.available[nextSide].includes(nextModel))nextModel='original';
 if(!loaded){pending=[nextSide,nextModel];return;}
 const sameSide=nextSide===side,pose=sameSide?[viewer.getPitch(),viewer.getYaw(),viewer.getHfov()]:[state.cameras[nextSide].pitch*180/Math.PI,state.cameras[nextSide].yaw*180/Math.PI,initialHfov];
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
   const image=document.createElement('img');image.src=asset(name+'-'+side+'-review.png');image.alt=labels[name]+' final '+(furniture?'furniture':'artwork')+' crop, '+side+' viewpoint';card.append(image);
   const link=document.createElement('a');link.href=asset(name+'-'+side+'-viewer.jpg');link.download='Room101_'+side+'_'+labels[name]+(furniture?'_Furniture':'')+'.jpg';link.textContent='Download 2:1 JPG';card.append(link);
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
document.querySelector('#focus').addEventListener('click',()=>{if(loaded)viewer.lookAt(state.cameras[side].pitch*180/Math.PI,state.cameras[side].yaw*180/Math.PI,furniture?100:35,300);});
document.querySelector('#zoom-in').addEventListener('click',()=>viewer.setHfov(Math.max(20,viewer.getHfov()-10),200));
document.querySelector('#zoom-out').addEventListener('click',()=>viewer.setHfov(Math.min(105,viewer.getHfov()+10),200));
document.querySelector('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('#stage').requestFullscreen();}catch{showError('Full screen is unavailable in this browser.');}});
document.addEventListener('fullscreenchange',()=>{document.querySelector('#fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';document.querySelector('#stage').dataset.fullscreen=String(!!document.fullscreenElement);});
document.querySelector('#budget').textContent='Confirmed cost $'+state.spent.toFixed(3)+' · Additional unknown charges reserved $'+state.held.toFixed(2)+' · $5 total cap';
document.querySelector('#quality').textContent=state.quality;
if(furniture){
 const group=document.querySelector('#paired');group.hidden=false;
 for(const name of ['openai','gemini'])for(const view of sides){
  const card=document.createElement('article'),heading=document.createElement('h3');heading.textContent=labels[name]+' · '+view+' viewpoint';card.append(heading);
  if(state.available[view].includes(name)){
   const img=document.createElement('img');img.src=asset(`${name}-${view}-review.png`);img.alt=`${labels[name]} table and chairs from ${view} viewpoint`;card.append(img);
   const link=document.createElement('a');link.href=asset(`${name}-${view}-master.png`);link.download=`Room101_${view}_${labels[name]}_Furniture_Master.png`;link.textContent='Download full-size lossless master';card.append(link);
  }else{const p=document.createElement('p');p.textContent='Generation not ready';card.append(p);}
  document.querySelector('#paired-crops').append(card);
 }
 const failures=document.querySelector('#first-attempts');failures.hidden=false;
 for(const view of sides){
  const card=document.createElement('article'),heading=document.createElement('h3');heading.textContent='Gemini first attempt · '+view+' request';card.append(heading);
  const img=document.createElement('img');img.src=asset(`gemini-${view}-first-attempt.png`);img.alt='Rejected first Gemini '+view+' request; returned Left camera view';card.append(img);document.querySelector('#failed-crops').append(card);
 }
}
render();
