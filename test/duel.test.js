'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const g=require('../game'),practice=require('../practice');
const create=(roles=['mafia','vigilante','doctor','police','mayor'],rolls=[])=>{
 const checked=[],r=g.newRoom('DUEL01','마피아닉',1000,chance=>{checked.push(chance);return rolls.length?rolls.shift():true});
 for(let i=1;i<roles.length;i++)g.join(r,i===1?'자경단닉':'참가자'+i);
 r.players.forEach((p,i)=>p.role=roles[i]);
 r.roles=[...roles];r.phase='night';r.day=1;r.deadline=50000;
 return {r,checked,m:r.players[0],v:r.players[1],o:r.players[2]};
};
function choose(r,p,target){
 g.rollNight(r,p,1100);
 if(r.phase==='night'&&g.state(r,p,1100).me.canNight)r.actions.set(p.id,target.id);
}
function attack(f,now=2000){choose(f.r,f.m,f.v);g.resolveNight(f.r,now);return f;}
function finish(r){const deadline=r.deadline;if(r.pendingNight)g.tick(r,r.pendingNight.resolveAt);g.tick(r,deadline);}

test('vigilante is a civilian passive role, automatically enters a private duel after a successful lethal Mafia hit',()=>{
 const {r,m,v,o,checked}=attack(create());
 assert.equal(g.ROLES.vigilante.team,'시민');assert.equal(g.canAct(v),false);
 assert.deepEqual(checked,[50,50]);assert(v.used);assert.equal(r.phase,'nightResult');
 const d=r.duel;assert(d);assert.equal(r.deadline,16400);
 const intro=g.state(r,v,2000).me.duel;
 assert.equal(intro.opponentName,m.name);assert.equal(intro.opponentRole,'mafia');
 assert.equal(g.state(r,m,2000).me.duel.opponentName,v.name);
 assert.equal(g.state(r,o,2000).me.duel,null);
 assert.equal(intro.stage,'intro');assert.equal(intro.cueToken,undefined);assert.equal(intro.signalAt,undefined);
 const wait=g.duelView(r,v,d.readyAt);assert.equal(wait.stage,'wait');assert.equal(wait.cueToken,undefined);
 assert.throws(()=>g.duelFire(r,o,d.id,d.cueToken,d.signalAt),/참여/);
 assert.throws(()=>g.duelFire(r,v,'bad',d.cueToken,d.signalAt),/참여/);
 assert.equal(g.duelView(r,v,d.signalAt).cueToken,d.cueToken);
 assert(!JSON.stringify(g.state(r,o,d.signalAt)).includes(d.cueToken));
 g.duelFire(r,v,d.id,d.cueToken,d.signalAt+200);
 g.duelFire(r,m,d.id,d.cueToken,d.signalAt+250); // first accepted request wins.
 assert.equal(g.duelView(r,v,d.signalAt+300).won,true);
 assert.equal(g.duelView(r,m,d.signalAt+300).won,false);
 assert.equal(g.duelView(r,o,d.signalAt+300),null);
 g.tick(r,r.pendingNight.resolveAt);
 assert.equal(m.alive,false);assert.equal(v.alive,true);
 assert(g.state(r,o,r.deadline-1).players.every(p=>p.alive)); // no public night mortality
 assert.equal(g.state(r,o,r.deadline-1).morningReport,null);
 assert(!g.state(r,o,r.deadline-1).log.some(msg=>msg.includes('결투')));
 finish(r);
 assert.equal(r.phase,'ended');assert.equal(r.winner,'시민');
 assert.deepEqual(r.morningReport.deaths.map(x=>x.id),[m.id]);assert.equal(r.duel,null);
 assert(r.replay[0].night.actions.some(a=>a.actor.role==='vigilante'&&a.outcome.includes('결투 승리')));
});
test('failure to activate and no actual vigilante use the same public night duration and produce no duel data',()=>{
 const failed=attack(create(undefined,[true,false]),2000);
 assert.equal(failed.r.duel,null);assert(failed.v.used);
 assert.deepEqual(failed.checked,[50,50]);
 assert.equal(failed.r.deadline,16400);assert(failed.r.pendingNight);
 const without=create(['mafia','hacker','doctor','police','mayor']);
 without.r.roles.push('vigilante');attack(without,2000);
 assert.equal(without.r.duel,null);assert.equal(without.r.deadline,failed.r.deadline);
 finish(failed.r);assert(!failed.v.alive&&failed.m.alive);
});
test('physician and mad physician healing or a gatekeeper interception prevent the duel and preserve the passive attempt',()=>{
 for(const role of ['doctor','mad','gate']){
  const f=create(['mafia','vigilante',role,'police','mayor']),{r,m,v,o}=f;
  choose(r,m,v);choose(r,o,v);g.resolveNight(r,2000);
  assert.equal(r.duel,null);assert.equal(v.used,false);assert.deepEqual(f.checked,[50,50]);
  finish(r);assert(v.alive);
  if(role==='gate')assert(!o.alive);
 }
});
test('zombie and mad physician lethal effects activate the same private duel, with correct identity, outcomes and replay',()=>{
 for(const role of ['zombie','mad'])for(const outcome of ['win','lose','timeout','failed']){
  const f=create(['mafia','vigilante',role,'police','mayor'],outcome==='failed'?[true,false]:[]),{r,m,v,o,checked}=f;
  if(role==='zombie')o.turned=true;
  choose(r,o,v);g.resolveNight(r,2000);assert(v.used);assert.deepEqual(checked,[50,50]);
  if(outcome==='failed'){assert.equal(r.duel,null);}
  else{
   const d=r.duel;assert(d);assert.equal(d.attackerId,o.id);
   assert.equal(g.duelView(r,v,d.readyAt).opponentRole,role);
   assert.equal(g.duelView(r,v,d.readyAt).opponentName,o.name);
   assert.equal(g.duelView(r,o,d.readyAt).opponentRole,'vigilante');
   assert.equal(g.duelView(r,m,d.signalAt),null);
   assert.throws(()=>g.duelFire(r,m,d.id,d.cueToken,d.signalAt),/참여/);
   if(outcome==='win')g.duelFire(r,v,d.id,d.cueToken,d.signalAt);
   if(outcome==='lose')g.duelFire(r,o,d.id,d.cueToken,d.signalAt);
   if(outcome==='timeout')assert.equal(g.duelView(r,o,d.expiresAt).won,true);
  }
  finish(r);assert.equal(v.alive,outcome==='win');assert.equal(o.alive,outcome!=='win');assert(m.alive);
  if(outcome==='win')assert(r.replay[0].night.actions.some(a=>a.actor.id===o.id&&a.outcome==='결투 패배 · 공격 무효'));
 }
});
test('hacked passive roll uses 30%, used passive never retries, and a vote execution never rolls the passive',()=>{
 const hacked=create();hacked.v.hackedNight=1;attack(hacked);assert.deepEqual(hacked.checked,[50,30]);assert.equal(hacked.r.duel.chance,30);
 const used=create();used.v.used=true;attack(used);assert.equal(used.r.duel,null);assert.deepEqual(used.checked,[50]);finish(used.r);assert(!used.v.alive);
 const f=create(),{r,m,v,o}=f;r.phase='day';g.beginVote(r,2000);
 for(const p of r.players)g.vote(r,p,p.id===v.id?o.id:v.id,2100);
 for(let i=0;i<5&&r.phase!=='night';i++)g.tick(r,r.deadline);
 assert.equal(v.alive,false);assert.equal(v.used,false);assert.equal(r.duel,null);assert.deepEqual(f.checked,[50]);
});
test('guardian intercepts a mad physician lethal effect and zombie attacks; no duel if the vigilante is protected',()=>{
 for(const role of ['zombie','mad']){
  const f=create(['mafia','vigilante',role,'gate','police','mayor']);if(role==='zombie')f.o.turned=true;
  choose(f.r,f.o,f.v);choose(f.r,f.r.players[3],f.v);g.resolveNight(f.r,2000);
  assert.equal(f.r.duel,null);assert.equal(f.v.used,false);finish(f.r);assert(f.v.alive);assert(!f.r.players[3].alive);
 }
 const f=create(['mafia','vigilante','zombie','doctor','police']);f.o.turned=true;
 choose(f.r,f.o,f.v);choose(f.r,f.r.players[3],f.v);g.resolveNight(f.r,2000);
 assert.equal(f.r.duel,null);assert.equal(f.v.used,false);finish(f.r);assert(f.v.alive);
});
test('early fire loses, timeout defaults to the attacker, and the server rejects a premature ready-stage request',()=>{
 for(const outcome of ['v-early','m-early','m-first','timeout','invalid-token']){
  const {r,m,v}=attack(create()),d=r.duel;
  assert.throws(()=>g.duelFire(r,m,d.id,null,d.readyAt-1),/준비/);
  if(outcome==='v-early')g.duelFire(r,v,d.id,null,d.readyAt);
  if(outcome==='m-early')g.duelFire(r,m,d.id,null,d.readyAt);
  if(outcome==='m-first')g.duelFire(r,m,d.id,g.duelView(r,m,d.signalAt).cueToken,d.signalAt+100);
  if(outcome==='invalid-token')g.duelFire(r,v,d.id,'guessed',d.signalAt+100);
  if(outcome==='timeout')assert.equal(g.duelView(r,v,d.expiresAt).reason,'timeout');
  finish(r);
  assert.equal(v.alive,outcome==='m-early');assert.equal(m.alive,outcome!=='m-early');
 }
});
test('victory stops the Mafia hit but an independent zombie hit still applies; reset clears the duel',()=>{
 const {r,m,v,o}=create(['mafia','vigilante','zombie','police','mayor','doctor']);
 o.turned=true;choose(r,m,v);choose(r,o,v);g.resolveNight(r,2000);
 g.duelFire(r,v,r.duel.id,r.duel.cueToken,r.duel.signalAt);finish(r);
 assert.equal(m.alive,false);assert.equal(v.alive,false);assert.equal(o.alive,true);
 r.phase='ended';g.reset(r);assert.equal(r.duel,null);assert.equal(r.pendingNight,null);assert(r.players.every(p=>!p.used&&p.alive));
});
test('AI participates using the server cue, not the secret signal timestamp',()=>{
 const f=attack(create()),{r,m,v}=f;v.bot=true;r.practice={role:'mafia',phaseKey:'',next:0,talked:0};
 const d=r.duel;
 practice.tick(r,d.readyAt);practice.tick(r,d.signalAt-1);
 assert.equal(d.winnerId,null);
 for(let now=d.signalAt;now<d.expiresAt;now+=150)practice.tick(r,now);
 assert.equal(d.winnerId,v.id);
});
test('HTTP endpoints keep room settings readable by members while only host mutates; duel signal is private and outsider clicks fail',async()=>{
 const {server,rooms}=require('../server');
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 async function post(data,session){
  const res=await fetch(base+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',...(session?{'X-Room':session.code,Authorization:'Bearer '+session.token}:{})},body:JSON.stringify(data)});
  return {status:res.status,...await res.json()};
 }
 async function get(path,p){const res=await fetch(base+path,{headers:{'X-Room':p.code,Authorization:'Bearer '+p.token}});return {status:res.status,...await res.json()};}
 try{
  const host=await post({action:'create',name:'H'}),v=await post({action:'join',name:'V',code:host.code}),o=await post({action:'join',name:'O',code:host.code}),p=await post({action:'join',name:'P',code:host.code});
  const roles=['mafia','vigilante','doctor','police','mayor'],settings={day:60,vote:25,night:40,judgment:15};
  assert.equal((await post({action:'settings',roles,settings},host)).status,200);
  const outsider=await get('/api/state',o);assert.deepEqual(outsider.settings,settings);assert.deepEqual(outsider.roles,roles);
  assert.equal((await post({action:'settings',roles,settings:{...settings,day:90}},o)).status,400);
  assert.deepEqual((await get('/api/state',o)).settings,settings);
  assert(outsider.players.every(q=>q.role===undefined));
  const r=rooms.get(host.code),now=Date.now();r.phase='night';r.day=1;r.deadline=now+45000;r.roll=()=>true;
  r.players.forEach((q,i)=>q.role=roles[i]);g.rollNight(r,r.players[0],now);r.actions.set(r.players[0].id,r.players[1].id);g.resolveNight(r,now);
  // Set the real server-controlled cue to "now" in this in-memory test only.
  r.duel.readyAt=now-100;r.duel.signalAt=now-10;r.duel.expiresAt=now+2000;
  assert.equal((await get('/api/duel',o)).duel,null);
  const privateView=(await get('/api/duel',v)).duel;assert.equal(privateView.opponentName,'H');assert.equal(privateView.stage,'signal');
  assert.equal((await post({action:'duelFire',duelId:privateView.id,cueToken:privateView.cueToken},o)).status,400);
  const win=await post({action:'duelFire',duelId:privateView.id,cueToken:privateView.cueToken},v);
  assert.equal(win.status,200);assert.equal(win.state.me.duel.won,true);
  assert.equal((await get('/api/state',p)).me.duel,null);
  assert((await get('/api/state',o)).players.every(q=>q.alive));
 }finally{rooms.clear();await new Promise(ok=>server.close(ok));}
});
