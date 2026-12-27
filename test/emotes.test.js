'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const social=require('../public/social'),g=require('../game');
const {EMOTES,EMOTE_MS,EMOTE_COOLDOWN_MS,visibleEmotes,emotePose}=social;
function fixture(){
 const r=g.newRoom('ROOM','M'),m=r.players[0],h=g.join(r,'H'),z=g.join(r,'Z'),c=g.join(r,'C'),d=g.join(r,'D'),d2=g.join(r,'D2');
 for(const [p,role] of [[m,'mafia'],[h,'hacker'],[z,'zombie'],[c,'police'],[d,'doctor'],[d2,'medium']])p.role=role;
 r.phase='day';r.day=2;d.alive=d2.alive=false;
 return {r,m,h,z,c,d,d2};
}
const send=(r,p,kind,channel,now)=>g.emote(r,p,kind,channel,r.phase,r.day,now);
const kinds=(r,p,now)=>g.state(r,p,now).emotes.map(e=>e.kind);
test('emotes are allowlisted, temporary, independent of chat and have a server cooldown',()=>{
 const {r,m,c,d}=fixture(),t=10000;
 assert.equal(Object.keys(EMOTES).length,6);assert.equal(EMOTES.middle.icon,'🖕');
 for(const kind of ['bad','__proto__','constructor',null,{},'🖕'])assert.throws(()=>send(r,m,kind,'public',t),/존재하지/);
 assert.throws(()=>send(r,m,'middle','mafia',t),/사용할 수 없는/);
 assert.throws(()=>g.emote(r,m,'middle','public','night',2,t),/사용할 수 없는/);
 send(r,m,'middle','public',t);
 assert.deepEqual(kinds(r,c,t+100),['middle']);assert.deepEqual(kinds(r,d,t+100),['middle']);
 assert.equal(r.chat.length,0);assert.equal(r.replay.length,0);
 assert.equal(g.state(r,m,t+100).me.emoteReadyAt,t+EMOTE_COOLDOWN_MS);
 assert.throws(()=>send(r,m,'wave','public',t+500),/잠시 후/);
 assert.deepEqual(kinds(r,m,t+EMOTE_MS),[]);
 send(r,m,'wave','public',t+EMOTE_COOLDOWN_MS);
 assert.deepEqual(kinds(r,c,t+EMOTE_COOLDOWN_MS),['wave']);
 r.phase='vote';assert.deepEqual(kinds(r,c,t+EMOTE_COOLDOWN_MS),[]);
 r.phase='ended';g.reset(r);assert.equal(r.emotes.size,0);
 send(r,m,'middle','public',t+10000);g.start(r,t+10001);assert.equal(r.emotes.size,0);
});
test('no private emote reaches an unauthorized client; helpers gain access only after contact',()=>{
 const {r,m,h,z,c,d,d2}=fixture(),t=20000;r.phase='night';
 send(r,m,'middle','mafia',t);send(r,d,'wave','dead',t);
 assert.deepEqual(kinds(r,m,t),['middle']);
 for(const p of [h,z,c]){assert.deepEqual(kinds(r,p,t),[]);assert.throws(()=>send(r,p,'middle','mafia',t),/사용할 수 없는/);}
 for(const p of [d,d2])assert.deepEqual(kinds(r,p,t),['wave']);
 assert.throws(()=>send(r,d,'middle','mafia',t),/사용할 수 없는/);
 h.contacted=true;z.turned=true;
 assert.deepEqual(kinds(r,h,t),['middle']);assert.deepEqual(kinds(r,z,t),['middle']);
 h.alive=false;assert.deepEqual(kinds(r,h,t),['wave']);h.alive=true;assert.deepEqual(kinds(r,h,t),['middle']);
 const view=g.state(r,c,t);view.emotes=[...r.emotes.values()];
 assert.equal(visibleEmotes(view).size,0,'client also denies injected private events');
 d.alive=true;assert.deepEqual(kinds(r,d2,t),[],'revived sender no longer appears in dead channel');
 r.phase='nightResult';assert.deepEqual(kinds(r,m,t),[]);
});
test('directed gestures validate targets without revealing private teams',()=>{
 const {r,m,h,z,c,d,d2}=fixture(),t=30000;
 assert.deepEqual(g.state(r,m,t).me.emoteTargets,[h.id,z.id,c.id]);
 for(const target of [m.id,d.id,'missing',{}])assert.throws(()=>g.emote(r,m,'middle','public','day',2,t,target),/대상/);
 assert.throws(()=>g.emote(r,m,'wave','public','day',2,t,c.id),/대상/);
 g.emote(r,m,'middle','public','day',2,t,c.id);
 assert.equal(g.state(r,c,t).emotes[0].targetId,c.id);
 r.phase='night';const next=t+EMOTE_COOLDOWN_MS;
 assert.deepEqual(g.state(r,m,next).me.emoteTargets,[]);
 assert.deepEqual(g.state(r,h,next).me.emoteTargets,[]);
 h.contacted=true;z.turned=true;
 assert.deepEqual(g.state(r,m,next).me.emoteTargets,[h.id,z.id]);
 assert.throws(()=>g.emote(r,m,'middle','mafia','night',2,next,c.id),/대상/);
 g.emote(r,m,'middle','mafia','night',2,next,h.id);
 assert.equal(g.state(r,h,next).emotes[0].targetId,h.id);
 assert.deepEqual(g.state(r,c,next).emotes,[]);
 assert.deepEqual(g.state(r,d,next).me.emoteTargets,[d2.id]);
 g.emote(r,d,'middle','dead','night',2,next,d2.id);
 assert.equal(g.state(r,d2,next).emotes[0].targetId,d2.id);
 assert.equal(g.state(r,m,next).emotes.length,1);
});
test('directed gesture heading faces the actual target or falls back',()=>{
 const h=social.emoteHeading;
 assert.equal(h([0,0],[1,0]),Math.PI/2);assert.equal(h([0,0],[-1,0]),-Math.PI/2);
 assert.equal(h([0,0],[0,-1]),Math.PI);assert.equal(h([0,0],[0,1]),0);
 assert.equal(h([0,0],null,2),2);assert.equal(h([0,0],[0,0],2),2);
});
test('every gesture contains finite changing joints; middle uses a real extended finger pose',()=>{
 for(const kind of Object.keys(EMOTES)){
  const poses=[120,800,1300,2100,3400].map(ms=>emotePose(kind,ms));
  for(const pose of poses)for(const v of [pose.weight,pose.turn,pose.bounce,...pose.left.elbow,...pose.left.hand,...pose.right.elbow,...pose.right.hand])assert(Number.isFinite(v));
  assert(poses[0].weight<poses[1].weight);assert(poses[4].weight<poses[1].weight);
  assert.equal(emotePose(kind,EMOTE_MS),null);
  assert.deepEqual(emotePose(kind,500,true),emotePose(kind,2300,true));
 }
 const finger=emotePose('middle',1000);
 assert.equal(finger.right.style,'middle');assert(finger.right.hand[1]>finger.right.elbow[1]);assert.equal(finger.left.style,'fist');
 assert.notDeepEqual(emotePose('wave',800).right.hand,emotePose('wave',1100).right.hand);
 assert.notEqual(emotePose('dance',800).bounce,emotePose('dance',1000).bounce);
});
test('picker closes and sends only the selected gesture on current authorized channel',async()=>{
 const before=global.document;
 const node=()=>({children:[],dataset:{},listeners:{},hidden:false,disabled:false,open:false,textContent:'',append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},setAttribute(){},addEventListener(k,fn){this.listeners[k]=fn},showModal(){this.open=true},close(){this.open=false}});
 global.document={createElement:node};
 try{
  const button=node(),dialog=node(),grid=node(),close=node(),channelLabel=node(),targetPicker=node(),targetGrid=node(),targetBack=node(),sent=[];let world=0;
  const ui=social.createEmoteUI({button,dialog,grid,close,channelLabel,targetPicker,targetGrid,targetBack,send:async data=>sent.push(data),showWorld:()=>world++});
  const sample={phase:'night',day:2,serverTime:10000,players:[{id:'me',name:'나'},{id:'ally',name:'동료'},{id:'other',name:'시민'}],me:{id:'me',chatChannel:'mafia',emoteReadyAt:0,emoteTargets:['ally']}};
  ui.update(sample);
  assert.equal(grid.children.length,6);button.listeners.click();assert(dialog.open);assert.equal(channelLabel.textContent,'마피아만');
  await grid.children.find(b=>b.dataset.emote==='middle').listeners.click();
  assert(grid.hidden);assert(!targetPicker.hidden);assert(dialog.open);assert.equal(sent.length,0);
  assert.deepEqual(targetGrid.children.map(b=>b.textContent),['동료','대상 없이']);
  targetBack.listeners.click();assert(!grid.hidden);assert(targetPicker.hidden);
  await grid.children.find(b=>b.dataset.emote==='middle').listeners.click();
  const oldTarget=targetGrid.children[0];
  ui.update({...sample,phase:'day',day:3,me:{...sample.me,chatChannel:'public'}});
  assert(!grid.hidden);assert(targetPicker.hidden);await oldTarget.listeners.click();assert.equal(sent.length,0);
  ui.update(sample);await grid.children.find(b=>b.dataset.emote==='middle').listeners.click();
  await targetGrid.children.find(b=>b.dataset.target==='ally').listeners.click();
  assert.deepEqual(sent,[{kind:'middle',channel:'mafia',phase:'night',day:2,targetId:'ally'}]);assert.equal(world,1);assert(!dialog.open);
  ui.update({phase:'night',day:2,serverTime:10000,me:{chatChannel:null}});assert(!button.hidden);button.listeners.click();assert(dialog.open);
  assert.equal(channelLabel.textContent,'현재 단계에서는 이모션을 사용할 수 없습니다.');assert(grid.children.every(b=>b.disabled));
  await grid.children[0].listeners.click();assert.equal(sent.length,1);
  ui.update({phase:'day',day:3,serverTime:10000,me:{chatChannel:'public',emoteReadyAt:12000}});assert(!button.disabled);assert(dialog.open);assert.match(channelLabel.textContent,/2초 후/);assert(grid.children.every(b=>b.disabled));
  ui.update({phase:'day',day:3,serverTime:12000,me:{chatChannel:'public',emoteReadyAt:12000}});assert(grid.children.every(b=>!b.disabled));assert.equal(channelLabel.textContent,'전체 공개');
  await grid.children.find(b=>b.dataset.emote==='middle').listeners.click();
  await targetGrid.children.find(b=>b.dataset.target==='').listeners.click();
  assert.deepEqual(sent[1],{kind:'middle',channel:'public',phase:'day',day:3,targetId:null});
  ui.reset();assert(button.hidden);assert(!dialog.open);
 }finally{global.document=before;}
});
test('HTTP emote action validates session, channel, phase and prevents spam',async()=>{
 const {server,rooms}=require('../server');await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 async function post(data,session){const res=await fetch(base+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',...(session?{'X-Room':session.code,Authorization:'Bearer '+session.token}:{})},body:JSON.stringify(data)});return {status:res.status,...await res.json()};}
 try {
  const a=await post({action:'create',name:'host'}),b=await post({action:'join',name:'other',code:a.code});
  const index=await fetch(base),html=await index.text();
  assert.match(index.headers.get('cache-control'),/no-store/);
  const dock=html.match(/<nav id="mobileDock"[\s\S]*?<\/nav>/)[0];
  assert.match(dock,/id="emoteOpen"/);assert(!html.match(/<div class="world-tools">[\s\S]*?<\/div>/)[0].includes('emoteOpen'));
  const version=require('../package.json').version;
  assert(html.includes('/social.js?v='+version));assert.match(html,/id="emoteTargetPicker"/);
  const script=await fetch(base+'/social.js?v='+version);assert.equal(script.status,200);assert.match(script.headers.get('cache-control'),/no-store/);
  const body={action:'emote',kind:'middle',channel:'public',phase:'lobby',day:0,targetId:b.state.me.id};
  assert.equal((await post(body)).status,400);
  assert.equal((await post({...body,channel:'mafia'},a)).status,400);
  assert.equal((await post({...body,targetId:a.state.me.id},a)).status,400);
  assert.equal((await post({...body,kind:'wave'},a)).status,400);
  const sent=await post(body,a);assert.equal(sent.status,200);assert.equal(sent.state.emotes[0].kind,'middle');assert.equal(sent.state.emotes[0].targetId,b.state.me.id);
  const view=await fetch(base+'/api/state',{headers:{'X-Room':b.code,Authorization:'Bearer '+b.token}}).then(res=>res.json());assert.equal(view.emotes[0].kind,'middle');assert.equal(view.emotes[0].targetId,b.state.me.id);assert.equal(view.chat.length,0);
  assert.equal((await post(body,a)).status,400);
 } finally{rooms.clear();await new Promise(ok=>server.close(ok))}
});
