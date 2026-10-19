// Owner-authorized local comparison only. Private manifest, photos and ledger
// live outside Git; the original benchmark's aggregate cap remains authoritative.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {camera,extract,reproject,panoramaToCrop} from './projection.mjs';
import {buildMask,maskWeight} from '../room101-ai/mask.mjs';
import {reserveRecovery,dispatch,settle,committed} from './budget.mjs';
import {backgroundDifference} from './registration.mjs';

sharp.cache({memory:16,files:2,items:16});sharp.concurrency(1);
const root=path.resolve(process.argv[2]??'private-fixtures/room-model-comparison');
const dir=path.join(root,'furniture');
const manifest=JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'));
const read=(name,base=dir)=>fs.readFile(path.join(base,name));
const write=async(name,value,base=dir)=>{const p=path.join(base,name),tmp=p+'.tmp';await fs.writeFile(tmp,Buffer.isBuffer(value)||typeof value==='string'?value:JSON.stringify(value,null,2));await fs.rename(tmp,p);};
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=b=>sharp(b,{limitInputPixels:80_000_000}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
const models={openai:{id:'openai/gpt-image-2.5-sunburst',options:{quality:'high'}},gemini:{id:'google/gemini-3.1-flash-image',options:{resolution:'2K',provider:{only:['google-vertex/global'],allow_fallbacks:false}}}};
const sides=['Right','Left'];
async function source(side){const bytes=await fs.readFile(manifest.views[side].source);if(hash(bytes)!==manifest.views[side].sourceHash)throw Error('Original source changed');return raw(bytes);}
function selection(side){return buildMask({polygon:manifest.views[side].polygon,strokes:[],feather:12},1024);}

export function furniturePrompt(hasReference){
 return 'Edit IMAGE 1 only, a perspective photograph of a real conference room. IMAGE 2 is the original room from its other camera position; use it only to understand the SAME physical room. '+
 (hasReference?'IMAGE 3 is your completed edit from that other position: match its EXACT table design, wood finish, chair design and ivory color in this camera view; do not copy its camera angle. ':'')+
 'The LAST image is a red selection guide, not a design reference. Replace the central dark mahogany conference table with a contemporary pale natural oak conference table: the SAME elongated rounded-rectangle/oval footprint, same dimensions, same location and orientation, slim rounded oak top and two matching oak pedestal supports. Replace ONLY the chairs surrounding that table with matching warm ivory upholstered conference chairs: lightly padded horizontally stitched backs and seats, polished aluminum arm supports and five-spoke rolling bases. Keep each chair at its original position, facing the same direction, same scale and same total count; do not move chairs or invent extra chairs. Remove the dark jacket draped on a replaced chair. Preserve the existing small plant and black pot on the table. '+
 'Keep the exact camera pose, lens and image framing. Keep all windows, exterior skyline, wall art, walls, whiteboards, ceiling, carpet, side cabinets, lamps, doors and any separate chair by the window unchanged. Change only the central table/chairs and necessary contact shadows inside the red guide; retain surrounding floor texture. Physically plausible occlusions, perspective, wood grain, window-light reflections and soft contact shadows. The furniture in both views is the SAME set seen from different positions. No rug, text, red marks, collage, decorative additions or reframing. Return ONE full square photograph matching IMAGE 1 framing.';
}

if(process.argv.includes('--prepare')){
 for(const side of sides){
  const s=await source(side),v=manifest.views[side],c=camera(v.camera),mask=selection(side);
  const crop=extract(s.data,s.info.width,s.info.height,c),guide=Buffer.from(crop);
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(maskWeight(mask,(x+.5)/c.width,(y+.5)/c.height)>0){const i=(y*c.width+x)*3;for(let k=0;k<3;k++)guide[i+k]=Math.round(guide[i+k]*.55+(k===0?255:20)*.45);}
  for(const [name,bytes] of [[`${side}-source.png`,crop],[`${side}-guide.png`,guide],[`original-${side}-review.png`,crop]])await write(name,await sharp(bytes,{raw:{width:c.width,height:c.height,channels:3}}).png().toBuffer());
  await write(`${side}-mask.png`,await sharp(Buffer.from(mask.alpha),{raw:{width:1024,height:1024,channels:1}}).png().toBuffer());
  console.log(JSON.stringify({prepared:side,sourceHash:v.sourceHash,selectedFraction:mask.selected/1024**2}));
 }
 await write('prepared.json',{at:new Date().toISOString(),manifestHash:hash(await read('manifest.json'))});
}else if(process.argv.includes('--reserve')||process.argv.includes('--reserve-correction')){
 const lock=await fs.open(path.join(root,'paid.lock'),'wx');
 try{
  const ledger=JSON.parse(await read('ledger.json',root));
  const correcting=process.argv.includes('--reserve-correction');
  const requests=(correcting?['gemini-corrected']:Object.keys(models)).flatMap(m=>sides.map(s=>({id:`furniture-${m}-${s}`,reserve:.35})));
  reserveRecovery(ledger,requests,correcting?
   'Visually reviewed original Gemini outputs: Right used Left camera and second call repeated it. Preserve those failures. Owner-requested comparison correction: isolate target last, no second original in first call. Two distinct requests only, retaining every unknown hold within original five-dollar cap.':
   'Owner requested a second matched comparison replacing the conference table and chairs in both views. Four separately identified requests; retain every earlier unknown hold; no automatic retry.');
  await write('ledger.json',ledger,root);console.log(JSON.stringify({reserved:requests.length,committed:committed(ledger),cap:ledger.cap}));
 }finally{await lock.close();await fs.rm(path.join(root,'paid.lock'));}
}else if(process.argv.includes('--paid')){
 const model=process.argv.find(a=>a.startsWith('--model='))?.slice(8),side=process.argv.find(a=>a.startsWith('--side='))?.slice(7);
 if(!models[model]||!sides.includes(side)||!process.env.OPENROUTER_API_KEY)throw Error('Choose a listed model and view; configure key privately');
 const prep=JSON.parse(await read('prepared.json'));if(prep.manifestHash!==hash(await read('manifest.json'))||!manifest.selectionReviewed)throw Error('Review the prepared selection before a paid call');
 const lock=await fs.open(path.join(root,'paid.lock'),'wx');
 try{
  const correcting=process.argv.includes('--correction');
  if(correcting&&model!=='gemini')throw Error('Only the reviewed Gemini target correction is reserved');
  const outputName=correcting?'gemini-corrected':model;
  const ledger=JSON.parse(await read('ledger.json',root)),id=`furniture-${outputName}-${side}`,other=side==='Right'?'Left':'Right';
  let refs,prompt=furniturePrompt(side==='Left');
  if(correcting){
   refs=[...(side==='Left'?[await read('gemini-corrected-Right-generated.png')]:[]),await read(`${side}-guide.png`),await read(`${side}-source.png`)];
   prompt=(side==='Left'?'IMAGE 1 is ONLY a furniture-design reference from the same room. IMAGE 2 is a red editing selection guide. IMAGE 3 (the LAST image) is the ONLY photograph to edit. Return IMAGE 3 camera, walls, windows and framing, never image 1. Match the table and chair designs from image 1 in image 3. ':'IMAGE 1 is ONLY a red editing selection guide. IMAGE 2 (the LAST image) is the ONLY photograph to edit. Return image 2 camera, walls, windows and framing. ')+
    prompt.slice(prompt.indexOf('Replace the central'));
  }else{
   refs=[await read(`${side}-source.png`),await read(`${other}-source.png`)];
   if(side==='Left')refs.push(await read(`${model}-Right-generated.png`));
   refs.push(await read(`${side}-guide.png`));
  }
  const spec=models[model];
  const payload={model:spec.id,prompt,input_references:refs.map(b=>({type:'image_url',image_url:{url:'data:image/png;base64,'+b.toString('base64')}})),aspect_ratio:'1:1',n:1,...spec.options};
  await write(id+'-request.json',{model:spec.id,prompt,options:spec.options,referenceHashes:refs.map(hash)});
  dispatch(ledger,id);await write('ledger.json',ledger,root);
  const started=Date.now();let response,body;
  try{
   response=await fetch('https://openrouter.ai/api/v1/images',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENROUTER_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(240000)});
   body=await response.json();
  }catch{try{settle(ledger,id,undefined);}finally{await write('ledger.json',ledger,root);}throw Error('Unknown provider outcome: hold retained; do not retry');}
  // Save charged output first, even if accounting/processing later refuses it.
  await write(id+'-response.json',body);
  await write(id+'-metadata.json',{status:response.status,usage:body.usage,error:body.error,requestId:body.id,elapsedMs:Date.now()-started});
  try{settle(ledger,id,body.usage?.cost);}finally{await write('ledger.json',ledger,root);}
  if(!response.ok||!body.data?.[0]?.b64_json)throw Error('Provider returned no image; no automatic retry');
  const bytes=Buffer.from(body.data[0].b64_json,'base64'),meta=await sharp(bytes).metadata();
  if(bytes.length>40_000_000||!['jpeg','png','webp'].includes(meta.format)||meta.width*meta.height>16_000_000||Math.abs(meta.width/meta.height-1)>.02)throw Error('Unexpected output; refuse stretching');
  await write(`${outputName}-${side}-generated.png`,await sharp(bytes).png().toBuffer());
  console.log(JSON.stringify({id,cost:body.usage.cost,spent:ledger.spent,committed:committed(ledger),native:[meta.width,meta.height],completed:true}));
 }finally{await lock.close();await fs.rm(path.join(root,'paid.lock'));}
}else if(process.argv.includes('--composite')){
 for(const side of sides){
  const v=manifest.views[side],s=await source(side),c=camera(v.camera),mask=selection(side);
  for(const model of Object.keys(models)){
   const selectedName=manifest.acceptedGenerated?.[model]??model;
   const generated=await read(`${selectedName}-${side}-generated.png`);
   const background=backgroundDifference(
    await sharp(await read(`${side}-source.png`)).resize(256,256).removeAlpha().toColourspace('srgb').raw().toBuffer(),
    await sharp(generated).resize(256,256).removeAlpha().toColourspace('srgb').raw().toBuffer(),256,256,(x,y)=>maskWeight(mask,x,y)>0);
   if(background.meanAbsoluteError>18)throw Error('Background no longer matches target camera; refuse panorama insertion');
   const p=await raw(generated);
   const result=reproject(s.data,s.info.width,s.info.height,p.data,p.info.width,p.info.height,c,v.polygon,(x,y)=>maskWeight(mask,x,y));
   if(!result.changed)throw Error('Empty edit');
   await sharp(result.data,{raw:s.info}).png().toFile(path.join(dir,`${model}-${side}-master.png`));
   await sharp(result.data,{raw:s.info}).resize({width:4096,withoutEnlargement:true}).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(dir,`${model}-${side}-viewer.jpg`));
   await sharp(extract(result.data,s.info.width,s.info.height,c),{raw:{width:c.width,height:c.height,channels:3}}).png().toFile(path.join(dir,`${model}-${side}-review.png`));
   let exteriorChanges=0;
   for(let y=0;y<s.info.height;y++)for(let x=0;x<s.info.width;x++){
    const i=(y*s.info.width+x)*3;if(result.data[i]===s.data[i]&&result.data[i+1]===s.data[i+1]&&result.data[i+2]===s.data[i+2])continue;
    const xy=panoramaToCrop((x+.5)/s.info.width,(y+.5)/s.info.height,c);
    if(!xy||xy.some(n=>n<0||n>=1)||maskWeight(mask,...xy)===0)exteriorChanges++;
   }
   if(exteriorChanges)throw Error('Outside-mask pixels changed');
   await write(`${model}-${side}-verification.json`,{sourceHash:v.sourceHash,selectedGenerated:selectedName,backgroundDifference:background,master:[s.info.width,s.info.height],nativePatch:[p.info.width,p.info.height],changed:result.changed,exteriorChanges});
   console.log(JSON.stringify({composited:`${model}-${side}`,changed:result.changed,exteriorChanges}));
   global.gc?.();
  }
 }
}else throw Error('Choose --prepare, --reserve, --paid or --composite');
