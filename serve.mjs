// Local game server: http://127.0.0.1:8777
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),port=+process.env.PORT||8777;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.jpg':'image/jpeg','.png':'image/png','.ogg':'audio/ogg','.bin':'application/octet-stream'};
// the page may only talk to this server: nothing it holds (your pulse included) can be sent anywhere else
const csp="default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const server=http.createServer((q,r)=>{let u;try{u=decodeURIComponent(new URL(q.url,'http://x').pathname)}catch{r.writeHead(400).end();return}
 const base=path.join(root,u.startsWith('/lib/three/')?'node_modules/three':'public'),rel=u.startsWith('/lib/three/')?u.slice(11):u==='/'?'index.html':u;
 const f=path.join(base,rel);if(!f.startsWith(base+path.sep)){r.writeHead(403).end();return}
 fs.readFile(f,(e,b)=>e?r.writeHead(404).end('Not found'):r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache','Content-Security-Policy':csp}).end(b))
});
export const ready=new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',()=>{console.log('Open http://127.0.0.1:'+port);ok()}));
