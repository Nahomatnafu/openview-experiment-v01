// Explicit local owner benchmark, not a web route or client-accessible feature.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {camera,extract,reproject,quadTransform} from './projection.mjs';
import {sample,inPolygon} from '../room101-ai/geometry.mjs';
import {buildMask,maskWeight} from '../room101-ai/mask.mjs';
import {reserveBatch,dispatch,settle,reserveRecovery,committed} from './budget.mjs';

sharp.cache({memory:16,files:2,items:16});
sharp.concurrency(1);

const directory=path.resolve(process.argv[2]??'private-fixtures/room-model-comparison');
const manifest=JSON.parse(await fs.readFile(path.join(directory,'manifest.json'),'utf8'));
const read=name=>fs.readFile(path.join(directory,name));
const write=async(name,data)=>{const dest=path.join(directory,name),tmp=dest+'.tmp';await fs.writeFile(tmp,typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data,null,2));await fs.rename(tmp,dest);};
const raw=bytes=>sharp(bytes).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
const modelSpecs=[{name:'openai',id:'openai/gpt-image-2.5-sunburst',options:{quality:'high'}},{name:'gemini',id:'google/gemini-nano-banana-2.1',options:{resolution:'2K',provider:{only:['google-ai-studio'],allow_fallbacks:false}}}];
const sides=['Right','Left'];
const art=await raw(await read('art-reference.png'));
async function source(side){const v=manifest.views[side],bytes=await fs.readFile(v.source);if(createHash('sha256').update(bytes).digest('hex')!==v.sourceHash)throw Error('Original hash changed');return raw(bytes);}
async function composite(side,name,patchBytes){
 const v=manifest.views[side],c=camera(v.camera),s=await source(side),p=await raw(patchBytes);
 if(Math.abs(p.info.width/p.info.height-c.width/c.height)>.02)throw Error('Provider changed framing/aspect; reject instead of stretching');
 const mask=buildMask({polygon:v.polygon,strokes:[],feather:4},1024);
 const result=reproject(s.data,s.info.width,s.info.height,p.data,p.info.width,p.info.height,c,v.polygon,(x,y)=>maskWeight(mask,x,y));
 if(!result.changed)throw Error('No changed panorama pixels');
 await sharp(result.data,{raw:s.info}).png().toFile(path.join(directory,name+'-'+side+'-master.png'));
 await sharp(result.data,{raw:s.info}).resize({width:4096,withoutEnlargement:true}).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(directory,name+'-'+side+'-viewer.jpg'));
 await sharp(extract(result.data,s.info.width,s.info.height,c),{raw:{width:c.width,height:c.height,channels:3}}).png().toFile(path.join(directory,name+'-'+side+'-review.png'));
 return {nativePatch:[p.info.width,p.info.height],master:[s.info.width,s.info.height],changedPixels:result.changed,selectedPixels:result.selected,sourceHash:v.sourceHash};
}

if(!process.argv.includes('--paid')){
 const evidence={};
 for(const side of sides){
  const v=manifest.views[side];if(!v.polygon||v.polygon.length!==4)throw Error('Review and set four frame-interior corners first');
  const crop=await raw(await read(v.crop)),map=quadTransform(v.polygon),out=Buffer.from(crop.data);
  for(let y=0;y<crop.info.height;y++)for(let x=0;x<crop.info.width;x++){
   const u=(x+.5)/crop.info.width,z=(y+.5)/crop.info.height;if(!inPolygon(u,z,v.polygon))continue;
   const uv=map(u,z),color=sample(art.data,art.info.width,art.info.height,Math.max(.5/art.info.width,Math.min(1-.5/art.info.width,uv[0])),uv[1]);
   for(let k=0;k<3;k++)out[(y*crop.info.width+x)*3+k]=Math.round(color[k]);
  }
  const png=await sharp(out,{raw:crop.info}).png().toBuffer();await write('deterministic-'+side+'-crop.png',png);
  evidence[side]=await composite(side,'deterministic',png);
 }
 await write('deterministic-proof.json',{at:new Date().toISOString(),evidence});
 console.log('Deterministic framed-art projection completed in both original-size panoramas. Review before --paid.');
}else{
 if(manifest.budgetUsd!==5 || !manifest.deterministicReviewed)throw Error('Explicit five-dollar allowance and reviewed geometry proof required');
 await read('deterministic-proof.json');
 const lock=await fs.open(path.join(directory,'paid.lock'),'wx');
 try{
  const resuming=process.argv.includes('--resume');
  if(!resuming)try{await fs.access(path.join(directory,'ledger.json'));throw Error('Benchmark ledger already exists: no automatic paid retry');}catch(e){if(e.code!=='ENOENT')throw e;}
  const key=process.env.OPENROUTER_API_KEY;if(!key)throw Error('Set OPENROUTER_API_KEY privately in the command environment');
  // Reservations are application-side conservative holds, not a provider-enforced
  // token cap. Only one image per call; no paid retry or extra candidates.
  const ledger=resuming?JSON.parse(await read('ledger.json')):reserveBatch(5,modelSpecs.flatMap(m=>sides.map(side=>({id:m.name+'-'+side,reserve:1.25}))));
  if(ledger.cap!==5)throw Error('Original allowance must remain five dollars');
  let resumePlan;
  if(resuming){resumePlan=JSON.parse(await read('resume-plan.json'));if(resumePlan.cap!==5)throw Error('Recovery cap mismatch');reserveRecovery(ledger,resumePlan.requests,resumePlan.reason);}
  await write('ledger.json',ledger);const outputs=resuming?JSON.parse(await read('results.json')).outputs:{};
  const activeModels=modelSpecs.map(m=>({...m,...resumePlan?.modelOverrides?.[m.name]}));
  for(const m of activeModels){outputs[m.name]??={model:m.id,settings:m.options,views:{}};let first;
   for(const side of sides){
    const originalId=m.name+'-'+side;
    const id=resumePlan?.replacements?.[originalId]??originalId;
    const entry=ledger.requests.find(r=>r.id===id);
    if(entry?.state==='settled'){
      if(!outputs[m.name].views[side])throw Error('Paid output needs local recovery; do not regenerate');
      first??=await read(id+'-generated.png');continue;
    }
    if(entry?.state!=='reserved')throw Error('No fresh reserved request for '+id);
    const v=manifest.views[side],cropBytes=await read(v.crop),other=side==='Right'?'Left':'Right';
    const guide=await raw(cropBytes),mask=buildMask({polygon:v.polygon,strokes:[],feather:4},1024);
    for(let y=0;y<guide.info.height;y++)for(let x=0;x<guide.info.width;x++){if(!inPolygon((x+.5)/guide.info.width,(y+.5)/guide.info.height,v.polygon))continue;const i=(y*guide.info.width+x)*3;for(let k=0;k<3;k++)guide.data[i+k]=Math.round(guide.data[i+k]*.6+(k===0?255:25)*.4);}
    const guideBytes=await sharp(guide.data,{raw:guide.info}).png().toBuffer();
    await write(id+'-mask.png',await sharp(Buffer.from(mask.alpha),{raw:{width:1024,height:1024,channels:1}}).png().toBuffer());
    const refs=[cropBytes,await read(manifest.views[other].crop),await read('art-reference.png'),...(first?[first]:[]),guideBytes];
    const prompt='Edit IMAGE 1 only: a perspective photo of a real framed artwork. IMAGE 2 shows the same frame from another position (glass reflections differ). IMAGE 3 is the exact replacement art design: teal layered abstract landscape, one gold sun in its upper right. '+(first?'IMAGE 4 is your edited other viewpoint: keep the identical art design in this second camera view. ':'')+'The LAST image marks the permitted frame interior in red, and is a selection guide only. Replace ONLY the old artwork inside that existing black frame with image 3, correctly perspective-warped into the photographed frame. Preserve the black frame edges, original size, wall, camera position, crop, glass lighting, shadows and all surrounding pixels. Same physical artwork in both views; no new furniture, text, borders or red guide. Return one complete square image with exactly image 1 framing. Do not rotate, crop, reframe or straighten the photograph.';
    const payload={model:m.id,prompt,input_references:refs.map(b=>({type:'image_url',image_url:{url:'data:image/png;base64,'+b.toString('base64')}})),aspect_ratio:'1:1',n:1,...m.options};
    await write(id+'-request-metadata.json',{model:m.id,prompt,options:m.options,referenceHashes:refs.map(b=>createHash('sha256').update(b).digest('hex')),sourceHash:v.sourceHash,maskHash:createHash('sha256').update(mask.binary).digest('hex')});
    dispatch(ledger,id);await write('ledger.json',ledger);const started=Date.now();let response;
    try{response=await fetch('https://openrouter.ai/api/v1/images',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(240000)});}catch{try{settle(ledger,id,undefined);}finally{await write('ledger.json',ledger);}throw Error('Request outcome unknown; stopped without retry');}
    let body;
    try{body=await response.json();}catch{try{settle(ledger,id,undefined);}finally{await write('ledger.json',ledger);}throw Error('Unreadable response; unknown cost retained');}
    // Persist the response before interpreting accounting or decoding/compositing
    // so a crash or provider-specific response cannot lose a charged image.
    await write(id+'-provider-response.json',body);
    await write(id+'-provider-metadata.json',{status:response.status,usage:body.usage,error:body.error,elapsedMs:Date.now()-started,requestId:body.id});
    try{settle(ledger,id,body.usage?.cost);}finally{await write('ledger.json',ledger);}
    if(!response.ok || !body.data?.[0]?.b64_json)throw Error('Provider did not return an image; stopped without retry');
    const bytes=Buffer.from(body.data[0].b64_json,'base64');if(bytes.length>40000000)throw Error('Unexpected image size');
    const meta=await sharp(bytes).metadata();if(!['png','jpeg','webp'].includes(meta.format)||meta.width*meta.height>16000000)throw Error('Unexpected image format/dimensions');
    await write(id+'-generated.png',await sharp(bytes).png().toBuffer());first??=bytes;
    outputs[m.name].views[side]={...await composite(side,m.name,bytes),requestId:id,cost:body.usage.cost,elapsedMs:Date.now()-started};await write('results.json',{at:new Date().toISOString(),spent:ledger.spent,committedIncludingUnknown:committed(ledger),outputs});
    console.log(JSON.stringify({id,cost:body.usage.cost,spent:ledger.spent,committedIncludingUnknown:committed(ledger),native:[meta.width,meta.height],completed:true}));
   }
  }
 }finally{await lock.close();await fs.rm(path.join(directory,'paid.lock'));}
}
