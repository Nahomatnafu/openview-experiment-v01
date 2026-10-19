// Engine-independent spherical projection. Radians; +Z forward, +Y up.
// Pixel coordinates refer to pixel centres, with horizontal longitude wrapping.
import { sample, inPolygon } from '../room101-ai/geometry.mjs';
const dot = (a,b) => a.reduce((n,v,i)=>n+v*b[i],0);
const wrap = u => ((u%1)+1)%1;
export function camera(spec) {
  const {yaw,pitch,roll=0,horizontalFov,width,height}=spec;
  if (![yaw,pitch,roll,horizontalFov,width,height].every(Number.isFinite) || Math.abs(pitch)>Math.PI/2 || horizontalFov<=0 || horizontalFov>=Math.PI || width<1 || height<1) throw Error('Invalid projection camera');
  const right=[Math.cos(yaw),0,-Math.sin(yaw)];
  const up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
  return {...spec,roll,right:right.map((v,i)=>v*Math.cos(roll)+up[i]*Math.sin(roll)),up:up.map((v,i)=>v*Math.cos(roll)-right[i]*Math.sin(roll)),forward:[Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)],tx:Math.tan(horizontalFov/2),ty:Math.tan(horizontalFov/2)*height/width};
}
export function cropToPanorama(u,v,c) {
  const ray=c.forward.map((n,i)=>n+(2*u-1)*c.tx*c.right[i]+(1-2*v)*c.ty*c.up[i]);
  return [wrap(Math.atan2(ray[0],ray[2])/(2*Math.PI)+.5),.5-Math.atan2(ray[1],Math.hypot(ray[0],ray[2]))/Math.PI];
}
export function panoramaToCrop(u,v,c) {
  const lon=(u-.5)*2*Math.PI,lat=(.5-v)*Math.PI;
  const ray=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)],z=dot(ray,c.forward);
  if(z<=1e-10)return null;
  return [.5+dot(ray,c.right)/(2*z*c.tx),.5-dot(ray,c.up)/(2*z*c.ty)];
}
export function extract(rgb,w,h,c) {
  const out=Buffer.alloc(c.width*c.height*3);
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const color=sample(rgb,w,h,...cropToPanorama((x+.5)/c.width,(y+.5)/c.height,c)),i=(y*c.width+x)*3;
    for(let k=0;k<3;k++)out[i+k]=Math.round(color[k]);
  }
  return out;
}
// Conservative spherical cap bounds. Near a pole, every longitude is included.
export function panoramaWindows(c,w,h) {
  const radius=Math.atan(Math.hypot(c.tx,c.ty)),lat=c.pitch;
  const y0=Math.max(0,Math.floor((.5-Math.min(Math.PI/2,lat+radius)/Math.PI)*h)-2);
  const y1=Math.min(h,Math.ceil((.5-Math.max(-Math.PI/2,lat-radius)/Math.PI)*h)+2);
  if(Math.abs(lat)+radius>=Math.PI/2)return [[0,y0,w,y1]];
  const span=Math.asin(Math.min(1,Math.sin(radius)/Math.cos(lat)))/(2*Math.PI),center=wrap(c.yaw/(2*Math.PI)+.5);
  const start=center-span,end=center+span;
  const ranges=start<0?[[0,end],[start+1,1]]:end>1?[[start,1],[0,end-1]]:[[start,end]];
  return ranges.map(([a,b])=>[Math.max(0,Math.floor(a*w)-2),y0,Math.min(w,Math.ceil(b*w)+2),y1]);
}
export function reproject(original,w,h,patch,pw,ph,c,polygon,weight=()=>1) {
  const out=Buffer.from(original);let changed=0,selected=0;
  for(const [x0,y0,x1,y1] of panoramaWindows(c,w,h))for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const uv=panoramaToCrop((x+.5)/w,(y+.5)/h,c);
    if(!uv || uv.some(n=>n<0||n>=1) || !inPolygon(...uv,polygon))continue;
    const alpha=Math.max(0,Math.min(1,weight(...uv)));if(!alpha)continue;
    selected++;const color=sample(patch,pw,ph,Math.max(.5/pw,Math.min(1-.5/pw,uv[0])),uv[1]),i=(y*w+x)*3;let diff=false;
    for(let k=0;k<3;k++){out[i+k]=Math.round(original[i+k]*(1-alpha)+color[k]*alpha);diff ||= out[i+k]!==original[i+k];}
    changed+=Number(diff);
  }
  return {data:out,changed,selected};
}
// Map a photographed planar quadrilateral back into an authored reference.
export function quadTransform(quad) {
  if(quad.length!==4)throw Error('Four ordered corners required');
  const target=[[0,0],[1,0],[1,1],[0,1]],rows=[];
  quad.forEach(([x,y],i)=>{const [u,v]=target[i];rows.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);});
  for(let i=0;i<8;i++){
    let pivot=i;for(let j=i+1;j<8;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j;
    [rows[i],rows[pivot]]=[rows[pivot],rows[i]];const d=rows[i][i];if(Math.abs(d)<1e-10)throw Error('Degenerate frame');
    for(let k=i;k<=8;k++)rows[i][k]/=d;
    for(let j=0;j<8;j++)if(j!==i){const m=rows[j][i];for(let k=i;k<=8;k++)rows[j][k]-=m*rows[i][k];}
  }
  const a=rows.map(r=>r[8]);
  return (x,y)=>{const d=a[6]*x+a[7]*y+1;return[(a[0]*x+a[1]*y+a[2])/d,(a[3]*x+a[4]*y+a[5])/d];};
}
