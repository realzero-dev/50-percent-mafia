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
 constructor(){this.data=[]}
 face(points,color,em=0){const c=typeof color==='string'?rgb(color):color;for(let i=1;i<points.length-1;i++){const a=points[0],b=points[i],d=points[i+1],n=norm(cross(sub(b,a),sub(d,a)));for(const p of [a,b,d])this.data.push(...p,...n,...c,em)}}
 box(x,y,z,w,h,d,color,a=0,em=0){const q=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,0,d/2],[-w/2,0,d/2],[-w/2,h,-d/2],[w/2,h,-d/2],[w/2,h,d/2],[-w/2,h,d/2]].map(p=>offset(rotation(p,a),x,y,z));for(const f of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])this.face(f.map(i=>q[i]),color,em)}
 cyl(x,y,z,r1,r2,h,color,n=12,a=0,em=0,transform=null){const lo=[],hi=[];for(let i=0;i<n;i++){const v=a+i*TAU/n;let l=[Math.cos(v)*r1,0,Math.sin(v)*r1],u=[Math.cos(v)*r2,h,Math.sin(v)*r2];lo.push(offset(transform?transform(l):l,x,y,z));hi.push(offset(transform?transform(u):u,x,y,z))}for(let i=0;i<n;i++){let j=(i+1)%n;this.face([lo[i],lo[j],hi[j],hi[i]],color,em)}this.face([...hi].reverse(),color,em);this.face(lo,color,em)}
 ball(x,y,z,rx,ry,rz,color,em=0,n=10,lat=5,a=0){const rings=[];for(let i=0;i<=lat;i++){const p=PI*i/lat;let ring=[];for(let j=0;j<n;j++){let v=TAU*j/n;ring.push(offset(rotation([Math.cos(v)*Math.sin(p)*rx,Math.cos(p)*ry,Math.sin(v)*Math.sin(p)*rz],a),x,y,z))}rings.push(ring)}for(let i=0;i<lat;i++)for(let j=0;j<n;j++)this.face([rings[i][j],rings[i][(j+1)%n],rings[i+1][(j+1)%n],rings[i+1][j]],color,em)}
 ring(x,y,z,r,w,color,n=48,em=0){for(let i=0;i<n;i++){const a=i*TAU/n,b=(i+1)*TAU/n;this.face([[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*(r+w),y,z+Math.sin(b)*(r+w)],[x+Math.cos(a)*(r+w),y,z+Math.sin(a)*(r+w)]],color,em)}}
 roof(x,y,z,w,d,h,color,a=0){const q=[[-w/2,0,-d/2],[w/2,0,-d/2],[w/2,0,d/2],[-w/2,0,d/2],[0,h,-d/2],[0,h,d/2]].map(p=>offset(rotation(p,a),x,y,z));for(const f of [[0,1,4],[2,3,5],[0,4,5,3],[4,1,2,5],[0,3,2,1]])this.face(f.map(i=>q[i]),color)}
}
const HOUSE_WALLS=['#dbc6a2','#b7cab5','#d8c09b','#d2c2b0','#c1d0c0','#decbaa'];
const HOUSE_ROOFS=['#9e5e48','#4c786d','#875646','#657b76','#a77d4c','#6b576b'];
const DOOR_W=1.06,DOOR_H=1.80;
function house(m,home){
 const {x,z,w,d,h,angle:a,slot}=home,wall=HOUSE_WALLS[slot%HOUSE_WALLS.length],roof=HOUSE_ROOFS[slot%HOUSE_ROOFS.length];
 const p=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,0,z),box=(xx,yy,zz,ww,hh,dd,c,em=0)=>{m.box(...p(xx,yy,zz),ww,hh,dd,c,a,em)};
 // Hollow front entry, timber walls, a deep shadow behind the opening and a separate moving door.
 box(0,.025,0,w+.16,.10,d+.16,'#666b5a');box(0,.125,-d/2+.10,w,h-.10,.20,wall);
 box(-w/2+.10,.125,0,.20,h-.10,d,wall);box(w/2-.10,.125,0,.20,h-.10,d,wall);
 const wing=(w-DOOR_W)/2;
 box(-(DOOR_W/2+wing/2),.125,d/2-.07,wing,h-.10,.19,wall);
 box(DOOR_W/2+wing/2,.125,d/2-.07,wing,h-.10,.19,wall);
 box(0,.125+DOOR_H,d/2-.07,DOOR_W,Math.max(.1,h-.01-DOOR_H),.19,wall);
 box(0,.125,-.37,w-.42,h-.32,.10,'#374038');
 const t=p(0,h+.025,0);m.roof(...t,w+.40,d+.40,h*.46,roof,a);
 box(-DOOR_W/2-.045,.12,d/2+.035,.075,DOOR_H+.10,.10,'#675039');
 box(DOOR_W/2+.045,.12,d/2+.035,.075,DOOR_H+.10,.10,'#675039');
 box(0,DOOR_H+.13,d/2+.035,DOOR_W+.15,.075,.10,'#675039');
 const windowX=w*.36;
 // Warm windows face the plaza; taller glass set into the side panels provides visible night lights.
 for(const sign of [-1,1]){
  box(sign*windowX,1.02,d/2+.037,.39,.48,.06,'#eac57b',.62);
  box(sign*windowX,1.00,d/2+.077,.045,.52,.04,'#6c5b44');box(sign*windowX,1.23,d/2+.077,.43,.045,.04,'#6c5b44');
  box(sign*(w/2-.07),.15,d/2+.065,.11,h-.14,.085,'#78634a');
 }
 box(0,h-.06,d/2+.04,w,.13,.12,'#78634a');
 box(w*.30,h+.17,-d*.15,.30,.70,.31,'#876b55');
 // A small porch and two steps mark the walkable entrance.
 box(0,.045,d/2+.23,1.29,.065,.49,'#a79a78');box(0,.065,d/2+.11,1.15,.065,.27,'#b3a789');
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
function tree(m,x,z,h=2.5,tone='#346b53'){m.cyl(x,0,z,.18,.13,h*.54,'#74523c',7);m.cyl(x,h*.35,z,h*.35,.01,h*.57,tone,7);m.cyl(x,h*.66,z,h*.27,.01,h*.52,'#41765b',7)}
function lamp(m,x,z){m.cyl(x,0,z,.16,.12,.17,'#4d5146',8);m.cyl(x,.15,z,.07,.045,1.65,'#66513c',8);m.box(x,1.69,z,.33,.38,.33,'#f5c878',0,.9);m.roof(x,2.07,z,.43,.44,.21,'#5b4634');m.box(x,1.62,z,.4,.11,.4,'#755c42')}
function makeVillage(){const m=new Mesh();m.cyl(0,-.94,0,10.3,10.15,.84,'#4e4d38',48);m.cyl(0,-.10,0,10.16,10.2,.11,'#687d4e',48);m.cyl(0,.015,0,6.45,6.45,.035,'#a49b80',48);m.ring(0,.055,0,6.05,.4,'#d4c29b');m.ring(0,.057,0,3.4,.065,'#776c54');
 // Hand-laid radial stone paving and bronze inlays give the village a distinctive arena.
 for(let ring=0;ring<4;ring++){const rad=2.0+ring*.99,n=12+ring*9;for(let i=0;i<n;i++){const a=(i+.5*(ring%2))*TAU/n,arc=TAU*rad/n;const col=['#ac9e82','#b8ab90','#c2b69b','#9e9377'][((i*13+ring*7)%4)];m.box(Math.cos(a)*rad,.048,Math.sin(a)*rad,arc*.82,.021,.67,col,-a+PI/2)}}
 for(let i=0;i<12;i++){const a=i*TAU/12;let x=Math.cos(a)*3.43,z=Math.sin(a)*3.43;m.box(x,.079,z,.3,.019,.06,'#e2c98d',-a+PI/2)}

 for(let i=0;i<22;i++){const a=i*TAU/22;const x=Math.cos(a)*5.8,z=Math.sin(a)*5.8;m.box(x,.055,z,.72,.04,.23,i%2?'#b7ac90':'#c9bea2',-a+PI/2)}
 m.cyl(0,.068,0,1.7,1.65,.15,'#585449',12);m.cyl(0,.218,0,1.61,1.51,.17,'#b7a67c',12);m.cyl(0,.388,0,1.47,1.35,.05,'#746750',36);m.ring(0,.444,0,1.02,.10,'#e7cc8d');m.ring(0,.444,0,.38,.045,'#e7cc8d');for(let i=0;i<8;i++){const a=i*TAU/8;m.box(Math.cos(a)*.73,.446,Math.sin(a)*.73,.29,.015,.055,'#e7cc8d',-a)}
 // Eleven original cottages with clear radial walkways; every doorway faces the plaza.
 for(const home of villageLayout.homes){
  house(m,home);
  const a=home.theta,facade=villageLayout.R-home.d/2;
  for(let r=6.55;r<facade-.15;r+=.34)m.box(Math.cos(a)*r,.045,Math.sin(a)*r,1.08,.035,.30,'#b4aa8b',-a+PI/2);
  // All scenery stays BETWEEN approaches, never across a player's path.
  const gap=a+PI/villageLayout.N;
  lamp(m,Math.cos(gap)*6.83,Math.sin(gap)*6.83);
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
function avatar(m,p,i,x,z,angle,time,selected,isMe,raised,walking=false,gesture=null,mini=false){
 const look=appearance.normalize(p.appearance,i),ca=appearance.option('color',look.color).hex,skin=appearance.option('skin',look.skin).hex,a=angle+(gesture?.turn||0),y=raised?.44:.082;
 if(!mini){if(walking)m.cyl(x,y-.009,z,.33,.33,.012,'#777362',12);else{m.cyl(x,y-.004,z,.68,.68,.012,'#686653',18);m.cyl(x,y+.01,z,.55,.55,.018,p.alive?'#8c8b74':'#79786b',18);}}
 if(!mini&&!walking&&(selected||isMe))m.ring(x,y+.033,z,.58,.105,selected?'#ffe4a5':'#cdeaaf',32,.62);
 if(!p.alive){
   m.box(x,y+.032,z,.79,.13,.50,'#6b746a',a);
   m.box(x,y+.15,z,.54,.60,.29,'#929c91',a);
   m.ball(x,y+.73,z,.27,.23,.15,'#a1aaa0',0,8,4,a);
   const front=offset(rotation([0,.37,.154],a),x,y,z);m.box(...front,.30,.065,.026,'#c8c9b8',a);
   const crossP=offset(rotation([0,.27,.155],a),x,y,z);m.box(...crossP,.065,.31,.026,'#c8c9b8',a);return [x,y+1.10,z]
 }
 const stride=walking?Math.sin(time*13+i*.7)*.17:0,stepL=Math.max(0,stride)*.45,stepR=Math.max(0,-stride)*.45;
 const bob=walking?Math.abs(Math.sin(time*13+i*.7))*.065:Math.sin(time*2.0+i*1.37)*.038,base=y+bob+(gesture?.bounce||0);
 const local=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,base,z);
 const b=(xx,yy,zz,w,h,d,c,em=0)=>m.box(...local(xx,yy,zz),w,h,d,c,a,em);
 const ball=(xx,yy,zz,rx_,ry_,rz_,c,em=0)=>m.ball(...local(xx,yy,zz),rx_,ry_,rz_,c,em,9,5,a);
 b(-.17,.035+stepL,.055+stride,.24,.23,.39,'#403b33');b(.17,.035+stepR,.055-stride,.24,.23,.39,'#403b33');
 b(-.16,.23+stepL,stride*.55,.22,.27,.23,'#675a48');b(.16,.23+stepR,-stride*.55,.22,.27,.23,'#675a48');
 m.cyl(...local(0,.45,0),.39,.30,.57,ca,10,a);
 b(0,.47,.02,.73,.085,.19,'#3e3930');b(0,.49,.39,.16,.12,.04,'#d5b46f');
 b(0,.79,.28,.19,.21,.06,'#ddc399');
 if(gesture){
  animatedArm(m,local,b,ball,-1,gesture.left,gesture.weight,ca,skin);
  animatedArm(m,local,b,ball,1,gesture.right,gesture.weight,ca,skin);
 }else{
  ball(-.36,.74,-stride*.35,.15,.26,.15,ca);ball(.36,.74,stride*.35,.15,.26,.15,ca);
  ball(-.37,.52,.045-stride,.12,.12,.12,skin);ball(.37,.52,.045+stride,.12,.12,.12,skin);
 }
 ball(0,1.31,0,.35,.38,.34,skin);ball(-.34,1.30,.005,.075,.11,.075,skin);ball(.34,1.30,.005,.075,.11,.075,skin);
 const hair='#59443a';
 ball(0,1.52,-.035,.36,.22,.34,hair);ball(-.26,1.44,-.105,.115,.22,.18,hair);ball(.25,1.44,-.10,.105,.19,.18,hair);
 ball(-.135,1.34,.298,.043,.059,.025,'#26332e');ball(.135,1.34,.298,.043,.059,.025,'#26332e');ball(0,1.21,.326,.075,.075,.042,skin);b(0,1.13,.317,gesture?.kind==='laugh'?.17:.11,gesture?.kind==='laugh'?.085:.023,.027,'#955d4e');
 // Outfit silhouette and hat are chosen independently of the role or team.
 if(look.outfit==='coat'){
  b(-.19,.28,.035,.32,.36,.42,ca);b(.19,.28,.035,.32,.36,.42,ca);
  b(-.105,.64,.31,.08,.34,.055,'#453c34');b(.105,.64,.31,.08,.34,.055,'#453c34');
  for(const yy of [.58,.70,.82])ball(0,yy,.365,.035,.035,.025,'#e0bd78');
 }else if(look.outfit==='cape'){
  m.cyl(...local(0,.41,-.14),.43,.26,.59,ca,8,a);
  b(-.26,.89,.14,.22,.14,.33,'#473c36');b(.26,.89,.14,.22,.14,.33,'#473c36');
  ball(0,.92,.35,.075,.075,.035,'#e5c77f');
 }else if(look.outfit==='explorer'){
  for(let j=0;j<5;j++)b(-.19+j*.09,.93-j*.07,.36,.12,.09,.055,'#77543b');
  b(.32,.44,.14,.19,.27,.26,'#98704b');b(.32,.66,.24,.20,.06,.10,'#cfac74');
 }else {b(0,.82,.33,.34,.085,.10,'#e4d4b4');}
 switch(look.hat){
  case 'brim':m.cyl(...local(0,1.57,0),.48,.43,.095,ca,14,a);m.cyl(...local(0,1.64,0),.29,.24,.24,ca,12,a);m.cyl(...local(0,1.65,0),.30,.30,.06,'#ddc08c',12,a);break;
  case 'cap':ball(0,1.63,-.02,.39,.18,.37,ca);b(0,1.54,.33,.57,.065,.17,ca);break;
  case 'point':m.cyl(...local(0,1.54,0),.40,.35,.13,'#5d5246',12,a);m.cyl(...local(0,1.67,0),.34,.025,.35,ca,12,a);break;
  case 'top':m.cyl(...local(0,1.55,0),.45,.45,.075,'#373b3b',14,a);m.cyl(...local(0,1.62,0),.29,.31,.43,ca,12,a);m.cyl(...local(0,1.63,0),.31,.31,.09,'#d5b46f',12,a);break;
  default:ball(.18,1.66,-.13,.13,.16,.13,hair);
 }
 if(p.ready&&!mini)m.ring(x,y+.052,z,.69,.035,'#c3e5a8',28,.65);
 return [x,base+(look.hat==='top'?2.19:2.07),z]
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
 if(!transition||reduced||time-transition.time>=1.8)return avatar(m,p,i,x,z,angle,time,selected,self,raised,walking,gesture);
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
const vert='attribute vec3 aPos;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uVP;uniform float uNight;varying vec3 vColor;void main(){vec3 light=normalize(vec3(-.6,1.,.55));float diffuse=.42+.58*abs(dot(normalize(aNormal),light));vec3 day=aColor.rgb*diffuse;vec3 night=day*vec3(.43,.54,.79);vec3 emission=aColor.rgb*(.70+.30*uNight);vColor=mix(mix(day,night,uNight),emission,aColor.a);gl_Position=uVP*vec4(aPos,1.);}';
const frag='precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.);}';
function shader(gl,type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
function createScene(canvas,labels,{preview=false,avatarPreview=false,onSelect=()=>{},fallback=null}={}){
 let gl=null,ctx=null,program=null,ap,an,ac,vp,nightU,staticBuffer,dynamicBuffer;const village=avatarPreview?new Float32Array():makeVillage();let previewLook=appearance.defaultFor(0);
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)throw Error('WebGL unavailable');program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.enable(gl.DEPTH_TEST);ap=gl.getAttribLocation(program,'aPos');an=gl.getAttribLocation(program,'aNormal');ac=gl.getAttribLocation(program,'aColor');vp=gl.getUniformLocation(program,'uVP');nightU=gl.getUniformLocation(program,'uNight');staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,village,gl.STATIC_DRAW);canvas.dataset.renderer='webgl'}catch(e){if(gl){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement}gl=null;ctx=canvas.getContext('2d',{alpha:false});canvas.dataset.renderer='canvas3d';if(!ctx){if(fallback)fallback.hidden=false;return {update(){},select(){},reset(){},zoomBy(){},playAbility(){},clearAbility(){},setAppearance(){}}}}
 const mobileZoom=matchMedia('(orientation: landscape) and (max-height: 620px)'),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');let state=null,stateSync=0,selection=null,angle=.10,night=0,drag=null,last=0,zoom=1,focus=0,overview=0,privateCue=null;const labelMap=new Map(),leaderMap=new Map(),labelSize=new Map(),speechNodes=new Map(),emoteNodes=new Map(),transitions=new Map(),movement=villageLayout.createMovement();
 const mock=Array.from({length:7},(_,i)=>({id:'p'+i,name:'',alive:true}));
 function draw(buffer,count){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [a,n,o] of [[ap,3,0],[an,3,12],[ac,4,24]]){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,40,o)}gl.drawArrays(gl.TRIANGLES,0,count/10)}
 // A software 3D depth buffer avoids painter-order artifacts on low-end/unsupported GPUs.
 let cpuCache=null;
 function drawCanvas(mat,w,h,dpr,bg,data){
   const W=canvas.width,H=canvas.height,N=W*H,light=norm([-.6,1,.55]),tint=[.43,.54,.79],nn=Math.round(night*24)/24;
   const pixel=(r,g,b)=>(0xff000000|((b&255)<<16)|((g&255)<<8)|(r&255))>>>0;
   const key=`${W}:${H}:${nn}:${Array.from(mat).map(v=>v.toFixed(4)).join(',')}`;
   function raster(mesh,colors,depth){
    for(let i=0;i<mesh.length;i+=30){let x0,y0,z0,x1,y1,z1,x2,y2,z2;const projected=[];
     for(let j=0;j<3;j++){let k=i+j*10,x=mesh[k],y=mesh[k+1],z=mesh[k+2];projected.push([(mat[0]*x+mat[4]*y+mat[8]*z+mat[12])*.5*W+W*.5,H*.5-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])*.5*H,mat[2]*x+mat[6]*y+mat[10]*z+mat[14]])}
     [[x0,y0,z0],[x1,y1,z1],[x2,y2,z2]]=projected;
     const area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if(Math.abs(area)<.06)continue;
     const minX=Math.max(0,Math.floor(Math.min(x0,x1,x2))),maxX=Math.min(W-1,Math.ceil(Math.max(x0,x1,x2))),minY=Math.max(0,Math.floor(Math.min(y0,y1,y2))),maxY=Math.min(H-1,Math.ceil(Math.max(y0,y1,y2)));if(minX>maxX||minY>maxY)continue;
     const inv=1/area,dx1=(y2-y0)*inv,dy1=-(x2-x0)*inv,dx2=-(y1-y0)*inv,dy2=(x1-x0)*inv;
     const luminance=.42+.58*Math.abs(dot([mesh[i+3],mesh[i+4],mesh[i+5]],light)),em=mesh[i+9],c=[];for(let k=0;k<3;k++){let v=mesh[i+6+k],normal=v*luminance*(1-nn+nn*tint[k]);c.push(Math.round(255*clamp(normal*(1-em)+v*(.70+.30*nn)*em,0,1)))}const col=pixel(...c);
     for(let y=minY;y<=maxY;y++){let u=(minX+.5-x0)*dx1+(y+.5-y0)*dy1,v=(minX+.5-x0)*dx2+(y+.5-y0)*dy2,idx=y*W+minX;for(let x=minX;x<=maxX;x++,idx++,u+=dx1,v+=dx2){if(u<-.0001||v<-.0001||u+v>1.0001)continue;const z=z0+(z1-z0)*u+(z2-z0)*v;if(z<depth[idx]){depth[idx]=z;colors[idx]=col}}}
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
 // In a very short mobile landscape the actual 3D fingers may span only a
 // few pixels. A tiny, permission-filtered badge supplements the physical pose.
 function updateEmoteBadges(s){
  if(!labels||!social)return;
  const latest=mobileZoom.matches?social.visibleEmotes(s,s?.serverTime):new Map();
  for(const [id,b] of emoteNodes)if(!latest.has(id)){b.node.remove();emoteNodes.delete(id)}
  for(const [id,e] of latest){
   let b=emoteNodes.get(id);
   if(!b){const node=document.createElement('span');node.className='world-emote-badge';node.style.visibility='hidden';node.setAttribute('aria-hidden','true');labels.append(node);b={node};emoteNodes.set(id,b)}
   if(b.message?.id!==e.id){b.node.dataset.channel=e.channel;b.node.textContent=social.EMOTES[e.kind].icon;b.message={...e,expiresAt:e.sentAt+social.EMOTE_MS};}
  }
 }
 function layoutSpeech(nameplates,w,h){
  if((!speechNodes.size&&!emoteNodes.size)||!social)return;
  const serverNow=(state?.serverTime??0)+Math.max(0,Date.now()-stateSync);
  const byId=new Map(nameplates.map(p=>[p.id,p])),items=[],nodes=new Map();
  for(const [map,prefix,defaultW,defaultH] of [[speechNodes,'speech:',104,32],[emoteNodes,'emote:',27,27]])for(const [id,b] of map){
   if(serverNow>=b.message.expiresAt||(map===emoteNodes&&!mobileZoom.matches)){b.node.remove();map.delete(id);continue;}
   const a=byId.get(id);
   if(!a){b.node.style.visibility='hidden';continue;}
   const key=prefix+id;nodes.set(key,b.node);
   items.push({id:key,x:a.x,y:a.y-a.h-8,w:b.node.offsetWidth||defaultW,h:b.node.offsetHeight||defaultH,sentAt:b.message.sentAt});
  }
  const positions=social.placeSpeech(items,nameplates,w,h);
  for(const [id,p] of positions){const n=nodes.get(id);n.style.left=p.x+'px';n.style.top=p.y+'px';n.style.setProperty('--speech-tail',p.tail+'px');n.style.visibility='visible';}
 }
 function update(s){if(s&&s.phase==='judgment'&&(!state||state.code!==s.code||!villageLayout.judgmentTarget(state)))focus=1;if(s&&state&&(villageLayout.isHomePhase(s.phase)!==villageLayout.isHomePhase(state.phase)))zoom=1;const now=performance.now()/1000;if(!s||!state||s.code!==state.code||s.phase==='lobby'||state.phase==='ended'&&s.phase!=='ended')transitions.clear();if(!s||!state||s.code!==state.code||!villageLayout.isHomePhase(s.phase))privateCue=null;for(const p of effects.lifeChanges(state,s))transitions.set(p.id,{time:now});state=s;stateSync=Date.now();movement.update(s,now);updateSpeech(s);updateEmoteBadges(s);if(!labels)return;const ids=new Set(s?.players.map(p=>p.id)||[]);for(const [id,l] of labelMap)if(!ids.has(id)){l.remove();labelMap.delete(id);leaderMap.get(id)?.remove();leaderMap.delete(id);labelSize.delete(id);transitions.delete(id)}for(const p of s?.players||[]){let l=labelMap.get(p.id);if(!l){l=document.createElement('button');l.type='button';l.className='world-label';l.addEventListener('click',()=>onSelect(p.id));const line=document.createElement('span');line.className='home-label-line';line.hidden=true;line.setAttribute('aria-hidden','true');labels.append(line,l);labelMap.set(p.id,l);leaderMap.set(p.id,line)}const home=p.alive&&villageLayout.isHomePhase(s.phase);l.textContent=p.name+(p.id===s.me.id?' (나)':'')+(p.alive?'':' †');l.title=home?p.name+'의 집':p.name;l.dataset.location=home?'home':p.alive?'plaza':'grave'}}
 function labelStyle(){if(!labels||!state)return;for(const p of state.players){const l=labelMap.get(p.id);if(!l)continue;const allowed=state.me.targets.includes(p.id);l.className='world-label'+(effects.isKnownMafia(state,p.id)?' mafia-ally-name':'')+(p.id===state.me.id?' me':'')+(!p.alive?' dead':'')+(allowed?' selectable':'')+(p.id===selection?' selected':'')+(state.phase==='lobby'&&p.ready?' ready':'')+(l.dataset.location==='home'?' home':'')+(villageLayout.judgmentTarget(state)===p.id?' judgment-target':'');l.disabled=!allowed;l.setAttribute('aria-label',`${p.name}${allowed?' 선택':''}`)}for(const [id,l] of labelMap){labelSize.set(id,{w:l.offsetWidth||80,h:l.offsetHeight||26})}}
 function reset(){angle=.10;zoom=1}
 function zoomBy(f){zoom=clamp(zoom*f,.76,1.85)}
 const pointers=new Map();let pinch=null;
 const distance=()=>{const a=[...pointers.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};
 canvas.addEventListener('pointerdown',e=>{if(preview||avatarPreview)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){pinch={distance:distance(),zoom};drag=null}else if(pointers.size===1)drag={x:e.clientX,a:angle}});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&pointers.size===2&&pinch.distance>5)zoom=clamp(pinch.zoom*distance()/pinch.distance,.76,1.85);else if(drag&&pointers.size===1)angle=clamp(drag.a+(e.clientX-drag.x)*.004,-.65,.65)});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(pointers.size===1){const p=[...pointers.values()][0];drag={x:p.x,a:angle}}});
 canvas.addEventListener('wheel',e=>{if(preview||avatarPreview)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))},{passive:false});
 function frame(ms){requestAnimationFrame(frame);if(!canvas.clientWidth||!canvas.clientHeight||document.hidden||ms-last<(gl?30:95))return;const dt=Math.min(.25,Math.max(0,(ms-last)/1000));last=ms;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=gl?Math.min(devicePixelRatio||1,1.5):Math.min(devicePixelRatio||1,1,960/w,680/h),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}const time=ms/1000,s=state,players=preview?mock:(s?.players||[]),isNight=s&&['night','nightResult'].includes(s.phase);night+=(Number(!!isNight)-night)*(reduceMotion.matches?1:1-Math.exp(-dt*2.8));const bg=[.24*(1-night)+.045*night,.36*(1-night)+.085*night,.30*(1-night)+.15*night];if(gl){gl.viewport(0,0,pw,ph);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}const aspect=w/h;if(avatarPreview){
 const viewH=Math.max(2.78,1.8/aspect),mat=mul(ortho(viewH*aspect,viewH,.1,40),lookAt([3.1,2.55,6.2],[0,1.06,0])),m=new Mesh();
 avatar(m,{alive:true,appearance:previewLook},0,0,0,0,reduceMotion.matches?0:time,false,false,false);
 const data=new Float32Array(m.data);
 if(gl){gl.clearColor(.075,.13,.115,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniformMatrix4fv(vp,false,mat);gl.uniform1f(nightU,0);gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);draw(dynamicBuffer,data.length)}
 else drawCanvas(mat,w,h,dpr,[.075,.13,.115],data);
 return;
 }
 const trialTarget=villageLayout.judgmentTarget(s),trialActive=!!trialTarget;
 focus+=(Number(trialActive)-focus)*(reduceMotion.matches?1:1-Math.exp(-dt*4.5));
 overview+=(Number(!!s&&movement.overview(time))-overview)*(reduceMotion.matches?1:1-Math.exp(-dt*3.8));
 const plazaH=Math.max(12.7,16.8/aspect),villageH=Math.max(17.6,23.5/aspect),defaultH=preview?villageH:plazaH+(villageH-plazaH)*overview;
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
  const heading=raised&&!pose.moving?A:pose.heading,turn=plazaGesture?Math.atan2(Math.sin(A-heading),Math.cos(A-heading))*plazaGesture.weight:0;
  if(pose.visible)loc=lifeAvatar(m,p,slot,x,z,heading+turn,time,chosen,self,raised,transitions.get(p.id),pose.moving,reduceMotion.matches,plazaGesture);
  if(gesture&&e.channel==='dead'&&loc)miniGesture(m,p,slot,loc,A,time,gesture);
  if(gesture&&e.channel==='mafia'&&p.alive&&villageLayout.isHomePhase(s?.phase))miniGesture(m,p,slot,home.label,A,time,gesture);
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
  if(speechNodes.size||emoteNodes.size)nameplates.push({id:a.id,x:p.x,y:p.y,w:a.w,h:a.h});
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
 const data=new Float32Array(m.data);if(gl){gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);if(data.length)draw(dynamicBuffer,data.length)}else drawCanvas(mat,w,h,dpr,bg,data)}
 requestAnimationFrame(frame);return {update(s){update(s);labelStyle()},select(id){selection=id;labelStyle()},reset,zoomBy,setAppearance(value){previewLook=appearance.normalize(value)},playAbility(cue){if(!preview&&state?.code===cue.code&&state.day===cue.day&&villageLayout.isHomePhase(state.phase))privateCue={...cue,time:performance.now()/1000}},clearAbility(){privateCue=null}};
}
window.MafiaScene={create:createScene};
})();
