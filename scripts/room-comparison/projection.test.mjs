import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera,cropToPanorama,panoramaToCrop,extract,panoramaWindows,reproject,quadTransform} from './projection.mjs';
const spec={yaw:0,pitch:0,roll:0,horizontalFov:Math.PI/2,width:8,height:4};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('independent cardinal rays, rectangular vertical field and roll convention',()=>{
 const c=camera(spec);const center=cropToPanorama(.5,.5,c);near(center[0],.5);near(center[1],.5);
 near(cropToPanorama(1,.5,c)[0],.625);near(cropToPanorama(.5,0,c)[1],.5-Math.atan(.5)/Math.PI);
 near(cropToPanorama(.5,.5,camera({...spec,yaw:Math.PI/2}))[0],.75);
 near(cropToPanorama(.5,.5,camera({...spec,pitch:Math.PI/4}))[1],.25);
 const rolled=cropToPanorama(1,.5,camera({...spec,roll:Math.PI/2}));near(rolled[0],.5);near(rolled[1],.25);
 assert.equal(panoramaToCrop(0,.5,c),null);
});
test('inverse and conservative windows contain every viewport sample at seam, poles, roll and rectangular aspects',()=>{
 for(const yaw of [0,Math.PI,-Math.PI+.01])for(const pitch of [0,1.45,-1.45])for(const roll of [0,.8]){
  const c=camera({...spec,yaw,pitch,roll,width:32,height:24}),windows=panoramaWindows(c,600,300);
  for(let y=0;y<25;y++)for(let x=0;x<33;x++){
   const uv=cropToPanorama(x/32,y/24,c),xy=panoramaToCrop(...uv,c);near(xy[0],x/32);near(xy[1],y/24);
   const px=Math.floor(uv[0]*600),py=Math.min(299,Math.floor(uv[1]*300));assert.ok(windows.some(([a,b,d,e])=>px>=a&&px<d&&py>=b&&py<e));
  }
 }
});
test('longitude wraps, latitude clamps and compositing changes only approved pixels',()=>{
 const w=48,h=24,source=Buffer.alloc(w*h*3,30),patch=Buffer.alloc(8*4*3,210),c=camera({...spec,yaw:Math.PI-.1});
 const out=reproject(source,w,h,patch,8,4,c,[[.2,.2],[.8,.2],[.8,.8],[.2,.8]]);
 assert.ok(out.changed>0);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const xy=panoramaToCrop((x+.5)/w,(y+.5)/h,c),allowed=xy&&xy[0]>.2&&xy[0]<.8&&xy[1]>.2&&xy[1]<.8;
  if(!allowed)assert.equal(out.data[(y*w+x)*3],30);
 }
 assert.ok(extract(source,w,h,c).every(v=>v===30));
});
test('planar reference fits all four independently specified corners',()=>{
 const q=[[.2,.15],[.8,.2],[.7,.85],[.1,.7]],map=quadTransform(q);
 q.forEach((p,i)=>{const result=map(...p);near(result[0],[0,1,1,0][i]);near(result[1],[0,0,1,1][i]);});
 assert.throws(()=>quadTransform([[0,0],[0,0],[0,0],[0,0]]));
});
