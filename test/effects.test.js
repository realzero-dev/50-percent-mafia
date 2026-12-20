'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fx=require('../public/effects'),g=require('../game');
test('all thirteen roles have distinct presentation shapes and authorized sound cues',()=>{
 assert.deepEqual(Object.keys(fx.roles).sort(),Object.keys(g.ROLES).sort());
 assert.equal(new Set(Object.values(fx.roles).map(r=>r.shape)).size,13);
 assert.equal(new Set(Object.values(fx.roles).map(r=>r.sound)).size,13);
 const sound=require('node:fs').readFileSync(require.resolve('../public/sound.js'),'utf8');
 for(const role of Object.values(fx.roles))assert(sound.includes(role.sound+':'));
});
test('ability cinematic requires viewer-owned success, live eligible actor and validated target',()=>{
 const p={id:'t',name:'target'},state={code:'A',day:2,phase:'night',me:{role:'mad',alive:true,canNight:true,nightRoll:{success:true},targets:['t']},players:[p]};
 const cue=fx.abilityCue(state,'night',{target:'t'});
 assert.equal(cue.shape,'vial');assert.equal(cue.targetName,p.name);assert.equal(cue.title,'약물 투여');
 for(const [patch,act,data] of [
  [{},'night',{target:null}],[{},'night',{target:'wrong'}],[{},'vote',{target:'t'}],
  [{alive:false},'night',{target:'t'}],[{canNight:false},'night',{target:'t'}],[{nightRoll:{success:false}},'night',{target:'t'}],
  [{role:'zombie',turned:false},'night',{target:'t'}],[{role:'mayor'},'night',{target:'t'}],[{role:'vigilante'},'night',{target:'t'}]
 ])assert.equal(fx.abilityCue({...state,me:{...state.me,...patch}},act,data),null);
 assert.equal(fx.abilityCue({...state,phase:'day'},'night',{target:'t'}),null);
 assert.equal(fx.abilityCue({...state,me:{...state.me,role:'zombie',turned:true}},'night',{target:'t'}).shape,'claw');
});
test('every night action cue restores the original role-specific message and no extra outcome modal',()=>{
 const fs=require('node:fs'),p={id:'t',name:'target'};
 for(const role of Object.keys(fx.roles).filter(r=>!['mayor','vigilante'].includes(r))){
  const s={code:'A',day:2,phase:'night',players:[p],me:{role,turned:true,alive:true,canNight:true,nightRoll:{success:true},targets:['t']}};
  const cue=fx.abilityCue(s,'night',{target:'t'});assert.equal(cue.title,fx.roles[role].title);assert(!/치료 성공|살해 성공|사망|대상 생존/.test(cue.title));
 }
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
 assert.match(html,/<div id="abilityCinematic"[^>]*>.*?<strong id="abilityTitle"><\/strong><span id="abilityTarget"><\/span><\/div>/);
 assert(!html.includes('능력 선택 완료 · 실제 결과와 별개'));
 for(const role of ['doctor','mad','gate'])assert(!app.includes("case '"+role+"':return {title:"));
 assert(!app.includes('자신 공격 · 치료받지 못하면 사망'));
 assert(!app.includes('자신을 공격합니다. 치료 효과가 없으면 사망합니다.'));
});
test('mafia name highlighting uses private linked allies only, including same-night conversions',()=>{
 const r=g.newRoom('private','m',1000,()=>true),m=r.players[0],h=g.join(r,'h'),z=g.join(r,'z'),p=g.join(r,'p'),d=g.join(r,'d'),y=g.join(r,'y');
 [m,h,z,p,d,y].forEach((q,i)=>q.role=['mafia','hacker','zombie','police','doctor','mayor'][i]);r.phase='night';r.day=1;r.deadline=100000;
 assert.deepEqual(fx.knownMafiaIds(g.state(r,m)),[m.id]);
 for(const q of [h,z,p,d,y])assert.deepEqual(fx.knownMafiaIds(g.state(r,q)),[]);
 g.rollNight(r,m);g.submitNight(r,m,z.id);g.rollNight(r,h);g.submitNight(r,h,m.id);g.resolveNight(r);
 for(const q of [m,h,z]){
  assert.deepEqual(new Set(fx.knownMafiaIds(g.state(r,q))),new Set([m.id,h.id,z.id]));
  for(const citizen of [p,d,y])assert(!fx.isKnownMafia(g.state(r,q),citizen.id));
 }
 for(const citizen of [p,d,y]){
  const v=g.state(r,citizen);assert.deepEqual(v.me.allies,[]);assert.deepEqual(fx.knownMafiaIds(v),[]);
  assert(v.players.every(q=>q.role===undefined&&q.team===undefined));
 }
 assert.deepEqual(fx.knownMafiaIds({...g.state(r,h),phase:'lobby'}),[]);
});
test('life transition never reveals pending night deaths, secret zombie conversion, or reset',()=>{
 const old={code:'A',phase:'night',day:1,players:[{id:'a',name:'A',alive:true},{id:'b',name:'B',alive:false},{id:'z',name:'Z',alive:true}]};
 const next={...old,phase:'day',day:2,players:old.players.map(p=>p.id==='z'?{...p,turned:true,role:'zombie'}:{...p,alive:!p.alive})};
 assert.deepEqual(fx.lifeChanges(old,{...next,phase:'nightResult'}),[]);
 assert.deepEqual(fx.lifeChanges(old,next),[{id:'a',name:'A',alive:false},{id:'b',name:'B',alive:true}]);
 assert.deepEqual(fx.lifeChanges(next,next),[]);assert.deepEqual(fx.lifeChanges(null,next),[]);
 assert.deepEqual(fx.lifeChanges({...next,phase:'ended'},{...next,day:1,phase:'day'}),[]);
 assert.deepEqual(fx.lifeChanges(old,{...next,phase:'lobby'}),[]);
});
test('life pose settles from body to grave and exactly reverses for resurrection',()=>{
 assert.deepEqual(fx.lifePose(0,false),{body:1,tilt:0,grave:0});
 assert.equal(fx.lifePose(1,false).body,0);assert.equal(fx.lifePose(1,false).grave,1);
 assert.deepEqual(fx.lifePose(0,true),fx.lifePose(1,false));assert.deepEqual(fx.lifePose(1,true),fx.lifePose(0,false));
 for(const t of [0,.2,.4,.6,.8,1])assert.deepEqual(fx.lifePose(t,true),fx.lifePose(1-t,false));
});
test('real server views only animate the public roster after night result and never expose conversion',()=>{
 const r=g.newRoom('real','mafia',1000,()=>true);const m=r.players[0],d=g.join(r,'doctor'),z=g.join(r,'zombie'),h=g.join(r,'hacker'),p=g.join(r,'police');
 [m,d,z,h,p].forEach((x,i)=>x.role=['mafia','doctor','zombie','hacker','police'][i]);r.phase='night';r.day=1;r.deadline=100000;
 const start=g.state(r,d);g.rollNight(r,m,1100);g.submitNight(r,m,z.id,1100);g.submitNight(r,d,null,1100);g.submitNight(r,h,null,1100);g.submitNight(r,p,null,1100);
 assert.equal(r.phase,'nightResult');assert(z.turned);assert.deepEqual(fx.lifeChanges(start,g.state(r,d)),[]);
 g.tick(r,r.deadline);assert.deepEqual(fx.lifeChanges(start,g.state(r,d)),[]);
 assert.equal(g.state(r,d).me.contactNotices.length,0);assert.equal(g.state(r,z).me.contactNotices[0].kind,'zombie');
});

test('12 illustrated role icons use distinct atlas cells and the role-keyed presentation is wired to private and revealed views',()=>{
 const fs=require('node:fs'),path=require('node:path'),css=fs.readFileSync(require.resolve('../public/style.css'),'utf8'),app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
 const keys=[...css.matchAll(/\.role-icon\[data-role-icon="([a-z]+)"\]\{--role-x:([\d.]+)%;--role-y:([\d.]+)%\}/g)];
 assert.deepEqual(keys.map(x=>x[1]).sort(),Object.keys(g.ROLES).filter(r=>r!=='vigilante').sort());
 assert.equal(new Set(keys.map(x=>x[2]+','+x[3])).size,12);assert(css.includes('.role-icon[data-role-icon="vigilante"]{'));
 assert(css.includes('background-size:var(--role-atlas-size,400% 400%)')&&css.includes('url("/role-icons.webp")'));
 const image=fs.readFileSync(path.join(__dirname,'../public/role-icons.webp'));
 assert.equal(image.toString('ascii',0,4),'RIFF');assert.equal(image.toString('ascii',8,12),'WEBP');
 assert(image.length<250000,'atlas should stay small for mobile users');
 for(const selector of ['$('+ "'modalRoleIcon'" +')','$('+ "'ribbonEmblem'" +')','$('+ "'abilityIcon'" +')'])assert(app.includes('setRoleIcon('+selector),selector);
 assert(app.includes('Object.entries(roles).map(([id,r])')&&app.includes("roleIcon(id,'role-guide-icon')"));
 // The public village player-rendering block never receives an icon for secret roles.
 assert(!app.includes("roleIcon(p.role,'avatar')"));
});

test('revised emblems use refined art while nine originals remain unchanged',()=>{
 const fs=require('node:fs'),path=require('node:path'),css=fs.readFileSync(require.resolve('../public/style.css'),'utf8');
 const keys=[...css.matchAll(/\.role-icon\[data-role-icon="([a-z]+)"\]\{--role-x:([\d.]+)%;--role-y:([\d.]+)%;--role-atlas-size:200% 200%\}/g)];
 assert.deepEqual(keys.map(x=>x[1]).sort(),['gate','mad']);
 assert.equal(new Set(keys.map(x=>x[2]+','+x[3])).size,2);
 assert(css.includes('url("/role-icons-refined.webp")'));
 const image=fs.readFileSync(path.join(__dirname,'../public/role-icons-refined.webp'));
 assert.equal(image.toString('ascii',8,12),'WEBP');assert(image.length<150000);
 assert(css.includes('[data-role-icon="mayor"]{--role-atlas:url("/role-icon-mayor.webp");--role-atlas-size:100% 100%'));
 const mayor=fs.readFileSync(path.join(__dirname,'../public/role-icon-mayor.webp'));assert.equal(mayor.toString('ascii',8,12),'WEBP');assert(mayor.length<60000);
});
