import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExtractHandler } from './lib/extract-core.js';
const handler=createExtractHandler({env:process.env});
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8'};
const security={"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Cross-Origin-Resource-Policy":"same-origin"};
const server=http.createServer(async(req,res)=>{
 for(const [k,v] of Object.entries(security))res.setHeader(k,v);
 if(req.url==='/api/extract'){
  if(req.method!=='POST'){res.setHeader('Allow','POST');res.writeHead(405,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'POSTで送信してください。'}));return;}
  let body='';
  try{const contentType=String(req.headers['content-type']||'').split(';')[0];if(['image/png','image/jpeg','image/webp','application/pdf'].includes(contentType)){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4*1024*1024){res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'画像は1枚4MB以下にしてください。'}));return;}chunks.push(chunk);}body=Buffer.concat(chunks);const response={status(code){res.statusCode=code;return this},json(value){res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));return this},setHeader(k,v){res.setHeader(k,v)}};await handler({method:req.method,headers:req.headers,socket:req.socket,body},response);return;}for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>6*1024*1024){res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'画像は1枚4MB以下にしてください。'}));return;}}const parsed=JSON.parse(body||'{}');const response={status(code){res.statusCode=code;return this},json(value){res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));return this},setHeader(k,v){res.setHeader(k,v)}};await handler({method:req.method,headers:req.headers,socket:req.socket,body:parsed},response);}catch{if(!res.headersSent){res.writeHead(400,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'送信内容を読み取れませんでした。'}));}}
  return;
 }
 let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{pathname='/';}
 if(pathname==='/')pathname='/index.html';const file=path.resolve(root,`.${pathname}`);if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end('Not found');return;}
 try{const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');}
});
server.listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log('Invoice demo ready on port '+(Number(process.env.PORT)||3000)));
