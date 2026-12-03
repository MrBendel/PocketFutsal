// .bax -> official BeatBax UGE -> official uge2source -> autobanked GBDK C.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parse} from '@beatbax/engine/parser';
import {resolveSong} from '@beatbax/engine/song/resolver';
import {buildUGE} from '@beatbax/engine/export';
import {parseUGE} from '@beatbax/engine/import/uge/uge.reader';
import {renderSongToPCM} from '@beatbax/engine/audio/pcmRenderer';
import {parseMacro} from '@beatbax/engine/util/music';
export const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const MUSIC=path.join(ROOT,'music');
export const PLAN=JSON.parse(fs.readFileSync(path.join(MUSIC,'manifest.json')));
export const GB_HZ=4194304/70224;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export function writeChanged(file,data){fs.mkdirSync(path.dirname(file),{recursive:true});const b=Buffer.from(data);if(!fs.existsSync(file)||!fs.readFileSync(file).equals(b))fs.writeFileSync(file,b);}
const run=(exe,args)=>{const r=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',maxBuffer:16*1024*1024});if(r.error)throw r.error;if(r.status!==0||/^Exception/im.test(r.stdout+r.stderr))throw new Error(`${path.basename(exe)}: ${r.stdout}${r.stderr}`);return r.stdout;};
export function findConverter(){
 const names=process.platform==='win32'?['uge2source.exe']:['uge2source'];
 const dirs=[process.env.HUGETRACKER_HOME,path.join(ROOT,'tools','.music-cache','tracker')];
 for(let p=ROOT,n=0;n<4;n++,p=path.dirname(p))dirs.push(path.join(p,'tools','.hUGETracker-1.0.11-windows'),path.join(p,'tools','hUGETracker-1.0.11-windows'));
 const files=[process.env.HUGE2SOURCE,...dirs.filter(Boolean).flatMap(d=>names.map(n=>path.join(d,n)))];
 const found=files.find(f=>f&&fs.existsSync(f));
 if(!found)throw new Error('uge2source 1.0.11 not found. Run npm run music:tools, or set HUGETRACKER_HOME / HUGE2SOURCE.');
 const expected=process.platform==='win32'?PLAN.tracker.converterSha256:process.platform==='linux'?PLAN.tracker.linuxConverterSha256:null;
 assert.ok(expected,'This host needs a separately reviewed converter checksum; Windows and Linux are pinned');
 assert.equal(hash(fs.readFileSync(found)),expected,'Expected pinned uge2source 1.0.11 binary');
 return found;
}
export function validateModel(song,track){
 assert.equal(song.chip,'gameboy','Only native Game Boy music is supported');
 assert.deepEqual(song.channels.map(c=>c.id).sort(),[1,2,3,4],'Exactly four monophonic APU channels');
 assert.equal(Math.round(896/song.bpm),track.ticksPerRow,'Tempo changed: update reviewed manifest timing');
 assert.ok(Math.abs(GB_HZ*60/(track.ticksPerRow*4)-song.bpm)<.5,'BPM quantization exceeds 0.5 BPM; choose a native tempo');
 for(const ch of song.channels){
  assert.equal(ch.events.length,track.rows,`Channel ${ch.id}: unequal or unexpected duration`);
  for(const e of ch.events){
   const inst=song.insts[e.instrument??ch.defaultInstrument];
   if(inst){assert.ok(ch.id<=2?/^pulse[12]$/.test(inst.type):inst.type===(ch.id===3?'wave':'noise'),`Wrong instrument type on channel ${ch.id}`);if(ch.id===2)assert.ok(!inst.sweep,'Sweep is pulse-1 only');}
   const note=/^([A-G])([#b]?)(-?\d+)$/.exec(e.token??'');
   if(note){const midi=(+note[3]+1)*12+{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[note[1]]+(note[2]==='#'?1:note[2]==='b'?-1:0);assert.ok(midi>=36&&midi<108,`Out-of-range note ${e.token}; never silently transpose`);}
   for(const fx of e.effects??[])assert.ok(!['retrig','trem','bend','pan'].includes(fx.type),`Unsupported or global-channel effect: ${fx.type}`);
  }
 }
 for(const inst of Object.values(song.insts)){
  assert.ok(['pulse1','pulse2','wave','noise'].includes(inst.type));
  assert.ok(!inst.pan||inst.pan==='C','Current SFX mixer requires center panning');
  if(inst.type==='wave'){const raw=String(inst.wave).trim(),wave=Array.isArray(inst.wave)?inst.wave:raw.startsWith('[')?JSON.parse(raw):[...raw].map(n=>parseInt(n,16));assert.equal(wave.length,32,'Wave RAM requires exactly 32 nibbles');wave.forEach(v=>assert.ok(Number.isInteger(v)&&v>=0&&v<=15));}
  if(inst.type==='noise')assert.ok(inst.uge_note,'Noise instruments need explicit uge_note');
  assert.ok(!(inst.vol_env&&inst.duty_env),'Volume/duty macros compete for the same tracker FX column');
  assert.ok(!(inst.pitch_env&&inst.arp_env),'Pitch/arpeggio macros compete for the same offset column');
  for(const [name,lo,hi]of [['vol_env',0,15],['duty_env',0,3],['pitch_env',-35,35],['arp_env',-35,35]])if(inst[name]){const m=parseMacro(inst[name]);assert.ok(m&&m.values.length&&m.values.length<=31,`Invalid/oversized ${name}: pinned uge2source supports terminal-safe macros of at most 31 ticks`);assert.ok(m.loopPoint>=-1&&m.loopPoint<m.values.length);m.values.forEach(v=>assert.ok(Number.isInteger(v)&&v>=lo&&v<=hi,`Out-of-range ${name}`));}
 }
 const seconds=track.rows*track.ticksPerRow/GB_HZ;assert.ok(seconds>=track.minSeconds&&seconds<=track.maxSeconds,'Loop duration outside target');
 return seconds;
}
export function compileTrack(track,{compile=true,write=true}={}){
 assert.match(track.id,/^[a-z_][a-z0-9_]*$/,'Track IDs must be valid C identifiers');
 const file=path.join(MUSIC,track.source),warnings=[];
 const song=resolveSong(parse(fs.readFileSync(file,'utf8')),{filename:file,strictInstruments:true,onWarn:d=>warnings.push(d.message)});
 const seconds=validateModel(song,track),uge=Buffer.from(buildUGE(song,{strictGb:true,onWarn:m=>warnings.push(m)}));
 assert.equal(warnings.length,0,`Lossy export / resolution warnings: ${warnings.join('; ')}`);
 const parsed=parseUGE(uge);assert.equal(parsed.version,6);assert.equal(parsed.initialTicksPerRow,track.ticksPerRow);assert.ok(!parsed.timerTempoEnabled);
 const lengths=Object.values(parsed.orders).map(a=>a.length);assert.equal(new Set(lengths).size,1,'Unequal order lists');
 const byId=new Map(parsed.patterns.map(p=>[p.index,p]));let rows=0;
 for(let order=0;order<lengths[0];order++){
  let end=64;
  for(const list of Object.values(parsed.orders)){
   const pat=byId.get(list[order]);assert.ok(pat,`Unknown pattern ${list[order]}`);
   for(let i=0;i<64;i++){const c=pat.rows[i];assert.ok(![5,6,8,0xB,0xF].includes(c.effectCode),'Global volume, routines, panning, jumps and tempo changes require mixer review');if(c.effectCode===0xD){assert.equal(c.effectParam,1,'Only next-order row-zero breaks are supported');end=Math.min(end,i+1);}}
  }rows+=end;
 }assert.equal(rows,track.rows,'UGE timing differs from resolved source');
 for(const inst of [...parsed.dutyInstruments,...parsed.waveInstruments,...parsed.noiseInstruments])for(const [row,c]of (inst.rows??[]).entries()){assert.ok(![5,6,8,0xB,0xD,0xF].includes(c.effectCode),'Global effects are not allowed in instrument programs');assert.ok(c.jump<=31,'Instrument jump exceeds pinned converter format');if(row>=32)assert.ok(c.note===90&&c.jump===0&&c.effectCode===0&&c.effectParam===0,'Instrument program would be truncated by pinned uge2source');}
 const ugePath=path.join(MUSIC,'exports',`${track.id}.uge`);if(write)writeChanged(ugePath,uge);
 const cPath=path.join(ROOT,'build','gen',`music_${track.id}.c`);
 // Keep the editable/listening master intact. Only ROM data gets the SFX-first mix.
 const gameUGE=Buffer.from(buildUGE(gameMix(song),{strictGb:true,onWarn:m=>{throw new Error(m);}}));
 if(compile){const tmp=cPath+'.tmp.c',gamePath=path.join(ROOT,'build','music',track.id+'.game.uge');fs.mkdirSync(path.dirname(tmp),{recursive:true});writeChanged(gamePath,gameUGE);run(findConverter(),[gamePath,'-b',String(PLAN.songBank),track.id,tmp]);let c=fs.readFileSync(tmp,'utf8');assert.ok(c.includes(`const hUGESong_t ${track.id}`),'Converter did not produce a song descriptor');writeChanged(cPath,c);fs.unlinkSync(tmp);}
 const summary={id:track.id,requestedBpm:song.bpm,hardwareBpm:GB_HZ*60/(track.ticksPerRow*4),ticksPerRow:track.ticksPerRow,rows,loopFrames:rows*track.ticksPerRow,seconds,orders:lengths[0],patterns:parsed.patterns.length,orderReferences:lengths.reduce((a,b)=>a+b,0),ugeBytes:uge.length,sourceSha256:hash(fs.readFileSync(file)),ugeSha256:hash(uge),gameMixGain:PLAN.gameMixGain,gameUgeSha256:hash(gameUGE)};
 if(write)writeChanged(path.join(ROOT,'build','music',`${track.id}.json`),JSON.stringify(summary,null,2)+'\n');
 return {song,summary,cPath};
}
export function gameMix(song,gain=PLAN.gameMixGain){
 assert.ok(gain>0&&gain<=1,'Game music gain must be in (0,1]');
 const mixed=structuredClone(song),level=n=>n===0?0:Math.max(1,Math.round(n*gain));
 for(const inst of Object.values(mixed.insts)){
  if(inst.type==='wave'){
   const raw=String(inst.wave).trim(),wave=Array.isArray(inst.wave)?inst.wave:raw.startsWith('[')?JSON.parse(raw):[...raw].map(n=>parseInt(n,16));
   inst.wave=JSON.stringify(wave.map(n=>Math.round(7.5+(n-7.5)*gain)));
  }else{
   const env=/^gb:(\d+),(down|flat),(\d+)$/.exec(inst.env??'gb:15,down,0');
   assert.ok(env,'Game mix needs a bounded down/flat hardware envelope');
   inst.env=`gb:${level(+env[1])},${env[2]},${env[3]}`;
  }
  if(inst.vol_env){const m=parseMacro(inst.vol_env);inst.vol_env='['+m.values.map(level).join(',')+(m.loopPoint>=0?'|'+m.loopPoint:'')+']';}
 }
 // Explicit per-note volume/slides need a reviewed gain conversion too.
 for(const ch of mixed.channels)for(const e of ch.events)for(const fx of e.effects??[])assert.ok(!['vol','volume','volslide'].includes(fx.type),'Explicit volume FX need game-mix review');
 return mixed;
}
export function prepareMusic(){
 for(const [name,expected]of [['hUGEDriver.lib','6c0a2664f7a6277293a9c1690f888dcecb086bdb9b9b4944831285bc5f9cac89'],['hUGEDriver.h','4c7b6bbcf5696661bc45af5ddd67e75ab70a227c5c63ebdeacc5dd692f33a36e']])assert.equal(hash(fs.readFileSync(path.join(ROOT,'third_party','hugedriver',name))),expected,'Pinned driver changed');
 const tracks=PLAN.tracks.map(t=>compileTrack(t));
 const lines=['// Generated by tools/music.mjs. No manual edits.','#ifndef MUSIC_CATALOG_H','#define MUSIC_CATALOG_H',`#define MUSIC_TRACK_COUNT ${tracks.length}`];
 writeChanged(path.join(ROOT,'build','gen','music_ids.h'),['// Generated stable names; catalog order may change.','#ifndef MUSIC_IDS_H','#define MUSIC_IDS_H',...PLAN.tracks.map((t,i)=>`#define MUSIC_${t.id.toUpperCase()} ${i}`),'#endif',''].join('\n'));
 PLAN.tracks.forEach(t=>lines.push(`extern const hUGESong_t ${t.id};`,`BANKREF_EXTERN(${t.id})`));
 // Generated switch keeps descriptors and bank relocations together in fixed ROM.
 lines.push('#define MUSIC_SELECT_TRACK(id) switch(id) {'+PLAN.tracks.map((t,i)=>`case ${i}: music_bank=BANK(${t.id}); music_song=&${t.id}; music_loop_frames=${t.rows*t.ticksPerRow}; break;`).join(' ')+'default: return; }','#endif');
 writeChanged(path.join(ROOT,'build','gen','music_catalog.h'),lines.join('\n')+'\n');
 return {sources:tracks.map(t=>t.cPath),library:path.join(ROOT,'third_party','hugedriver','hUGEDriver.lib'),include:path.join(ROOT,'third_party','hugedriver'),tracks:tracks.map(t=>t.summary)};
}
export function writeWav(file,pcm,rate=44100,channels=2){const data=Buffer.alloc(pcm.length*2);let peak=0,sum=0;for(let i=0;i<pcm.length;i++){const v=pcm instanceof Int16Array?pcm[i]:Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767);data.writeInt16LE(v,i*2);peak=Math.max(peak,Math.abs(v));sum+=v*v;}const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+data.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(channels,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*channels*2,28);h.writeUInt16LE(channels*2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);writeChanged(file,Buffer.concat([h,data]));return {peak:peak/32768,rms:Math.sqrt(sum/pcm.length)/32768,seconds:pcm.length/rate/channels};}
async function installTools(){try{console.log(findConverter());return;}catch(e){if(!e.message.includes('not found'))throw e;}assert.ok(['win32','linux'].includes(process.platform),'Windows and Linux tool archives are pinned; add a reviewed checksum for other hosts');const linux=process.platform==='linux',dest=path.join(ROOT,'tools','.music-cache'),target=path.join(dest,'tracker');fs.mkdirSync(target,{recursive:true});const archive=path.join(dest,'tracker.zip'),res=await fetch(linux?PLAN.tracker.linuxArchive:PLAN.tracker.archive);assert.ok(res.ok);const data=Buffer.from(await res.arrayBuffer());assert.equal(hash(data),linux?PLAN.tracker.linuxArchiveSha256:PLAN.tracker.archiveSha256);writeChanged(archive,data);if(linux){run('unzip',['-q','-o',archive,'-d',target]);fs.chmodSync(path.join(target,'uge2source'),0o755);}else run('powershell',['-NoProfile','-Command',`Expand-Archive -LiteralPath '${archive.replaceAll("'","''")}' -DestinationPath '${target.replaceAll("'","''")}' -Force`]);console.log(findConverter());}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [command='build',id]=process.argv.slice(2);if(command==='tools')await installTools();else{
  assert.ok(['build','check','preview'].includes(command),'Use build, check, preview or tools');const tracks=id?PLAN.tracks.filter(t=>t.id===id):PLAN.tracks;assert.ok(tracks.length,'Unknown track id');
  for(const t of tracks){const r=compileTrack(t,{compile:command!=='check',write:command!=='check'});if(command==='preview'){const options={sampleRate:44100,channels:2,duration:r.summary.seconds,bpm:r.summary.hardwareBpm,normalize:false};r.summary.preview=writeWav(path.join(ROOT,'build','music',`${t.id}.preview.wav`),renderSongToPCM(r.song,options));r.summary.stems=[];for(let ch=1;ch<=4;ch++)r.summary.stems.push(writeWav(path.join(ROOT,'build','music',`${t.id}.ch${ch}.wav`),renderSongToPCM(r.song,{...options,renderChannels:[ch]})));writeChanged(path.join(ROOT,'build','music',`${t.id}.json`),JSON.stringify(r.summary,null,2)+'\n');};console.log(JSON.stringify(r.summary));}
 }}catch(e){console.error('[music] '+e.message);process.exitCode=1;}
}
