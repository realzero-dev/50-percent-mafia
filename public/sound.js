'use strict';
/* Original, generated sound palette. No external audio, recordings or dependencies. */
(function(){
 let ctx=null,master=null,enabled=false,music=null,mode='lobby',epoch=0,resuming=null,coinBuffer=null;
 const active=new Set();
 try{enabled=localStorage.getItem('mafia-audio')==='on'}catch{}
 const patterns={
  click:[[520,0,.09,.052,'triangle']],
  dawn:[[293.66,0,.50,.085,'triangle'],[440,.10,.60,.078],[587.33,.24,.82,.075],[880,.36,.44,.03,'sine']],
  vote:[[440,0,.36,.090,'triangle'],[440,.17,.30,.070,'triangle'],[659.25,.37,.55,.055,'triangle']],
  judgment:[[196,0,.84,.12,'triangle'],[293.66,.18,.72,.075,'sine'],[391.99,.25,.85,.045]],
  night:[[293.66,0,.62,.08],[196,.15,.78,.075],[130.81,.31,.95,.065]],
  nightEnd:[[196,0,.45,.045],[293.66,.20,.60,.045]],
  mayor:[[261.63,0,.48,.085,'triangle'],[329.63,.17,.42,.075],[392,.30,.55,.06,'triangle']],
  success:[[493.88,0,.24,.1,'triangle'],[622.25,.13,.28,.095,'triangle'],[739.99,.26,.48,.075,'triangle']],
  fail:[[330,0,.25,.09,'triangle'],[246.94,.16,.55,.07,'triangle']],
  verdictAlive:[[392,0,.42,.09,'triangle'],[523.25,.12,.5,.08],[659.25,.24,.75,.09,'triangle']],
  verdictDead:[[196,0,.42,.10,'triangle'],[146.83,.19,.72,.09],[98,.29,.92,.065]],
  notice:[[660,0,.13,.05,'sine'],[784,.13,.22,.045,'sine']],
  news:[[392,0,.21,.07,'triangle'],[523.25,.12,.21,.065,'triangle'],[659.25,.24,.30,.055,'triangle']],
  morning:[[392,0,.25,.06],[523.25,.14,.40,.06]],
  abilityMafia:[[170,0,.24,.15,'triangle',72],[92,.12,.38,.09,'triangle',48]],
  abilityPolice:[[740,0,.12,.08,'sine'],[990,.14,.16,.085,'triangle'],[1245,.30,.19,.06,'sine']],
  abilityDoctor:[[392,0,.26,.09,'sine'],[523,.12,.33,.08,'triangle'],[659,.26,.40,.07,'sine']],
  abilityHacker:[[460,0,.10,.06,'square'],[690,.12,.10,.055,'square'],[520,.24,.11,.06,'square'],[920,.37,.18,.055,'triangle']],
  abilityMad:[[240,0,.31,.07,'triangle',360],[330,.16,.32,.07,'triangle',185],[440,.36,.23,.04,'sine']],
  abilityMedium:[[196,0,.60,.065,'sine'],[587,.10,.55,.065,'sine',392],[784,.25,.55,.045,'sine']],
  abilityGate:[[130,0,.35,.13,'triangle'],[260,.08,.38,.085,'triangle'],[392,.24,.45,.06,'sine']],
  abilityReporter:[[980,0,.065,.08,'triangle'],[1540,.075,.08,.06,'triangle'],[784,.23,.16,.06,'sine']],
  abilityCleric:[[330,0,.44,.075,'sine'],[440,.14,.48,.07,'triangle'],[554,.28,.58,.065,'sine'],[660,.42,.55,.05,'sine']],
  abilityThug:[[185,0,.13,.11,'triangle',105],[110,.16,.34,.11,'triangle',62],[76,.30,.28,.055,'sine']],
  abilityVigilante:[[320,0,.12,.09,'triangle',200],[160,.15,.18,.065,'triangle',90]],
  abilityZombie:[[110,0,.32,.11,'triangle',65],[155,.11,.40,.075,'triangle',63],[196,.22,.25,.065,'triangle',88]],
  lifeDeath:[[164,0,.50,.13,'triangle',80],[110,.22,.75,.09,'sine',55]],
  lifeRevive:[[261.63,0,.42,.09,'triangle'],[392,.13,.52,.08,'sine'],[523.25,.31,.55,.07,'triangle'],[783.99,.48,.7,.055,'sine']],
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
   if(!ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;ctx=new Audio();master=ctx.createGain();master.connect(ctx.destination);music=window.MafiaMusic?.createMusic(ctx,master)||null}
   master.gain.value=.82;
   if(ctx.state==='running')music?.select(mode);else resume().then(()=>{if(enabled&&!document.hidden)music?.select(mode)});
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
 // A short metallic flick, air flutter, then progressively closer, quieter impacts.
 // Inharmonic resonant modes plus a tiny high-frequency strike approximate a coin, not musical notes.
 function makeCoinBuffer(){
  const rate=ctx.sampleRate||44100,duration=1.48,buf=ctx.createBuffer(1,Math.ceil(rate*duration),rate),out=buf.getChannelData(0);
  let seed=83455;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
  function impact(at,amp,pitch,decay){
   const start=Math.floor(at*rate),length=Math.min(out.length-start,Math.ceil(rate*decay*5));
   let prev=0;
   for(let i=0;i<length;i++){
    const t=i/rate,attack=Math.min(1,t/.0012),n=noise(),click=(n-prev)*Math.exp(-t/.0037)*.34;prev=n;
    const ring=.48*Math.sin(2*Math.PI*2179*pitch*t)*Math.exp(-t/decay)+.28*Math.sin(2*Math.PI*3617*pitch*t)*Math.exp(-t/(decay*.58))+.16*Math.sin(2*Math.PI*5399*pitch*t)*Math.exp(-t/(decay*.31))+.13*Math.sin(2*Math.PI*1123*pitch*t)*Math.exp(-t/(decay*.48));
    out[start+i]+=amp*(ring*attack+click);
   }
  }
  impact(.012,.62,1.09,.036);
  // Quiet swish as the coin flips in the air.
  let prev=0;for(let i=Math.floor(.10*rate);i<Math.floor(.67*rate);i++){const t=i/rate-.10,n=noise();out[i]+=(n-prev)*.009*Math.sin(Math.PI*t/.57)**2*(.6+.4*Math.sin(2*Math.PI*17*t));prev=n}
  impact(.78,.9,.94,.075);impact(.98,.66,1.03,.060);impact(1.115,.48,1.09,.048);impact(1.203,.33,.97,.038);impact(1.261,.24,1.04,.032);impact(1.300,.15,.91,.027);
  let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));if(peak>0)for(let i=0;i<out.length;i++)out[i]*=.67/peak;
  return buf;
 }
 function coinSound(){
  if(!coinBuffer)coinBuffer=makeCoinBuffer();
  const source=ctx.createBufferSource();source.buffer=coinBuffer;source.connect(master);active.add(source);
  source.onended=()=>{active.delete(source);source.disconnect()};source.start(ctx.currentTime);
 }
 function play(name){
  if(!enabled||document.hidden||!start())return;
  const current=epoch,emit=()=>{if(current!==epoch||!enabled||document.hidden||ctx.state!=='running')return;if(name==='toss'||name==='reroll'){music?.duck(1.50);coinSound()}else{if(name!=='click'&&name!=='countdown'&&name!=='countdownLast')music?.duck(.85);for(const note of patterns[name]||patterns.click)tone(...note)}};
  if(ctx.state==='running')emit();else resume().then(emit);
 }
 function stopNotes(){
  for(const o of active){try{o.stop()}catch{}}
  active.clear();
 }
 function toggle(){
  enabled=!enabled;epoch++;try{localStorage.setItem('mafia-audio',enabled?'on':'off')}catch{}
  if(enabled){start();play('click')}
  else{music?.stop();if(ctx&&master){master.gain.value=0;stopNotes();ctx.suspend().catch(()=>{})}}
  return enabled;
 }
 document.addEventListener('pointerdown',()=>{if(enabled)start()},{passive:true});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){epoch++;music?.stop();stopNotes();if(ctx)ctx.suspend().catch(()=>{})}
  else if(enabled&&ctx)start();
 });
 window.MafiaSound={get enabled(){return enabled},toggle,play,phase(phase,announce=true){
  mode=phase;
  if(enabled&&ctx?.state==='running'&&!document.hidden)music?.select(mode);
  if(!announce)return;
  const cue={day:'dawn',vote:'vote',judgment:'judgment',night:'night',nightResult:'nightEnd'}[phase];if(cue)play(cue);
 }};
})();
