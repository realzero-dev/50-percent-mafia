'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function harness(){
 const starts=[],events={},storage=new Map(),buffers=[],gains=[],musicCalls=[];let created=0;
 const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 class Audio{
  constructor(){created++;this.state='running';this.currentTime=10;this.destination={};this.sampleRate=44100}
  createGain(){const gain=param();gains.push(gain);return {gain,connect(){},disconnect(){}}}
  createBuffer(ch,n,rate){const samples=new Float32Array(n);buffers.push(samples);return {getChannelData(){return samples}}}
  createBufferSource(){return {connect(){},disconnect(){},start(at){starts.push(at)},stop(){}}}
  createOscillator(){return {type:'sine',frequency:param(),connect(){},disconnect(){},start(at){starts.push(at)},stop(){}}}
  resume(){this.state='running';return Promise.resolve()}
  suspend(){this.state='suspended';return Promise.resolve()}
 }
 const document={hidden:false,addEventListener(name,cb){events[name]=cb}},window={AudioContext:Audio,MafiaMusic:{createMusic:()=>({select:phase=>musicCalls.push(['select',phase]),duck:duration=>musicCalls.push(['duck',duration]),stop:()=>musicCalls.push(['stop'])})}};
 const sandbox={window,document,localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},setInterval:()=>1,clearInterval(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/sound.js'),'utf8'),sandbox);
 return {sound:window.MafiaSound,starts,storage,events,document,buffers,gains,musicCalls,get created(){return created}};
}
test('sound is opt-in, starts with a user toggle, and silent after mute or while hidden',()=>{
 const h=harness();assert.equal(h.sound.enabled,false);h.sound.play('vote');assert.equal(h.created,0);
 assert.equal(h.sound.toggle(),true);assert(h.starts.length>0);assert.equal(h.storage.get('mafia-audio'),'on');
 const n=h.starts.length;h.sound.phase('night');assert(h.starts.length>n);
 h.document.hidden=true;h.events.visibilitychange();const before=h.starts.length;h.sound.play('countdown');assert.equal(h.starts.length,before);
 h.document.hidden=false;h.events.visibilitychange();h.sound.toggle();assert.equal(h.sound.enabled,false);
 const final=h.starts.length;h.sound.play('notice');assert.equal(h.starts.length,final);
});
test('silent phase synchronization does not replay a phase cue, and countdown and notices have cues',()=>{
 const h=harness();h.sound.toggle();let n=h.starts.length;
 h.sound.phase('night',false);assert.equal(h.starts.length,n);
 h.sound.play('countdown');assert.equal(h.starts.length,n+1);
 n=h.starts.length;h.sound.play('notice');assert(h.starts.length>n);
});

test('coin toss uses a reusable metallic impact buffer, with larger output and safe peak',()=>{
 const h=harness();h.sound.toggle();assert.equal(h.gains[0].value,.82);
 h.sound.play('toss');assert.equal(h.buffers.length,1);
 const samples=h.buffers[0],rate=44100;assert(samples.length/rate>1.45);
 const peak=(a,b)=>samples.slice(Math.floor(a*rate),Math.floor(b*rate)).reduce((m,x)=>Math.max(m,Math.abs(x)),0);
 assert(peak(.005,.07)>.1);assert(peak(.76,.86)>.3);assert(peak(1.1,1.18)>.05);assert(peak(0,1.48)<.7);assert(peak(1.45,1.48)<.01);
 h.sound.play('reroll');assert.equal(h.buffers.length,1);h.sound.toggle();assert.equal(h.gains[0].value,0);
});

test('music integration respects mute, phase synchronization, effect ducking and background suspension',()=>{
 const h=harness();h.sound.phase('night',false);assert.deepEqual(h.musicCalls,[]);h.sound.toggle();assert(h.musicCalls.some(c=>c[0]==='select'&&c[1]==='night'));h.sound.phase('voteResult',false);assert(h.musicCalls.some(c=>c[0]==='select'&&c[1]==='voteResult'));h.sound.play('toss');assert(h.musicCalls.some(c=>c[0]==='duck'&&c[1]===1.5));h.document.hidden=true;h.events.visibilitychange();assert.deepEqual(h.musicCalls.at(-1),['stop']);h.document.hidden=false;h.events.visibilitychange();h.sound.toggle();assert.deepEqual(h.musicCalls.at(-1),['stop']);
});
