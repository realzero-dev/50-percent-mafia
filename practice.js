'use strict';
const {randomInt}=require('node:crypto');
const g=require('./game');
const choose=a=>a.length?a[randomInt(a.length)]:null;
const knownTeam=(v,p)=>{
 if(p.id===v.me.id)return v.me.team;
 if(v.me.allies.some(a=>a.id===p.id))return '마피아';
 for(const role of ['mafia','zombie','mad','vigilante']){const title=g.ROLES[role].name,opponent=p.name+'님('+title+')';if(v.me.inbox.some(msg=>msg==='결투 승리: '+opponent+'의 공격을 막았습니다.'||msg==='결투 승리: '+opponent||msg==='결투 패배: '+opponent))return g.ROLES[role].team.startsWith('마피아')?'마피아':'시민';}
 for(let i=v.me.inbox.length-1;i>=0;i--){
  const msg=v.me.inbox[i];
  if(msg===p.name+'님의 진영은 마피아입니다.')return '마피아';
  if(msg===p.name+'님의 진영은 시민입니다.')return '시민';
  const prefix='해킹 정보: '+p.name+'님의 직업은 ';
  if(msg.startsWith(prefix)){const role=Object.values(g.ROLES).find(x=>msg===prefix+x.name+'입니다.');if(role)return role.team.startsWith('마피아')?'마피아':'시민'}
 }
 for(let i=v.log.length-1;i>=0;i--){
  const prefix='기자의 취재 결과: '+p.name+'님의 직업은 ';
  if(v.log[i].startsWith(prefix)){const role=Object.values(g.ROLES).find(x=>v.log[i]===prefix+x.name+'.');if(role)return role.team.startsWith('마피아')?'마피아':'시민'}
 }
 return null;
};
function create(code,name,count,role,now=Date.now(),roll){
 g.requireThat(Number.isInteger(count)&&count>=4&&count<=11,'연습 인원은 4~11명으로 설정하세요.');
 g.requireThat(role===null||Object.hasOwn(g.ROLES,role),'올바른 연습 직업을 선택하세요.');
 const r=g.newRoom(code,name,now,roll);let i=1;
 while(r.players.length<count){let botName='AI '+i++;if(r.players.some(p=>p.name===botName))continue;const p=g.join(r,botName);p.bot=true;}
 r.practice={role,phaseKey:'',next:0,talked:0};r.roles=[...g.ORDER];r.settings={day:60,vote:30,night:45,judgment:20};
 g.start(r,now);return r;
}
function restart(r,now=Date.now()){
 g.requireThat(r.practice,'연습 모드에서만 다시 시작할 수 있습니다.');
 r.phase='lobby';r.practice.phaseKey='';r.practice.next=0;r.practice.talked=0;g.start(r,now);
}
function selectTarget(v,voting=false){
 const all=v.players.filter(p=>v.me.targets.includes(p.id));
 if(!all.length)return null;
 const role=v.me.role,team=v.me.team;
 if(voting){
  const suspicious=all.filter(p=>knownTeam(v,p)===(team==='마피아'?'시민':'마피아'));
  const notAllies=all.filter(p=>knownTeam(v,p)!==team);
  if(suspicious.length)return choose(suspicious).id;
  return choose(notAllies.length?notAllies:all).id;
 }
 if(role==='doctor'||role==='cleric'){const citizens=all.filter(p=>knownTeam(v,p)==='시민');const self=all.find(p=>p.id===v.me.id);if(self&&randomInt(3)===0)return self.id;return choose(citizens.length?citizens:all).id}
 if(['mafia','zombie','hacker'].includes(role)){const others=all.filter(p=>p.id!==v.me.id),noAllies=others.filter(p=>knownTeam(v,p)!=='마피아');return choose(noAllies.length?noAllies:others)?.id??null}
 if(['police','reporter','medium'].includes(role)){const unknown=all.filter(p=>!knownTeam(v,p));return choose(unknown.length?unknown:all).id}
 return choose(all).id;
}
function say(r,p,now){
 const v=g.state(r,p,now);
 const suspect=v.players.find(q=>q.alive&&q.id!==p.id&&knownTeam(v,q)===(v.me.team==='마피아'?'시민':'마피아'));
 const messages=['아직 정보가 부족하네요.','지난 판정 결과를 살펴보는 게 좋겠어요.','이번 투표는 신중하게 해요.','다른 분들의 의견이 궁금해요.'];
 g.chat(r,p,suspect?suspect.name+'님이 조금 의심됩니다.':choose(messages));
}
function tick(r,now=Date.now()){
 if(!r.practice||['lobby','ended'].includes(r.phase))return;
 const p=r.practice,key=r.day+':'+r.phase;
 if(p.phaseKey!==key){p.phaseKey=key;p.next=now+1200;p.talked=0;return;}
 // Bots react to the same public-to-participant cue, never to hidden signalAt.
 if(r.phase==='nightResult'){
  if(r.duel&&p.duelId!==r.duel.id){p.duelId=r.duel.id;p.duelReactionAt=null;}
  const b=r.players.find(b=>b.bot&&g.duelView(r,b,now)?.stage==='signal');
  if(b){
   const v=g.duelView(r,b,now);
   if(p.duelReactionAt==null)p.duelReactionAt=now+randomInt(350,1051);
   if(now>=p.duelReactionAt)g.duelFire(r,b,v.id,v.cueToken,now);
  }
  return;
 }
 if(now<p.next)return;
 p.next=now+600;
 const aliveBots=r.players.filter(b=>b.bot&&b.alive);
 if(r.phase==='day'&&p.talked<Math.min(2,aliveBots.length)){
  if(aliveBots[p.talked])say(r,aliveBots[p.talked],now);
  p.talked++;p.next=now+2500;return;
 }
 if(r.phase==='vote'){
  const b=aliveBots.find(b=>g.state(r,b,now).me.canVote);
  if(b){g.vote(r,b,selectTarget(g.state(r,b,now),true),now);return;}
 }
 if(r.phase==='judgment'){
  const b=aliveBots.find(b=>g.state(r,b,now).me.canJudge);
  if(b){const v=g.state(r,b,now),target=v.players.find(q=>q.id===v.judgment.target);const reconsider=target?.id===b.id?v.judgment.death:randomInt(3)!==0;g.mayor(r,b,reconsider,now);}
  return;
 }
 if(r.phase==='night'){
  const b=aliveBots.find(b=>g.state(r,b,now).me.canSkipNight);
  if(!b)return;
  let v=g.state(r,b,now);
  if(v.me.canRoll){g.rollNight(r,b,now);if(r.phase!=='night')return;v=g.state(r,b,now);}
  if(v.me.canNight)g.submitNight(r,b,selectTarget(v),now);
 }
}
module.exports={create,restart,tick,selectTarget};
