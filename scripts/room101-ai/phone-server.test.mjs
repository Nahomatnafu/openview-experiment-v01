import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {makePhoneServer,validateLinks,publicRooms} from './phone-server.mjs';
test('phone preview pairs, serves only saved viewer assets, and refuses editor access',async()=>{
 const repo=await fs.mkdtemp(path.join(os.tmpdir(),'openview-phone-test-')),dir=path.join(repo,'private-fixtures/room101-white-chairs-v01/ai-editor');await fs.mkdir(dir,{recursive:true});
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';await fs.writeFile(path.join(dir,'variations.json'),JSON.stringify({variations:[{id,name:'Blue table',views:{Right:{viewer:'/assets/'+id+'-Right-viewer.jpg'},Left:{viewer:'/assets/'+id+'-Left-viewer.jpg'}}}]}));await fs.writeFile(path.join(dir,id+'-Right-viewer.jpg'),'test-viewer');
 const hosts=[];let now=1000;const server=makePhoneServer({repo,code:'12345678',expiresAt:100000,hosts,clock:()=>now});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;hosts.push(new URL(base).host);
 try{
 assert.equal((await fetch(base+'/api/tour')).status,401);
 assert.equal((await fetch(base+'/pair',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{"code":"bad"}'})).status,401);
 const paired=await fetch(base+'/pair',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{"code":"12345678"}'});assert.equal(paired.status,200);const cookie=paired.headers.get('set-cookie').split(';')[0];assert.match(paired.headers.get('set-cookie'),/HttpOnly/);const headers={Cookie:cookie};
 const manifest=await(await fetch(base+'/api/tour',{headers})).json();assert.equal(manifest.variants.length,2);assert.equal(manifest.variants[1].name,'Blue table');assert.equal(JSON.stringify(manifest).includes('master'),false);
 assert.equal(await(await fetch(base+'/assets/'+id+'-Right-viewer.jpg',{headers})).text(),'test-viewer');
 for(const route of ['/api/state','/api/job','/assets/'+id+'-Right-master.png','/.env.local','/assets/budget.json','/assets/..%2fbudget.json'])assert.equal((await fetch(base+route,{headers})).status,404,route);
 await fs.mkdir(path.join(repo,'private-fixtures/usquare-apt329'),{recursive:true});await fs.writeFile(path.join(repo,'private-fixtures/usquare-apt329/Usquare_08_viewer.jpg'),'usquare-viewer');await fs.writeFile(path.join(repo,'private-fixtures/spaces.json'),JSON.stringify({rooms:[{id:'usquare-apt329',name:'USquare',variants:[{id:'original',name:'Original',views:{Right:{viewer:'/spaces/usquare-apt329/Usquare_08_viewer.jpg'},Left:{viewer:'/spaces/usquare-apt329/Usquare_09_viewer.jpg'}}}]}]}));
 const expanded=await(await fetch(base+'/api/tour',{headers})).json();assert.equal(expanded.rooms.length,2);assert.equal(await(await fetch(base+'/spaces/usquare-apt329/Usquare_08_viewer.jpg',{headers})).text(),'usquare-viewer');assert.equal((await fetch(base+'/spaces/usquare-apt329/Usquare_Edited-08_Original.jpg',{headers})).status,404);
 assert.equal((await fetch(base+'/api/edit',{method:'POST',headers})).status,405);
 assert.equal((await fetch(base+'/api/tour',{headers:{...headers,'Sec-Fetch-Site':'cross-site'}})).status,403);
 now=100001;assert.equal((await fetch(base+'/api/tour',{headers})).status,410);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(repo,{recursive:true,force:true});}
});
test('phone graph validation rejects invalid coordinates and injected marker styles',()=>{for(const links of [{},{Right:{yaw:Infinity,pitch:0,style:'kuula'}},{Right:{yaw:0,pitch:0,style:'<script>'},Left:{yaw:0,pitch:0,style:'kuula'}}])assert.throws(()=>validateLinks(links));});

test('extra room catalog exposes only viewer JPEGs and strips private fields',()=>{const room={id:'usquare-apt329',name:'USquare',secret:'no',variants:[{id:'original',name:'Original capture',prompt:'private',views:{Right:{viewer:'/spaces/usquare-apt329/Usquare_08_viewer.jpg',master:'private'},Left:{viewer:'/spaces/usquare-apt329/Usquare_09_viewer.jpg'}}}]};const safe=publicRooms({rooms:[room]});assert.equal(safe[0].links,null);assert.equal(JSON.stringify(safe).includes('private'),false);room.variants[0].views.Right.viewer='/spaces/usquare-apt329/../../.env.local';assert.throws(()=>publicRooms({rooms:[room]}));});
