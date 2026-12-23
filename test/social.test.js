'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),g=require('../game'),social=require('../public/social');
const people=[{id:'me',name:'루나',alive:true},{id:'one',name:'노을',alive:true},{id:'two',name:'별',alive:true},{id:'dead',name:'밤',alive:false}];
const state=(extra={})=>({code:'ROOM',matchId:'match-1',phase:'day',day:2,serverTime:10000,players:people,me:{id:'me'},roles:['mafia','doctor','police'],chat:[],...extra});
const message=(id,senderId,channel='public',sentAt=9000,extra={})=>({id,senderId,channel,sentAt,day:2,text:id,...extra});
const storage=()=>{const m=new Map();return {m,getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('notes belong only to this room, player and match; refresh restores, while a rematch clears',()=>{
 const mem=storage(),a=social.createMemoStore(mem),key=social.memoKey(state());
 assert(key);assert.equal(social.memoKey(state({phase:'lobby'})),null);
 a.switchMatch(key);a.set('one',{role:'mafia'});a.set('one',{text:'투표 근거 없음'});
 assert.deepEqual(a.get('one'),{role:'mafia',text:'투표 근거 없음'});assert.equal(a.size,1);
 const refreshed=social.createMemoStore(mem);refreshed.switchMatch(key);assert.deepEqual(refreshed.get('one'),a.get('one'));
 const another=social.createMemoStore(mem);another.switchMatch(social.memoKey(state({me:{id:'two'}})));assert.equal(another.size,0);
 const otherRoom=social.createMemoStore(mem);otherRoom.switchMatch(social.memoKey(state({code:'NEW'})));assert.equal(otherRoom.size,0);
 const oldKey=refreshed.key;refreshed.switchMatch(social.memoKey(state({matchId:'match-2'})));
 assert.equal(refreshed.size,0);assert.equal(mem.m.has(oldKey),false);
 refreshed.set('one',{text:'x'.repeat(200)});assert.equal(refreshed.get('one').text.length,120);
 refreshed.set('one',{text:'',role:''});assert.equal(refreshed.size,0);
 refreshed.switchMatch(null);refreshed.set('one',{role:'police'});assert.equal(refreshed.size,0);
});
test('memo storage failure falls back to private memory without breaking the game',()=>{
 const broken={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}};
 const m=social.createMemoStore(broken);m.switchMatch('match');m.set('one',{role:'doctor'});assert.equal(m.get('one').role,'doctor');m.switchMatch(null);assert.equal(m.size,0);
});
test('each start has a new public match ID even when the same players rematch, and no notes enter state',()=>{
 const r=g.newRoom('TEST','H');for(const name of ['A','B','C'])g.join(r,name);
 assert.equal(g.state(r,r.players[0]).matchId,null);g.start(r);const a=g.state(r,r.players[0]),b=g.state(r,r.players[1]);
 assert(a.matchId);assert.equal(a.matchId,b.matchId);assert.equal(a.players[1].role,undefined);assert.equal(a.me.memos,undefined);
 r.phase='ended';g.reset(r);assert.equal(g.state(r,r.players[0]).matchId,null);g.start(r);
 assert.notEqual(g.state(r,r.players[0]).matchId,a.matchId);
});
test('only latest recent public messages by living players in the same day become speech bubbles',()=>{
 const all=[message('old','one','public',1000),message('first','one','public',8000),message('new','one','public',9000),message('private','one','mafia',9900),message('deadchat','dead','dead',9900),message('deadpublic','dead','public',9900),message('unknown','outsider'),message('yesterday','two','public',9900,{day:1}),message('own','me','public',9500,{text:'나도 말함'}),message('long','two','public',9500,{text:'가'.repeat(100)}),message('future','two','public',12000)];
 const out=social.visibleSpeech(state({chat:all}));assert.deepEqual([...out.keys()],['one','me','two']);assert.equal(out.get('one').id,'new');assert.equal(out.get('two').text.length,64);assert(out.get('two').text.endsWith('…'));
 assert.equal(social.visibleSpeech(state({chat:all}),19000).size,0);
 for(const phase of ['night','nightResult','judgment','voteResult'])assert.equal(social.visibleSpeech(state({phase,chat:all})).size,0);
});
test('private speech is restricted to readable channels and current life status',()=>{
 const all=[message('public','one'),message('secret','two','mafia'),message('deadchat','dead','dead'),message('wrong-dead','one','dead'),message('wrong-mafia','dead','mafia'),message('unknown-channel','one','other')];
 const see=(phase,alive,chatChannels)=>social.visibleSpeech(state({phase,me:{id:'me',alive,chatChannels},chat:all}));
 assert.deepEqual([...see('night',true,['public','mafia']).values()].map(m=>m.channel),['mafia']);
 assert.deepEqual([...see('nightResult',true,['public','mafia']).keys()],['two']);
 assert.equal(see('night',true,['public']).size,0);
 assert.deepEqual([...see('day',true,['public','mafia']).keys()],['one']);
 assert.deepEqual([...see('night',false,['public','dead','mafia']).keys()],['dead']);
 assert.deepEqual([...see('day',false,['public','dead']).keys()],['one','dead']);
 assert.equal(see('night',true,['public','dead']).size,0);
 assert.equal(see('night',false,['public']).size,0);
 assert.equal(see('night',true,['public','other']).size,0);
});
test('real server states expose private bubbles only to eligible viewers, including contacted helpers',()=>{
 const r=g.newRoom('TEST','M');
 const mafia=r.players[0],h=g.join(r,'H'),z=g.join(r,'Z'),c=g.join(r,'C'),d=g.join(r,'D'),d2=g.join(r,'D2');
 for(const [p,role] of [[mafia,'mafia'],[h,'hacker'],[z,'zombie'],[c,'police'],[d,'doctor'],[d2,'medium']])p.role=role;
 r.phase='night';r.day=2;d.alive=false;d2.alive=false;
 g.chat(r,mafia,'비밀','mafia');g.chat(r,d,'사망 채팅','dead');
 const messages=p=>g.state(r,p).chat;
 const bubbles=p=>[...social.visibleSpeech(g.state(r,p)).values()].map(m=>m.channel);
 assert.deepEqual(bubbles(mafia),['mafia']);
 for(const p of [c,h,z]){assert.equal(messages(p).length,0);assert.deepEqual(bubbles(p),[]);}
 for(const p of [d,d2]){assert.deepEqual(messages(p).map(m=>m.channel),['dead']);assert.deepEqual(bubbles(p),['dead']);}
 h.contacted=true;z.turned=true;
 for(const p of [h,z])assert.deepEqual(bubbles(p),['mafia']);
 h.alive=false;assert.deepEqual(bubbles(h),['dead']);
 h.alive=true;assert.deepEqual(bubbles(h),['mafia']);
 r.phase='day';assert.equal(bubbles(mafia).length,0);assert.deepEqual(bubbles(d),['dead']);
 r.day++;assert.equal(bubbles(d).length,0);
});
test('speech positioning is finite, clamped, and avoids nameplates in a short landscape when room permits',()=>{
 const names=[{id:'one',x:90,y:100,w:50,h:23},{id:'two',x:135,y:110,w:50,h:23},{id:'me',x:300,y:105,w:50,h:23}];
 const points=names.map((a,i)=>({id:a.id,x:a.x,y:a.y-a.h-8,w:90,h:31,sentAt:1000+i}));
 const result=[...social.placeSpeech(points,names,420,170).values()];assert.equal(result.length,3);
 for(const p of result){
  assert(Number.isFinite(p.x)&&Number.isFinite(p.y));assert(p.x-45>=0&&p.x+45<=420&&p.y-31>=0&&p.y<=170);
  for(const n of names)assert(Math.abs(p.x-n.x)>=70||p.y<=n.y-n.h||p.y-31>=n.y);
 }
});
test('memo menu, script and private client-only integration are present',()=>{
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),sc=fs.readFileSync(require.resolve('../public/scene.js'),'utf8');
 assert(html.includes('id="memoOpen"'));assert(html.includes('id="roleMemoDialog"'));assert(html.indexOf('/social.js')<html.indexOf('/scene.js'));
 assert(app.includes('memoUI?.update(s)'));assert(app.includes('memoUI?.reset()'));assert(sc.includes('social.visibleSpeech(s,s?.serverTime)'));assert(sc.includes("b.copy.textContent=message.text"));
});
test('memo dialog edits are retained across polling and refresh and hidden at a new match',()=>{
 function node(tag){
  return {tag,children:[],listeners:{},dataset:{},hidden:false,value:'',open:false,textContent:'',
   append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
   addEventListener(name,fn){this.listeners[name]=fn},setAttribute(){},showModal(){this.open=true},close(){this.open=false},
   emit(name){this.listeners[name]?.()}};
 }
 const before=global.document;global.document={createElement:node};
 try{
  const mem=storage(),button=node('button'),dialog=node('dialog'),grid=node('section'),close=node('button');
  const ui=social.createMemoUI({button,dialog,grid,close,rolesFor:()=>g.ROLES,storage:mem});
  ui.update(state());assert.equal(button.hidden,false);button.emit('click');assert(dialog.open);assert.equal(grid.children.length,3);
  const first=grid.children[0],select=first.children[1],input=first.children[2];select.value='mafia';select.emit('change');input.value='의심 중';input.emit('input');
  assert.equal(first.children[0].children[0].dataset.roleIcon,'mafia');
  ui.update(state({players:people.map(p=>({...p,alive:p.id==='one'?false:p.alive}))}));
  assert.strictEqual(grid.children[0],first);assert.equal(first.children[0].children[2].textContent,'사망');assert.equal(input.value,'의심 중');
  close.emit('click');assert(!dialog.open);button.emit('click');assert.strictEqual(grid.children[0],first);
  const b=node('button'),d=node('dialog'),gr=node('section'),c=node('button');
  const refreshed=social.createMemoUI({button:b,dialog:d,grid:gr,close:c,rolesFor:()=>g.ROLES,storage:mem});
  refreshed.update(state());b.emit('click');assert.equal(gr.children[0].children[1].value,'mafia');assert.equal(gr.children[0].children[2].value,'의심 중');
  refreshed.update(state({matchId:'match-2'}));assert(!d.open);b.emit('click');assert.equal(gr.children[0].children[1].value,'');assert.equal(gr.children[0].children[2].value,'');
  refreshed.update(state({phase:'lobby',matchId:null}));assert(b.hidden);assert(!d.open);
 }finally{global.document=before;}
});
test('social script is actually served by the HTTP server',async()=>{
 const {server}=require('../server');await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{const res=await fetch('http://127.0.0.1:'+server.address().port+'/social.js');assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/javascript/);assert.match(await res.text(),/MafiaSocial/);}
 finally{await new Promise(ok=>server.close(ok))}
});
