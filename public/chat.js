'use strict';
(function(root){
 const labels={public:'전체',mafia:'마피아',dead:'사망자'};
 const phrases={public:['누가 의심돼요?','근거가 있나요?','잠시만요','투표하죠'],mafia:['누구를 공격할까요?','의견 주세요','확인했습니다'],dead:['아쉽네요','상황을 지켜봐요','좋은 추리였어요']};
 // Track the server-authorized channels and message IDs, not display names or timestamps.
 function createTracker(){
  let scope=null,lastPhase=null,writable=null,selected='public',allowed=[],messages=[],known=new Set(),unread=new Map();
  function reset(){scope=null;lastPhase=null;writable=null;selected='public';allowed=[];messages=[];known.clear();unread.clear();}
  function ingest(s){
   const key=s.code+':'+s.me.id,next=s.me.chatChannel??null;
   const fresh=scope!==key||(lastPhase==='lobby'&&s.phase==='day')||(s.phase==='lobby'&&lastPhase&&lastPhase!=='lobby');
   const previous=writable;
   if(fresh){reset();scope=key;}
   allowed=(s.me.chatChannels||['public']).filter(c=>Object.hasOwn(labels,c));
   writable=allowed.includes(next)?next:null;
   messages=(s.chat||[]).filter(m=>allowed.includes(m.channel));
   const current=new Set(messages.map(m=>m.id));
   for(const id of unread.keys())if(!current.has(id))unread.delete(id);
   for(const m of messages){
    if(!fresh&&!known.has(m.id)&&m.senderId!==s.me.id)unread.set(m.id,m.channel);
    known.add(m.id);
   }
   // Current server history is bounded, so the ID cache can be bounded too.
   if(known.size>800)known=new Set(messages.map(m=>m.id));
   if(fresh||previous!==writable&&writable||!allowed.includes(selected))selected=writable||allowed[0]||'public';
   lastPhase=s.phase;
   return {fresh,previous,writable,channelChanged:fresh||previous!==writable};
  }
  function select(c){if(allowed.includes(c))selected=c;}
  function read(c){for(const [id,channel] of unread)if(channel===c)unread.delete(id);}
  function count(c){return c?[...unread.values()].filter(x=>x===c).length:unread.size;}
  return {reset,ingest,select,read,count,get allowed(){return allowed},get selected(){return selected},get writable(){return writable},get messages(){return messages}};
 }
 function create({action,openPanel}){
  const $=id=>document.getElementById(id);
  const game=$('game'),main=game.closest('main'),history=$('chat'),msg=$('msg'),form=$('chatForm'),sendButton=$('chatSend'),preview=$('chatPreview'),expandButton=$('chatExpand'),quickToggle=$('quickChatToggle');
  const tracker=createTracker(),drafts=new Map();
  let state=null,opened=false,sending=false,historyKey='',tabsKey='',quickKey='',previewKey='',draftChannel=null,baseline=window.innerHeight,composing=false;
  const mafiaNames=()=>root.MafiaEffects.knownMafiaIds(state);
  const nameClass=id=>root.MafiaEffects.isKnownMafia(state,id)?' mafia-ally-name':'';
  const node=(tag,name,text)=>{const e=document.createElement(tag);if(name)e.className=name;if(text!==undefined)e.textContent=text;return e};
  const atBottom=()=>history.scrollHeight-history.scrollTop-history.clientHeight<36;
  const countText=n=>n>99?'99+':String(n);
  const canWrite=()=>!!state&&!!tracker.writable&&tracker.selected===tracker.writable;
  function setExpanded(expanded){
   game.dataset.chatExpanded=String(expanded);
   expandButton.setAttribute('aria-pressed',String(expanded));
   expandButton.setAttribute('aria-label',expanded?'대화창 줄이기':'대화 전체 화면');
   expandButton.textContent=expanded?'줄이기':'전체 화면';
  }
  function setQuickOpen(open){
   game.dataset.quickChatOpen=String(open);
   quickToggle.setAttribute('aria-expanded',String(open));
  }
  expandButton.onclick=()=>{
   const bottom=atBottom();
   setExpanded(game.dataset.chatExpanded!=='true');
   requestAnimationFrame(()=>{if(opened&&bottom)history.scrollTop=history.scrollHeight;renderBadges();});
  };
  quickToggle.onclick=()=>setQuickOpen(game.dataset.quickChatOpen!=='true');
  function syncKeyboard(){
   const focused=document.activeElement===msg&&opened,viewport=window.visualViewport;
   const height=Math.round(viewport?.height||window.innerHeight);
   if(!focused)baseline=window.innerHeight;
   const keyboard=focused&&window.matchMedia('(pointer:coarse)').matches&&Math.max(baseline,window.innerHeight)-height>75;
   game.dataset.chatKeyboard=String(keyboard);
   if(keyboard){setQuickOpen(false);main.style.setProperty('--chat-view-height',height+'px');}else main.style.removeProperty('--chat-view-height');
  }
  window.visualViewport?.addEventListener('resize',syncKeyboard);
  window.addEventListener('resize',syncKeyboard);
  msg.addEventListener('focus',()=>{baseline=Math.max(baseline,window.innerHeight);syncKeyboard()});
  msg.addEventListener('blur',syncKeyboard);
  msg.addEventListener('compositionstart',()=>composing=true);
  msg.addEventListener('compositionend',()=>composing=false);
  msg.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&!composing&&e.keyCode!==229){e.preventDefault();form.requestSubmit()}});
  function reset(){
   tracker.reset();drafts.clear();state=null;draftChannel=null;msg.value='';historyKey=tabsKey=quickKey=previewKey='';history.replaceChildren();opened=false;setExpanded(false);setQuickOpen(false);preview.hidden=true;$('chatUnread').hidden=true;syncKeyboard();
  }
  function switchDraft(next){
   if(draftChannel)drafts.set(draftChannel,msg.value);
   draftChannel=next||null;
   msg.value=draftChannel?(drafts.get(draftChannel)||''):'';
  }
  function select(c){
   if(c===tracker.selected)return;
   tracker.select(c);setQuickOpen(false);render(true);
  }
  function renderTabs(){
   const key=JSON.stringify([tracker.allowed,tracker.selected,tracker.writable,tracker.allowed.map(c=>tracker.count(c))]);
   if(tabsKey===key)return;tabsKey=key;
   $('chatTabs').replaceChildren(...tracker.allowed.map(c=>{
    const b=node('button','chat-tab',labels[c]);b.type='button';b.dataset.channel=c;
    b.setAttribute('aria-pressed',String(c===tracker.selected));
    b.setAttribute('aria-label',labels[c]+' 대화'+(tracker.count(c)?', 읽지 않은 메시지 '+tracker.count(c)+'개':''));
    if(tracker.count(c))b.append(node('small','chat-tab-count',countText(tracker.count(c))));
    b.onclick=()=>select(c);return b;
   }));
  }
  function formatTime(t){if(!Number.isFinite(t))return '';return new Date(t).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});}
  function mention(name){
   if(!canWrite())return;
   const prefix='@'+name+' ';
   const a=msg.selectionStart??msg.value.length,b=msg.selectionEnd??a;
   msg.value=(msg.value.slice(0,a)+prefix+msg.value.slice(b)).slice(0,300);
   msg.focus();msg.setSelectionRange(Math.min(a+prefix.length,msg.value.length),Math.min(a+prefix.length,msg.value.length));
  }
  function messageRow(m){
   const mine=m.senderId===state.me.id,row=node('div','chat-message'+(mine?' chat-mine':''));
   const meta=node('div','chat-message-meta'),name=node('button','chat-sender'+nameClass(m.senderId),m.name+(mine?' (나)':''));
   name.type='button';name.disabled=!canWrite();name.title=m.name+' 닉네임 입력';name.onclick=()=>mention(m.name);
   meta.append(name,node('time','chat-message-time',formatTime(m.sentAt)));
   row.append(meta,node('p','chat-bubble',m.text));return row;
  }
  function renderHistory(force){
   const msgs=tracker.messages.filter(m=>m.channel===tracker.selected),key=tracker.selected+':'+tracker.writable+':'+mafiaNames().join(',')+':'+msgs.map(m=>m.id).join(',');
   if(key!==historyKey){
    const near=atBottom(),old=history.scrollTop,items=[];let day;
    for(const m of msgs){
     if(m.day!==day){day=m.day;if(Number.isInteger(day))items.push(node('div','chat-day',day?day+'일 차':'대기실'));}
     items.push(messageRow(m));
    }
    if(!items.length)items.push(node('p','chat-empty','아직 대화가 없습니다.'));
    history.replaceChildren(...items);historyKey=key;
    if(force||near)history.scrollTop=history.scrollHeight;else history.scrollTop=old;
   }
   if(force)history.scrollTop=history.scrollHeight;
   if(opened&&atBottom())tracker.read(tracker.selected);
  }
  function renderPreview(){
   const c=tracker.writable,items=c?tracker.messages.filter(m=>m.channel===c&&(m.day===undefined||m.day===state?.day)).slice(-2):[];
   preview.hidden=opened||!items.length;
   if(preview.hidden)return;
   const key=c+':'+mafiaNames().join(',')+':'+items.map(m=>m.id).join(',');
   if(key===previewKey)return;previewKey=key;
   $('chatPreviewChannel').textContent=labels[c]+' 대화';
   preview.dataset.channel=c;
   $('chatPreviewLines').replaceChildren(...items.map(m=>{const line=node('span','chat-preview-line');line.append(node('strong',nameClass(m.senderId).trim(),m.name+' '),node('span','',m.text));return line;}));
  }
  function renderBadges(){
   const unread=tracker.count(),badge=$('chatUnread'),jump=$('chatLatest');
   badge.hidden=!unread;badge.textContent=countText(unread);
   const n=tracker.count(tracker.selected);
   jump.hidden=!opened||atBottom();jump.textContent=n?'↓ 새 메시지 '+countText(n)+'개':'↓ 최신 메시지';
   const dock=document.querySelector('#mobileDock [data-tab="chat"]');dock.setAttribute('aria-label',unread?'대화, 읽지 않은 메시지 '+unread+'개':'대화');
   renderTabs();
  }
  function renderComposer(){
   const active=tracker.writable,c=tracker.selected,write=canWrite();
   game.dataset.chatWriting=String(write);quickToggle.hidden=!write;if(!write)setQuickOpen(false);
   $('chatChannel').textContent=active?labels[active]+' 채팅 가능':'현재 채팅 불가';
   $('chatChannel').dataset.channel=active||'closed';$('chatCurrent').hidden=!active||active===c;
   msg.disabled=!write;sendButton.disabled=!write||sending;
   msg.placeholder=write?labels[c]+' 메시지 입력':active?'현재 대화 탭에서 입력하세요':'현재 입력할 수 없습니다';
   const key=write?c:'closed';
   if(quickKey!==key){quickKey=key;$('quickChat').replaceChildren(...(write?(phrases[c]||[]).map(t=>{const b=node('button','quick-chat-button',t);b.type='button';b.title='빠른 전송: '+t;b.onclick=()=>{setQuickOpen(false);send(t,false);};return b;}):[]));$('quickChat').hidden=!write;}
   for(const b of $('quickChat').querySelectorAll('button'))b.disabled=sending||!write;
  }
  function render(force=false){if(!state)return;renderHistory(force);renderComposer();renderPreview();renderBadges();}
  function update(next){
   const before=tracker.selected,result=tracker.ingest(next);state=next;
   if(result.fresh){drafts.clear();draftChannel=null;msg.value='';historyKey=tabsKey=quickKey=previewKey='';}
   if(result.channelChanged){switchDraft(result.writable);setQuickOpen(false);}
   render(result.fresh||before!==tracker.selected);
  }
  function onPanel(tab){
   const next=tab==='chat';if(opened===next){render();return;}opened=next;
   if(!opened){setQuickOpen(false);if(document.activeElement===msg)msg.blur();syncKeyboard();render();return;}
   render(true);
   requestAnimationFrame(()=>{if(opened){history.scrollTop=history.scrollHeight;tracker.read(tracker.selected);renderBadges();}});
  }
  async function send(value,typed){
   const c=tracker.writable,t=value.trim();
   if(!canWrite()||sending||!t)return;
   sending=true;renderComposer();
   try{
    if(await action('chat',{message:t,channel:c})&&typed){
     if(draftChannel===c&&msg.value===value)msg.value='';
     if(drafts.get(c)===value)drafts.delete(c);
    }
   }finally{sending=false;renderComposer();}
  }
  form.onsubmit=e=>{e.preventDefault();if(!composing)send(msg.value,true);};
  preview.onclick=()=>openPanel('chat');
  $('chatCurrent').onclick=()=>{if(tracker.writable)select(tracker.writable)};
  $('chatLatest').onclick=()=>{history.scrollTop=history.scrollHeight;tracker.read(tracker.selected);renderBadges()};
  history.addEventListener('scroll',()=>{if(opened&&atBottom())tracker.read(tracker.selected);renderBadges()});
  return {reset,update,onPanel};
 }
 const api={createTracker,create};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaChat=api;
})(typeof window!=='undefined'?window:null);
