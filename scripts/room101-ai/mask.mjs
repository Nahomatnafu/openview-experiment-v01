import { inPolygon, validatePolygon } from './geometry.mjs';
export const MASK_SIZE = 512;
export function validateMask(spec) {
  if (!spec || !Array.isArray(spec.polygon) || !Array.isArray(spec.strokes) || spec.strokes.length > 300) throw Error('Invalid painted selection.');
  if (spec.polygon.length) validatePolygon(spec.polygon);
  let count = 0;
  for (const stroke of spec.strokes) {
    if (!['paint', 'erase'].includes(stroke.mode) || !Number.isFinite(stroke.radius) || stroke.radius < .002 || stroke.radius > .2 || !Array.isArray(stroke.points) || !stroke.points.length) throw Error('Invalid brush stroke.');
    count += stroke.points.length;
    if (count > 10000 || stroke.points.some(p => !Array.isArray(p) || p.length !== 2 || p.some(v => !Number.isFinite(v) || v < 0 || v > 1))) throw Error('Selection too complex or invalid. Undo or clear some strokes.');
  }
  if (!Number.isFinite(spec.feather) || spec.feather < 0 || spec.feather > 32) throw Error('Edge softness must be between 0 and 32 pixels.');
  return spec;
}
export function rasterizeMask(spec, size = MASK_SIZE) {
  validateMask(spec);
  const data = new Uint8Array(size * size);
  if (spec.polygon.length) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (inPolygon((x+.5)/size,(y+.5)/size,spec.polygon)) data[y*size+x]=255;
  function dab(x,y,r,value) {
    for(let iy=Math.max(0,Math.floor(y-r));iy<Math.min(size,Math.ceil(y+r));iy++) for(let ix=Math.max(0,Math.floor(x-r));ix<Math.min(size,Math.ceil(x+r));ix++) if((ix+.5-x)**2+(iy+.5-y)**2<=r*r) data[iy*size+ix]=value;
  }
  for(const stroke of spec.strokes) {
    const radius=stroke.radius*size,value=stroke.mode==='erase'?0:255;
    let prev=stroke.points[0]; dab(prev[0]*size,prev[1]*size,radius,value);
    for(const p of stroke.points.slice(1)) {
      const n=Math.max(1,Math.ceil(Math.hypot(p[0]-prev[0],p[1]-prev[1])*size/Math.max(1,radius*.4)));
      for(let i=1;i<=n;i++) dab((prev[0]+(p[0]-prev[0])*i/n)*size,(prev[1]+(p[1]-prev[1])*i/n)*size,radius,value);
      prev=p;
    }
  }
  return data;
}
// Inward distance feather: protected pixels remain exactly zero, including erased holes.
export function featherMask(binary, size, pixels) {
  if(!pixels) return Uint8Array.from(binary);
  const d=new Float32Array(binary.length), diagonal=Math.SQRT2;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) d[y*size+x]=binary[y*size+x]?Math.min(x+1,y+1,size-x,size-y,1e6):0;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) { const i=y*size+x; if(x) d[i]=Math.min(d[i],d[i-1]+1); if(y) d[i]=Math.min(d[i],d[i-size]+1); if(x&&y) d[i]=Math.min(d[i],d[i-size-1]+diagonal); if(x<size-1&&y)d[i]=Math.min(d[i],d[i-size+1]+diagonal); }
  for(let y=size-1;y>=0;y--) for(let x=size-1;x>=0;x--) { const i=y*size+x; if(x<size-1)d[i]=Math.min(d[i],d[i+1]+1); if(y<size-1)d[i]=Math.min(d[i],d[i+size]+1); if(x<size-1&&y<size-1)d[i]=Math.min(d[i],d[i+size+1]+diagonal); if(x&&y<size-1)d[i]=Math.min(d[i],d[i+size-1]+diagonal); }
  return Uint8Array.from(d,v=>{const t=Math.min(1,Math.max(0,(v-.5)/pixels));return Math.round(255*t*t*(3-2*t));});
}
export function buildMask(spec, size=MASK_SIZE) {
  const binary=rasterizeMask(spec,size),selected=binary.reduce((n,v)=>n+(v>0),0);
  if(selected<size*size*.0001||selected>size*size*.85)throw Error('Paint an area covering less than 85% of each view.');
  // A crop-edge selection cannot contain a complete replacement and its blend border.
  if(binary.some((v,i)=>v && (i%size<2 || i%size>=size-2 || i<size*2 || i>=size*(size-2)))) throw Error('Selection reaches the crop edge. Erase a little at its border or choose a wider object region.');
  return {binary,alpha:featherMask(binary,size,spec.feather*size/1024),size,selected};
}
export function maskWeight(mask,x,y) {
  const size=mask.size,ix=Math.min(size-1,Math.max(0,Math.floor(x*size))),iy=Math.min(size-1,Math.max(0,Math.floor(y*size)));
  if(!mask.binary[iy*size+ix])return 0;
  const fx=Math.max(0,Math.min(size-1,x*size-.5)),fy=Math.max(0,Math.min(size-1,y*size-.5)),a=Math.floor(fx),b=Math.floor(fy),dx=fx-a,dy=fy-b;
  const at=(px,py)=>mask.alpha[Math.min(size-1,py)*size+Math.min(size-1,px)]/255;
  return at(a,b)*(1-dx)*(1-dy)+at(a+1,b)*dx*(1-dy)+at(a,b+1)*(1-dx)*dy+at(a+1,b+1)*dx*dy;
}
