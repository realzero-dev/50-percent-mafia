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
 const valid=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)&&catalog[k].some(o=>o.id===v[k]));
 const defaultFor=(i=0)=>({color:colors[i%colors.length].id,hat:hats[1+i%(hats.length-1)].id,outfit:outfits[i%outfits.length].id,skin:skins[(i+1)%skins.length].id});
 const normalize=(v,i=0)=>valid(v)?Object.fromEntries(keys.map(k=>[k,v[k]])):defaultFor(i);
 const option=(k,id)=>catalog[k].find(v=>v.id===id);
 return {catalog,valid,defaultFor,normalize,option};
});
