// Local audition room: preview composition stems before building a game ROM.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {ROOT,MUSIC,PLAN,GB_HZ} from './music.mjs';
const args=process.argv.slice(2),port=Number(args[args.indexOf('--port')+1])||8081;
const host=args.includes('--host')?args[args.indexOf('--host')+1]:'127.0.0.1';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.wav':'audio/wav','.bax':'text/plain','.ins':'text/plain','.uge':'application/octet-stream'};
let busy=false;
const send=(res,code,data)=>{res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));};
function file(res,f){if(!fs.existsSync(f)){res.writeHead(404);return res.end('Not generated yet. Rebuild this track.');}res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream','content-length':fs.statSync(f).size,'cache-control':'no-store'});fs.createReadStream(f).pipe(res);}
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host),parts=url.pathname.split('/').filter(Boolean);
  if(req.method==='GET'&&url.pathname==='/api/tracks')return send(res,200,{busy,tracks:PLAN.tracks.map(t=>{const out=path.join(ROOT,'build','music'),has=n=>fs.existsSync(path.join(out,t.id+n)),summary=path.join(out,t.id+'.json'),meta=has('.hardware.json')?JSON.parse(fs.readFileSync(path.join(out,t.id+'.hardware.json'))):null,current=fs.existsSync(summary)?JSON.parse(fs.readFileSync(summary)):null,valid=!!meta&&meta.ugeSha256===current?.ugeSha256&&meta.gameUgeSha256===current?.gameUgeSha256;return {...t,...(fs.existsSync(summary)?JSON.parse(fs.readFileSync(summary)):{}),seconds:t.rows*t.ticksPerRow/GB_HZ,recordingSha256:meta?.romSha256,preview:has('.preview.wav'),stems:[1,2,3,4].every(ch=>has(`.ch${ch}.wav`)),hardware:valid&&has('.hardware.wav'),sfxDemo:valid&&has('.sfx-demo.wav')};})});
  if(req.method==='POST'&&parts[0]==='api'&&parts[1]==='rebuild'){
   const origin=req.headers.origin;if(origin&&new URL(origin).host!==req.headers.host)return send(res,403,{error:'Same-origin requests only'});
   const track=PLAN.tracks.find(t=>t.id===parts[2]);if(!track)return send(res,404,{error:'Unknown track'});if(busy)return send(res,409,{error:'A render is already running'});
   busy=true;const child=spawn(process.execPath,['tools/music.mjs','preview',track.id],{cwd:ROOT,windowsHide:true});let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);child.on('error',e=>{busy=false;send(res,500,{error:e.message});});child.on('close',code=>{busy=false;if(res.writableEnded)return;send(res,code===0?200:500,{ok:code===0,output});});return;
  }
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  if(parts[0]==='audio'){
   const name=parts[1]??'';if(name!=='score-applause.wav'&&!PLAN.tracks.some(t=>[`${t.id}.preview.wav`,`${t.id}.hardware.wav`,`${t.id}.sfx-demo.wav`,...[1,2,3,4].map(ch=>`${t.id}.ch${ch}.wav`)].includes(name))){res.writeHead(404);return res.end();}return file(res,path.join(ROOT,'build','music',name));
  }
  if(parts[0]==='files'){
   const name=parts[1],track=PLAN.tracks.find(t=>[`${t.id}.bax`,`${t.id}.uge`].includes(name));
   if(track)return file(res,name.endsWith('.bax')?path.join(MUSIC,track.source):path.join(MUSIC,'exports',name));
   if(name==='stadium-80s.ins')return file(res,path.join(MUSIC,'instruments',name));res.writeHead(404);return res.end();
  }
  const page=parts.length===0?'index.html':parts.length===1?parts[0]:'';
  if(!['index.html','music.js','music.css'].includes(page)){res.writeHead(404);return res.end();}return file(res,path.join(ROOT,'web','music',page));
 }catch(e){send(res,500,{error:e.message});}
});
server.listen(port,host,()=>console.log(`Music audition room: http://${host}:${port}/ (no ROM build required; click Rebuild after editing .bax)`));
