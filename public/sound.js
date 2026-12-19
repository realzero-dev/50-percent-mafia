'use strict';
/* Original, generated sound palette. No external audio, recordings or dependencies. */
(function(){
 let ctx=null,master=null,enabled=false,musicTimer=null,step=0,night=false;
 try{enabled=localStorage.getItem('mafia-audio')==='on'}catch{}
 function start(){
   if(!enabled)return false;
   try{
     if(!ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;ctx=new Audio();master=ctx.createGain();master.gain.value=.36;master.connect(ctx.destination)}
     if(ctx.state==='suspended')ctx.resume().catch(()=>{});
     if(!musicTimer){musicTimer=setInterval(ambience,4300);ambience()}
     return true
   }catch{return false}
 }
 function tone(hz,delay,len,volume=.12,type='sine',to=null){
   if(!enabled||!ctx||!master||ctx.state!=='running')return;
   const at=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,at);
   if(to)o.frequency.exponentialRampToValueAtTime(to,at+len);
   g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(volume,at+.022);g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(master);o.start(at);o.stop(at+len+.025)
 }
 function ambience(){
   if(!enabled||document.hidden)return;
   const notes=night?[146.83,174.61,196,220,130.81,164.81]:[196,246.94,293.66,329.63,220,261.63];const n=notes[step++%notes.length];
   tone(n/2,0,3.5,.035);tone(n,0,2.5,.027,'triangle');tone(n*1.5,.8,2.1,.018,'sine');tone(notes[step%notes.length]*2,1.65,.8,.012)
 }
 function play(name){
   if(!enabled||!start()||document.hidden)return;
   const patterns={
     click:[[520,0,.09,.055,'triangle']],
     phase:[[330,0,.4,.105,'triangle'],[440,.13,.47,.10,'triangle'],[554,.28,.65,.07,'sine']],
     night:[[330,0,.65,.10],[220,.18,.75,.085],[146,.32,.8,.045]],
     toss:[[780,0,.12,.10,'triangle',370],[970,.21,.11,.075,'triangle',450],[620,.47,.13,.07,'triangle',310]],
     success:[[493.88,0,.24,.12,'triangle'],[622.25,.13,.28,.11,'triangle'],[739.99,.26,.48,.09,'triangle']],
     fail:[[330,0,.25,.10,'triangle'],[246.94,.16,.55,.08,'triangle']],
     dawn:[[392,0,.4,.10,'triangle'],[493.88,.14,.5,.085],[587.33,.28,.7,.085]],
     win:[[392,0,.3,.1,'triangle'],[523.25,.16,.3,.1],[659.25,.32,.3,.1],[783.99,.48,.8,.1,'triangle']],
     loss:[[293.66,0,.4,.09],[220,.2,.5,.09],[146.83,.4,.9,.08]]
   };for(const note of patterns[name]||patterns.click)tone(...note)
 }
 function toggle(){enabled=!enabled;try{localStorage.setItem('mafia-audio',enabled?'on':'off')}catch{}if(enabled){start();play('click')}else{clearInterval(musicTimer);musicTimer=null;if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(0,ctx.currentTime);ctx.suspend().catch(()=>{})}}if(enabled&&master)master.gain.value=.36;return enabled}
 document.addEventListener('pointerdown',()=>{if(enabled){start();if(master)master.gain.value=.36}},{passive:true});
 window.MafiaSound={get enabled(){return enabled},toggle,play,phase(phase){night=['night','nightResult'].includes(phase);play(night?'night':phase==='day'?'dawn':'phase')}}
})();
