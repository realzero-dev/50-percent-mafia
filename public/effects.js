'use strict';
/* Presentation only. A private ability animation represents an accepted choice, not its outcome.
 * Public life transitions depend exclusively on the already-published living/dead roster. */
(function(root){
 const roles=Object.freeze({
  mafia:{title:'공격 대상 지정',icon:'✦',color:'#ff806f',sound:'abilityMafia',shape:'slash'},
  police:{title:'진영 조사',icon:'⌕',color:'#8ac9ff',sound:'abilityPolice',shape:'scan'},
  doctor:{title:'치료 준비',icon:'✚',color:'#a3f0b1',sound:'abilityDoctor',shape:'cross'},
  hacker:{title:'해킹 시도',icon:'⌘',color:'#68e8cb',sound:'abilityHacker',shape:'grid'},
  mayor:{title:'재판정 능력',icon:'⚖',color:'#f6d389',sound:'mayor',shape:'coin'},
  mad:{title:'약물 투여',icon:'✦',color:'#d7a0f4',sound:'abilityMad',shape:'vial'},
  medium:{title:'영혼 탐색',icon:'◉',color:'#c8b5ff',sound:'abilityMedium',shape:'orb'},
  gate:{title:'보호 대상 지정',icon:'⬟',color:'#ffd293',sound:'abilityGate',shape:'shield'},
  reporter:{title:'취재 대상 지정',icon:'▤',color:'#f1e0b1',sound:'abilityReporter',shape:'paper'},
  cleric:{title:'부활 기도',icon:'✧',color:'#fff1ab',sound:'abilityCleric',shape:'light'},
  thug:{title:'협박 대상 지정',icon:'!',color:'#efad72',sound:'abilityThug',shape:'warning'},
  vigilante:{title:'비공개 결투',icon:'◎',color:'#f0cc87',sound:'abilityVigilante',shape:'duel'},
  zombie:{title:'좀비 공격 대상 지정',icon:'☾',color:'#a9dd70',sound:'abilityZombie',shape:'claw'}
 });
 function abilityCue(s,action,data){
  if(!s||action!=='night'||s.phase!=='night'||!s.me?.alive||!s.me.canNight||s.me.nightRoll?.success!==true||!data?.target||!s.me.targets?.includes(data.target))return null;
  const role=roles[s.me.role],target=s.players.find(p=>p.id===data.target);
  if(!role||!target||['mayor','vigilante'].includes(s.me.role)||s.me.role==='zombie'&&!s.me.turned)return null;
  return {...role,role:s.me.role,targetId:target.id,targetName:target.name,code:s.code,day:s.day};
 }
 // Only the server's viewer-private ally list identifies other known Mafia teammates.
 // Never infer an ally from public names, vote records, investigative results, or role candidates.
 function knownMafiaIds(s){
  const m=s?.me;
  if(!m||s.phase==='lobby')return [];
  const linked=m.role==='mafia'||(m.role==='hacker'&&m.contacted)||(m.role==='zombie'&&m.turned);
  if(!linked)return [];
  return [m.id,...(m.allies||[]).map(a=>a.id)].filter(Boolean);
 }
 function isKnownMafia(s,id){return !!id&&knownMafiaIds(s).includes(id)}
 function lifeChanges(old,s){
  if(!old||!s||old.code!==s.code||old.phase==='lobby'||old.phase==='ended'||s.phase==='lobby'||(s.phase==='nightResult'&&old.phase!=='judgment')||s.day<old.day)return [];
  const prior=new Map(old.players.map(p=>[p.id,p.alive]));
  return s.players.filter(p=>prior.has(p.id)&&prior.get(p.id)!==p.alive).map(p=>({id:p.id,name:p.name,alive:p.alive}));
 }
 const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v)};
 // 1.8-second character-to-grave transition, reversible for public revival.
 function lifePose(progress,alive){
  const t=clamp(alive?1-progress:progress);
  return {body:1-ease((t-.32)/.28),tilt:ease(t/.38)*Math.PI*.48,grave:ease((t-.52)/.40)};
 }
 const api={roles,abilityCue,lifeChanges,lifePose,knownMafiaIds,isKnownMafia};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaEffects=api;
})(typeof window!=='undefined'?window:null);
