'use strict';
// Offline Blender-authored, indexed miniature sculpts. The public appearance
// determines mesh and palette; no role or private game state enters this layer.
(function(root,factory){
 const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.MafiaModels=api;
})(typeof window!=='undefined'?window:globalThis,root=>{
 const low=root.MafiaModelData||{},high={},decoded=new Map(),pending=new Map();
 let revision=0;
 const names=new Set(['sky','star','forest','fin','rabbit','amber','basic_vest','basic_coat','basic_cape','basic_explorer','hat_cap','hat_brim','hat_point','hat_top','pose_open','pose_middle']);
 const palette={sky:'#f4c59b',star:'#f4c69f',forest:'#f3c397',fin:'#f5c39b',rabbit:'#f3c49d',amber:'#f2c29b'};
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),rgb=h=>{const v=parseInt(h.replace('#',''),16);return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]};
 const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2],dyeBase=lum(rgb('#b95848'));
 const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,q)=>a.map(v=>v*q),mix=(a,b,w)=>a.map((v,i)=>v+(b[i]-v)*w),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>mul(a,1/(Math.hypot(...a)||1));
 const decode64=s=>{const raw=typeof atob==='function'?atob(s):Buffer.from(s,'base64').toString('binary');return Uint8Array.from(raw,c=>c.charCodeAt(0))};
 function decodeModel(name,lod){
  const effective=lod==='hi'&&high[name]?'hi':'lo',key=name+':'+effective;
  if(decoded.has(key))return decoded.get(key);
  const source=effective==='hi'?high[name]:low[name];if(!source)return null;
  const result={};
  for(const [group,g] of Object.entries(source)){
   const raw=decode64(g.v),inds=decode64(g.i),dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),di=new DataView(inds.buffer,inds.byteOffset,inds.byteLength);
   if(raw.length!==g.count*13||inds.length%6!==0||!Number.isInteger(g.count)||g.count>65535)throw Error('Invalid model payload '+name);
   const v=new Float32Array(g.count*11),idx=new Uint16Array(inds.length/2);
   for(let i=0;i<g.count;i++){
    const o=i*13,k=i*11,packed=dv.getUint8(o+12);
    v[k]=dv.getInt16(o,true)/10000;v[k+1]=dv.getInt16(o+2,true)/10000;v[k+2]=dv.getInt16(o+4,true)/10000;
    v[k+3]=dv.getInt8(o+6)/127;v[k+4]=dv.getInt8(o+7)/127;v[k+5]=dv.getInt8(o+8)/127;
    v[k+6]=dv.getUint8(o+9)/255;v[k+7]=dv.getUint8(o+10)/255;v[k+8]=dv.getUint8(o+11)/255;v[k+9]=packed&3;v[k+10]=(packed>>2)/63;
   }
   for(let i=0;i<idx.length;i++){idx[i]=di.getUint16(i*2,true);if(idx[i]>=g.count)throw Error('Invalid model index '+name)}
   result[group]={v,idx};
  }
  decoded.set(key,result);return result;
 }
 const parts=look=>look.theme?[look.theme]:['basic_'+look.outfit,...(look.hat==='none'?[]:['hat_'+look.hat])];
 function installHigh(name,data){if(!names.has(name)||name.startsWith('pose_')||!data)return;high[name]=data;decoded.delete(name+':hi');revision++}
 function request(look){
  if(typeof root.fetch!=='function')return Promise.resolve();
  return Promise.all(parts(look).map(name=>{
   if(!names.has(name)||high[name])return null;
   if(pending.has(name))return pending.get(name);
   const task=root.fetch('/models/'+name+'.json?v=0.5.45',{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('Model unavailable');return r.json()}).then(data=>installHigh(name,data)).catch(()=>{}).finally(()=>pending.delete(name));
   pending.set(name,task);return task;
  }));
 }
 function rotationBetween(a,b){
  const u=norm(a),v=norm(b),d=clamp(dot(u,v),-1,1);let axis=cross(u,v),s=Math.hypot(...axis);
  if(s<1e-5){if(d>0)return p=>p;axis=norm(cross(u,Math.abs(u[1])<.8?[0,1,0]:[1,0,0]));return p=>sub(mul(axis,2*dot(axis,p)),p)}
  axis=mul(axis,1/s);return p=>add(add(mul(p,d),mul(cross(axis,p),s)),mul(axis,dot(axis,p)*(1-d)));
 }
 function bone(fromA,fromB,toA,toB){
  const original=sub(fromB,fromA),target=sub(toB,toA),u=norm(original),spin=rotationBetween(original,target),scale=clamp(Math.hypot(...target)/(Math.hypot(...original)||1),.65,1.7);
  return {point:p=>{const q=sub(p,fromA);return add(toA,spin(add(q,mul(u,dot(q,u)*(scale-1)))))},normal:spin};
 }
 function xRotation(p,angle){return [p[0],p[1]*Math.cos(angle)-p[2]*Math.sin(angle),p[1]*Math.sin(angle)+p[2]*Math.cos(angle)]}
 function limb(side,pose,weight,walk){
  const shoulder=[side*.216,1.116,-.001],elbow=[side*.37,.90,-.005],wrist=[side*.45,.737,.016];
  if(!pose){
   const a=-side*walk*.48;const t={point:p=>add(shoulder,xRotation(sub(p,shoulder),a)),normal:p=>xRotation(p,a)};
   return {sleeve:t,hand:t,gesture:null};
  }
  const e=add(elbow,mul(sub(pose.elbow,[side*.38,.74,0]),weight)),w=add(wrist,mul(sub(pose.hand,[side*.37,.52,.045]),weight));
  const upper=bone(shoulder,elbow,shoulder,e),lower=bone(elbow,wrist,e,w);
  return {sleeve:{point:p=>mix(upper.point(p),lower.point(p),clamp((.965-p[1])/.14,0,1)),normal:(n,p)=>norm(mix(upper.normal(n),lower.normal(n),clamp((.965-p[1])/.14,0,1)))},hand:lower,gesture:weight>.4&&['open','middle'].includes(pose.style)?{style:pose.style,wrist:w}:null};
 }
 const identity={point:p=>p,normal:p=>p};
 function append(out,look,{detail=.72,x=0,y=0,z=0,angle=0,walk=0,gesture=null,primary='#b95848',skin='#edc39b'}={}){
  const c=Math.cos(angle),s=Math.sin(angle),col=rgb(primary),skinCol=rgb(look.theme?(palette[look.theme]||skin):skin),l=limb(-1,gesture?.left,gesture?.weight||0,walk),r=limb(1,gesture?.right,gesture?.weight||0,walk);
  const legs=side=>{const hip=[side*.145,.58,0],a=side*walk*.43;return {point:p=>{const q=add(hip,xRotation(sub(p,hip),a));q[1]=Math.max(.014,q[1]);return q},normal:p=>xRotation(p,a)}};
  let count=0;
  function emit(g,transform=identity,forceSkin=false){
   // Transform indexed vertices once, expand the renderer's existing interleaved
   // stream only afterwards. The rig never influences material or secret state.
   const {v,idx}=g,packed=new Float32Array(v.length/11*10);
   for(let i=0,j=0;i<v.length;i+=11,j+=10){
    const rest=[v[i],v[i+1],v[i+2]],p=transform.point(rest),n=transform.normal([v[i+3],v[i+4],v[i+5]],rest);
    const colorTag=v[i+9],ao=.16+.84*v[i+10];
    // Primary-dyed seams and fabric retain relative shade across every selectable colour.
    const source=[v[i+6],v[i+7],v[i+8]],dye=clamp(lum(source)/dyeBase,.62,1.38);
    let color=forceSkin?skinCol:!look.theme&&colorTag===1?col.map(c=>dye<1?c*dye:c+(1-c)*(dye-1)*.75):!look.theme&&colorTag===2?skinCol:source;
    packed[j]=x+p[0]*c+p[2]*s;packed[j+1]=y+p[1];packed[j+2]=z-p[0]*s+p[2]*c;
    packed[j+3]=n[0]*c+n[2]*s;packed[j+4]=n[1];packed[j+5]=-n[0]*s+n[2]*c;
    packed[j+6]=color[0]*ao;packed[j+7]=color[1]*ao;packed[j+8]=color[2]*ao;packed[j+9]=0;
   }
   for(const k of idx){const j=k*10;out.push(packed[j],packed[j+1],packed[j+2],packed[j+3],packed[j+4],packed[j+5],packed[j+6],packed[j+7],packed[j+8],packed[j+9])}
   count+=idx.length/3;
  }
  const lod=detail>=.95?'hi':'lo';
  for(const name of parts(look)){
   const model=decodeModel(name,lod);if(!model)continue;
   for(const [group,g] of Object.entries(model)){
    if(group==='armL')emit(g,l.sleeve);
    else if(group==='armR')emit(g,r.sleeve);
    else if(group==='legL')emit(g,legs(-1));
    else if(group==='legR')emit(g,legs(1));
    else if(group==='handL'||group==='handR'){
     const side=group==='handL'?-1:1,b=side<0?l:r;
     if(!b.gesture)emit(g,b.hand);
     else{
      const pose=decodeModel('pose_'+b.gesture.style,'lo');
      if(!pose){emit(g,b.hand);continue}
      // Palm up, fingers point upward. The right and left custom hand meshes
      // are mirrored; the singled-out middle finger is actual geometry.
      const anchor=b.gesture.wrist;for(const hand of Object.values(pose))emit(hand,{point:p=>add(anchor,[p[0]*side,p[1],p[2]]),normal:n=>[n[0]*side,n[1],n[2]]},true);
     }
    }else emit(g);
   }
  }
  return count;
 }
 function info(name,lod){const d=decodeModel(name,lod);return d?Object.values(d).reduce((sum,g)=>sum+g.idx.length/3,0):0}
 return {append,request,installHigh,info,revision:()=>revision,has:name=>!!low[name]};
});
