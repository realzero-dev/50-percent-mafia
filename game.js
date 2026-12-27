'use strict';
const {randomInt,randomBytes}=require('node:crypto');
const appearance=require('./public/appearance');
const {EMOTES,EMOTE_MS,EMOTE_COOLDOWN_MS}=require('./public/social');
const ROLES={
 mafia:{name:'마피아',team:'마피아',desc:'밤에 50% 확률로 한 명을 공격합니다. 자신도 공격 대상으로 선택할 수 있습니다.'},
 hacker:{name:'해커',team:'마피아 보조',desc:'50% 확률로 해킹. 대상의 다음 밤 성공률을 30%로 낮춥니다. 마피아를 해킹하면 접선합니다. 처음부터 마피아팀이며, 접선 이후 인원수에 포함됩니다. 경찰에게는 항상 시민으로 표시됩니다. 접선 후 성공한 해킹은 대상 직업도 확인합니다.'},
 zombie:{name:'좀비',team:'마피아 보조',desc:'처음부터 마피아팀이지만 잠복 중에는 공격할 수 없고 인원수에 포함되지 않습니다. 마피아의 치명적 공격을 받으면 부활하여 접선하고 다음 밤부터 50% 확률로 공격합니다. 경찰에게는 접선 전 시민, 접선 후 마피아로 표시됩니다.'},
 police:{name:'경찰',team:'시민',desc:'50% 확률로 대상의 마피아 여부를 조사합니다. 해커는 항상 시민, 좀비는 접선 전 시민·접선 후 마피아로 판정됩니다.'},
 doctor:{name:'의사',team:'시민',desc:'50% 확률로 지정한 대상의 밤 공격을 막습니다. 자신도 선택할 수 있습니다.'},
 reporter:{name:'기자',team:'시민',desc:'매일 밤 한 번 50% 확률로 취재에 도전합니다. 성공 후 대상을 선택하면 다음 날 직업을 공개하며, 취재 완료 시 게임당 1회 능력이 소모됩니다. 실패하면 다음 날 밤 다시 도전할 수 있습니다.'},
 mad:{name:'미치광이 의사',team:'시민',desc:'50% 발동 시 대상이 공격받았다면 살리고, 공격받지 않았다면 죽입니다. 자신도 선택할 수 있습니다.'},
 medium:{name:'영매',team:'시민',desc:'50% 확률로 지정한 사망자의 직업을 자신만 확인합니다.'},
 mayor:{name:'마을 이장',team:'시민',desc:'심판당 한 번 50% 확률로 생사 판정을 다시 돌립니다.'},
 cleric:{name:'성직자',team:'시민',desc:'게임당 한 번 50% 확률로 지정한 사망자를 부활시킵니다.'},
 gate:{name:'문지기',team:'시민',desc:'50% 발동 시 지정한 다른 플레이어에게 향하는 밤 종료 효과(협박 포함)를 대신 받습니다. 보호받지 못한 치명적 공격을 대신 받으면 사망합니다.'},
 vigilante:{name:'자경단',team:'시민',desc:'밤에 마피아·좀비·미치광이 의사에게 살해될 상황이면 게임당 한 번 기본 50% 확률로 비공개 결투를 시도합니다. 승리하면 공격자를 죽이고 해당 공격을 막습니다. 투표 심판이나 보호로 막힌 공격에는 발동하지 않습니다.'},
 thug:{name:'건달',team:'시민',desc:'밤에 50% 확률로 다른 생존자 한 명을 협박합니다. 밤 종료 시 문지기의 보호를 반영하고, 실제 협박당한 생존자는 다음 날 아침 알림을 받으며 그날 투표할 수 없습니다. 건달이 그날 밤 사망해도 유지됩니다.'}
};
const ORDER=['mafia','police','doctor','hacker','mayor','mad','medium','gate','reporter','cleric','zombie','thug','vigilante'];
const TIME_ADJUST_PHASES=new Set(['day']),TIME_ADJUST_SECONDS=10,TIME_ADJUST_MIN_SECONDS=5;
const token=()=>randomBytes(24).toString('hex');
const id=()=>randomBytes(8).toString('hex');
function requireThat(ok,msg){if(!ok)throw Error(msg)}
function nameOf(p){return p?.name||'알 수 없음'}
function note(p,txt){p.inbox.push(txt);if(p.inbox.length>100)p.inbox.shift()}
// Each successful team conversion has its own private notification, so simultaneous contacts cannot overwrite each other.
function recordContact(r,ally,mafia,kind){
 const noticeId=id();
 for(const [self,partner] of [[ally,mafia],[mafia,ally]])self.contactNotices.push({id:noticeId,day:r.day,kind,partnerName:partner.name,partnerRole:partner.role});
}
function recordInvestigation(r,p,t,result){
 p.investigationResults.push({id:id(),day:r.day,kind:p.role,targetName:t.name,...result});
 if(p.investigationResults.length>100)p.investigationResults.shift();
}
function recordEffect(r,p,kind,data={}){
 p.effectNotices.push({id:id(),day:r.day,kind,...data});
 if(p.effectNotices.length>100)p.effectNotices.shift();
}
function publicAlive(r,p){return r.phase==='nightResult'&&r.pendingMorning?r.pendingMorning.before[p.id]??p.alive:p.alive}
function log(r,txt){r.log.push(txt);if(r.log.length>150)r.log.shift()}
// Replay is a private, server-owned ledger; only ended games serialize it in state().
function replayPlayer(p){return p?{id:p.id,name:p.name,role:p.role}:null}
function replayDay(r){
 let day=r.replay.at(-1);
 if(!day||day.day!==r.day){day={day:r.day,vote:null,judgment:null,night:null};r.replay.push(day);}
 return day;
}
// Actual victory allegiance, police result, and parity/chat eligibility are distinct.
function mafiaSide(p){return ['mafia','hacker','zombie'].includes(p.role)}
function policeSeesMafia(p){return p.role==='mafia'||(p.role==='zombie'&&p.turned)}
function countedMafia(p){return p.role==='mafia'||(p.role==='hacker'&&p.contacted)||(p.role==='zombie'&&p.turned)}
function newPlayer(name,i=0){return {id:id(),token:token(),name,appearance:appearance.defaultFor(i),role:null,ready:false,alive:true,inbox:[],contacted:false,contactNotices:[],investigationResults:[],effectNotices:[],turned:false,hackedNight:0,voteBlockedDay:0,used:false,rollResult:null,bot:false,lastSeen:Date.now()}}
function newRoom(code,name,now=Date.now(),roll=chance=>randomInt(100)<chance){let p=newPlayer(name);return {code,matchId:null,host:p.id,players:[p],phase:'lobby',day:0,deadline:0,settings:{day:90,vote:30,night:45,judgment:20},roles:null,log:['대기실이 열렸습니다.'],replay:[],chat:[],emotes:new Map(),actions:new Map(),nightRolls:new Map(),votes:new Map(),timeAdjustments:new Map(),judgment:null,voteReport:null,pendingNewspaper:null,newspaper:null,pendingMorning:null,pendingNight:null,duel:null,morningReport:null,resultId:null,winner:null,practice:null,roll,updated:now}}
const alive=r=>r.players.filter(p=>p.alive);
const eligibleVoters=r=>alive(r).filter(p=>p.voteBlockedDay!==r.day);
function get(r,id){return r.players.find(p=>p.id===id)}
function setPhase(r,phase,now){r.phase=phase;r.deadline=r.settings[phase]?now+r.settings[phase]*1000:0;r.timeAdjustments.clear();}
function timeAdjustmentState(r,p,now){
 const active=TIME_ADJUST_PHASES.has(r.phase)&&r.deadline>now,used=r.timeAdjustments.has(p.id);
 return {active,used,seconds:TIME_ADJUST_SECONDS,minSeconds:TIME_ADJUST_MIN_SECONDS,canExtend:active&&p.alive&&!used,canShorten:active&&p.alive&&!used&&r.deadline-now>TIME_ADJUST_MIN_SECONDS*1000};
}
function adjustTime(r,p,direction,now=Date.now()){
 const t=timeAdjustmentState(r,p,now);
 requireThat(t.active&&p.alive,'현재 시간을 조정할 수 없습니다.');
 requireThat(direction==='extend'||direction==='shorten','올바른 시간 조정 방식이 아닙니다.');
 requireThat(!t.used,'이번 단계에서 이미 시간을 조정했습니다.');
 requireThat(direction==='extend'||t.canShorten,'남은 시간이 너무 짧아 단축할 수 없습니다.');
 const old=r.deadline;r.deadline=direction==='extend'?old+TIME_ADJUST_SECONDS*1000:Math.max(now+TIME_ADJUST_MIN_SECONDS*1000,old-TIME_ADJUST_SECONDS*1000);
 r.timeAdjustments.set(p.id,direction);const seconds=Math.ceil(Math.abs(r.deadline-old)/1000);
 log(r,`${p.name}님이 ${r.phase==='day'?'토론':'투표'} 시간을 ${seconds}초 ${direction==='extend'?'연장':'단축'}했습니다.`);
}
function defaultRoles(n){return ORDER.slice(0,n)}
function validateRoles(roles,n){requireThat(Array.isArray(roles)&&roles.length>=n&&roles.length<=ORDER.length&&new Set(roles).size===roles.length&&roles.every(k=>Object.hasOwn(ROLES,k)),'참가자 수 이상으로 서로 다른 직업을 선택하세요.');requireThat(roles.includes('mafia'),'마피아는 반드시 포함되어야 합니다.');}
function join(r,name){requireThat(!r.practice,'AI 연습 방에는 다른 플레이어가 입장할 수 없습니다.');requireThat(r.phase==='lobby','게임이 이미 시작되었습니다.');requireThat(r.players.length<11,'최대 11명입니다.');requireThat(!r.players.some(p=>p.name===name),'이미 사용 중인 닉네임입니다.');let p=newPlayer(name,r.players.length);r.players.push(p);log(r,`${p.name}님이 입장했습니다.`);return p}
function validateAppearance(value){requireThat(appearance.valid(value),'올바른 캐릭터 외형을 선택하세요.');return appearance.normalize(value);}
function setAppearance(r,p,value){requireThat(r.phase==='lobby','대기실에서만 외형을 변경할 수 있습니다.');p.appearance=validateAppearance(value);}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function start(r,now=Date.now()){requireThat(r.phase==='lobby','대기실에서만 시작할 수 있습니다.');requireThat(r.players.length>=4,'최소 4명이 필요합니다.');let roles=r.roles||defaultRoles(r.players.length);validateRoles(roles,r.players.length);const fixed=r.practice?.role;
 if(fixed){requireThat(roles.includes(fixed),'연습 직업이 직업 후보에 없습니다.');const required=[...new Set(['mafia',fixed])];const assigned=[...required,...shuffle(roles.filter(k=>!required.includes(k))).slice(0,r.players.length-required.length)];const others=shuffle(assigned.filter(k=>k!==fixed));roles=r.players.map(p=>p.id===r.host?fixed:others.pop());}
 else roles=shuffle(['mafia',...shuffle(roles.filter(k=>k!=='mafia')).slice(0,r.players.length-1)]);r.players.forEach((p,i)=>{Object.assign(p,{role:roles[i],alive:true,contacted:false,contactNotices:[],investigationResults:[],effectNotices:[],turned:false,hackedNight:0,voteBlockedDay:0,used:false,rollResult:null,inbox:[]});note(p,`당신의 직업은 ${ROLES[p.role].name}입니다.`)});r.matchId=id();r.day=1;r.log=[];r.replay=[];r.chat=[];r.emotes.clear();r.actions.clear();r.nightRolls.clear();r.votes.clear();r.judgment=null;r.voteReport=null;r.pendingNewspaper=null;r.newspaper=null;r.pendingMorning=null;r.pendingNight=null;r.duel=null;r.morningReport=null;r.resultId=null;r.winner=null;log(r,'게임 시작! 각자 직업을 확인하세요.');setPhase(r,'day',now)}
function endIfWin(r){let a=alive(r),m=a.filter(countedMafia).length;let v=a.length-m;let winner=m===0?'시민':m>=v?'마피아':null;if(winner){r.phase='ended';r.deadline=0;r.winner=winner;r.resultId=id();log(r,`${winner} 팀 승리!`);return true}return false}
function nextNight(r,now){if(endIfWin(r))return;r.actions.clear();r.nightRolls.clear();r.votes.clear();r.judgment=null;setPhase(r,'night',now);log(r,`${r.day}일 차 밤이 시작되었습니다.`);if(!eligible(r).length)resolveNight(r,now)}
function publishNewspaper(r){
 if(!r.pendingNewspaper)return;
 r.newspaper={...r.pendingNewspaper,day:r.day+1};
 r.pendingNewspaper=null;
 log(r,`기자의 취재 결과: ${r.newspaper.targetName}님의 직업은 ${ROLES[r.newspaper.targetRole].name}입니다.`);
}
function publishMorning(r){
 const m=r.pendingMorning;if(!m)return;
 r.pendingMorning=null;
 // Expire previous one-day effects and publish new victim-only notices at dawn.
 for(const p of r.players){if(p.hackedNight&&p.hackedNight<=m.nightDay)p.hackedNight=0;if(p.voteBlockedDay&&p.voteBlockedDay<=m.nightDay)p.voteBlockedDay=0;}
 for(const entry of m.hacks||[]){const p=get(r,entry.id);if(!p)continue;p.hackedNight=entry.affectedNight;recordEffect(r,p,'hacked',{chance:30,affectedNight:entry.affectedNight});note(p,`${entry.affectedNight}일 차 아침 · 해킹당했습니다. 오늘 밤 능력 성공률: 30%.`);}
 for(const entry of m.intimidations||[]){const p=get(r,entry.id);if(!p?.alive)continue;p.voteBlockedDay=entry.affectedDay;recordEffect(r,p,'intimidated',{affectedDay:entry.affectedDay});note(p,`${entry.affectedDay}일 차 아침 · 밤사이 건달에게 협박당했습니다. 오늘 투표에 참여할 수 없습니다.`);}
 r.morningReport={id:m.id,nightDay:m.nightDay,day:m.nightDay+1,deaths:m.deaths,revivals:m.revivals};
 for(const t of m.deaths){log(r,`${t.name}님이 밤에 사망했습니다.`);const p=get(r,t.id);if(p){const abilityCancelled=m.cancelled?.includes(p.id);if(abilityCancelled)note(p,'밤 사이 사망하여 선택한 능력이 무효 처리되었습니다.');recordEffect(r,p,'death',{cause:'night',...(abilityCancelled?{abilityCancelled:true}:{})});}}
 if(!m.deaths.length)log(r,'이번 밤 사망자는 없습니다.');
 for(const t of m.revivals){log(r,`${t.name}님이 부활했습니다.`);const p=get(r,t.id);if(p)note(p,'성직자의 능력으로 부활했습니다.');}
}
function nextDay(r,now){r.duel=null;r.pendingNight=null;publishMorning(r);publishNewspaper(r);if(endIfWin(r))return;r.day++;r.votes.clear();r.judgment=null;setPhase(r,'day',now);log(r,`${r.day}일 차 낮이 시작되었습니다.`)}
function canAct(p){return p.alive&&p.role&&!['mayor','vigilante'].includes(p.role)&&!(p.role==='zombie'&&!p.turned)&&!(['cleric','reporter'].includes(p.role)&&p.used)}
function eligible(r){return alive(r).filter(p=>canAct(p)&&targets(r,p).length>0)}
function targets(r,p){if(!canAct(p))return [];if(['medium','cleric'].includes(p.role))return r.players.filter(t=>!t.alive);return alive(r).filter(t=>(t.id!==p.id||['mafia','doctor','mad'].includes(p.role))&&!(p.role==='zombie'&&mafiaSide(t)))}
function chance(r,p){return p.hackedNight===r.day?30:50}
function currentRoll(r,p){const result=r.nightRolls.get(p.id);return result?.day===r.day?result:null}
function recordRoll(r,p,kind,prob){const result={id:id(),kind,day:r.day,chance:prob,success:r.roll(prob)};p.rollResult=result;note(p,`${r.day}일 차 ${kind==='night'?'밤':'심판'} · ${prob}% 능력 판정 ${result.success?'성공':'실패'}`);return result}
function finishNightIfReady(r,now){if(eligible(r).every(x=>r.actions.has(x.id)))resolveNight(r,now)}
function rollNight(r,p,now=Date.now()){
 requireThat(r.phase==='night'&&canAct(p)&&targets(r,p).length>0,'현재 판정할 수 있는 능력이 없습니다.');
 requireThat(!r.actions.has(p.id)&&!currentRoll(r,p),'이번 밤 이미 판정하거나 행동을 제출했습니다.');
 const result=recordRoll(r,p,'night',chance(r,p));r.nightRolls.set(p.id,result);
 if(!result.success){r.actions.set(p.id,null);finishNightIfReady(r,now)}
 return result;
}
function submitNight(r,p,target,now=Date.now()){
 requireThat(r.phase==='night'&&canAct(p),'현재 능력을 사용할 수 없습니다.');
 requireThat(!r.actions.has(p.id),'이미 밤 행동을 제출했습니다.');
 if(target!==null){requireThat(currentRoll(r,p)?.success,'먼저 능력 판정에 성공해야 합니다.');requireThat(targets(r,p).some(t=>t.id===target),'선택할 수 없는 대상입니다.')}
 r.actions.set(p.id,target);
 finishNightIfReady(r,now);
}
function resolveNight(r,now=Date.now()){
 if(r.phase!=='night')return;
 const before=Object.fromEntries(r.players.map(p=>[p.id,p.alive]));
 const actors=eligible(r), successes=[],replayRows=new Map();
 // The server rolls before target selection. Resolution applies only previously successful rolls.
 for(const p of actors){
  const result=currentRoll(r,p),t=get(r,r.actions.get(p.id));
  const status=result&&!result.success?'failed':result?.success&&t?'applied':r.actions.has(p.id)?'skipped':'timeout';
  const row={actor:replayPlayer(p),chance:result?.chance??null,rollSuccess:result?.success??null,status,target:status==='applied'?replayPlayer(t):null,actualTarget:null,outcome:status==='failed'?'판정 실패 · 효과 없음':status==='skipped'?'능력 건너뜀':status==='timeout'?(result?.success?'판정 성공 후 대상 미선택':'시간 내 판정하지 않음'):null};
  replayRows.set(p.id,row);
  if(result&&p.role==='cleric')p.used=true;
  if(result&&!result.success)continue;
  if(!t||!result?.success){note(p,'이번 밤 능력을 사용하지 않았습니다.');continue}
  note(p,`${t.name}님을 능력 대상으로 선택했습니다.`);successes.push({p,t});
 }
 const guard=successes.find(a=>a.p.role==='gate');
 // Only redirected effects aimed at the original protected player. No recursive redirection.
 const redirect=t=>guard&&t.id===guard.t.id?guard.p:t;
 const effective=successes.filter(a=>a.p.role!=='gate').map(a=>({...a,original:a.t,t:redirect(a.t)}));
 for(const a of effective)if(a.original.id!==a.t.id)replayRows.get(a.p.id).actualTarget=replayPlayer(a.t);
 const attacks=effective.filter(a=>['mafia','zombie'].includes(a.p.role));
 const hit=new Set(attacks.map(a=>a.t.id));
 const saves=new Set(effective.filter(a=>a.p.role==='doctor').map(a=>a.t.id));
 const madKills=new Set();for(const a of effective.filter(a=>a.p.role==='mad')){if(hit.has(a.t.id))saves.add(a.t.id);else madKills.add(a.t.id);}
 // Compute simultaneous lethal hits, after effective redirection and healing.
 const falling=new Set(),converted=new Set();for(const p of alive(r)){if(madKills.has(p.id)||(hit.has(p.id)&&!saves.has(p.id)))falling.add(p.id)}
 // A duel can counter any actual lethal night effect, but never a vote.
 const lethalEffects=[...attacks.filter(a=>!saves.has(a.t.id)),...effective.filter(a=>a.p.role==='mad'&&madKills.has(a.t.id))];
 const context={before,replayRows,guard,effective,attacks,hit,saves,madKills,falling,converted,lethalEffects};
 const challenges=lethalEffects.filter(a=>a.t.role==='vigilante'&&!a.t.used&&falling.has(a.t.id));
 // The original one-duel rule and Mafia priority remain when two attacks coincide.
 const challenge=challenges.find(a=>a.p.role==='mafia')||challenges[0];
 if(challenge){
  const v=challenge.t,attacker=challenge.p,prob=chance(r,v),success=r.roll(prob);v.used=true;
  const row={actor:replayPlayer(v),chance:prob,rollSuccess:success,status:success?'applied':'failed',target:replayPlayer(attacker),actualTarget:null,outcome:success?'결투 진행':'결투 발동 실패'};
  replayRows.set(v.id,row);
  if(success){
   const signalAt=now+randomInt(4400,6501);
   r.duel={id:id(),day:r.day,attackerId:attacker.id,vigilanteId:v.id,chance:prob,readyAt:now+2000,signalAt,expiresAt:signalAt+3200,cueToken:token(),winnerId:null,reason:null};
  }
 }
 // Use a fixed private-resolution window whenever the PUBLIC candidate pool includes
 // a vigilante. Neither the deadline nor the timing of other abilities reveals a duel.
 const duelPossible=(r.roles||defaultRoles(r.players.length)).includes('vigilante')||r.players.some(p=>p.role==='vigilante');
 r.actions.clear();
 r.phase='nightResult';
 if(duelPossible){
  r.pendingNight={context,resolveAt:now+10400};
  r.deadline=now+14400;
 }else{
  finishNightResolution(r,context);
  r.deadline=now+6000;
 }
}
function finishNightResolution(r,context){
 const {before,replayRows,guard,effective,attacks,hit,saves,madKills,falling,converted,lethalEffects}=context;
 const duel=r.duel;
 if(duel){
  if(!duel.winnerId){duel.winnerId=duel.attackerId;duel.reason='timeout';}
  const won=duel.winnerId===duel.vigilanteId,row=replayRows.get(duel.vigilanteId);
  const v=get(r,duel.vigilanteId),attacker=get(r,duel.attackerId);
  const countered=a=>won&&a.p.id===attacker.id&&a.t.id===v.id;
  if(won){
   // Defeat this attacker only; other committed lethal effects still apply.
   if(!lethalEffects.some(a=>a.t.id===v.id&&!countered(a)))falling.delete(v.id);
   falling.add(attacker.id);
  }
  const attackerRole=ROLES[attacker.role].name;
  if(row)row.outcome=won?'결투 승리 · '+attackerRole+' 사망':'결투 패배';
  note(v,won?'결투 승리: '+attacker.name+'님('+attackerRole+')의 공격을 막았습니다.':'결투 패배: '+attacker.name+'님('+attackerRole+')');
  note(attacker,won?'결투 패배: '+v.name+'님(자경단)':'결투 승리: '+v.name+'님(자경단)');
 }
 // Resolve final deaths simultaneously; a zombie turns only after an unprevented Mafia attack.
 for(const p of alive(r))if(falling.has(p.id)){
   if(p.role==='zombie'&&!p.turned&&attacks.some(a=>a.p.role==='mafia'&&a.t.id===p.id)&&!saves.has(p.id)&&!madKills.has(p.id)){p.turned=true;p.alive=true;converted.add(p.id);const m=attacks.find(a=>a.p.role==='mafia'&&a.t.id===p.id).p;recordContact(r,p,m,'zombie');note(p,'좀비로 부활하고 마피아와 접선했습니다. 다음 밤부터 공격할 수 있습니다.');note(m,`${p.name}님이 좀비로 부활해 접선했습니다.`);falling.delete(p.id)}
   else {p.alive=false;}
 }
 // Only reporting requires the actor to survive. Other committed night effects, including resurrection, remain valid.
 const cancelled=effective.filter(a=>!a.p.alive&&a.p.role==='reporter').map(a=>a.p.id);
 const applied=effective.filter(a=>a.p.alive||a.p.role!=='reporter');
 for(const row of replayRows.values())row.actorDied=!get(r,row.actor.id).alive;
 for(const actorId of cancelled){const row=replayRows.get(actorId);row.status='cancelled';row.outcome='기자가 밤에 사망하여 취재 취소';}
 for(const a of attacks){
  const row=replayRows.get(a.p.id);
  row.outcome=duel&&duel.winnerId===duel.vigilanteId&&a.p.id===duel.attackerId&&a.t.id===duel.vigilanteId?'결투 패배 · 공격 무효':converted.has(a.t.id)?'좀비 부활 · 마피아 팀 전향':saves.has(a.t.id)?'치료로 공격 차단':!a.t.alive?'대상 사망':'대상 생존';
 }
 for(const a of effective.filter(a=>a.p.role==='doctor'))replayRows.get(a.p.id).outcome=hit.has(a.t.id)&&a.t.alive?'공격받은 대상 치료 성공':'막은 공격 없음';
 for(const a of effective.filter(a=>a.p.role==='mad'))replayRows.get(a.p.id).outcome=duel&&duel.winnerId===duel.vigilanteId&&a.p.id===duel.attackerId&&a.t.id===duel.vigilanteId?'결투 패배 · 공격 무효':hit.has(a.t.id)?'공격받은 대상 치료':'공격받지 않은 대상 살해';
 // Ordinary attacks, treatments and redirections reveal no private outcome until the post-game replay.
 const hacks=[];
 if(guard){
   const intercepted=applied.filter(a=>a.original.id===guard.t.id&&a.t.id===guard.p.id);
   const labels=intercepted.map(a=>['mafia','zombie'].includes(a.p.role)?'공격':a.p.role==='doctor'?'치료':a.p.role==='mad'?(hit.has(a.t.id)?'치료':'치명적 효과'):a.p.role==='hacker'?'해킹':a.p.role==='thug'?'협박':['police','medium','reporter'].includes(a.p.role)?'정보 확인':a.p.role==='cleric'?'부활':'밤 효과');
   replayRows.get(guard.p.id).outcome=labels.length?'대신 받은 효과: '+[...new Set(labels)].join(' · '):'대신 받은 효과 없음';
 }
 // Information, hacking, contact, and resurrection are retained even if the actor dies. Reporting requires survival.
 // Resolve contacts before investigations for consistent information ordering. Police detects active attackers, not the hacker.
 for(const a of [...applied.filter(a=>a.p.role==='hacker'),...applied.filter(a=>a.p.role!=='hacker')]){const {p,t}=a,row=replayRows.get(p.id);if(p.role==='hacker'){
   if(t.role==='mafia'){
     if(!p.contacted){
       p.contacted=true;row.outcome='마피아와 접선 성공';
       recordContact(r,p,t,'hacker');
       note(p,`접선 성공: ${t.name} (${ROLES[t.role].name})`);
       note(t,`해커 ${p.name}님과 접선했습니다.`);
     }else{row.outcome='이미 접선한 마피아';note(p,`${t.name}님과 이미 접선했습니다.`);}
   }
   else{hacks.push({id:t.id,affectedNight:r.day+1});row.outcome=`${r.day+1}일 차 밤 성공률 30%`+(p.contacted?' · 직업 확인: '+ROLES[t.role].name:'');if(p.contacted){recordEffect(r,p,'hackRole',{targetName:t.name,targetRole:t.role});note(p,`해킹 정보: ${t.name}님의 직업은 ${ROLES[t.role].name}입니다.`)}}
 }else if(p.role==='police'){const faction=policeSeesMafia(t)?'mafia':'citizen';row.outcome='진영 조사: '+(faction==='mafia'?'마피아':'시민');recordInvestigation(r,p,t,{faction});note(p,`${t.name}님의 진영은 ${faction==='mafia'?'마피아':'시민'}입니다.`)}
 else if(p.role==='reporter'){row.outcome='취재 성공 · 공개 직업: '+ROLES[t.role].name;p.used=true;r.pendingNewspaper={id:id(),targetName:t.name,targetRole:t.role};note(p,'취재 성공! 다음 날 신문을 통해 직업을 공개합니다.')}
 else if(p.role==='medium'){row.outcome='사망자 직업 확인: '+ROLES[t.role].name;recordInvestigation(r,p,t,{targetRole:t.role});note(p,`${t.name}님의 직업은 ${ROLES[t.role].name}입니다.`)}
 else if(p.role==='cleric'){if(!t.alive){t.alive=true;row.outcome='대상 부활 성공';}else row.outcome='대상 이미 생존';}}
 // Intimidation uses the same redirected target as other effects, even if the thug or guard dies.
 // A dead recipient cannot vote and the effect never falls back to the protected player.
 const intimidations=[];
 for(const a of applied.filter(a=>a.p.role==='thug')){const row=replayRows.get(a.p.id);if(a.t.alive){intimidations.push({id:a.t.id,affectedDay:r.day+1});row.outcome=`${r.day+1}일 차 투표권 박탈`;}else row.outcome='대상 사망 · 투표권 박탈 없음';}
 r.pendingMorning={id:id(),nightDay:r.day,before,cancelled,hacks,intimidations,deaths:r.players.filter(p=>before[p.id]&&!p.alive).map(p=>({id:p.id,name:p.name})),revivals:r.players.filter(p=>!before[p.id]&&p.alive).map(p=>({id:p.id,name:p.name}))};
 replayDay(r).night={actions:[...replayRows.values()],deaths:r.pendingMorning.deaths.map(t=>replayPlayer(get(r,t.id))),revivals:r.pendingMorning.revivals.map(t=>replayPlayer(get(r,t.id))),conversions:[...converted].map(playerId=>replayPlayer(get(r,playerId)))};
 r.pendingNight=null;
}

function updateDuel(r,now=Date.now()){
 const d=r.duel;if(d&&!d.winnerId&&now>=d.expiresAt){d.winnerId=d.attackerId;d.reason='timeout';}
}
function duelView(r,p,now=Date.now()){
 const d=r.phase==='nightResult'?r.duel:null;
 if(!d||![d.attackerId,d.vigilanteId].includes(p.id))return null;
 updateDuel(r,now);
 const opponent=get(r,p.id===d.attackerId?d.vigilanteId:d.attackerId);
 const stage=d.winnerId?'result':now<d.readyAt?'intro':now<d.signalAt?'wait':'signal';
 return {id:d.id,day:d.day,chance:d.chance,stage,opponentName:opponent.name,opponentRole:opponent.role,serverTime:now,
  ...(stage==='intro'?{readyAt:d.readyAt}:{}),
  ...(stage==='signal'?{cueToken:d.cueToken,expiresAt:d.expiresAt}:{}),
  ...(stage==='result'?{won:d.winnerId===p.id,reason:d.reason}:{})};
}
function duelFire(r,p,duelId,cueToken,now=Date.now()){
 const d=r.duel;
 requireThat(r.phase==='nightResult'&&d&&d.id===duelId&&[d.attackerId,d.vigilanteId].includes(p.id),'현재 결투에 참여할 수 없습니다.');
 updateDuel(r,now);
 if(d.winnerId)return;
 requireThat(now>=d.readyAt,'아직 결투 준비 중입니다.');
 if(now<d.signalAt||cueToken!==d.cueToken){d.winnerId=p.id===d.attackerId?d.vigilanteId:d.attackerId;d.reason='early';}
 else{d.winnerId=p.id;d.reason='reaction';}
}
function finishPendingNight(r,now){
 updateDuel(r,now);
 if(r.phase==='nightResult'&&r.pendingNight&&now>=r.pendingNight.resolveAt)finishNightResolution(r,r.pendingNight.context);
}
function beginVote(r,now){requireThat(r.phase==='day','토론 중에만 투표를 시작할 수 있습니다.');r.votes.clear();r.voteReport=null;setPhase(r,'vote',now);log(r,'투표가 시작되었습니다.')}
function vote(r,p,target,now=Date.now()){requireThat(r.phase==='vote'&&p.alive,'현재 투표할 수 없습니다.');requireThat(p.voteBlockedDay!==r.day,'협박당하여 오늘은 투표할 수 없습니다.');requireThat(!r.votes.has(p.id),'이미 투표했습니다.');requireThat(target===null||(target!==p.id&&get(r,target)?.alive),'선택할 수 없는 대상입니다.');r.votes.set(p.id,target);if(eligibleVoters(r).every(x=>r.votes.has(x.id)))resolveVote(r,now)}
const VOTE_RESULT_MS=4000,JUDGMENT_TOSS_MS=2100,MAYOR_TOSS_MS=3000,JUDGMENT_FINAL_MS=4500;
function judgmentStage(r,stage,now,duration){r.judgment.stage=stage;r.judgment.stageStartedAt=now;r.deadline=now+duration;}
function resolveVote(r,now=Date.now()){
 if(r.phase!=='vote')return;
 const voters=eligibleVoters(r),submitted=voters.filter(p=>r.votes.has(p.id)).map(p=>r.votes.get(p.id));
 const counts=new Map();for(const t of submitted)if(t&&get(r,t)?.alive)counts.set(t,(counts.get(t)||0)+1);
 const max=Math.max(0,...counts.values());
 const tally=[...counts].map(([id,n])=>({id,name:nameOf(get(r,id)),n})).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'ko'));
 const top=tally.filter(x=>x.n===max),kind=top.length===1?'winner':top.length?'tie':'none';
 const abstentions=submitted.filter(t=>t===null).length;
 r.voteReport={id:id(),day:r.day,kind,counts:tally,top,abstentions,unsubmitted:voters.length-submitted.length};
 replayDay(r).vote={kind,counts:tally.map(x=>({...x})),top:top.map(x=>({...x})),abstentions,unsubmitted:r.voteReport.unsubmitted};
 r.phase='voteResult';r.deadline=now+VOTE_RESULT_MS;r.timeAdjustments.clear();
 log(r,`투표 결과: ${tally.length?tally.map(x=>x.name+' '+x.n+'표').join(', '):'유효 투표 없음'} · 기권 ${abstentions}명 · 미투표 ${r.voteReport.unsubmitted}명.`);
 if(kind==='tie')log(r,'최다 득표 동률: 심판 없이 밤으로 이동합니다.');
 if(kind==='none')log(r,'유효 투표 없음. 심판 없이 밤으로 이동합니다.');
}
function advanceVoteResult(r,now){
 const report=r.voteReport;
 if(!report||report.kind!=='winner'){nextNight(r,now);return;}
 const target=get(r,report.top[0].id),initialDeath=r.roll(50);
 r.judgment={id:id(),target:target.id,initialDeath,death:initialDeath,used:false,rerolled:false,abilitySuccess:null,rerollDeath:null,counts:report.counts.map(({id,n})=>({id,n}))};
 r.phase='judgment';judgmentStage(r,'initial',now,JUDGMENT_TOSS_MS);log(r,`${target.name}님이 심판대에 올랐습니다. 동전을 던집니다.`);
}
function showFinalJudgment(r,now){
 const j=r.judgment,t=get(r,j.target);
 judgmentStage(r,'final',now,JUDGMENT_FINAL_MS);
 log(r,`${t.name}님 최종 심판: ${j.death?'사망':'생존'}.`);
}
function advanceJudgment(r,now){
 if(r.phase!=='judgment'||!r.judgment)return;
 const j=r.judgment,t=get(r,j.target);
 switch(j.stage){
 case 'initial':
  log(r,`${t.name}님 최초 판정: ${j.initialDeath?'사망':'생존'}.`);
  if(alive(r).some(p=>p.role==='mayor'))judgmentStage(r,'decision',now,r.settings.judgment*1000);else showFinalJudgment(r,now);
  break;
 case 'decision':showFinalJudgment(r,now);break;
 case 'mayor':
  if(j.abilitySuccess){j.rerolled=true;j.death=j.rerollDeath;log(r,'마을 이장 능력 성공! 심판 동전을 다시 던집니다.');judgmentStage(r,'reroll',now,JUDGMENT_TOSS_MS);}
  else{log(r,'마을 이장 능력 실패: 최초 결과 유지.');showFinalJudgment(r,now);}
  break;
 case 'reroll':showFinalJudgment(r,now);break;
 case 'final':finalJudgment(r,now);break;
 }
}
function finalJudgment(r,now){if(r.phase!=='judgment'||r.judgment?.stage!=='final')return;const j=r.judgment,t=get(r,j.target);const m=alive(r).find(p=>p.role==='mayor');replayDay(r).judgment={target:replayPlayer(t),initialDeath:j.initialDeath,finalDeath:j.death,rerolled:j.rerolled,mayor:m?{actor:replayPlayer(m),status:j.abilitySuccess!==null?(j.abilitySuccess?'success':'failed'):j.used?'declined':'timeout',chance:j.abilitySuccess!==null?50:null}:null};if(j.death){t.alive=false;recordEffect(r,t,'death',{cause:'judgment'});}nextNight(r,now)}
function mayor(r,p,use,now=Date.now()){
 requireThat(r.phase==='judgment'&&r.judgment.stage==='decision'&&p.alive&&p.role==='mayor'&&!r.judgment.used,'재판정할 수 없습니다.');
 const j=r.judgment;j.used=true;
 if(use){const result=recordRoll(r,p,'mayor',50);j.abilitySuccess=result.success;if(result.success)j.rerollDeath=r.roll(50);log(r,'마을 이장이 재판정 능력을 시도했습니다.');judgmentStage(r,'mayor',now,MAYOR_TOSS_MS);}
 else{log(r,'재판정을 사용하지 않았습니다.');showFinalJudgment(r,now)}
}
function publicJudgment(r){if(r.phase!=='judgment'||!r.judgment)return null;const j=r.judgment,pending=['initial','mayor','reroll'].includes(j.stage);return {id:j.id,target:j.target,stage:j.stage,stageStartedAt:j.stageStartedAt,used:j.used,rerolled:j.rerolled,initialDeath:j.stage==='initial'?null:j.initialDeath,death:pending?null:j.death,counts:j.counts};}
function tick(r,now=Date.now()){finishPendingNight(r,now);if(!r.deadline||now<r.deadline)return;switch(r.phase){case 'day':beginVote(r,now);break;case 'vote':resolveVote(r,now);break;case 'voteResult':advanceVoteResult(r,now);break;case 'judgment':advanceJudgment(r,now);break;case 'night':resolveNight(r,now);break;case 'nightResult':nextDay(r,now);break;}}
function state(r,p,now=Date.now()){
 const visibleTeam=r.players.filter(q=>q.id!==p.id&&((p.role==='mafia'&&(q.role==='hacker'&&q.contacted||q.role==='zombie'&&q.turned))||(p.role==='hacker'&&p.contacted&&(q.role==='mafia'||q.role==='zombie'&&q.turned))||(p.role==='zombie'&&p.turned&&(q.role==='mafia'||q.role==='hacker'&&q.contacted))));
 const nightRoll=currentRoll(r,p),canSkipNight=r.phase==='night'&&canAct(p)&&targets(r,p).length>0&&!r.actions.has(p.id),canRoll=canSkipNight&&!nightRoll,canNight=canSkipNight&&nightRoll?.success===true,voteBlocked=p.alive&&['day','vote'].includes(r.phase)&&p.voteBlockedDay===r.day,canVote=r.phase==='vote'&&p.alive&&!voteBlocked&&!r.votes.has(p.id);
 return {code:r.code,matchId:r.matchId??null,practice:r.practice?{role:r.practice.role}:null,phase:r.phase,day:r.day,deadline:r.deadline,serverTime:now,host:r.host,settings:r.settings,roles:r.roles||defaultRoles(r.players.length),players:r.players.map(q=>({id:q.id,name:q.name,appearance:appearance.normalize(q.appearance),ready:r.phase==='lobby'?(q.id===r.host||q.ready===true):undefined,alive:publicAlive(r,q),bot:q.bot===true,online:q.bot||now-q.lastSeen<12000,...(r.phase==='ended'?{role:q.role,team:mafiaSide(q)?'마피아':'시민'}:{})})),me:{id:p.id,role:p.role,alive:publicAlive(r,p),team:p.role?(mafiaSide(p)?'마피아':'시민'):null,contacted:p.contacted,contactNotice:p.contactNotices.at(-1)||null,contactNotices:p.contactNotices,investigationResults:p.investigationResults,effectNotices:p.effectNotices,turned:p.turned,duel:duelView(r,p,now),used:p.used,chance:chance(r,p),nextChance:['day','vote','voteResult','judgment','night'].includes(r.phase)&&p.hackedNight===r.day?30:50,inbox:p.inbox,allies:visibleTeam.map(q=>({id:q.id,name:q.name,role:q.role})),nightRoll,rollResult:p.rollResult,canRoll,canNight,canSkipNight,canVote,voteBlocked,timeAdjustment:timeAdjustmentState(r,p,now),chatChannel:writableChatChannel(r,p),chatChannels:readableChatChannels(r,p),emoteReadyAt:r.emotes.has(p.id)?r.emotes.get(p.id).sentAt+EMOTE_COOLDOWN_MS:0,emoteTargets:emoteTargets(r,p),canJudge:r.phase==='judgment'&&r.judgment.stage==='decision'&&p.alive&&p.role==='mayor'&&!r.judgment.used,submitted:r.phase==='night'?r.actions.has(p.id):r.phase==='vote'?r.votes.has(p.id):false,targets:canNight?targets(r,p).map(x=>x.id):canVote?alive(r).filter(x=>x.id!==p.id).map(x=>x.id):[]},log:r.log,chat:r.chat.filter(c=>readableChatChannels(r,p).includes(c.channel)),emotes:emotesFor(r,p,now),progress:r.phase==='vote'?{done:eligibleVoters(r).filter(q=>r.votes.has(q.id)).length,total:eligibleVoters(r).length}:null,judgment:publicJudgment(r),voteReport:r.voteReport,newspaper:r.newspaper,morningReport:r.morningReport,resultId:r.resultId,winner:r.winner,...(r.phase==='ended'?{replay:r.replay}:{})};
}
function writableChatChannel(r,p){
 if(!publicAlive(r,p))return 'dead';
 if(r.phase==='night'&&countedMafia(p))return 'mafia';
 if(['day','vote','lobby','ended'].includes(r.phase))return 'public';
 return null;
}
function readableChatChannels(r,p){
 const channels=['public'];
 if(publicAlive(r,p)&&countedMafia(p))channels.push('mafia');
 if(!publicAlive(r,p))channels.push('dead');
 return channels;
}
function chat(r,p,message,expectedChannel){
 const channel=writableChatChannel(r,p);
 requireThat(channel,'현재 대화할 수 없습니다.');
 requireThat(expectedChannel===undefined||expectedChannel===channel,'대화 채널이 변경되었습니다. 채널을 확인하고 다시 보내세요.');
 requireThat(typeof message==='string'&&message.trim().length>0&&message.trim().length<=300,'메시지는 1~300자로 입력하세요.');
 r.chat.push({id:id(),senderId:p.id,name:p.name,text:message.trim(),channel,day:r.day,sentAt:Date.now()});
 if(r.chat.length>200)r.chat.shift();
}
// Target options follow the same visibility boundary as the selected channel.
function emoteTargets(r,p){
 const channel=writableChatChannel(r,p);
 if(!channel)return [];
 return r.players.filter(q=>q.id!==p.id&&(channel==='dead'?!publicAlive(r,q):publicAlive(r,q)&&(channel==='public'||countedMafia(q)))).map(q=>q.id);
}
function emote(r,p,kind,channel,phase,day,now=Date.now(),targetId=null){
 const actual=writableChatChannel(r,p);
 requireThat(actual&&actual===channel&&phase===r.phase&&day===r.day,'이모션을 사용할 수 없는 상태입니다.');
 requireThat(typeof kind==='string'&&Object.hasOwn(EMOTES,kind),'존재하지 않는 이모션입니다.');
 requireThat(targetId===null||(kind==='middle'&&typeof targetId==='string'&&emoteTargets(r,p).includes(targetId)),'선택할 수 없는 이모션 대상입니다.');
 const last=r.emotes.get(p.id);
 requireThat(!last||now-last.sentAt>=EMOTE_COOLDOWN_MS,'잠시 후 이모션을 다시 사용하세요.');
 r.emotes.set(p.id,{id:id(),senderId:p.id,kind,channel:actual,phase:r.phase,day:r.day,sentAt:now,targetId});
}
function emotesFor(r,p,now){
 const channels=readableChatChannels(r,p);
 return [...r.emotes.values()].filter(e=>{
  const sender=get(r,e.senderId);
  return sender&&e.phase===r.phase&&e.day===r.day&&now>=e.sentAt&&now-e.sentAt<EMOTE_MS&&channels.includes(e.channel)
   &&(e.channel==='dead'?!publicAlive(r,sender):publicAlive(r,sender));
 });
}
function reset(r){requireThat(r.phase==='ended','게임 종료 후에만 대기실로 돌아갈 수 있습니다.');r.phase='lobby';r.matchId=null;r.day=0;r.deadline=0;r.replay=[];r.timeAdjustments.clear();r.winner=null;r.judgment=null;r.voteReport=null;r.pendingNewspaper=null;r.newspaper=null;r.pendingMorning=null;r.pendingNight=null;r.duel=null;r.morningReport=null;r.resultId=null;r.actions.clear();r.nightRolls.clear();r.votes.clear();r.chat=[];r.emotes.clear();r.log=['새 게임을 준비합니다.'];for(const p of r.players)Object.assign(p,{role:null,ready:false,alive:true,contacted:false,contactNotices:[],investigationResults:[],effectNotices:[],turned:false,hackedNight:0,voteBlockedDay:0,used:false,rollResult:null,inbox:[]})}
module.exports={ROLES,ORDER,validateAppearance,setAppearance,newRoom,join,start,beginVote,adjustTime,vote,resolveVote,mayor,finalJudgment,nextNight,nextDay,rollNight,submitNight,resolveNight,duelView,duelFire,tick,state,chat,emote,reset,validateRoles,defaultRoles,canAct,targets,countedMafia,mafiaSide,endIfWin,requireThat};
