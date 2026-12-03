import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseUGE} from '@beatbax/engine/import/uge/uge.reader';
import {bootToTitle,startGame,served,FRAME_LIMIT} from './helpers.mjs';
import {PLAN,compileTrack,validateModel} from '../tools/music.mjs';
const put=(e,n,v)=>e.write8(e.symbols.addr(n),v);
function audition(trackIndex=0){const e=bootToTitle().idle(20);put(e,'music_selected',trackIndex);put(e,'music_command',1);e.idle();return e;}
function effect(e,id){put(e,'music_effect',id);put(e,'music_command',3);e.idle();}

for(const track of PLAN.tracks)test('music sources resolve to four legal voices, a native tempo, equal loop lengths and repeatable UGE: '+track.title,()=>{
 const a=compileTrack(track,{compile:false}),b=compileTrack(track,{compile:false});
 assert.equal(a.summary.ugeSha256,b.summary.ugeSha256);
 assert.equal(a.summary.loopFrames,track.rows*track.ticksPerRow);assert.ok(a.summary.seconds>45&&a.summary.seconds<60);
 assert.ok(a.summary.patterns<a.summary.orderReferences,'repeated patterns are shared');
 const invalid=structuredClone(a.song);invalid.channels[0].events[0].token='C1';assert.throws(()=>validateModel(invalid,track),/Out-of-range/);
 const wave=structuredClone(a.song);wave.insts.rubber_bass.wave='[0,1]';assert.throws(()=>validateModel(wave,track),/32 nibbles/);
 const fx=structuredClone(a.song);fx.channels[0].events[0].effects=[{type:'retrig',params:[2]}];assert.throws(()=>validateModel(fx,track),/Unsupported/);
});

for(const [trackIndex,track] of PLAN.tracks.entries())test('music loops in the actual driver twice with all four voices and bank restoration: '+track.title,()=>{
 const e=audition(trackIndex),driver=e.symbols.get('hUGE_dosound'),mute=e.symbols.addr('hUGE_mute_mask');
 assert.equal(driver.bank,0,'established driver is always visible');
 assert.ok(e.v('music_bank')>0,'song lives in a switchable ROM bank');
 let heard=0;
 for(let i=1;i<track.rows*track.ticksPerRow*2;i++){e.idle();heard|=e.read8(0xff26)&15;}
 assert.equal(e.v('music_loops','u16'),2);assert.equal(e.v('music_frame','u16'),0);assert.equal(heard,15);
 // These offsets are pinned hUGEDriver 6.1.3's RAM layout (see vendored asm).
 assert.equal(e.read8(mute+2),0,'driver tick wrapped');assert.equal(e.read8(mute+5),0,'driver row wrapped');assert.equal(e.read8(mute+6),0,'driver order wrapped');
 assert.equal(e.v('music_sfx_mask'),0);assert.equal(e.v('hUGE_mute_mask'),0);
});

test('sound effects borrow only their own voices, retain priority and return music without restarting',()=>{
 const e=audition();e.idle(20);const beginning=e.v('music_frame','u16');
 effect(e,3);assert.equal(e.v('music_sfx_mask'),1);assert.equal(e.v('hUGE_mute_mask'),1);assert.equal(e.read8(0xff12),0xf6);
 e.idle(2);assert.equal(e.read8(0xff12),0xf6,'music never overwrites the owned pulse envelope');
 effect(e,1);assert.equal(e.v('music_sfx_mask'),9,'noise is native channel 4, not wave');
 const played=e.v('sfx_played','u16');effect(e,2);assert.equal(e.v('sfx_played','u16'),played,'low-priority touch cannot steal kick');
 effect(e,4);assert.equal(e.v('music_sfx_mask')&2,2);const before=e.v('sfx_played','u16');effect(e,0);assert.equal(e.v('sfx_played','u16'),before,'goal chime has priority over start chime');
 let live=0;for(let i=0;i<120;i++){e.idle();if(!e.v('music_sfx_mask'))live|=e.read8(0xff26)&11;}
 assert.equal(e.v('music_sfx_mask'),0);assert.equal(e.v('hUGE_mute_mask'),0);assert.equal(live,11,'both pulses and noise resume on subsequent notes');
 assert.ok(e.v('music_frame','u16')>beginning,'song timeline continues through effects');
});

test('starting and stopping music preserves an already sounding effect',()=>{
 const e=bootToTitle().idle(20);effect(e,4);const env=e.read8(0xff17);assert.equal(e.v('music_active'),0);
 put(e,'music_command',1);e.idle();assert.equal(e.read8(0xff17),env);assert.equal(e.v('hUGE_mute_mask')&2,2);
 put(e,'music_command',2);e.idle();assert.equal(e.v('music_active'),0);assert.equal(e.read8(0xff17),env,'stop does not silence the effect');
});

test('title music audition shortcut toggles without changing game options',()=>{
 const e=bootToTitle().idle(20),mode=e.v('game_mode'),ai=e.v('you_ai');
 e.tap('SELECT+B');assert.equal(e.v('music_active'),1);assert.equal(e.v('game_mode'),mode);assert.equal(e.v('you_ai'),ai);
 e.tap('SELECT+B');assert.equal(e.v('music_active'),0);
});

test('active music preserves deterministic gameplay and remains inside the full frame budget',()=>{
 const a=served(startGame()),b=served(startGame());put(b,'music_command',1);
 const pads=['A','RIGHT','RIGHT+A','UP','LEFT+B','DOWN',''];let onWorst=0,offWorst=0;
 for(let i=0;i<1500;i++){const pad=pads[Math.floor(i/25)%pads.length];a.hold(pad,1);b.hold(pad,1);onWorst=Math.max(onWorst,b.lastFrameCycles);offWorst=Math.max(offWorst,a.lastFrameCycles);}
 for(const name of ['ball_x','ball_y','pl_x','pl_y'])assert.equal(a.v(name,'i16'),b.v(name,'i16'),name+' is unchanged by playback');
 assert.ok(onWorst<FRAME_LIMIT,`music-on worst frame ${onWorst}/${FRAME_LIMIT}`);
 fs.mkdirSync('build/music',{recursive:true});fs.writeFileSync('build/music/frame-budget.json',JSON.stringify({frames:1500,onWorst,offWorst,limit:FRAME_LIMIT},null,2));
});

// This fixture is the supplied MIDI's pitches/onsets, not an expectation
// transcribed from the BAX arrangement. Check the actual tracker export too.
test('MIDI arrangement preserves all chorus and verse melody and bass notes on the sixteenth grid',()=>{
 const ref=JSON.parse(fs.readFileSync('music/references/six-bar-midi.json'));
 const t=PLAN.tracks.find(t=>t.id==='stride_midi_melody');compileTrack(t,{compile:false});
 const uge=parseUGE(fs.readFileSync('music/exports/stride_midi_melody.uge'));
 for(const [voice,channel]of [['melody','duty1'],['bass','wave']]){
  const expected=ref[voice].map(n=>({row:n.row,midi:n.midi})),actual=[],gates=[];let active=null;
  for(let row=0;row<ref.rows;row++){
   const id=uge.orders[channel][Math.floor(row/16)],c=uge.patterns.find(p=>p.index===id).rows[row%16];
   // The wave APU is one octave below pulse for a shared period. BeatBax
   // compensates by adding 12 to UGE wave indices (ugeWriter.js).
   if(c.note<90){active=c.note+(channel==='wave'?24:36);actual.push({row,midi:active});}
   if(c.effectCode===14&&c.effectParam===0)active=null;
   gates.push(active);
  }
  assert.deepEqual(actual,expected,voice+' pitches and attack positions');
  const expectedGates=Array(ref.rows).fill(null);
  ref[voice].forEach((n,i)=>{const end=Math.min(n.row+n.gateRows,ref[voice][i+1]?.row??ref.rows);for(let r=n.row;r<end;r++)expectedGates[r]=n.midi;});
  assert.deepEqual(gates,expectedGates,voice+' held notes, retriggers and rests');
 }
});
