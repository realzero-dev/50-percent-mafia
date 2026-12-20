'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const g=require('../game'),appearance=require('../public/appearance');
const {server,rooms}=require('../server');
const look={color:'teal',hat:'top',outfit:'cape',skin:'deep'};
test('wardrobe has validated finite options and stable default appearance independent of role',()=>{
 assert.equal(appearance.catalog.color.length,12);assert.equal(appearance.catalog.hat.length,5);assert.equal(appearance.catalog.outfit.length,4);assert.equal(appearance.catalog.skin.length,5);
 assert.equal(new Set(Array.from({length:11},(_,i)=>appearance.defaultFor(i).color)).size,11);
 assert(appearance.valid(look));assert.deepEqual(g.validateAppearance(look),look);
 for(const x of [null,{},[],{...look,color:'#fff'},{...look,hat:'constructor'},{...look,outfit:'<script>'},{...look,role:'mafia'}])assert.throws(()=>g.validateAppearance(x));
 const r=g.newRoom('LOOK','host');for(let i=1;i<4;i++)g.join(r,'p'+i);const p=r.players[0];g.setAppearance(r,p,look);
 g.start(r);for(const q of r.players){const v=g.state(r,q);assert.deepEqual(v.players.find(x=>x.id===p.id).appearance,look);assert(!v.players.some(x=>Object.hasOwn(x,'role')))}
 assert.throws(()=>g.setAppearance(r,p,appearance.defaultFor(1)),/대기실/);r.phase='ended';g.reset(r);assert.deepEqual(p.appearance,look);
});
test('API syncs public cosmetics across sessions and retains them through AI practice restart',async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 const post=async(data,s)=>{const res=await fetch(base+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',...(s?{'X-Room':s.code,Authorization:'Bearer '+s.token}:{})},body:JSON.stringify(data)});return {status:res.status,...await res.json()}};
 const state=async s=>(await fetch(base+'/api/state',{headers:{'X-Room':s.code,Authorization:'Bearer '+s.token}})).json();
 try{
  assert.equal((await fetch(base+'/appearance.js')).status,200);
  assert.equal((await post({action:'create',name:'bad',appearance:{...look,color:'red'}})).status,400);
  const a=await post({action:'create',name:'host',appearance:look});assert.equal(a.status,200);
  const chosen=appearance.defaultFor(3),b=await post({action:'join',name:'friend',code:a.code,appearance:chosen});
  assert.equal(b.status,200);assert.deepEqual((await state(a)).players[1].appearance,chosen);
  assert.deepEqual((await state(b)).players[0].appearance,look);
  const update={...look,hat:'none'};assert.equal((await post({action:'appearance',appearance:update,target:a.state.me.id},b)).status,200);
  const views=(await state(a)).players;assert.deepEqual(views[0].appearance,look);assert.deepEqual(views[1].appearance,update);
  assert.equal((await post({action:'appearance',appearance:{...look,skin:'x'}},b)).status,400);
  for(let i=2;i<4;i++)assert.equal((await post({action:'join',name:'p'+i,code:a.code})).status,200);
  await post({action:'start'},a);assert.equal((await post({action:'appearance',appearance:look},b)).status,400);
  const solo=await post({action:'practice',name:'solo',count:4,role:'police',appearance:look});
  assert.equal(solo.status,200);assert.deepEqual(solo.state.players[0].appearance,look);
  await post({action:'practiceRestart'},solo);assert.deepEqual((await state(solo)).players[0].appearance,look);
 }finally{rooms.clear();await new Promise(ok=>server.close(ok))}
});
