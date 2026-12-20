'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {phaseInfo,mayorNotice,voteNotice,actionPrompt,createCountdown}=require('../public/presentation');
const g=require('../game');
test('every phase has a distinct useful announcement and no public role identity',()=>{
 const themes=['day','vote','judgment','night','nightResult'].map(phase=>phaseInfo({phase,day:2}).theme);
 assert.deepEqual(themes,['dawn','vote','judgment','night','night']);
 assert.equal(phaseInfo({phase:'lobby'}),null);assert.equal(phaseInfo({phase:'ended'}),null);
});
test('mayor announcement appears for both attempts and actual rerolls only, with public information',()=>{
 const r=g.newRoom('A','private mayor',1000,()=>true);
 const mayor=r.players[0],target=g.join(r,'public target'),other=g.join(r,'other'),fourth=g.join(r,'fourth');
 mayor.role='mayor';target.role='doctor';other.role='mafia';fourth.role='police';
 r.phase='vote';r.day=1;
 r.votes.set(mayor.id,target.id);r.votes.set(other.id,target.id);
 // Advance the real public state machine, using a deterministic roll.
 g.tick(Object.assign(r,{deadline:1000}),1000);assert.equal(r.phase,'voteResult');g.tick(r,r.deadline);
 assert.equal(r.judgment.stage,'initial');assert.equal(mayorNotice(g.state(r,other).judgment),null);
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'decision');
 g.mayor(r,mayor,true,r.deadline-5000);
 const attempt=g.state(r,other).judgment;
 assert.equal(attempt.stage,'mayor');assert.equal(attempt.death,null);
 const notice=mayorNotice(attempt);assert.equal(notice.theme,'attempt');
 assert(!JSON.stringify(notice).includes(mayor.name));
 assert(!Object.hasOwn(attempt,'abilitySuccess'));
 g.tick(r,r.deadline);
 const second=g.state(r,fourth).judgment;assert.equal(second.stage,'reroll');
 assert.equal(mayorNotice(second).theme,'reroll');assert.equal(second.death,null);
 g.tick(r,r.deadline);assert.equal(mayorNotice(g.state(r,other).judgment),null);
});
test('failed mayor ability does not announce a reroll',()=>{
 const r=g.newRoom('B','m',1000,()=>false);const mayor=r.players[0],target=g.join(r,'target'),other=g.join(r,'other'),fourth=g.join(r,'fourth');
 mayor.role='mayor';target.role='doctor';other.role='mafia';fourth.role='police';
 r.phase='vote';r.day=1;r.votes.set(mayor.id,target.id);
 r.deadline=1000;g.tick(r,1000);g.tick(r,r.deadline);g.tick(r,r.deadline);g.mayor(r,mayor,true,r.deadline-5000);
 assert.equal(mayorNotice(g.state(r,other).judgment).theme,'attempt');
 g.tick(r,r.deadline);assert.equal(r.judgment.stage,'final');assert.equal(mayorNotice(g.state(r,other).judgment),null);
});
test('countdown is phase-specific, plays each second once, and resets for changed public deadlines',()=>{
 const timer=createCountdown(),s={code:'A',day:1,phase:'day',deadline:1000};
 assert.equal(timer.cue(s,6),null);assert.equal(timer.cue(s,5),'countdown');assert.equal(timer.cue(s,5),null);
 assert.equal(timer.cue(s,1),'countdownLast');assert.equal(timer.cue(s,0),null);
 assert.equal(timer.cue({...s,deadline:2000},5),'countdown');
 assert.equal(timer.cue({...s,phase:'nightResult'},4),null);
 assert.equal(timer.cue({...s,phase:'judgment',judgment:{id:'x',stage:'reroll'}},3),null);
 assert.equal(timer.cue({...s,phase:'judgment',judgment:{id:'x',stage:'decision'}},3),'countdown');
 timer.reset();assert.equal(timer.cue(s,5),'countdown');
});
test('action prompt distinguishes a roll, selection, submission, failure, and death using viewer state',()=>{
 const s={phase:'night',me:{alive:true,canRoll:true,targets:[]},players:[{id:'t',name:'target'}]};
 assert.equal(actionPrompt(s).tone,'action');
 s.me.canRoll=false;s.me.canNight=true;s.me.targets=['t'];
 assert.match(actionPrompt(s,'t').text,/target 선택됨/);
 s.me.canNight=false;s.me.submitted=true;
 assert.equal(actionPrompt(s).tone,'done');
 s.me.nightRoll={success:false};assert.equal(actionPrompt(s).tone,'failed');
 s.me.alive=false;assert.match(actionPrompt(s).text,/사망자 대화/);
});

test('vote announcement describes only the next judgment outcome without ballot counts',()=>{
 assert.equal(voteNotice({kind:'winner',top:[{name:'대상자',n:3}]}),'대상자님이 심판대에 오릅니다.');
 assert.equal(voteNotice({kind:'tie',top:[{name:'A',n:2},{name:'B',n:2}]}),'투표 동률로 심판대에 아무도 오르지 않았습니다.');
 assert.equal(voteNotice({kind:'none',top:[]}),'유효 투표가 없어 심판대에 아무도 오르지 않았습니다.');
 assert.equal(voteNotice(null),null);
 const html=require('node:fs').readFileSync(require.resolve('../public/index.html'),'utf8');
 assert.match(html,/<div id="voteAnnouncement"[^>]*role="status"[^>]*hidden><strong id="voteAnnouncementText"><\/strong><\/div>/);
 assert(!html.includes('voteResultDialog')&&!html.includes('voteResultOkay'));
});

test('replay action presentation labels actual successes, failures, redirects and skips distinctly',()=>{
 const {replayActionInfo}=require('../public/presentation');
 const a=replayActionInfo({chance:30,rollSuccess:true,status:'applied',target:{name:'A'},actualTarget:{name:'B'},outcome:'대상 치료'});
 assert.deepEqual(a,{label:'30% 성공',tone:'success',targets:'선택: A → 실제 대상: B',outcome:'대상 치료'});
 assert.equal(replayActionInfo({chance:50,rollSuccess:false,status:'failed'}).label,'50% 실패');
 assert.equal(replayActionInfo({chance:null,rollSuccess:null,status:'skipped'}).label,'건너뜀');
 assert.equal(replayActionInfo({chance:50,rollSuccess:true,status:'cancelled'}).tone,'cancelled');
 const html=require('node:fs').readFileSync(require.resolve('../public/index.html'),'utf8');
 assert.match(html,/id="gameResultReplay"/);assert.match(html,/id="replayDialog"/);assert.match(html,/id="replayDay"/);
});

test('private vote-blocked state gives a clear action prompt for discussion and voting',()=>{
 for(const phase of ['day','vote']){
  const prompt=actionPrompt({phase,me:{alive:true,voteBlocked:true,targets:[]},players:[]},null);
  assert.match(prompt.text,/협박당함.*투표할 수 없습니다/);
 }
});

test('result popups omit redundant visibility labels while retaining essential content and timing',()=>{
 const fs=require('node:fs'),html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
 for(const id of ['newspaperDialog','investigationDialog','effectDialog','threatDialog']){
  const dialog=html.match(new RegExp('<dialog id="'+id+'"[\\s\\S]*?</dialog>'))?.[0];
  assert(dialog);assert(!/본인에게만 공개|모든 플레이어에게 공개/.test(dialog));
 }
 assert(!/· 비공개 (결과|알림)|해커의 신원은 공개되지 않습니다/.test(app));
 assert(html.includes('협박당했습니다!')&&html.includes('투표권 박탈'));
 assert(app.includes('밤사이 건달에게 협박당했습니다. 오늘 투표에 참여할 수 없습니다.'));
 assert(app.includes("$('threatDay').textContent=n.affectedDay+'일 차 아침'"));
 assert(app.includes('showMorning();showThreat();'));
});
