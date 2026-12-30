'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {server}=require('../server');
test('compressed model routes deliver valid assets and preserve script load order',async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 try {
  const page=await (await fetch(base)).text();
  for(const pair of [['/models/low.js','/model-runtime.js'],['/model-runtime.js','/scene.js']])assert(page.indexOf(pair[0])>=0&&page.indexOf(pair[0])<page.indexOf(pair[1]));
  const response=await fetch(base+'/models/low.js?v=0.5.46');assert.equal(response.status,200);assert.equal(response.headers.get('content-encoding'),'gzip');const low=await response.text();assert(low.length>500000);new vm.Script(low);
  const hi=await fetch(base+'/models/sky.json');assert.equal(hi.status,200);assert.equal(hi.headers.get('content-type'),'application/json; charset=utf-8');assert((await hi.json())!==null);
  const plain=await fetch(base+'/models/sky.json',{headers:{'Accept-Encoding':'identity'}});assert.equal(plain.headers.get('content-encoding'),null);assert(plain.ok);await plain.arrayBuffer();
  const head=await fetch(base+'/models/low.js',{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
  assert.equal((await fetch(base+'/models/unknown.json')).status,404);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});

test('rear head coverage stays intact in both high and mobile model packs',()=>{
 const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
 const dir=path.join(__dirname,'../public/models'),ctx={window:{}};
 vm.runInNewContext(zlib.gunzipSync(fs.readFileSync(path.join(dir,'low.js.gz'))).toString(),ctx);
 const read=(name)=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,name+'.json.gz'))).toString());
 const rear=(g,x,y)=>{
  const a=Buffer.from(g.v,'base64'),i=Buffer.from(g.i,'base64');
  const v=Array.from({length:g.count},(_,k)=>{const n=k*13;return [a.readInt16LE(n)/1e4,a.readInt16LE(n+2)/1e4,a.readInt16LE(n+4)/1e4,a[n+12]&3]});
  let z=Infinity,tag=null;
  for(let k=0;k<i.length;k+=6){
   const [p,q,r]=[v[i.readUInt16LE(k)],v[i.readUInt16LE(k+2)],v[i.readUInt16LE(k+4)]];
   const d=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);if(Math.abs(d)<1e-8)continue;
   const u=((x-p[0])*(r[1]-p[1])-(y-p[1])*(r[0]-p[0]))/d;
   const w=((q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]))/d;
   if(u<0||w<0||u+w>1)continue;
   const hit=p[2]+u*(q[2]-p[2])+w*(r[2]-p[2]);
   if(hit<z){z=hit;tag=p[3]}
  }
  return {z,tag};
 };
 for(const theme of ['sky','star','forest','fin','rabbit','amber','basic_vest']){
  for(const [lod,pack] of [['mobile',ctx.window.MafiaModelData[theme]],['wardrobe',read(theme)]]){
   for(const y of [1.46,1.59,1.72,1.84])for(const x of [-.17,0,.17]){
    const h=rear(pack.body,x,y);assert(Number.isFinite(h.z),theme+' '+lod+' rear geometry missing');assert.notEqual(h.tag,2,theme+' '+lod+' exposed scalp '+x+','+y);
   }
  }
 }
});
