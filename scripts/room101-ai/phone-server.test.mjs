import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {makePhoneServer,validateLinks} from './phone-server.mjs';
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
 assert.equal((await fetch(base+'/api/edit',{method:'POST',headers})).status,405);
 assert.equal((await fetch(base+'/api/tour',{headers:{...headers,'Sec-Fetch-Site':'cross-site'}})).status,403);
 now=100001;assert.equal((await fetch(base+'/api/tour',{headers})).status,410);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(repo,{recursive:true,force:true});}
});
test('phone graph validation rejects invalid coordinates and injected marker styles',()=>{for(const links of [{},{Right:{yaw:Infinity,pitch:0,style:'kuula'}},{Right:{yaw:0,pitch:0,style:'<script>'},Left:{yaw:0,pitch:0,style:'kuula'}}])assert.throws(()=>validateLinks(links));});
