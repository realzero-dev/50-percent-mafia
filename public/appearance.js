'use strict';
// Cosmetics are public data and never depend on a player's secret role.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaAppearance=api})(typeof globalThis==='object'?globalThis:this,()=>{
 const colors=[
  ['rust','벽돌색','#b95848'],['blue','청색','#487eaf'],['gold','금색','#c7a44d'],['leaf','초록','#6c9858'],
  ['violet','보라','#8967ad'],['orange','주황','#d58a4f'],['teal','청록','#439b8e'],['rose','분홍','#c16a8e'],
  ['navy','남색','#536a9b'],['sand','모래색','#b79770'],['gray','회색','#8b9294'],['cream','아이보리','#e1d2af']
 ].map(([id,name,hex])=>({id,name,hex}));
 const hats=[['none','모자 없음'],['cap','베레모'],['brim','챙 모자'],['point','고깔 모자'],['top','실크햇']].map(([id,name])=>({id,name}));
 const outfits=[['vest','조끼'],['coat','롱코트'],['cape','망토'],['explorer','여행복']].map(([id,name])=>({id,name}));
 const skins=[['porcelain','밝은 피부','#f0ceb0'],['peach','복숭아빛 피부','#edc39b'],['tan','살구빛 피부','#d7a27d'],['bronze','구릿빛 피부','#b98062'],['deep','짙은 피부','#986348']].map(([id,name,hex])=>({id,name,hex}));
 const catalog={color:colors,hat:hats,outfit:outfits,skin:skins};
 const keys=Object.keys(catalog);
 // Complete, cosmetic-only original character designs. IDs are never role IDs.
 const themes=Object.freeze([
  {id:'sky',name:'잠뜰',color:'#5388ad',look:{color:'blue',hat:'cap',outfit:'explorer',skin:'peach'}},
  {id:'star',name:'각별',color:'#edba4b',look:{color:'gold',hat:'none',outfit:'coat',skin:'porcelain'}},
  {id:'forest',name:'공룡',color:'#69834a',look:{color:'leaf',hat:'none',outfit:'explorer',skin:'peach'}},
  {id:'fin',name:'라더',color:'#af4239',look:{color:'rust',hat:'cap',outfit:'coat',skin:'peach'}},
  {id:'rabbit',name:'수현',color:'#9d70b5',look:{color:'violet',hat:'none',outfit:'cape',skin:'porcelain'}},
  {id:'amber',name:'덕개',color:'#d49651',look:{color:'orange',hat:'none',outfit:'vest',skin:'peach'}}
 ].map(t=>Object.freeze({...t,look:Object.freeze(t.look)})));
 const themeFor=id=>themes.find(t=>t.id===id);
 const preset=id=>{const t=themeFor(id);return t?{...t.look,theme:t.id}:null};
 const baseValid=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&keys.every(k=>Object.hasOwn(v,k)&&catalog[k].some(o=>o.id===v[k]));
 const valid=v=>{
  if(!baseValid(v))return false;
  if(!Object.hasOwn(v,'theme'))return Object.keys(v).length===keys.length;
  const t=themeFor(v.theme);
  return !!t&&Object.keys(v).length===keys.length+1&&keys.every(k=>v[k]===t.look[k]);
 };
 const defaultFor=(i=0)=>({color:colors[i%colors.length].id,hat:hats[1+i%(hats.length-1)].id,outfit:outfits[i%outfits.length].id,skin:skins[(i+1)%skins.length].id});
 const normalize=(v,i=0)=>valid(v)?(Object.hasOwn(v,'theme')?preset(v.theme):Object.fromEntries(keys.map(k=>[k,v[k]]))):defaultFor(i);
 const option=(k,id)=>catalog[k].find(v=>v.id===id);
 // Only the secret local menu is gated; appearance is not a paid entitlement.
 // Use the same click path for mouse, touch and keyboard. Never count an old tap.
 function createUnlock(storage){
  const key='mafia-pixely-unlocked';let unlocked=false,taps=[];
  try{unlocked=storage?.getItem(key)==='1'}catch{}
  function unlock(){if(unlocked)return false;unlocked=true;taps=[];try{storage?.setItem(key,'1')}catch{}return true}
  return {get unlocked(){return unlocked},unlock,tap(now=Date.now()){
   if(unlocked||!Number.isFinite(now))return false;
   taps=taps.filter(t=>now>=t&&now-t<=3500);taps.push(now);
   return taps.length>=5?unlock():false;
  }};
 }
 return {catalog,valid,defaultFor,normalize,option,themes,themeFor,preset,createUnlock};
});
