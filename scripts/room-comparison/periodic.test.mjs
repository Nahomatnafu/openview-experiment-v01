import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollLongitude,duplicateHorizontal,repeatedCopyDifference} from './periodic.mjs';
const rgb=Buffer.from(Array.from({length:8*4*3},(_,i)=>i));
test('integer longitude roll and inverse preserve every source pixel without resizing',()=>{
 for(const shift of [-17,-4,0,1,4,20])assert.deepEqual(rollLongitude(rollLongitude(rgb,8,4,shift),8,4,-shift),rgb);
 const shifted=rollLongitude(rgb,8,4,4);assert.deepEqual(shifted.subarray(3*3,5*3),Buffer.concat([rgb.subarray(7*3,8*3),rgb.subarray(0,3)]));
});
test('4:1 duplicate supplies two identical 360-degree copies and detects an inconsistent edit',()=>{
 const repeat=duplicateHorizontal(rgb,8,4);assert.equal(repeat.length,rgb.length*2);assert.equal(repeatedCopyDifference(repeat,8,4).mismatchedPixels,0);
 repeat[0]++;assert.equal(repeatedCopyDifference(repeat,8,4).mismatchedPixels,1);
});
test('reject partial pixel buffers and subpixel shifts',()=>{
 assert.throws(()=>duplicateHorizontal(Buffer.alloc(4),8,4));assert.throws(()=>rollLongitude(rgb,8,4,.5));
});
