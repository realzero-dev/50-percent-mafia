'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const g=require('../game'),practice=require('../practice');
test('all 13 roles can be selected; exactly one human and no duplicate roles',()=>{
 for(const role of g.ORDER){for(const count of [4,11]){const r=practice.create('BOT001','human',count,role,1000);assert.equal(r.players.length,count);assert.equal(r.players[0].role,role);assert.equal(r.players.filter(p=>p.bot).length,count-1);assert.equal(new Set(r.players.map(p=>p.role)).size,count);assert.equal(r.players.filter(p=>p.role==='mafia').length,1);assert.equal(r.phase,'day');const v=g.state(r,r.players[0],1000);assert.equal(v.practice.role,role);assert(v.players.filter(p=>p.bot).every(p=>p.online&&p.role===undefined&&p.token===undefined));assert.throws(()=>g.join(r,'outsider'),/연습 방/);}}
});
test('practice validation and restart maintain selected role and new game state',()=>{assert.throws(()=>practice.create('BOT001','human',3,null));assert.throws(()=>practice.create('BOT001','human',12,null));assert.throws(()=>practice.create('BOT001','human',4,'invalid'));const r=practice.create('BOT001','AI 1',6,'hacker',1000);assert.equal(new Set(r.players.map(p=>p.name)).size,6);r.players[0].alive=false;r.players[0].contacted=true;r.players[0].used=true;r.day=3;practice.restart(r,20000);assert(r.players[0].alive);assert(!r.players[0].contacted&&!r.players[0].used);assert.equal(r.players[0].role,'hacker');assert.equal(r.day,1);assert.equal(r.phase,'day');});
test('bots talk, vote and use abilities without submitting the human action',()=>{
 let now=1000;const r=practice.create('BOT001','human',6,'police',now,()=>false);const human=r.players[0];
 function pulse(n){for(let i=0;i<n;i++){now+=600;if(['voteResult','judgment'].includes(r.phase))g.tick(r,now);practice.tick(r,now)}}
 pulse(10);assert(r.chat.length>0);assert(r.chat.every(c=>c.name!=='human'));
 g.beginVote(r,now);pulse(16);assert.equal(r.phase,'vote');assert.equal(r.votes.size,5);assert(!r.votes.has(human.id));g.vote(r,human,null,now);
 for(let i=0;i<80&&['voteResult','judgment'].includes(r.phase);i++)pulse(1);
 assert.equal(r.phase,'night');pulse(30);assert.equal(r.phase,'night');assert(g.state(r,human,now).me.canRoll);assert(!r.nightRolls.has(human.id));assert(!r.actions.has(human.id));assert(r.nightRolls.size>=1);
 g.rollNight(r,human,now);assert.equal(r.phase,'nightResult');assert.equal(g.state(r,human,now).me.rollResult.success,false);
});
test('bot police prioritizes known suspects from its own investigation',()=>{const v={me:{id:'a',role:'police',team:'시민',allies:[],inbox:['b님의 진영은 마피아입니다.'],targets:['b','c']},players:[{id:'a',name:'a'},{id:'b',name:'b'},{id:'c',name:'c'}],log:[]};for(let i=0;i<20;i++)assert.equal(practice.selectTarget(v,true),'b')});
test('AI mafia never selects itself as an attack target',()=>{
 const v={me:{id:'a',role:'mafia',team:'마피아',allies:[{id:'b'}],inbox:[],targets:['a','b']},players:[{id:'a',name:'a'},{id:'b',name:'b'}],log:[]};
 assert.equal(practice.selectTarget(v),'b');v.me.targets=['a'];assert.equal(practice.selectTarget(v),null);
});
test('practice bot progression survives simulated complete games across selected roles',()=>{
 let finished=0;
 for(const role of g.ORDER){
  const r=practice.create('BOT001','human',8,role,1000);let now=1000;const h=r.players[0];
  for(let i=0;i<2500&&r.phase!=='ended';i++){
   now+=600;g.tick(r,now);practice.tick(r,now);
   const v=g.state(r,h,now);
   if(v.phase==='day')g.beginVote(r,now);
   else if(v.me.canVote)g.vote(r,h,practice.selectTarget(v,true),now);
   else if(v.me.canJudge)g.mayor(r,h,true,now);
   else if(v.me.canRoll)g.rollNight(r,h,now);
   else if(v.me.canNight)g.submitNight(r,h,practice.selectTarget(v),now);
  }
  if(r.phase==='ended')finished++;
 }
 assert(finished>=8,'at least eight of eleven practice games should conclude within simulated time');
});
