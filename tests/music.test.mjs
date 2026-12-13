import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseUGE} from '@beatbax/engine/import/uge/uge.reader';
import {bootToTitle,toSetup,startGame,served,settle,set16,FRAME_LIMIT,TITLE,PLAY,GAME_OVER,SELECT,SETUP} from './helpers.mjs';
import {PLAN,compileTrack,validateModel,gameMix} from '../tools/music.mjs';
const put=(e,n,v)=>e.write8(e.symbols.addr(n),v);
function audition(trackIndex=0){const e=bootToTitle().idle(20);put(e,'music_selected',trackIndex);put(e,'music_command',1);e.idle();return e;}
function effect(e,id){put(e,'music_effect',id);put(e,'music_command',3);e.idle();}

test('applause has separated clap attacks and a quieter finish rather than continuous noise',()=>{
 const e=bootToTitle();put(e,'music_command',2);e.idle(3);effect(e,16);
 const levels=[];
 while(e.v('sfx_busy')&4){levels.push(e.read8(0xff21)>>4);e.idle();assert.ok(levels.length<=73,'crowd releases its channel promptly');}
 const attacks=levels.filter((v,i)=>v>0&&(i===0||levels[i-1]===0));
 assert.ok(attacks.length>=8,'distinct claps survive the native stepper');
 assert.ok(levels.filter(v=>v===0).length>=24,'audible space between clap clusters');
 assert.ok(attacks.at(-1)<attacks[0],'crowd tapers off');
});

test('scene music starts automatically, carries through menus, changes for matches and mini games, and respects mute',()=>{
 const menu=PLAN.tracks.findIndex(t=>t.id==='stride_midi_melody'),match=PLAN.tracks.findIndex(t=>t.id==='under_the_lights');
 const e=bootToTitle();assert.equal(e.v('music_selected'),menu);assert.equal(e.v('music_active'),1);
 const before=e.v('music_frame','u16');settle(e.tap('START'),SETUP,'exhibition setup');settle(e.tap('START'),SELECT,'character select');
 assert.equal(e.v('music_selected'),menu);assert.ok(e.v('music_frame','u16')>before,'select does not restart menu music');
 settle(e.tap('A'),PLAY,'Futnet');assert.equal(e.v('music_selected'),match);
 put(e,'next_state',TITLE);settle(e.idle(),TITLE,'title');assert.equal(e.v('music_selected'),menu);
 e.tap('SELECT+B');assert.equal(e.v('music_active'),0);
 settle(e.tap('START'),SETUP,'muted setup');settle(e.tap('START'),SELECT,'muted select');settle(e.tap('A'),PLAY,'muted Futnet');assert.equal(e.v('music_active'),0,'mute persists through scene changes');
});

test('ROM mix reduces music without changing the editable master or cutting off volume programs',()=>{
 const {song}=compileTrack(PLAN.tracks[3],{compile:false,write:false}),original=structuredClone(song),mixed=gameMix(song);
 assert.deepEqual(song,original,'master remains unchanged');
 assert.equal(mixed.insts.chorus_lead.env,'gb:4,down,3');
 assert.equal(mixed.insts.brush_snare.env,'gb:4,down,1');
 const wave=JSON.parse(mixed.insts.rubber_bass.wave);assert.equal(Math.max(...wave)-Math.min(...wave),7);
 const program=JSON.parse(mixed.insts.background_swell.vol_env);assert.equal(Math.max(...program),2);assert.equal(program.at(-1),0);
 assert.deepEqual(mixed.channels,song.channels,'no notes, rhythm or loop edits');
});

test('crowd claps and slam effects retain full volume and give borrowed channels back',()=>{
 const e=audition(4);effect(e,16);assert.equal(e.v('music_sfx_mask'),8);assert.equal(e.read8(0xff21),0xa1);
 const count=e.v('sfx_played','u16');effect(e,1);assert.equal(e.v('sfx_played','u16'),count,'a kick cannot cut off the crowd');
 e.idle(80);assert.equal(e.v('music_sfx_mask'),0);
 effect(e,17);assert.equal(e.read8(0xff12),0x92);assert.equal(e.v('music_sfx_mask'),1);
 e.idle(18);assert.equal(e.read8(0xff12),0xe2,'charge builds across the freeze');
 effect(e,18);effect(e,19);assert.equal(e.v('music_sfx_mask'),9,'release owns pulse 1 and noise, wave bass stays free');
 assert.equal(e.read8(0xff21),0xf1);e.idle(40);assert.equal(e.v('music_sfx_mask'),0);
 assert.equal(e.v('music_selected'),4);assert.equal(e.v('music_loops','u16'),0,'effects do not restart music');
});

test('a complete music-on Futnet match meets the real frame deadline and restores music after scoring',()=>{
 const t=toSetup();t.tap('SELECT');assert.equal(t.v('you_ai'),1,'the AI plays your side (on the setup)');
 const e=startGame(t,0x1092);
 assert.equal(e.v('music_active'),1);assert.equal(e.v('music_selected'),PLAN.tracks.findIndex(t=>t.id==='under_the_lights'));
 let worst=0,frames=0,borrowed=0,returned=0,since=-1;
 while(e.v('game_state')===PLAY&&frames++<40000){
  const was=e.v('goal_timer');e.idle();
  if(!was&&e.v('goal_timer')&&since<0){since=0;if((e.v('music_sfx_mask')&10)===10)borrowed=1;}
  else if(since>=0&&++since===80&&!e.v('music_sfx_mask'))returned=1;
  if(e.v('game_state')===PLAY&&!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);
 }
 assert.ok(borrowed,'crowd and chime borrow noise and harmony');assert.ok(returned,'celebration returns its music channels');
 assert.equal(e.v('game_state'),GAME_OVER,'match reaches results');assert.ok(worst<FRAME_LIMIT,`music-on Futnet worst ${worst}/${FRAME_LIMIT}`);
 console.log({musicOnFutnetWorst:worst,limit:FRAME_LIMIT});
});

for(const track of PLAN.tracks)test('music sources resolve to four legal voices, a native tempo, equal loop lengths and repeatable UGE: '+track.title,()=>{
 const a=compileTrack(track,{compile:false}),b=compileTrack(track,{compile:false});
 assert.equal(a.summary.ugeSha256,b.summary.ugeSha256);
 assert.equal(a.summary.loopFrames,track.rows*track.ticksPerRow);assert.ok(a.summary.seconds>=track.minSeconds&&a.summary.seconds<=track.maxSeconds);
 assert.ok(a.summary.patterns<a.summary.orderReferences,'repeated patterns are shared');
 const invalid=structuredClone(a.song);invalid.channels[0].events[0].token='C1';assert.throws(()=>validateModel(invalid,track),/Out-of-range/);
 const wave=structuredClone(a.song);wave.insts.rubber_bass.wave='[0,1]';assert.throws(()=>validateModel(wave,track),/32 nibbles/);
 const macro=structuredClone(a.song);macro.insts.power_chug.arp_env='['+Array(32).fill(0).join(',')+']';assert.throws(()=>validateModel(macro,track),/at most 31 ticks/);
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
 const e=bootToTitle().idle(20);put(e,'music_command',2);e.idle();effect(e,4);const env=e.read8(0xff17);assert.equal(e.v('music_active'),0);
 put(e,'music_command',1);e.idle();assert.equal(e.read8(0xff17),env);assert.equal(e.v('hUGE_mute_mask')&2,2);
 put(e,'music_command',2);e.idle();assert.equal(e.v('music_active'),0);assert.equal(e.read8(0xff17),env,'stop does not silence the effect');
});

test('title music audition shortcut toggles without changing game options',()=>{
 const e=bootToTitle().idle(20),mode=e.v('game_mode'),ai=e.v('you_ai');
 assert.equal(e.v('music_active'),1,'menu starts with music');
 e.tap('SELECT+B');assert.equal(e.v('music_active'),0);assert.equal(e.v('game_mode'),mode);assert.equal(e.v('you_ai'),ai);
 e.tap('SELECT+B');assert.equal(e.v('music_active'),1);
});

test('active music preserves deterministic gameplay and remains inside the full frame budget',()=>{
 const a=served(startGame()),b=served(startGame());put(a,'music_command',2);a.idle();b.idle();
 const pads=['A','RIGHT','RIGHT+A','UP','LEFT+B','DOWN',''];let onWorst=0,offWorst=0;
 for(let i=0;i<1500;i++){const pad=pads[Math.floor(i/25)%pads.length];a.hold(pad,1);b.hold(pad,1);onWorst=Math.max(onWorst,b.lastFrameCycles);offWorst=Math.max(offWorst,a.lastFrameCycles);}
 for(const name of ['ball_x','ball_y','pl_x','pl_y'])assert.equal(a.v(name,'i16'),b.v(name,'i16'),name+' is unchanged by playback');
 assert.ok(onWorst<FRAME_LIMIT,`music-on worst frame ${onWorst}/${FRAME_LIMIT}`);
 fs.mkdirSync('build/music',{recursive:true});fs.writeFileSync('build/music/frame-budget.json',JSON.stringify({frames:1500,onWorst,offWorst,limit:FRAME_LIMIT},null,2));
});

// Compare all quoted phrases to the supplied MIDI, including both chorus repeats.
test('MIDI arrangement preserves every quoted chorus and verse note, gate and rest',()=>{
 const ref=JSON.parse(fs.readFileSync('music/references/six-bar-midi.json'));
 const t=PLAN.tracks.find(t=>t.id==='stride_midi_melody');compileTrack(t,{compile:false});
 const uge=parseUGE(fs.readFileSync('music/exports/stride_midi_melody.uge'));
 for(const [voice,channel]of [['melody','duty1'],['bass','wave']]){
  const allNotes=[],allGates=[];let active=null;
  for(let row=0;row<t.rows;row++){
   const id=uge.orders[channel][Math.floor(row/16)],c=uge.patterns.find(p=>p.index===id).rows[row%16];
   // Wave plays an octave below pulse for the same period; BeatBax compensates.
   if(c.note<90){active=c.note+(channel==='wave'?24:36);allNotes.push({row,midi:active});}
   if(c.effectCode===14&&c.effectParam===0)active=null;
   allGates.push(active);
  }
  for(const [phrase,range]of [['chorus',ref.chorusRows],['verse',ref.verseRows]]){
   const [lo,hi]=range,length=hi-lo,notes=ref[voice].filter(n=>n.row>=lo&&n.row<hi);
   const expected=notes.map(n=>({row:n.row-lo,midi:n.midi})),expectedGates=Array(length).fill(null);
   notes.forEach((n,i)=>{const end=Math.min(n.row+n.gateRows,notes[i+1]?.row??hi,hi);for(let r=n.row;r<end;r++)expectedGates[r-lo]=n.midi;});
   for(const start of t.midiReference[phrase+'Starts']){
    const actual=allNotes.filter(n=>n.row>=start&&n.row<start+length).map(n=>({row:n.row-start,midi:n.midi}));
    assert.deepEqual(actual,expected,`${voice} ${phrase} at ${start}: pitches and attacks`);
    assert.deepEqual(allGates.slice(start,start+length),expectedGates,`${voice} ${phrase} at ${start}: gates and rests`);
   }
  }
 }
 for(const section of t.sections.filter(s=>s[0].includes('chorus x2')||s[0]==='Chorus x2')){
  assert.equal(section[2]-section[1],128,'two four-bar chorus phrases');
  assert.ok(t.midiReference.chorusStarts.includes(section[1]));
  assert.ok(t.midiReference.chorusStarts.includes(section[1]+64));
 }
});

test('expanded MIDI arrangement swells the background pulse and changes verse/chorus duty in the actual APU',()=>{
 const index=PLAN.tracks.findIndex(t=>t.id==='stride_midi_melody'),t=PLAN.tracks[index],e=audition(index),levels=[];
 for(let i=0;i<64;i++){levels.push(e.read8(0xff17)>>4);e.idle();}
 const peak=Math.max(...levels),at=levels.indexOf(peak);
 assert.equal(peak,2,'ROM background swell is halved from the listening master');
 assert.ok(levels.slice(0,at).some(v=>v<peak),'background rises');
 assert.ok(levels.slice(at+1).some(v=>v===0),'background falls back to silence');
 const verse=t.midiReference.verseStarts[0]*t.ticksPerRow+1;
 e.idle(verse-e.v('music_frame','u16'));assert.equal(e.read8(0xff11)&0xc0,0x40,'verse uses 25% duty');
 const chorus=(t.midiReference.chorusStarts[0]+2)*t.ticksPerRow+1;
 e.idle(chorus-e.v('music_frame','u16'));assert.equal(e.read8(0xff11)&0xc0,0x80,'chorus uses fuller 50% duty');
});


test('tournament cue keeps the bass moving through genuine lead breaks',()=>{
 const t=PLAN.tracks.find(t=>t.id==='under_the_lights'),{song}=compileTrack(t,{compile:false});
 const lead=song.channels.find(c=>c.id===1).events,bass=song.channels.find(c=>c.id===3).events;
 let quietBars=0;
 for(let row=0;row<t.rows;row+=16){
  if(lead.slice(row,row+16).every(e=>e.type==='rest'))quietBars++;
  assert.ok(bass.slice(row,row+16).some(e=>e.type==='note'),'bass anchors bar '+(row/16+1));
 }
 assert.ok(quietBars>=8,'instrumental passages give the foreground melody room to breathe');
 assert.ok(t.rows*t.ticksPerRow/59.7275>100,'a developed tournament loop');
});
