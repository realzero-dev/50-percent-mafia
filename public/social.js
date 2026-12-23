'use strict';
// Private, per-match notes and channel-authorized world speech. No memo data is sent to the server.
(function(root){
 const SPEECH_MS=6500,MAX_NOTE=120,MAX_SPEECH=64;
 const publicPhases=new Set(['lobby','day','vote','ended']);
 const mafiaPhases=new Set(['night','nightResult']);
 const shorten=(value,max)=>{const chars=Array.from(String(value??''));return chars.length>max?chars.slice(0,max-1).join('')+'…':chars.join('')};
 function memoKey(s){
  if(!s?.matchId||!s.me?.id||s.phase==='lobby')return null;
  return 'mafia-role-memos:'+JSON.stringify([s.code,s.me.id,s.matchId]);
 }
 function createMemoStore(storage){
  let key=null,notes=new Map();
  function switchMatch(next){
   if(next===key)return false;
   // The previous match's notes must not be shown or retained for a rematch.
   if(key)try{storage?.removeItem(key)}catch{}
   key=next;notes=new Map();
   if(key)try{
    const data=JSON.parse(storage?.getItem(key)||'[]');
    if(Array.isArray(data))for(const item of data){
     if(!Array.isArray(item)||typeof item[0]!=='string'||!item[1]||typeof item[1]!=='object')continue;
     const [id,n]=item;notes.set(id,{role:typeof n.role==='string'?n.role:'',text:typeof n.text==='string'?n.text.slice(0,MAX_NOTE):''});
    }
   }catch{}
   return true;
  }
  function get(id){return notes.get(id)||{role:'',text:''}}
  function set(id,next){
   if(!key)return;
   const old=get(id),n={role:typeof next.role==='string'?next.role:old.role,text:typeof next.text==='string'?next.text.slice(0,MAX_NOTE):old.text};
   if(n.role||n.text)notes.set(id,n);else notes.delete(id);
   try{storage?.setItem(key,JSON.stringify([...notes]))}catch{}
  }
  return {switchMatch,get,set,get size(){return notes.size},get key(){return key}};
 }
 function visibleSpeech(s,now=s?.serverTime){
  const out=new Map();
  if(!s||!Number.isFinite(now))return out;
  // The server filters chat and supplies the viewer's readable channels.
  // Never infer private permissions from a player's role or team label.
  const channels=new Set(s.me?.chatChannels||['public']);
  const players=new Map((s.players||[]).map(p=>[p.id,p]));
  const permits=(m)=>{
   if(!channels.has(m.channel))return false;
   const sender=players.get(m.senderId);
   if(!sender)return false;
   if(m.channel==='public')return sender.alive===true&&publicPhases.has(s.phase);
   if(m.channel==='mafia')return s.me?.alive===true&&sender.alive===true&&mafiaPhases.has(s.phase);
   if(m.channel==='dead')return s.me?.alive===false&&sender.alive===false;
   return false;
  };
  for(const m of s.chat||[]){
   if(!permits(m)||m.day!==s.day||!Number.isFinite(m.sentAt)||m.sentAt>now||now-m.sentAt>=SPEECH_MS||typeof m.text!=='string'||!m.text.trim())continue;
   const prev=out.get(m.senderId);
   if(!prev||m.sentAt>=prev.sentAt)out.set(m.senderId,{id:m.id,channel:m.channel,text:shorten(m.text.replace(/\s+/g,' ').trim(),MAX_SPEECH),sentAt:m.sentAt,expiresAt:m.sentAt+SPEECH_MS});
  }
  return out;
 }
 // Place bubbles above nameplates. Prefer closeness, but nudge sideways/upwards
 // to avoid covering another person's clickable name or speech in short landscapes.
 function placeSpeech(items,nameplates,width,height){
  const result=new Map(),placed=[];
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
  const collide=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)+4)*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)+4);
  const occupied=nameplates.map(p=>({left:p.x-p.w/2,right:p.x+p.w/2,top:p.y-p.h,bottom:p.y}));
  const ordered=[...items].sort((a,b)=>b.sentAt-a.sentAt||a.y-b.y);
  for(const item of ordered){
   const w=Math.min(item.w,Math.max(12,width-10)),h=Math.min(item.h,Math.max(12,height-10));
   const half=w/2+5,ax=clamp(item.x,half,width-half),ay=clamp(item.y,h+5,height-5);
   let best=null,score=Infinity;
   for(const row of [0,-1,1,-2,2,-3,3])for(const col of [0,-1,1,-2,2,-3,3]){
    const x=clamp(ax+col*(w*.62+4),half,width-half),y=clamp(ay+row*(h*.77+5),h+5,height-5);
    const b={left:x-w/2,right:x+w/2,top:y-h,bottom:y,x,y};
    const hits=[...occupied,...placed].reduce((n,q)=>n+collide(b,q),0);
    const value=hits*1000+Math.abs(x-ax)+Math.abs(y-ay)*1.5;
    if(value<score){best=b;score=value}
   }
   if(!best)continue;
   placed.push(best);result.set(item.id,{x:best.x,y:best.y,tail:clamp(item.x-best.left,10,w-10)});
  }
  return result;
 }
 function createMemoUI({button,dialog,grid,close,rolesFor,storage}){
  const store=createMemoStore(storage),rows=new Map();let state=null,renderKey='';
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
  const save=(id,n)=>{store.set(id,n);const row=rows.get(id);if(row)row.icon.dataset.roleIcon=store.get(id).role||'';if(row)row.icon.hidden=!store.get(id).role};
  function build(){
   if(!state||!store.key)return;
   const roleMap=rolesFor(),others=state.players.filter(p=>p.id!==state.me.id);
   const candidates=(state.roles||[]).filter(id=>Object.hasOwn(roleMap,id));
   const key=JSON.stringify([others.map(p=>[p.id,p.name]),candidates]);
   if(key!==renderKey){
    renderKey=key;rows.clear();grid.replaceChildren(...others.map(p=>{
     const n=store.get(p.id),row=el('article','memo-player');
     const heading=el('div','memo-heading'),icon=el('span','role-icon memo-role-icon'),name=el('strong','',p.name),status=el('small','memo-life');
     icon.hidden=!n.role;icon.dataset.roleIcon=n.role||'';icon.setAttribute('aria-hidden','true');heading.append(icon,name,status);
     const select=el('select','memo-select'),empty=el('option','','미지정');empty.value='';select.append(empty);
     for(const role of candidates){const option=el('option','',roleMap[role].name);option.value=role;select.append(option)}
     select.value=candidates.includes(n.role)?n.role:'';select.setAttribute('aria-label',p.name+' 추정 직업');
     const note=el('input','memo-text');note.type='text';note.maxLength=MAX_NOTE;note.placeholder='단서 또는 의심 사유';note.value=n.text;note.setAttribute('aria-label',p.name+' 개인 메모');note.autocomplete='off';
     select.addEventListener('change',()=>save(p.id,{role:select.value}));note.addEventListener('input',()=>save(p.id,{text:note.value}));
     row.append(heading,select,note);rows.set(p.id,{status,icon});return row;
    }));
   }
   for(const p of others){const row=rows.get(p.id);if(row){row.status.textContent=p.alive?'생존':'사망';row.status.dataset.alive=String(p.alive)}}
  }
  function update(s){
   state=s;const next=memoKey(s),changed=store.switchMatch(next);button.hidden=!next;
   if(changed){renderKey='';rows.clear();grid.replaceChildren();if(dialog.open)dialog.close()}
   if(dialog.open)build();
  }
  function reset(){update(null)}
  button.addEventListener('click',()=>{if(!state||!store.key)return;build();dialog.showModal()});
  close.addEventListener('click',()=>dialog.close());
  return {update,reset};
 }
 const api={SPEECH_MS,MAX_NOTE,MAX_SPEECH,memoKey,createMemoStore,visibleSpeech,placeSpeech,createMemoUI};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaSocial=api;
})(typeof window!=='undefined'?window:null);
