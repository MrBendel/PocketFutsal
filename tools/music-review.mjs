// Capture the actual game APU between driver-tick boundaries, not a new synth.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {build,checkBank0,checkRam} from './build.mjs';
import {ROOT,PLAN,writeWav,writeChanged,compileTrack} from './music.mjs';
import {boot,bootToTitle,settle,startGame,served,TITLE} from '../tests/helpers.mjs';
const args=process.argv.slice(2),selectedId=args[0]&&!args[0].startsWith('--')?args[0]:null;
const tracks=selectedId?PLAN.tracks.filter(t=>t.id===selectedId):PLAN.tracks;assert.ok(tracks.length,'Unknown track');
assert.ok(build({quiet:true}).ok,'Game build failed');

const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const rom=path.join(ROOT,'build','pocketfutsal.gb'),romSha256=sha(fs.readFileSync(rom));
for(const track of tracks){
const id=track.id,summary=compileTrack(track).summary;
function record(withEffects){
 const e=bootToTitle().idle(20),entry=e.symbols.addr('hUGE_dosound'),chunks=[],cycles=[];
 e.write8(e.symbols.addr('music_selected'),PLAN.tracks.indexOf(track));
 e.write8(e.symbols.addr('music_command'),1);
 e.gb.step_to(entry);e.audio(); // discard boot audio and align to the first note
 const cues=new Map([[120,1],[122,2],[240,4],[242,0],[360,3],[365,1],[366,2],[600,8],[800,7],[1000,15],[1200,16],[1350,17],[1374,18],[1375,19]]);
 for(let f=0;f<summary.loopFrames;f++){
  if(withEffects&&cues.has(f)){e.write8(e.symbols.addr('music_effect'),cues.get(f));e.write8(e.symbols.addr('music_command'),3);}
  const regs=e.gb.registers(),sp=regs.sp;regs.free();e._snap=null;
  const after=e.read16(sp);cycles.push(Number(e.gb.step_to(after)));
  e.gb.step_to(entry); // run the rest of the real game until its next audio tick
  chunks.push(e.audio().samples.slice());
 }
 e._snap=null;const mask=e.symbols.addr('hUGE_mute_mask');
 assert.equal(e.read8(mask+5),0,'Actual hUGE row wraps');assert.equal(e.read8(mask+6),0,'Actual hUGE order wraps');
 const pcm=new Int16Array(chunks.reduce((n,c)=>n+c.length,0));let at=0;for(const c of chunks){pcm.set(c,at);at+=c.length;}
 const settings=e.audio(),file=path.join(ROOT,'build','music',`${id}.${withEffects?'sfx-demo':'hardware'}.wav`);
 // Same fixed Boytacean gain as web/app.js; raw samples are not full-scale PCM16.
 const audio=writeWav(file,Float32Array.from(pcm,n=>n/48),settings.rate,settings.channels);
 audio.emulatorRawSampleFullScale=48;
 assert.ok(audio.rms>.001,'Hardware capture must not be silent');
 return {file:path.relative(ROOT,file),...audio,frames:summary.loopFrames,sampleRate:settings.rate,channels:settings.channels,driverAverageCycles:cycles.reduce((a,b)=>a+b,0)/cycles.length,driverWorstCycles:Math.max(...cycles),driverWorstPercentOfDoubleSpeedFrame:Math.max(...cycles)/140448*100};
}
function romMetrics(file){const noi=file.replace(/\.gb$/i,'.noi'),text=fs.readFileSync(noi,'utf8');let used=0;for(const m of text.matchAll(/^DEF l__(\S+) 0x([0-9a-f]+)/gim))if(/^(CODE(?:_\d+)?|HOME|BASE|LIT|HEADER.*|GSINIT|GSFINAL|INITIALIZER)$/.test(m[1]))used+=parseInt(m[2],16);return {romBytes:fs.statSync(file).size,usedROMSectionsBytes:used,fixedBankBytes:checkBank0(noi).used,staticRamEnd:checkRam(noi).end};}
const hardware=record(false);console.log(JSON.stringify({hardware}));
const effects=record(true);console.log(JSON.stringify({effects}));
const metrics={source:'Actual Boytacean CGB emulation of the game ROM and official hUGEDriver 6.1.3',romSha256,ugeSha256:summary.ugeSha256,...summary,hardware,effects,memory:romMetrics(rom)};
const frameFile=path.join(ROOT,'build','music','frame-budget.json');if(fs.existsSync(frameFile))metrics.frameBudget=JSON.parse(fs.readFileSync(frameFile));
const baseAt=args.indexOf('--baseline');if(baseAt>=0){const file=path.resolve(args[baseAt+1]);metrics.baseline=romMetrics(file);metrics.delta={romBytes:metrics.memory.romBytes-metrics.baseline.romBytes,usedROMSectionsBytes:metrics.memory.usedROMSectionsBytes-metrics.baseline.usedROMSectionsBytes,fixedBankBytes:metrics.memory.fixedBankBytes-metrics.baseline.fixedBankBytes,staticRamBytes:metrics.memory.staticRamEnd-metrics.baseline.staticRamEnd};
 const e=served(startGame(settle(boot({rom:file}),TITLE))),pads=['A','RIGHT','RIGHT+A','UP','LEFT+B','DOWN',''];let worst=0;for(let i=0;i<1500;i++){e.hold(pads[Math.floor(i/25)%pads.length],1);worst=Math.max(worst,e.lastFrameCycles);}metrics.baseline.worstGameplayFrameCycles=worst;
}
const object=path.join(ROOT,'build','obj',`gen__music_${id}.o`);if(fs.existsSync(object))metrics.songROMBytes=[...fs.readFileSync(object,'utf8').matchAll(/^A _CODE_\d+ size ([0-9a-f]+)/gim)].reduce((n,m)=>n+parseInt(m[1],16),0);
writeChanged(path.join(ROOT,'build','music',`${id}.hardware.json`),JSON.stringify(metrics,null,2)+'\n');
console.log(JSON.stringify({review:path.join(ROOT,'build','music',`${id}.hardware.json`),memory:metrics.memory,delta:metrics.delta,frameBudget:metrics.frameBudget,songROMBytes:metrics.songROMBytes}));

}

// A short native APU audition, without music, so a noisy SFX can be judged directly.
const applause=bootToTitle(),chunks=[];
applause.write8(applause.symbols.addr('music_command'),2);applause.idle(3);applause.audio();
applause.write8(applause.symbols.addr('music_effect'),16);
applause.write8(applause.symbols.addr('music_command'),3);
for(let f=0;f<100;f++){applause.idle();chunks.push(applause.audio().samples.slice());}
const pcm=Float32Array.from(chunks.flatMap(c=>Array.from(c)),n=>n/48),settings=applause.audio();
console.log(JSON.stringify({applause:writeWav(path.join(ROOT,'build','music','score-applause.wav'),pcm,settings.rate,settings.channels)}));
