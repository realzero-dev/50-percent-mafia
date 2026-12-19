'use strict';
/* UI-only presentation derived from the existing public phase and the viewer's own state. */
(function(root){
 function phaseInfo(s){
  switch(s.phase){
   case 'day':return {icon:'☀',title:s.day===1?'첫 번째 낮':s.day+'일 차 · 아침',detail:s.day===1?'토론을 시작하세요':'밤의 결과가 공개됩니다',theme:'dawn'};
   case 'vote':return {icon:'◇',title:'투표 시작',detail:'의심되는 플레이어를 선택하세요',theme:'vote'};
   case 'judgment':return {icon:'⚖',title:'운명의 심판',detail:'앞면은 생존 · 뒷면은 사망',theme:'judgment'};
   case 'night':return {icon:'☾',title:s.day+'일 차 · 밤',detail:'각자의 집으로 돌아갑니다',theme:'night'};
   case 'nightResult':return {icon:'☾',title:'밤이 끝나갑니다',detail:'아침에 밤의 결과가 공개됩니다',theme:'night'};
   default:return null;
  }
 }
 // This function uses only public judgment stage data, never the mayor's identity or private roll.
 function mayorNotice(j){
  if(j?.stage==='mayor')return {title:'마을 이장 · 재판정 시도',detail:'50% 확률로 재판정 가능 여부를 결정합니다.',theme:'attempt'};
  if(j?.stage==='reroll')return {title:'재판정 시작!',detail:'이장의 능력이 성공했습니다. 심판 동전을 다시 던집니다.',theme:'reroll'};
  return null;
 }
 // One public announcement, without revealing ballot details or requiring acknowledgment.
 function voteNotice(report){
  if(report?.kind==='winner'&&report.top?.[0]?.name)return report.top[0].name+'님이 심판대에 오릅니다.';
  if(report?.kind==='tie')return '투표 동률로 심판대에 아무도 오르지 않았습니다.';
  if(report?.kind==='none')return '유효 투표가 없어 심판대에 아무도 오르지 않았습니다.';
  return null;
 }
 function replayActionInfo(row){
  const label=row.rollSuccess===true?`${row.chance}% 성공`:row.rollSuccess===false?`${row.chance}% 실패`:row.status==='skipped'?'건너뜀':'미판정';
  return {label,tone:row.status==='cancelled'?'cancelled':row.rollSuccess===true?'success':row.rollSuccess===false?'failed':'neutral',
   targets:row.target?'선택: '+row.target.name+(row.actualTarget?' → 실제 대상: '+row.actualTarget.name:''):'',
   outcome:row.outcome||'능력 적용'};
 }
 function actionPrompt(s,selection){
  const m=s.me,selected=m.targets?.includes(selection)?s.players.find(p=>p.id===selection):null;
  if(s.phase==='lobby')return {text:'4명부터 게임 시작',tone:'neutral'};
  if(s.phase==='ended')return {text:s.winner+' 팀 승리 · 결과를 확인하세요',tone:'neutral'};
  if(!m.alive)return {text:'관전 중 · 사망자 대화 이용 가능',tone:'neutral'};
  if(s.phase==='voteResult')return {text:'투표 결과 발표 중 · 다음 단계로 자동 진행',tone:'neutral'};
  if(s.phase==='nightResult')return {text:'아침에 밤의 결과가 공개됩니다',tone:'neutral'};
  if(s.phase==='judgment'){
   if(m.canJudge)return {text:'이장 능력 사용 가능 · 재판정 여부를 선택하세요',tone:'action'};
   const j=s.judgment;
   if(j?.stage==='decision')return {text:'이장의 재판정 결정을 기다립니다',tone:'neutral'};
   if(j?.stage==='mayor')return {text:'재판정 능력 판정 중',tone:'neutral'};
   if(j?.stage==='reroll')return {text:'재판정 중 · 동전 결과를 기다리세요',tone:'neutral'};
   return {text:'심판대에서 운명이 결정됩니다',tone:'neutral'};
  }
  if(m.voteBlocked&&['day','vote'].includes(s.phase))return {text:'협박당함 · 오늘 투표할 수 없습니다',tone:'failed'};
  if(s.phase==='day')return {text:'토론 종료 후 자동으로 투표합니다',tone:'neutral'};
  if(s.phase==='night'&&m.nightRoll?.success===false)return {text:'판정 실패 · 다음 날을 기다리세요',tone:'failed'};
  if(m.submitted)return {text:s.phase==='vote'?'투표 완료 · 다른 플레이어 대기 중':'밤 행동 완료 · 아침을 기다리세요',tone:'done'};
  if(m.canRoll)return {text:'먼저 동전을 던져 능력을 판정하세요',tone:'action'};
  if(m.canVote||m.canNight){
   const verb=m.canVote?'투표':'능력';
   return {text:selected?selected.name+' 선택됨 · '+verb+' 확정 버튼을 누르세요':(m.canVote?'투표할 플레이어를 선택하세요':'판정 성공 · 대상의 집 또는 묘비를 선택하세요'),tone:'action'};
  }
  return {text:'다음 단계를 기다려 주세요',tone:'neutral'};
 }
 // One sound per distinct second, not one per refresh or timer repaint. New public deadline starts a new countdown.
 function createCountdown(){
  let key='',seen=new Set();
  return {reset(){key='';seen.clear()},cue(s,seconds){
   if(!s?.deadline||!['day','vote','night','judgment'].includes(s.phase)||(s.phase==='judgment'&&s.judgment?.stage!=='decision'))return null;
   const k=[s.code,s.day,s.phase,s.judgment?.id||'',s.deadline].join(':');
   if(k!==key){key=k;seen.clear()}
   if(seconds<1||seconds>5||!Number.isInteger(seconds)||seen.has(seconds))return null;
   seen.add(seconds);return seconds===1?'countdownLast':'countdown';
  }};
 }
 const api={phaseInfo,mayorNotice,voteNotice,replayActionInfo,actionPrompt,createCountdown};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaPresentation=api;
})(typeof window!=='undefined'?window:null);
