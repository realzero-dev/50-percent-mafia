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
function animatedArm(m,local,b,ball,side,pose,weight,coat,skin){
 const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*weight),shoulder=[side*.34,1.03,0];
 const elbow=mix([side*.40,.87,0],pose.elbow),hand=mix([side*.43,.65,.045],pose.hand);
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
 sky:{hair:'#653c2b',main:'#4d7691',shirt:'#e2ac47',pants:'#4c7392',shoe:'#e7d5b6',sleeve:'#e3b047',trim:'#f3e5cf'},
 star:{hair:'#302a2a',main:'#e3a729',shirt:'#a6312d',pants:'#464140',shoe:'#9e3331',sleeve:'#e5ad35',trim:'#f2d6a0'},
 forest:{hair:'#69462f',main:'#687b43',shirt:'#6b8248',pants:'#566c3e',shoe:'#e9d8b6',sleeve:'#687e45',trim:'#e6cf9e'},
 fin:{hair:'#853c36',main:'#aa443c',shirt:'#8c3731',pants:'#3f4144',shoe:'#9f4038',sleeve:'#a6473e',trim:'#eddfc4'},
 rabbit:{hair:'#2c2b30',main:'#8962a5',shirt:'#8962a5',pants:'#444043',shoe:'#865b9f',sleeve:'#8e65ac',trim:'#f0dfc6'},
 amber:{hair:'#c07d3f',main:'#ce923f',shirt:'#785237',pants:'#624831',shoe:'#d7b88d',sleeve:'#e7d6b4',trim:'#e9d4ac'}
};
// Smooth, tapered cross-section mesh. Geometry, normals and detail are part
// of the in-game avatar (not a flat concept picture). All dimensions are in
// world units, so walking, camera framing and player selection stay intact.
function sculpt(m,local,sections,color,segments=18,arc=[0,TAU],shade=0){
 segments=Math.max(8,Math.round(segments*m.detail));
 const rings=sections.map(([x,y,z,rx,rz,twist=0])=>Array.from({length:segments+1},(_,i)=>{
  const a=arc[0]+(arc[1]-arc[0])*i/segments;
  return local(x+Math.sin(a)*rx+Math.cos(a)*twist,y,z+Math.cos(a)*rz);
 }));
 const full=arc[1]-arc[0]>TAU-.01,c=typeof color==='string'?rgb(color):color;
 const vertex=(j,i)=>{
  const a=rings[j],prev=full?(i+segments-1)%segments:Math.max(0,i-1),next=full?(i+1)%segments:Math.min(segments,i+1);
  const tangent=sub(a[next],a[prev]),vertical=sub(rings[Math.min(j+1,rings.length-1)][i],rings[Math.max(0,j-1)][i]);
  const n=norm(cross(tangent,vertical)),edge=1-shade*(1-j/(rings.length-1));
  return [...a[i],...n,...c.map(v=>v*edge),0];
 };
 const vertices=rings.map((r,j)=>r.map((_,i)=>vertex(j,i)));
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<segments;i++){
  m.data.push(...vertices[j][i],...vertices[j][i+1],...vertices[j+1][i+1],...vertices[j][i],...vertices[j+1][i+1],...vertices[j+1][i]);
 }
 if(full){m.face([...rings[0]].reverse(),c);m.face(rings.at(-1),c)}
}
// Hair locks use a sculpted, tapered sweep: a rounded root bends toward a
// pointed end. The same continuous volume is readable from every angle.
function lock(m,local,points,color,segments=10){
 const source=points,steps=m.detail===1?2:1;
 if(steps>1){points=[];for(let i=0;i<source.length-1;i++)for(let k=0;k<steps;k++){const t=k/steps,a=source[Math.max(0,i-1)],b=source[i],c=source[i+1],d=source[Math.min(source.length-1,i+2)];points.push(b.map((v,j)=>{const q=.5*((2*v)+(-a[j]+c[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(-a[j]+3*v-3*c[j]+d[j])*t*t*t);return j<3?q:Math.max(.005,q)}))}points.push(source.at(-1))}
 segments=Math.max(7,Math.round(segments*m.detail));
 const nodes=points.map(([x,y,z,rx,rz],i)=>{
  const prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)],dir=norm(sub(next.slice(0,3),prev.slice(0,3)));
  const u=norm(cross(dir,[0,0,1])),v=norm(cross(u,dir));
  return Array.from({length:segments},(_,j)=>{
   const a=j*TAU/segments,co=Math.cos(a),si=Math.sin(a);
   const p=[x,y,z].map((q,k)=>q+co*rx*u[k]+si*rz*v[k]);
   const nw=norm(u.map((q,k)=>q*co/Math.max(.005,rx)+v[k]*si/Math.max(.005,rz)));
   const world=local(...p),nn=norm(sub(local(p[0]+nw[0],p[1]+nw[1],p[2]+nw[2]),world));
   return [...world,...nn,...rgb(color).map(c=>c*(.88+.12*Math.sin(Math.PI*i/(points.length-1)))),0];
  })
 });
 for(let i=0;i<nodes.length-1;i++)for(let j=0;j<segments;j++){const k=(j+1)%segments;m.data.push(...nodes[i][j],...nodes[i][k],...nodes[i+1][k],...nodes[i][j],...nodes[i+1][k],...nodes[i+1][j])}
}
function hoodShell(m,local,color,lining){
 const c=[0,1.56,-.042],rx=.539,ry=.565,rz=.458,n=24,rows=10;
 function shell(radius,shade){
  const grid=Array.from({length:rows+1},(_,i)=>Array.from({length:n+1},(_,j)=>{
   const p=.98+(PI-.98)*i/rows,a=j*TAU/n,q=[rx*Math.sin(p)*Math.cos(a),ry*Math.sin(p)*Math.sin(a),rz*Math.cos(p)];
   const l=local(c[0]+q[0]*radius,c[1]+q[1]*radius,c[2]+q[2]*radius),normal=norm([q[0]/(rx*rx),q[1]/(ry*ry),q[2]/(rz*rz)]),nn=norm(sub(local(...normal),local(0,0,0)));
   return [...l,...nn,...rgb(shade).map(v=>v*(.89+.11*Math.sin(p))),0];
  }));
  for(let i=0;i<rows;i++)for(let j=0;j<n;j++)m.data.push(...grid[i][j],...grid[i][j+1],...grid[i+1][j+1],...grid[i][j],...grid[i+1][j+1],...grid[i+1][j])
 }
 shell(1,color);shell(.92,lining);
 // Rolled fabric rim, not a solid blob behind the face.
 const rings=Array.from({length:n+1},(_,j)=>{const a=j*TAU/n;return Array.from({length:7},(_,i)=>{const b=i*TAU/7,r=.036*Math.cos(b),p=[c[0]+(rx*Math.sin(.98)+r)*Math.cos(a),c[1]+(ry*Math.sin(.98)+r)*Math.sin(a),c[2]+rz*Math.cos(.98)+.036*Math.sin(b)],nn=norm(sub(local(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)),local(0,0,0)));return [...local(...p),...nn,...rgb(color),0]})});
 for(let j=0;j<n;j++)for(let i=0;i<7;i++){const k=(i+1)%7;m.data.push(...rings[j][i],...rings[j][k],...rings[j+1][k],...rings[j][i],...rings[j+1][k],...rings[j+1][i])}
}
function buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false){
 const look=appearance.normalize(p.appearance,i),theme=look.theme,ca=appearance.option('color',look.color).hex,skin=appearance.option('skin',look.skin).hex;
 const a=angle+(gesture?.turn||0),y=raised?.44:.082;
 const pal=THEME_MATERIALS[theme]||{hair:'#49352c',main:ca,shirt:ca,pants:'#514c43',shoe:'#504039',sleeve:ca,trim:'#e4d4b6'};
 const {hair,main,shirt,pants,shoe,sleeve,trim}=pal;
 if(!mini){
  if(walking)m.cyl(x,y-.009,z,.34,.34,.012,'#776d59',14);
  else{
   // Beveled miniature base and soft layered contact shadows.
   m.cyl(x,y-.035,z,.67,.70,.045,'#75634d',28);
   m.cyl(x,y+.010,z,.70,.70,.040,'#91806b',28);
   m.cyl(x,y+.050,z,.70,.65,.025,'#c2ad91',28);
   if(p.alive){for(let j=0;j<5;j++)m.cyl(x+.018*j,y+.082+j*.007,z-.025*j,.48-j*.069,.48-j*.069,.003,['#b1a087','#a5967e','#9b8b72','#8f7e67','#80725d'][j],28)}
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
 const local=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,base,z);
 const b=(xx,yy,zz,w,h,d,c,em=0)=>m.box(...local(xx,yy,zz),w,h,d,c,a,em);
 const soft=(xx,yy,zz,w,h,d,c,r=.035)=>m.bevelBox(...local(xx,yy,zz),w,h,d,r,c,a);
 const ball=(xx,yy,zz,rx,ry,rz,c,em=0,tilt=0,n=16,lat=8)=>m.ball(...local(xx,yy,zz),rx,ry,rz,c,em,n,lat,a,tilt);
 const tube=(xx,yy,zz,r1,r2,h,c,n=20)=>m.cyl(...local(xx,yy,zz),r1,r2,h,c,n,a);
 const loft=(sections,c,n=18,arc=[0,TAU],shade=.08)=>sculpt(m,local,sections,c,n,arc,shade);
 const curl=(pts,c,n=10)=>lock(m,local,pts,c,n);
 const stitch=(xx,yy,zz,w=.025)=>ball(xx,yy,zz,w,.008,.008,trim,0,0,6,3);
 const twoTone=theme==='fin'||theme==='amber',hood=theme==='forest'||theme==='rabbit';
 // Long enough legs to read as trousers, with moulded hems and a separate sole.
 for(const side of [-1,1]){
  const step=Math.max(0,side*stride)*.42,d=side*stride;
  loft([[side*.158,.015+step,.072+d,.145,.195],[side*.158,.045+step,.073+d,.167,.224],[side*.158,.090+step,.073+d,.166,.224],[side*.158,.117+step,.065+d,.151,.197]],trim,16);
  ball(side*.158,.140+step,.060+d,.157,.105,.211,shoe);
  ball(side*.158,.156+step,.209+d,.136,.069,.074,theme==='sky'||theme==='forest'||theme==='amber'? '#e9d8b4':theme==='star'?'#a83a34':trim,0,0,14,7);
  if(theme!=='star')for(const n of [-1,0,1])stitch(side*.158+n*.055,.218+step,.103+d,.020);
  loft([[side*.153,.19+step,d*.55,.146,.143],[side*.151,.235+step,d*.55,.157,.15],[side*.15,.33+step,d*.4,.153,.15],[side*.145,.49+step,d*.1,.163,.162],[side*.14,.61,0,.157,.165]],pants,16);
  if(theme==='sky'||theme==='forest')loft([[side*.153,.201+step,d*.55,.15,.151],[side*.153,.237+step,d*.55,.163,.157],[side*.153,.275+step,d*.55,.157,.153]],theme==='sky'?'#88a9b5':'#82965b',14);
  if(theme==='sky'){soft(side*.23,.33+step,d*.35+.12,.145,.135,.08,'#6288a0',.032);ball(side*.24,.443+step,d*.35+.17,.02,.02,.012,'#dcb36c',0,0,8,4)}
 }
 // Rounded shoulder and waist contours, rather than a cylinder with flat panels.
 const body=[[0,.52,0,.295,.202],[0,.57,0,.354,.232],[0,.70,0,.361,.245],[0,.91,0,.341,.226],[0,1.055,0,.296,.205],[0,1.12,0,.18,.16]];
 loft(body,shirt,20);
 ball(0,1.145,0,.115,.125,.115,skin);
 if(theme==='sky'){
  // Actual horizontal knit stripes, bib with thickness, straps and pocket.
  for(const yy of [.76,.88,1.00])loft([[0,yy-.029,0,.352-(yy-.76)*.19,.246-(yy-.76)*.15],[0,yy+.03,0,.351-(yy-.76)*.19,.247-(yy-.76)*.15]],trim,20);
  loft([[0,.52,0,.31,.217],[0,.57,0,.362,.245],[0,.70,0,.369,.253],[0,.78,0,.355,.246]],main,20);
  soft(0,.70,.226,.48,.255,.11,main,.05);ball(0,.819,.291,.120,.087,.035,'#638ca6',0,0,18,9);
  for(const side of [-1,1]){
   curl([[side*.19,.94,.27,.038,.025],[side*.17,1.02,.225,.045,.028],[side*.19,1.105,.13,.042,.027],[side*.20,1.08,-.17,.024,.023]],main);
   ball(side*.177,.94,.300,.033,.033,.020,'#e1b966',0,0,12,6);
  }
 }else if(theme==='forest'){
  loft([[0,.50,.0,.335,.248],[0,.59,0,.369,.26],[0,.74,0,.368,.264],[0,.91,0,.28,.24]],'#875638',20,[-1.12,1.12]);
  soft(0,.56,.235,.57,.29,.11,'#875638',.055);
  for(const side of [-1,1]){
   soft(side*.149,.62,.307,.245,.135,.07,'#a47046',.035);
   for(let k=0;k<4;k++)stitch(side*.149-.083+k*.054,.751,.348,.014);
   curl([[side*.192,.91,.268,.034,.022],[side*.19,1.04,.210,.04,.023],[side*.17,1.13,.06,.034,.022],[side*.18,1.04,-.16,.025,.017]],'#b08355');
   ball(side*.19,.91,.291,.031,.031,.018,'#d6ad69',0,0,10,5);
  }
  soft(-.155,.756,.31,.032,.12,.035,'#bdc0a8',.007);ball(-.155,.878,.33,.043,.058,.02,'#a8ab99');
  soft(.10,.755,.31,.023,.12,.027,'#ccae80',.006);ball(.134,.861,.33,.053,.037,.021,'#77965d',0,.42);
 }else if(theme==='rabbit'){
  loft([[0,.52,0,.302,.226],[0,.57,0,.369,.255],[0,.62,0,.367,.253]],trim,20);
  loft([[0,.67,.22,.19,.079],[0,.695,.23,.221,.083],[0,.80,.23,.185,.09],[0,.835,.23,.13,.061]],'#ae8cc3',16);
  for(const side of [-1,1]){
   curl([[side*.066,1.06,.229,.021,.021],[side*.072,.97,.262,.020,.02],[side*.069,.885,.269,.021,.021]],trim,8);
   ball(side*.069,.875,.27,.024,.031,.023,trim,0,0,10,5)
  }
 }else if(theme==='star'||twoTone||!theme&&look.outfit==='coat'){
  const coatBottom=theme==='star'||look.outfit==='coat'&&!theme?.37:.535;
  const coat=[[0,coatBottom,0,.35,.262],[0,coatBottom+.04,0,.409,.277],[0,.65,0,.385,.267],[0,.90,0,.358,.25],[0,1.06,0,.308,.216],[0,1.12,0,.22,.17]];
  loft(coat,main,22,[.38,TAU-.38],.10);
  for(const side of [-1,1]){
   // Tailored, curved jacket facings and lapels; rolled edges and pockets.
   const frontCol=theme==='fin'?'#eee0c6':main;
   if(twoTone)soft(side*.205,.61,.242,.225,.40,.10,frontCol,.045);
   curl([[side*.13,coatBottom+.05,.265,.03,.022],[side*.125,.63,.275,.031,.025],[side*.117,.88,.263,.030,.021],[side*.16,1.073,.22,.037,.024]],main,10);
   ball(side*.177,1.089,.206,.118,.066,.095,theme==='star'?'#f3bd45':trim,0,-side*.48,14,7);
   soft(side*.235,.62,.283,.155,.11,.060,theme==='star'?'#e18f37':main,.029);
   ball(side*.231,.723,.317,.017,.016,.012,trim,0,0,8,4);
  }
  if(theme==='star'){soft(0,.57,.254,.232,.062,.045,'#423830',.015);soft(0,.574,.283,.10,.051,.025,'#b5a68a',.01);starShape(m,local,.195,.90,.309,.046,.018,'#eac75f')}
  else for(const yy of [.68,.81,.94])ball(0,yy,.269,.021,.021,.017,trim,0,0,10,5);
  if(theme==='fin'){m.face([local(.14,.82,.31),local(.27,.82,.31),local(.205,.934,.31)],main);soft(.205,.788,.315,.13,.024,.01,main,.004)}
  if(theme==='amber'){ball(.20,.89,.312,.046,.036,.017,trim);for(const dx of [-.040,0,.040])ball(.20+dx,.939,.312,.016,.020,.013,trim,0,0,8,4)}
 }else if(look.outfit==='cape'){
  loft([[0,.45,-.06,.40,.28],[0,.51,-.06,.423,.29],[0,.83,-.035,.35,.26],[0,1.09,-.01,.29,.21]],main,20,[.66,TAU-.66]);
  ball(0,1.028,.235,.060,.056,.026,'#d8b46b');
 }else if(look.outfit==='explorer'){
  for(let j=0;j<5;j++)soft(-.19+j*.085,1.025-j*.085,.22,.13,.065,.055,'#92714b',.022);
  soft(.25,.59,.192,.23,.25,.18,'#a47c4d',.052);soft(.25,.78,.25,.24,.063,.07,trim,.020);
 }else{
  for(const side of [-1,1])soft(side*.16,.57,.193,.29,.40,.12,main,.052);
  for(const yy of [.70,.83,.95])ball(0,yy,.271,.022,.022,.015,trim,0,0,10,5);
 }
 // Shoulders, elbows and wrists are tapered. The original gesture pose is
 // retained and remapped to the longer sleeve rig.
 if(gesture){
  const transform=pose=>({...pose,elbow:[pose.elbow[0],pose.elbow[1]+.13,pose.elbow[2]],hand:[pose.hand[0],pose.hand[1]+.13,pose.hand[2]]});
  animatedArm(m,local,b,ball,-1,transform(gesture.left),gesture.weight,sleeve,skin);
  animatedArm(m,local,b,ball,1,transform(gesture.right),gesture.weight,sleeve,skin);
 }else for(const side of [-1,1]){
  const d=-side*stride*.6,handX=side*.438;
  curl([[side*.258,1.022,0,.075,.087],[side*.342,.985,d*.25,.141,.143],[side*.382,.867,d*.55,.140,.137],[side*.416,.755,d*.8,.126,.126],[handX,.686,d,.112,.112]],sleeve,14);
  ball(handX,.694,d,.126,.058,.118,trim,0,side*-.24,14,7);
  if(theme==='sky')for(const yy of [.79,.89])ball(side*(.416-(yy-.755)*.20),yy,d*.7,.139,.032,.136,trim,0,side*-.24,13,6);
  ball(handX+side*.014,.613,d+.035,.120,.139,.113,skin,0,side*-.20);
  ball(handX-side*.080,.640,d+.091,.049,.071,.051,skin,0,side*.34,10,5);
 }
 // Original sculpted silhouette: cheek volume, small ears and a rounded jaw.
 if(theme==='sky'){
  for(const side of [-1,1]){
   curl([[side*.16,1.79,-.20,.23,.20],[side*.32,1.59,-.24,.21,.22],[side*.43,1.34,-.23,.18,.19],[side*.42,1.12,-.23,.18,.20],[side*.54,.91,-.20,.16,.17],[side*.48,.70,-.16,.138,.14],[side*.36,.54,-.15,.012,.018]],hair,14);
   curl([[side*.29,1.69,-.05,.16,.16],[side*.42,1.49,-.06,.16,.17],[side*.40,1.27,-.08,.13,.15],[side*.53,1.09,-.09,.15,.16],[side*.53,.88,-.06,.115,.123],[side*.41,.74,-.03,.012,.014]],'#795039',12);
  }
 }
 if(theme==='star'){
  curl([[.20,1.87,-.223,.12,.145],[.37,1.72,-.25,.19,.19],[.47,1.53,-.30,.19,.20],[.55,1.33,-.25,.154,.15],[.54,1.13,-.18,.085,.09],[.47,.99,-.15,.010,.010]],hair,14);
 }
 if(hood)hoodShell(m,local,main,theme==='forest'?'#475431':'#5d406e');
 const skinColor=rgb(skin);
 const faceTint=([x,y,z])=>{const blush=Math.exp(-((Math.abs(x)-.58)**2*22+(y+.34)**2*20))*Math.max(0,z),hairAO=1-.17*Math.max(0,y+.12)*Math.max(0,z),chin=1-.07*Math.max(0,-y);return skinColor.map((v,j)=>clamp(v*hairAO*chin+blush*[.035,-.033,-.038][j],0,1))};
 ball(0,1.54,.018,.414,.382,.355,faceTint,0,0,30,18);
 for(const side of [-1,1]){
  ball(side*.374,1.46,.040,.079,.108,.086,skin,0,0,14,7);
  ball(side*.414,1.47,.09,.036,.064,.026,'#d99b80',0,0,10,5);
 }
 // Continuous curved locks, each terminating in a fine taper. Varied
 // silhouettes for haircuts, rather than identical round fringe balls.
 ball(0,1.733,-.04,hood?.382:.435,hood?.237:.263,hood?.335:.367,hair,0,0,24,12);
 const warm=theme==='amber'?'#ce8946':theme==='fin'?'#87453a':theme==='sky'?'#795039':theme==='star'||theme==='rabbit'?'#383331':'#74513b';
 const locks=[
  [[-.06,1.915,-.02,.13,.10],[-.19,1.85,.20,.17,.123],[-.32,1.76,.275,.123,.091],[-.431,1.69,.18,.012,.012]],
  [[.04,1.918,.015,.12,.115],[-.04,1.82,.28,.15,.115],[-.14,1.69,.345,.115,.068],[-.215,1.61,.28,.010,.010]],
  [[.14,1.916,-.006,.13,.12],[.13,1.83,.24,.165,.118],[.065,1.68,.347,.121,.071],[-.025,1.605,.32,.009,.009]],
  [[.156,1.905,-.09,.14,.12],[.29,1.83,.13,.145,.126],[.34,1.69,.25,.117,.08],[.435,1.61,.18,.012,.012]]
 ];
 locks.forEach((pts,i)=>{
 const shape=pts.map(([x,y,z,rx,rz],k)=>[x+(theme==='sky'&&i===0?-.025*k:theme==='amber'&&i===2?.028*k:0),y+(theme==='star'&&i===0?.015*k:theme==='fin'&&i===0?-.012*k:0),z,rx,rz]);
 curl(hood?shape.map(([x,y,z,rx,rz])=>[x*.87,1.7+(y-1.7)*.87,z+.017,rx*.88,rz*.88]):shape,i%2?hair:warm,12)
 });
 if(!hood)for(const side of [-1,1])curl([[side*.30,1.76,-.13,.12,.16],[side*.383,1.66,.005,.12,.125],[side*.382,1.49,.095,.088,.077],[side*.33,1.39,.068,.008,.009]],hair,12);
 if(theme==='amber'||theme==='star')curl([[0,1.896,-.18,.112,.12],[-.10,1.976,-.115,.10,.09],[-.22,1.995,-.12,.01,.01]],warm,12);
 // Matte inset eyes and cheeks. Keep the simple figurine face language.
 const eye=theme==='star'?'#bd8b2b':'#493029';
 if(theme==='amber'){
  for(const side of [-1,1])ball(side*.143,1.492,.341,.069,.021,.020,eye,0,side*.045,14,6);
  curl([[-.048,1.367,.327,.010,.011],[0,1.349,.330,.014,.012],[.048,1.367,.327,.010,.011]],'#a75f46',9);
 }else{
  for(const side of [-1,1]){
   ball(side*.139,1.50,.347,.048,.069,.023,eye,0,side*.04,14,9);
   if(theme==='star')ball(side*.139-.009,1.519,.365,.010,.015,.007,'#f6d48a',.12,0,10,5);
  }
  if(theme==='rabbit'){soft(-.025,1.365,.335,.045,.057,.026,'#fff2d5',.010);soft(.025,1.365,.335,.045,.057,.026,'#fff2d5',.010)}
  else ball(0,1.362,.339,.040,gesture?.kind==='laugh'?.048:.010,.014,'#a66d53',0,0,10,5);
 }
 // Accessories built as smooth solid geometry; no role-dependent art.
 if(theme==='sky'){
  ball(0,1.955,-.022,.451,.208,.411,'#e8b247',0,0,24,12);
  ball(0,1.875,.310,.404,.065,.266,'#e6b14b',0,0,24,8);
  ball(0,1.833,.351,.391,.025,.231,'#b78736',0,0,20,5);
  ball(0,2.151,-.018,.041,.032,.041,'#e9ba57');
  curl([[.32,1.846,.13,.023,.022],[.349,1.974,.06,.024,.024],[.22,2.075,-.01,.024,.022],[0,2.139,-.025,.015,.016]],'#789aa8',10);
  ball(.359,1.90,.12,.038,.039,.032,'#b6c3bb',0,0,12,6);
 }else if(theme==='star'){
  starShape(m,local,.438,1.695,.11,.112,.052,'#edc44d');
 }else if(theme==='fin'){
  ball(0,1.937,-.06,.437,.137,.369,'#ad403a',0,-.085,24,12);
  ball(0,1.846,.162,.410,.075,.245,'#94322e',0,-.085,22,9);
  curl([[0,1.978,-.025,.107,.16],[0,2.076,-.09,.08,.11],[0,2.162,-.14,.05,.065],[0,2.218,-.17,.007,.008]],'#b84740',12);
 }else if(theme==='forest'){
  for(const [yy,zz,r] of [[2.055,-.15,.13],[1.975,-.34,.105]])curl([[0,yy,zz,r,.10],[0,yy+.084,zz-.03,r*.66,.068],[0,yy+.174,zz-.07,.01,.009]],'#dbb45b',12);
 }else if(theme==='rabbit'){
  for(const side of [-1,1]){
   ball(side*.245,2.182,-.07,.108,.27,.094,'#f4e6d0',0,-side*.33,16,10);
   ball(side*.26,2.204,.012,.067,.193,.028,'#e0a6ad',0,-side*.33,14,9);
  }
  curl([[-.30,1.768,.252,.026,.019],[-.216,1.807,.295,.023,.018],[-.15,1.838,.31,.014,.015]],'#9672b0',8);
 }else if(!theme)switch(look.hat){
  case 'brim':ball(0,1.866,.0,.50,.076,.45,main,0,0,24,8);ball(0,1.994,-.015,.315,.18,.30,main,0,0,20,10);tube(0,1.935,0,.305,.30,.06,'#d5b17e',20);break;
  case 'cap':ball(0,1.95,-.04,.44,.16,.38,main,0,-.10,24,10);ball(0,1.847,.31,.35,.06,.21,main,0,0,20,8);break;
  case 'point':ball(0,1.864,0,.46,.06,.43,'#5d5246',0,0,22,8);curl([[0,1.87,0,.31,.30],[0,2.02,-.02,.26,.25],[0,2.20,-.09,.13,.12],[0,2.34,-.20,.011,.013]],main,18);break;
  case 'top':ball(0,1.864,0,.46,.061,.43,'#36383a',0,0,24,8);loft([[0,1.89,0,.30,.30],[0,1.94,0,.306,.30],[0,2.21,0,.33,.32],[0,2.24,0,.30,.30]],main,22);tube(0,1.936,0,.31,.309,.055,'#d5b46f',22);break;
 }
 if(p.ready&&!mini)m.ring(x,y+.078,z,.69,.035,'#c3e5a8',28,.65);
 return [x,base+(theme==='rabbit'?2.54:look.hat==='top'||look.hat==='point'?2.41:theme==='forest'||theme==='fin'?2.30:theme==='sky'?2.25:2.17),z];
}
// Cache complete idle meshes, rather than rebuilding ellipsoids every frame.
// Only transforms are repeated for static villagers; walking and expressive
// arm gestures retain their articulated geometry. Bounded memory on mobile.
const idleMeshes=new Map(),worldMeshes=new Map(),IDLE_LIMIT=20,WORLD_LIMIT=18;
function avatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false,chunk=false){
 if(walking||gesture)return buildAvatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking,gesture,mini);
 const look=appearance.normalize(p.appearance,i),key=JSON.stringify([look,!!p.alive,!!p.ready,!!selected,!!isMe,!!raised,!!mini,m.detail]);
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
// Original solid star-shaped accessory.
function starShape(m,local,x,y,z,r,d,color){
 const pts=Array.from({length:10},(_,i)=>{const v=Math.PI/2+i*Math.PI/5,rr=i%2?r*.48:r;return [x+Math.cos(v)*rr,y+Math.sin(v)*rr]});
 const front=pts.map(p=>local(...p,z+d/2)),back=pts.map(p=>local(...p,z-d/2));
 for(let i=0;i<10;i++){const j=(i+1)%10;m.face([local(x,y,z+d/2),front[i],front[j]],color);m.face([local(x,y,z-d/2),back[j],back[i]],color);m.face([back[i],back[j],front[j],front[i]],color)}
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
const frag='precision mediump float;uniform float uNight;uniform sampler2D uShadow;uniform float uShadowOn;uniform float uTexel;varying vec3 vNormal;varying vec4 vMat;varying vec4 vShadow;varying float vLamp;float shade(vec2 uv,float d){vec2 c=texture2D(uShadow,uv).rg;return step(d,c.r+c.g/255.);}void main(){vec3 n=normalize(vNormal+vec3(.00001));vec3 light=normalize(vec3(-.58,.82,.66));vec3 bounce=normalize(vec3(.53,.22,-.70));float k=pow(max(0.,dot(n,light)),.72);float f=max(0.,dot(n,bounce));float hemi=.49+.12*max(0.,n.y);float s=1.;if(uShadowOn>.5){vec3 t=vShadow.xyz*.5+.5;float d=t.z-max(.0016,.0034*(1.-max(0.,dot(n,light))));if(t.x>.003&&t.x<.997&&t.y>.003&&t.y<.997){s=0.;for(int x=-1;x<=1;x++){for(int y=-1;y<=1;y++){s+=shade(t.xy+vec2(float(x),float(y))*uTexel,d);}}s/=9.;}}vec3 day=vMat.rgb*(vec3(hemi)+vec3(.61,.57,.51)*k*(.48+.52*s)+vec3(.14,.17,.19)*f);day+=vec3(.025,.013,.006)*max(0.,-n.y);vec3 evening=day*vec3(.49,.60,.92)+vMat.rgb*vec3(.27,.15,.045)*vLamp*vLamp;vec3 emission=vMat.rgb*(.83+.17*uNight);gl_FragColor=vec4(mix(mix(day,evening,uNight),emission,vMat.a),1.);}';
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
 const mobileZoom=matchMedia('(orientation: landscape) and (max-height: 620px)'),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');let state=null,stateSync=0,selection=null,angle=.10,night=0,drag=null,last=0,zoom=1,focus=0,overview=0,privateCue=null;const labelMap=new Map(),leaderMap=new Map(),labelSize=new Map(),speechNodes=new Map(),transitions=new Map(),movement=villageLayout.createMovement();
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
     const lit=offs=>{const n=norm([mesh[offs+3],mesh[offs+4],mesh[offs+5]]),k=Math.pow(Math.max(0,dot(n,light)),.72),f=Math.max(0,dot(n,fill)),hemi=.49+.12*Math.max(0,n[1]),em=mesh[offs+9];return [0,1,2].map(j=>{let v=mesh[offs+6+j],angle=Math.round((Math.atan2(mesh[offs+2],mesh[offs])+PI/2)/(TAU/11))*TAU/11-PI/2,lam=Math.max(0,1-((mesh[offs]-Math.cos(angle)*6.83)**2+(mesh[offs+1]-1.84)**2+(mesh[offs+2]-Math.sin(angle)*6.83)**2)/7),lum=hemi+[.61,.57,.51][j]*k+[.14,.17,.19][j]*f;return 255*clamp((v*lum+[.025,.013,.006][j]*Math.max(0,-n[1]))*(1-nn+nn*tint[j])*(1-em)+v*(.83+.17*nn)*em+v*[.27,.15,.045][j]*lam*lam*nn*(1-em),0,1)})};
     const c0=lit(i),c1=lit(i+10),c2=lit(i+20),dr1=c1[0]-c0[0],dg1=c1[1]-c0[1],db1=c1[2]-c0[2],dr2=c2[0]-c0[0],dg2=c2[1]-c0[1],db2=c2[2]-c0[2];
     const bias=Math.max(.0016,.0034*(1-Math.max(0,dot(norm([mesh[i+3],mesh[i+4],mesh[i+5]]),light)))),strength=.24*(1-mesh[i+9]);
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
 function reset(){angle=.10;zoom=1}
 function zoomBy(f){zoom=clamp(zoom*f,.76,1.85)}
 const pointers=new Map();let pinch=null;
 const distance=()=>{const a=[...pointers.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};
 canvas.addEventListener('pointerdown',e=>{if(preview||avatarPreview)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){pinch={distance:distance(),zoom};drag=null}else if(pointers.size===1)drag={x:e.clientX,a:angle}});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&pointers.size===2&&pinch.distance>5)zoom=clamp(pinch.zoom*distance()/pinch.distance,.76,1.85);else if(drag&&pointers.size===1)angle=clamp(drag.a+(e.clientX-drag.x)*.004,-.65,.65)});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(pointers.size===1){const p=[...pointers.values()][0];drag={x:p.x,a:angle}}});
 canvas.addEventListener('wheel',e=>{if(preview||avatarPreview)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))},{passive:false});
 function frame(ms){requestAnimationFrame(frame);if(!canvas.clientWidth||!canvas.clientHeight||document.hidden||ms-last<(gl?30:95))return;const dt=Math.min(.25,Math.max(0,(ms-last)/1000));last=ms;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=gl?Math.min(devicePixelRatio||1,1.5):Math.min(devicePixelRatio||1,1,960/w,680/h),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}const time=ms/1000,s=state,players=preview?mock:(s?.players||[]),isNight=s&&['night','nightResult'].includes(s.phase);night+=(Number(!!isNight)-night)*(reduceMotion.matches?1:1-Math.exp(-dt*2.8));const bg=[.15*(1-night)+.035*night,.24*(1-night)+.065*night,.19*(1-night)+.115*night];const aspect=w/h;if(avatarPreview){
 const viewH=Math.max(3.05,1.95/aspect),mat=mul(ortho(viewH*aspect,viewH,.1,40),lookAt([1.5,2.12,6.5],[0,1.28,0])),m=new Mesh(1);
 const key=JSON.stringify(previewLook),changed=wardrobePacket?.key!==key;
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
 requestAnimationFrame(frame);return {update(s){update(s);labelStyle()},select(id){selection=id;labelStyle()},reset,zoomBy,setAppearance(value){previewLook=appearance.normalize(value)},playAbility(cue){if(!preview&&state?.code===cue.code&&state.day===cue.day&&villageLayout.isHomePhase(state.phase))privateCue={...cue,time:performance.now()/1000}},clearAbility(){privateCue=null}};
}
window.MafiaScene={create:createScene};
})();
