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
 constructor(detail=.72){this.data=[];this.chunks=[];this.detail=detail}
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
  n=Math.max(8,Math.round(n*this.detail));lat=Math.max(4,Math.round(lat*this.detail));const rings=[],normals=[],colors=[],co=Math.cos(tilt),si=Math.sin(tilt),c=typeof color==='function'?null:rgb(color);
  const spin=p=>rotation([p[0]*co-p[1]*si,p[0]*si+p[1]*co,p[2]],a);
  for(let i=0;i<=lat;i++){const p=PI*i/lat,ring=[],ns=[],cs=[];for(let j=0;j<n;j++){const v=TAU*j/n,u=[Math.cos(v)*Math.sin(p),Math.cos(p),Math.sin(v)*Math.sin(p)];ring.push(offset(spin([u[0]*rx,u[1]*ry,u[2]*rz]),x,y,z));ns.push(norm(spin([u[0]/rx,u[1]/ry,u[2]/rz])));cs.push(c||color(u))}rings.push(ring);normals.push(ns);colors.push(cs)}
  const tri=(a,b,d,na,nb,nd,ca,cb,cd)=>{for(const [p,n,col] of [[a,na,ca],[b,nb,cb],[d,nd,cd]])this.data.push(...p,...n,...col,em)};
  for(let i=0;i<lat;i++)for(let j=0;j<n;j++){let k=(j+1)%n;tri(rings[i][j],rings[i][k],rings[i+1][k],normals[i][j],normals[i][k],normals[i+1][k],colors[i][j],colors[i][k],colors[i+1][k]);tri(rings[i][j],rings[i+1][k],rings[i+1][j],normals[i][j],normals[i+1][k],normals[i+1][j],colors[i][j],colors[i+1][k],colors[i+1][j])}
 }
 ring(x,y,z,r,w,color,n=48,em=0){for(let i=0;i<n;i++){const a=i*TAU/n,b=(i+1)*TAU/n;this.face([[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*(r+w),y,z+Math.sin(b)*(r+w)],[x+Math.cos(a)*(r+w),y,z+Math.sin(a)*(r+w)]],color,em)}}
 roof(x,y,z,w,d,h,color,a=0){const q=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,0,d/2],[-w/2,0,d/2],[0,h,-d/2],[0,h,d/2]].map(p=>offset(rotation(p,a),x,y,z));for(const f of [[0,1,4],[2,3,5],[0,4,5,3],[4,1,2,5],[0,3,2,1]])this.face(f.slice().reverse().map(i=>q[i]),color)}
}
const HOUSE_WALLS=['#e7cda7','#dfdbbd','#d9b48d','#ddc0ac','#c3cdba','#e5ca9c'];
const HOUSE_ROOFS=['#ac6146','#467a6a','#926351','#61817e','#b28c45','#786585'];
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
 const t=p(0,h+.025,0),rw=w+.46,rd=d+.46,rh=h*.46;m.roof(...t,rw,rd,rh,rgb(roof).map(v=>v*.81),a);
 // Layered roof shingles are static geometry. Each small quadrilateral follows
 // the real roof pitch, so silhouettes and the house-entry collision stay intact.
 const shades=[.90,.96,1.03,1.045,.98],shade=(hex,f)=>rgb(hex).map(v=>clamp(v*f,0,1));
 for(const side of [-1,1])for(let row=0;row<7;row++)for(let tile=0;tile<7;tile++){
  const x1=side*rw*.5*(row/7),x2=side*rw*.5*((row+1)/7+.003);
  const z1=-rd*.5+rd*(tile/7)+.010,z2=-rd*.5+rd*((tile+1)/7)-.010;
  const at=(xx,zz,dy=0)=>p(xx,h+.072+rh*(1-Math.abs(xx)/(rw*.5))+dy,zz);
  const q=[at(x1,z1),at(x2,z1,.017),at(x2,z2,.017),at(x1,z2)],qlo=q.map(v=>[v[0],v[1]-.041,v[2]]);
  const c=shade(roof,shades[(row*7+tile*3+home.slot)%5]);m.face(side>0?q.slice().reverse():q,c);
  m.face([qlo[1],q[1],q[2],qlo[2]],shade(roof,.71));m.face([qlo[0],q[0],q[1],qlo[1]],shade(roof,.79));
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
 // Gable faces, fascia, exposed timber truss and attic louvres.
 for(const side of [-1,1]){
  const zz=side*(d/2+.045),yy=h+.04;
  m.face([p(-w/2,yy,zz),p(w/2,yy,zz),p(0,h+rh-.025,zz)],wall);
  box(0,yy,zz,w,.095,.10,'#6b503a');box(0,yy+.06,zz,.12,rh-.12,.10,'#78583c');
  for(const sign of [-1,1])armSegment(m,p(sign*w/2,yy+.065,zz),p(0,h+rh-.03,zz),.063,.063,'#75543c');
  m.bevelBox(...p(0,h+.28,zz+side*.055),.39,.34,.10,.055,'#5a4534',a);
  box(0,h+.33,zz+side*.112,.27,.23,.018,'#d6b780',.36);
  box(0,h+.32,zz+side*.127,.032,.25,.023,'#79583c');box(0,h+.43,zz+side*.13,.28,.03,.02,'#79583c');
  // An exposed cobble foundation gives each house a thick, rounded base.
  for(let j=0;j<6;j++)m.bevelBox(...p(-w*.42+(j+.5)*w*.84/6,.15,side*(d/2+.07)),w*.84/6-.018,.15,.105,.027,['#ae9b7c','#bcb093','#96866c'][j%3],a);
 }
 for(const side of [-1,1]){
  // Side wall lower stones and windowsills.
  for(let j=0;j<5;j++)m.bevelBox(...p(side*(w/2+.055),.15,-d*.40+(j+.5)*d*.8/5),.10,.15,d*.8/5-.016,.025,['#aa9b80','#bfb094','#97866b'][j%3],a);
  box(side*(w/2+.13),.94,-.14,.18,.10,.78,'#9a7954');
  box(side*(w/2+.105),1.56,-.14,.15,.085,.78,'#94704b');
  box(side*(w/2-.11),.855,d/2+.10,.53,.095,.20,'#a1845e');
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
 for(let i=0;i<5;i++){const xx=.10+i*.19;const rail=offset(rotation([xx,0,.055],turn),...hinge),v=offset(rotation(rail,a),home.x,.15,home.z);m.bevelBox(...v,.18,DOOR_H-.09,.043,.016,['#8f6744','#a07950','#94704c'][i%3],a+turn)}

 const rail=offset(rotation([.35,0,.07],turn),...hinge),handle=offset(rotation(rail,a),home.x,.125+.88,home.z);
 m.box(...handle,.095,.08,.095,'#dab56b',a+turn,.35);
 const bar=offset(rotation([DOOR_W/2,0,.055],turn),...hinge),railPoint=offset(rotation(bar,a),home.x,.125+.35,home.z);
 m.box(...railPoint,DOOR_W-.14,.10,.045,'#a17a4f',a+turn);
}
function tree(m,x,z,h=2.5,tone='#346b53'){
 m.cyl(x,.05,z,.17,.105,h*.67,'#795137',10);
 for(let i=0;i<4;i++){const a=i*TAU/4;m.ball(x+Math.cos(a)*.12,.09,z+Math.sin(a)*.12,.19,.11,.11,'#765239',0,8,5,a)}
 // Rounded, layered foliage looks like a crafted wooden miniature.
 for(const [yy,rr,col] of [[.50,.36,tone],[.70,.30,'#568052'],[.88,.21,'#799958']]){
  for(let j=0;j<5;j++){const a=j*TAU/5+yy,r=h*rr*.38;m.ball(x+Math.cos(a)*r,h*yy,z+Math.sin(a)*r,h*rr*.63,h*rr*.80,h*rr*.63,col,0,12,7,a)}
  m.ball(x,h*(yy+.06),z,h*rr*.64,h*rr*.95,h*rr*.64,col,0,12,7);
 }
}
function lamp(m,x,z){
 m.cyl(x,0,z,.20,.17,.10,'#77735f',12);m.cyl(x,.10,z,.12,.07,.19,'#504535',12);m.cyl(x,.29,z,.062,.045,1.31,'#66523c',12);
 m.cyl(x,1.55,z,.24,.205,.10,'#6c5336',12);m.box(x,1.66,z,.29,.36,.29,'#f5cf86',0,.85);
 for(const dx of [-.147,.147])for(const dz of [-.147,.147])m.box(x+dx,1.64,z+dz,.036,.39,.036,'#654d36');
 m.cyl(x,2.02,z,.25,.13,.11,'#785a38',12);m.cyl(x,2.13,z,.13,.025,.13,'#614933',12);m.ball(x,2.28,z,.042,.057,.042,'#c29b55',0,10,6);
}
function paver(m,r0,r1,a0,a1,height,col){
 const quad=(y,ins)=>[[r0+ins,a0+.003],[r1-ins,a0+.003],[r1-ins,a1-.003],[r0+ins,a1-.003]].map(([r,a])=>[Math.cos(a)*r,y,Math.sin(a)*r]);
 const low=quad(height-.024,0),mid=quad(height-.007,0),top=quad(height,.027);
 m.face([...top].reverse(),col);
 const c=rgb(col);for(let i=0;i<4;i++){let j=(i+1)%4;m.face([low[i],low[j],mid[j],mid[i]],c.map(v=>v*.80));m.face([mid[i],mid[j],top[j],top[i]],c.map(v=>v*.94))}
}
function makeVillage(){
 const m=new Mesh();m.cyl(0,-.91,0,9.98,10.15,.17,'#504836',72);m.cyl(0,-.74,0,10.15,10.33,.49,'#6d6250',72);
 // Individually cut edge stones and a rounded mossy turf bed.
 for(let i=0;i<64;i++){const a=i*TAU/64,r=10.20;m.bevelBox(Math.cos(a)*r,-.59,Math.sin(a)*r,.98,.29,.31,.08,['#7f715b','#8e7e65','#766a56','#9c896c'][i%4],-a+PI/2)}
 m.cyl(0,-.25,0,10.34,10.38,.16,'#6e8050',72);m.cyl(0,-.09,0,10.38,10.15,.10,'#8b9d61',72);
 m.cyl(0,.016,0,6.47,6.47,.037,'#8d8067',72);
 // Actual wedge cobbles: staggered joints and gentle raised bevels.
 const colors=['#bca88a','#c8b59a','#baaa92','#b6a187','#cfbca1','#bda990'];
 for(let ring=0;ring<6;ring++){const r0=1.72+ring*.774,r1=r0+.746,n=14+ring*6;
  for(let i=0;i<n;i++){const a=(i+.5*(ring%2))*TAU/n;paver(m,r0,r1,a+.009,a+TAU/n-.009,.082+(i%3)*.001,colors[(i*13+ring*7)%6])}
 }
 for(let i=0;i<44;i++){const a=i*TAU/44;paver(m,6.37,6.67,a+.012,a+TAU/44-.012,.09,i%4===0?'#c6ad81':'#d1bd9b')}
 m.cyl(0,.07,0,1.73,1.72,.11,'#685b49',40);m.cyl(0,.18,0,1.72,1.62,.06,'#b7a178',40);m.cyl(0,.24,0,1.62,1.58,.135,'#9f8562',40);m.cyl(0,.375,0,1.58,1.51,.068,'#796344',48);
 m.ring(0,.445,0,1.37,.09,'#d8b574',48);m.ring(0,.446,0,1.03,.058,'#dfc28b',48);m.ring(0,.446,0,.34,.045,'#e5c892',32);
 for(let i=0;i<12;i++){const a=i*TAU/12;m.box(Math.cos(a)*.76,.448,Math.sin(a)*.76,.25,.012,.048,'#e1c68b',-a);m.ball(Math.cos(a)*1.25,.45,Math.sin(a)*1.25,.045,.013,.045,'#d5ad68',0,8,4)}
 // Eleven original cottages with clear radial walkways; every doorway faces the plaza.
 for(const home of villageLayout.homes){
  const hs=home.angle,sh=offset(rotation([.12,0,-.18],hs),home.x,0,home.z);
  m.ball(sh[0]+.16,.010,sh[2]-.15,home.w*.65,.012,home.d*.65,'#71865a',0,16,3,hs);
  m.ball(sh[0]+.11,.021,sh[2]-.12,home.w*.56,.009,home.d*.55,'#627650',0,16,3,hs);
  house(m,home);
  const a=home.theta,facade=villageLayout.R-home.d/2;
  for(let r=6.66;r<facade-.12;r+=.34)m.bevelBox(Math.cos(a)*r,.04,Math.sin(a)*r,1.08,.055,.30,.018,'#c1ae90',-a+PI/2);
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
  for(let j=0;j<5;j++){
   const g=gap+(j-2)*.023,rr=9.67+(j%2)*.20,fx=Math.cos(g)*rr,fz=Math.sin(g)*rr;
   m.ball(fx,.10,fz,.18,.12,.15,j%2?'#789257':'#617b43',0,9,5);
   if(j%2===0){m.cyl(fx,.14,fz,.018,.012,.13,'#658044',7);m.ball(fx,.29,fz,.056,.038,.055,['#d5b877','#e4c0a1','#b9a5cb'][home.slot%3],0,9,5)}
  }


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
function buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false){
 const look=appearance.normalize(p.appearance,i),theme=look.theme,ca=appearance.option('color',look.color).hex,skin=appearance.option('skin',look.skin).hex;
 const a=angle+(gesture?.turn||0),y=raised?.44:.082;
 if(!mini){
  if(walking)m.cyl(x,y-.009,z,.34,.34,.012,'#776d59',14);
  else{
   m.cyl(x,y-.061,z,.635,.675,.030,'#887158',36);
   m.cyl(x,y-.031,z,.675,.675,.081,'#a18a71',36);
   m.cyl(x,y+.050,z,.675,.635,.030,'#b5a089',36);

  }
 }
 if(!mini&&!walking&&(selected||isMe))m.ring(x,y+.083,z,.58,.088,selected?'#ffe4a5':'#cdeaaf',32,.62);
 if(!p.alive){
  m.bevelBox(x,y+.055,z,.80,.13,.53,.065,'#6b746a',a);
  m.bevelBox(x,y+.17,z,.56,.58,.29,.05,'#929c91',a);
  m.ball(x,y+.74,z,.275,.23,.15,'#a1aaa0',0,16,8,a);
  const front=offset(rotation([0,.38,.156],a),x,y,z);m.box(...front,.30,.065,.026,'#c8c9b8',a);
  const crossP=offset(rotation([0,.28,.157],a),x,y,z);m.box(...crossP,.065,.31,.026,'#c8c9b8',a);return [x,y+1.10,z]
 }
 m.bodyStart=m.data.length;
 const stride=walking?Math.sin(time*13+i*.7)*.17:0,bob=walking?Math.abs(Math.sin(time*13+i*.7))*.065:Math.sin(time*2+i*1.37)*.018,base=y+bob+.067+(gesture?.bounce||0);
 const models=window.MafiaModels;
 if(models)models.append(m.data,look,{detail:m.detail,x,y:base,z,angle:a,walk:walking?Math.sin(time*13+i*.7):0,gesture,primary:ca,skin});
 if(p.ready&&!mini)m.ring(x,y+.078,z,.69,.035,'#c3e5a8',28,.65);
 const top=theme==='rabbit'?2.56:theme==='forest'?2.38:theme==='sky'||theme==='fin'?2.35:look.hat==='top'||look.hat==='point'?2.48:2.28;
 return [x,base+top,z];
}
// Cache complete idle meshes, rather than rebuilding ellipsoids every frame.
// Only transforms are repeated for static villagers; walking and expressive
// arm gestures retain their articulated geometry. Bounded memory on mobile.
const idleMeshes=new Map(),worldMeshes=new Map(),IDLE_LIMIT=20,WORLD_LIMIT=18;
function avatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false,chunk=false){
 if(walking||gesture)return buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking,gesture,mini);
 const look=appearance.normalize(p.appearance,i),key=JSON.stringify([look,!!p.alive,!!p.ready,!!selected,!!isMe,!!raised,!!mini,m.detail,m.detail>=.95?window.MafiaModels?.revision():0]);
 let cached=idleMeshes.get(key);
 if(!cached){
  const model=new Mesh(m.detail),anchor=buildAvatar(model,{...p,appearance:look},0,0,0,0,0,selected,isMe,raised,false,null,mini);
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
 return [x,y+(p.alive?2.50:1.10),z];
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
// Fixed world-space key light and real shadow maps keep shadows connected
// to characters and architecture, without downloading any renderer library.
const shadowVP=mini=>mul(ortho(mini?3.3:25,mini?3.3:25,.05,mini?9:48),lookAt(mini?[-2.9,5.3,3.3]:[-15,22,17],mini?[0,1.15,0]:[0,0,0]));
const vert='attribute vec3 aPos;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uVP;uniform mat4 uLightVP;varying vec3 vNormal;varying vec4 vMat;varying vec4 vShadow;varying float vLamp;void main(){vNormal=aNormal;vMat=aColor;float ang=atan(aPos.z,aPos.x);float unit=6.2831853/11.;float a=floor((ang+1.5707963)/unit+.5)*unit-1.5707963;vec3 q=aPos-vec3(cos(a)*6.83,1.84,sin(a)*6.83);vLamp=max(0.,1.-dot(q,q)/7.0);vShadow=uLightVP*vec4(aPos,1.);gl_Position=uVP*vec4(aPos,1.);}';
const frag='precision mediump float;uniform float uNight;uniform sampler2D uShadow;uniform float uShadowOn;uniform float uTexel;varying vec3 vNormal;varying vec4 vMat;varying vec4 vShadow;varying float vLamp;float shade(vec2 uv,float d){vec2 c=texture2D(uShadow,uv).rg;return step(d,c.r+c.g/255.);}void main(){vec3 n=normalize(vNormal+vec3(.00001));vec3 light=normalize(vec3(-.58,.82,.66));vec3 bounce=normalize(vec3(.53,.22,-.70));float k=pow(max(0.,dot(n,light)),.72);float f=max(0.,dot(n,bounce));float hemi=.64+.09*max(0.,n.y);float s=1.;if(uShadowOn>.5){vec3 t=vShadow.xyz*.5+.5;float d=t.z-max(.0016,.0034*(1.-max(0.,dot(n,light))));if(t.x>.003&&t.x<.997&&t.y>.003&&t.y<.997){s=0.;for(int x=-1;x<=1;x++){for(int y=-1;y<=1;y++){s+=shade(t.xy+vec2(float(x),float(y))*uTexel,d);}}s/=9.;}}vec3 day=vMat.rgb*(vec3(hemi)+vec3(.42,.38,.34)*k*(.56+.44*s)+vec3(.09,.11,.13)*f);day+=vec3(.025,.013,.006)*max(0.,-n.y);vec3 evening=day*vec3(.49,.60,.92)+vMat.rgb*vec3(.27,.15,.045)*vLamp*vLamp;vec3 emission=vMat.rgb*(.83+.17*uNight);gl_FragColor=vec4(mix(mix(day,evening,uNight),emission,vMat.a),1.);}';
const depthVert='attribute vec3 aPos;uniform mat4 uLightVP;void main(){gl_Position=uLightVP*vec4(aPos,1.);}';
const depthFrag='precision highp float;void main(){float d=gl_FragCoord.z;vec2 enc=vec2(d,fract(d*255.));enc.x-=enc.y/255.;gl_FragColor=vec4(enc,0.,1.);}';
function shader(gl,type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
function createScene(canvas,labels,{preview=false,avatarPreview=false,onSelect=()=>{},fallback=null}={}){
 let gl=null,ctx=null,program=null,ap,an,ac,vp,nightU,staticBuffer,dynamicBuffer;const village=avatarPreview?new Float32Array():makeVillage();let previewLook=appearance.defaultFor(0);
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)throw Error('WebGL unavailable');program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.enable(gl.DEPTH_TEST);ap=gl.getAttribLocation(program,'aPos');an=gl.getAttribLocation(program,'aNormal');ac=gl.getAttribLocation(program,'aColor');vp=gl.getUniformLocation(program,'uVP');nightU=gl.getUniformLocation(program,'uNight');staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,village,gl.STATIC_DRAW);canvas.dataset.renderer='webgl'}catch(e){if(gl){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement}gl=null;ctx=canvas.getContext('2d',{alpha:false});canvas.dataset.renderer='canvas3d';if(!ctx){if(fallback)fallback.hidden=false;return {update(){},select(){},reset(){},zoomBy(){},playAbility(){},clearAbility(){},setAppearance(){}}}}
 const lm=shadowVP(avatarPreview);let shadow=null,shadowDirty=true;
 if(gl&&typeof gl.createFramebuffer==='function'){
  try{
   const size=avatarPreview?768:1024,prog=gl.createProgram();
   gl.attachShader(prog,shader(gl,gl.VERTEX_SHADER,depthVert));gl.attachShader(prog,shader(gl,gl.FRAGMENT_SHADER,depthFrag));gl.linkProgram(prog);
   if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('shadow shader');
   const tex=gl.createTexture(),fb=gl.createFramebuffer(),rb=gl.createRenderbuffer();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
   gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('shadow framebuffer');
   shadow={size,prog,tex,fb,rb,pos:gl.getAttribLocation(prog,'aPos'),depthVP:gl.getUniformLocation(prog,'uLightVP'),map:gl.getUniformLocation(program,'uShadow'),matrix:gl.getUniformLocation(program,'uLightVP'),on:gl.getUniformLocation(program,'uShadowOn'),texel:gl.getUniformLocation(program,'uTexel')};
   canvas.dataset.shadows='true';
  }catch(e){canvas.dataset.shadows='false'}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(program)}
 }
 function renderGPU(data,changed,mat,pw,ph,bg,nn){
  if(changed){gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);shadowDirty=true}
  if(shadow&&shadowDirty){
   gl.bindFramebuffer(gl.FRAMEBUFFER,shadow.fb);gl.viewport(0,0,shadow.size,shadow.size);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(shadow.prog);gl.uniformMatrix4fv(shadow.depthVP,false,lm);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,3);
   for(const [buffer,length] of [[staticBuffer,village.length],[dynamicBuffer,data.length]]){if(!length)continue;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(shadow.pos);gl.vertexAttribPointer(shadow.pos,3,gl.FLOAT,false,40,0);gl.drawArrays(gl.TRIANGLES,0,length/10)}
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=false;
  }
  gl.viewport(0,0,pw,ph);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniformMatrix4fv(vp,false,mat);gl.uniform1f(nightU,nn);
  if(shadow){gl.uniformMatrix4fv(shadow.matrix,false,lm);gl.uniform1f(shadow.on,1);gl.uniform1f(shadow.texel,1/shadow.size);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadow.tex);gl.uniform1i(shadow.map,0)}
  if(village.length)draw(staticBuffer,village.length);if(data.length)draw(dynamicBuffer,data.length);
 }
 const mobileZoom=matchMedia('(orientation: landscape) and (max-height: 620px)'),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');let state=null,stateSync=0,selection=null,angle=.10,avatarAngle=Math.atan2(1.65,6.5),night=0,drag=null,last=0,zoom=1,focus=0,overview=0,privateCue=null;const labelMap=new Map(),leaderMap=new Map(),labelSize=new Map(),speechNodes=new Map(),transitions=new Map(),movement=villageLayout.createMovement();
 const mock=Array.from({length:7},(_,i)=>({id:'p'+i,name:'',alive:true}));
 function draw(buffer,count){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [a,n,o] of [[ap,3,0],[an,3,12],[ac,4,24]]){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,40,o)}gl.drawArrays(gl.TRIANGLES,0,count/10)}
 // A software 3D depth buffer avoids painter-order artifacts on low-end/unsupported GPUs.
 let cpuCache=null,worldPacket=null,wardrobePacket=null;
 function meshPacket(mesh){
  const prior=worldPacket,d=mesh.data,parts=mesh.chunks;
  if(prior&&parts.length&&prior.parts.length===parts.length&&parts.every((p,i)=>p===prior.parts[i])&&prior.loose.length===d.length&&d.every((v,i)=>v===prior.loose[i]))return {data:prior.data,changed:false};
  const data=mesh.finish();worldPacket={data,parts,loose:d};return {data,changed:true};
 }
 function drawCanvas(mat,w,h,dpr,bg,data){
   const W=canvas.width,H=canvas.height,N=W*H,light=norm([-.58,.82,.66]),fill=norm([.53,.22,-.70]),tint=[.49,.60,.92],nn=Math.round(night*24)/24;
   const pixel=(r,g,b)=>(0xff000000|((b&255)<<16)|((g&255)<<8)|(r&255))>>>0;
   const key=`${W}:${H}:${nn}:${Array.from(mat).map(v=>v.toFixed(4)).join(',')}`;
   const S=avatarPreview?512:640,shadowDepth=new Float32Array(S*S);shadowDepth.fill(Infinity);
   const lightProject=(x,y,z)=>[(lm[0]*x+lm[4]*y+lm[8]*z+lm[12])*.5*S+S*.5,(lm[1]*x+lm[5]*y+lm[9]*z+lm[13])*.5*S+S*.5,(lm[2]*x+lm[6]*y+lm[10]*z+lm[14])*.5+.5];
   function depthRaster(mesh){for(let i=0;i<mesh.length;i+=30){const a=lightProject(mesh[i],mesh[i+1],mesh[i+2]),b=lightProject(mesh[i+10],mesh[i+11],mesh[i+12]),c=lightProject(mesh[i+20],mesh[i+21],mesh[i+22]);
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(area)<.04)continue;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(S-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(S-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const du=(c[1]-a[1])/area,dv=-(b[1]-a[1])/area,uy=-(c[0]-a[0])/area,vy=(b[0]-a[0])/area,offset=Math.min(.015,1.6*(Math.abs((b[2]-a[2])*du+(c[2]-a[2])*dv)+Math.abs((b[2]-a[2])*uy+(c[2]-a[2])*vy))+.0003);
    for(let y=y0;y<=y1;y++){let u=(x0+.5-a[0])*du+(y+.5-a[1])*uy,v=(x0+.5-a[0])*dv+(y+.5-a[1])*vy;for(let x=x0;x<=x1;x++,u+=du,v+=dv){if(u<0||v<0||u+v>1)continue;const d=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])+offset,k=y*S+x;if(d<shadowDepth[k])shadowDepth[k]=d}}
   }}
   depthRaster(village);depthRaster(data);
   function shadowAt(x,y,z,bias){if(x<1||y<1||x>S-2||y>S-2)return 1;const xx=Math.floor(x),yy=Math.floor(y);let sum=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)sum+=+(z-bias<=shadowDepth[(yy+i)*S+xx+j]);return sum/9}
   function raster(mesh,colors,depth){
    for(let i=0;i<mesh.length;i+=30){let x0,y0,z0,x1,y1,z1,x2,y2,z2;const projected=[];
     for(let j=0;j<3;j++){let k=i+j*10,x=mesh[k],y=mesh[k+1],z=mesh[k+2];projected.push([(mat[0]*x+mat[4]*y+mat[8]*z+mat[12])*.5*W+W*.5,H*.5-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])*.5*H,mat[2]*x+mat[6]*y+mat[10]*z+mat[14]])}
     [[x0,y0,z0],[x1,y1,z1],[x2,y2,z2]]=projected;
     const area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if(Math.abs(area)<.06)continue;
     const minX=Math.max(0,Math.floor(Math.min(x0,x1,x2))),maxX=Math.min(W-1,Math.ceil(Math.max(x0,x1,x2))),minY=Math.max(0,Math.floor(Math.min(y0,y1,y2))),maxY=Math.min(H-1,Math.ceil(Math.max(y0,y1,y2)));if(minX>maxX||minY>maxY)continue;
     const inv=1/area,dx1=(y2-y0)*inv,dy1=-(x2-x0)*inv,dx2=-(y1-y0)*inv,dy2=(x1-x0)*inv;
     const lp=[0,10,20].map(k=>lightProject(mesh[i+k],mesh[i+k+1],mesh[i+k+2]));
     const lit=offs=>{const n=norm([mesh[offs+3],mesh[offs+4],mesh[offs+5]]),k=Math.pow(Math.max(0,dot(n,light)),.72),f=Math.max(0,dot(n,fill)),hemi=.64+.09*Math.max(0,n[1]),em=mesh[offs+9];return [0,1,2].map(j=>{let v=mesh[offs+6+j],angle=Math.round((Math.atan2(mesh[offs+2],mesh[offs])+PI/2)/(TAU/11))*TAU/11-PI/2,lam=Math.max(0,1-((mesh[offs]-Math.cos(angle)*6.83)**2+(mesh[offs+1]-1.84)**2+(mesh[offs+2]-Math.sin(angle)*6.83)**2)/7),lum=hemi+[.42,.38,.34][j]*k+[.09,.11,.13][j]*f;return 255*clamp((v*lum+[.025,.013,.006][j]*Math.max(0,-n[1]))*(1-nn+nn*tint[j])*(1-em)+v*(.83+.17*nn)*em+v*[.27,.15,.045][j]*lam*lam*nn*(1-em),0,1)})};
     const c0=lit(i),c1=lit(i+10),c2=lit(i+20),dr1=c1[0]-c0[0],dg1=c1[1]-c0[1],db1=c1[2]-c0[2],dr2=c2[0]-c0[0],dg2=c2[1]-c0[1],db2=c2[2]-c0[2];
     const bias=Math.max(.0016,.0034*(1-Math.max(0,dot(norm([mesh[i+3],mesh[i+4],mesh[i+5]]),light)))),strength=.19*(1-mesh[i+9]);
     for(let y=minY;y<=maxY;y++){let u=(minX+.5-x0)*dx1+(y+.5-y0)*dy1,v=(minX+.5-x0)*dx2+(y+.5-y0)*dy2,idx=y*W+minX;for(let x=minX;x<=maxX;x++,idx++,u+=dx1,v+=dx2){if(u<-.0001||v<-.0001||u+v>1.0001)continue;const z=z0+(z1-z0)*u+(z2-z0)*v;if(z<depth[idx]){depth[idx]=z;const lx=lp[0][0]+u*(lp[1][0]-lp[0][0])+v*(lp[2][0]-lp[0][0]),ly=lp[0][1]+u*(lp[1][1]-lp[0][1])+v*(lp[2][1]-lp[0][1]),lz=lp[0][2]+u*(lp[1][2]-lp[0][2])+v*(lp[2][2]-lp[0][2]),factor=1-strength*(1-shadowAt(lx,ly,lz,bias));colors[idx]=pixel((c0[0]+dr1*u+dr2*v)*factor,(c0[1]+dg1*u+dg2*v)*factor,(c0[2]+db1*u+db2*v)*factor)}}}
    }
   }
   if(!cpuCache||cpuCache.key!==key||cpuCache.data!==data){const image=ctx.createImageData(W,H),pixels=new Uint32Array(image.data.buffer),staticPixels=new Uint32Array(N),staticDepth=new Float32Array(N),dynamicDepth=new Float32Array(N);staticPixels.fill(pixel(...bg.map(v=>Math.round(v*255))));staticDepth.fill(Infinity);raster(village,staticPixels,staticDepth);cpuCache={key,data,image,pixels,staticPixels,staticDepth,dynamicDepth}}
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
 function reset(){angle=.10;avatarAngle=Math.atan2(1.65,6.5);zoom=1}
 function zoomBy(f){zoom=clamp(zoom*f,.76,1.85)}
 const pointers=new Map();let pinch=null;
 const distance=()=>{const a=[...pointers.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};
 canvas.addEventListener('pointerdown',e=>{if(preview)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){pinch={distance:distance(),zoom};drag=null}else if(pointers.size===1)drag={x:e.clientX,a:avatarPreview?avatarAngle:angle}});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(avatarPreview){if(drag&&pointers.size===1)avatarAngle=drag.a+(e.clientX-drag.x)*.013;return}if(pinch&&pointers.size===2&&pinch.distance>5)zoom=clamp(pinch.zoom*distance()/pinch.distance,.76,1.85);else if(drag&&pointers.size===1)angle=clamp(drag.a+(e.clientX-drag.x)*.004,-.65,.65)});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(pointers.size===1){const p=[...pointers.values()][0];drag={x:p.x,a:avatarPreview?avatarAngle:angle}}});
 canvas.addEventListener('wheel',e=>{if(preview||avatarPreview)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))},{passive:false});
 function frame(ms){requestAnimationFrame(frame);if(!canvas.clientWidth||!canvas.clientHeight||document.hidden||ms-last<(gl?30:95))return;const dt=Math.min(.25,Math.max(0,(ms-last)/1000));last=ms;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=gl?Math.min(devicePixelRatio||1,1.5):Math.min(devicePixelRatio||1,1,960/w,680/h),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}const time=ms/1000,s=state,players=preview?mock:(s?.players||[]),isNight=s&&['night','nightResult'].includes(s.phase);night+=(Number(!!isNight)-night)*(reduceMotion.matches?1:1-Math.exp(-dt*2.8));const bg=[.15*(1-night)+.035*night,.24*(1-night)+.065*night,.19*(1-night)+.115*night];const aspect=w/h;if(avatarPreview){
 const viewH=Math.max(3.05,1.95/aspect),mat=mul(ortho(viewH*aspect,viewH,.1,40),lookAt([Math.sin(avatarAngle)*6.706,2.03,Math.cos(avatarAngle)*6.706],[0,1.28,0])),m=new Mesh(1);
 const key=JSON.stringify([previewLook,window.MafiaModels?.revision()]),changed=wardrobePacket?.key!==key;
 if(changed){avatar(m,{alive:true,appearance:previewLook},0,0,0,0,0,false,false,false);wardrobePacket={key,data:m.finish()}}
 const data=wardrobePacket.data;
 if(gl)renderGPU(data,changed,mat,pw,ph,[.077,.125,.098],0)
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
 const packet=meshPacket(m),data=packet.data;if(gl)renderGPU(data,packet.changed,mat,pw,ph,bg,night);else drawCanvas(mat,w,h,dpr,bg,data)}
 requestAnimationFrame(frame);return {update(s){update(s);labelStyle()},select(id){selection=id;labelStyle()},reset,zoomBy,setAppearance(value){previewLook=appearance.normalize(value);window.MafiaModels?.request(previewLook)},playAbility(cue){if(!preview&&state?.code===cue.code&&state.day===cue.day&&villageLayout.isHomePhase(state.phase))privateCue={...cue,time:performance.now()/1000}},clearAbility(){privateCue=null}};
}
window.MafiaScene={create:createScene};
})();
