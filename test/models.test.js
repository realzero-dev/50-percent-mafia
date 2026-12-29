'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {server}=require('../server');
test('compressed model routes deliver valid assets and preserve script load order',async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 try {
  const page=await (await fetch(base)).text();
  for(const pair of [['/models/low.js','/model-runtime.js'],['/model-runtime.js','/scene.js']])assert(page.indexOf(pair[0])>=0&&page.indexOf(pair[0])<page.indexOf(pair[1]));
  const response=await fetch(base+'/models/low.js?v=0.5.43');assert.equal(response.status,200);assert.equal(response.headers.get('content-encoding'),'gzip');const low=await response.text();assert(low.length>500000);new vm.Script(low);
  const hi=await fetch(base+'/models/sky.json');assert.equal(hi.status,200);assert.equal(hi.headers.get('content-type'),'application/json; charset=utf-8');assert((await hi.json())!==null);
  const plain=await fetch(base+'/models/sky.json',{headers:{'Accept-Encoding':'identity'}});assert.equal(plain.headers.get('content-encoding'),null);assert(plain.ok);await plain.arrayBuffer();
  const head=await fetch(base+'/models/low.js',{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
  assert.equal((await fetch(base+'/models/unknown.json')).status,404);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});
