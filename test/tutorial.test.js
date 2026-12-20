'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {server}=require('../server');
test('tutorial is exposed in help tabs and pauses when dismissed or when switching away',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
 assert.match(html,/id="videoTab"[^>]*>▶ 설명 영상/);
 assert.match(html,/id="tutorialVideo" controls playsinline preload="none"/);
 assert.match(html,/<source src="\/tutorial.mp4" type="video\/mp4">/);
 assert.match(app,/\['video','videoGuide'\]/);
 assert.match(app,/if\(page!=='video'\)\$\('tutorialVideo'\).pause\(\)/);
 assert.match(app,/\$\('help'\).addEventListener\('close',\(\)=>\$\('tutorialVideo'\).pause\(\)\)/);
});
test('video supports full playback, mobile seeking, suffix ranges and poster',async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port,size=fs.statSync(path.join(__dirname,'../public/tutorial.mp4')).size;
 try{
  const full=await fetch(base+'/tutorial.mp4');assert.equal(full.status,200);assert.equal(full.headers.get('content-type'),'video/mp4');assert.equal(full.headers.get('accept-ranges'),'bytes');const data=Buffer.from(await full.arrayBuffer());assert.equal(data.length,size);assert.equal(data.subarray(4,8).toString(),'ftyp');
  const head=await fetch(base+'/tutorial.mp4',{method:'HEAD'});assert.equal(+head.headers.get('content-length'),size);
  const range=await fetch(base+'/tutorial.mp4',{headers:{Range:'bytes=0-99'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-range'),'bytes 0-99/'+size);assert.deepEqual(Buffer.from(await range.arrayBuffer()),data.subarray(0,100));
  const tail=await fetch(base+'/tutorial.mp4',{headers:{Range:'bytes=-64'}});assert.equal(tail.status,206);assert.deepEqual(Buffer.from(await tail.arrayBuffer()),data.subarray(-64));
  const invalid=await fetch(base+'/tutorial.mp4',{headers:{Range:'bytes='+size+'-'}});assert.equal(invalid.status,416);
  const poster=await fetch(base+'/tutorial-poster.webp');assert.equal(poster.status,200);assert.equal(poster.headers.get('content-type'),'image/webp');await poster.arrayBuffer();
 }finally{await new Promise(ok=>server.close(ok))}
});
