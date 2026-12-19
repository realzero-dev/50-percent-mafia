'use strict';
/* Original prerecorded score, Web Audio gapless loops and phase crossfades. */
(function(root){
 const TRACKS=Object.freeze({day:'/music/day.mp3',night:'/music/night.mp3',vote:'/music/vote.mp3',judgment:'/music/judgment.mp3'});
 function trackForPhase(phase){
  if(phase==='ended')return null;
  if(phase==='night'||phase==='nightResult')return 'night';
  if(phase==='vote'||phase==='voteResult')return 'vote';
  if(phase==='judgment')return 'judgment';
  return 'day';
 }
 const LEVEL=.56,CROSSFADE=.72;
 function createMusic(ctx,destination,loader){
  const bus=ctx.createGain();bus.gain.value=LEVEL;bus.connect(destination);
  const cache=new Map(),loading=new Map(),voices=new Set(),failed=new Map();
  let desired=null,revision=0,current=null,pending=null;
  const load=loader||async function(key){
   const response=await fetch(TRACKS[key]+'?v='+(key==='vote'?'0.5.16':'0.5.15'),{cache:'force-cache'});
   if(!response.ok)throw Error('Music unavailable');
   return ctx.decodeAudioData(await response.arrayBuffer());
  };
  function getBuffer(key){
   if(cache.has(key)){const b=cache.get(key);cache.delete(key);cache.set(key,b);return Promise.resolve(b)}
   if(loading.has(key))return loading.get(key);
   const req=Promise.resolve().then(()=>load(key)).then(buffer=>{
    if(!buffer||!Number.isFinite(buffer.duration)||buffer.duration<=0)throw Error('Invalid music asset');
    cache.set(key,buffer);
    // Limit decoded PCM memory on landscape mobile WebViews. Compressed assets are browser-cached.
    while(cache.size>2)cache.delete(cache.keys().next().value);
    return buffer;
   }).finally(()=>loading.delete(key));
   loading.set(key,req);return req;
  }
  function disconnect(voice){
   if(!voices.delete(voice))return;
   try{voice.source.disconnect();voice.gain.disconnect()}catch{}
   if(current===voice)current=null;
  }
  function fadeOut(voice){
   if(!voice||voice.retiring)return;
   voice.retiring=true;
   const at=ctx.currentTime,param=voice.gain.gain,value=Math.min(1,Math.max(0,(at-voice.start)/CROSSFADE));
   param.cancelScheduledValues(at);param.setValueAtTime(value,at);param.linearRampToValueAtTime(0,at+CROSSFADE);
   try{voice.source.stop(at+CROSSFADE+.03)}catch{disconnect(voice)}
  }
  function select(phase){
   const key=trackForPhase(phase);
   if(key===desired&&(pending||current?.key===key||key===null))return pending||Promise.resolve();
   if(key===null){desired=null;revision++;pending=null;fadeOut(current);current=null;return Promise.resolve()}
   if(ctx.state!=='running')return Promise.resolve();
   if(failed.get(key)>Date.now())return Promise.resolve();
   desired=key;const request=++revision;
   pending=getBuffer(key).then(buffer=>{
    if(request!==revision||desired!==key||ctx.state!=='running')return;
    if(current?.key===key)return;
    const at=ctx.currentTime,gain=ctx.createGain(),source=ctx.createBufferSource();
    gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(1,at+CROSSFADE);
    source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(bus);
    const voice={key,source,gain,start:at,retiring:false};voices.add(voice);
    source.onended=()=>disconnect(voice);
    source.start(at);
    fadeOut(current);current=voice;failed.delete(key);
   }).catch(()=>{
    if(request===revision){
     failed.set(key,Date.now()+6000);
     fadeOut(current);current=null;
    }
   }).finally(()=>{if(request===revision)pending=null});
   return pending;
  }
  function stop(){
   desired=null;revision++;pending=null;current=null;
   for(const voice of [...voices]){
    try{voice.source.stop()}catch{}
    disconnect(voice);
   }
   bus.gain.cancelScheduledValues(ctx.currentTime);bus.gain.setValueAtTime(LEVEL,ctx.currentTime);
  }
  function duck(duration=1.3){
   if(!current||ctx.state!=='running')return;
   const at=ctx.currentTime,p=bus.gain;
   if(typeof p.cancelAndHoldAtTime==='function')p.cancelAndHoldAtTime(at);
   else{const value=p.value;p.cancelScheduledValues(at);p.setValueAtTime(value,at)}
   p.linearRampToValueAtTime(LEVEL*.42,at+.075);
   p.setValueAtTime(LEVEL*.42,at+Math.max(.15,duration));
   p.linearRampToValueAtTime(LEVEL,at+Math.max(.15,duration)+.48);
  }
  return {select,stop,duck};
 }
 const api={TRACKS,trackForPhase,createMusic};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaMusic=api;
})(typeof window!=='undefined'?window:null);
