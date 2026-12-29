'use strict';
/* Original low-poly scene. Rendering uses WebGL directly; no external assets or engine downloads. */
(function(){
const villageLayout=window.MafiaVillage,effects=window.MafiaEffects,appearance=window.MafiaAppearance,social=window.MafiaSocial;
const PI=Math.PI,TAU=PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const rgb=h=>{const v=parseInt(h.replace('#',''),16);return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]};
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function lookAt(eye,at){const z=norm(sub(eye,at)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
function ortho(w,h,n,f){return new Float32Array([2/w,0,0,0,0,2/h,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1])}
function project(m,p,w,h){const x=m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],y=m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13];return [(x*.5+.5)*w,(.5-y*.5)*h]}
const rotation=(p,a)=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
const offset=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
class Mesh{
 constructor(){this.data=[];this.chunks=[]}
 finish(){const size=this.data.length+this.chunks.reduce((n,c)=>n+c.length,0),out=new Float32Array(size);out.set(this.data);let k=this.data.length;for(const c of this.chunks){out.set(c,k);k+=c.length}return out}
 face(points,color,em=0){const c=typeof color==='string'?rgb(color):color;for(let i=1;i<points.length-1;i++){const a=points[0],b=points[i],d=points[i+1],n=norm(cross(sub(b,a),sub(d,a)));for(const p of [a,b,d])this.data.push(...p,...n,...c,em)}}
 box(x,y,z,w,h,d,color,a=0,em=0){const q=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,0,d/2],[-w/2,0,d/2],[-w/2,h,-d/2],[w/2,h,-d/2],[w/2,h,d/2],[-w/2,h,d/2]].map(p=>offset(rotation(p,a),x,y,z));for(const f of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])this.face(f.slice().reverse().map(i=>q[i]),color,em)}
 bevelBox(x,y,z,w,h,d,r,color,a=0){
  r=Math.min(r,w*.42,d*.42,h*.44);const bevel=Math.min(r,h*.24);
  const ring=(ww,dd,yy,rr)=>[[-ww/2+rr,-dd/2],[ww/2-rr,-dd/2],[ww/2,-dd/2+rr],[ww/2,dd/2-rr],[ww/2-rr,dd/2],[-ww/2+rr,dd/2],[-ww/2,dd/2-rr],[-ww/2,-dd/2+rr]].map(([u,v])=>offset(rotation([u,yy,v],a),x,y,z));
  const corners=[ring(w-2*bevel,d-2*bevel,0,Math.max(r-bevel*.5,.001)),ring(w,d,bevel,r),ring(w,d,h-bevel,r),ring(w-2*bevel,d-2*bevel,h,Math.max(r-bevel*.5,.001))];
  for(let k=0;k<3;k++)for(let i=0;i<8;i++){const j=(i+1)%8,l=corners[k],u=corners[k+1];this.face([l[j],l[i],u[i],u[j]],color)}
  this.face(corners[0],color);this.face([...corners[3]].reverse(),color);
 }
 cyl(x,y,z,r1,r2,h,color,n=12,a=0,em=0,transform=null){const lo=[],hi=[];for(let i=0;i<n;i++){const v=a+i*TAU/n;let l=[Math.cos(v)*r1,0,Math.sin(v)*r1],u=[Math.cos(v)*r2,h,Math.sin(v)*r2];lo.push(offset(transform?transform(l):l,x,y,z));hi.push(offset(transform?transform(u):u,x,y,z))}for(let i=0;i<n;i++){let j=(i+1)%n;this.face([lo[j],lo[i],hi[i],hi[j]],color,em)}this.face([...hi].reverse(),color,em);this.face(lo,color,em)}
 ball(x,y,z,rx,ry,rz,color,em=0,n=10,lat=5,a=0,tilt=0){
  const rings=[],normals=[],co=Math.cos(tilt),si=Math.sin(tilt),c=rgb(color);
  const spin=p=>rotation([p[0]*co-p[1]*si,p[0]*si+p[1]*co,p[2]],a);
  for(let i=0;i<=lat;i++){const p=PI*i/lat,ring=[],ns=[];for(let j=0;j<n;j++){const v=TAU*j/n,u=[Math.cos(v)*Math.sin(p),Math.cos(p),Math.sin(v)*Math.sin(p)];ring.push(offset(spin([u[0]*rx,u[1]*ry,u[2]*rz]),x,y,z));ns.push(norm(spin([u[0]/rx,u[1]/ry,u[2]/rz])))}rings.push(ring);normals.push(ns)}
  const tri=(a,b,d,na,nb,nd)=>{for(const [p,n] of [[a,na],[b,nb],[d,nd]])this.data.push(...p,...n,...c,em)};
  for(let i=0;i<lat;i++)for(let j=0;j<n;j++){let k=(j+1)%n;tri(rings[i][j],rings[i][k],rings[i+1][k],normals[i][j],normals[i][k],normals[i+1][k]);tri(rings[i][j],rings[i+1][k],rings[i+1][j],normals[i][j],normals[i+1][k],normals[i+1][j])}
 }
 ring(x,y,z,r,w,color,n=48,em=0){for(let i=0;i<n;i++){const a=i*TAU/n,b=(i+1)*TAU/n;this.face([[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*(r+w),y,z+Math.sin(b)*(r+w)],[x+Math.cos(a)*(r+w),y,z+Math.sin(a)*(r+w)]],color,em)}}
 roof(x,y,z,w,d,h,color,a=0){const q=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,0,d/2],[-w/2,0,d/2],[0,h,-d/2],[0,h,d/2]].map(p=>offset(rotation(p,a),x,y,z));for(const f of [[0,1,4],[2,3,5],[0,4,5,3],[4,1,2,5],[0,3,2,1]])this.face(f.slice().reverse().map(i=>q[i]),color)}
}
const HOUSE_WALLS=['#e3ccb0','#c2cebb','#d9bb93','#d4c0b8','#c5d3c8','#d9c2a0'];
const HOUSE_ROOFS=['#b16a52','#578575','#96654e','#6d8782','#ac874e','#7c627c'];
const DOOR_W=1.06,DOOR_H=1.80;
function house(m,home){
 const {x,z,w,d,h,angle:a,slot}=home,wall=HOUSE_WALLS[slot%HOUSE_WALLS.length],roof=HOUSE_ROOFS[slot%HOUSE_ROOFS.length];
 const p=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,0,z),box=(xx,yy,zz,ww,hh,dd,c,em=0)=>{m.box(...p(xx,yy,zz),ww,hh,dd,c,a,em)};
 // Hollow front entry, timber walls, a deep shadow behind the opening and a separate moving door.
 m.bevelBox(...p(0,.025,0),w+.20,.12,d+.20,.10,'#857b65',a);box(0,.145,-d/2+.10,w,h-.12,.20,wall);
 box(-w/2+.10,.125,0,.20,h-.10,d,wall);box(w/2-.10,.125,0,.20,h-.10,d,wall);
 // Low stone course, corner posts and windows on the sides seen from the plaza camera.
 for(const sign of [-1,1]){
  box(sign*(w/2+.008),.145,0,.10,.18,d,'#a6977d');
  for(const zz of [-d/2+.12,d/2-.12])box(sign*(w/2+.014),.29,zz,.095,h-.29,.15,'#88705a');
  box(sign*(w/2+.035),1.00,-.14,.10,.57,.67,'#735b47');
  box(sign*(w/2+.093),1.05,-.14,.027,.46,.53,'#d5b97e',.42);
  box(sign*(w/2+.117),1.05,-.14,.033,.46,.036,'#735b47');
  box(sign*(w/2+.121),1.265,-.14,.03,.035,.53,'#735b47');
 }
 box(0,.145,-d/2-.005,w,.18,.09,'#a6977d');
 box(0,1.03,-d/2-.035,.63,.54,.08,'#745b46');
 box(0,1.075,-d/2-.084,.50,.42,.026,'#d2b479',.36);
 box(0,1.075,-d/2-.105,.036,.42,.03,'#745b46');box(0,1.27,-d/2-.105,.50,.033,.03,'#745b46');
 const wing=(w-DOOR_W)/2;
 box(-(DOOR_W/2+wing/2),.125,d/2-.07,wing,h-.10,.19,wall);
 box(DOOR_W/2+wing/2,.125,d/2-.07,wing,h-.10,.19,wall);
 box(0,.125+DOOR_H,d/2-.07,DOOR_W,Math.max(.1,h-.01-DOOR_H),.19,wall);
 box(0,.125,-.37,w-.42,h-.32,.10,'#374038');
 const t=p(0,h+.025,0),rw=w+.46,rd=d+.46,rh=h*.46;m.roof(...t,rw,rd,rh,roof,a);
 // Layered roof shingles are static geometry. Each small quadrilateral follows
 // the real roof pitch, so silhouettes and the house-entry collision stay intact.
 const shades=[.96,1.01,1.045,.975],shade=(hex,f)=>rgb(hex).map(v=>clamp(v*f,0,1));
 for(const side of [-1,1])for(let row=0;row<5;row++)for(let tile=0;tile<5;tile++){
  const x1=side*(rw*.5)*(row/5),x2=side*(rw*.5)*((row+1)/5-.012);
  const z1=-rd*.5+rd*(tile/5)+.013,z2=-rd*.5+rd*((tile+1)/5)-.013;
  const at=(xx,zz)=>p(xx,h+.047+rh*(1-Math.abs(xx)/(rw*.5)),zz);
  const q=[at(x1,z1),at(x2,z1),at(x2,z2),at(x1,z2)];
  m.face(side>0?q.slice().reverse():q,shade(roof,shades[(row*5+tile*3+home.slot)%4]));
 }
 box(0,h+rh+.035,0,.11,.075,rd+.10,roof);
 box(-rw*.5,h-.025,0,.12,.10,rd+.08,'#6e5140');box(rw*.5,h-.025,0,.12,.10,rd+.08,'#6e5140');
 box(-DOOR_W/2-.045,.12,d/2+.035,.075,DOOR_H+.10,.10,'#675039');
 box(DOOR_W/2+.045,.12,d/2+.035,.075,DOOR_H+.10,.10,'#675039');
 box(0,DOOR_H+.13,d/2+.035,DOOR_W+.15,.075,.10,'#675039');
 const windowX=w*.36;
 // Warm windows face the plaza; taller glass set into the side panels provides visible night lights.
 for(const sign of [-1,1]){
  m.bevelBox(...p(sign*windowX,.98,d/2+.027),.48,.54,.10,.045,'#6e543c',a);
  box(sign*windowX,1.02,d/2+.092,.36,.43,.035,'#f0d18f',.64);
  box(sign*windowX,1.00,d/2+.134,.045,.46,.025,'#6c5b44');box(sign*windowX,1.23,d/2+.134,.37,.045,.025,'#6c5b44');
  box(sign*(w/2-.07),.15,d/2+.065,.11,h-.14,.085,'#78634a');
 }
 box(0,h-.06,d/2+.04,w,.13,.12,'#78634a');
 box(w*.30,h+.17,-d*.15,.30,.70,.31,'#94745d');box(w*.30,h+.84,-d*.15,.40,.12,.40,'#584c40');
 // A small porch and two steps mark the walkable entrance.
 m.bevelBox(...p(0,.045,d/2+.23),1.29,.065,.49,.045,'#a79a78',a);m.bevelBox(...p(0,.11,d/2+.11),1.15,.065,.27,.025,'#bfb29a',a);
}
function houseDoor(m,home,open=0){
 const a=home.angle,hinge=[-DOOR_W/2,0,home.d/2+.065],turn=open*PI*.455;
 const center=offset(rotation([DOOR_W/2,0,0],turn),...hinge);
 const p=offset(rotation(center,a),home.x,.125,home.z);
 m.box(...p,DOOR_W-.045,DOOR_H-.035,.085,'#79563a',a+turn);
 const rail=offset(rotation([.35,0,.07],turn),...hinge),handle=offset(rotation(rail,a),home.x,.125+.88,home.z);
 m.box(...handle,.095,.08,.095,'#dab56b',a+turn,.35);
 const bar=offset(rotation([DOOR_W/2,0,.055],turn),...hinge),railPoint=offset(rotation(bar,a),home.x,.125+.35,home.z);
 m.box(...railPoint,DOOR_W-.14,.10,.045,'#a17a4f',a+turn);
}
function tree(m,x,z,h=2.5,tone='#346b53'){
 m.cyl(x,.05,z,.16,.11,h*.63,'#78543b',9);
 m.cyl(x,h*.32,z,h*.36,h*.045,h*.56,tone,9,.28);
 m.cyl(x,h*.56,z,h*.29,h*.025,h*.49,'#54815d',9,.12);
 m.cyl(x,h*.76,z,h*.20,.012,h*.38,'#6d9767',9,.3);
}
function lamp(m,x,z){m.cyl(x,0,z,.16,.12,.17,'#4d5146',8);m.cyl(x,.15,z,.07,.045,1.65,'#66513c',8);m.box(x,1.69,z,.33,.38,.33,'#f5c878',0,.9);m.roof(x,2.07,z,.43,.44,.21,'#5b4634');m.box(x,1.62,z,.4,.11,.4,'#755c42')}
function makeVillage(){const m=new Mesh();m.cyl(0,-.84,0,10.1,10.35,.67,'#5b5845',64);m.cyl(0,-.17,0,10.35,10.14,.18,'#809660',64);m.cyl(0,.015,0,6.45,6.45,.035,'#aaa08b',64);m.ring(0,.055,0,6.05,.4,'#d4c29b');m.ring(0,.057,0,3.4,.065,'#776c54');
 // Hand-laid radial stone paving and bronze inlays give the village a distinctive arena.
 for(let ring=0;ring<4;ring++){const rad=2.0+ring*.99,n=12+ring*9;for(let i=0;i<n;i++){const a=(i+.5*(ring%2))*TAU/n,arc=TAU*rad/n;const col=['#b8aa92','#c8bba6','#bcae97','#ada18b'][((i*13+ring*7)%4)];m.bevelBox(Math.cos(a)*rad,.048,Math.sin(a)*rad,arc*.86,.024,.69,.018,col,-a+PI/2)}}
 for(let i=0;i<12;i++){const a=i*TAU/12;let x=Math.cos(a)*3.43,z=Math.sin(a)*3.43;m.box(x,.079,z,.3,.019,.06,'#e2c98d',-a+PI/2)}

 for(let i=0;i<22;i++){const a=i*TAU/22;const x=Math.cos(a)*5.8,z=Math.sin(a)*5.8;m.box(x,.055,z,.72,.04,.23,i%2?'#b7ac90':'#c9bea2',-a+PI/2)}
 m.cyl(0,.068,0,1.73,1.67,.14,'#6e6557',24);m.cyl(0,.208,0,1.67,1.57,.045,'#dbc39a',24);m.cyl(0,.253,0,1.56,1.51,.14,'#ad9672',24);m.cyl(0,.393,0,1.51,1.38,.050,'#796a54',36);m.ring(0,.444,0,1.02,.10,'#e7cc8d');m.ring(0,.444,0,.38,.045,'#e7cc8d');for(let i=0;i<8;i++){const a=i*TAU/8;m.box(Math.cos(a)*.73,.446,Math.sin(a)*.73,.29,.015,.055,'#e7cc8d',-a)}
 // Eleven original cottages with clear radial walkways; every doorway faces the plaza.
 for(const home of villageLayout.homes){
  const hs=home.angle,sh=offset(rotation([.12,0,-.18],hs),home.x,0,home.z);
  m.ball(sh[0]+.16,.010,sh[2]-.15,home.w*.65,.012,home.d*.65,'#71865a',0,16,3,hs);
  m.ball(sh[0]+.11,.021,sh[2]-.12,home.w*.56,.009,home.d*.55,'#627650',0,16,3,hs);
  house(m,home);
  const a=home.theta,facade=villageLayout.R-home.d/2;
  for(let r=6.55;r<facade-.15;r+=.34)m.box(Math.cos(a)*r,.045,Math.sin(a)*r,1.08,.035,.30,'#b4aa8b',-a+PI/2);
  // All scenery stays BETWEEN approaches, never across a player's path.
  const gap=a+PI/villageLayout.N;
  lamp(m,Math.cos(gap)*6.83,Math.sin(gap)*6.83);
  const gx=Math.cos(gap)*7.55,gz=Math.sin(gap)*7.55;
  for(let j=0;j<3;j++){
   const t=gap+(j-1)*.04,rr=7.43+(j%2)*.2,px=Math.cos(t)*rr,pz=Math.sin(t)*rr;
   m.ball(px,.10,pz,.15,.12,.11,['#859d60','#a0ac68','#637c50'][j],0,7,4);
   if(j===1)m.ball(px,.22,pz,.055,.055,.046,'#c3aa68',0,6,3);
  }
  m.ball(gx+.16,.10,gz-.11,.17,.09,.12,'#a29d85',0,7,3);

  if(home.slot%2===0){
   tree(m,Math.cos(gap)*9.03,Math.sin(gap)*9.03,1.85,'#3d7055');
   m.ball(Math.cos(gap)*8.05,.28,Math.sin(gap)*8.05,.46,.31,.46,'#557953',0,7,4);
  }else{
   const bx=Math.cos(gap)*8.05,bz=Math.sin(gap)*8.05,b=-gap+PI/2;
   m.box(bx,.18,bz,1.08,.18,.42,'#9f7a4d',b);
   m.box(bx,.06,bz,.82,.12,.36,'#66503b',b);
   m.box(bx,.42,bz,.92,.22,.12,'#876543',b);
  }
 }
 return new Float32Array(m.data)
}
// 3D arm joints and articulated hands, shared by plaza characters and private miniatures.
function armSegment(m,from,to,r1,r2,color){
 const delta=sub(to,from),length=Math.hypot(...delta);if(length<.002)return;
 const axis=norm(delta),u=norm(cross(Math.abs(axis[2])>.92?[1,0,0]:[0,0,1],axis)),v=cross(axis,u);
 m.cyl(...from,r1,r2,length,color,8,0,0,q=>q.map((_,i)=>u[i]*q[0]+axis[i]*q[1]+v[i]*q[2]));
}
function animatedArm(m,local,b,ball,side,pose,weight,coat,skin){
 const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*weight),shoulder=[side*.34,.93,0];
 const elbow=mix([side*.38,.74,0],pose.elbow),hand=mix([side*.37,.52,.045],pose.hand);
 armSegment(m,local(...shoulder),local(...elbow),.135,.12,coat);
 ball(...elbow,.12,.115,.12,coat);
 armSegment(m,local(...elbow),local(...hand),.12,.095,coat);
 const [x,y,z]=hand;
 if(pose.style==='middle'&&weight>.42){
  // A palm/fist with four curled fingers and exactly one raised central finger.
  // Exaggerate the fingertip slightly for the small landscape plaza camera.
  b(x,y-.105,z,.33,.25,.22,skin);
  for(const dx of [-.11,-.025,.065,.135])ball(x+dx,y+.015,z+.08,.053,.073,.067,skin);
  ball(x-.145,y-.025,z+.07,.074,.10,.068,skin);
  const height=.30*weight;
  b(x+.015,y+.07,z,.092,height,.115,skin);
  ball(x+.015,y+.07+height,z,.05,.055,.06,skin);
 }else if(pose.style==='open'&&weight>.45){
  b(x,y-.095,z,.25,.22,.115,skin);
  for(const dx of [-.09,-.03,.03,.09])b(x+dx,y+.09,z,.047,.11+.065*(1-Math.abs(dx)*5),.09,skin);
  ball(x+side*.145,y+.01,z,.055,.086,.055,skin);
 }else ball(...hand,.125,.125,.125,skin);
}
// Unified toy-like avatar silhouettes. Public cosmetics only; no role lookups.
const THEME_MATERIALS={
 sky:{hair:'#67402e',main:'#4c7491',shirt:'#e2ac47',pants:'#4c7392',shoe:'#e7d5b6',sleeve:'#e3b047',trim:'#f3e5cf'},
 star:{hair:'#302a2a',main:'#e3a729',shirt:'#a6312d',pants:'#464140',shoe:'#9e3331',sleeve:'#e5ad35',trim:'#f2d6a0'},
 forest:{hair:'#64442f',main:'#637b44',shirt:'#6b8248',pants:'#566c3e',shoe:'#e9d8b6',sleeve:'#687e45',trim:'#e6cf9e'},
 fin:{hair:'#853c36',main:'#aa443c',shirt:'#8c3731',pants:'#3f4144',shoe:'#9f4038',sleeve:'#a6473e',trim:'#eddfc4'},
 rabbit:{hair:'#2c2b30',main:'#8962a5',shirt:'#8962a5',pants:'#444043',shoe:'#865b9f',sleeve:'#8e65ac',trim:'#f0dfc6'},
 amber:{hair:'#c17d39',main:'#ce923f',shirt:'#785237',pants:'#624831',shoe:'#d7b88d',sleeve:'#e7d6b4',trim:'#e9d4ac'}
};
function clothPanel(m,local,x0,x1,y0,y1,z,bow,col,topScale=1){
 const rows=4,cols=6,points=[];
 for(let j=0;j<=rows;j++){
  const v=j/rows,w=1+(topScale-1)*v,row=[];
  for(let k=0;k<=cols;k++){
   const u=k/cols,xx=(x0+x1)/2+(u-.5)*(x1-x0)*w;
   row.push(local(xx,y0+(y1-y0)*v,z-bow*(Math.abs(xx)/.38)**2));
  }points.push(row);
 }
 for(let j=0;j<rows;j++)for(let k=0;k<cols;k++)m.face([points[j][k],points[j][k+1],points[j+1][k+1],points[j+1][k]],col);
}
function jacketShell(m,local,bottom,top,color){
 const levels=[[bottom,.405,.385],[bottom+(top-bottom)*.17,.402,.38],[bottom+(top-bottom)*.61,.374,.342],[top,.305,.284]],n=20,rings=[];
 for(const [y,xr,zr] of levels){
  const row=[];for(let i=0;i<=n;i++){const a=.57+(Math.PI*2-1.14)*i/n;row.push(local(Math.sin(a)*xr,y,Math.cos(a)*zr));}rings.push(row);
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++)m.face([rings[j][i+1],rings[j][i],rings[j+1][i],rings[j+1][i+1]],color);
}
function buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false){
 const look=appearance.normalize(p.appearance,i),theme=look.theme,ca=appearance.option('color',look.color).hex,skin=appearance.option('skin',look.skin).hex;
 const a=angle+(gesture?.turn||0),y=raised?.44:.082;
 const pal=THEME_MATERIALS[theme]||{hair:'#594035',main:ca,shirt:ca,pants:'#554d42',shoe:'#534332',sleeve:ca,trim:'#ddd0b0'};
 const {hair,main,shirt,pants,shoe,sleeve,trim}=pal;
 if(!mini){
  if(walking)m.cyl(x,y-.009,z,.34,.34,.012,'#776d59',14);
  else{
   m.cyl(x,y-.028,z,.69,.68,.050,'#756956',24);
   m.cyl(x,y+.022,z,.68,.62,.033,'#aaa08a',24);
   // Two low, wide contact-shadow ellipses soften the meeting with the plinth.
   if(p.alive){m.cyl(x,y+.057,z,.43,.43,.009,'#847967',22);m.cyl(x,y+.067,z,.30,.30,.007,'#776b59',18)}
  }
 }
 if(!mini&&!walking&&(selected||isMe))m.ring(x,y+.08,z,.58,.088,selected?'#ffe4a5':'#cdeaaf',32,.62);
 if(!p.alive){
   m.bevelBox(x,y+.055,z,.80,.13,.53,.065,'#6b746a',a);
   m.bevelBox(x,y+.17,z,.56,.58,.29,.05,'#929c91',a);
   m.ball(x,y+.74,z,.275,.23,.15,'#a1aaa0',0,10,5,a);
   const front=offset(rotation([0,.38,.156],a),x,y,z);m.box(...front,.30,.065,.026,'#c8c9b8',a);
   const crossP=offset(rotation([0,.28,.157],a),x,y,z);m.box(...crossP,.065,.31,.026,'#c8c9b8',a);return [x,y+1.10,z]
 }
 m.bodyStart=m.data.length;
 const stride=walking?Math.sin(time*13+i*.7)*.17:0,stepL=Math.max(0,stride)*.45,stepR=Math.max(0,-stride)*.45;
 const bob=walking?Math.abs(Math.sin(time*13+i*.7))*.065:Math.sin(time*2+i*1.37)*.018,base=y+bob+.058+(gesture?.bounce||0);
 const local=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,base,z);
 const b=(xx,yy,zz,w,h,d,c,em=0)=>m.box(...local(xx,yy,zz),w,h,d,c,a,em);
 const soft=(xx,yy,zz,w,h,d,c,r=.035)=>m.bevelBox(...local(xx,yy,zz),w,h,d,r,c,a);
 const ball=(xx,yy,zz,rx,ry,rz,c,em=0,tilt=0,n=10,lat=5)=>m.ball(...local(xx,yy,zz),rx,ry,rz,c,em,n,lat,a,tilt);
 const tube=(xx,yy,zz,r1,r2,h,c,n=12)=>m.cyl(...local(xx,yy,zz),r1,r2,h,c,n,a);
 // Rounded shoes, cuffs, legs, and gently tapered torso share a single readable scale.
 for(const side of [-1,1]){
  const step=side<0?stepL:stepR,d=side<0?stride:-stride;
  soft(side*.165,.025+step,.065+d,.31,.080,.40,theme?trim:'#6b5642',.05);
  ball(side*.165,.145+step,.075+d,.160,.122,.212,shoe,0,0,10,5);
  if(theme==='sky'||theme==='rabbit'||theme==='fin')soft(side*.165,.135+step,.155+d,.23,.035,.11,trim,.012);
  ball(side*.155,.305+step,d*.55,.155,.225,.145,pants,0,0,10,5);
  if(theme==='sky')soft(side*.156,.18+step,d*.55,.29,.075,.285,'#aac0c7',.04);
 }
 tube(0,.40,0,.365,.30,.53,shirt,16);
 ball(0,.77,-.012,.355,.24,.235,shirt,0,0,12,6);
 ball(0,.985,0,.115,.12,.11,skin,0,0,10,4);
 // Coat shapes sit over the base mesh without changing the hand animation coordinates.
 if(theme==='sky'){
  for(const yy of [.75,.86,.97])tube(0,yy-.035,0,.302,.290,.052,trim,14);
  tube(0,.40,0,.374,.353,.31,main,18);
  clothPanel(m,local,-.23,.23,.69,.875,.36,.17,main,.88);
  for(const side of [-1,1]){
   clothPanel(m,local,side*.145-.042,side*.145+.042,.86,.99,.265,.11,main);
   ball(side*.14,.848,.342,.030,.030,.018,'#d7a65e');
  }
  clothPanel(m,local,-.105,.13,.72,.815,.376,.15,'#6388a2',.95);
  clothPanel(m,local,.10,.32,.43,.54,.394,.16,'#6388a2',1);
 }else if(theme==='star'||look.outfit==='coat'&&!theme){
  const inner=theme==='star'?'#e28731':'#b19a6f';
  jacketShell(m,local,.27,.985,main);
  for(const side of [-1,1]){
   const lo=side<0?-.34:.15,hi=side<0?-.15:.34;
   clothPanel(m,local,lo,hi,.32,.935,.406,.14,main,.76);
   ball(side*.168,.936,.268,.095,.072,.063,theme==='star'?'#f2bd4d':trim,0,side*-.40);
   clothPanel(m,local,lo+.018,hi-.018,.50,.625,.425,.14,inner,.92);
   ball(side*.242,.598,.355,.021,.021,.014,trim);
  }
  soft(0,.46,.338,.30,.057,.034,'#453e36',.010);
  soft(0,.463,.359,.11,.048,.019,'#b6a68b',.008);
  if(theme==='star')starShape(m,local,.195,.81,.386,.051,.017,'#f3cb64');
 }else if(theme==='forest'){
  clothPanel(m,local,-.32,.32,.39,.84,.402,.18,'#825835',.73);
  for(const side of [-1,1]){
   clothPanel(m,local,side*.176-.04,side*.176+.04,.80,.99,.299,.11,'#ad8052',.9);
   ball(side*.176,.819,.352,.028,.028,.018,'#d6b16e');
   const lo=side<0?-.275:.03,hi=side<0?-.03:.275;
   clothPanel(m,local,lo,hi,.47,.63,.423,.18,'#9a6b42',.91);
   clothPanel(m,local,lo,hi,.620,.632,.427,.18,'#d0a26b');
  }
  soft(-.16,.625,.381,.027,.115,.027,'#bdc0a8',.006);
  ball(-.16,.76,.38,.05,.056,.020,'#a0a694');
  soft(.11,.625,.405,.026,.116,.025,'#c6b19a',.006);
  ball(.145,.73,.41,.05,.037,.020,'#76935c',0,.62);
 }else if(theme==='fin'||theme==='amber'){
  jacketShell(m,local,.405,.97,main);
  for(const side of [-1,1]){
   const lo=side<0?-.34:.105,hi=side<0?-.105:.34;
   clothPanel(m,local,lo,hi,.43,.92,.410,.15,theme==='fin'?'#e9dcc2':main,.9);
   clothPanel(m,local,lo,hi,.423,.477,.414,.15,main);
   clothPanel(m,local,lo+.04,hi-.04,.55,.577,.426,.15,trim);
  }
  for(const yy of [.55,.68,.81])ball(0,yy,.365,.022,.022,.016,trim);
  if(theme==='fin'){
   m.face([local(.12,.77,.39),local(.25,.77,.35),local(.185,.88,.375)],main);
   clothPanel(m,local,.12,.25,.752,.774,.419,.15,main);
  }else{
   ball(.195,.785,.385,.048,.038,.018,trim);
   for(const dx of [-.047,0,.047])ball(.195+dx,.837,.385-.13*(dx/.18)**2,.018,.021,.014,trim);
  }
 }else if(theme==='rabbit'){
  tube(0,.415,0,.373,.37,.06,trim,18);
  clothPanel(m,local,-.205,.205,.53,.68,.394,.17,'#a884ba',.90);
  for(const side of [-1,1])soft(side*.066,.76,.32,.034,.16,.043,trim,.010);
 }else if(look.outfit==='cape'){
  tube(0,.39,-.095,.43,.27,.59,main,12);
  ball(-.22,.90,.07,.22,.10,.20,'#4b4039');ball(.22,.90,.07,.22,.10,.20,'#4b4039');
  ball(0,.91,.284,.062,.060,.028,'#e4c47a');
 }else if(look.outfit==='explorer'){
  for(let j=0;j<4;j++)soft(-.18+j*.11,.86-j*.08,.235,.13,.075,.053,'#846044',.012);
  soft(.29,.44,.14,.23,.27,.27,'#9a7751',.035);
  soft(.29,.64,.18,.23,.065,.20,'#d1b485',.022);
 }else{
  for(const side of [-1,1])soft(side*.16,.48,.18,.25,.36,.15,main,.025);
  soft(0,.84,.20,.34,.08,.08,trim,.018);
  ball(0,.73,.271,.026,.026,.02,'#e9c68a');
 }
 if(gesture){
  animatedArm(m,local,b,ball,-1,gesture.left,gesture.weight,sleeve,skin);
  animatedArm(m,local,b,ball,1,gesture.right,gesture.weight,sleeve,skin);
 }else for(const side of [-1,1]){
  const d=side<0?-stride*.40:stride*.40;
  ball(side*.345,.765,d,.163,.221,.159,sleeve,0,side*.14);
  ball(side*.375,.603,d+.022,.143,.075,.142,trim);
  if(theme==='sky')ball(side*.35,.76,d,.164,.038,.160,trim);
  ball(side*.378,.535,d+.048,.126,.136,.127,skin);
 }
 // Long hair is behind the head and arms, and remains part of this original mesh.
 if(theme==='sky'){
  ball(0,1.29,-.22,.37,.39,.23,hair,0,0,12,6);
  for(const side of [-1,1]){
   ball(side*.32,1.19,-.14,.155,.37,.175,hair,0,-side*.13);
   ball(side*.40,.93,-.14,.165,.35,.16,'#744835',0,side*.19);
   ball(side*.37,.69,-.15,.13,.23,.13,hair,0,-side*.17);
  }
 }
 if(theme==='star'){
  ball(.27,1.42,-.21,.14,.16,.15,hair);
  ball(.39,1.17,-.20,.166,.33,.145,hair,0,.28);
  ball(.49,.98,-.19,.103,.18,.108,hair,0,-.22);
  starShape(m,local,.445,1.56,.07,.123,.052,'#efbc42');
 }
 if(theme==='forest'||theme==='rabbit'){
  ball(0,1.405,-.10,.475,.47,.405,main,0,0,14,7);
 }
 // Smoothly shaded large head with softly faceted hair locks.
 ball(0,1.365,.035,.392,.400,.363,skin,0,0,20,10);
 if(theme!=='forest'&&theme!=='rabbit')for(const side of [-1,1])ball(side*.376,1.34,.028,.071,.10,.088,skin);
 ball(0,1.56,-.022,.405,.251,.365,hair,0,0,16,8);
 for(const side of [-1,1])ball(side*.291,1.48,.005,.122,.19,.22,hair,0,-side*.24);
 for(const [xx,yy,zz,rx,ry,t] of [[-.257,1.56,.263,.135,.184,-.60],[-.073,1.57,.316,.152,.199,-.35],[.111,1.60,.306,.146,.167,.51],[.275,1.56,.223,.118,.17,.57]])ball(xx,yy,zz,rx,ry,.085,hair,0,t,12,7);
 const eye=theme==='star'?'#c48e2b':'#47352b';
 if(theme==='amber'){
  for(const side of [-1,1])ball(side*.133,1.33,.379,.066,.018,.015,eye,0,0,8,4);
  ball(0,1.19,.365,.063,.017,.018,'#976046');
 }else{
  for(const side of [-1,1]){
   ball(side*.138,1.352,.377,.049,.066,.022,eye,0,0,10,5);
   if(theme==='star')ball(side*.138-.008,1.37,.395,.012,.018,.010,'#fbe2a0',.12);
  }
  ball(0,1.205,.369,.050,gesture?.kind==='laugh'?.052:.016,.017,'#945d49');
  if(theme==='rabbit'){
   soft(-.026,1.175,.384,.046,.058,.028,'#fff1d3',.008);
   soft(.026,1.175,.384,.046,.058,.028,'#fff1d3',.008);
  }
 }
 // Six independent silhouettes; regular hats remain selectable for regular villagers.
 if(theme==='sky'){
  ball(0,1.754,-.012,.425,.188,.39,'#dfab42',0,0,14,6);
  ball(0,1.704,.334,.374,.055,.22,'#e6b750',0,0,12,4);
  ball(.33,1.755,.05,.038,.039,.025,'#658da6');
 }else if(theme==='fin'){
  ball(0,1.747,-.035,.426,.135,.373,'#a93834',0,-.11,14,6);
  tube(0,1.65,0,.36,.37,.07,'#8f302c',14);
  finShape(m,local,0,1.80,-.03,.27,.27,'#bb3939');
 }else if(theme==='forest'){
  for(const [yy,zz,size] of [[1.80,-.13,.20],[1.68,-.35,.17]])finShape(m,local,0,yy,zz,size,.18,'#d7ac54');
 }else if(theme==='rabbit'){
  ball(-.20,1.99,-.058,.108,.27,.093,'#f2e3d0',0,.20,10,6);
  ball(.21,2.015,-.065,.108,.28,.095,'#f2e3d0',0,-.25,10,6);
  ball(-.205,2.015,.019,.064,.184,.025,'#d9a3a6',0,.20,9,5);
  ball(.216,2.04,.020,.064,.193,.025,'#d9a3a6',0,-.25,9,5);
  soft(-.248,1.56,.259,.11,.028,.026,'#b797cc',.008);
 }else if(!theme)switch(look.hat){
  case 'brim':tube(0,1.61,0,.49,.45,.075,main,18);ball(0,1.77,-.01,.31,.185,.30,main,0,0,14,6);tube(0,1.70,0,.31,.30,.06,'#ddc08c',16);break;
  case 'cap':ball(0,1.73,-.035,.431,.17,.38,main,0,-.10,14,6);ball(0,1.65,.30,.34,.051,.17,main,0,0,12,4);break;
  case 'point':tube(0,1.61,0,.44,.41,.09,'#5d5246',16);tube(0,1.69,0,.33,.045,.39,main,14);break;
  case 'top':tube(0,1.61,0,.47,.45,.075,'#373b3b',18);tube(0,1.68,0,.30,.31,.41,main,16);tube(0,1.7,0,.31,.31,.06,'#d5b46f',16);break;
 }
 if(p.ready&&!mini)m.ring(x,y+.078,z,.69,.035,'#c3e5a8',28,.65);
 return [x,base+(theme==='rabbit'?2.40:look.hat==='top'||look.hat==='point'?2.18:theme==='forest'||theme==='fin'?2.17:1.98),z];
}
// Cache complete idle meshes, rather than rebuilding ellipsoids every frame.
// Only transforms are repeated for static villagers; walking and expressive
// arm gestures retain their articulated geometry. Bounded memory on mobile.
const idleMeshes=new Map(),worldMeshes=new Map(),IDLE_LIMIT=32,WORLD_LIMIT=28;
function avatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false,chunk=false){
 if(walking||gesture)return buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking,gesture,mini);
 const look=appearance.normalize(p.appearance,i),key=JSON.stringify([look,!!p.alive,!!p.ready,!!selected,!!isMe,!!raised,!!mini]);
 let cached=idleMeshes.get(key);
 if(!cached){
  const model=new Mesh(),anchor=buildAvatar(model,{...p,appearance:look},0,0,0,0,0,selected,isMe,raised,false,null,mini);
  cached={data:new Float32Array(model.data),anchor,bodyStart:model.bodyStart??Infinity};
  if(idleMeshes.size>=IDLE_LIMIT)idleMeshes.delete(idleMeshes.keys().next().value);
  idleMeshes.set(key,cached);
 }
 const {data,anchor,bodyStart}=cached,c=Math.cos(angle),q=Math.sin(angle),bob=p.alive?Math.sin(time*2+i*1.37)*.018:0;
 if(chunk){
  // Stable plaza characters don't need a million JS number pushes on every
  // frame. Store their packed world-space vertices and concatenate only when
  // a player actually changes position, appearance or state.
  const wk=key+'|'+x.toFixed(5)+'|'+z.toFixed(5)+'|'+angle.toFixed(5);
  let packed=worldMeshes.get(wk);
  if(!packed){
   packed=new Float32Array(data);
   for(let k=0;k<data.length;k+=10){packed[k]=x+data[k]*c+data[k+2]*q;packed[k+2]=z-data[k]*q+data[k+2]*c;packed[k+3]=data[k+3]*c+data[k+5]*q;packed[k+5]=-data[k+3]*q+data[k+5]*c}
   if(worldMeshes.size>=WORLD_LIMIT)worldMeshes.delete(worldMeshes.keys().next().value);worldMeshes.set(wk,packed);
  }
  m.chunks.push(packed);return [x,anchor[1],z];
 }
 for(let k=0;k<data.length;k+=10)m.data.push(x+data[k]*c+data[k+2]*q,data[k+1]+(k>=bodyStart?bob:0),z-data[k]*q+data[k+2]*c,data[k+3]*c+data[k+5]*q,data[k+4],-data[k+3]*q+data[k+5]*c,data[k+6],data[k+7],data[k+8],data[k+9]);
 return [x,anchor[1]+bob,z];
}
// Three-dimensional star and swept pointed fin are completely original primitives.
function starShape(m,local,x,y,z,r,d,color){
 const pts=Array.from({length:10},(_,i)=>{const v=Math.PI/2+i*Math.PI/5,rr=i%2?r*.48:r;return [x+Math.cos(v)*rr,y+Math.sin(v)*rr]});
 const front=pts.map(p=>local(...p,z+d/2)),back=pts.map(p=>local(...p,z-d/2));
 for(let i=0;i<10;i++){const j=(i+1)%10;m.face([local(x,y,z+d/2),front[i],front[j]],color);m.face([local(x,y,z-d/2),back[j],back[i]],color);m.face([back[i],back[j],front[j],front[i]],color)}
}
function finShape(m,local,x,y,z,h,d,col){
 const a=local(x-.078,y,z+d*.55),b=local(x+.078,y,z+d*.55),c=local(x-.052,y,z-d*.55),e=local(x+.052,y,z-d*.55),tip=local(x,y+h,z-d*.45),mid=local(x,y+h*.50,z+.025);
 for(const face of [[a,c,tip,mid],[b,mid,tip,e],[a,mid,b],[c,e,tip],[a,b,e,c]])m.face(face,col);
}
// Animated public life changes are built from the actual avatar mesh, never from a role.
// Tilt/sink the body, grow the tombstone; reverse for a genuine public revival.
function transformLife(m,start,x,y,z,heading,scale,tilt){
 const c=Math.cos(tilt),sn=Math.sin(tilt),a=Math.cos(heading),b=Math.sin(heading);
 function turn(px,py,pz){const localX=px*a-pz*b,localZ=px*b+pz*a,yy=py*c-localZ*sn,zz=py*sn+localZ*c;return [localX*a+zz*b,yy,-localX*b+zz*a]}
 for(let k=start;k<m.data.length;k+=10){
   const p=turn(m.data[k]-x,m.data[k+1]-y,m.data[k+2]-z),n=turn(m.data[k+3],m.data[k+4],m.data[k+5]);
   m.data[k]=x+p[0]*scale;m.data[k+1]=y+Math.max(0,p[1]*scale);m.data[k+2]=z+p[2]*scale;
   m.data[k+3]=n[0];m.data[k+4]=n[1];m.data[k+5]=n[2];
 }
}
function lifeAvatar(m,p,i,x,z,angle,time,selected,self,raised,transition,walking,reduced,gesture=null){
 if(!transition||reduced||time-transition.time>=1.8)return avatar(m,p,i,x,z,angle,time,selected,self,raised,walking,gesture,false,true);
 const t=clamp((time-transition.time)/1.8,0,1),y=raised?.44:.082,pose=effects.lifePose(t,p.alive),col=p.alive?'#e9f4b5':'#c58f88';
 if(pose.body>.015){const start=m.data.length;avatar(m,{...p,alive:true},i,x,z,angle,time,false,false,raised,false);transformLife(m,start,x,y,z,angle,pose.body,pose.tilt)}
 if(pose.grave>.015){const start=m.data.length;avatar(m,{...p,alive:false},i,x,z,angle,time,false,false,raised,false);transformLife(m,start,x,y,z,angle,pose.grave,0)}
 m.ring(x,y+.04,z,.64+t*.65,.07,col,32,.8);
 for(let k=0;k<8;k++){const v=k*TAU/8+t*1.6,r=.45+t*.58,yy=y+.12+(p.alive?t:1-t)*1.65;m.ball(x+Math.cos(v)*r,yy,z+Math.sin(v)*r,.045,.085,.045,col,.9,5,3)}
 if(p.alive&&t>.35){const r=.34+(1-t)*.22;m.cyl(x,y+.03,z,r,r*.48,.06,'#f2e9b0',18,0,.8)}
 return [x,y+(p.alive?2.02:1.10),z];
}
// A private gesture miniature is separate from physical movement, so a mafia
// never appears to leave home and the grave remains a grave for other viewers.
function miniGesture(m,p,i,anchor,heading,time,gesture){
 const [x,y,z]=anchor,start=m.data.length,scale=.76;
 avatar(m,{...p,alive:true,ready:false},i,x,z,heading,time,false,false,false,false,gesture,true);
 for(let k=start;k<m.data.length;k+=10){m.data[k]=x+(m.data[k]-x)*scale;m.data[k+1]=y+.12+(m.data[k+1]-.082)*scale;m.data[k+2]=z+(m.data[k+2]-z)*scale;}
}
// A small luminous 3D prop in the viewer's own scene. All props represent an
// accepted choice, not the result of the attack, investigation or protection.
function stroke(m,a,b,w,color){const d=sub(b,a),u=norm(cross(d,[0,0,1])),v=norm(cross(d,u));if(Math.hypot(...u)<.01)return;
 const ends=[a,b].map(p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([x,y])=>p.map((q,i)=>q+w*(x*u[i]+y*v[i]))));
 for(let k=0;k<4;k++)m.face([ends[0][k],ends[0][(k+1)%4],ends[1][(k+1)%4],ends[1][k]],color,.92);
 m.face(ends[0],color,.85);m.face(ends[1],color,.85);
}
function abilityEffect(m,cue,x,y,z,t,cam){
 const color=cue.color,bob=.15*Math.sin(t*PI),size=.7+Math.sin(t*PI)*.36,base=y+.23+bob;
 const local=(a,b,c=0)=>offset(rotation([a*size,b*size,c*size],cam),x,base,z),line=(a,b,w=.045,c=color)=>stroke(m,local(...a),local(...b),w,c);
 m.ring(x,y-.04,z,.48+t*.76,.065,color,28,.85);
 for(let j=0;j<6;j++){const a=j*TAU/6+t*TAU,r=.75+.12*Math.sin(j+t*PI);m.ball(x+Math.cos(a)*r,y+.08+Math.sin(t*PI)*.62,z+Math.sin(a)*r,.035,.065,.035,color,.95,5,3)}
 switch(cue.shape){
  case 'slash':for(let j=0;j<2;j++){const a=t*.6+j*.32;line([-.7+a,.2,0],[.44+a,1.30,0],.075);line([-.56+a,.25,.02],[.48+a,1.23,.02],.025,'#ffdac3')}break;
  case 'claw':for(let j=0;j<3;j++){const a=j*.30-.30;line([-.55+a,.23,0],[.25+a,1.18,0],.055);line([.25+a,1.18,0],[.36+a,1.08,0],.04)}break;
  case 'cross':line([0,.12],[0,1.15],.12);line([-.50,.64],[.50,.64],.12);break;
  case 'scan':{const cy=.72,r=.44;for(let j=0;j<18;j++){const a=j*TAU/18,b=(j+1)*TAU/18;line([Math.cos(a)*r,cy+Math.sin(a)*r],[Math.cos(b)*r,cy+Math.sin(b)*r],.04)}line([.30,.40],[.65,.05],.07);line([-.47,.36+t*.7],[.47,.36+t*.7],.025,'#e2f5ff');break}
  case 'grid':for(let j=0;j<3;j++)for(let k=0;k<3;k++){if((j+k+Math.floor(t*7))%3===0)continue;const p=local((j-1)*.30,.20+k*.30);m.box(...p,.18,.18,.075,color,cam,.9)}line([-.58,.2+t*.80],[.58,.2+t*.80],.025,'#d9fff4');break;
  case 'vial':{const p=local(0,.20);m.cyl(...p,.31,.19,.62,color,12,cam,.60);m.cyl(...local(0,.82),.13,.13,.29,'#ddc5e7',10,cam,.65);m.cyl(...local(0,1.08),.17,.17,.12,'#baa480',10,cam);m.ball(...local(.18,1.25),.08,.08,.08,'#e7c7fa',.9,7,4);break}
  case 'orb':m.ball(...local(0,.65),.37,.37,.37,color,.64,12,7);m.ball(...local(0,.65,.22),.13,.13,.13,'#f2e9ff',.95,8,5);for(let j=0;j<2;j++)m.ring(x,base+.48+j*.30,z,.44,.05,'#eee1ff',26,.8);break;
  case 'paper':{const p=local(0,.17);m.box(...p,.84,.90,.05,'#e8dfbd',cam,.70);for(let j=0;j<4;j++)line([-.30,.31+j*.16,.06],[j===3?.12:.31,.31+j*.16,.06],.018,'#6c674f');break}
  case 'shield':{const shape=[[-.50,1.06],[.50,1.06],[.42,.54],[0,.13],[-.42,.54]];m.face(shape.map(p=>local(...p)),'#786b4a',.55);shape.forEach((p,j)=>line(p,shape[(j+1)%shape.length],.06));line([0,.37],[0,.88],.045,'#fff1c8');break}
  case 'light':line([0,.10],[0,1.37],.075,'#fff0b0');line([-.46,.75],[.46,.75],.065);for(let j=0;j<3;j++)m.ring(x,base+j*.33+t*.18,z,.34+j*.15,.035,color,24,.85);break;
  case 'warning':{const shape=[[0,1.30],[-.66,.14],[.66,.14]];shape.forEach((p,j)=>line(p,shape[(j+1)%shape.length],.07));line([0,.47],[0,.94],.105);m.ball(...local(0,.30),.065,.065,.065,color,.95,7,4);break}
  case 'duel':{for(let j=0;j<20;j++){const a=j*TAU/20,b=(j+1)*TAU/20;line([Math.cos(a)*.43,.67+Math.sin(a)*.43],[Math.cos(b)*.43,.67+Math.sin(b)*.43],.045)}line([-.62,.67],[-.23,.67],.05);line([.23,.67],[.62,.67],.05);line([0,.06],[0,.40],.05);line([0,.94],[0,1.28],.05);break}
  case 'coin':m.ring(x,base+.58,z,.64,.09,color,32,.9);break;
 }
}
const vert='attribute vec3 aPos;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uVP;uniform float uNight;varying vec3 vColor;void main(){vec3 n=normalize(aNormal);vec3 key=normalize(vec3(-.28,.84,.86));vec3 fill=normalize(vec3(.65,.35,-.6));float k=max(0.,dot(n,key));float f=max(0.,dot(n,fill));float hemi=.62+.07*max(0.,n.y);vec3 day=aColor.rgb*(vec3(hemi)+vec3(.40,.38,.32)*k+vec3(.13,.15,.18)*f);vec3 evening=day*vec3(.55,.64,.91);vec3 emission=aColor.rgb*(.77+.23*uNight);vColor=mix(mix(day,evening,uNight),emission,aColor.a);gl_Position=uVP*vec4(aPos,1.);}';
const frag='precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.);}';
function shader(gl,type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
function createScene(canvas,labels,{preview=false,avatarPreview=false,onSelect=()=>{},fallback=null}={}){
 let gl=null,ctx=null,program=null,ap,an,ac,vp,nightU,staticBuffer,dynamicBuffer;const village=avatarPreview?new Float32Array():makeVillage();let previewLook=appearance.defaultFor(0);
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)throw Error('WebGL unavailable');program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.enable(gl.DEPTH_TEST);ap=gl.getAttribLocation(program,'aPos');an=gl.getAttribLocation(program,'aNormal');ac=gl.getAttribLocation(program,'aColor');vp=gl.getUniformLocation(program,'uVP');nightU=gl.getUniformLocation(program,'uNight');staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,village,gl.STATIC_DRAW);canvas.dataset.renderer='webgl'}catch(e){if(gl){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement}gl=null;ctx=canvas.getContext('2d',{alpha:false});canvas.dataset.renderer='canvas3d';if(!ctx){if(fallback)fallback.hidden=false;return {update(){},select(){},reset(){},zoomBy(){},playAbility(){},clearAbility(){},setAppearance(){}}}}
 const mobileZoom=matchMedia('(orientation: landscape) and (max-height: 620px)'),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');let state=null,stateSync=0,selection=null,angle=.10,night=0,drag=null,last=0,zoom=1,focus=0,overview=0,privateCue=null;const labelMap=new Map(),leaderMap=new Map(),labelSize=new Map(),speechNodes=new Map(),transitions=new Map(),movement=villageLayout.createMovement();
 const mock=Array.from({length:7},(_,i)=>({id:'p'+i,name:'',alive:true}));
 function draw(buffer,count){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [a,n,o] of [[ap,3,0],[an,3,12],[ac,4,24]]){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,40,o)}gl.drawArrays(gl.TRIANGLES,0,count/10)}
 // A software 3D depth buffer avoids painter-order artifacts on low-end/unsupported GPUs.
 let cpuCache=null,worldPacket=null;
 function meshPacket(mesh){
  const prior=worldPacket,d=mesh.data,parts=mesh.chunks;
  if(prior&&parts.length&&prior.parts.length===parts.length&&parts.every((p,i)=>p===prior.parts[i])&&prior.loose.length===d.length&&d.every((v,i)=>v===prior.loose[i]))return {data:prior.data,changed:false};
  const data=mesh.finish();worldPacket={data,parts,loose:d};return {data,changed:true};
 }
 function drawCanvas(mat,w,h,dpr,bg,data){
   const W=canvas.width,H=canvas.height,N=W*H,light=norm([-.28,.84,.86]),fill=norm([.65,.35,-.6]),tint=[.55,.64,.91],nn=Math.round(night*24)/24;
   const pixel=(r,g,b)=>(0xff000000|((b&255)<<16)|((g&255)<<8)|(r&255))>>>0;
   const key=`${W}:${H}:${nn}:${Array.from(mat).map(v=>v.toFixed(4)).join(',')}`;
   function raster(mesh,colors,depth){
    for(let i=0;i<mesh.length;i+=30){let x0,y0,z0,x1,y1,z1,x2,y2,z2;const projected=[];
     for(let j=0;j<3;j++){let k=i+j*10,x=mesh[k],y=mesh[k+1],z=mesh[k+2];projected.push([(mat[0]*x+mat[4]*y+mat[8]*z+mat[12])*.5*W+W*.5,H*.5-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])*.5*H,mat[2]*x+mat[6]*y+mat[10]*z+mat[14]])}
     [[x0,y0,z0],[x1,y1,z1],[x2,y2,z2]]=projected;
     const area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if(Math.abs(area)<.06)continue;
     const minX=Math.max(0,Math.floor(Math.min(x0,x1,x2))),maxX=Math.min(W-1,Math.ceil(Math.max(x0,x1,x2))),minY=Math.max(0,Math.floor(Math.min(y0,y1,y2))),maxY=Math.min(H-1,Math.ceil(Math.max(y0,y1,y2)));if(minX>maxX||minY>maxY)continue;
     const inv=1/area,dx1=(y2-y0)*inv,dy1=-(x2-x0)*inv,dx2=-(y1-y0)*inv,dy2=(x1-x0)*inv;
     const lit=offs=>{const n=norm([mesh[offs+3],mesh[offs+4],mesh[offs+5]]),k=Math.max(0,dot(n,light)),f=Math.max(0,dot(n,fill)),hemi=.62+.07*Math.max(0,n[1]),em=mesh[offs+9];return [0,1,2].map(j=>{let v=mesh[offs+6+j],lum=hemi+[.40,.38,.32][j]*k+[.13,.15,.18][j]*f;return 255*clamp(v*lum*(1-nn+nn*tint[j])*(1-em)+v*(.77+.23*nn)*em,0,1)})};
     const c0=lit(i),c1=lit(i+10),c2=lit(i+20),dr1=c1[0]-c0[0],dg1=c1[1]-c0[1],db1=c1[2]-c0[2],dr2=c2[0]-c0[0],dg2=c2[1]-c0[1],db2=c2[2]-c0[2];
     for(let y=minY;y<=maxY;y++){let u=(minX+.5-x0)*dx1+(y+.5-y0)*dy1,v=(minX+.5-x0)*dx2+(y+.5-y0)*dy2,idx=y*W+minX;for(let x=minX;x<=maxX;x++,idx++,u+=dx1,v+=dx2){if(u<-.0001||v<-.0001||u+v>1.0001)continue;const z=z0+(z1-z0)*u+(z2-z0)*v;if(z<depth[idx]){depth[idx]=z;colors[idx]=pixel(c0[0]+dr1*u+dr2*v,c0[1]+dg1*u+dg2*v,c0[2]+db1*u+db2*v)}}}
    }
   }
   if(!cpuCache||cpuCache.key!==key){const image=ctx.createImageData(W,H),pixels=new Uint32Array(image.data.buffer),staticPixels=new Uint32Array(N),staticDepth=new Float32Array(N),dynamicDepth=new Float32Array(N);staticPixels.fill(pixel(...bg.map(v=>Math.round(v*255))));staticDepth.fill(Infinity);raster(village,staticPixels,staticDepth);cpuCache={key,image,pixels,staticPixels,staticDepth,dynamicDepth}}
   const c=cpuCache;c.pixels.set(c.staticPixels);c.dynamicDepth.set(c.staticDepth);raster(data,c.pixels,c.dynamicDepth);ctx.putImageData(c.image,0,0);
 }
 function updateSpeech(s){
  if(!labels||!social)return;
  const latest=social.visibleSpeech(s,s?.serverTime);
  for(const [id,b] of speechNodes)if(!latest.has(id)){b.node.remove();speechNodes.delete(id)}
  for(const [id,message] of latest){
   let b=speechNodes.get(id);
   if(!b){const node=document.createElement('span');node.className='world-speech';node.setAttribute('aria-hidden','true');node.style.visibility='hidden';const copy=document.createElement('span');copy.className='world-speech-text';node.append(copy);labels.append(node);b={node,copy};speechNodes.set(id,b)}
   if(b.message?.id!==message.id||b.message?.channel!==message.channel){b.node.dataset.channel=message.channel;b.copy.textContent=message.text;b.message=message;}
  }
 }
 function layoutSpeech(nameplates,w,h){
  if(!speechNodes.size||!social)return;
  const serverNow=(state?.serverTime??0)+Math.max(0,Date.now()-stateSync);
  const byId=new Map(nameplates.map(p=>[p.id,p])),items=[];
  for(const [id,b] of speechNodes){
   if(serverNow>=b.message.expiresAt){b.node.remove();speechNodes.delete(id);continue;}
   const a=byId.get(id);
   if(!a){b.node.style.visibility='hidden';continue;}
   items.push({id,x:a.x,y:a.y-a.h-8,w:b.node.offsetWidth||104,h:b.node.offsetHeight||32,sentAt:b.message.sentAt});
  }
  const positions=social.placeSpeech(items,nameplates,w,h);
  for(const [id,p] of positions){const n=speechNodes.get(id).node;n.style.left=p.x+'px';n.style.top=p.y+'px';n.style.setProperty('--speech-tail',p.tail+'px');n.style.visibility='visible';}
 }
 function update(s){if(s&&s.phase==='judgment'&&(!state||state.code!==s.code||!villageLayout.judgmentTarget(state)))focus=1;if(s&&state&&(villageLayout.isHomePhase(s.phase)!==villageLayout.isHomePhase(state.phase)))zoom=1;const now=performance.now()/1000;if(!s||!state||s.code!==state.code||s.phase==='lobby'||state.phase==='ended'&&s.phase!=='ended')transitions.clear();if(!s||!state||s.code!==state.code||!villageLayout.isHomePhase(s.phase))privateCue=null;for(const p of effects.lifeChanges(state,s))transitions.set(p.id,{time:now});state=s;stateSync=Date.now();movement.update(s,now);updateSpeech(s);if(!labels)return;const ids=new Set(s?.players.map(p=>p.id)||[]);for(const [id,l] of labelMap)if(!ids.has(id)){l.remove();labelMap.delete(id);leaderMap.get(id)?.remove();leaderMap.delete(id);labelSize.delete(id);transitions.delete(id)}for(const p of s?.players||[]){let l=labelMap.get(p.id);if(!l){l=document.createElement('button');l.type='button';l.className='world-label';l.addEventListener('click',()=>onSelect(p.id));const line=document.createElement('span');line.className='home-label-line';line.hidden=true;line.setAttribute('aria-hidden','true');labels.append(line,l);labelMap.set(p.id,l);leaderMap.set(p.id,line)}const home=p.alive&&villageLayout.isHomePhase(s.phase);l.textContent=p.name+(p.id===s.me.id?' (나)':'')+(p.alive?'':' †');l.title=home?p.name+'의 집':p.name;l.dataset.location=home?'home':p.alive?'plaza':'grave'}}
 function labelStyle(){if(!labels||!state)return;for(const p of state.players){const l=labelMap.get(p.id);if(!l)continue;const allowed=state.me.targets.includes(p.id);l.className='world-label'+(effects.isKnownMafia(state,p.id)?' mafia-ally-name':'')+(p.id===state.me.id?' me':'')+(!p.alive?' dead':'')+(allowed?' selectable':'')+(p.id===selection?' selected':'')+(state.phase==='lobby'&&p.ready?' ready':'')+(l.dataset.location==='home'?' home':'')+(villageLayout.judgmentTarget(state)===p.id?' judgment-target':'');l.disabled=!allowed;l.setAttribute('aria-label',`${p.name}${allowed?' 선택':''}`)}for(const [id,l] of labelMap){labelSize.set(id,{w:l.offsetWidth||80,h:l.offsetHeight||26})}}
 function reset(){angle=.10;zoom=1}
 function zoomBy(f){zoom=clamp(zoom*f,.76,1.85)}
 const pointers=new Map();let pinch=null;
 const distance=()=>{const a=[...pointers.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};
 canvas.addEventListener('pointerdown',e=>{if(preview||avatarPreview)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){pinch={distance:distance(),zoom};drag=null}else if(pointers.size===1)drag={x:e.clientX,a:angle}});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&pointers.size===2&&pinch.distance>5)zoom=clamp(pinch.zoom*distance()/pinch.distance,.76,1.85);else if(drag&&pointers.size===1)angle=clamp(drag.a+(e.clientX-drag.x)*.004,-.65,.65)});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(pointers.size===1){const p=[...pointers.values()][0];drag={x:p.x,a:angle}}});
 canvas.addEventListener('wheel',e=>{if(preview||avatarPreview)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))},{passive:false});
 function frame(ms){requestAnimationFrame(frame);if(!canvas.clientWidth||!canvas.clientHeight||document.hidden||ms-last<(gl?30:95))return;const dt=Math.min(.25,Math.max(0,(ms-last)/1000));last=ms;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=gl?Math.min(devicePixelRatio||1,1.5):Math.min(devicePixelRatio||1,1,960/w,680/h),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}const time=ms/1000,s=state,players=preview?mock:(s?.players||[]),isNight=s&&['night','nightResult'].includes(s.phase);night+=(Number(!!isNight)-night)*(reduceMotion.matches?1:1-Math.exp(-dt*2.8));const bg=[.15*(1-night)+.035*night,.24*(1-night)+.065*night,.19*(1-night)+.115*night];if(gl){gl.viewport(0,0,pw,ph);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}const aspect=w/h;if(avatarPreview){
 const viewH=Math.max(2.87,1.8/aspect),mat=mul(ortho(viewH*aspect,viewH,.1,40),lookAt([2.7,2.2,6.5],[0,1.19,0])),m=new Mesh();
 avatar(m,{alive:true,appearance:previewLook},0,0,0,0,reduceMotion.matches?0:time,false,false,false);
 const data=m.finish();
 if(gl){gl.clearColor(.077,.125,.098,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniformMatrix4fv(vp,false,mat);gl.uniform1f(nightU,0);gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);draw(dynamicBuffer,data.length)}
 else drawCanvas(mat,w,h,dpr,[.077,.125,.098],data);
 return;
 }
 const trialTarget=villageLayout.judgmentTarget(s),trialActive=!!trialTarget;
 focus+=(Number(trialActive)-focus)*(reduceMotion.matches?1:1-Math.exp(-dt*4.5));
 overview+=(Number(!!s&&movement.overview(time))-overview)*(reduceMotion.matches?1:1-Math.exp(-dt*3.8));
 const plazaH=Math.max(12.7,16.8/aspect),villageH=Math.max(18.4,23.5/aspect),defaultH=preview?villageH*1.04:plazaH+(villageH-plazaH)*overview;
 // Compose the actual podium to the left of the centered public coin. The zoom
 // preference is preserved outside the trial; the cinematic has its own framing.
 const framedZoom=zoom+(1-zoom)*focus,trialZoom=mobileZoom.matches?1.10:.72;
 const viewH=defaultH/(preview?1:framedZoom*(1+focus*trialZoom*(1-overview))),viewW=viewH*aspect;
 const A=angle+(preview?Math.sin(time*.12)*.14:focus*.13),eye=[Math.sin(A)*20,22.5+overview*.7-focus*4.2,Math.cos(A)*20];
 const mat=mul(ortho(viewW,viewH,.1,90),lookAt(eye,[0,.4+focus*.65+overview*.50,-.45+focus*.45]));
 // Move the entire physical plaza, not the character's world position. The
 // center stage projects to 23% of screen width, clear of the coin card and right drawer.
 mat[12]-=.54*focus;
 if(gl){gl.useProgram(program);gl.uniformMatrix4fv(vp,false,mat);gl.uniform1f(nightU,night);draw(staticBuffer,village.length)}
 const m=new Mesh(),count=players.length,doors=new Map(),anchors=[];
 const emoteNow=(s?.serverTime??0)+Math.max(0,Date.now()-stateSync),emotes=social?.visibleEmotes(s,emoteNow)||new Map();
 for(let i=0;i<count;i++){
  const p=players[i],slot=villageLayout.slotFor(i,count),home=villageLayout.homes[slot];
  const pose=preview?{pos:villageLayout.seatFor(i,count),visible:true,mode:'plaza',moving:false,heading:Math.atan2(-home.x,-home.z),doorOpen:0}:movement.sample(p.id,time,reduceMotion.matches);
  if(!pose)continue;
  doors.set(slot,pose.doorOpen);
  const [x,z]=pose.pos,raised=pose.mode==='judgment'&&Math.hypot(x,z)<1.3,self=s?.me.id===p.id,chosen=selection===p.id;
  let loc=null;
  const e=emotes.get(p.id),gesture=e?social.emotePose(e.kind,emoteNow-e.sentAt,reduceMotion.matches):null;
  const plazaGesture=gesture&&e.channel==='public'&&p.alive&&!pose.moving&&!villageLayout.isHomePhase(s?.phase)?gesture:null;
  const targetIndex=e?.kind==='middle'&&e.targetId?players.findIndex(q=>q.id===e.targetId):-1;
  const targetHome=targetIndex>=0?villageLayout.homes[villageLayout.slotFor(targetIndex,count)]:null;
  const targetPos=targetIndex<0?null:e.channel==='mafia'?[targetHome.x,targetHome.z]:movement.sample(players[targetIndex].id,time,reduceMotion.matches)?.pos;
  const face=social?.emoteHeading([x,z],targetPos,A)??A;
  const heading=raised&&!pose.moving?A:pose.heading,turn=plazaGesture?Math.atan2(Math.sin(face-heading),Math.cos(face-heading))*plazaGesture.weight:0;
  if(pose.visible)loc=lifeAvatar(m,p,slot,x,z,heading+turn,time,chosen,self,raised,transitions.get(p.id),pose.moving,reduceMotion.matches,plazaGesture);
  if(gesture&&e.channel==='dead'&&loc)miniGesture(m,p,slot,loc,face,time,gesture);
  if(gesture&&e.channel==='mafia'&&p.alive&&villageLayout.isHomePhase(s?.phase))miniGesture(m,p,slot,home.label,social.emoteHeading([home.x,home.z],targetPos,A),time,gesture);
  if(privateCue?.targetId===p.id&&s?.code===privateCue.code&&s.day===privateCue.day&&villageLayout.isHomePhase(s.phase)&&!reduceMotion.matches){
   const t=(time-privateCue.time)/1.85;if(t>=0&&t<1){const hx=p.alive?home.x:x,hz=p.alive?home.z:z,hy=p.alive?home.h+home.h*.46+.55:1.25;abilityEffect(m,privateCue,hx,hy,hz,t,A)}
  }
  // At night, labels and selection rings stay on each player's own doorway,
  // regardless of any private action, its target or its success/failure.
  if(p.alive&&villageLayout.isHomePhase(s?.phase)){
   loc=home.label;
   if(chosen||self)m.ring(home.door[0],.095,home.door[1],.57,.10,chosen?'#ffe4a5':'#cdeaaf',28,.72);
  }
  const l=labelMap.get(p.id);
  if(l&&loc){
   const xy=project(mat,loc,w,h),size=labelSize.get(p.id)||{w:86,h:28};
   anchors.push({id:p.id,x:xy[0],y:xy[1],w:size.w,h:size.h,z});
  }
 }
 const packed=villageLayout.isHomePhase(s?.phase)?villageLayout.placeLabels(anchors,w,h):null,nameplates=[];
 for(const a of anchors){
  const l=labelMap.get(a.id),line=leaderMap.get(a.id),p=packed?.get(a.id)||{x:clamp(a.x,a.w/2+3,w-a.w/2-3),y:clamp(a.y,a.h+3,h-4),anchorX:a.x,anchorY:a.y};
  l.style.left=`${p.x}px`;l.style.top=`${p.y}px`;l.style.zIndex=String(a.id===trialTarget?180:Math.round(a.z*10+100));
  if(speechNodes.size)nameplates.push({id:a.id,x:p.x,y:p.y,w:a.w,h:a.h});
  if(line){
   const dx=p.anchorX-p.x,dy=p.anchorY-p.y,len=Math.hypot(dx,dy);
   line.hidden=!packed||len<10;
   if(!line.hidden){line.style.left=`${p.x}px`;line.style.top=`${p.y}px`;line.style.width=`${len}px`;line.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`}
  }
 }
 layoutSpeech(nameplates,w,h);
 for(const home of villageLayout.homes)houseDoor(m,home,doors.get(home.slot)||0);
 if(trialActive){
  const j=s?.phase==='judgment'?s.judgment:null,tossing=!j||['initial','reroll'].includes(j.stage),death=j?.stage==='mayor'?j.initialDeath:j?.death;
  if(j&&(j.stage==='mayor'||j.stage==='reroll')){
   const serverNow=s.serverTime+Date.now()-stateSync,t=clamp((serverNow-j.stageStartedAt)/Math.max(1,s.deadline-j.stageStartedAt),0,1);
   if(!reduceMotion.matches)abilityEffect(m,effects.roles.mayor,0,.53,0,t,A);
  }
  m.ring(0,.451,0,1.42,.12,tossing?'#dfc77c':death?'#eaa48b':'#b6e0a1',36,.5);
 }
 const packet=meshPacket(m),data=packet.data;if(gl){if(packet.changed){gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)}if(data.length)draw(dynamicBuffer,data.length)}else drawCanvas(mat,w,h,dpr,bg,data)}
 requestAnimationFrame(frame);return {update(s){update(s);labelStyle()},select(id){selection=id;labelStyle()},reset,zoomBy,setAppearance(value){previewLook=appearance.normalize(value)},playAbility(cue){if(!preview&&state?.code===cue.code&&state.day===cue.day&&villageLayout.isHomePhase(state.phase))privateCue={...cue,time:performance.now()/1000}},clearAbility(){privateCue=null}};
}
window.MafiaScene={create:createScene};
})();
