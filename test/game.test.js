'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const g=require('../game');
function fixture(roles, rolls=[]){let r=g.newRoom('ABC123','p0',Date.now(),chance=>{r.seen.push(chance);return rolls.length?rolls.shift():true});r.seen=[];for(let i=1;i<roles.length;i++)g.join(r,'p'+i);r.players.forEach((p,i)=>p.role=roles[i]);r.day=1;r.phase='night';r.deadline=Date.now()+45000;return r}
const act=(r,actor,target)=>{const p=r.players[actor];if(target===null){r.actions.set(p.id,null);return}g.rollNight(r,p);if(r.phase==='night'&&g.state(r,p).me.canNight)r.actions.set(p.id,r.players[target].id)};
test('unique roles, guaranteed Mafia, no ordinary citizen',()=>{let r=g.newRoom('ABC123','a');for(let i=0;i<10;i++)g.join(r,'p'+i);g.start(r);assert.equal(new Set(r.players.map(p=>p.role)).size,11);assert(r.players.some(p=>p.role==='mafia'));assert.equal(g.ROLES.citizen,undefined)});
test('private state never includes another player role or token',()=>{let r=fixture(['mafia','police','doctor','hacker','mayor']);let v=g.state(r,r.players[2]);assert.equal(v.players[0].role,undefined);assert.equal(v.players[0].token,undefined);assert.equal(v.me.role,'doctor');assert(!JSON.stringify(v).includes(r.players[0].token))});
test('Mafia success is rolled exactly once; doctor saves',()=>{let r=fixture(['mafia','doctor','police','mayor','medium'],[true,true]);act(r,0,2);act(r,1,2);g.resolveNight(r);assert.equal(r.players[2].alive,true);assert.deepEqual(r.seen,[50,50]);assert.equal(r.phase,'nightResult')});
test('failed attack is not lethal and failed action is not retriable',()=>{let r=fixture(['mafia','doctor','police','mayor','medium'],[false]);assert.throws(()=>g.submitNight(r,r.players[0],r.players[2].id),/먼저 능력 판정/);g.rollNight(r,r.players[0]);assert.throws(()=>g.rollNight(r,r.players[0]));assert.throws(()=>g.submitNight(r,r.players[0],r.players[2].id));g.resolveNight(r);assert(r.players[2].alive);assert.deepEqual(r.seen,[50])});
test('mad doctor saves an attacked target and kills an unattacked target',()=>{let a=fixture(['mafia','mad','police','mayor','medium']);act(a,0,2);act(a,1,2);g.resolveNight(a);assert(a.players[2].alive);let b=fixture(['mafia','mad','police','mayor','medium']);act(b,1,2);g.resolveNight(b);assert(!b.players[2].alive)});
test('mafia can attack themselves after successful roll; they die without protection',()=>{
 const r=fixture(['mafia','mad','doctor','police','mayor','medium']);
 const m=r.players[0];assert(g.targets(r,m).includes(m));
 assert.throws(()=>g.submitNight(r,m,m.id),/먼저 능력 판정/);
 g.rollNight(r,m);assert(g.state(r,m).me.targets.includes(m.id));
 g.submitNight(r,m,m.id);g.resolveNight(r);assert(!m.alive);
 assert(g.state(r,m).me.alive); // still public alive until dawn
 assert.equal(r.replay[0].night.actions.find(x=>x.actor.role==='mafia').target.id,m.id);
 g.tick(r,r.deadline);assert.equal(r.winner,'시민');assert(!g.state(r,m).me.alive);
});
test('mafia self-attack is blocked by successful doctor or mad doctor on same target',()=>{
 for(const [role,save] of [['mad',true],['doctor',true],['mad',false],['doctor',false]]){
  const r=fixture(['mafia',role,'police','mayor','medium'],[true,save]);
  const m=r.players[0];g.rollNight(r,m);g.submitNight(r,m,m.id);act(r,1,0);g.resolveNight(r);
  assert.equal(m.alive,save);
 }
});
test('mafia self-attack does not bypass failed rolls, other-role restrictions or gatekeeper',()=>{
 const failed=fixture(['mafia','police','hacker','mayor','medium'],[false]);const m=failed.players[0];g.rollNight(failed,m);assert.throws(()=>g.submitNight(failed,m,m.id));g.resolveNight(failed);assert(m.alive);
 const r=fixture(['mafia','gate','mad','police','hacker','mayor']);const [a,gate,mad,police,hacker]=r.players;
 assert(!g.targets(r,police).includes(police));assert(!g.targets(r,hacker).includes(hacker));
 act(r,0,0);act(r,1,0);act(r,2,0);g.resolveNight(r);
 assert(a.alive&&gate.alive); // both attack and mad doctor redirected to gate
});
test('both assistants follow mafia victory allegiance regardless of contact or survival',()=>{
 for(const role of ['hacker','zombie'])for(const contacted of [false,true])for(const surviving of [false,true])for(const winner of ['시민','마피아']){
  const r=fixture(['mafia',role,'doctor','police','mayor']);const [m,a,d,p,y]=r.players;
  a.contacted=role==='hacker'&&contacted;a.turned=role==='zombie'&&contacted;a.alive=surviving;
  assert(g.mafiaSide(a));assert.equal(g.countedMafia(a),contacted);
  if(winner==='시민'){m.alive=false;if(contacted&&surviving){assert(!g.endIfWin(r));a.alive=false;}}
  else {d.alive=p.alive=y.alive=false;}
  assert(g.endIfWin(r));const v=g.state(r,a);
  assert.equal(v.winner,winner);assert.equal(v.me.team,'마피아');assert.equal(v.me.team===v.winner,winner==='마피아');
  assert.equal(v.players.find(q=>q.id===a.id).team,'마피아');
 }
});
test('dormant assistants count with the town for parity and reveal no private ally information',()=>{
 const r=fixture(['mafia','hacker','zombie','doctor']);const [m,h,z,d]=r.players;
 d.alive=false;assert(!g.endIfWin(r)); // 1 mafia versus 2 dormant assistants
 for(const a of [h,z]){
  const v=g.state(r,a);assert.equal(v.me.team,'마피아');assert.deepEqual(v.me.allies,[]);assert(!v.me.chatChannels.includes('mafia'));assert.equal(v.me.chatChannel,null);
  assert(!g.state(r,m).me.allies.some(q=>q.id===a.id));
 }
 assert(!g.canAct(z));assert(g.canAct(h));
 h.contacted=true;assert(g.endIfWin(r));assert.equal(r.winner,'마피아');
});
test('hacker contact counts only after success; post-contact hack reveals target role',()=>{let r=fixture(['mafia','hacker','police','doctor','mayor','medium']);assert(!g.countedMafia(r.players[1]));act(r,1,0);g.resolveNight(r);assert(g.countedMafia(r.players[1]));assert.equal(r.players[0].hackedNight,0);assert.equal(g.state(r,r.players[1]).me.allies[0].role,'mafia');r.phase='night';r.day=2;act(r,1,2);g.resolveNight(r);assert(r.players[1].inbox.some(x=>x.includes('경찰')));assert.equal(r.players[2].hackedNight,0);assert(!r.players[2].inbox.some(x=>x.includes('해킹당했습니다')));g.tick(r,r.deadline);assert.equal(r.players[2].hackedNight,3);assert(r.players[2].inbox.some(x=>x.includes('해킹당했습니다')))});
test('hack notification is private until dawn, and next-night probability is 30 exactly once',()=>{let r=fixture(['mafia','hacker','police','doctor','mayor','medium']);act(r,1,2);g.resolveNight(r);assert.equal(r.phase,'nightResult');assert.equal(g.state(r,r.players[2]).me.nextChance,50);assert.equal(g.state(r,r.players[2]).me.chance,50);assert(!r.players[2].effectNotices.length);assert(!r.log.some(x=>x.includes('해킹')));g.tick(r,r.deadline);assert.equal(r.day,2);assert.equal(g.state(r,r.players[2]).me.chance,30);assert.equal(g.state(r,r.players[2]).me.nextChance,30);g.nextNight(r,r.deadline);act(r,2,0);g.resolveNight(r);assert.deepEqual(r.seen,[50,30]);g.tick(r,r.deadline);assert.equal(r.players[2].hackedNight,0);g.nextNight(r,r.deadline);act(r,2,0);g.resolveNight(r);assert.deepEqual(r.seen,[50,30,50])});
test('Mafia attack still kills hacker, but simultaneous successful contact is retained on both sides',()=>{let r=fixture(['mafia','hacker','police','doctor','mayor']);act(r,0,1);act(r,1,0);g.resolveNight(r);const [m,h]=r.players;assert(!h.alive);assert(h.contacted);assert.equal(m.contactNotices[0].id,h.contactNotices[0].id);assert.equal(m.contactNotices[0].partnerRole,'hacker');assert.equal(h.contactNotices[0].partnerRole,'mafia');assert(!g.endIfWin(r));});
test('zombie remains dormant until lethal Mafia attack then can act',()=>{let r=fixture(['mafia','zombie','police','doctor','mayor','medium']);assert(!g.canAct(r.players[1]));act(r,0,1);g.resolveNight(r);assert(r.players[1].alive);assert(r.players[1].turned);assert(g.countedMafia(r.players[1]));assert(g.canAct(r.players[1]));r.phase='night';r.day=2;act(r,1,2);g.resolveNight(r);assert(!r.players[2].alive)});
test('gatekeeper receives attack, treatment, hacking; original target stays safe',()=>{let r=fixture(['mafia','gate','police','doctor','hacker','mayor','medium']);act(r,0,2);act(r,1,2);act(r,3,2);act(r,4,2);g.resolveNight(r);assert(r.players[1].alive);assert(r.players[2].alive);assert.equal(r.players[1].hackedNight,0);assert(!r.players[1].effectNotices.length);g.tick(r,r.deadline);assert.equal(r.players[1].hackedNight,2);assert.equal(r.players[2].hackedNight,0);assert(r.players[1].effectNotices.some(n=>n.kind==='hacked'));assert(!r.players[1].effectNotices.some(n=>n.kind==='gate'));assert.match(r.replay[0].night.actions.find(x=>x.actor.role==='gate').outcome,/해킹/);let b=fixture(['mafia','gate','police','doctor','mayor']);act(b,0,2);act(b,1,2);g.resolveNight(b);assert(!b.players[1].alive);assert(b.players[2].alive)});
test('medium and cleric target dead players, resurrection limited to one attempt',()=>{let r=fixture(['mafia','medium','cleric','doctor','police','mayor']);r.players[4].alive=false;assert(g.targets(r,r.players[1]).includes(r.players[4]));act(r,1,4);act(r,2,4);g.resolveNight(r);assert(r.players[1].inbox.some(x=>x.includes('경찰')));assert(r.players[4].alive);assert(r.players[2].used);assert(!g.canAct(r.players[2]))});
test('reporter discloses role, police gets private faction',()=>{let r=fixture(['mafia','reporter','police','doctor','mayor']);act(r,1,0);act(r,2,0);g.resolveNight(r);assert(!r.log.some(x=>x.includes('취재 결과')));assert(r.players[2].inbox.some(x=>x.includes('진영은 마피아')));assert(r.players[1].used);g.tick(r,r.deadline);assert(r.log.some(x=>x.includes('취재 결과')))});
test('judgment toss hides result; mayor success rerolls exactly once and final result stays visible',()=>{
 let r=fixture(['mafia','mayor','doctor','police','medium'],[true,true,false]);r.phase='vote';for(let i of [0,1,2,4])r.votes.set(r.players[i].id,r.players[3].id);
 g.resolveVote(r,Date.now());assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);const m=r.players[1],t=r.players[3];
 assert.equal(r.phase,'judgment');assert.equal(r.judgment.stage,'initial');assert(t.alive);let v=g.state(r,m);assert.equal(v.judgment.death,null);assert.equal(v.judgment.initialDeath,null);assert(!v.me.canJudge);assert.throws(()=>g.mayor(r,m,true));
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'decision');assert(g.state(r,m).me.canJudge);assert(g.state(r,m).judgment.death);
 g.mayor(r,m,true,r.deadline-1000);assert.equal(r.judgment.stage,'mayor');assert(t.alive);assert(g.state(r,m).me.rollResult.success);assert.equal(g.state(r,t).judgment.death,null);assert.equal(g.state(r,t).judgment.rerollDeath,undefined);assert.throws(()=>g.mayor(r,m,true));assert.deepEqual(r.seen,[50,50,50]);
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'reroll');assert.equal(g.state(r,t).judgment.death,null);assert(t.alive);
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'final');assert.equal(g.state(r,t).judgment.death,false);assert(g.state(r,t).judgment.rerolled);assert(t.alive);
 g.tick(r,r.deadline);assert.equal(r.phase,'night');assert(t.alive);assert.deepEqual(r.seen,[50,50,50]);
});
test('mayor failure retains original outcome until final reveal',()=>{let r=fixture(['mafia','mayor','doctor','police','medium'],[true,false]);r.phase='vote';r.votes.set(r.players[0].id,r.players[3].id);g.resolveVote(r,Date.now());assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);g.tick(r,r.deadline);g.mayor(r,r.players[1],true,r.deadline-1000);assert.equal(r.judgment.stage,'mayor');assert(r.players[3].alive);assert.equal(g.state(r,r.players[1]).me.rollResult.success,false);g.tick(r,r.deadline);assert.equal(r.judgment.stage,'final');assert(g.state(r,r.players[3]).judgment.death);assert(!r.judgment.rerolled);assert(r.players[3].alive);g.tick(r,r.deadline);assert(!r.players[3].alive);assert.deepEqual(r.seen,[50,50])});
test('successful mayor reroll can produce same result and mayor may decline or time out',()=>{
 for(const mode of ['same','decline','timeout']){const r=fixture(['mafia','mayor','doctor','police','medium'],[false,true,false]);r.phase='vote';r.votes.set(r.players[0].id,r.players[3].id);g.resolveVote(r,1000);assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);g.tick(r,r.deadline);if(mode==='same'){g.mayor(r,r.players[1],true,r.deadline-1000);g.tick(r,r.deadline);g.tick(r,r.deadline);assert(r.judgment.rerolled);assert.deepEqual(r.seen,[50,50,50])}else if(mode==='decline'){g.mayor(r,r.players[1],false,r.deadline-1000);assert.deepEqual(r.seen,[50])}else{g.tick(r,r.deadline);assert.deepEqual(r.seen,[50])}assert.equal(r.judgment.stage,'final');assert.equal(r.judgment.death,false);g.tick(r,r.deadline);assert.equal(r.phase,'night');}
});
test('tie skips judgment and timeout advances phases without actions',()=>{let r=fixture(['mafia','mayor','doctor','police','medium']);r.phase='vote';r.votes.set(r.players[0].id,r.players[1].id);r.votes.set(r.players[1].id,r.players[0].id);g.resolveVote(r,Date.now());assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);assert.equal(r.phase,'night');g.tick(r,r.deadline);assert.equal(r.phase,'nightResult');g.tick(r,r.deadline);assert.equal(r.phase,'day');assert.equal(r.day,2)});
test('victory counts contacted hacker and converted zombie only',()=>{let r=fixture(['mafia','hacker','zombie','doctor','mayor']);assert(!g.endIfWin(r));r.players[1].contacted=true;r.players[2].turned=true;assert(g.endIfWin(r));assert.equal(r.winner,'마피아');let b=fixture(['mafia','hacker','zombie','doctor','mayor']);b.players[0].alive=false;assert(g.endIfWin(b));assert.equal(b.winner,'시민')});
test('oversized role pool randomly assigns exactly player count, Mafia guaranteed, unique roles',()=>{let r=g.newRoom('POOL01','host');for(let i=1;i<5;i++)g.join(r,'p'+i);r.roles=[...g.ORDER];const original=r.roles.slice();const sets=new Set();for(let i=0;i<64;i++){r.phase='lobby';g.start(r);const assigned=r.players.map(p=>p.role);assert.equal(assigned.length,5);assert.equal(new Set(assigned).size,5);assert(assigned.includes('mafia'));assert(assigned.every(k=>original.includes(k)));assert.deepEqual(r.roles,original);sets.add([...assigned].sort().join(','))}assert(sets.size>1,'candidate subsets should vary');assert.equal(g.state(r,r.players[0]).players.filter(p=>p.role!==undefined).length,0)});
test('candidate pool stays selected when another player joins, invalid pools rejected',()=>{let r=g.newRoom('POOL02','host');for(let i=1;i<5;i++)g.join(r,'p'+i);r.roles=g.ORDER.slice(0,8);const chosen=r.roles.slice();g.join(r,'guest');assert.deepEqual(r.roles,chosen);g.validateRoles(r.roles,6);assert.throws(()=>g.validateRoles(g.ORDER.slice(0,5),6));assert.throws(()=>g.validateRoles(['mafia','police','police','doctor','hacker','mayor'],5));assert.throws(()=>g.validateRoles(g.ORDER.filter(k=>k!=='mafia'),5));assert.throws(()=>g.validateRoles(['mafia','police','doctor','hacker','toString'],5))});
test('four players can start, three players cannot',()=>{let r=g.newRoom('FOUR','host');g.join(r,'p1');g.join(r,'p2');assert.throws(()=>g.start(r),/최소 4명/);g.join(r,'p3');r.roles=[...g.ORDER];g.start(r);assert.equal(r.phase,'day');assert.equal(r.players.length,4);assert.equal(new Set(r.players.map(p=>p.role)).size,4);assert.equal(r.players.filter(p=>p.role==='mafia').length,1)});
test('judgment remains visible briefly when no mayor is present before finalizing',()=>{let r=fixture(['mafia','doctor','police','medium'],[true]);r.phase='vote';r.votes.set(r.players[0].id,r.players[2].id);let now=Date.now();g.resolveVote(r,now);assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);assert.equal(r.phase,'judgment');assert.equal(r.judgment.stage,'initial');assert.equal(g.state(r,r.players[2]).judgment.death,null);assert(r.players[2].alive);g.tick(r,r.deadline);assert.equal(r.judgment.stage,'final');assert(g.state(r,r.players[2]).judgment.death);assert(r.players[2].alive);g.tick(r,r.deadline);assert(!r.players[2].alive);assert.equal(r.phase,'night')});

test('night progress is private even after a roll or submission; vote totals remain visible',()=>{
 const r=fixture(['mafia','police','doctor','hacker','mayor'],[true,false]);
 const [m,p,d,h,y]=r.players;
 for(const q of r.players)assert.equal(g.state(r,q).progress,null);
 g.rollNight(r,m);g.submitNight(r,m,d.id);
 g.rollNight(r,p); // A failed roll is counted internally but is not publicly visible.
 for(const q of r.players){
  const v=g.state(r,q);assert.equal(v.progress,null);assert.equal(v.me.submitted,q===m||q===p);
 }
 g.submitNight(r,d,null);g.submitNight(r,h,null);
 assert.equal(r.phase,'nightResult');assert(r.pendingMorning);
 for(const q of r.players)assert.equal(g.state(r,q).progress,null);
 g.tick(r,r.deadline);g.beginVote(r,Date.now());g.vote(r,m,null);
 for(const q of r.players)assert.deepEqual(g.state(r,q).progress,{done:1,total:4});
});
test('night roll unlocks target selection privately and resolution does not reroll',()=>{const r=fixture(['mafia','police','doctor','mayor'],[true,false]);const [m,p,d]=r.players;let v=g.state(r,m).me;assert(v.canRoll);assert(!v.canNight);assert.deepEqual(v.targets,[]);assert.throws(()=>g.submitNight(r,m,p.id),/먼저 능력 판정/);g.rollNight(r,m);v=g.state(r,m).me;assert(v.canNight&&v.nightRoll.success);assert(v.targets.includes(p.id));assert.equal(g.state(r,p).me.rollResult,null);assert(!g.state(r,p).players.some(x=>x.rollResult));assert.throws(()=>g.rollNight(r,m));g.submitNight(r,m,p.id);assert.throws(()=>g.submitNight(r,m,d.id));g.rollNight(r,p);v=g.state(r,p).me;assert.equal(v.nightRoll.success,false);assert(!v.canNight&&!v.canRoll&&v.submitted);assert.throws(()=>g.submitNight(r,p,m.id));g.submitNight(r,d,null);assert.equal(r.phase,'nightResult');assert(!p.alive);assert.deepEqual(r.seen,[50,50]);assert.equal(g.state(r,p).me.rollResult.success,false)});
test('no dead target means no roll; reporter retains its ability after failed roll',()=>{const r=fixture(['mafia','cleric','reporter','doctor','mayor'],[false]);const [m,c,p,d]=r.players;assert(!g.state(r,c).me.canRoll);assert.throws(()=>g.rollNight(r,c));g.rollNight(r,p);g.submitNight(r,m,null);g.submitNight(r,d,null);assert.equal(r.phase,'nightResult');assert(!p.used);assert(!c.used);assert.deepEqual(r.seen,[50]);});
test('successful roll without target times out without effect',()=>{const r=fixture(['mafia','doctor','police','mayor'],[true]);g.rollNight(r,r.players[0]);g.tick(r,r.deadline);assert(r.players.every(p=>p.alive));assert.deepEqual(r.seen,[50]);assert.equal(r.phase,'nightResult');g.tick(r,r.deadline);g.nextNight(r,Date.now());assert(g.state(r,r.players[0]).me.canRoll);assert.equal(g.state(r,r.players[0]).me.nightRoll,null)});

test('first successful contact creates a private stable notification for both players only',()=>{
 const r=fixture(['mafia','hacker','police','doctor','mayor']);
 const [m,h,police,doctor,mayor]=r.players;
 assert.equal(g.state(r,h).me.contactNotice,null);assert.equal(g.state(r,m).me.contactNotice,null);
 act(r,1,0);g.resolveNight(r);
 const mn=g.state(r,m).me.contactNotice,hn=g.state(r,h).me.contactNotice;
 assert.ok(mn.id);assert.deepEqual(mn,{id:hn.id,day:1,kind:'hacker',partnerName:h.name,partnerRole:'hacker'});
 assert.deepEqual(hn,{id:mn.id,day:1,kind:'hacker',partnerName:m.name,partnerRole:'mafia'});
 for(const p of [police,doctor,mayor]){
   const st=g.state(r,p);assert.equal(st.me.contactNotice,null);
   assert(!JSON.stringify(st).includes(mn.id));assert(!st.players.some(x=>x.contactNotice));
 }
 assert(!r.log.some(x=>x.includes('접선')));assert(g.countedMafia(h));
 r.phase='night';r.day=2;act(r,1,0);g.resolveNight(r);
 assert.deepEqual(g.state(r,m).me.contactNotice,mn);assert.deepEqual(g.state(r,h).me.contactNotice,hn);
 r.phase='ended';g.reset(r);assert(r.players.every(p=>p.contactNotices.length===0));g.start(r);assert(r.players.every(p=>p.contactNotices.length===0));
});
test('failed and redirected contact never generate contact success notifications',()=>{
 const a=fixture(['mafia','hacker','police','doctor','mayor'],[false]);
 act(a,1,0);g.resolveNight(a);assert(a.players.every(p=>p.contactNotices.length===0));
 const c=fixture(['mafia','hacker','gate','doctor','mayor']);
 act(c,1,0);act(c,2,0);g.resolveNight(c);assert(c.players.every(p=>p.contactNotices.length===0));g.tick(c,c.deadline);assert.equal(c.players[2].hackedNight,2);
});

test('zombie conversion notifies only the zombie and its Mafia attacker',()=>{
 const r=fixture(['mafia','zombie','police','doctor','mayor','medium']);
 const [m,z,p,d]=r.players;
 act(r,0,1);g.resolveNight(r);
 const mn=g.state(r,m).me.contactNotices[0],zn=g.state(r,z).me.contactNotices[0];
 assert.deepEqual(mn,{id:zn.id,day:1,kind:'zombie',partnerName:z.name,partnerRole:'zombie'});
 assert.deepEqual(zn,{id:mn.id,day:1,kind:'zombie',partnerName:m.name,partnerRole:'mafia'});
 assert(z.alive&&z.turned&&g.countedMafia(z));
 for(const q of [p,d,r.players[4],r.players[5]]){const v=g.state(r,q);assert.deepEqual(v.me.contactNotices,[]);assert(!JSON.stringify(v).includes(mn.id))}
 r.phase='night';r.day=2;act(r,0,1);g.resolveNight(r);assert.equal(m.contactNotices.length,1);assert.equal(z.contactNotices.length,1);
});
test('saved zombie does not turn or get a conversion notice',()=>{
 const r=fixture(['mafia','zombie','doctor','police','mayor']);
 act(r,0,1);act(r,2,1);g.resolveNight(r);
 assert(r.players[1].alive&&!r.players[1].turned);assert(r.players.every(p=>p.contactNotices.length===0));
});
test('simultaneous hacker contact and zombie conversion produce two distinct private notices',()=>{
 const r=fixture(['mafia','zombie','hacker','police','doctor','mayor','medium']);
 act(r,0,1);act(r,2,0);g.resolveNight(r);
 const [m,z,h,p]=r.players;
 assert.deepEqual(m.contactNotices.map(n=>n.kind),['zombie','hacker']);
 assert.equal(new Set(m.contactNotices.map(n=>n.id)).size,2);
 assert.equal(z.contactNotices[0].id,m.contactNotices[0].id);
 assert.equal(h.contactNotices[0].id,m.contactNotices[1].id);
 assert.deepEqual(g.state(r,p).me.contactNotices,[]);
});

test('report is private until dawn, then all players get the same public newspaper without reporter identity',()=>{
 const r=fixture(['mafia','reporter','doctor','police','mayor']);
 act(r,1,0);g.resolveNight(r);
 assert.equal(r.phase,'nightResult');assert(r.pendingNewspaper);const queued=r.pendingNewspaper;
 for(const p of r.players){const v=g.state(r,p);assert.equal(v.newspaper,null);assert(!JSON.stringify(v).includes(queued.id));assert(!v.log.some(x=>x.includes('취재 결과')))}
 g.tick(r,r.deadline);
 assert.equal(r.phase,'day');assert.equal(r.day,2);
 for(const p of r.players){const n=g.state(r,p).newspaper;assert.deepEqual(n,{id:queued.id,day:2,targetName:r.players[0].name,targetRole:'mafia'});assert(!('reporter' in n));assert(g.state(r,p).log.some(x=>x.includes('취재 결과')))}
 assert.equal(r.pendingNewspaper,null);assert(r.players[1].used);
 r.phase='ended';g.reset(r);assert.equal(r.pendingNewspaper,null);assert.equal(r.newspaper,null);
 g.start(r);assert.equal(r.newspaper,null);
});
test('failed or skipped reporting never publishes a newspaper; terminal night still publishes successful report',()=>{
 const a=fixture(['mafia','reporter','doctor','police','mayor'],[false]);act(a,1,0);g.resolveNight(a);g.tick(a,a.deadline);assert.equal(a.newspaper,null);assert(!a.players[1].used);
 const b=fixture(['mafia','reporter','doctor','police','mayor']);g.rollNight(b,b.players[1]);g.resolveNight(b);g.tick(b,b.deadline);assert.equal(b.newspaper,null);assert(!b.players[1].used);
 const c=fixture(['mafia','reporter','mad','mayor']);act(c,1,0);act(c,2,0);g.resolveNight(c);g.tick(c,c.deadline);assert.equal(c.phase,'ended');assert.equal(c.newspaper.targetRole,'mafia');
});

test('reporter can retry on next night after failure, but cannot retry the same night or after publishing',()=>{
 const r=fixture(['mafia','reporter','doctor','police','mayor','medium'],[false,true]);
 const [m,p,d,q]=r.players;
 assert.equal(g.rollNight(r,p).success,false);
 assert.throws(()=>g.rollNight(r,p),/이미/);
 assert(!g.state(r,p).me.canRoll);assert(!p.used);
 g.submitNight(r,m,null);g.submitNight(r,d,null);g.submitNight(r,q,null);
 assert.equal(r.phase,'nightResult');assert(!p.used);assert.equal(r.newspaper,null);
 g.tick(r,r.deadline);assert.equal(r.day,2);g.nextNight(r,Date.now());
 assert(g.state(r,p).me.canRoll);assert.equal(g.rollNight(r,p).success,true);
 g.submitNight(r,p,m.id);g.submitNight(r,m,null);g.submitNight(r,d,null);g.submitNight(r,q,null);
 assert(p.used);g.tick(r,r.deadline);assert.equal(r.newspaper.targetRole,'mafia');
 g.nextNight(r,Date.now());assert(!g.state(r,p).me.canRoll);assert.throws(()=>g.rollNight(r,p));assert.deepEqual(r.seen,[50,50]);
});
test('cleric retains original single-roll rule after failure',()=>{
 const r=fixture(['mafia','cleric','doctor','police','mayor','medium'],[false]);
 const c=r.players[1];r.players[5].alive=false;
 assert.equal(g.rollNight(r,c).success,false);g.resolveNight(r);assert(c.used);
 g.tick(r,r.deadline);g.nextNight(r,Date.now());assert(!g.state(r,c).me.canRoll);
});

test('police result reveals faction only, privately, including uncontacted hacker and dormant zombie',()=>{
 for(const [role,faction] of [['hacker','citizen'],['zombie','citizen'],['mafia','mafia'],['doctor','citizen']]){
   const roles=role==='mafia'?['mafia','police','doctor','mayor','medium']:['mafia','police',role,'mayor','medium'];
   const r=fixture(roles),p=r.players[1],idx=role==='mafia'?0:2,t=r.players[idx];
   act(r,1,idx);g.resolveNight(r);
   const result=g.state(r,p).me.investigationResults[0];
   assert.deepEqual(result,{id:result.id,day:1,kind:'police',targetName:t.name,faction});
   assert(!('targetRole' in result));
   for(const q of r.players.filter(q=>q!==p)){const other=g.state(r,q);assert.deepEqual(other.me.investigationResults,[]);assert(!JSON.stringify(other).includes(result.id))}
   assert(!r.log.some(x=>x.includes('진영은')));
 }
});
test('hacker appears citizen to police before and after contact while retaining mafia allegiance',()=>{
 const r=fixture(['mafia','police','hacker','doctor','mayor','medium']);
 const [m,p,h]=r.players;
 act(r,1,2);g.resolveNight(r);
 assert.equal(p.investigationResults.at(-1).faction,'citizen');
 assert.equal(g.state(r,h).me.team,'마피아');assert(g.mafiaSide(h));assert(!g.countedMafia(h));
 g.tick(r,r.deadline);g.nextNight(r,r.deadline);act(r,2,0);g.resolveNight(r);
 assert(h.contacted&&g.countedMafia(h));assert.equal(g.state(r,h).me.team,'마피아');
 g.tick(r,r.deadline);g.nextNight(r,r.deadline);act(r,1,2);g.resolveNight(r);
 assert.equal(p.investigationResults.at(-1).faction,'citizen');
 assert.equal(p.investigationResults[0].faction,'citizen');
});
test('hacker remains citizen to police on the night of successful or failed contact in either seat order',()=>{
 for(const roles of [['mafia','police','hacker','doctor','mayor','medium'],['mafia','hacker','police','doctor','mayor','medium']]){
  for(const contact of [true,false]){
   const r=fixture(roles,[true,contact]),pi=roles.indexOf('police'),hi=roles.indexOf('hacker');
   act(r,pi,hi);act(r,hi,0);g.resolveNight(r);
   assert.equal(r.players[hi].contacted,contact);
   assert.equal(r.players[pi].investigationResults.at(-1).faction,'citizen');
  }
 }
});
test('police sees zombie as citizen before contact and mafia immediately after its lethal attack conversion',()=>{
 const r=fixture(['mafia','police','zombie','doctor','mayor','medium']);
 act(r,1,2);g.resolveNight(r);
 assert(!r.players[2].turned);assert.equal(r.players[1].investigationResults.at(-1).faction,'citizen');
 g.tick(r,r.deadline);g.nextNight(r,r.deadline);act(r,0,2);act(r,1,2);g.resolveNight(r);
 assert(r.players[2].turned);assert.equal(r.players[1].investigationResults.at(-1).faction,'mafia');
});

test('medium only receives a private deceased player role after a successful action; failures do not reveal',()=>{
 const r=fixture(['mafia','medium','police','doctor','mayor','hacker']);
 const m=r.players[1],t=r.players[5];t.alive=false;
 act(r,1,5);g.resolveNight(r);
 const result=g.state(r,m).me.investigationResults[0];
 assert.deepEqual(result,{id:result.id,day:1,kind:'medium',targetName:t.name,targetRole:'hacker'});
 for(const q of r.players.filter(q=>q!==m)){const other=g.state(r,q);assert.deepEqual(other.me.investigationResults,[]);assert(!JSON.stringify(other).includes(result.id))}
 r.phase='ended';g.reset(r);assert(r.players.every(p=>p.investigationResults.length===0));
 for(const role of ['medium','police']){const a=fixture(['mafia',role,'doctor','mayor','hacker'],[false]);if(role==='medium')a.players[4].alive=false;act(a,1,4);g.resolveNight(a);assert(a.players.every(p=>p.investigationResults.length===0))}
});
test('gatekeeper redirection reports the actual affected investigation target',()=>{
 const r=fixture(['mafia','police','gate','doctor','mayor','hacker']);
 act(r,1,5);act(r,2,5);g.resolveNight(r);
 const result=g.state(r,r.players[1]).me.investigationResults[0];
 assert.equal(result.targetName,r.players[2].name);assert.equal(result.faction,'citizen');
});

test('night death and cleric resurrection are hidden on every player view until the same dawn',()=>{
 const r=fixture(['mafia','cleric','police','doctor','mayor','medium','hacker']);
 const [m,c,p,d,mayor,medium,h]=r.players;h.alive=false;
 // A prior dead player can use dead chat during the night, not the not-yet-public victim.
 g.chat(r,h,'previous death chat');
 act(r,0,2);act(r,1,6);g.resolveNight(r);
 assert.equal(r.phase,'nightResult');assert(!p.alive&&h.alive);
 const hidden=r.pendingMorning;assert(hidden.id);assert.deepEqual(hidden.deaths,[{id:p.id,name:p.name}]);assert.deepEqual(hidden.revivals,[{id:h.id,name:h.name}]);
 for(const q of r.players){
   const v=g.state(r,q);assert.equal(v.players.find(x=>x.id===p.id).alive,true);assert.equal(v.players.find(x=>x.id===h.id).alive,false);
   assert.equal(v.morningReport,null);assert(!JSON.stringify(v).includes(hidden.id));assert(!v.log.some(x=>x.includes('사망했습니다')||x.includes('부활했습니다')));
   if(q===p){assert(v.me.alive);assert(!v.me.effectNotices.some(x=>x.kind==='death'));assert(!v.chat.some(x=>x.channel==='dead'))}
   if(q===h){assert(!v.me.alive);assert(!v.me.inbox.some(x=>x.includes('부활했습니다')))}
 }
 assert.throws(()=>g.chat(r,p,'early ghost message'),/대화할 수 없습니다/);
 g.chat(r,h,'still dead until dawn');
 g.tick(r,r.deadline);
 assert.equal(r.phase,'day');assert.equal(r.day,2);assert.equal(r.pendingMorning,null);
 for(const q of r.players){const v=g.state(r,q);assert.equal(v.players.find(x=>x.id===p.id).alive,false);assert.equal(v.players.find(x=>x.id===h.id).alive,true);assert.deepEqual(v.morningReport,{id:hidden.id,nightDay:1,day:2,deaths:hidden.deaths,revivals:hidden.revivals});assert(v.log.some(x=>x.includes(p.name+'님이 밤에 사망')));assert(v.log.some(x=>x.includes(h.name+'님이 부활')))}
 assert.equal(p.effectNotices.at(-1).kind,'death');assert.equal(p.effectNotices.at(-1).cause,'night');
 assert.equal(h.effectNotices.length,0);assert(h.inbox.some(x=>x.includes('부활했습니다')));
 for(const q of r.players.filter(q=>q!==p))assert(!g.state(r,q).me.effectNotices.some(x=>x.id===p.effectNotices.at(-1).id));
});
test('contacted hacker gets night information but victim receives private notice only at dawn',()=>{
 const r=fixture(['mafia','hacker','police','doctor','mayor','medium']);
 const [m,h,p,d]=r.players;h.contacted=true;act(r,1,2);g.resolveNight(r);
 const hn=g.state(r,h).me.effectNotices[0];assert(!g.state(r,p).me.effectNotices.length);assert.equal(g.state(r,p).me.nextChance,50);g.tick(r,r.deadline);const pn=g.state(r,p).me.effectNotices[0];
 assert.deepEqual(hn,{id:hn.id,day:1,kind:'hackRole',targetName:p.name,targetRole:'police'});
 assert.deepEqual(pn,{id:pn.id,day:1,kind:'hacked',chance:30,affectedNight:2});
 assert.equal(g.state(r,p).me.nextChance,30);
 for(const q of [m,d,r.players[4],r.players[5]]){const v=g.state(r,q);assert(!JSON.stringify(v).includes(hn.id));assert(!JSON.stringify(v).includes(pn.id));assert(!v.me.effectNotices.length)}
});
test('doctor, mad doctor and guard receive no private outcome; replay retains true effects',()=>{
 const a=fixture(['mafia','doctor','gate','police','mad','mayor','medium']);
 const [m,d,gp,p,mad]=a.players;act(a,0,3);act(a,1,3);act(a,2,3);act(a,4,3);g.resolveNight(a);
 assert(gp.alive&&p.alive);
 for(const actor of a.players){const v=g.state(a,actor);assert.deepEqual(v.me.effectNotices,[]);assert(!v.me.inbox.some(x=>/치료 성공|막은 공격|대신 받|살렸|치명적|살해/.test(x)));assert(!Object.hasOwn(v,'replay'))}
 const rows=a.replay[0].night.actions;assert.equal(rows.find(x=>x.actor.role==='doctor').outcome,'공격받은 대상 치료 성공');assert.match(rows.find(x=>x.actor.role==='gate').outcome,/공격.*치료/);
 const b=fixture(['mafia','doctor','mad','police','mayor','medium']);act(b,1,3);act(b,2,4);g.resolveNight(b);
 assert(!b.players[1].effectNotices.length&&!b.players[2].effectNotices.length);assert(!b.players[4].effectNotices.length);
 assert.equal(b.replay[0].night.actions.find(x=>x.actor.role==='doctor').outcome,'막은 공격 없음');
 g.tick(b,b.deadline);assert.deepEqual(b.players[4].effectNotices[0],{id:b.players[4].effectNotices[0].id,day:1,kind:'death',cause:'night'});
 const c=fixture(['mafia','gate','doctor','police','mayor']);act(c,1,3);g.resolveNight(c);assert(!c.players[1].effectNotices.length);assert.equal(c.replay[0].night.actions.find(x=>x.actor.role==='gate').outcome,'대신 받은 효과 없음');
});
test('zombie conversion stays secret in the morning report; game end reveals all roles and stable result ID',()=>{
 const a=fixture(['mafia','zombie','police','doctor','mayor','medium']);act(a,0,1);g.resolveNight(a);g.tick(a,a.deadline);
 assert.deepEqual(a.morningReport.deaths,[]);assert.deepEqual(a.morningReport.revivals,[]);assert(!a.log.some(x=>x.includes('좀비로 전향')));
 const b=fixture(['mafia','police','mad','mayor']);act(b,2,0);g.resolveNight(b);assert.equal(g.state(b,b.players[1]).winner,null);g.tick(b,b.deadline);
 const v=g.state(b,b.players[1]);assert.equal(v.phase,'ended');assert.equal(v.winner,'시민');assert(v.resultId);assert.equal(v.morningReport.deaths[0].id,b.players[0].id);assert(v.players.every(p=>p.role&&typeof p.alive==='boolean'&&p.team));assert.equal(g.state(b,b.players[2]).resultId,v.resultId);
 g.reset(b);assert.equal(b.resultId,null);assert.equal(b.morningReport,null);assert(b.players.every(p=>p.effectNotices.length===0));
});
test('judgment death gets a private death notice only when the verdict is finalized',()=>{
 const r=fixture(['mafia','doctor','police','medium'],[true]);r.phase='vote';r.votes.set(r.players[0].id,r.players[2].id);g.resolveVote(r,1000);assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'final');assert.equal(r.players[2].effectNotices.length,0);
 g.tick(r,r.deadline);assert.equal(r.players[2].effectNotices[0].kind,'death');assert.equal(r.players[2].effectNotices[0].cause,'judgment');
});

test('dead reporter cannot publish a newspaper; cancellation is private at dawn',()=>{
 const r=fixture(['mafia','reporter','doctor','mayor','mad','zombie']);
 const [mafia,reporter]=r.players;
 act(r,0,1);act(r,1,0);g.resolveNight(r);
 assert(!reporter.alive);assert.equal(r.phase,'nightResult');
 assert.equal(r.pendingNewspaper,null);assert(!reporter.used);
 assert.equal(g.state(r,reporter).me.alive,true);
 assert(!reporter.inbox.some(x=>x.includes('무효 처리')));
 assert(!reporter.effectNotices.some(n=>n.kind==='death'));
 g.tick(r,r.deadline);
 assert.equal(r.newspaper,null);assert.equal(g.state(r,reporter).me.alive,false);
 assert.equal(reporter.effectNotices.at(-1).abilityCancelled,true);
 assert(reporter.inbox.some(x=>x.includes('무효 처리')));
 for(const q of r.players.filter(q=>q!==reporter))assert(!JSON.stringify(g.state(r,q)).includes('abilityCancelled'));
});
test('cleric resurrection is retained even if the cleric dies that night; both changes are revealed at dawn',()=>{
 const r=fixture(['mafia','cleric','doctor','police','mayor','medium']);
 const [m,c,d,p,,dead]=r.players;dead.alive=false;
 act(r,0,1);act(r,1,5);g.resolveNight(r);
 assert.equal(r.phase,'nightResult');assert(!c.alive);assert(dead.alive);assert(c.used);
 for(const q of r.players){
  const v=g.state(r,q);
  assert(v.players.find(x=>x.id===c.id).alive);
  assert(!v.players.find(x=>x.id===dead.id).alive);
  assert.equal(v.morningReport,null);
 }
 g.tick(r,r.deadline);
 assert.equal(r.phase,'day');
 assert.deepEqual(r.morningReport.deaths,[{id:c.id,name:c.name}]);
 assert.deepEqual(r.morningReport.revivals,[{id:dead.id,name:dead.name}]);
 assert(!g.state(r,c).me.alive);assert(g.state(r,dead).me.alive);
 assert(!c.effectNotices.at(-1).abilityCancelled);
 assert(!c.inbox.some(x=>x.includes('무효 처리')));
});
test('night information and hacking remain available before dawn even if the actor dies',()=>{
 for(const [role,target] of [['police',0],['medium',5],['hacker',3],['hacker',0]]){
  const r=fixture(['mafia',role,'doctor','mayor','mad','zombie']);
  const [m,p]=r.players,t=r.players[target];
  if(role==='medium')t.alive=false;
  if(role==='hacker'&&target!==0)p.contacted=true;
  act(r,0,1);act(r,1,target);g.resolveNight(r);
  assert.equal(r.phase,'nightResult');assert(!p.alive);assert(g.state(r,p).me.alive);
  if(role==='police'||role==='medium'){
   const result=g.state(r,p).me.investigationResults[0];assert(result);assert.equal(result.targetName,t.name);
   for(const q of r.players.filter(q=>q!==p))assert(!JSON.stringify(g.state(r,q)).includes(result.id));
  }else if(target===0){
   const myNotice=g.state(r,p).me.contactNotice,mafiaNotice=g.state(r,m).me.contactNotice;
   assert(p.contacted);assert.equal(myNotice.id,mafiaNotice.id);assert.equal(mafiaNotice.partnerName,p.name);
   for(const q of r.players.filter(q=>q!==p&&q!==m))assert(!JSON.stringify(g.state(r,q)).includes(myNotice.id));
  }else{
   assert.equal(t.hackedNight,0);assert.equal(g.state(r,t).me.nextChance,50);assert(g.state(r,p).me.effectNotices.some(n=>n.kind==='hackRole'));
  }
  g.tick(r,r.deadline);if(role==='hacker'&&target!==0){assert.equal(t.hackedNight,2);assert.equal(g.state(r,t).me.nextChance,30);}assert.equal(g.state(r,p).me.alive,false);assert.equal(p.effectNotices.at(-1).kind,'death');assert(!p.effectNotices.at(-1).abilityCancelled);
 }
});
test('hacking still works when the mad doctor kills the hacker',()=>{
 const r=fixture(['mafia','hacker','mad','police','doctor','mayor']);
 act(r,1,3);act(r,2,1);g.resolveNight(r);
 assert(!r.players[1].alive);assert.equal(r.players[3].hackedNight,0);g.tick(r,r.deadline);assert.equal(r.players[3].hackedNight,2);
 assert.equal(g.state(r,r.players[3]).me.nextChance,30);
});
test('a doctor dying during the night still saves another attacked player',()=>{
 const r=fixture(['mafia','doctor','police','mad','mayor']);
 act(r,0,2);act(r,1,2);act(r,3,1);g.resolveNight(r);
 assert(!r.players[1].alive);assert(r.players[2].alive);assert(!r.players[1].effectNotices.length);assert.equal(r.replay[0].night.actions.find(x=>x.actor.role==='doctor').outcome,'공격받은 대상 치료 성공');
 g.tick(r,r.deadline);assert(!r.players[1].effectNotices.at(-1).abilityCancelled);
});
test('doctor-protected night actor retains the selected delayed ability',()=>{
 for(const [role,target] of [['reporter',0],['police',0],['hacker',0],['cleric',5],['medium',5]]){
  const r=fixture(['mafia',role,'doctor','mayor','mad','zombie']);
  if(target===5)r.players[5].alive=false;
  act(r,0,1);act(r,1,target);act(r,2,1);g.resolveNight(r);
  const p=r.players[1];assert(p.alive,role);
  if(role==='reporter')assert(r.pendingNewspaper);
  if(role==='police'||role==='medium')assert.equal(p.investigationResults.length,1);
  if(role==='hacker')assert(p.contacted);
  if(role==='cleric')assert(r.players[5].alive);
 }
});
test('gatekeeper sacrifice remains effective and cancelled delayed actions do not appear as intercepted',()=>{
 const r=fixture(['mafia','gate','police','mad','reporter','mayor']);
 act(r,0,2);act(r,1,2);act(r,3,4);act(r,4,2);g.resolveNight(r);
 const [,gate,police,,reporter]=r.players;
 assert(!gate.alive&&police.alive&&!reporter.alive);
 assert.equal(r.pendingNewspaper,null);
 assert(!gate.effectNotices.length);assert.equal(r.replay[0].night.actions.find(x=>x.actor.role==='gate').outcome,'대신 받은 효과: 공격');
});

test('every living player can extend or shorten daytime once, and all views see the same deadline',()=>{
 const r=fixture(['mafia','police','doctor','mayor','medium']);r.phase='day';r.deadline=90000;
 const [m,p,d,dead,last]=r.players;dead.alive=false;
 const original=r.deadline;
 assert(g.state(r,p,1000).me.timeAdjustment.canExtend);
 g.adjustTime(r,p,'extend',1000);assert.equal(r.deadline,original+10000);
 assert(g.state(r,p,2000).me.timeAdjustment.used);
 assert(!g.state(r,p,2000).me.timeAdjustment.canShorten);
 assert.throws(()=>g.adjustTime(r,p,'shorten',2000),/이미/);
 assert.throws(()=>g.adjustTime(r,dead,'extend',2000),/조정할 수 없습니다/);
 assert.throws(()=>g.adjustTime(r,d,100000,2000),/올바른/);
 g.adjustTime(r,d,'shorten',2000);
 assert.equal(r.deadline,original);
 for(const q of r.players)assert.equal(g.state(r,q,2000).deadline,original);
 assert(r.log.some(x=>x.includes(p.name+'님이 토론 시간을 10초 연장')));
 assert(r.log.some(x=>x.includes(d.name+'님이 토론 시간을 10초 단축')));
 g.tick(r,r.deadline-1);assert.equal(r.phase,'day');g.tick(r,r.deadline);assert.equal(r.phase,'vote');
 assert.throws(()=>g.adjustTime(r,last,'extend',r.deadline-1000),/조정할 수 없습니다/);
 g.resolveVote(r,r.deadline);assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);assert.equal(r.phase,'night');g.resolveNight(r,r.deadline);g.tick(r,r.deadline);
 assert.equal(r.phase,'day');assert(g.state(r,p,r.deadline-1000).me.timeAdjustment.canExtend);
});
test('time reduction never creates a deadline less than five seconds away; expired phases cannot be adjusted',()=>{
 const r=fixture(['mafia','police','doctor','mayor']);r.phase='day';r.deadline=17000;
 const [m,p,d]=r.players;
 g.adjustTime(r,p,'shorten',10000);assert.equal(r.deadline,15000);
 assert(!g.state(r,d,10000).me.timeAdjustment.canShorten);
 assert.throws(()=>g.adjustTime(r,d,'shorten',10000),/남은 시간/);
 assert(!g.state(r,d,10000).me.timeAdjustment.used);
 assert.throws(()=>g.adjustTime(r,m,'extend',15000),/조정할 수 없습니다/);
 g.adjustTime(r,d,'extend',14000);assert.equal(r.deadline,25000);
});

test('vote report is anonymous, shared by every viewer and has a dedicated four-second reveal',()=>{
 for(const kind of ['winner','tie','none']){
  const r=fixture(['mafia','police','doctor','mayor','medium']);r.phase='vote';const [m,p,d,y,t]=r.players;
  if(kind==='winner'){g.vote(r,m,p.id,1000);g.vote(r,d,p.id,1000);g.vote(r,y,t.id,1000);}
  if(kind==='tie'){g.vote(r,m,p.id,1000);g.vote(r,p,m.id,1000);}
  g.vote(r,t,null,1000);g.resolveVote(r,1000);
  assert.equal(r.phase,'voteResult');assert.equal(r.deadline,5000);assert.equal(r.judgment,null);assert.deepEqual(r.seen,[]);
  const report=g.state(r,m,1000).voteReport;assert.equal(report.kind,kind);assert.equal(report.abstentions,1);
  assert.equal(report.unsubmitted,kind==='winner'?1:kind==='tie'?2:4);
  for(const q of r.players){const v=g.state(r,q,1000);assert.deepEqual(v.voteReport,report);assert(!v.me.canVote&&!v.me.canRoll&&!v.me.canJudge);}
  assert(report.counts.every(row=>Object.keys(row).sort().join(',')==='id,n,name'));
  if(kind==='winner')assert.deepEqual(report.top,[{id:p.id,name:p.name,n:2}]);
  else if(kind==='tie')assert.deepEqual(report.top.map(x=>x.name).sort(),[m.name,p.name].sort());
  else assert.deepEqual(report.top,[]);
  g.tick(r,4999);assert.equal(r.phase,'voteResult');g.tick(r,5000);
  assert.equal(r.phase,kind==='winner'?'judgment':'night');assert.equal(r.seen.length,kind==='winner'?1:0);
 }
});
test('repeated hacks do not reveal the new attack during the affected night',()=>{
 const r=fixture(['mafia','hacker','police','doctor','mayor','medium']);const p=r.players[2];
 act(r,1,2);g.resolveNight(r);g.tick(r,r.deadline);g.nextNight(r,r.deadline);
 act(r,1,2);act(r,2,0);g.resolveNight(r);
 let v=g.state(r,p);assert.equal(v.me.nightRoll.chance,30);assert.equal(v.me.effectNotices.filter(n=>n.kind==='hacked').length,1);assert.equal(v.me.nextChance,50);
 g.tick(r,r.deadline);v=g.state(r,p);assert.equal(v.me.chance,30);assert.equal(v.me.effectNotices.filter(n=>n.kind==='hacked').length,2);
});

test('replay is absent from every active client state and exposes real vote, judgment and night history only after game over',()=>{
 const r=fixture(['mafia','mayor','doctor','police','medium'],[false,true,false,true,true,true]);
 const [m,y,d,p,t]=r.players;
 r.phase='vote';r.votes.set(m.id,t.id);r.votes.set(y.id,t.id);r.votes.set(d.id,null);
 g.resolveVote(r,1000);assert(r.replay[0].vote);assert.equal(r.replay[0].vote.kind,'winner');
 for(const q of r.players)assert(!Object.hasOwn(g.state(r,q),'replay'));
 g.tick(r,r.deadline);g.tick(r,r.deadline);g.mayor(r,y,true,r.deadline-1000);
 g.tick(r,r.deadline);g.tick(r,r.deadline);g.tick(r,r.deadline);
 assert.equal(r.phase,'night');assert.equal(r.replay[0].judgment.mayor.status,'success');
 assert.equal(r.replay[0].judgment.initialDeath,false);assert.equal(r.replay[0].judgment.finalDeath,false);
 act(r,0,3);act(r,2,3);act(r,3,0);g.resolveNight(r);
 assert.equal(r.phase,'nightResult');
 for(const q of r.players)assert(!Object.hasOwn(g.state(r,q),'replay'));
 const rows=r.replay[0].night.actions;
 assert.equal(rows.find(x=>x.actor.role==='mafia').outcome,'치료로 공격 차단');
 assert.equal(rows.find(x=>x.actor.role==='doctor').outcome,'공격받은 대상 치료 성공');
 assert.equal(rows.find(x=>x.actor.role==='police').outcome,'진영 조사: 마피아');
 g.tick(r,r.deadline);assert.equal(r.phase,'day');
 r.players[0].alive=false;g.endIfWin(r);
 for(const q of r.players){const v=g.state(r,q);assert.deepEqual(v.replay,r.replay);for(const x of r.players)assert(!JSON.stringify(v.replay).includes(x.token));}
 g.reset(r);assert.deepEqual(r.replay,[]);assert(!Object.hasOwn(g.state(r,y),'replay'));g.start(r);assert.deepEqual(r.replay,[]);
});
test('replay records redirected actual targets and preserves private mad doctor outcome while playing',()=>{
 const r=fixture(['mafia','gate','mad','police','hacker','doctor','mayor','medium']);
 act(r,0,3);act(r,1,3);act(r,2,3);act(r,4,3);g.resolveNight(r);
 const rows=r.replay[0].night.actions,mafia=rows.find(x=>x.actor.role==='mafia'),mad=rows.find(x=>x.actor.role==='mad'),gate=rows.find(x=>x.actor.role==='gate');
 assert.equal(mafia.target.id,r.players[3].id);assert.equal(mafia.actualTarget.id,r.players[1].id);
 assert.equal(mad.actualTarget.id,r.players[1].id);assert.equal(mad.outcome,'공격받은 대상 치료');
 assert.match(gate.outcome,/공격.*치료.*해킹/);
 assert(!r.players[2].effectNotices.length);
 assert(!Object.hasOwn(g.state(r,r.players[2]),'replay'));
 g.tick(r,r.deadline);g.nextNight(r,r.deadline);act(r,2,3);g.resolveNight(r);
 assert.equal(r.replay[1].night.actions.find(x=>x.actor.role==='mad').outcome,'공격받지 않은 대상 살해');assert.equal(r.replay[1].night.deaths[0].id,r.players[3].id);
});
test('replay reflects paid-for 30% roll, failure, explicit skip, timeout and cancelled reporter effect',()=>{
 const r=fixture(['mafia','hacker','reporter','doctor','police','mad','medium','mayor']);
 act(r,1,4);act(r,0,2);act(r,2,0);g.resolveNight(r);
 const reporter=r.replay[0].night.actions.find(x=>x.actor.role==='reporter');
 assert.equal(reporter.status,'cancelled');assert.match(reporter.outcome,/취재 취소/);assert(reporter.actorDied);
 g.tick(r,r.deadline);g.nextNight(r,r.deadline);r.roll=()=>false;
 g.rollNight(r,r.players[4]);g.submitNight(r,r.players[3],null);g.resolveNight(r);
 const rows=r.replay[1].night.actions,p=rows.find(x=>x.actor.role==='police'),doc=rows.find(x=>x.actor.role==='doctor');
 assert.equal(p.chance,30);assert.equal(p.rollSuccess,false);assert.equal(p.status,'failed');assert.equal(doc.status,'skipped');assert.equal(doc.chance,null);
 assert.equal(rows.find(x=>x.actor.role==='mafia').status,'timeout');
});
test('replay shows secret zombie turn, hacker contact, cleric revival, and no private chat',()=>{
 const r=fixture(['mafia','zombie','hacker','cleric','doctor','police','mayor','medium']);
 r.players[5].alive=false;act(r,0,1);act(r,2,0);act(r,3,5);
 g.resolveNight(r);
 const n=r.replay[0].night;
 assert.equal(n.conversions[0].id,r.players[1].id);
 assert.match(n.actions.find(x=>x.actor.role==='mafia').outcome,/좀비 부활/);
 assert.equal(n.actions.find(x=>x.actor.role==='hacker').outcome,'마피아와 접선 성공');
 assert.equal(n.actions.find(x=>x.actor.role==='cleric').outcome,'대상 부활 성공');
 assert.equal(n.revivals[0].id,r.players[5].id);assert(!n.deaths.length);
 assert(!Object.hasOwn(g.state(r,r.players[4]),'replay'));
});

test('thug resolves privately at dawn and removes only the next day ballot even when killed',()=>{
 const r=fixture(['mafia','thug','police','doctor','mayor','medium']);
 const [m,h,v,d,y,s]=r.players;
 assert.equal(g.ROLES.thug.team,'시민');
 assert.throws(()=>g.submitNight(r,h,v.id),/먼저 능력 판정/);
 g.rollNight(r,h);assert(!g.state(r,h).me.targets.includes(h.id));assert.throws(()=>g.submitNight(r,h,h.id),/선택할 수 없는/);
 g.submitNight(r,h,v.id);assert.equal(r.phase,'night');
 assert.equal(v.voteBlockedDay,0);assert.equal(g.state(r,v).me.voteBlocked,false);assert(g.state(r,v).me.canRoll);
 for(const q of [m,h,v,d,y,s]){const view=g.state(r,q);assert(!view.me.effectNotices.some(n=>n.kind==='intimidated'));assert(!view.me.voteBlocked);assert(view.players.every(p=>!('voteBlockedDay' in p)));assert(!view.log.some(x=>x.includes('협박')));}
 assert.throws(()=>g.submitNight(r,h,d.id),/이미/);
 g.rollNight(r,m);g.submitNight(r,m,h.id);g.submitNight(r,v,null);g.submitNight(r,d,null);
 assert.equal(r.phase,'nightResult');assert(!h.alive);
 assert.equal(v.voteBlockedDay,0);assert.deepEqual(r.pendingMorning.intimidations,[{id:v.id,affectedDay:2}]);
 for(const q of r.players){const state=g.state(r,q);assert(!state.me.effectNotices.some(n=>n.kind==='intimidated'));assert(!state.me.inbox.some(x=>x.includes('협박당했습니다')));assert(!Object.hasOwn(state,'pendingMorning'));}
 assert.equal(r.replay[0].night.actions.find(a=>a.actor.role==='thug').outcome,'2일 차 투표권 박탈');
 g.tick(r,r.deadline);assert.equal(r.phase,'day');assert(g.state(r,v).me.voteBlocked);assert(g.state(r,v).me.timeAdjustment.canExtend);
 const notice=g.state(r,v).me.effectNotices.at(-1);
 assert.equal(notice.kind,'intimidated');assert.equal(notice.affectedDay,2);
 assert(!('actorId' in notice)&&!('actorName' in notice));
 assert(!JSON.stringify(g.state(r,m)).includes(notice.id));
 g.chat(r,v,'토론 가능');g.beginVote(r,2000);
 assert.deepEqual(g.state(r,v).progress,{done:0,total:4});assert(!g.state(r,v).me.canVote);assert.deepEqual(g.state(r,v).me.targets,[]);
 assert.throws(()=>g.vote(r,v,m.id),/협박/);assert.throws(()=>g.vote(r,v,null),/협박/);
 assert(g.state(r,m).me.targets.includes(v.id),'victim can still be voted for');
 for(const q of [m,d,y,s])g.vote(r,q,null,2000);
 assert.equal(r.phase,'voteResult');assert.equal(r.voteReport.abstentions,4);assert.equal(r.voteReport.unsubmitted,0);
 g.tick(r,r.deadline);assert.equal(r.phase,'night');assert(g.state(r,v).me.canRoll);g.resolveNight(r);g.tick(r,r.deadline);
 assert.equal(r.day,3);assert(!g.state(r,v).me.voteBlocked);g.beginVote(r,3000);assert(g.state(r,v).me.canVote);
});
test('thug failure, skip, timeout and invalid target never apply intimidation; hacking lowers roll to 30%',()=>{
 for(const kind of ['failure','skip','timeout']){
  const r=fixture(['mafia','thug','doctor','police'],[false]);const [,h,v]=r.players;h.hackedNight=1;
  if(kind==='failure'){g.rollNight(r,h);assert.equal(g.state(r,h).me.nightRoll.chance,30);assert.throws(()=>g.submitNight(r,h,v.id));}
  if(kind==='skip')g.submitNight(r,h,null);
  g.resolveNight(r);g.tick(r,r.deadline);assert.equal(v.voteBlockedDay,0);assert.equal(v.effectNotices.length,0);assert(!g.state(r,v).me.voteBlocked);
 }
});
test('intimidation redirects to gatekeeper regardless of submission order and excludes only that voter',()=>{
 for(const gateFirst of [true,false]){
  const r=fixture(['mafia','thug','gate','doctor','police']);const [m,h,gk,v,p]=r.players;
  for(const actor of gateFirst?[gk,h]:[h,gk]){g.rollNight(r,actor);g.submitNight(r,actor,v.id);}
  assert(r.players.every(q=>q.voteBlockedDay===0&&q.effectNotices.length===0));
  g.resolveNight(r);assert(r.players.every(q=>q.voteBlockedDay===0&&q.effectNotices.length===0));
  assert.deepEqual(r.pendingMorning.intimidations,[{id:gk.id,affectedDay:2}]);
  const replay=r.replay[0].night.actions;
  assert.equal(replay.find(a=>a.actor.role==='thug').target.id,v.id);
  assert.equal(replay.find(a=>a.actor.role==='thug').actualTarget.id,gk.id);
  assert.equal(replay.find(a=>a.actor.role==='gate').outcome,'대신 받은 효과: 협박');
  g.tick(r,r.deadline);
  assert.equal(v.voteBlockedDay,0);assert.equal(gk.voteBlockedDay,2);
  assert.equal(v.effectNotices.length,0);assert.equal(gk.effectNotices.length,1);
  assert(gk.inbox.some(n=>n.includes('밤사이 건달에게 협박당했습니다')));
  for(const q of r.players.filter(q=>q!==gk)){const view=g.state(r,q);assert(!view.me.effectNotices.some(n=>n.kind==='intimidated'));assert(!view.me.voteBlocked);assert(!view.log.some(x=>x.includes('협박')));}
  g.beginVote(r,1000);assert(g.state(r,v).me.canVote);assert(!g.state(r,gk).me.canVote);
  g.vote(r,m,null);g.vote(r,p,v.id);r.votes.set(gk.id,m.id);
  g.resolveVote(r,1001);assert.equal(r.voteReport.unsubmitted,2);assert.equal(r.voteReport.abstentions,1);assert.deepEqual(r.voteReport.counts.map(x=>x.id),[v.id]);
  r.phase='ended';g.reset(r);assert(r.players.every(q=>q.voteBlockedDay===0&&q.effectNotices.length===0));
 }
});
test('failed or differently targeted gatekeeper does not intercept intimidation',()=>{
 for(const guardSuccess of [false,true]){
  const r=fixture(['mafia','thug','gate','doctor','police'],[true,guardSuccess]);const [m,h,gk,v,p]=r.players;
  act(r,1,3);act(r,2,4);g.resolveNight(r);g.tick(r,r.deadline);
  assert(g.state(r,v).me.voteBlocked);assert(!g.state(r,gk).me.voteBlocked);
  assert.equal(v.effectNotices.filter(n=>n.kind==='intimidated').length,1);assert(!gk.effectNotices.length);
 }
});
test('a gatekeeper killed while redirecting intimidation does not pass it back to the original target',()=>{
 const r=fixture(['mafia','thug','gate','doctor','police','mayor']);const [m,h,gk,v,p]=r.players;
 act(r,1,3);act(r,2,3);act(r,0,3);g.resolveNight(r);
 assert(!gk.alive&&v.alive);assert.deepEqual(r.pendingMorning.intimidations,[]);
 const row=r.replay[0].night.actions.find(a=>a.actor.role==='thug');assert.equal(row.actualTarget.id,gk.id);assert.equal(row.outcome,'대상 사망 · 투표권 박탈 없음');
 g.tick(r,r.deadline);assert(!r.players.some(q=>q.effectNotices.some(n=>n.kind==='intimidated')));g.beginVote(r,1000);
 assert(g.state(r,v).me.canVote);assert(!g.state(r,gk).me.canVote);
});
