// Private, read-only loopback preview. Images are never bundled into Git.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function previewHandler(directory,publicRoot,scriptRoot) {
  const port=3021;
  return async(req,res)=>{
    try{
      if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403);res.end();return;}
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
      const pathname=new URL(req.url,'http://localhost:'+port).pathname;
      const furniture=pathname==='/furniture'||pathname.startsWith('/furniture/');
      const prefix=furniture?'/furniture':'';
      const assetDirectory=furniture?path.join(directory,'furniture'):directory;
      const state=JSON.parse(await fs.readFile(path.join(assetDirectory,'preview-state.json'),'utf8'));
      const files=new Map([
        ['/',[path.join(scriptRoot,'comparison.html'),'text/html']],
        ['/client.mjs',[path.join(scriptRoot,'comparison-client.mjs'),'text/javascript']],
        ['/furniture',[path.join(scriptRoot,'comparison.html'),'text/html']],
        ['/furniture/',[path.join(scriptRoot,'comparison.html'),'text/html']],
        ['/vendor/pannellum.js',[path.join(publicRoot,'vendor/pannellum/pannellum.js'),'text/javascript']],
        ['/vendor/pannellum.css',[path.join(publicRoot,'vendor/pannellum/pannellum.css'),'text/css']],
      ]);
      for(const side of ['Right','Left'])for(const name of ['original','openai','gemini','deterministic']){
        for(const kind of ['viewer.jpg','review.png','master.png']){
          const file=name+'-'+side+'-'+kind;
          const base=furniture&&name==='original'&&kind!=='review.png'?directory:assetDirectory;
          files.set(prefix+'/assets/'+file,[path.join(base,file),kind.endsWith('jpg')?'image/jpeg':'image/png']);
        }
      }
      for(const file of ['periodic-4to1.jpg','periodic-shifted.jpg'])files.set('/assets/'+file,[path.join(directory,file),'image/jpeg']);
      if(furniture)for(const side of ['Right','Left'])files.set(`/furniture/assets/gemini-${side}-first-attempt.png`,[path.join(assetDirectory,`gemini-${side}-generated.png`),'image/png']);
      const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
      if(pathname===prefix+'/state'){res.writeHead(200,{...headers,'Content-Type':'application/json'});res.end(req.method==='HEAD'?'':JSON.stringify(state));return;}
      const file=files.get(pathname);if(!file){res.writeHead(404,headers);res.end();return;}
      const data=await fs.readFile(file[0]);res.writeHead(200,{...headers,'Content-Type':file[1]});res.end(req.method==='HEAD'?undefined:data);
    }catch{res.writeHead(404,{'Cache-Control':'no-store'});res.end('Preview asset not ready');}
  };
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const scriptRoot=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(scriptRoot,'../..');
 http.createServer(previewHandler(path.resolve(root,'private-fixtures/room-model-comparison'),path.join(root,'public'),scriptRoot)).listen(3021,'127.0.0.1',()=>console.log('Private room comparison: http://localhost:3021'));
}
