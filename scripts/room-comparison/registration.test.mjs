import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backgroundDifference} from './registration.mjs';
test('background registration ignores a replaced object but detects a reversed camera background',()=>{
 const width=32,height=32,target=Uint8Array.from({length:width*height*3},(_,i)=>Math.floor((i/3)%width)*8);
 const selected=(x,y)=>x>.3&&x<.7&&y>.3&&y<.7;
 const edited=target.slice();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(selected((x+.5)/width,(y+.5)/height))edited.fill(255,(y*width+x)*3,(y*width+x)*3+3);
 assert.equal(backgroundDifference(target,edited,width,height,selected).meanAbsoluteError,0);
 const reversed=Uint8Array.from(target,n=>255-n);
 assert.ok(backgroundDifference(target,reversed,width,height,selected).meanAbsoluteError>100);
 assert.throws(()=>backgroundDifference(target,edited,width,height,()=>true),/Too little/);
});
