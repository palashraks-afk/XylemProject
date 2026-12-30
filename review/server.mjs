import http from 'node:http';
import fs from 'node:fs';
const files={'/':'index.html','/style.css':'style.css','/packet.json':'packet.json','/combined.json':'combined.json','/join.mjs':'join.mjs','/model.mjs':'model.mjs','/ui.mjs':'ui.mjs'};
const types={html:'text/html',css:'text/css',json:'application/json',mjs:'text/javascript'};
export function serve(port=8897){
  return http.createServer((req,res)=>{
    const file=files[req.url];
    if(!Object.hasOwn(files,req.url)||req.method!=='GET'){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8',
      'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    res.end(fs.readFileSync(new URL('site/'+file,import.meta.url)));
  }).listen(port,'127.0.0.1');
}
