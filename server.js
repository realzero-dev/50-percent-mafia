'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const g=require('./game'),practice=require('./practice');const rooms=new Map();const publicDir=path.join(__dirname,'public');
const assets={'/model-runtime.js':['model-runtime.js','text/javascript; charset=utf-8'],'/social.js':['social.js','text/javascript; charset=utf-8'],'/tutorial-poster.webp':['tutorial-poster.webp','image/webp'],'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/role-icons.webp':['role-icons.webp','image/webp'],'/role-icons-refined.webp':['role-icons-refined.webp','image/webp'],'/role-icon-mayor.webp':['role-icon-mayor.webp','image/webp'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/appearance.js':['appearance.js','text/javascript; charset=utf-8'],'/scene.js':['scene.js','text/javascript; charset=utf-8'],'/effects.js':['effects.js','text/javascript; charset=utf-8'],'/sound.js':['sound.js','text/javascript; charset=utf-8'],'/music.js':['music.js','text/javascript; charset=utf-8'],'/music/day.mp3':['music/day.mp3','audio/mpeg'],'/music/night.mp3':['music/night.mp3','audio/mpeg'],'/music/vote.mp3':['music/vote.mp3','audio/mpeg'],'/music/judgment.mp3':['music/judgment.mp3','audio/mpeg'],'/chat.js':['chat.js','text/javascript; charset=utf-8'],'/presentation.js':['presentation.js','text/javascript; charset=utf-8'],'/village-layout.js':['village-layout.js','text/javascript; charset=utf-8']};
const modelNames=new Set(['sky','star','forest','fin','rabbit','amber','basic_vest','basic_coat','basic_cape','basic_explorer','hat_cap','hat_brim','hat_point','hat_top']);
function modelAsset(req,res,pathname){
 const name=pathname==='/models/low.js'?'low.js':/^\/models\/([a-z_]+)\.json$/.exec(pathname)?.[1];
 if(name!=='low.js'&&!modelNames.has(name))return false;
 const file=name==='low.js'?'low.js.gz':name+'.json.gz',mime=name==='low.js'?'text/javascript; charset=utf-8':'application/json; charset=utf-8';
 const compressed=fs.readFileSync(path.join(publicDir,'models',file));
 const gzip=(req.headers['accept-encoding']||'').split(',').some(s=>/^\s*gzip(?:\s*;\s*q=(?!0(?:\.0*)?\s*$)[0-9.]+)?\s*$/i.test(s));
 const data=gzip?compressed:zlib.gunzipSync(compressed);
 res.writeHead(200,{'Content-Type':mime,'Content-Length':data.length,...(gzip?{'Content-Encoding':'gzip'}:{}),'Vary':'Accept-Encoding','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'});
 res.end(req.method==='HEAD'?undefined:data);return true;
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
async function body(req){let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>16384)throw Error('요청이 너무 큽니다.');chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString()||'{}')}
function cleanName(v){let n=String(v||'').trim();g.requireThat(n.length>=1&&n.length<=16&&!/[\x00-\x1f\x7f]/.test(n),'닉네임은 1~16자로 입력하세요.');return n}
function auth(req){let code=String(req.headers['x-room']||'').toUpperCase(),token=String(req.headers['authorization']||'').replace(/^Bearer /,'');let r=rooms.get(code),p=r?.players.find(x=>x.token===token);g.requireThat(r&&p,'방 연결이 만료되었습니다. 다시 입장하세요.');p.lastSeen=Date.now();r.updated=p.lastSeen;g.tick(r);return {r,p}}
function host(r,p){g.requireThat(r.host===p.id,'방장만 사용할 수 있습니다.')}
function leave(r,p){if(r.practice){rooms.delete(r.code);return}if(r.phase==='lobby'||r.phase==='ended'){r.emotes.delete(p.id);r.players=r.players.filter(x=>x!==p);if(!r.players.length)rooms.delete(r.code);else if(r.host===p.id)r.host=r.players[0].id}else{p.lastSeen=0;if(r.host===p.id){let q=r.players.find(x=>x!==p&&Date.now()-x.lastSeen<15000);if(q)r.host=q.id}}}
// Byte ranges allow native mobile video seeking without buffering the whole clip.
function tutorialVideo(req,res){
 const file=path.join(publicDir,'tutorial.mp4'),size=fs.statSync(file).size;
 const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=3600'};
 let start=0,end=size-1,status=200;const range=req.headers.range;
 if(range){
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(match&&(match[1]||match[2])){
   if(!match[1]){start=Math.max(0,size-Number(match[2]));}
   else{start=Number(match[1]);if(match[2])end=Math.min(size-1,Number(match[2]));}
  }else start=size;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end){
   res.writeHead(416,{...headers,'Content-Range':'bytes */'+size});return res.end();
  }
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size;status=206;
 }
 res.writeHead(status,{...headers,'Content-Length':end-start+1});
 if(req.method==='HEAD')return res.end();
 const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');const pathname=url.pathname;
 if(pathname.startsWith('/models/')&&['GET','HEAD'].includes(req.method)&&modelAsset(req,res,pathname))return;
 if(pathname==='/tutorial.mp4'&&['GET','HEAD'].includes(req.method))return tutorialVideo(req,res);
 if(req.method==='GET'&&assets[pathname]){const [f,mime]=assets[pathname];res.writeHead(200,{'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':/^(?:text\/html|text\/css|text\/javascript)/.test(mime)?'no-store, max-age=0, must-revalidate':'no-cache','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"});return res.end(fs.readFileSync(path.join(publicDir,f)))}
 if(req.method==='GET'&&pathname==='/health')return json(res,200,{ok:true});
 if(req.method==='GET'&&pathname==='/api/roles')return json(res,200,g.ROLES);
 if(req.method==='GET'&&pathname==='/api/duel'){
  const {r,p}=auth(req);let view=g.duelView(r,p);
  // Long-poll to the signal so both participants receive the same server event
  // promptly rather than waiting for their independent 900ms world refresh.
  if(view&&['intro','wait'].includes(view.stage)){
   const due=view.stage==='intro'?r.duel.readyAt:r.duel.signalAt;
   await new Promise(ok=>setTimeout(ok,Math.max(0,Math.min(6500,due-Date.now()))));
   g.tick(r);view=g.duelView(r,p);
  }
  return json(res,200,{duel:view});
 }
 if(req.method==='GET'&&pathname==='/api/state'){const {r,p}=auth(req);return json(res,200,g.state(r,p))}
 if(req.method!=='POST'||pathname!=='/api/action')return json(res,404,{error:'페이지를 찾을 수 없습니다.'});
 const data=await body(req),a=data.action;let r,p;
 if(a==='create'||a==='practice'){const look=data.appearance==null?null:g.validateAppearance(data.appearance);g.requireThat(rooms.size<500,'방이 가득 찼습니다.');let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));r=a==='practice'?practice.create(code,cleanName(data.name),Number(data.count),data.role??null):g.newRoom(code,cleanName(data.name));rooms.set(code,r);p=r.players[0];if(look)p.appearance=look;return json(res,200,{code,token:p.token,state:g.state(r,p)})}
 if(a==='join'){const look=data.appearance==null?null:g.validateAppearance(data.appearance);r=rooms.get(String(data.code||'').trim().toUpperCase());g.requireThat(r,'존재하지 않는 방입니다.');p=g.join(r,cleanName(data.name));if(look)p.appearance=look;return json(res,200,{code:r.code,token:p.token,state:g.state(r,p)})}
 ({r,p}=auth(req));const now=Date.now();
 switch(a){case 'appearance':g.setAppearance(r,p,data.appearance);break;case 'practiceRestart':host(r,p);practice.restart(r,now);break;case 'settings':host(r,p);g.requireThat(r.phase==='lobby','대기실에서만 설정할 수 있습니다.');g.validateRoles(data.roles,r.players.length);const settings={};for(const [k,min,max] of [['day',20,300],['vote',10,120],['night',10,120],['judgment',10,60]]){const v=Number(data.settings?.[k]);g.requireThat(Number.isInteger(v)&&v>=min&&v<=max,'시간 설정 범위를 확인하세요.');settings[k]=v}r.roles=[...data.roles];r.settings=settings;break;
 case 'ready':g.requireThat(r.phase==='lobby','대기실에서만 준비할 수 있습니다.');g.requireThat(typeof data.ready==='boolean','준비 상태를 확인하세요.');p.ready=data.ready;break;case 'start':host(r,p);g.start(r,now);break;case 'beginVote':host(r,p);g.requireThat(r.practice,'온라인 게임에서는 토론 시간이 끝나면 자동으로 투표합니다.');g.beginVote(r,now);break;case 'adjustTime':g.adjustTime(r,p,data.direction,now);break;case 'vote':g.vote(r,p,data.target??null,now);break;case 'rollNight':g.rollNight(r,p,now);break;case 'night':g.submitNight(r,p,data.target??null,now);break;case 'duelFire':g.duelFire(r,p,data.duelId,data.cueToken,now);break;case 'mayor':g.mayor(r,p,data.use===true,now);break;case 'chat':g.chat(r,p,data.message,data.channel);break;case 'emote':g.emote(r,p,data.kind,data.channel,data.phase,data.day,now,data.targetId??null);break;case 'reset':host(r,p);if(r.practice)practice.restart(r,now);else g.reset(r);break;case 'leave':leave(r,p);return json(res,200,{ok:true});default:throw Error('알 수 없는 행동입니다.');}
 return json(res,200,{state:g.state(r,p)});
 }catch(e){return json(res,400,{error:e.message||'요청을 처리할 수 없습니다.'})}});
const timer=setInterval(()=>{const now=Date.now();for(const [code,r] of rooms){if(now-r.updated>3*60*60*1000){rooms.delete(code);continue}g.tick(r,now);practice.tick(r,now);if(!r.practice&&!r.players.some(p=>p.id===r.host&&now-p.lastSeen<30000)){const p=r.players.find(p=>now-p.lastSeen<12000);if(p)r.host=p.id}}},500);timer.unref();
if(require.main===module)server.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('50% Mafia server running'));module.exports={server,rooms};
