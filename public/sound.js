'use strict';
/* Original, generated sound palette. No external audio, recordings or dependencies. */
(function(){
 let ctx=null,master=null,enabled=false,musicTimer=null,step=0,mode='day',epoch=0,resuming=null;
 const active=new Set();
 try{enabled=localStorage.getItem('mafia-audio')==='on'}catch{}
 const patterns={
  click:[[520,0,.09,.052,'triangle']],
  dawn:[[293.66,0,.50,.085,'triangle'],[440,.10,.60,.078],[587.33,.24,.82,.075],[880,.36,.44,.03,'sine']],
  vote:[[440,0,.36,.090,'triangle'],[440,.17,.30,.070,'triangle'],[659.25,.37,.55,.055,'triangle']],
  judgment:[[196,0,.84,.12,'triangle'],[293.66,.18,.72,.075,'sine'],[391.99,.25,.85,.045]],
  night:[[293.66,0,.62,.08],[196,.15,.78,.075],[130.81,.31,.95,.065]],
  nightEnd:[[196,0,.45,.045],[293.66,.20,.60,.045]],
  toss:[[840,0,.10,.085,'triangle',450],[1120,.23,.09,.070,'triangle',550],[980,.53,.10,.07,'triangle',430],[680,.83,.13,.08,'triangle',260],[290,1.18,.16,.065,'triangle',150]],
  mayor:[[261.63,0,.48,.085,'triangle'],[329.63,.17,.42,.075],[392,.30,.55,.06,'triangle']],
  reroll:[[520,0,.14,.08,'triangle'],[940,.16,.13,.09,'triangle',410],[1200,.42,.10,.075,'triangle',530],[770,.72,.14,.07,'triangle',290],[350,1.10,.18,.07,'triangle',160]],
  success:[[493.88,0,.24,.1,'triangle'],[622.25,.13,.28,.095,'triangle'],[739.99,.26,.48,.075,'triangle']],
  fail:[[330,0,.25,.09,'triangle'],[246.94,.16,.55,.07,'triangle']],
  verdictAlive:[[392,0,.42,.09,'triangle'],[523.25,.12,.5,.08],[659.25,.24,.75,.09,'triangle']],
  verdictDead:[[196,0,.42,.10,'triangle'],[146.83,.19,.72,.09],[98,.29,.92,.065]],
  notice:[[660,0,.13,.05,'sine'],[784,.13,.22,.045,'sine']],
  news:[[392,0,.21,.07,'triangle'],[523.25,.12,.21,.065,'triangle'],[659.25,.24,.30,.055,'triangle']],
  morning:[[392,0,.25,.06],[523.25,.14,.40,.06]],
  countdown:[[850,0,.085,.048,'triangle']],
  countdownLast:[[1050,0,.15,.063,'triangle']],
  win:[[392,0,.3,.095,'triangle'],[523.25,.16,.3,.095],[659.25,.32,.3,.095],[783.99,.48,.8,.095,'triangle']],
  loss:[[293.66,0,.4,.09],[220,.2,.5,.09],[146.83,.4,.9,.08]]
 };
 function resume(){
  if(!ctx||ctx.state==='running')return Promise.resolve();
  if(!resuming)resuming=ctx.resume().catch(()=>{}).finally(()=>resuming=null);
  return resuming;
 }
 function start(){
  if(!enabled)return false;
  try{
   if(!ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;ctx=new Audio();master=ctx.createGain();master.connect(ctx.destination)}
   master.gain.value=.36;resume();
   if(!musicTimer){musicTimer=setInterval(ambience,4300);if(ctx.state==='running')ambience()}
   return true;
  }catch{return false}
 }
 function tone(hz,delay,len,volume=.12,type='sine',to=null){
  if(!enabled||!ctx||!master||ctx.state!=='running'||document.hidden)return;
  const at=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,at);
  if(to)o.frequency.exponentialRampToValueAtTime(to,at+len);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(volume,at+Math.min(.022,len*.3));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(master);
  active.add(o);o.onended=()=>{active.delete(o);o.disconnect();g.disconnect()};o.start(at);o.stop(at+len+.025);
 }
 function ambience(){
  if(!enabled||document.hidden||mode==='ended')return;
  const notes=mode==='night'?[146.83,174.61,196,130.81,164.81,110]:mode==='judgment'?[130.81,155.56,196,130.81]:mode==='vote'?[196,293.66,220,261.63]:[196,246.94,293.66,329.63,220,261.63];
  const n=notes[step++%notes.length];
  tone(n/2,0,3.5,.032);tone(n,0,2.5,.022,'triangle');tone(n*1.5,.8,2.1,.014,'sine');tone(notes[step%notes.length]*2,1.65,.8,.010);
 }
 function play(name){
  if(!enabled||document.hidden||!start())return;
  const current=epoch,emit=()=>{if(current!==epoch||!enabled||document.hidden||ctx.state!=='running')return;for(const note of patterns[name]||patterns.click)tone(...note)};
  if(ctx.state==='running')emit();else resume().then(emit);
 }
 function stopNotes(){
  for(const o of active){try{o.stop()}catch{}}
  active.clear();
 }
 function toggle(){
  enabled=!enabled;epoch++;try{localStorage.setItem('mafia-audio',enabled?'on':'off')}catch{}
  if(enabled){start();play('click')}
  else{clearInterval(musicTimer);musicTimer=null;if(ctx&&master){master.gain.value=0;stopNotes();ctx.suspend().catch(()=>{})}}
  return enabled;
 }
 document.addEventListener('pointerdown',()=>{if(enabled)start()},{passive:true});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){epoch++;stopNotes();if(ctx)ctx.suspend().catch(()=>{})}
  else if(enabled&&ctx)start();
 });
 window.MafiaSound={get enabled(){return enabled},toggle,play,phase(phase,announce=true){
  const next=phase==='night'||phase==='nightResult'?'night':phase==='judgment'?'judgment':phase==='vote'?'vote':phase==='ended'?'ended':'day';
  if(next!==mode){mode=next;step=0}
  if(!announce)return;
  const cue={day:'dawn',vote:'vote',judgment:'judgment',night:'night',nightResult:'nightEnd'}[phase];if(cue)play(cue);
 }};
})();
