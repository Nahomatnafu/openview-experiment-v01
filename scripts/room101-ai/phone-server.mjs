import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
export function validateLinks(links) {
 for(const side of ['Right','Left']){const l=links?.[side];if(!l||!Number.isFinite(l.yaw)||Math.abs(l.yaw)>180||!Number.isFinite(l.pitch)||Math.abs(l.pitch)>90||!['kuula','classic','floor','wall'].includes(l.style))throw Error('Invalid phone tour connection.');}
 return structuredClone(links);
}
export function publicRooms(input){
 if(!Array.isArray(input?.rooms)||input.rooms.length>10)throw Error('Invalid space catalog.');
 return input.rooms.map(room=>{
  if(room.id!=='usquare-apt329'||typeof room.name!=='string'||room.name.length>100||!Array.isArray(room.variants)||room.variants.length<1||room.variants.length>40)throw Error('Invalid space.');
  const ids=new Set();const variants=room.variants.map(v=>{if(typeof v.id!=='string'||! /^(original|[a-f0-9-]{36})$/.test(v.id)||ids.has(v.id)||typeof v.name!=='string'||v.name.length>100)throw Error('Invalid version.');ids.add(v.id);return{id:v.id,name:v.name,kind:v.id==='original'?'original':'ai',views:Object.fromEntries(['Right','Left'].map(s=>{const viewer=v.views?.[s]?.viewer;if(typeof viewer!=='string'||!/^\/spaces\/usquare-apt329\/(Usquare_(08|09)_viewer|[a-f0-9-]{36}-(Right|Left)-viewer)\.jpg$/.test(viewer))throw Error('Invalid space image.');return[s,{viewer}];}))};});
  if(!ids.has('original'))throw Error('Original version required.');
  return{id:room.id,name:room.name,variants,links:room.links?validateLinks(room.links):null,positions:{Right:'08 · Bedroom',Left:'09 · Closet side'}};
 });
}
export function makePhoneServer({repo, code, expiresAt, hosts, clock=Date.now}) {
 const fixture=path.join(repo,'private-fixtures/room101-white-chairs-v01'),dataDir=path.join(fixture,'ai-editor'),sessions=new Map(),attempts=new Map();
 const defaultLinks={Right:{yaw:-105,pitch:-30,style:'kuula'},Left:{yaw:90,pitch:-30,style:'kuula'}};
 const send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 async function catalog(){
  const saved=JSON.parse(await fs.readFile(path.join(dataDir,'variations.json'),'utf8'));
  const original={id:'original',name:'Original capture',kind:'original',views:Object.fromEntries(['Right','Left'].map(s=>[s,{viewer:'/photos/Room101_'+s+'_original_viewer_4096.jpg'}]))};
  const variants=[original,...saved.variations.map(v=>({id:v.id,name:v.name,kind:'ai',views:Object.fromEntries(['Right','Left'].map(s=>[s,{viewer:v.views[s].viewer}]))}))];
  let links=defaultLinks;try{links=validateLinks(JSON.parse(await fs.readFile(path.join(dataDir,'phone-share.json'),'utf8')).links);}catch(e){if(e.code!=='ENOENT')throw e;}
  let extra=[];try{extra=publicRooms(JSON.parse(await fs.readFile(path.join(repo,'private-fixtures/spaces.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
  return {variants,links,rooms:[{id:'room101',name:'Executive Suites · Room 101',variants,links},...extra]};
 }
 return http.createServer(async(req,res)=>{
  try {
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
   if(!hosts.includes(req.headers.host))return send(res,403,{error:'Unknown preview host.'});
   if(clock()>expiresAt)return send(res,410,{error:'Phone preview expired. Restart it from this computer.'});
   if(req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'Cross-site request denied.'});
   const pathname=new URL(req.url,'http://'+req.headers.host).pathname;
   if(pathname==='/pair'&&req.method==='POST'){
    if(req.headers.origin!=='http://'+req.headers.host)return send(res,403,{error:'Open the preview address first.'});
    const ip=req.socket.remoteAddress;let limit=attempts.get(ip);if(!limit||clock()-limit.start>900000){limit={start:clock(),count:0};attempts.set(ip,limit);}if(limit.count>=8)return send(res,429,{error:'Too many attempts. Try again in 15 minutes.'});
    let body='';for await(const chunk of req){body+=chunk;if(body.length>256)return send(res,413,{error:'Request too large.'});}
    const supplied=String(JSON.parse(body).code||'');limit.count++;
    if(supplied.length!==code.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(code)))return send(res,401,{error:'Pairing code is incorrect.'});
    for(const [id,end] of sessions)if(end<clock())sessions.delete(id);
    if(sessions.size>=20)return send(res,429,{error:'Preview device limit reached.'});
    const id=randomUUID();sessions.set(id,expiresAt);attempts.delete(ip);
    res.setHeader('Set-Cookie','openview_phone='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.max(0,Math.floor((expiresAt-clock())/1000)));
    return send(res,200,{ok:true});
   }
   const session=req.headers.cookie?.match(/(?:^|;\s*)openview_phone=([^;]+)/)?.[1];const paired=sessions.has(session)&&sessions.get(session)>clock();
   if(req.method!=='GET')return send(res,405,{error:'Read-only preview.'});
   let file;
   if(pathname==='/')file=path.join(here,paired?'phone.html':'phone-login.html');
   else if(pathname==='/phone.css'||pathname==='/phone-login.mjs')file=path.join(here,pathname.slice(1));
   else if(!paired)return send(res,401,{error:'Pair this phone first.'});
   else if(pathname==='/api/tour')return send(res,200,await catalog());
   else if(['/phone.mjs','/viewer.mjs','/immersive.mjs'].includes(pathname))file=path.join(here,pathname.slice(1));
   else if(['/vendor/pannellum.js','/vendor/pannellum.css'].includes(pathname))file=path.join(repo,'public/vendor/pannellum',path.basename(pathname));
   else if(pathname==='/hotspots.css')file=path.join(repo,'scripts/room101-demo/hotspots.css');
   else {
    const {rooms}=await catalog();const allowed=rooms.flatMap(r=>r.variants.flatMap(v=>Object.values(v.views).map(x=>x.viewer)));
    if(!allowed.includes(pathname))return send(res,404,{error:'Not found.'});
    if(/^\/photos\/Room101_(Right|Left)_original_viewer_4096\.jpg$/.test(pathname))file=path.join(fixture,path.basename(pathname));
    else if(/^\/assets\/[a-f0-9-]+-(Right|Left)-viewer\.jpg$/.test(pathname))file=path.join(dataDir,path.basename(pathname));
    else if(/^\/spaces\/usquare-apt329\/(Usquare_(08|09)_viewer|[a-f0-9-]{36}-(Right|Left)-viewer)\.jpg$/.test(pathname))file=path.join(repo,'private-fixtures/usquare-apt329',path.basename(pathname));
    else return send(res,404,{error:'Not a preview image.'});
   }
   const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
   const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});res.end(bytes);
  }catch{send(res,400,{error:'Preview could not load. Check the local studio.'});}
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const repo=path.resolve(here,'../..'),port=Number(process.env.OPENVIEW_PHONE_PORT||3014),expiresAt=Date.now()+8*60*60*1000,code=String(randomInt(10000000,100000000));
 const addresses=Object.values(os.networkInterfaces()).flat().filter(a=>a&&a.family==='IPv4'&&!a.internal&&(/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))).map(a=>a.address);
 const hosts=['localhost','127.0.0.1',...addresses].map(a=>a+':'+port);const server=makePhoneServer({repo,code,expiresAt,hosts});
 server.listen(port,'0.0.0.0',async()=>{await fs.writeFile(path.join(repo,'private-fixtures/room101-white-chairs-v01/ai-editor/phone-runtime.json'),JSON.stringify({urls:addresses.map(a=>'http://'+a+':'+port),localUrl:'http://localhost:'+port,code,expiresAt,pid:process.pid},null,2));console.log('Read-only OpenView phone preview started on port '+port+'. Pairing details are in the local Studio.');});
}
