'use strict';
const $=id=>document.getElementById(id);let roles={},session=null,s=null,selection=null,phaseKey='',settingsKey='',busy=false,polling=false,toastTimer,serverOffset=0,lastInbox=0,roleSeen=false,rollSeen=null,actionEpoch=0,world=null,judgmentKey='',rollTimer=null,rollCloseTimer=null,rollAnimating=false,contactSeen=new Set(),activeContact=null,newspaperSeen=null,activeNewspaperKey=null,investigationSeen=new Set(),activeInvestigationKey=null,extraNoticeSeen=new Set(),activeMorningKey=null,activeEffectKey=null,activeResultKey=null,activeThreatKey=null;
let duelCurrent=null,duelDismissed=null,duelPollTimer=null,duelPolling=null,duelSubmitting=false,roomSettingsKey='';
let abilityTimer=null,lifeTimer=null,lifeUntil=0,abilityUntil=0;const effects=window.MafiaEffects;
let replayIndex=0,voteAnnouncementKey=null,voteAnnouncementTimer=null,phaseTimer=null,mayorAnnouncementTimer=null,clockKey='',clockSpan=1,actionsKey='',initializing=false,initialized=false,retryTimer=null,retryCount=0;const logCache=new WeakMap(),presentation=window.MafiaPresentation,countdown=presentation.createCountdown();let chatUI=null,memoUI=null,emoteUI=null;
try{const saved=sessionStorage.getItem('mafia-contact-seen');if(saved){if(saved.startsWith('[')){for(const key of JSON.parse(saved))contactSeen.add(key)}else contactSeen.add(saved)}}catch{}
try{newspaperSeen=sessionStorage.getItem('mafia-newspaper-seen')}catch{}
try{for(const key of JSON.parse(sessionStorage.getItem('mafia-investigation-seen')||'[]'))investigationSeen.add(key)}catch{}
try{for(const key of JSON.parse(sessionStorage.getItem('mafia-extra-notices-seen')||'[]'))extraNoticeSeen.add(key)}catch{}
const mobileLayout=window.matchMedia('(orientation: landscape) and (max-height: 620px)');
function mobilePanel(tab){$('game').dataset.mobileTab=tab;$('drawerTitle').textContent=({action:s?.phase==='lobby'?'방 설정':'행동',chat:'대화',records:'기록'})[tab]||'광장';for(const b of $('mobileDock').querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));chatUI?.onPanel(tab);}
for(const b of $('mobileDock').querySelectorAll('[data-tab]'))b.onclick=()=>{mobilePanel($('game').dataset.mobileTab===b.dataset.tab?'world':b.dataset.tab);window.MafiaSound?.play('click')};
$('closeDrawer').onclick=()=>mobilePanel('world');
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))mobilePanel('world')});
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
// Only render a role emblem when its role is already known to this viewer.
function setRoleIcon(node,role){const valid=Object.hasOwn(effects.roles,role);node.classList.toggle('role-icon',valid);if(valid){node.dataset.roleIcon=role;node.textContent='';}else{delete node.dataset.roleIcon;node.textContent='◆';}node.setAttribute('aria-hidden','true');return node}
function roleIcon(role,cls=''){return setRoleIcon(el('span',undefined,cls),role)}
function roleLabel(role,text){const node=el('span',undefined,'role-label');node.append(roleIcon(role,'role-icon-mini'),el('span',text??roles[role]?.name??'알 수 없음'));return node}
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500)}
async function request(url,data){const headers={};if(session){headers['X-Room']=session.code;headers.Authorization=`Bearer ${session.token}`}if(data)headers['Content-Type']='application/json';const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{const r=await fetch(url,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,cache:'no-store',signal:controller.signal});let out;try{out=await r.json()}catch{throw Error('서버가 준비되는 중입니다. 잠시 후 다시 시도해 주세요.')}if(!r.ok)throw Error(out.error||'연결 오류');return out}catch(e){if(e.name==='AbortError')throw Error('서버 연결 시간이 초과되었습니다.');throw e}finally{clearTimeout(timer)}}
async function action(action,more={}){if(busy||!initialized)return;busy=true;actionEpoch++;const cue=effects.abilityCue(s,action,more);try{let out=await request('/api/action',{action,...more});if(out.token){session={code:out.code,token:out.token};sessionStorage.setItem('mafia-session',JSON.stringify(session));history.replaceState(null,'',`/?room=${out.code}`);lastInbox=0}if(out.state){if(action==='practiceRestart'||action==='reset'){chatUI?.reset();clearCinematics();world?.update(null);s=null;}if(action==='practiceRestart'||(action==='reset'&&out.state.practice)){roleSeen=false;rollSeen=null;clearRollTimers();judgmentKey='';phaseKey='';selection=null;}const animate=cue&&out.state.code===cue.code&&out.state.day===cue.day&&['night','nightResult'].includes(out.state.phase);if(animate)abilityUntil=Date.now()+2050;render(out.state);if(animate)playAbility(cue)}setConnection(true);return true}catch(e){toast(e.message);return false}finally{busy=false}}
function closeSession(){clearDuel();memoUI?.reset();emoteUI?.reset();if($('appearanceDialog').open)$('appearanceDialog').close();clearCinematics();chatUI?.reset();actionsKey='';clearTimeout(phaseTimer);clearTimeout(mayorAnnouncementTimer);$('phaseAnnouncement').hidden=true;$('mayorAnnouncement').hidden=true;countdown.reset();window.MafiaSound?.phase('lobby',false);session=null;s=null;selection=null;mobilePanel('world');phaseKey='';settingsKey='';lastInbox=0;roleSeen=false;rollSeen=null;clearRollTimers();judgmentKey='';$('judgmentOverlay').hidden=true;if($('rollDialog').open)$('rollDialog').close();$('myRoleBtn').hidden=true;if($('roleDialog').open)$('roleDialog').close();if($('contactDialog').open)$('contactDialog').close();activeContact=null;if($('newspaperDialog').open)$('newspaperDialog').close();activeNewspaperKey=null;if($('investigationDialog').open)$('investigationDialog').close();activeInvestigationKey=null;clearExtraDialogs();world?.update(null);sessionStorage.removeItem('mafia-session');history.replaceState(null,'','/');$('entry').hidden=false;$('game').hidden=true}
async function refresh(){if(!session||busy||polling)return;polling=true;const current=session,epoch=actionEpoch;try{const out=await request('/api/state');if(session===current&&epoch===actionEpoch&&!busy){setConnection(true);render(out)}}catch(e){if(session===current&&e.message.includes('만료')){closeSession();toast(e.message)}else if(session===current)setConnection(false)}finally{polling=false}}
function logList(node,items,fmt=x=>el('div',x)){const key=JSON.stringify(items);if(logCache.get(node)===key)return;logCache.set(node,key);const atBottom=node.scrollHeight-node.scrollTop-node.clientHeight<45;const old=node.scrollTop;node.replaceChildren(...items.map(fmt));node.scrollTop=atBottom?node.scrollHeight:old}
function render(ns){if(!session)return;const old=s;s=ns;if(s.phase!=='lobby'&&$('appearanceDialog').open)$('appearanceDialog').close();serverOffset=s.serverTime-Date.now();$('entry').hidden=true;$('game').hidden=false;$('roomCode').textContent=s.code;$('practiceMeta').hidden=!s.practice;$('onlineMeta').hidden=!!s.practice;$('practiceRestartBtn').hidden=!s.practice||s.phase==='ended';const key=`${s.day}:${s.phase}:${s.me.id}`;if(key!==phaseKey){phaseKey=key;selection=null;mobilePanel(old&&old.code===s.code&&$('game').dataset.mobileTab==='chat'?'chat':s.phase==='lobby'&&s.me.id===s.host?'action':'world');announcePhase(s,old)}if(s.me.canJudge&&!old?.me.canJudge)mobilePanel('action');if(s.me.submitted&&!old?.me.submitted){selection=null;mobilePanel('world')}const phaseNames={lobby:'대기실',day:'낮 · 토론',vote:'낮 · 투표',voteResult:'투표 결과',judgment:'심판대',night:'밤 · 능력 판정',nightResult:'밤 · 아침 대기',ended:'게임 종료'};$('phaseText').textContent=(s.day?`${s.day}일 차 · `:'')+phaseNames[s.phase];$('worldPhase').textContent=phaseNames[s.phase];syncPrompt();world?.update(s);world?.select(selection);playPublicLife(effects.lifeChanges(old,s));$('clock').hidden=!s.deadline;updateClock();const living=s.players.filter(p=>p.alive).length;$('playerCount').textContent=s.phase==='lobby'?`${s.players.length}/11명`:`생존 ${living}/${s.players.length}`;$('mobileCount').textContent=$('playerCount').textContent;$('players').replaceChildren(...s.players.map(p=>{const c=el('div',undefined,'player'+(!p.alive?' dead':'')+(p.id===s.me.id?' me':''));const av=el('div',p.name.slice(0,1),'avatar');av.dataset.color=p.appearance?.color||'';c.append(av);const d=el('div');d.append(el('div',p.name+(p.id===s.me.id?' (나)':''),'name'+(effects.isKnownMafia(s,p.id)?' mafia-ally-name':'')),el('div',[p.id===s.host?'방장':null,p.bot?'AI':null,s.phase==='lobby'?(p.ready?'준비 완료':'준비 중'):null,p.role?roles[p.role]?.name:null,p.alive?'생존':'사망',!p.online?'연결 끊김':null].filter(Boolean).join(' · '),'hint'));c.append(d);return c}));$('mobileRoster').replaceChildren(...Array.from($('players').children,p=>p.cloneNode(true)));const isHost=s.me.id===s.host,inLobby=s.phase==='lobby';$('lobbyReady').hidden=!inLobby;$('hostPanel').hidden=!inLobby;$('actionNavLabel').textContent=inLobby?'방 설정':'행동';if($('game').dataset.mobileTab==='action')$('drawerTitle').textContent=inLobby?'방 설정':'행동';$('settingsForm').hidden=!isHost;$('start').hidden=!isHost;$('roomSettingsView').hidden=isHost;if(inLobby){renderReady();if(isHost){roomSettingsKey='';renderSettings()}else{settingsKey='';renderRoomSettings()}}else{settingsKey='';roomSettingsKey='';}$('personal').hidden=!s.me.role;$('myRoleBtn').hidden=!s.me.role;if(!s.me.role){roleSeen=false;rollSeen=null;clearRollTimers();judgmentKey='';$('judgmentOverlay').hidden=true;if($('rollDialog').open)$('rollDialog').close();if($('roleDialog').open)$('roleDialog').close();if($('contactDialog').open)$('contactDialog').close();activeContact=null;if($('newspaperDialog').open)$('newspaperDialog').close();activeNewspaperKey=null;if($('investigationDialog').open)$('investigationDialog').close();activeInvestigationKey=null;clearExtraDialogs();}if(s.me.role){$('roleName').replaceChildren(roleLabel(s.me.role));$('roleDesc').textContent=roles[s.me.role]?.desc;$('team').textContent=s.me.team;$('myDetail').textContent=[s.me.role==='hacker'?(s.me.contacted?(s.me.alive?'접선 완료 · 팀 인원 포함':'접선 완료 · 사망 (인원 미포함)'):'미접선 · 팀 인원 미포함'):null,s.me.role==='zombie'?(s.me.turned?'접선 완료':'잠복 중 · 공격 불가 · 팀 인원 미포함'):null,s.me.used?'일회성 능력 사용 완료':null,s.me.nextChance===30?'해킹당함 · 이번 밤 30%':null,s.me.voteBlocked?'협박당함 · 오늘 투표 불가':null].filter(Boolean).join(' / ');$('allies').replaceChildren(...s.me.allies.map(a=>{const line=el('p');line.append('접선 동료: ',el('span',a.name,'mafia-ally-name'),` (${roles[a.role]?.name})`);return line}));$('prob').textContent=`${s.me.chance}%`;$('probBar').style.width=`${s.me.chance}%`;logList($('inbox'),s.me.inbox.length?s.me.inbox:['아직 능력 결과가 없습니다.']);lastInbox=s.me.inbox.length;showRoleInfo();if(!roleSeen){roleSeen=true;if($('practiceDialog').open)$('practiceDialog').close();if($('help').open)$('help').close();$('roleDialog').showModal()}}
const banner=$('banner');banner.hidden=s.phase!=='ended'&&s.me.nextChance!==30&&!s.me.voteBlocked;banner.textContent=s.phase==='ended'?`${s.winner} 팀 승리!`:[s.me.voteBlocked?'협박당했습니다. 오늘 투표권이 박탈되었습니다.':null,s.me.nextChance===30?'해킹당했습니다. 이번 밤 능력 성공률이 30%로 감소합니다.':null].filter(Boolean).join(' · ');
$('progress').hidden=!(s.phase==='vote'&&s.progress);$('progress').textContent=s.phase==='vote'&&s.progress?`${s.progress.done}/${s.progress.total}명 제출`:'';renderActions();syncHUD();showVoteResult();showJudgment();syncDuel(s.me.duel);showRoll();showPendingNotices();logList($('log'),s.log);chatUI?.update(s);memoUI?.update(s);emoteUI?.update(s);}
function renderRoomSettings(){
 const key=JSON.stringify([s.roles,s.settings,s.players.length,s.host]);
 if(roomSettingsKey===key)return;roomSettingsKey=key;
 $('selectionCount').textContent=`후보 ${s.roles.length}개 · 참가 ${s.players.length}명`;
 $('roomRolePool').replaceChildren(...s.roles.map(id=>roleLabel(id)));
 $('roomRoleHint').textContent=s.roles.length>s.players.length?'마피아를 포함해 참가 인원만큼 무작위 배정됩니다.':s.roles.length<s.players.length?'방장이 직업 후보를 추가해야 게임을 시작할 수 있습니다.':'선택된 직업을 무작위로 배정합니다.';
 $('roomTimeSettings').replaceChildren(...[['day','토론'],['vote','투표'],['night','밤'],['judgment','심판']].map(([id,label])=>{
  const box=el('div',undefined,'room-time-item');box.append(el('span',label),el('strong',s.settings[id]+'초'));return box;
 }));
}
function renderSettings(){const k=s.roles.join(',')+':'+JSON.stringify(s.settings);if(settingsKey===k){countChoices();return;}settingsKey=k;$('roleChoices').replaceChildren(...Object.entries(roles).map(([id,r])=>{let l=el('label',undefined,'choice'),i=el('input');i.type='checkbox';i.value=id;i.checked=s.roles.includes(id);i.disabled=id==='mafia';i.addEventListener('change',countChoices);l.append(i,roleIcon(id,'role-choice-icon'),el('span',r.name));return l}));Object.entries(s.settings).forEach(([k,v])=>$('settingsForm').elements[k].value=v);countChoices();}
function countChoices(){const n=$('roleChoices').querySelectorAll(':checked').length;$('selectionCount').textContent=`후보 ${n}개 · 참가 ${s.players.length}명`;$('start').disabled=s.players.length<4||n<s.players.length;$('poolHint').textContent=n<s.players.length?`직업 후보를 ${s.players.length-n}개 더 선택하세요.`:n>s.players.length?`마피아 포함 ${s.players.length}개 직업을 무작위로 뽑습니다.`:'선택한 직업을 무작위로 배정합니다.';}
function saveSettings(){const chosen=[...$('roleChoices').querySelectorAll(':checked')].map(i=>i.value);if(chosen.length<s.players.length){toast('참가자 수 이상으로 직업 후보를 선택하세요.');return false}const vals=Object.fromEntries(['day','vote','night','judgment'].map(k=>[k,Number($('settingsForm').elements[k].value)]));return action('settings',{roles:chosen,settings:vals})}
function renderActions(){const sig=JSON.stringify([s.phase,s.me.id,s.me.role,s.me.alive,s.me.canRoll,s.me.canNight,s.me.canVote,s.me.voteBlocked,s.me.canJudge,s.me.submitted,s.me.chance,s.me.nightRoll,s.me.targets,s.judgment,s.host,s.winner,s.me.team,effects.knownMafiaIds(s),selection,s.players.map(p=>[p.id,p.name,p.alive])]);if(actionsKey===sig)return;actionsKey=sig;const box=$('actionArea');box.replaceChildren();const b=(label,fn,cls='')=>{let e=el('button',label,cls);e.type='button';e.onclick=fn;return e};const hint=t=>box.append(el('p',t,'hint'));$('actionTitle').textContent='행동';if(s.phase==='lobby'){hint(s.me.id===s.host?'직업과 시간을 설정하고 시작하세요.':'방장이 게임을 시작할 때까지 기다려 주세요.');return}
if(s.phase==='ended'){const win=s.me.team===s.winner;box.append(el('div',win?'당신의 진영이 승리했습니다.':'당신의 진영이 패배했습니다.',`result ${win?'good':'danger'}`));box.append(b('게임 결과 다시 보기',()=>showGameResult(true),'ghost full'));if(s.replay?.length)box.append(b('리플레이 보기',()=>showReplay(),'ghost full'));if(s.host===s.me.id)box.append(b(s.practice?'같은 설정으로 다시 연습':'대기실로 돌아가기',()=>action('reset'),'primary'));if(s.practice)box.append(b('직업·인원 변경',async()=>{if(await action('leave')){closeSession();openPractice()}},'ghost full'));return}
if(s.phase==='day'){if(s.me.voteBlocked)hint('협박당하여 오늘 투표할 수 없습니다. 토론은 가능합니다.');hint(s.me.alive?'대화로 범인을 찾아보세요. 토론 시간이 끝나면 자동으로 투표가 시작됩니다. 시계 옆 시간 조정은 생존자마다 하루 한 번 가능합니다.':'사망자는 사망자 채팅을 이용할 수 있습니다.');if(s.practice&&s.host===s.me.id)box.append(b('연습: 바로 투표 시작',()=>action('beginVote'),'primary'));return}
if(s.phase==='voteResult'){$('actionTitle').textContent='투표 결과';hint('투표 결과 발표 후 자동으로 다음 단계로 이동합니다.');return}
if(s.phase==='judgment'){
 const j=s.judgment,p=s.players.find(t=>t.id===j.target);$('actionTitle').textContent='50% 심판';
 const result=el('div',undefined,'result'),pending=['initial','mayor','reroll'].includes(j.stage);
 const label=j.stage==='final'?'최종 심판':j.stage==='reroll'?'재판정':j.stage==='mayor'?'이장 능력 판정':'최초 심판';
 result.append(el('div',`${p.name}님 ${label}`),el('strong',pending?'판정 중…':j.death?'사망':'생존',pending?'':j.death?'danger':'good'));box.append(result);
 if(j.stage!=='initial'&&j.stage!=='decision')hint(`최초 결과: ${j.initialDeath?'사망':'생존'}${j.stage==='final'&&j.rerolled?' · 재판정 결과 확정':''}`);
 if(s.me.canJudge){hint('50% 확률로 재판정 기회를 얻습니다. 성공하면 생사 동전을 즉시 다시 던집니다. 심판당 1회.');const row=el('div',undefined,'action-buttons');row.append(b('재판정 (50%)',()=>action('mayor',{use:true}),'primary'),b('그대로 확정',()=>action('mayor',{use:false})));box.append(row)}
 else if(j.stage==='final')hint('최종 결과가 표시된 뒤 다음 단계로 이동합니다.');
 else if(j.stage==='mayor')hint('마을 이장의 능력 동전을 던지는 중입니다.');
 else if(j.stage==='decision')hint('마을 이장의 결정을 기다리는 중입니다.');
 else hint('동전이 착지하면 결과를 공개합니다.');
 return;
}
if(s.phase==='nightResult'){const r=s.me.nightRoll;if(r)box.append(el('div',`능력 판정 ${r.success?'성공':'실패'} · ${r.chance}%`,`result ${r.success?'good':'danger'}`));hint('밤 능력 처리가 완료되었습니다. 공개 사망·부활 결과는 아침에 동시에 발표됩니다.');return}
if(s.phase==='night'){
 $('actionTitle').textContent='밤 능력 판정';
 const r=s.me.nightRoll;
 if(r)box.append(el('div',`판정 ${r.success?'성공':'실패'} · ${r.chance}%`,`result roll-status ${r.success?'good':'danger'}`));
 if(s.me.canRoll){hint('판정에 성공하면 능력 대상을 선택할 수 있습니다. 이번 밤에는 한 번만 판정할 수 있습니다.');if(s.me.role==='cleric')hint('판정을 돌리면 게임당 1회 기회를 소모합니다.');if(s.me.role==='reporter')hint('실패하면 다음 날 밤 재도전할 수 있습니다. 취재 완료 시 1회 기회를 소모합니다.');box.append(b(`판정 돌리기 (${s.me.chance}%)`,()=>action('rollNight'),'primary full roll-button'),b('이번 밤 건너뛰기',()=>action('night',{target:null}),'ghost full'));return}
 if(r&&!r.success){hint(s.me.role==='reporter'?'취재 판정에 실패했습니다. 다음 날 밤 다시 도전할 수 있습니다.':'판정에 실패했습니다. 이번 밤에는 능력을 사용할 수 없습니다.');return}
}
if(s.me.submitted){hint('제출 완료! 다른 플레이어의 행동을 기다리는 중입니다.');return}
const isNight=s.phase==='night';if(s.phase==='vote'&&s.me.voteBlocked){box.append(el('div','협박당하여 오늘 투표할 수 없습니다.','result danger'));hint('다른 플레이어의 투표가 끝날 때까지 기다려 주세요.');return}if(!(isNight?s.me.canNight:s.me.canVote)){hint(!s.me.alive?'사망한 상태입니다.':isNight?'이번 밤 사용할 수 있는 능력이 없거나 선택 가능한 대상이 없습니다.':'현재 투표할 수 없습니다.');return}
$('actionTitle').textContent=isNight?'능력 대상 선택':'투표 대상 선택';hint(isNight?`판정 성공! 대상을 선택하고 확정하세요. 제출 후 변경할 수 없습니다.`:'최다 득표자는 50% 심판대에 오릅니다.');const targetGrid=el('div',undefined,'targets');for(const p of s.players.filter(p=>s.me.targets.includes(p.id))){const btn=b(p.name+(p.id===s.me.id?' (나)':'')+(p.alive?'':' (사망)'),()=>{selectTarget(p.id)},'target'+(effects.isKnownMafia(s,p.id)?' mafia-ally-name':'')+(selection===p.id?' selected':''));targetGrid.append(btn)}box.append(targetGrid);const row=el('div',undefined,'action-buttons');const confirm=b(isNight?'능력 사용':'투표 확정',()=>action(isNight?'night':'vote',{target:selection}),'primary');confirm.disabled=!selection||!s.me.targets.includes(selection);if(selection&&s.me.targets.includes(selection))confirm.textContent=(isNight?'능력 사용: ':'투표: ')+s.players.find(p=>p.id===selection)?.name;row.append(confirm,b(isNight?'능력 건너뛰기':'기권',()=>action(isNight?'night':'vote',{target:null})));box.append(row)}
function showVoteResult(){
 const box=$('voteAnnouncement'),r=s?.phase==='voteResult'?s.voteReport:null;
 if(!r){clearTimeout(voteAnnouncementTimer);box.hidden=true;voteAnnouncementKey=null;return;}
 if(voteAnnouncementKey===r.id)return;
 voteAnnouncementKey=r.id;
 const message=presentation.voteNotice(r);
 if(!message)return;
 $('voteAnnouncementText').textContent=message;
 box.hidden=false;clearTimeout(voteAnnouncementTimer);
 voteAnnouncementTimer=setTimeout(()=>box.hidden=true,Math.max(0,s.deadline-s.serverTime));
 window.MafiaSound?.play('notice');
}
function showJudgment(){
 const j=s?.phase==='judgment'?s.judgment:null,overlay=$('judgmentOverlay');
 if(!j){overlay.hidden=true;judgmentKey='';clearTimeout(mayorAnnouncementTimer);$('mayorAnnouncement').hidden=true;return}
 overlay.hidden=false;overlay.dataset.stage=j.stage;const key=j.id+':'+j.stage;if(judgmentKey===key)return;judgmentKey=key;showMayorAnnouncement(j);
 const p=s.players.find(t=>t.id===j.target),spinning=j.stage==='initial'||j.stage==='reroll',death=j.stage==='mayor'?j.initialDeath:j.death;
 const area=$('judgmentCoinArea');area.className='public-coin-area';void area.offsetWidth;
 area.classList.add(spinning?'tossing':death?'land-back':'land-front');if(spinning)window.MafiaSound?.play(j.stage==='reroll'?'reroll':'toss');else if(j.stage==='mayor')window.MafiaSound?.play('mayor');else if(j.stage==='final')window.MafiaSound?.play(death?'verdictDead':'verdictAlive');
 $('judgmentHeading').textContent=j.stage==='initial'?'최초 심판 · 50%':j.stage==='reroll'?'재판정 · 50%':j.stage==='mayor'?'마을 이장의 재판정':j.stage==='final'?'최종 심판':'최초 심판 결과';
 const out=$('judgmentOutcome');out.textContent=spinning?'동전 던지는 중…':j.stage==='mayor'?'능력 판정 중…':death?'뒷면 · 사망':'앞면 · 생존';
 out.className=spinning||j.stage==='mayor'?'':death?'danger':'good';
 $('judgmentDetail').textContent=p.name+(j.stage==='reroll'||j.stage==='mayor'||j.rerolled?' · 최초 '+(j.initialDeath?'사망':'생존'):'');
}
function showMayorAnnouncement(j){
 const box=$('mayorAnnouncement');clearTimeout(mayorAnnouncementTimer);box.hidden=true;
 const n=presentation.mayorNotice(j);if(!n)return;
 $('mayorAnnouncementTitle').textContent=n.title;$('mayorAnnouncementDetail').textContent=n.detail;box.dataset.theme=n.theme;
 box.hidden=false;mayorAnnouncementTimer=setTimeout(()=>box.hidden=true,j.stage==='mayor'?2450:1900);
}
const duelStageOrder={intro:0,wait:1,signal:2,result:3};
function clearDuel(){
 clearTimeout(duelPollTimer);duelPollTimer=null;duelPolling=null;duelCurrent=null;duelDismissed=null;duelSubmitting=false;
 if($('duelDialog').open)$('duelDialog').close();
}
function queueDuelPoll(delay=120){
 if(!duelCurrent||duelCurrent.stage==='result'||duelPolling||duelPollTimer)return;
 const marker={id:duelCurrent.id,session};
 duelPollTimer=setTimeout(async()=>{
  duelPollTimer=null;if(!session||session!==marker.session||duelCurrent?.id!==marker.id)return;
  duelPolling=marker;
  try{
   const data=await request('/api/duel');
   if(session===marker.session&&duelCurrent?.id===marker.id&&data.duel?.id===marker.id)syncDuel(data.duel);
  }catch{}finally{
   if(duelPolling===marker){duelPolling=null;if(duelCurrent?.id===marker.id)queueDuelPoll()}
  }
 },delay);
}
function syncDuel(view){
 if(!view){if(duelCurrent)clearDuel();return;}
 if(duelCurrent?.id===view.id&&duelStageOrder[view.stage]<duelStageOrder[duelCurrent.stage])return;
 const fresh=duelCurrent?.id!==view.id,changed=fresh||duelCurrent.stage!==view.stage;
 if(fresh){clearDuel();duelSubmitting=false;}
 duelCurrent=view;
 if(duelDismissed===view.id)return;
 const d=$('duelDialog'),stage=view.stage,done=stage==='result';
 if(!d.open){
  // A duel is time-sensitive. Leave older informational popups unacknowledged
  // so they can be shown later; private night-roll animation must not obstruct it.
  clearRollTimers();if(s?.me.rollResult)rollSeen=s.me.rollResult.id;
  for(const dialog of document.querySelectorAll('dialog[open]'))if(dialog!==d)dialog.close();
  $('duelMyName').textContent=s.players.find(p=>p.id===s.me.id)?.name||'나';
  $('duelMyRole').textContent=roles[s.me.role]?.name||'';
  setRoleIcon($('duelMyIcon'),s.me.role);
  $('duelOpponentName').textContent=view.opponentName;
  $('duelOpponentRole').textContent=roles[view.opponentRole]?.name||'';
  setRoleIcon($('duelOpponentIcon'),view.opponentRole);
  $('duelChance').textContent='자경단 결투 발동 · '+view.chance+'%';
  d.showModal();$('duelTitle').focus({preventScroll:true});
  window.MafiaSound?.play('abilityVigilante');
 }
 d.dataset.stage=stage;
 $('duelTitle').textContent=done?(view.won?'결투 승리':'결투 패배'):'비공개 결투';
 $('duelMessage').textContent=done?(view.reason==='early'?(view.won?'상대가 신호 전에 눌렀습니다.':'신호 전에 눌러 실격되었습니다.'):view.reason==='timeout'?'제한 시간 종료 · 공격자 승리':view.won?'먼저 반응했습니다.':'상대가 먼저 반응했습니다.')+(view.won&&s.me.role==='vigilante'?' · 밤 결과는 아침에 공개됩니다.':''):stage==='intro'?'신호가 나타나면 버튼을 누르세요.':stage==='wait'?'아직 누르지 마세요. 선입력은 실격입니다.':'지금 누르세요!';
 $('duelFire').hidden=done;
 $('duelFire').disabled=stage==='intro'||duelSubmitting||done;
 $('duelFire').textContent=duelSubmitting?'판정 중…':stage==='intro'?'준비 중':stage==='wait'?'대기…':'발사!';
 $('duelOkay').hidden=!done;
 if(changed&&stage==='signal')window.MafiaSound?.play('notice');
 if(changed&&done)window.MafiaSound?.play(view.won?'success':'fail');
 if(done){clearTimeout(duelPollTimer);duelPollTimer=null;}else queueDuelPoll(0);
}
async function fireDuel(){
 const v=duelCurrent;if(!v||duelSubmitting||busy||!['wait','signal'].includes(v.stage))return;
 duelSubmitting=true;syncDuel(v);
 const ok=await action('duelFire',{duelId:v.id,cueToken:v.stage==='signal'?v.cueToken:null});
 if(!ok&&duelCurrent?.id===v.id){duelSubmitting=false;syncDuel(duelCurrent);}
}
$('duelFire').onclick=fireDuel;
$('duelOkay').onclick=()=>{if(duelCurrent?.stage==='result'){duelDismissed=duelCurrent.id;$('duelDialog').close();showPendingNotices()}};
$('duelDialog').addEventListener('cancel',e=>{e.preventDefault();if(duelCurrent?.stage==='result')$('duelOkay').click();});
$('duelDialog').addEventListener('keydown',e=>{if(e.code==='Space'&&duelCurrent?.stage!=='result'){e.preventDefault();if(!e.repeat)fireDuel();}});
function clearRollTimers(){clearTimeout(rollTimer);clearTimeout(rollCloseTimer);rollAnimating=false;}
function showRoll(){
 const r=s?.me.rollResult,d=$('rollDialog');if(!r||r.id===rollSeen||r.day!==s.day||$('roleDialog').open||$('contactDialog').open||$('newspaperDialog').open||$('investigationDialog').open||extraDialogOpen())return;rollSeen=r.id;clearRollTimers();rollAnimating=true;window.MafiaSound?.play('toss');
 $('rollCard').className='roll-card';$('rollHeading').textContent=r.kind==='mayor'?'이장 재판정 능력':'밤 능력 판정';$('rollChance').textContent=`성공 확률 ${r.chance}%`;
 const area=$('rollCoinArea');area.className='private-coin-area';void area.offsetWidth;area.classList.add(r.success?'toss-front':'toss-back');
 $('rollOutcome').textContent='동전 던지는 중…';$('rollMessage').textContent='앞면은 성공, 뒷면은 실패';$('rollOkay').textContent='판정 중';$('rollOkay').disabled=true;
 if($('help').open)$('help').close();if(!d.open)d.showModal();
 rollTimer=setTimeout(()=>{
  if(rollSeen!==r.id||!d.open)return;rollAnimating=false;window.MafiaSound?.play(r.success?'success':'fail');
  $('rollCard').className=`roll-card ${r.success?'roll-win':'roll-loss'}`;$('rollOutcome').textContent=r.success?'앞면 · 성공!':'뒷면 · 실패';
  $('rollMessage').textContent=r.kind==='mayor'?(r.success?'재판정 성공! 심판대의 동전을 다시 던집니다.':'최초 심판 결과가 유지됩니다.'):(r.success?(s?.me.canNight?'능력 사용이 가능합니다. 대상을 선택하세요.':'판정 성공! 이번 밤 행동은 종료되었습니다.'):(s?.me.role==='reporter'?'취재 실패. 다음 날 밤 다시 도전할 수 있습니다.':'이번 밤에는 능력을 사용할 수 없습니다.'));
  $('rollOkay').textContent=r.kind==='mayor'?'심판 보기':r.success&&s?.me.canNight?'대상 선택':'확인';$('rollOkay').disabled=false;
  if(r.kind==='mayor')rollCloseTimer=setTimeout(()=>{if(d.open&&rollSeen===r.id)d.close()},850);
 },1550);
}
// The server sends this notice only to the two contacted players.
function showContact(){
 const d=$('contactDialog');
 if(!s?.me.role||d.open||$('roleDialog').open||$('rollDialog').open||$('newspaperDialog').open||$('investigationDialog').open||$('help').open||$('practiceDialog').open||extraDialogOpen())return;
 const notices=s.me.contactNotices||(s.me.contactNotice?[s.me.contactNotice]:[]);
 const n=notices.find(n=>!contactSeen.has(s.me.id+':'+n.id));
 if(!n)return;
 activeContact={key:s.me.id+':'+n.id};
 const zombie=n.kind==='zombie'||n.partnerRole==='zombie';
 $('contactDay').textContent=`${n.day}일 차 밤 · ${zombie?'좀비 부활 및 접선':'마피아 비밀 접선'}`;
 $('contactPartnerRole').replaceChildren(roleLabel(n.partnerRole,roles[n.partnerRole]?.name||'동료'));
 $('contactPartnerName').textContent=n.partnerName;
 $('contactMessage').textContent=zombie?(s.me.role==='zombie'?'마피아의 공격을 받아 부활하고 접선했습니다. 이제 마피아 팀 인원에 포함되며 다음 밤부터 공격할 수 있습니다.':'공격한 좀비가 부활하여 접선했습니다. 이제 마피아 팀 인원에 포함되며 다음 밤부터 함께 공격할 수 있습니다.'):(s.me.role==='hacker'?'마피아와 접선했습니다. 생존 중에는 마피아 팀 인원에 포함되며 접선 후 해킹으로 대상의 직업을 확인할 수 있습니다.':'해커가 당신과 접선했습니다. 생존한 해커는 마피아 팀 인원에 포함되며 비밀 채팅을 함께 사용할 수 있습니다.');
 d.dataset.cinematic=zombie?'zombie':'hacker';d.showModal();window.MafiaSound?.play(zombie?'abilityZombie':'abilityHacker');
}
function acknowledgeContact(){
 if(activeContact){
   contactSeen.add(activeContact.key);activeContact=null;
   try{sessionStorage.setItem('mafia-contact-seen',JSON.stringify([...contactSeen].slice(-100)))}catch{}
 }
 $('contactDialog').close();
 showPendingNotices();
}
$('contactOkay').onclick=acknowledgeContact;
$('contactDialog').addEventListener('cancel',e=>{e.preventDefault();acknowledgeContact();});
// The server publishes the newspaper to all players only at dawn.
function showNewspaper(){
 const n=s?.newspaper,d=$('newspaperDialog');
 if(!n||!s.me.role||s.me.id+':'+n.id===newspaperSeen||d.open||$('roleDialog').open||$('rollDialog').open||$('contactDialog').open||$('investigationDialog').open||$('help').open||$('practiceDialog').open||extraDialogOpen())return;
 activeNewspaperKey=s.me.id+':'+n.id;
 $('newspaperDay').textContent=`${n.day}일 차 · 아침 호`;
 $('newspaperTarget').textContent=n.targetName;
 $('newspaperRole').replaceChildren(roleLabel(n.targetRole));
 d.showModal();window.MafiaSound?.play('news');
}
function acknowledgeNewspaper(){
 if(activeNewspaperKey){newspaperSeen=activeNewspaperKey;activeNewspaperKey=null;try{sessionStorage.setItem('mafia-newspaper-seen',newspaperSeen)}catch{}}
 $('newspaperDialog').close();showPendingNotices();
}
$('newspaperOkay').onclick=acknowledgeNewspaper;
$('newspaperDialog').addEventListener('cancel',e=>{e.preventDefault();acknowledgeNewspaper();});
// Private investigation notices are structured; never infer secrets from public log text.
function showInvestigation(){
 const d=$('investigationDialog');
 if(!s?.me.role||d.open||$('roleDialog').open||$('rollDialog').open||$('contactDialog').open||$('newspaperDialog').open||$('help').open||$('practiceDialog').open||extraDialogOpen())return;
 const n=(s.me.investigationResults||[]).find(n=>!investigationSeen.has(s.me.id+':'+n.id));
 if(!n)return;
 activeInvestigationKey=s.me.id+':'+n.id;
 const police=n.kind==='police',mafia=police&&n.faction==='mafia';
 $('investigationCard').className='investigation-card '+(police?(mafia?'investigation-mafia':'investigation-citizen'):'investigation-medium');
 setRoleIcon($('investigationEmblem'),police?'police':'medium');
 $('investigationDay').textContent=`${n.day}일 차 밤`;
 $('investigationHeading').textContent=police?'조사 성공!':'영매 성공!';
 $('investigationTargetLabel').textContent=police?'조사한 플레이어':'확인한 사망자';
 $('investigationTarget').textContent=n.targetName;
 $('investigationResultLabel').textContent=police?'확인된 진영':'확인된 직업';
 if(police)$('investigationResult').textContent=mafia?'마피아':'시민';else $('investigationResult').replaceChildren(roleLabel(n.targetRole));
 d.dataset.cinematic=police?'police':'medium';d.showModal();window.MafiaSound?.play(police?'abilityPolice':'abilityMedium');
}
function acknowledgeInvestigation(){
 if(activeInvestigationKey){investigationSeen.add(activeInvestigationKey);activeInvestigationKey=null;try{sessionStorage.setItem('mafia-investigation-seen',JSON.stringify([...investigationSeen].slice(-200)))}catch{}}
 $('investigationDialog').close();showPendingNotices();
}
$('investigationOkay').onclick=acknowledgeInvestigation;
$('investigationDialog').addEventListener('cancel',e=>{e.preventDefault();acknowledgeInvestigation();});
function extraDialogOpen(){return ['morningDialog','effectDialog','gameResultDialog','replayDialog','threatDialog','duelDialog'].some(id=>$(id).open)}
function anyNoticeDialogOpen(){return extraDialogOpen()||['roleDialog','rollDialog','contactDialog','investigationDialog','newspaperDialog','help','practiceDialog'].some(id=>$(id).open)}
function clearExtraDialogs(){
 clearDuel();
 for(const id of ['morningDialog','effectDialog','gameResultDialog','replayDialog','threatDialog'])if($(id).open)$(id).close();
 activeMorningKey=activeEffectKey=activeResultKey=activeThreatKey=null;replayIndex=0;
 clearTimeout(voteAnnouncementTimer);$('voteAnnouncement').hidden=true;voteAnnouncementKey=null;
}
function seenKey(type,id){return s.me.id+':'+type+':'+id}
function markExtra(key){if(!key)return;extraNoticeSeen.add(key);try{sessionStorage.setItem('mafia-extra-notices-seen',JSON.stringify([...extraNoticeSeen].slice(-400)))}catch{}}
function showMorning(){
 const n=s?.morningReport;if(!n||!s.me.role||anyNoticeDialogOpen())return;
 const key=seenKey('morning',n.id);if(extraNoticeSeen.has(key))return;
 activeMorningKey=key;
 $('morningDay').textContent=`${n.day}일 차 아침 · ${n.nightDay}일 차 밤 결과`;
 $('morningDeaths').replaceChildren(...(n.deaths.length?n.deaths.map(t=>morningLifeRow(t,false)):[el('div','사망자 없음','morning-none')]));
 $('morningRevivalGroup').hidden=!n.revivals.length;
 $('morningRevivals').replaceChildren(...n.revivals.map(t=>morningLifeRow(t,true)));
 $('morningLiving').textContent=`현재 생존 ${s.players.filter(p=>p.alive).length}/${s.players.length}명`;
 $('morningDialog').showModal();window.MafiaSound?.play('morning');
}
function effectContent(n){
 switch(n.kind){
 case 'hacked':return {title:'해킹당했습니다!',outcome:'50% → 30%',message:`${n.affectedNight}일 차 밤의 능력 성공률이 30%로 낮아집니다.`,tone:'danger'};
 case 'hackRole':return {title:'해킹 정보 획득!',target:n.targetName,outcome:roles[n.targetRole]?.name||'알 수 없음',message:'접선 후 해킹에 성공하여 대상의 직업을 확인했습니다.',tone:'info'};
 case 'death':return {title:'당신은 사망했습니다',outcome:'사망',message:n.cause==='judgment'?'심판 결과 사망하셨습니다. 사망자 채팅을 이용할 수 있습니다.':(n.abilityCancelled?'밤 사이 사망하여 선택한 능력이 무효 처리되었습니다. 사망자 채팅을 이용할 수 있습니다.':'밤 사이 사망하셨습니다. 사망자 채팅을 이용할 수 있습니다.'),tone:'danger'};
 default:return null;
 }
}
function showEffect(){
 if(!s?.me.role||anyNoticeDialogOpen())return;
 const n=(s.me.effectNotices||[]).find(n=>!extraNoticeSeen.has(seenKey('effect',n.id))&&effectContent(n));
 if(!n)return;const c=effectContent(n);activeEffectKey=seenKey('effect',n.id);
 $('effectCard').className='effect-card effect-'+c.tone;
 $('effectDay').textContent=n.kind==='hacked'?`${n.affectedNight}일 차 아침`:n.kind==='death'&&n.cause==='judgment'?`${n.day}일 차 · 심판`:`${n.day}일 차 밤`;
 $('effectHeading').textContent=c.title;
 $('effectTarget').hidden=!c.target;$('effectTarget').textContent=c.target||'';
 if(n.kind==='hackRole')$('effectOutcome').replaceChildren(roleLabel(n.targetRole,c.outcome));else $('effectOutcome').textContent=c.outcome;$('effectMessage').textContent=c.message;
 $('effectDialog').dataset.cinematic=({hacked:'hacker',hackRole:'hacker',death:'death'})[n.kind]||'';$('effectDialog').showModal();window.MafiaSound?.play(n.kind==='death'?'lifeDeath':n.kind==='hacked'?'abilityHacker':'notice');
}
function showGameResult(force=false){
 if(s?.phase!=='ended'||!s.resultId||anyNoticeDialogOpen())return;
 const key=seenKey('result',s.resultId);if(!force&&extraNoticeSeen.has(key))return;
 activeResultKey=key;
 const win=s.me.team===s.winner;if(!force)window.MafiaSound?.play(win?'win':'loss');
 $('gameResultCard').className='game-result-card '+(win?'game-result-win':'game-result-loss');
 $('gameResultHeading').textContent=`${s.winner} 팀 승리!`;
 $('gameResultPersonal').textContent=win?'당신의 진영이 승리했습니다.':'당신의 진영이 패배했습니다.';
 $('gameResultPlayers').replaceChildren(...s.players.map(p=>{
   const row=el('div',undefined,'game-result-row'+(p.id===s.me.id?' result-self':''));
   row.append(el('strong',p.name+(p.id===s.me.id?' (나)':'')),roleLabel(p.role),el('span',p.team),el('span',p.alive?'생존':'사망',p.alive?'good':'danger'));return row;
 }));
 $('gameResultReplay').hidden=!s.replay?.length;
 $('gameResultDialog').showModal();
}
function replaySection(parent,title,cls=''){
 const sec=el('section',undefined,'replay-section '+cls);sec.append(el('h3',title));parent.append(sec);return sec;
}
function renderReplay(){
 const days=s?.phase==='ended'?s.replay:null;if(!days?.length)return;
 replayIndex=Math.max(0,Math.min(replayIndex,days.length-1));const frame=days[replayIndex],content=$('replayContent');
 $('replayDay').value=String(replayIndex);$('replayPrev').disabled=replayIndex===0;$('replayNext').disabled=replayIndex===days.length-1;
 content.replaceChildren();
 if(frame.vote){
   const v=frame.vote,sec=replaySection(content,'낮 · 투표');
   const top=v.kind==='winner'?v.top[0].name+'님이 심판대에 진출':v.kind==='tie'?'최다 득표 동률 · 심판 생략':'유효 투표 없음 · 심판 생략';
   sec.append(el('strong',top,'replay-headline'));
   const counts=el('div',undefined,'replay-votes');for(const c of v.counts){counts.append(el('span',c.name+' '+c.n+'표',v.top.some(t=>t.id===c.id)?'replay-top':''))}sec.append(counts,el('p','기권 '+v.abstentions+'명 · 미투표 '+v.unsubmitted+'명','hint'));
 }
 if(frame.judgment){
   const j=frame.judgment,sec=replaySection(content,'심판');
   sec.append(el('strong',j.target.name+' · 최초 판정 '+(j.initialDeath?'사망':'생존'),'replay-headline'));
   if(j.mayor){
    const labels={success:'50% 능력 판정 성공 · 재판정',failed:'50% 능력 판정 실패',declined:'재판정 미사용',timeout:'재판정 시간 종료'};
    sec.append(el('p',j.mayor.actor.name+' (마을 이장) · '+labels[j.mayor.status]));
   }
   sec.append(el('p','최종 판정: '+(j.finalDeath?'사망':'생존'),j.finalDeath?'danger':'good'));
 }
 if(frame.night){
   const n=frame.night,sec=replaySection(content,'밤 · 능력 기록');
   if(!n.actions.length)sec.append(el('p','이번 밤 능력을 사용할 플레이어가 없었습니다.','hint'));
   const cards=el('div',undefined,'replay-actions');
   for(const row of n.actions){
    const c=el('article',undefined,'replay-action'),head=el('div',undefined,'replay-action-header'),info=presentation.replayActionInfo(row);
    head.append(roleLabel(row.actor.role,row.actor.name+' · '+(roles[row.actor.role]?.name||'알 수 없음')),el('span',info.label,'replay-pill '+info.tone));c.append(head);
    if(info.targets)c.append(el('div',info.targets,'replay-target'));
    c.append(el('p',info.outcome,'replay-outcome'));
    if(row.actorDied)c.append(el('small','해당 플레이어는 밤에 사망','replay-caution'));
    cards.append(c);
   }
   sec.append(cards);
   const dawn=replaySection(content,'아침 · 실제 결과','replay-dawn');
   const names=entries=>entries.length?entries.map(t=>t.name).join(' · '):'없음';
   dawn.append(el('p','밤 사망자: '+names(n.deaths),n.deaths.length?'danger':''),el('p','부활: '+names(n.revivals),n.revivals.length?'good':''));
   if(n.conversions?.length)dawn.append(el('p','좀비 부활 및 접선: '+names(n.conversions),'replay-caution'));
 }else{
   content.append(el('p','이 날은 밤이 시작되기 전에 게임이 종료되었습니다.','replay-empty hint'));
 }
 content.scrollTop=0;
}
function showReplay(){
 if(s?.phase!=='ended'||!s.replay?.length)return;
 if($('gameResultDialog').open){markExtra(activeResultKey);activeResultKey=null;$('gameResultDialog').close();}
 if(anyNoticeDialogOpen())return;
 replayIndex=0;
 $('replayDay').replaceChildren(...s.replay.map((d,i)=>{const option=el('option',d.day+'일 차');option.value=String(i);return option}));
 renderReplay();$('replayDialog').showModal();
}
function closeReplay(){
 $('replayDialog').close();showGameResult(true);
}
$('gameResultReplay').onclick=showReplay;
$('replayPrev').onclick=()=>{replayIndex--;renderReplay()};
$('replayNext').onclick=()=>{replayIndex++;renderReplay()};
$('replayDay').onchange=()=>{replayIndex=Number($('replayDay').value);renderReplay()};
$('replayClose').onclick=closeReplay;
$('replayDialog').addEventListener('cancel',e=>{e.preventDefault();closeReplay()});
function ackExtra(dialog,key){markExtra(key);$(dialog).close();showPendingNotices()}
$('morningOkay').onclick=()=>{const k=activeMorningKey;activeMorningKey=null;ackExtra('morningDialog',k)};
$('effectOkay').onclick=()=>{const k=activeEffectKey;activeEffectKey=null;ackExtra('effectDialog',k)};
$('gameResultOkay').onclick=()=>{const k=activeResultKey;activeResultKey=null;ackExtra('gameResultDialog',k)};
for(const [dialog,button] of [['morningDialog','morningOkay'],['effectDialog','effectOkay'],['gameResultDialog','gameResultOkay']])$(dialog).addEventListener('cancel',e=>{e.preventDefault();$(button).onclick()});

function clearCinematics(){
 clearTimeout(abilityTimer);clearTimeout(lifeTimer);lifeUntil=abilityUntil=0;
 $('abilityCinematic').hidden=true;$('lifeCinematic').hidden=true;world?.clearAbility?.();
}
function playAbility(cue){
 // This is called exclusively after a successful response to the viewer's own action.
 // Never send the cue to any other client or suggest that the server applied the effect.
 if(!s||s.code!==cue.code||s.day!==cue.day||!['night','nightResult'].includes(s.phase))return;
 const box=$('abilityCinematic');clearTimeout(abilityTimer);box.hidden=true;
 box.dataset.role=cue.role;box.style.setProperty('--ability-accent',cue.color);
 setRoleIcon($('abilityIcon'),cue.role);$('abilityTitle').textContent=cue.title;
 $('abilityTarget').textContent=cue.targetName;void box.offsetWidth;box.hidden=false;
 world?.playAbility?.(cue);window.MafiaSound?.play(cue.sound);
 abilityTimer=setTimeout(()=>{box.hidden=true;abilityUntil=0;showPendingNotices()},2050);
}
function playPublicLife(changes){
 if(!changes.length)return;
 const box=$('lifeCinematic'),dead=changes.filter(p=>!p.alive),revived=changes.filter(p=>p.alive);
 box.dataset.kind=dead.length&&revived.length?'mixed':dead.length?'death':'revival';
 $('lifeCinematicText').textContent=[dead.length?dead.map(p=>p.name).join(', ')+' · 사망':'',revived.length?revived.map(p=>p.name).join(', ')+' · 부활':''].filter(Boolean).join(' / ');
 clearTimeout(lifeTimer);box.hidden=true;void box.offsetWidth;box.hidden=false;
 // Let the already public 3D life transition play before opening the morning/result dialog.
 // Do not interrupt an existing popup or the server's timer.
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const delay=reduced?0:1800;
 lifeUntil=Date.now()+delay;
 window.MafiaSound?.play(dead.length?'lifeDeath':'lifeRevive');
 lifeTimer=setTimeout(()=>{box.hidden=true;lifeUntil=0;showPendingNotices()},delay||900);
}
function morningLifeRow(p,alive){
 const row=el('div',undefined,'morning-name life-row '+(alive?'revival':'death'));
 const emblem=el('span',alive?'✧':'†','life-row-emblem');emblem.setAttribute('aria-hidden','true');
 row.append(emblem,el('span',p.name+(p.id===s.me.id?' (나)':'')+(alive?' · 부활':'')));return row;
}

// Intimidation is announced privately at dawn, after the public morning report.
function showThreat(){
 const d=$('threatDialog');
 if(!s?.me.role||anyNoticeDialogOpen())return;
 for(const n of (s.me.effectNotices||[]).filter(n=>n.kind==='intimidated'&&!extraNoticeSeen.has(seenKey('threat',n.id)))){
  const key=seenKey('threat',n.id);
  if(s.phase==='ended'||s.day>n.affectedDay||(s.day===n.affectedDay&&(!s.me.alive||!['day','vote'].includes(s.phase)))){markExtra(key);continue;}
  if(s.day!==n.affectedDay||!s.me.voteBlocked)continue;
  activeThreatKey=key;
  $('threatDay').textContent=n.affectedDay+'일 차 아침';
  $('threatMessage').textContent='밤사이 건달에게 협박당했습니다. 오늘 투표에 참여할 수 없습니다.';
  d.showModal();window.MafiaSound?.play('abilityThug');return;
 }
}
$('threatOkay').onclick=()=>{const k=activeThreatKey;activeThreatKey=null;ackExtra('threatDialog',k)};
$('threatDialog').addEventListener('cancel',e=>{e.preventDefault();$('threatOkay').onclick()});
function showPendingNotices(){if(Date.now()<Math.max(lifeUntil,abilityUntil))return;showMorning();showThreat();showContact();showInvestigation();showEffect();showNewspaper();showGameResult();}

function syncPrompt(){if(!s)return;const prompt=presentation.actionPrompt(s,selection),hint=$('worldHint');hint.textContent=prompt.text;hint.dataset.tone=prompt.tone;}
function selectTarget(id){if(!s?.me.targets.includes(id))return;selection=id;world?.select(id);renderActions();syncPrompt();syncQuick();window.MafiaSound?.play('click');}
function showRoleInfo(){if(!s?.me.role)return;const r=roles[s.me.role];if(!r)return;$('modalRoleName').closest('.role-card').dataset.team=s.me.team==='마피아'?'mafia':'town';$('modalRoleName').textContent=r.name;setRoleIcon($('modalRoleIcon'),s.me.role);$('modalRoleTeam').textContent=s.me.team;$('modalRoleDesc').textContent=r.desc;$('modalRoleState').textContent=$('myDetail').textContent;$('roleInstruction').textContent=s.me.role==='vigilante'?'밤에 직접 대상을 선택하지 않습니다. 밤에 살해될 상황이면 자동으로 판정합니다. 투표 심판은 제외됩니다.':s.me.role==='mayor'?'심판 결과가 나오면 재판정을 시도할 수 있습니다.':'밤에는 먼저 능력 판정을 돌리고, 성공한 경우에만 대상을 선택하세요.';$('modalRoleChance').textContent=s.me.role==='zombie'&&!s.me.turned?'잠복 상태':s.me.used?'능력 사용 완료':s.me.role==='mayor'?'심판당 50%':`능력 성공률 ${s.me.chance}%`; }
$('timeShorten').onclick=()=>action('adjustTime',{direction:'shorten'});$('timeExtend').onclick=()=>action('adjustTime',{direction:'extend'});
function updateTimeAdjustment(){const a=s?.me.timeAdjustment,remaining=Math.max(0,(s?.deadline||0)-Date.now()-serverOffset),show=!!(a?.active&&s.me.alive);
 for(const [id,sign] of [['timeShorten','−'],['timeExtend','+']]){
  const b=$(id);b.hidden=!show;if(!show)continue;b.textContent=sign+a.seconds+'초';
  b.disabled=busy||a.used||remaining<=0||(id==='timeShorten'&&(!a.canShorten||remaining<=a.minSeconds*1000))||(id==='timeExtend'&&!a.canExtend);
  b.title=a.used?'이번 토론의 시간 조정 완료':id==='timeShorten'?'시간 단축 · 단계당 한 번':'시간 연장 · 단계당 한 번';
 }
}
function updateClock(){updateTimeAdjustment();const track=$('timerTrack');track.hidden=!s?.deadline;if(!s?.deadline)return;const remaining=Math.max(0,s.deadline-Date.now()-serverOffset),sec=Math.ceil(remaining/1000),key=`${s.day}:${s.phase}:${s.judgment?.stage||''}:${s.deadline}`;if(key!==clockKey){clockKey=key;clockSpan=Math.max(remaining,1000)}$('clock').textContent=`${Math.floor(sec/60).toString().padStart(2,'0')}:${(sec%60).toString().padStart(2,'0')}`;$('clock').classList.toggle('urgent',sec<=10);$('clock').classList.toggle('critical',sec<=5);track.classList.toggle('critical',sec<=5);$('timerFill').style.width=`${Math.min(100,remaining/clockSpan*100)}%`;const cue=countdown.cue(s,sec);if(cue)window.MafiaSound?.play(cue);}
function setConnection(ok){$('connectionStatus').textContent=ok?'● 연결됨':'● 재연결 중';$('connectionStatus').classList.toggle('offline',!ok)}
function announcePhase(ns,old){
 clearTimeout(phaseTimer);const label=presentation.phaseInfo(ns),overlay=$('phaseAnnouncement');overlay.hidden=true;
 window.MafiaSound?.phase(ns.phase,!!old&&old.code===ns.code&&old.phase!==ns.phase);
 if(!label)return;overlay.dataset.theme=label.theme;$('phaseAnnouncementIcon').textContent=label.icon;$('phaseAnnouncementText').textContent=label.title;$('phaseAnnouncementDetail').textContent=label.detail;overlay.hidden=false;phaseTimer=setTimeout(()=>overlay.hidden=true,1800);
}
function renderReady(){const me=s.players.find(p=>p.id===s.me.id);const count=s.players.filter(p=>p.ready).length;$('readyCount').textContent=`${count}/${s.players.length}명 준비`;const list=$('readyPlayers');logList(list,s.players.map(p=>({id:p.id,name:p.name,ready:p.ready,online:p.online,host:p.id===s.host})),p=>{const row=el('div',undefined,'ready-player'+(p.ready?' is-ready':''));row.append(el('strong',p.name+(p.id===s.me.id?' (나)':'')),el('small',p.host?'방장':!p.online?'연결 끊김':p.ready?'✓ 준비 완료':'대기 중'));return row});$('readyButton').hidden=s.me.id===s.host;$('readyButton').textContent=me?.ready?'준비 취소':'준비 완료';}
$('readyButton').onclick=()=>action('ready',{ready:!s?.players.find(p=>p.id===s.me.id)?.ready});
function syncHUD(){const me=s.players.find(p=>p.id===s.me.id);$('game').dataset.phase=s.phase;$('lobbyRibbon').hidden=!!s.me.role;$('roleRibbon').hidden=!s.me.role;$('lobbyCount').textContent=`${s.players.length} / 11명`;$('lobbyHint').textContent=s.players.length<4?`최소 4명 · ${4-s.players.length}명 필요`:`${s.players.filter(p=>p.ready).length}명 준비 완료`;if(s.me.role){setRoleIcon($('ribbonEmblem'),s.me.role);$('ribbonRole').textContent=roles[s.me.role]?.name||'';$('ribbonInfo').textContent=!s.me.alive?'사망 · 관전':s.me.role==='zombie'&&!s.me.turned?'잠복 중':s.me.chance===30?'해킹 · 30%':s.me.used?'능력 사용 완료':s.me.role==='mayor'?'심판당 50%':`${s.me.chance}% · ${s.me.team}`;$('roleRibbon').dataset.team=s.me.team==='마피아'?'mafia':'town';$('roleRibbon').dataset.dead=String(!s.me.alive)}syncQuick()}
function syncQuick(){const b=$('quickAction'),h=$('quickHint');let label='광장 보기',hint='',disabled=false,fn=()=>mobilePanel('world');const me=s.players.find(p=>p.id===s.me.id),selected=s.players.find(p=>p.id===selection&&s.me.targets.includes(p.id));
 if(s.phase==='lobby'){label=s.host===s.me.id?'방 설정 · 시작':me?.ready?'준비 취소':'준비 완료';hint=s.host===s.me.id?`${s.players.length}명 참가 · ${s.players.filter(p=>p.ready).length}명 준비`:'방장이 게임을 시작합니다';fn=s.host===s.me.id?()=>mobilePanel('action'):()=>action('ready',{ready:!me?.ready})}
 else if(s.phase==='ended'){label='결과 보기';hint=s.winner+' 팀 승리';fn=()=>showGameResult(true)}
 else if(!s.me.alive){label='사망자 채팅';hint='관전 중';fn=()=>mobilePanel('chat')}
 else if(s.phase==='vote'&&s.me.voteBlocked){label='투표권 박탈';hint='협박당하여 오늘 투표할 수 없습니다';disabled=true}
 else if(s.phase==='voteResult'){label='투표 종료';hint='결과 발표 중';disabled=true}
 else if(s.phase==='day'){label=s.practice&&s.host===s.me.id?'연습 · 투표 시작':'대화하기';hint=s.me.voteBlocked?'협박당함 · 오늘 투표 불가':s.me.timeAdjustment?.used?'시간 조정 완료':'시계 옆 ±10초 · 하루 한 번';fn=s.practice&&s.host===s.me.id?()=>mobilePanel('action'):()=>mobilePanel('chat')}
 else if(s.me.canJudge){label='재판정 결정';hint='이장 능력 사용 가능';fn=()=>mobilePanel('action')}
 else if(s.me.canRoll){label=`동전 던지기 (${s.me.chance}%)`;hint='성공해야 능력 사용 가능';fn=()=>action('rollNight')}
 else if(s.me.canVote||s.me.canNight){label=selected?(s.me.canVote?'투표 확정':'능력 확정'):'대상 선택';hint=selected?`${selected.name} 선택됨`:(s.me.canNight?'집·묘비 이름표를 선택하세요':'광장에서 이름표를 선택하세요');fn=selected?()=>action(s.me.canVote?'vote':'night',{target:selected.id}):()=>mobilePanel('action')}
 else{label=s.me.submitted?'제출 완료':s.me.nightRoll?.success===false?'판정 실패':s.phase==='nightResult'?'아침 대기':'진행 중';hint=s.phase==='vote'&&s.progress?`${s.progress.done}/${s.progress.total}명 제출`:'다음 단계를 기다려 주세요';disabled=true}
 b.textContent=label;h.textContent=hint;b.disabled=disabled;b.dataset.attention=String(!disabled&&(s.me.canJudge||s.me.canRoll||s.me.canVote||s.me.canNight));b.onclick=fn;
}
function syncSoundButtons(){const on=!!window.MafiaSound?.enabled;for(const id of ['entrySound','gameSound']){$(id).textContent=on?'♪ 소리 켜짐':'♪ 소리 꺼짐';$(id).setAttribute('aria-pressed',String(on));}}
for(const id of ['entrySound','gameSound'])$(id).onclick=()=>{window.MafiaSound?.toggle();syncSoundButtons()};
syncSoundButtons();$('roleRibbon').onclick=()=>{showRoleInfo();if(!$('roleDialog').open)$('roleDialog').showModal()};
// Free local wardrobe; the server stores the chosen appearance on the public player roster.
const wardrobe=window.MafiaAppearance;
let characterPreview=null,appearanceDraft=null,savedAppearance=null;
try{const item=JSON.parse(localStorage.getItem('mafia-appearance'));if(wardrobe.valid(item))savedAppearance=wardrobe.normalize(item)}catch{}
let unlockStorage=null;try{unlockStorage=localStorage}catch{}
const wardrobeUnlock=wardrobe.createUnlock(unlockStorage);if(savedAppearance?.theme)wardrobeUnlock.unlock();
let wardrobeTab='basic';
function setWardrobeTab(tab){
 wardrobeTab=tab==='pixely'&&wardrobeUnlock.unlocked?'pixely':'basic';
 $('appearanceThemeTabs').hidden=!wardrobeUnlock.unlocked;
 $('appearanceBasicPanel').hidden=wardrobeTab!=='basic';$('appearanceThemePanel').hidden=wardrobeTab!=='pixely';
 $('appearanceBasicTab').setAttribute('aria-pressed',String(wardrobeTab==='basic'));
 $('appearancePixelyTab').setAttribute('aria-pressed',String(wardrobeTab==='pixely'));
 $('appearanceRandom').hidden=wardrobeTab==='pixely';
}
$('appearanceBasicTab').onclick=()=>setWardrobeTab('basic');
$('appearancePixelyTab').onclick=()=>setWardrobeTab('pixely');
$('entrySecretCoin').onclick=()=>{
 if(!session&&wardrobeUnlock.tap()){
  const coin=$('entrySecretCoin');coin.classList.add('tribute-unlocked');setTimeout(()=>coin.classList.remove('tribute-unlocked'),1400);
  toast('숨겨진 커스터마이징 PIXELY 해금!');setWardrobeTab('pixely');
 }
};
const wardrobeGroups={color:'appearanceColors',hat:'appearanceHats',outfit:'appearanceOutfits',skin:'appearanceSkins'};
function refreshWardrobe(){
 for(const [kind,id] of Object.entries(wardrobeGroups)){
  for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.option===appearanceDraft[kind]));
 }
 const theme=wardrobe.themeFor(appearanceDraft.theme);
 for(const b of $('appearanceThemes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.theme===appearanceDraft.theme));
 $('appearanceSummary').textContent=theme?theme.name+' · 팬메이드 오마주':[wardrobe.option('color',appearanceDraft.color).name,wardrobe.option('hat',appearanceDraft.hat).name,wardrobe.option('outfit',appearanceDraft.outfit).name].join(' · ');
 characterPreview?.setAppearance(appearanceDraft);
}
function openWardrobe(){
 if(s&&s.phase!=='lobby')return;
 const d=$('appearanceDialog'),current=s?.players.find(p=>p.id===s.me.id)?.appearance;
 appearanceDraft=wardrobe.normalize(current||savedAppearance);
 if(appearanceDraft.theme)wardrobeUnlock.unlock();
 setWardrobeTab(appearanceDraft.theme?'pixely':wardrobeTab);
 if(!d.open)d.showModal();
 if(!characterPreview)try{characterPreview=window.MafiaScene.create($('characterPreview'),null,{avatarPreview:true})}catch{}
 refreshWardrobe();
}
for(const [kind,id] of Object.entries(wardrobeGroups)){
 $(id).replaceChildren(...wardrobe.catalog[kind].map(o=>{
  const b=el('button',o.hex?'':o.name,'appearance-choice'+(o.hex?' appearance-swatch':''));
  b.type='button';b.dataset.option=o.id;b.setAttribute('aria-label',o.name);b.title=o.name;
  if(o.hex)b.dataset[kind]=o.id;
  b.onclick=()=>{const {theme,...basic}=appearanceDraft;appearanceDraft={...basic,[kind]:o.id};refreshWardrobe()};return b;
 }));
}
$('appearanceThemes').replaceChildren(...wardrobe.themes.map(t=>{
 const b=el('button',undefined,'appearance-theme-option');b.type='button';b.dataset.theme=t.id;b.style.setProperty('--theme-color',t.color);
 b.append(el('span',undefined,'appearance-theme-mark'),el('strong',t.name));
 b.onclick=()=>{if(!wardrobeUnlock.unlocked)return;appearanceDraft=wardrobe.preset(t.id);refreshWardrobe()};return b;
}));
$('customizeEntry').onclick=$('lobbyRibbon').onclick=openWardrobe;
$('appearanceClose').onclick=()=>$('appearanceDialog').close();
$('appearanceRandom').onclick=()=>{appearanceDraft=Object.fromEntries(Object.entries(wardrobe.catalog).map(([k,v])=>[k,v[Math.floor(Math.random()*v.length)].id]));refreshWardrobe()};
$('appearanceSave').onclick=async()=>{
 if(!appearanceDraft)return;const look=wardrobe.normalize(appearanceDraft);
 $('appearanceSave').disabled=true;
 try{
  if(s&&(s.phase!=='lobby'||!await action('appearance',{appearance:look})))return;
  savedAppearance=look;try{localStorage.setItem('mafia-appearance',JSON.stringify(look))}catch{}
  if($('appearanceDialog').open)$('appearanceDialog').close();
  toast('캐릭터 외형을 적용했습니다.');
 }finally{$('appearanceSave').disabled=false}
};
$('entryForm').onsubmit=e=>{e.preventDefault();action('create',{name:$('name').value,appearance:savedAppearance})};$('join').onclick=()=>action('join',{name:$('name').value,code:$('code').value,appearance:savedAppearance});$('settingsForm').onsubmit=e=>{e.preventDefault();saveSettings()};$('start').onclick=async()=>{if(await saveSettings())await action('start')};$('leave').onclick=async()=>{if(confirm('방에서 나가시겠습니까?')){await action('leave');closeSession()}};$('copy').onclick=async()=>{const url=location.origin+'/?room='+s.code;try{await navigator.clipboard.writeText(url);toast('초대 링크 복사 완료')}catch{prompt('초대 링크를 복사하세요.',url)}};function openPractice(){const d=$('practiceDialog');$('practiceName').value=$('name').value||$('practiceName').value||'연습 플레이어';updatePracticeRole();if(!d.open)d.showModal()}
function updatePracticeRole(){const id=$('practiceRole').value,r=roles[id],desc=$('practiceRoleDesc');if(!r){desc.textContent='전체 직업 중 무작위로 배정합니다.';return;}const copy=el('span',undefined,'practice-role-copy');copy.append(el('strong',r.name),el('span',r.desc));desc.replaceChildren(roleIcon(id,'role-practice-icon'),copy)}
$('practiceBtn').onclick=openPractice;$('closePractice').onclick=()=>$('practiceDialog').close();$('practiceRole').onchange=updatePracticeRole;
$('practiceForm').onsubmit=async e=>{e.preventDefault();$('practiceStart').disabled=true;const ok=await action('practice',{name:$('practiceName').value.trim()||'연습 플레이어',count:Number($('practiceCount').value),role:$('practiceRole').value||null,appearance:savedAppearance});$('practiceStart').disabled=false;if(ok&&$('practiceDialog').open)$('practiceDialog').close()};
$('practiceRestartBtn').onclick=()=>{if(confirm('현재 연습을 초기화하고 같은 직업·인원으로 다시 시작할까요?'))action('practiceRestart')};
const guideAbilities={mafia:'밤 공격',hacker:'해킹 · 접선',zombie:'부활 후 공격',police:'마피아 조사',doctor:'공격 방어',reporter:'직업 공개',mad:'치료 또는 살해',medium:'사망자 조사',mayor:'심판 재판정',cleric:'사망자 부활',gate:'밤 효과 대리',thug:'투표권 박탈',vigilante:'치명적 공격 시 결투'};
function selectGuideRole(id){
 const r=roles[id];if(!r)return;
 for(const button of $('roleGuide').children)button.setAttribute('aria-pressed',String(button.dataset.role===id));
 const header=el('div',undefined,'guide-role-detail-heading'),copy=el('div',undefined,'guide-role-detail-copy');
 copy.append(el('span',r.team,'guide-role-team'),el('h3',r.name));
 header.append(roleIcon(id,'role-guide-icon'),copy);
 const timing=id==='mayor'?'심판 중 · 50%':id==='zombie'?'접선 후 밤 · 50%':id==='vigilante'?'피격 시 자동 · 기본 50%':'밤 · 기본 50%';
 $('guideRoleDetail').replaceChildren(header,el('span',timing,'guide-role-timing'),el('p',r.desc));
 $('guideRoleDetail').dataset.team=r.team==='시민'?'citizen':'mafia';
}
function buildRoleGuide(){
 $('roleGuide').replaceChildren(...Object.entries(roles).map(([id,r])=>{
  const button=el('button',undefined,'guide-role-choice');button.type='button';button.dataset.role=id;button.setAttribute('aria-pressed','false');
  const copy=el('span',undefined,'guide-role-choice-copy');copy.append(el('strong',r.name),el('small',guideAbilities[id]||r.team));
  button.append(roleIcon(id,'guide-role-choice-icon'),copy);button.onclick=()=>selectGuideRole(id);return button;
 }));selectGuideRole('mafia');
}
function guideTab(page){
 if(page!=='video')$('tutorialVideo').pause();
 for(const [key,section] of [['rules','rulesGuide'],['video','videoGuide'],['roles','rolesGuide'],['details','detailsGuide']]){
  const active=key===page;$(section).hidden=!active;$(key+'Tab').classList.toggle('primary',active);$(key+'Tab').setAttribute('aria-pressed',String(active));
 }
 $('guideContent').scrollTop=0;
}
$('videoTab').onclick=()=>guideTab('video');$('help').addEventListener('close',()=>$('tutorialVideo').pause());$('rulesTab').onclick=()=>guideTab('rules');$('rolesTab').onclick=()=>guideTab('roles');$('detailsTab').onclick=()=>guideTab('details');$('mobileHelp').onclick=$('entryGuide').onclick=$('helpBtn').onclick=()=>{guideTab('rules');$('help').showModal()};$('rollOkay').onclick=()=>{if(!rollAnimating){$('rollDialog').close();if(s?.me.canNight)mobilePanel('world')}};$('rollDialog').addEventListener('cancel',e=>{if(rollAnimating)e.preventDefault()});$('rollDialog').addEventListener('close',clearRollTimers);$('closeHelp').onclick=()=>$('help').close();$('myRoleBtn').onclick=()=>{showRoleInfo();$('roleDialog').showModal()};$('closeRole').onclick=$('roleOkay').onclick=()=>$('roleDialog').close();$('cameraReset').onclick=()=>world?.reset();$('zoomIn').onclick=()=>world?.zoomBy?.(1.15);$('zoomOut').onclick=()=>world?.zoomBy?.(1/1.15);
async function initialize(){if(initialized||initializing)return;initializing=true;clearTimeout(retryTimer);try{roles=await request('/api/roles');if(!roles.mafia)throw Error('서버 응답을 확인할 수 없습니다.');$('practiceRole').append(...Object.entries(roles).map(([id,r])=>{const o=el('option',r.name);o.value=id;o.textContent=r.name;return o}));buildRoleGuide();const code=new URL(location.href).searchParams.get('room');if(code)$('code').value=code;try{session=JSON.parse(sessionStorage.getItem('mafia-session'))}catch{}if(session&&(!code||code===session.code))await refresh();else session=null;initialized=true;$('connectionOverlay').hidden=true;setInterval(refresh,900);setInterval(updateClock,250)}catch{retryCount++;$('connectionOverlay').hidden=false;$('connectionHeading').textContent='서버를 깨우고 있습니다';$('connectionMessage').textContent='무료 서버가 재가동 중일 수 있습니다. 연결되면 자동으로 입장 화면이 열립니다.';retryTimer=setTimeout(initialize,Math.min(10000,2500*retryCount))}finally{initializing=false}}
$('reconnectBtn').onclick=()=>{clearTimeout(retryTimer);initialize()};
try{world=window.MafiaScene?.create($('worldCanvas'),$('worldLabels'),{onSelect:selectTarget,fallback:$('worldFallback')});window.MafiaScene?.create($('previewCanvas'),null,{preview:true})}catch(e){console.warn('광장 초기화 실패',e);$('worldFallback').hidden=false}
chatUI=window.MafiaChat.create({action,openPanel:mobilePanel});
let memoStorage;try{memoStorage=sessionStorage}catch{}
emoteUI=window.MafiaSocial.createEmoteUI({button:$('emoteOpen'),dialog:$('emoteDialog'),grid:$('emoteGrid'),close:$('emoteClose'),channelLabel:$('emoteChannel'),targetPicker:$('emoteTargetPicker'),targetGrid:$('emoteTargets'),targetBack:$('emoteTargetBack'),send:data=>action('emote',data),showWorld:()=>mobilePanel('world')});
memoUI=window.MafiaSocial.createMemoUI({button:$('memoOpen'),dialog:$('roleMemoDialog'),grid:$('memoGrid'),close:$('memoClose'),rolesFor:()=>roles,storage:memoStorage});
initialize();
