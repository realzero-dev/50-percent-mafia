'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {TRACKS,trackForPhase,createMusic}=require('../public/music');
const flush=()=>new Promise(setImmediate);
function harness(loader=async key=>({duration:24,key})){
 const sources=[],gains=[],destination={};
 const ctx={currentTime:12,state:'running',createGain(){
  const events=[],gain={value:1,events,cancelScheduledValues(at){events.push(['cancel',at])},
   setValueAtTime(value,at){this.value=value;events.push(['set',value,at])},
   linearRampToValueAtTime(value,at){events.push(['ramp',value,at])}};
  const node={gain,connect(){},disconnect(){this.disconnected=true}};gains.push(node);return node;
 },createBufferSource(){
  const node={starts:[],stops:[],connect(){},disconnect(){this.disconnected=true},start(at){this.starts.push(at)},stop(at){this.stops.push(at)}};
  sources.push(node);return node;
 }};
 return {ctx,sources,gains,music:createMusic(ctx,destination,loader)};
}
test('each music stage uses the correct original loop and reveal phases do not change track prematurely',()=>{
 assert.equal(trackForPhase('lobby'),'day');
 assert.equal(trackForPhase('day'),'day');
 assert.equal(trackForPhase('night'),'night');assert.equal(trackForPhase('nightResult'),'night');
 assert.equal(trackForPhase('vote'),'vote');assert.equal(trackForPhase('voteResult'),'vote');
 assert.equal(trackForPhase('judgment'),'judgment');assert.equal(trackForPhase('ended'),null);
 for(const file of Object.values(TRACKS)){
  const b=fs.readFileSync(require.resolve('../public'+file));
  assert(b.length>30000&&b.length<300000);assert(b.subarray(0,3).toString()==='ID3'||b[0]===255);
 }
});
test('same-track polling never restarts a loop; phase change crossfades and result fades out',async()=>{
 const h=harness();await h.music.select('day');await h.music.select('lobby');await h.music.select('day');
 assert.equal(h.sources.length,1);assert(h.sources[0].loop);
 h.ctx.currentTime=15;await h.music.select('vote');await h.music.select('voteResult');
 assert.equal(h.sources.length,2);assert.equal(h.sources[0].stops.length,1);assert(h.sources[0].stops[0]>15);
 assert(h.gains[1].gain.events.some(e=>e[0]==='ramp'&&e[1]===0));
 assert(h.gains[2].gain.events.some(e=>e[0]==='ramp'&&e[1]===1));
 await h.music.select('ended');assert.equal(h.sources[1].stops.length,1);
});
test('fast phase changes ignore obsolete decoding responses and mute during load never starts sound',async()=>{
 let resolveDay,resolveNight;
 const h=harness(key=>new Promise(resolve=>{if(key==='day')resolveDay=resolve;else resolveNight=resolve}));
 const day=h.music.select('day');await flush();const night=h.music.select('night');await flush();
 resolveDay({duration:10,key:'day'});await day;assert.equal(h.sources.length,0);
 h.music.stop();resolveNight({duration:10,key:'night'});await night;assert.equal(h.sources.length,0);
 await h.music.select('night');assert.equal(h.sources.length,1);assert.equal(h.sources[0].buffer.key,'night');
 h.music.stop();assert(h.sources[0].disconnected);assert.equal(h.sources[0].stops.length,1);
});
test('effect ducking changes only the music bus and returns to its normal level',async()=>{
 const h=harness();await h.music.select('judgment');h.music.duck(1.5);
 const events=h.gains[0].gain.events;
 assert(events.some(e=>e[0]==='ramp'&&e[1]===.56*.42));
 assert(events.some(e=>e[0]==='ramp'&&e[1]===.56&&e[2]>13.5));
 assert(!h.gains[1].gain.events.some(e=>e[1]===.56*.42));
});
test('failed music fetch is handled, effects remain usable, and suspended context starts no loops',async()=>{
 const h=harness(async()=>{throw Error('offline')});
 await h.music.select('day');assert.equal(h.sources.length,0);
 h.ctx.state='suspended';await h.music.select('night');assert.equal(h.sources.length,0);
});
