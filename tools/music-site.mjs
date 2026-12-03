// Export the local audition room as a portable, read-only listening site.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ROOT,MUSIC,PLAN,GB_HZ} from './music.mjs';
export function bundleMusicSite(destination=path.join(ROOT,'build','music-site')){
 fs.mkdirSync(destination,{recursive:true});
 for(const dir of ['audio','files'])fs.mkdirSync(path.join(destination,dir),{recursive:true});
 const tracks=PLAN.tracks.map(t=>{
  const out=path.join(ROOT,'build','music'),exists=s=>fs.existsSync(path.join(out,t.id+s));
  if(!exists('.preview.wav'))throw new Error(`Render ${t.id} first: npm run music:preview -- ${t.id}`);
  const summary=JSON.parse(fs.readFileSync(path.join(out,t.id+'.json'))),meta=exists('.hardware.json')?JSON.parse(fs.readFileSync(path.join(out,t.id+'.hardware.json'))):null,valid=meta?.ugeSha256===summary.ugeSha256&&meta?.gameUgeSha256===summary.gameUgeSha256;
  const hardware=valid&&exists('.hardware.wav'),sfxDemo=valid&&exists('.sfx-demo.wav'),stems=[1,2,3,4].every(c=>exists(`.ch${c}.wav`));
  for(const suffix of ['.preview.wav',...(stems?[1,2,3,4].map(c=>`.ch${c}.wav`):[]),...(hardware?['.hardware.wav']:[]),...(sfxDemo?['.sfx-demo.wav']:[])])fs.copyFileSync(path.join(out,t.id+suffix),path.join(destination,'audio',t.id+suffix));
  fs.copyFileSync(path.join(MUSIC,t.source),path.join(destination,'files',t.id+'.bax'));
  fs.copyFileSync(path.join(MUSIC,'exports',t.id+'.uge'),path.join(destination,'files',t.id+'.uge'));
  return {...t,...summary,seconds:t.rows*t.ticksPerRow/GB_HZ,preview:true,stems,hardware,sfxDemo,recordingSha256:meta?.romSha256};
 });
 fs.copyFileSync(path.join(MUSIC,'instruments','stadium-80s.ins'),path.join(destination,'files','stadium-80s.ins'));
 fs.copyFileSync(path.join(ROOT,'web','music','music.css'),path.join(destination,'music.css'));
 const applause=path.join(ROOT,'build','music','score-applause.wav');
 if(fs.existsSync(applause))fs.copyFileSync(applause,path.join(destination,'audio','score-applause.wav'));
 let html=fs.readFileSync(path.join(ROOT,'web','music','index.html'),'utf8').replace('<button id="rebuild">↻ Rebuild from BAX</button>','<button id="rebuild" disabled>Listening edition</button>').replace('href="/files/', 'href="./files/').replace('LOCAL COMPOSITION WORKBENCH · NO GAME ROM NEEDED FOR PREVIEW','POCKETFUTSAL MUSIC PREVIEW · TAP PLAY TO LISTEN');
 let js=fs.readFileSync(path.join(ROOT,'web','music','music.js'),'utf8').replace("fetch('/api/tracks'","fetch('./catalog.json'").replaceAll("'/audio/'","'./audio/'").replaceAll('`/audio/','`./audio/').replaceAll('`/files/','`./files/').replace('Ready. Press Play, or edit BAX and rebuild.','Ready. Tap Play to listen.');
 const start=js.indexOf("$('rebuild').onclick="),end=js.indexOf("document.addEventListener('keydown'",start);
 if(start<0||end<0)throw new Error('Audition-room rebuild handler changed: review static exporter');
 js=js.slice(0,start)+js.slice(end);
 const version=createHash('sha256').update(js).digest('hex').slice(0,12);
 fs.writeFileSync(path.join(destination,'index.html'),html.replace('src="music.js"',`src="music.js?v=${version}"`));
 fs.writeFileSync(path.join(destination,'music.js'),js);
 fs.writeFileSync(path.join(destination,'catalog.json'),JSON.stringify({tracks},null,2)+'\n');
 return {destination,tracks:tracks.map(t=>t.id)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(bundleMusicSite(process.argv[2])));
