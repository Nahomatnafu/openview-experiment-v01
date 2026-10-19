import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {previewHandler} from './preview-server.mjs';
test('private preview serves only allowlisted read-only assets and denies cross-site/host/path access',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'openview-compare-'));
 const server=http.createServer(previewHandler(root,root,root));
 try{
  await fs.writeFile(path.join(root,'preview-state.json'),JSON.stringify({spent:.4}));
  await fs.writeFile(path.join(root,'comparison.html'),'<html>Comparison</html>');
  await fs.writeFile(path.join(root,'original-Right-viewer.jpg'),'JPEG fixture');
  await fs.mkdir(path.join(root,'furniture'));
  await fs.writeFile(path.join(root,'furniture','preview-state.json'),JSON.stringify({title:'Furniture'}));
  await fs.writeFile(path.join(root,'furniture','openai-Left-review.png'),'PNG fixture');
  await fs.writeFile(path.join(root,'furniture','manifest.json'),'private source path');
  await fs.writeFile(path.join(root,'manifest.json'),'private source path');
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const call=(suffix,extra={})=>new Promise((resolve,reject)=>{
    const req=http.request(base+suffix,{method:extra.method??'GET',headers:{host:'localhost:3021',...extra.headers}},r=>{
      r.resume();r.on('end',()=>resolve({status:r.statusCode,headers:{get:name=>r.headers[name]}}));
    });req.on('error',reject);req.end();
  });
  const home=await call('/');assert.equal(home.status,200);assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(home.headers.get('cache-control'),'no-store');
  assert.equal((await call('/assets/original-Right-viewer.jpg')).status,200);
  assert.equal((await call('/state')).status,200);
  assert.equal((await call('/furniture/')).status,200);
  assert.equal((await call('/furniture/state')).status,200);
  assert.equal((await call('/furniture/assets/original-Right-viewer.jpg')).status,200);
  assert.equal((await call('/furniture/assets/openai-Left-review.png')).status,200);
  for(const suffix of ['/furniture/manifest.json','/furniture/assets/manifest.json','/furniture/../ledger.json'])assert.equal((await call(suffix)).status,404);
  for(const suffix of ['/manifest.json','/assets/manifest.json','/assets/../manifest.json','/api/generate'])assert.equal((await call(suffix)).status,404);
  assert.equal((await call('/',{method:'POST'})).status,405);
  assert.equal((await call('/',{headers:{host:'evil.example'}})).status,403);
  assert.equal((await call('/',{headers:{'sec-fetch-site':'cross-site'}})).status,403);
 }finally{await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('openview-compare-'));await fs.rm(root,{recursive:true,force:true});}
});
