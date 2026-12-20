'use strict';
/* Role-independent village seating and movement. Uses only public player life/phase state. */
(function(root){
 const PI=Math.PI,TAU=2*PI,N=11,R=8.65,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const mix=(a,b,t)=>a+(b-a)*t,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const at=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
 const homes=Object.freeze(Array.from({length:N},(_,slot)=>{
  const theta=-PI/2+(slot+.5)*TAU/N,[x,z]=at(theta,R),w=[2.32,2.48,2.40][slot%3],d=[1.9,2.02,1.95][slot%3],h=[2.03,2.15,2.08][slot%3];
  const facade=R-d/2;
  return Object.freeze({slot,theta,x,z,w,d,h,angle:Math.atan2(-x,-z),door:Object.freeze(at(theta,facade-.06)),inside:Object.freeze(at(theta,facade+.20)),label:Object.freeze([x,h+h*.46+.22,z])});
 }));
 function slotFor(index,count){return Math.min(N-1,Math.floor(index*N/Math.max(1,count)))}
 function seatFor(index,count){const h=homes[slotFor(index,count)],r=count<=5?4.1:count<=8?4.55:4.95;return at(h.theta,r)}
 function isHomePhase(phase){return phase==='night'||phase==='nightResult'}
 // The vote result is already public, giving the chosen player time to walk onto
 // the platform before the actual coin toss. A tie/abstention never moves anyone.
 function judgmentTarget(s){
  if(s?.phase==='judgment')return s.judgment?.target??null;
  if(s?.phase==='voteResult'&&s.voteReport?.kind==='winner')return s.voteReport.top?.[0]?.id??null;
  return null;
 }
 function modeFor(s,p){return !p.alive?'grave':isHomePhase(s.phase)?'home':judgmentTarget(s)===p.id?'judgment':'plaza'}
 function destination(s,p,index){const slot=slotFor(index,s.players.length),home=homes[slot],mode=modeFor(s,p);
  return {slot,home,mode,pos:mode==='home'?[...home.inside]:mode==='judgment'?[0,0]:seatFor(index,s.players.length)};
 }
 function createMovement(){
  let room=null,phase=null,lastDay=0,entries=new Map(),wideUntil=0;
  function reset(){room=null;phase=null;lastDay=0;entries.clear();wideUntil=0}
  function sampleEntry(e,now,reduced=false){
   const elapsed=Math.max(0,now-e.start),raw=reduced||e.duration===0?1:clamp(elapsed/e.duration,0,1);
   // Ease in/out but maintain a steady stride through most of the path.
   const t=raw*raw*(3-2*raw),pos=[mix(e.from[0],e.to[0],t),mix(e.from[1],e.to[1],t)];
   const moving=raw<1&&e.duration>0,dx=e.to[0]-e.from[0],dz=e.to[1]-e.from[1];
   const heading=moving?Math.atan2(dx,dz):Math.atan2(-pos[0],-pos[1]);
   // The panel opens only for the public arrival/departure at this player's own house.
   // The inside point is slightly beyond the facade; the roof/walls then occlude the avatar.
   const touchesHome=e.mode==='home'||e.fromMode==='home';
   let doorOpen=0;
   if(!reduced&&e.duration>0&&touchesHome){
    if(moving)doorOpen=clamp((1.7-dist(pos,e.home.door))/.85,0,1);
    else if(e.mode==='home')doorOpen=clamp(1-(elapsed-e.duration)/.38,0,1);
   }
   return {pos,heading,moving,visible:e.mode!=='home'||raw<1,mode:e.mode,slot:e.slot,home:e.home,doorOpen};
  }
  function update(s,now){
   if(!s){reset();return}
   if(room!==s.code){reset();room=s.code}
   const fresh=phase===null,oldPhase=phase,nextPhase=s.phase,phaseChanged=oldPhase!==nextPhase,restarted=nextPhase==='day'&&s.day===1&&(lastDay>1||oldPhase==='ended');
   // For first-day joins, play the arrival only at the beginning, not on later refreshes.
   const elapsed=clockElapsed(s),justStarted=nextPhase==='day'&&s.day===1&&elapsed>=0&&elapsed<5;
   const ids=new Set(s.players.map(p=>p.id));for(const id of entries.keys())if(!ids.has(id))entries.delete(id);
   if(restarted||phaseChanged&&(isHomePhase(oldPhase)&&!isHomePhase(nextPhase)||oldPhase==='lobby'&&nextPhase==='day'||fresh&&justStarted))wideUntil=now+2.7;
   s.players.forEach((p,i)=>{
    const dest=destination(s,p,i),prior=entries.get(p.id);
    // No changes to a path on state polling or night -> nightResult.
    if(!restarted&&prior&&prior.mode===dest.mode&&prior.slot===dest.slot&&dist(prior.to,dest.pos)<.0001)return;
    let from=dest.pos,fromMode=dest.mode;
    if(dest.mode==='grave'){
     // A newly public death is represented at the plaza, never as a visible night movement.
     from=dest.pos;
    }else if(prior&&prior.mode==='grave'){
     // Public revival rises directly from the grave in the plaza.
     from=dest.pos;fromMode=dest.mode;
    }else if((restarted||fresh&&justStarted||oldPhase==='lobby'&&nextPhase==='day')&&dest.mode==='plaza'){
     from=dest.home.inside;fromMode='home';
    }else if(prior){from=sampleEntry(prior,now).pos;fromMode=prior.mode}
    const d=dist(from,dest.pos),duration=d<.01?0:clamp(d/3.0,.28,2.1);
    entries.set(p.id,{...dest,from:[...from],to:[...dest.pos],fromMode,start:now,duration});
   });
   phase=nextPhase;lastDay=s.day;
  }
  function clockElapsed(s){return (s.serverTime-(s.deadline-(s.settings?.day||60)*1000))/1000}
  function sample(id,now,reduced=false){const e=entries.get(id);return e?sampleEntry(e,now,reduced):null}
  function overview(now){return isHomePhase(phase)||now<wideUntil}
  return {update,sample,overview,reset};
 }
 // Pack nameplates near their projected doorway. Horizontal room on landscape phones
 // is preferable to overlapping buttons. The caller draws a short connector if displaced.
 function placeLabels(points,width,height){
  const placed=[],out=new Map();
  const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)+3)*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)+2);
  const ordered=[...points].sort((a,b)=>a.y-b.y||a.x-b.x||String(a.id).localeCompare(String(b.id)));
  for(const p of ordered){
   const w=Math.min(p.w||92,Math.max(20,width-8)),h=Math.min(p.h||30,Math.max(16,height-5)),half=w/2+3;
   const ax=clamp(p.x,half,width-half),ay=clamp(p.y,h+3,height-3);
   let best=null,bestScore=Infinity;
   search:for(let row=0;row<=3;row++)for(const sy of row?[1,-1]:[0])for(let col=0;col<=6;col++)for(const sx of col?[1,-1]:[0]){
    const x=clamp(ax+sx*col*(w*.55+4),half,width-half),y=clamp(ay+sy*row*(h*.70+3),h+3,height-3);
    const box={left:x-w/2,right:x+w/2,top:y-h,bottom:y,x,y};
    const collisions=placed.reduce((n,b)=>n+overlap(box,b),0),score=collisions*1000+Math.abs(x-ax)*1.1+Math.abs(y-ay)*1.65;
    if(score<bestScore){best=box;bestScore=score}
    if(score===0)break search;
   }
   placed.push(best);out.set(p.id,{x:best.x,y:best.y,anchorX:clamp(p.x,4,width-4),anchorY:clamp(p.y,4,height-4),w,h});
  }
  return out;
 }
 const api={N,R,homes,slotFor,seatFor,isHomePhase,judgmentTarget,modeFor,destination,createMovement,placeLabels};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaVillage=api;
})(typeof window!=='undefined'?window:null);
