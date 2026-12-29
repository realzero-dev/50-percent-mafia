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

test('all six tribute presets are complete and validation rejects forged mixed cosmetics',()=>{
 assert.equal(appearance.themes.length,6);
 const r=g.newRoom('FAN','host');for(let i=1;i<4;i++)g.join(r,'p'+i);const p=r.players[0];
 for(const t of appearance.themes){
  const look=appearance.preset(t.id);assert(appearance.valid(look));assert.deepEqual(appearance.normalize(look),look);
  assert.deepEqual(g.validateAppearance(look),look);
  for(const bad of [{...look,theme:'__proto__'},{...look,theme:'mafia'},{...look,role:'mafia'},{...look,skin:'deep'}])assert.throws(()=>g.validateAppearance(bad));
  g.setAppearance(r,p,look);for(const q of r.players)assert.deepEqual(g.state(r,q).players[0].appearance,look);
 }
 g.start(r);assert.equal(p.appearance.theme,'amber');
 for(const q of r.players){const v=g.state(r,q);assert.equal(v.players[0].appearance.theme,'amber');assert(!v.players.some(x=>Object.hasOwn(x,'role')))}
 r.phase='ended';g.reset(r);assert.equal(p.appearance.theme,'amber');
});
test('secret unlock requires five taps within a short window, persists and tolerates unavailable storage',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},u=appearance.createUnlock(storage);
 for(const t of [0,900,1800,2700])assert.equal(u.tap(t),false);
 assert.equal(u.tap(8000),false);assert.equal(u.unlocked,false);
 for(const t of [8100,8200,8300])assert.equal(u.tap(t),false);
 assert.equal(u.tap(8400),true);assert(u.unlocked);assert(!u.tap(8500));
 assert(appearance.createUnlock(storage).unlocked);
 const fallback=appearance.createUnlock({getItem(){throw Error()},setItem(){throw Error()}});
 for(let i=0;i<4;i++)assert(!fallback.tap(i*100));assert(fallback.tap(400));assert(fallback.unlocked);
});
test('real wardrobe click handlers keep PIXELY hidden until five taps, preview and save a selected preset',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),source=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
 const section=source.slice(source.indexOf('// Free local wardrobe'),source.indexOf("$('entryForm').onsubmit"));
 const nodes=new Map(),storage=new Map(),actions=[],previews=[],notices=[];
 const node=()=>({hidden:false,children:[],dataset:{},style:{setProperty(){}},classList:{add(){},remove(){}},attrs:{},textContent:'',open:false,
  append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},querySelectorAll(){return this.children},setAttribute(k,v){this.attrs[k]=v},
  showModal(){this.open=true},close(){this.open=false}});
 const $=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 $('appearanceThemeTabs').hidden=$('appearanceThemePanel').hidden=true;
 const context={window:{MafiaAppearance:appearance,MafiaScene:{create(){return {setAppearance(v){previews.push(v)}}}}},$,el:(tag,txt,cls)=>Object.assign(node(),{textContent:txt,className:cls}),localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  toast:t=>notices.push(t),setTimeout:()=>0,session:null,s:null,action:async(...args)=>{actions.push(args);return true}};
 vm.runInNewContext(section,context);
 $('customizeEntry').onclick();assert($('appearanceThemeTabs').hidden);assert($('appearanceThemePanel').hidden);
 $('appearanceClose').onclick();
 for(let i=0;i<4;i++)$('entrySecretCoin').onclick();assert($('appearanceThemeTabs').hidden);
 $('entrySecretCoin').onclick();assert(!$('appearanceThemeTabs').hidden);assert.match(notices.at(-1),/PIXELY/);
 $('customizeEntry').onclick();assert(!$('appearanceThemePanel').hidden);assert.equal($('appearanceThemes').children.length,6);
 $('appearanceThemes').children[4].onclick();assert.equal(previews.at(-1).theme,'rabbit');
 await $('appearanceSave').onclick();assert.equal(JSON.parse(storage.get('mafia-appearance')).theme,'rabbit');assert(!$('appearanceDialog').open);
 $('customizeEntry').onclick();assert.equal(previews.at(-1).theme,'rabbit');
 $('appearanceBasicTab').onclick();$('appearanceColors').children[0].onclick();
 assert(!Object.hasOwn(previews.at(-1),'theme'));
});
