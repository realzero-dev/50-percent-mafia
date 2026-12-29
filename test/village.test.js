'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const v=require('../public/village-layout');
const players=n=>Array.from({length:n},(_,i)=>({id:'p'+i,alive:true,name:'P'+i}));
const view=(phase,people,day=1,extra={})=>({code:'A',phase,day,players:people,settings:{day:60},serverTime:1000,deadline:61000,...extra});
test('all counts from 4–11 get distinct, evenly distributed homes and radial plaza seats',()=>{
 assert.equal(v.homes.length,11);
 for(let n=4;n<=11;n++){
  const slots=players(n).map((_,i)=>v.slotFor(i,n));assert.equal(new Set(slots).size,n);
  for(let i=0;i<n;i++){const h=v.homes[slots[i]],seat=v.seatFor(i,n);assert(Math.abs(Math.atan2(seat[1],seat[0])-Math.atan2(h.z,h.x))<.0001);assert(Math.hypot(...h.door)>Math.hypot(...seat));assert(Math.hypot(...h.inside)>Math.hypot(...h.door));}
 }
});
test('night entrance opens the door, walking ends inside; polling and nightResult do not restart motion',()=>{
 const m=v.createMovement(),p=players(4);m.update(view('day',p,2),0);
 const seat=m.sample('p0',0).pos;
 m.update(view('night',p,2),10);
 assert.deepEqual(m.sample('p0',10).pos,seat);assert(m.sample('p0',10.5).moving);
 const before=m.sample('p0',11.25);assert(before.doorOpen>=0);
 m.update(view('night',p,2),11);assert.deepEqual(m.sample('p0',11.25),before);
 const nearDoor=m.sample('p0',11.55);assert(nearDoor.doorOpen>0);
 m.update(view('nightResult',p,2),11.6);
 assert.equal(m.sample('p0',13).visible,false);assert.equal(m.sample('p0',13).doorOpen,0);assert(m.overview(13));
 m.update(view('day',p,3),20);const exit=m.sample('p0',20);assert(exit.visible&&exit.moving&&exit.doorOpen>0);
 assert.deepEqual(m.sample('p0',23).pos,seat);assert(!m.overview(23));
});
test('only public deaths at dawn change into plaza graves, while revived players rise from their grave',()=>{
 const m=v.createMovement(),p=players(5);p[4].alive=false;
 m.update(view('day',p,2),0);m.update(view('night',p,2),10);
 const masked=p.map(x=>({...x}));m.update(view('nightResult',masked,2,{me:{role:'mafia',targets:['p2'],rollResult:{success:true}}}),14);
 assert.equal(m.sample('p2',15).visible,false);assert.equal(m.sample('p4',15).mode,'grave');
 const dawn=p.map(x=>({...x}));dawn[2].alive=false;dawn[4].alive=true;
 m.update(view('day',dawn,3),20);
 assert.equal(m.sample('p2',20).mode,'grave');assert.equal(m.sample('p2',20).moving,false);
 assert.deepEqual(m.sample('p2',20).pos,v.seatFor(2,5));
 const revived=m.sample('p4',20);assert(revived.visible&&!revived.moving);assert.deepEqual(revived.pos,v.seatFor(4,5));
});
test('movement does not depend on roles, selected target, ability success or private chat',()=>{
 const a=v.createMovement(),b=v.createMovement(),p=players(11);
 for(const m of [a,b])m.update(view('day',p,2),1);
 a.update(view('night',p,2,{me:{role:'mafia',targets:['p1'],rollResult:{success:true}}}),10);
 b.update(view('night',p,2,{me:{role:'doctor',targets:['p8'],rollResult:{success:false}}}),10);
 for(const x of p)assert.deepEqual(a.sample(x.id,11.4),b.sample(x.id,11.4));
});
test('reconnection during night immediately shows home labels and no hidden walk; reduced motion settles at destination',()=>{
 const m=v.createMovement(),p=players(4);m.update(view('night',p),20);
 assert(!m.sample('p1',20).visible);assert.equal(m.sample('p1',20).doorOpen,0);
 m.update(view('day',p,2),30);assert(m.sample('p1',30).moving);assert(!m.sample('p1',30,true).moving);
 assert.deepEqual(m.sample('p1',30,true).pos,v.seatFor(1,4));
});
test('only a unique public vote winner walks onto the judgment podium before the coin lands',()=>{
 const m=v.createMovement(),p=players(4);
 m.update(view('vote',p,2),0);
 m.update(view('voteResult',p,2,{voteReport:{kind:'tie',top:[{id:'p1'},{id:'p2'}]}}),1);
 assert(p.every(q=>m.sample(q.id,1).mode==='plaza'));
 m.update(view('voteResult',p,2,{voteReport:{kind:'winner',top:[{id:'p1'}]}}),2);
 assert(m.sample('p1',2).moving);
 assert.equal(m.sample('p1',2).mode,'judgment');
 assert.deepEqual(m.sample('p1',5).pos,[0,0]);
 assert.deepEqual(m.sample('p2',5).pos,v.seatFor(2,4));
 m.update(view('judgment',p,2,{judgment:{target:'p1',stage:'initial'}}),6);
 assert.deepEqual(m.sample('p1',6).pos,[0,0]);assert(!m.sample('p1',6).moving);
 m.update(view('judgment',p,2,{judgment:{target:'p1',stage:'reroll'}}),9);
 assert.deepEqual(m.sample('p1',9).pos,[0,0]);assert(!m.sample('p1',9).moving);
});
test('short landscape nameplate packing keeps 11 clickable buttons in bounds and avoids collisions',()=>{
 const points=v.homes.map((home,i)=>({id:i,x:320+Math.cos(home.theta)*90,y:88+Math.sin(home.theta)*62,w:94,h:30}));
 const packed=[...v.placeLabels(points,640,180).values()];assert.equal(packed.length,11);
 for(let i=0;i<packed.length;i++){
  const a=packed[i];assert(a.x-a.w/2>=0&&a.x+a.w/2<=640&&a.y-a.h>=0&&a.y<=180);
  for(let j=0;j<i;j++){const b=packed[j];assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2||a.y-a.h>=b.y||b.y-b.h>=a.y,'nameplate overlap');}
 }
});
test('scene renders finite 3D geometry and anchors the night labels on houses through dawn',()=>{
 const fs=require('node:fs'),vm=require('node:vm');let now=0,frame,uploaded=0,lastMesh=0;
 const gl={
  ARRAY_BUFFER:1,STATIC_DRAW:2,DYNAMIC_DRAW:3,TRIANGLES:4,FLOAT:5,VERTEX_SHADER:6,FRAGMENT_SHADER:7,COMPILE_STATUS:8,LINK_STATUS:9,DEPTH_TEST:10,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,
  createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>1,getUniformLocation:()=>({}),
  bufferData(target,data){assert(data.length%10===0);assert(data.every(Number.isFinite));uploaded++;if(data.length&&uploaded>1)lastMesh=data.length},
 };
 for(const method of ['attachShader','linkProgram','useProgram','enable','bindBuffer','shaderSource','compileShader','enableVertexAttribArray','vertexAttribPointer','drawArrays','viewport','clearColor','clear','uniformMatrix4fv','uniform1f'])gl[method]=()=>{};
 const children=[],canvas={clientWidth:800,clientHeight:220,width:0,height:0,dataset:{},getContext:()=>gl,addEventListener(){}};
 const labels={append(...nodes){children.push(...nodes)}};
 const document={hidden:false,createElement:()=>({dataset:{},style:{setProperty(k,v){this[k]=v}},offsetWidth:85,offsetHeight:28,children:[],append(...nodes){this.children.push(...nodes)},remove(){this.removed=true},addEventListener(){},setAttribute(){}})};
 const headings=[],realSocial=require('../public/social');
 const sandbox={window:{MafiaModels:require('../tools/load-models.cjs'),MafiaVillage:v,MafiaEffects:require('../public/effects'),MafiaAppearance:require('../public/appearance'),MafiaSocial:{...realSocial,emoteHeading(from,to,fallback){if(to)headings.push({from,to});return realSocial.emoteHeading(from,to,fallback)}}},document,Math,Float32Array,performance:{now:()=>now*1000},matchMedia:query=>({matches:query.includes('orientation: landscape')}),devicePixelRatio:1,requestAnimationFrame:fn=>{frame=fn}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/scene.js'),'utf8'),sandbox);
 const scene=sandbox.window.MafiaScene.create(canvas,labels),p=players(11);
 const s=(phase,day,targets=[])=>view(phase,p,day,{me:{id:'p0',targets}});
 scene.update(s('day',2));now=1;frame(now*1000);
 // Compare actual uploaded meshes: an authorized gesture changes the physical
 // character's geometry; an injected secret gesture cannot affect a citizen.
 const quiet=lastMesh,emote={id:'emote',senderId:'p1',kind:'middle',targetId:'p2',channel:'public',phase:'day',day:2,sentAt:200};
 scene.update({...s('day',2),emotes:[emote]});now=1.05;frame(now*1000);
 assert.notEqual(lastMesh,quiet,'middle finger gesture has an actual avatar mesh');
 const badges=()=>children.filter(n=>n.className==='world-emote-badge'&&!n.removed);
 assert.equal(badges().length,0,'no supplementary emoji obscures the avatar');
 const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.001;
 assert(headings.some(h=>near(h.from,v.seatFor(1,11))&&near(h.to,v.seatFor(2,11))),'directed gesture takes real avatar and target positions');
 scene.update({...s('day',2),emotes:[{...emote,channel:'mafia'}]});now=1.1;frame(now*1000);
 assert.equal(lastMesh,quiet,'unauthorized gesture never alters the visible mesh');assert.equal(badges().length,0);
 // Use real chat messages and the actual scene DOM/geometry path, not just a text helper.
 const message=(id,senderId,channel,text)=>({id,senderId,channel,day:2,sentAt:1000,text});
 const chat=[message('one','p1','public','안녕하세요'),message('secret','p2','mafia','비밀'),message('dead','p3','dead','사망 채팅')];
 scene.update({...s('day',2),chat,emotes:[emote]});now=1.2;frame(now*1000);
 const visibleSpeech=()=>children.filter(n=>n.className==='world-speech'&&!n.removed);
 assert.equal(visibleSpeech().length,1);assert.equal(visibleSpeech()[0].children[0].textContent,'안녕하세요');
 assert.equal(visibleSpeech()[0].style.visibility,'visible');assert(Number.isFinite(parseFloat(visibleSpeech()[0].style.left)));
 scene.update({...s('day',2),chat:[...chat,message('new','p1','public','새 메시지')]});now=1.4;frame(now*1000);
 assert.equal(visibleSpeech().length,1);assert.equal(visibleSpeech()[0].children[0].textContent,'새 메시지');
 scene.update(s('night',2,['p1']));now=2;frame(now*1000);
 assert.equal(visibleSpeech().length,0,'night must remove public and unauthorized bubbles');

 let buttons=children.filter(n=>n.className.startsWith('world-label'));
 assert.equal(buttons.length,11);assert(buttons.every(n=>n.dataset.location==='home'));
 assert.equal(buttons.filter(n=>n.className.includes('selectable')).length,1);
 // A mafia-only action produces an actual private miniature on its house;
 // the same event cannot influence a citizen's scene even when injected.
 const nightEmote={...emote,channel:'mafia',phase:'night',sentAt:200};
 scene.update({...s('night',2,['p1']),emotes:[nightEmote]});now=2.04;frame(now*1000);const without=lastMesh;
 scene.update({...s('night',2,['p1']),me:{id:'p0',alive:true,targets:['p1'],chatChannels:['public','mafia'],role:'mafia'},emotes:[nightEmote]});now=2.09;frame(now*1000);
 assert(lastMesh>without,'mafia gesture renders a 3D miniature');assert.equal(badges().length,0);
 scene.update({...s('night',2,['p1']),emotes:[nightEmote]});now=2.14;frame(now*1000);
 assert.equal(lastMesh,without,'permission removal clears the miniature');assert.equal(badges().length,0);
 // Private channels use the same real projection, and permission changes remove existing nodes.
 scene.update({...s('night',2,['p1']),me:{id:'p0',alive:true,targets:['p1'],chatChannels:['public','mafia'],role:'mafia'},chat});now=2.2;frame(now*1000);
 assert.equal(visibleSpeech().length,1);assert.equal(visibleSpeech()[0].dataset.channel,'mafia');
 assert.equal(visibleSpeech()[0].children[0].textContent,'비밀');assert.equal(visibleSpeech()[0].style.visibility,'visible');
 scene.update({...s('night',2),chat});now=2.4;frame(now*1000);
 assert.equal(visibleSpeech().length,0);
 const deadChatPeople=p.map(a=>({...a,alive:!['p0','p3'].includes(a.id)}));
 scene.update(view('night',deadChatPeople,2,{me:{id:'p0',alive:false,targets:[],chatChannels:['public','dead']},chat}));now=2.6;frame(now*1000);
 assert.equal(visibleSpeech().length,1);assert.equal(visibleSpeech()[0].dataset.channel,'dead');
 assert.equal(visibleSpeech()[0].children[0].textContent,'사망 채팅');assert.equal(visibleSpeech()[0].style.visibility,'visible');
 scene.update({...s('night',2),me:{id:'p0',alive:true,targets:[],chatChannels:['public']},chat});now=2.8;frame(now*1000);
 assert.equal(visibleSpeech().length,0);
 // Refresh a linked Mafia viewer and then a citizen: the same DOM labels must recolor without leaking.
 const connected=(phase,role,contacted,allies)=>view(phase,p,2,{me:{id:'p0',role,contacted,targets:['p1'],allies}});
 scene.update(connected('night','hacker',true,[{id:'p1'}]));
 assert.deepEqual(buttons.filter(n=>n.className.includes('mafia-ally-name')).map(n=>n.textContent),['P0 (나)','P1']);
 scene.update(connected('night','hacker',false,[]));
 assert(!buttons.some(n=>n.className.includes('mafia-ally-name')));
 scene.update(connected('night','police',false,[]));assert(!buttons.some(n=>n.className.includes('mafia-ally-name')));
 now=5;frame(now*1000);scene.update(s('nightResult',2));now=6;frame(now*1000);
 scene.update(s('day',3));now=7;frame(now*1000);
 assert(buttons.every(n=>n.dataset.location==='plaza'));assert(uploaded>=5);
 // Each role produces finite, nonempty original geometry without changing who is alive.
 scene.update(s('night',3,['p1']));now=12;frame(now*1000);const nightSize=lastMesh;
 for(const [role,profile] of Object.entries(require('../public/effects').roles)){
  scene.playAbility({...profile,role,code:'A',day:3,targetId:'p1'});now+=.25;frame(now*1000);
  assert(lastMesh>nightSize,role+' geometry');
 }
 scene.clearAbility();now+=.3;frame(now*1000);assert.equal(lastMesh,nightSize);
 // Public deaths and revival render all intermediate body/grave geometry, and do not replay on polls.
 const dead=p.map(q=>({...q}));dead[2].alive=false;
 const q=dead.map(q=>({...q}));q[2].alive=true;q[3].alive=false;
 scene.update(view('day',dead,4,{me:{id:'p0',targets:[]}}));now+=3;frame(now*1000);
 scene.update(view('day',q,5,{me:{id:'p0',targets:[]}}));const start=now;
 for(const t of [.1,.45,.9,1.35,1.79,2]){now=start+t;frame(now*1000);}
 assert.equal(buttons.find(b=>b.textContent==='P3 †').dataset.location,'grave');
 assert.equal(buttons.find(b=>b.textContent==='P2').dataset.location,'plaza');

 // The real judgment podium is framed to the left of the centered verdict card.
 // Verify the actual scene projection on mobile-sized and desktop-sized canvases.
 const judgment=(stage)=>view('judgment',p,6,{me:{id:'p0',targets:[]},judgment:{target:'p2',stage,stageStartedAt:Date.now(),death:null}});
 scene.update(judgment('initial'));
 for(let i=0;i<16;i++){now+=.25;frame(now*1000);}
 const subject=buttons.find(b=>b.textContent==='P2');
 assert(subject.className.includes('judgment-target'));
 assert.equal(subject.style.zIndex,'180');
 for(const [w,h] of [[800,220],[665,190],[1363,786]]){
  canvas.clientWidth=w;canvas.clientHeight=h;now+=.25;frame(now*1000);
  const x=parseFloat(subject.style.left);assert(x>w*.19&&x<w*.27,'subject must stay clear of center card: '+x+' / '+w);
 }
 scene.update(judgment('reroll'));now+=.25;frame(now*1000);
 assert(parseFloat(subject.style.left)<canvas.clientWidth*.27);
 scene.update(s('day',7));assert(!subject.className.includes('judgment-target'));

 // Live wardrobe preview uses the same mesh renderer for all cosmetic combinations.
 const wardrobe=sandbox.window.MafiaScene.create(canvas,null,{avatarPreview:true});
 const looks=require('../public/appearance'),shapes=new Set();
 for(const hat of looks.catalog.hat)for(const outfit of looks.catalog.outfit){
  wardrobe.setAppearance({...looks.defaultFor(0),hat:hat.id,outfit:outfit.id});
  now+=.2;frame(now*1000);shapes.add(lastMesh);
 }
 assert(shapes.size>5,'outfits and hats must actually change the mesh');

});

test('six full tribute avatars render distinct finite 3D meshes with bounded geometry and cached idle frame counts',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),appearance=require('../public/appearance'),crypto=require('node:crypto');let frame,last=null;
 const gl={ARRAY_BUFFER:1,STATIC_DRAW:2,DYNAMIC_DRAW:3,TRIANGLES:4,FLOAT:5,VERTEX_SHADER:6,FRAGMENT_SHADER:7,COMPILE_STATUS:8,LINK_STATUS:9,DEPTH_TEST:10,COLOR_BUFFER_BIT:16,DEPTH_BUFFER_BIT:32,
 createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>1,getUniformLocation:()=>({}),
 bufferData(target,data,usage){if(usage===3)last=data}};
 for(const method of ['attachShader','linkProgram','useProgram','enable','bindBuffer','shaderSource','compileShader','enableVertexAttribArray','vertexAttribPointer','drawArrays','viewport','clearColor','clear','uniformMatrix4fv','uniform1f'])gl[method]=()=>{};
 const canvas={clientWidth:320,clientHeight:240,width:0,height:0,dataset:{},getContext:()=>gl,addEventListener(){}};
 const sandbox={window:{MafiaModels:require('../tools/load-models.cjs'),MafiaVillage:v,MafiaEffects:require('../public/effects'),MafiaAppearance:appearance,MafiaSocial:require('../public/social')},document:{hidden:false},Math,Float32Array,performance:{now:()=>0},matchMedia:()=>({matches:false}),devicePixelRatio:1,requestAnimationFrame:fn=>{frame=fn}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/scene.js'),'utf8'),sandbox);
 const scene=sandbox.window.MafiaScene.create(canvas,null,{avatarPreview:true}),hashes=new Set();let t=1000;
 for(const theme of appearance.themes){
  scene.setAppearance(appearance.preset(theme.id));frame(t+=100);
  assert(last.length>1000&&last.length<1000000,'wardrobe mesh must stay under 33,334 triangles');
  assert(last.every(Number.isFinite));assert(last.length%30===0);
  hashes.add(crypto.createHash('sha256').update(Buffer.from(last.buffer)).digest('hex'));
  const length=last.length;frame(t+=100);assert.equal(last.length,length);
 }
 assert.equal(hashes.size,6);
});

 test('imported Blender assets have separate mobile and wardrobe detail levels and pose hands',()=>{
  const m=require('../tools/load-models.cjs'),a=require('../public/appearance');
  for(const t of a.themes){const lo=m.info(t.id,'lo'),hi=m.info(t.id,'hi');assert(lo>3000&&lo<8000,t.id+' mobile budget');assert(hi>lo*2&&hi<32000,t.id+' wardrobe budget');}
  for(const t of ['basic_vest','basic_coat','basic_cape','basic_explorer'])assert(m.info(t,'lo')<6000&&m.info(t,'hi')>m.info(t,'lo'));
  for(const t of ['pose_open','pose_middle'])assert(m.info(t,'lo')>100);
  const out=[],look=a.preset('sky');m.append(out,look,{detail:.72});assert(out.length>1000&&out.every(Number.isFinite));
  const posed=[];m.append(posed,look,{detail:.72,gesture:require('../public/social').emotePose('middle',1150,true)});assert(posed.length!==out.length&&posed.every(Number.isFinite));
 });
