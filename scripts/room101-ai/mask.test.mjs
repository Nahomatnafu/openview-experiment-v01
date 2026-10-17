import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMask, maskWeight, rasterizeMask } from './mask.mjs';
import { composite, cameraForBox, uvToCrop } from './geometry.mjs';
const base=()=>({polygon:[[.2,.2],[.8,.2],[.8,.8],[.2,.8]],strokes:[],feather:20});
test('feather blends inward and protects both exterior and erased foreground',()=>{
 const spec=base();spec.strokes=[{mode:'erase',radius:.1,points:[[.5,.5]]}];const m=buildMask(spec,128);
 assert.equal(maskWeight(m,.5,.5),0);assert.equal(maskWeight(m,.1,.5),0);
 assert.ok(maskWeight(m,.21,.5)>0&&maskWeight(m,.21,.5)<1);assert.equal(maskWeight(m,.35,.35),1);
 const w=240,h=120,source=Buffer.alloc(w*h*3,50),patch=Buffer.alloc(32*32*3,200),cam=cameraForBox([.35,.3,.55,.7]);
 const result=composite(source,w,h,patch,32,32,cam,null,(x,y)=>maskWeight(m,x,y));let soft=0,protectedCount=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const xy=uvToCrop((x+.5)/w,(y+.5)/h,cam),i=(y*w+x)*3;const allowed=xy&&xy.every(v=>v>=0&&v<1)&&maskWeight(m,...xy)>0;if(!allowed){assert.equal(result.data[i],50);protectedCount++;}else if(result.data[i]>50&&result.data[i]<200)soft++;}
 assert.ok(soft>0);assert.ok(protectedCount>w*h*.8);assert.ok(source.every(v=>v===50));
});
test('brush interpolates continuous strokes and erase follows paint order',()=>{
 const spec={polygon:[],feather:0,strokes:[{mode:'paint',radius:.05,points:[[.2,.5],[.8,.5]]},{mode:'erase',radius:.08,points:[[.5,.5]]}]};const m=buildMask(spec,128);
 assert.equal(maskWeight(m,.35,.5),1);assert.equal(maskWeight(m,.5,.5),0);assert.equal(maskWeight(m,.65,.5),1);assert.equal(maskWeight(m,.5,.7),0);
});
test('rejects empty, unbounded, malicious and crop-clipped masks before generation',()=>{
 for(const spec of [{...base(),polygon:[]},{...base(),feather:NaN},{...base(),strokes:[{mode:'paint',radius:9,points:[[.5,.5]]}]},{...base(),strokes:[{mode:'paint',radius:.1,points:[[Infinity,.5]]}]},{...base(),strokes:[{mode:'paint',radius:.1,points:[[0,.5]]}]}])assert.throws(()=>buildMask(spec));
});
test('zero feather keeps a hard interior for exact repaint control',()=>{const spec=base();spec.feather=0;const m=buildMask(spec,64);assert.deepEqual(m.alpha,rasterizeMask(spec,64));});
