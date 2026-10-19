// Lossless pixel rearrangements for periodic equirectangular editing context.
function validate(rgb,width,height) {
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<2||height<1||rgb.length!==width*height*3)throw Error('Expected packed RGB image');
}
export function rollLongitude(rgb,width,height,shiftPixels) {
  validate(rgb,width,height);if(!Number.isInteger(shiftPixels))throw Error('Integer pixel shift required');
  const shift=((shiftPixels%width)+width)%width,out=Buffer.alloc(rgb.length);
  for(let y=0;y<height;y++){
    const row=y*width*3,cut=(width-shift)*3;
    rgb.copy(out,row+shift*3,row,row+cut);rgb.copy(out,row,row+cut,row+width*3);
  }
  return out;
}
export function duplicateHorizontal(rgb,width,height) {
  validate(rgb,width,height);const out=Buffer.alloc(rgb.length*2);
  for(let y=0;y<height;y++){const row=rgb.subarray(y*width*3,(y+1)*width*3);row.copy(out,y*width*6);row.copy(out,y*width*6+width*3);}
  return out;
}
export function repeatedCopyDifference(rgb,originalWidth,height) {
  validate(rgb,originalWidth*2,height);let mismatch=0,difference=0;
  for(let y=0;y<height;y++)for(let x=0;x<originalWidth;x++){
    const a=(y*originalWidth*2+x)*3,b=a+originalWidth*3;let changed=false;
    for(let k=0;k<3;k++){const d=Math.abs(rgb[a+k]-rgb[b+k]);difference+=d;changed ||= d>0;}mismatch+=Number(changed);
  }
  return {mismatchedPixels:mismatch,totalPixels:originalWidth*height,meanAbsoluteChannelDifference:difference/(originalWidth*height*3)};
}
