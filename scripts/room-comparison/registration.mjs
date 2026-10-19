// A conservative screen for gross reframing, not a camera-pose estimator.
// Compare unchanged background pixels before projecting an AI crop back.
export function backgroundDifference(target,candidate,width,height,isSelected){
 if(target.length!==width*height*3||candidate.length!==target.length||width<1||height<1)throw Error('Invalid registration buffers');
 let total=0,count=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  if(isSelected((x+.5)/width,(y+.5)/height))continue;
  const i=(y*width+x)*3;for(let k=0;k<3;k++){total+=Math.abs(target[i+k]-candidate[i+k]);count++;}
 }
 if(count<target.length*.1)throw Error('Too little protected background to inspect alignment');
 return {meanAbsoluteError:total/count,samples:count/3};
}
