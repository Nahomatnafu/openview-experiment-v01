import { rasterizeMask, featherMask, MASK_SIZE } from './mask.mjs';
export function createMaskEditor(side, onChange, isBusy) {
  const $=id=>document.getElementById(id),canvas=$(side),ctx=canvas.getContext('2d'),overlay=document.createElement('canvas');
  overlay.width=overlay.height=MASK_SIZE;
  let image,proposal=[],spec={polygon:[],strokes:[],feather:12},mode='paint',history=[],stroke=null,drag=-1;
  function checkpoint(){history.push(structuredClone(spec));if(history.length>30)history.shift();}
  function changed(){onChange();draw();}
  function draw(){
    ctx.clearRect(0,0,1024,1024);if(!image)return;ctx.drawImage(image,0,0,1024,1024);
    // In-progress polygons are not yet valid masks.
    const validSpec={...spec,polygon:spec.polygon.length>=3?spec.polygon:[]};
    const binary=rasterizeMask(validSpec),alpha=featherMask(binary,MASK_SIZE,spec.feather/2),pixels=new ImageData(MASK_SIZE,MASK_SIZE);
    for(let i=0;i<alpha.length;i++){pixels.data[i*4]=255;pixels.data[i*4+1]=32;pixels.data[i*4+2]=50;pixels.data[i*4+3]=Math.round(alpha[i]*.38);}
    overlay.getContext('2d').putImageData(pixels,0,0);ctx.drawImage(overlay,0,0,1024,1024);
    if(mode==='outline'||mode==='points'){
      ctx.beginPath();spec.polygon.forEach(([x,y],i)=>i?ctx.lineTo(x*1024,y*1024):ctx.moveTo(x*1024,y*1024));if(mode==='points')ctx.closePath();ctx.strokeStyle='#ff2340';ctx.lineWidth=3;ctx.stroke();
      for(const [x,y] of spec.polygon){ctx.beginPath();ctx.arc(x*1024,y*1024,7,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.stroke();}
    }
    const count=binary.reduce((n,v)=>n+(v>0),0);
    $('mask-note-'+side).textContent=Math.round(count/binary.length*100)+'% selected · red area may change';
  }
  function setMode(next){mode=next;for(const key of ['paint','erase','points'])$(key+'-'+side).setAttribute('aria-pressed',String(key===mode));$('draw-'+side).textContent=mode==='outline'?'Finish outline':'Draw outline';canvas.setAttribute('aria-label',side+' selection canvas, '+mode+' tool');}
  const point=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
  canvas.onpointerdown=e=>{
    if(!image||isBusy())return;e.preventDefault();const p=point(e);checkpoint();
    if(mode==='paint'||mode==='erase'){
      if(spec.strokes.length>=300)return;
      stroke={mode,radius:Number($('size-'+side).value)/2048,points:[p]};spec.strokes.push(stroke);
    }else if(mode==='outline'){if(spec.polygon.length<80)spec.polygon.push(p);}
    else drag=spec.polygon.findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<.04);
    canvas.setPointerCapture(e.pointerId);changed();
  };
  canvas.onpointermove=e=>{
    if(isBusy()||(!stroke&&drag<0))return;const p=point(e);
    if(stroke){const last=stroke.points.at(-1);if(Math.hypot(last[0]-p[0],last[1]-p[1])<.002)return; if(stroke.points.length<1500)stroke.points.push(p);}
    else spec.polygon[drag]=p;changed();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{stroke=null;drag=-1;};
  for(const key of ['paint','erase','points'])$(key+'-'+side).onclick=()=>{if(isBusy())return;setMode(key);draw();};
  $('draw-'+side).onclick=()=>{if(!image||isBusy())return;if(mode==='outline'){setMode('points');}else{checkpoint();spec.polygon=[];spec.strokes=[];setMode('outline');}changed();};
  $('undo-'+side).onclick=()=>{if(isBusy()||!history.length)return;spec=history.pop();stroke=null;setMode('paint');changed();};
  $('reset-'+side).onclick=()=>{if(!image||isBusy())return;checkpoint();spec.polygon=structuredClone(proposal);spec.strokes=[];setMode('paint');changed();};
  $('clear-'+side).onclick=()=>{if(!image||isBusy())return;checkpoint();spec.polygon=[];spec.strokes=[];setMode('paint');changed();};
  canvas.onkeydown=e=>{
    if(!image||isBusy())return;
    if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();$('undo-'+side).click();}
    if(mode==='points'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&spec.polygon.length){e.preventDefault();checkpoint();const p=spec.polygon[0],axis=['ArrowLeft','ArrowRight'].includes(e.key)?0:1;p[axis]=Math.max(0,Math.min(1,p[axis]+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)*(e.shiftKey?.01:.002)));changed();}
  };
  return {
    async load(view){image=new Image();image.src=view.crop;await image.decode();proposal=structuredClone(view.polygon);spec={polygon:structuredClone(proposal),strokes:[],feather:Number($('feather').value)};history=[];stroke=null;setMode('paint');draw();},
    getSpec(){return structuredClone(spec);},
    ready(){return mode!=='outline'&&(spec.polygon.length>=3||spec.strokes.some(s=>s.mode==='paint'));},
    softness(value){spec.feather=value;changed();}
  };
}
