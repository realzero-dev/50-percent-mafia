'use strict';
/* Original low-poly scene. Rendering uses WebGL directly; no external assets or engine downloads. */
(function(){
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
function house(m,x,z,w,d,h,wall,roof,a=0){const p=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,0,z),box=(xx,yy,zz,ww,hh,dd,c,em=0)=>{const t=p(xx,yy,zz);m.box(...t,ww,hh,dd,c,a,em)};box(0,.08,0,w,h,d,wall);box(0,.03,0,w+.2,.21,d+.2,'#53605a');const t=p(0,h,0);m.roof(...t,w+.48,d+.48,h*.57,roof,a);box(0,.1,d/2+.025,.66,1.22,.09,'#544238');box(-w*.33,h*.47,d/2+.03,.55,.55,.10,'#334f4f');box(w*.33,h*.47,d/2+.03,.55,.55,.10,'#e3bc75',.36);box(w*.33,h*.47,d/2+.09,.055,.55,.07,'#67564a');box(w*.33,h*.72,d/2+.09,.55,.055,.07,'#67564a');box(-w/2+.12,0,d/2+.07,.13,h,.12,'#6d5a47');box(w/2-.12,0,d/2+.07,.13,h,.12,'#6d5a47');box(0,h*.94,d/2+.04,w,.14,.12,'#6d5a47');box(w*.29,h+.25,-d*.17,.35,h*.67,.36,'#8a6a51');}
function tree(m,x,z,h=2.5,tone='#346b53'){m.cyl(x,0,z,.18,.13,h*.54,'#74523c',7);m.cyl(x,h*.35,z,h*.35,.01,h*.57,tone,7);m.cyl(x,h*.66,z,h*.27,.01,h*.52,'#41765b',7)}
function lamp(m,x,z){m.cyl(x,0,z,.16,.12,.17,'#4d5146',8);m.cyl(x,.15,z,.07,.045,1.65,'#66513c',8);m.box(x,1.69,z,.33,.38,.33,'#f5c878',0,.9);m.roof(x,2.07,z,.43,.44,.21,'#5b4634');m.box(x,1.62,z,.4,.11,.4,'#755c42')}
function makeVillage(){const m=new Mesh();m.cyl(0,-.72,0,10.1,10.1,.65,'#675e46',40);m.cyl(0,-.10,0,10.15,10.15,.11,'#668064',40);m.cyl(0,.015,0,6.45,6.45,.035,'#9d9980',48);m.ring(0,.055,0,6.08,.35,'#c4b99b');m.ring(0,.057,0,3.4,.08,'#807b67');
 for(let i=0;i<22;i++){const a=i*TAU/22;const x=Math.cos(a)*5.8,z=Math.sin(a)*5.8;m.box(x,.055,z,.72,.04,.23,i%2?'#b7ac90':'#c9bea2',-a+PI/2)}
 m.cyl(0,.055,0,1.5,1.5,.19,'#625b50',12);m.cyl(0,.245,0,1.47,1.41,.15,'#c4aa78',12);m.cyl(0,.398,0,1.30,1.30,.04,'#83755c',32);m.ring(0,.444,0,1.02,.10,'#e7cc8d');m.ring(0,.444,0,.38,.045,'#e7cc8d');for(let i=0;i<8;i++){const a=i*TAU/8;m.box(Math.cos(a)*.73,.446,Math.sin(a)*.73,.29,.015,.055,'#e7cc8d',-a)}
 // Houses and greenery outside the ring, intentionally distinct from any existing game.
 house(m,-7.2,-5.9,2.5,2.15,1.85,'#e1cfb0','#a5664d',.25);house(m,-3.5,-7.4,2.9,2.0,2.2,'#bfd1bc','#507b71',-.08);house(m,.5,-8.25,2.7,2.05,1.8,'#e8d2aa','#8b5549',.1);house(m,4.4,-7.0,2.7,2.0,2.05,'#d6c5a6','#597c73',-.16);house(m,7.7,-3.9,2.4,2.2,1.8,'#e0cfb4','#a3664f',-.55);house(m,-8.1,-1.5,1.9,1.8,1.55,'#c6d1b8','#68877b',.7);
 for(const [x,z,h] of [[-8,3,2.7],[8.2,.4,2.3],[-7,6,2.25],[6.6,5.5,2.3],[-6.3,-7.6,2.3],[5.8,-7.8,2.55],[8.2,3.7,2.25],[-9,-3.6,2.55],[2.8,-8.8,2.2]])tree(m,x,z,h);
 for(let i=0;i<6;i++){const a=(i+.5)*TAU/6;lamp(m,Math.cos(a)*6.85,Math.sin(a)*6.85)}
 for(let i=0;i<14;i++){const a=i*TAU/14;let x=Math.cos(a)*7.35,z=Math.sin(a)*7.35;m.box(x,.05,z,.62,.28,.38,'#83725a',-a+PI/2)}
 // Road leading out of town, scattered stone edging and planter shrubs.
 for(let i=0;i<6;i++)m.box(0,.025,6.55+i*.52,1.75,.04,.43,i%2?'#b0a58c':'#a49b83');
 for(let i=0;i<11;i++){const a=(i+.4)*TAU/11;const x=Math.cos(a)*8.95,z=Math.sin(a)*8.95;m.ball(x,.3,z,.48,.42,.49,'#557953',0,7,4);m.ball(x+.32,.21,z-.19,.31,.31,.32,'#6e8b55',0,7,4)}
 for(const [x,z] of [[-5.7,-6.1],[2,-6.9],[6.8,-5.5],[-7.6,1.3]]){m.cyl(x,.01,z,.4,.46,.36,'#997758',8);m.cyl(x,.36,z,.32,.15,.32,'#78955d',7)}return new Float32Array(m.data)}
const COLORS=['#b46354','#4d83a0','#c3a54b','#6c8e58','#8a6da2','#c98257','#458c83','#a87394','#7d92a4','#bc9d77','#8b7968','#7898b1','#c5b354'];
const SKINS=['#edc39b','#b98062','#d7a27d','#f0ceb0','#986348'];
function avatar(m,p,i,x,z,angle,time,selected,isMe,raised){const ca=COLORS[i%COLORS.length],skin=SKINS[i%SKINS.length],a=angle;const y=raised?.44:.08;
 m.cyl(x,y,z,.58,.58,.025,p.alive?'#7c8370':'#70746c',16);if(selected||isMe)m.ring(x,y+.033,z,.56,.115,selected?'#ffe0a1':'#d7e6a9',28,.6);
 if(!p.alive){m.box(x,y+.03,z,.70,.14,.48,'#697a71',a);m.box(x,y+.17,z,.48,.72,.28,'#a0a99b',a);m.ball(x,y+.91,z,.24,.19,.15,'#a0a99b',0,8,4,a);return [x,y+1.23,z]}
 const bob=Math.sin(time*2.15+i*1.37)*.035,base=y+bob;const local=(xx,yy,zz)=>offset(rotation([xx,yy,zz],a),x,base,z);const b=(xx,yy,zz,w,h,d,c,em=0)=>m.box(...local(xx,yy,zz),w,h,d,c,a,em);const ball=(xx,yy,zz,rx_,ry_,rz_,c,em=0)=>m.ball(...local(xx,yy,zz),rx_,ry_,rz_,c,em,7,4,a);
 b(-.16,.035,.03,.21,.23,.36,'#4b463c');b(.16,.035,.03,.21,.23,.36,'#4b463c');b(-.15,.22,0,.19,.27,.20,'#6f6655');b(.15,.22,0,.19,.27,.20,'#6f6655');m.cyl(...local(0,.43,0),.38,.27,.56,ca,8,a);b(0,.74,.265,.16,.18,.045,'#e1c99a');b(0,.50,.02,.74,.095,.14,'#443d39');ball(-.34,.74,.0,.13,.28,.13,ca);ball(.34,.74,.0,.13,.28,.13,ca);ball(-.35,.52,.035,.11,.12,.11,skin);ball(.35,.52,.035,.11,.12,.11,skin);ball(0,1.29,0,.32,.35,.31,skin);ball(0,1.48,-.025,.34,.22,.33,i%3===0?'#625042':i%3===1?'#453d35':'#a27a50');ball(-.13,1.31,.275,.045,.05,.025,'#28332e');ball(.13,1.31,.275,.045,.05,.025,'#28332e');ball(0,1.20,.302,.08,.07,.05,skin);if(i%3===0){m.cyl(...local(0,1.53,0),.37,.32,.12,ca,9,a);m.cyl(...local(0,1.65,0),.24,.11,.18,ca,9,a)}return [x,base+1.98,z]}
function coin(m,progress,death,camera){
 const tossing=progress!==null,turn=tossing?progress*PI*10:death?PI:0;
 const y=1.65+(tossing?Math.sin(progress*PI)*1.85:0),a=camera+turn;
 const rot=p=>rotation([p[0],p[2],-p[1]],a);
 m.cyl(0,y,0,.57,.57,.13,'#d0a659',28,0,.32,rot);
 m.cyl(...offset(rot([0,.13,0]),0,y,0),.46,.46,.025,'#bd8061',28,0,.35,rot);
 m.cyl(...offset(rot([0,-.025,0]),0,y,0),.46,.46,.025,'#f5da8d',28,0,.38,rot);
}
const vert='attribute vec3 aPos;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uVP;uniform float uNight;varying vec3 vColor;void main(){vec3 light=normalize(vec3(-.6,1.,.55));float diffuse=.42+.58*abs(dot(normalize(aNormal),light));vec3 day=aColor.rgb*diffuse;vec3 night=day*vec3(.43,.54,.79);vec3 emission=aColor.rgb*(.70+.30*uNight);vColor=mix(mix(day,night,uNight),emission,aColor.a);gl_Position=uVP*vec4(aPos,1.);}';
const frag='precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.);}';
function shader(gl,type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
function createScene(canvas,labels,{preview=false,onSelect=()=>{},fallback=null}={}){
 let gl=null,ctx=null,program=null,ap,an,ac,vp,nightU,staticBuffer,dynamicBuffer;const village=makeVillage();
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)throw Error('WebGL unavailable');program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.enable(gl.DEPTH_TEST);ap=gl.getAttribLocation(program,'aPos');an=gl.getAttribLocation(program,'aNormal');ac=gl.getAttribLocation(program,'aColor');vp=gl.getUniformLocation(program,'uVP');nightU=gl.getUniformLocation(program,'uNight');staticBuffer=gl.createBuffer();dynamicBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,village,gl.STATIC_DRAW);canvas.dataset.renderer='webgl'}catch(e){if(gl){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement}gl=null;ctx=canvas.getContext('2d',{alpha:false});canvas.dataset.renderer='canvas3d';if(!ctx){if(fallback)fallback.hidden=false;return {update(){},select(){},reset(){},zoomBy(){}}}}
 const mobileZoom=matchMedia('(orientation: landscape) and (max-height: 620px)');let state=null,stateSync=0,selection=null,angle=.10,night=0,drag=null,last=0,zoom=1;const labelMap=new Map(),positions=new Map();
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
 function update(s){state=s;stateSync=Date.now();if(!labels)return;const ids=new Set(s?.players.map(p=>p.id)||[]);for(const [id,l] of labelMap)if(!ids.has(id)){l.remove();labelMap.delete(id);positions.delete(id)}for(const p of s?.players||[]){let l=labelMap.get(p.id);if(!l){l=document.createElement('button');l.type='button';l.className='world-label';l.addEventListener('click',()=>onSelect(p.id));labels.append(l);labelMap.set(p.id,l)}l.textContent=p.name+(p.id===s.me.id?' (나)':'')+(p.alive?'':' †');l.title=p.name}}
 function labelStyle(){if(!labels||!state)return;for(const p of state.players){const l=labelMap.get(p.id);if(!l)continue;const allowed=state.me.targets.includes(p.id);l.className='world-label'+(p.id===state.me.id?' me':'')+(!p.alive?' dead':'')+(allowed?' selectable':'')+(p.id===selection?' selected':'');l.disabled=!allowed;l.setAttribute('aria-label',`${p.name}${allowed?' 선택':''}`)}}
 function reset(){angle=.10;zoom=1}
 function zoomBy(f){zoom=clamp(zoom*f,.76,1.85)}
 const pointers=new Map();let pinch=null;
 const distance=()=>{const a=[...pointers.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};
 canvas.addEventListener('pointerdown',e=>{if(preview)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(pointers.size===2){pinch={distance:distance(),zoom};drag=null}else if(pointers.size===1)drag={x:e.clientX,a:angle}});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&pointers.size===2&&pinch.distance>5)zoom=clamp(pinch.zoom*distance()/pinch.distance,.76,1.85);else if(drag&&pointers.size===1)angle=clamp(drag.a+(e.clientX-drag.x)*.004,-.65,.65)});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(pointers.size===1){const p=[...pointers.values()][0];drag={x:p.x,a:angle}}});
 canvas.addEventListener('wheel',e=>{if(preview)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))},{passive:false});
 function frame(ms){requestAnimationFrame(frame);if(!canvas.clientWidth||!canvas.clientHeight||document.hidden||ms-last<(gl?30:95))return;last=ms;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=gl?Math.min(devicePixelRatio||1,1.5):Math.min(devicePixelRatio||1,1,960/w,680/h),pw=Math.floor(w*dpr),ph=Math.floor(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}const time=ms/1000,s=state,players=preview?mock:(s?.players||[]),isNight=s&&['night','nightResult'].includes(s.phase);night+=(Number(!!isNight)-night)*.09;const bg=[.31*(1-night)+.075*night,.45*(1-night)+.13*night,.40*(1-night)+.23*night];if(gl){gl.viewport(0,0,pw,ph);gl.clearColor(...bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}const aspect=w/h,viewH=Math.max(13.1,20.8/aspect)/(preview?1:zoom*(mobileZoom.matches?1.22:1)),viewW=viewH*aspect;const A=angle+(preview?Math.sin(time*.12)*.14:0),eye=[Math.sin(A)*20,18.5,Math.cos(A)*20],mat=mul(ortho(viewW,viewH,.1,90),lookAt(eye,[0,.25,-.55]));if(gl){gl.useProgram(program);gl.uniformMatrix4fv(vp,false,mat);gl.uniform1f(nightU,night);draw(staticBuffer,village.length)}
 const m=new Mesh();const count=players.length;for(let i=0;i<count;i++){let p=players[i],a=i*TAU/count+PI/2,r=count<=5?4.1:count<=8?4.55:4.95,goal=s?.phase==='judgment'&&s.judgment?.target===p.id?[0,0]:[Math.cos(a)*r,Math.sin(a)*r];let pos=positions.get(p.id);if(!pos){pos=[...goal];positions.set(p.id,pos)}pos[0]+=(goal[0]-pos[0])*.16;pos[1]+=(goal[1]-pos[1])*.16;const raised=!!(s?.phase==='judgment'&&s.judgment?.target===p.id),heading=Math.atan2(-pos[0],-pos[1]);const loc=avatar(m,p,i,pos[0],pos[1],heading,time,selection===p.id,s?.me.id===p.id,raised&&Math.hypot(...pos)<1.3);const l=labelMap.get(p.id);if(l){const xy=project(mat,loc,w,h);l.style.left=`${clamp(xy[0],24,w-24)}px`;l.style.top=`${clamp(xy[1],18,h-5)}px`;l.style.zIndex=String(Math.round(pos[1]*10+100))}}
 if(s?.phase==='judgment'&&s.judgment){const j=s.judgment,tossing=['initial','reroll'].includes(j.stage),serverNow=s.serverTime+Date.now()-stateSync,progress=tossing?clamp((serverNow-j.stageStartedAt)/Math.max(1,s.deadline-j.stageStartedAt),0,1):null,death=j.stage==='mayor'?j.initialDeath:j.death;coin(m,progress,death,A);m.ring(0,.451,0,1.42,.12,tossing?'#dfc77c':death?'#eaa48b':'#b6e0a1',36,.5)}const data=new Float32Array(m.data);if(gl){gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);if(data.length)draw(dynamicBuffer,data.length)}else drawCanvas(mat,w,h,dpr,bg,data)}
 requestAnimationFrame(frame);return {update(s){update(s);labelStyle()},select(id){selection=id;labelStyle()},reset,zoomBy};
}
window.MafiaScene={create:createScene};
})();
