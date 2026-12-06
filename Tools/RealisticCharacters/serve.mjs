import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('WebProto/arena');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.md':'text/plain; charset=utf-8'};
http.createServer(async(req,res)=>{try{
 if(req.method==='POST'&&req.url==='/flinch-report'){
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2*1048576){res.writeHead(413).end();return;}chunks.push(chunk);}
  const report=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!['PASS','FAIL'].includes(report.status)||!Array.isArray(report.results)){res.writeHead(400).end();return;}
  await fs.writeFile(path.resolve('PlaytestLogs/arena-flinch-three-2026-12-06.json'),JSON.stringify(report,null,2));res.writeHead(200,{'Content-Type':'application/json'}).end('{"saved":true}');return;
 }
 if(req.method==='POST'&&req.url==='/grip-qa-report'){
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2*1048576){res.writeHead(413).end();return;}chunks.push(chunk);}
  const report=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!['PASS','FAIL'].includes(report.status)||!Array.isArray(report.results)){res.writeHead(400).end();return;}
  await fs.writeFile(path.resolve('PlaytestLogs/arena-grips-three-2026-12-06.json'),JSON.stringify(report,null,2));res.writeHead(200,{'Content-Type':'application/json'}).end('{"saved":true}');return;
 }
 if(req.method==='POST'&&req.url==='/qa-report'){
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2*1048576){res.writeHead(413).end();return;}chunks.push(chunk);}
  const report=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!['PASS','FAIL'].includes(report.status)||!Array.isArray(report.results)){res.writeHead(400).end();return;}
  await fs.writeFile(path.resolve('PlaytestLogs/arena-realistic-webgl-2026-12-05.json'),JSON.stringify(report,null,2));res.writeHead(200,{'Content-Type':'application/json'}).end('{"saved":true}');return;
 }
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,'.'+(pathname==='/'?'/realistic-lab.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404).end('Not found');}}).listen(Number(process.argv[2]||8078),'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.argv[2]||8078)+'/realistic-lab.html'));
