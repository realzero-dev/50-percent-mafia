"""Original sculpted miniature avatars. Build with Blender 4.x in background.
Exports a compact indexed game mesh pack with artist-authored surfaces and baked
vertex occlusion, and an editable Blender scene for inspection.
Coordinates are Blender Z-up; exported game coordinates are Y-up / +Z forward.
"""
import bpy, math, os, sys, json, struct, base64, collections, gzip
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import pi, sin, cos
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.path.join(ROOT,'public','models')
TMP=os.environ.get('MAFIA_SCULPT_WORK','/tmp/mafia-rebuild')
os.makedirs(OUT,exist_ok=True);os.makedirs(TMP,exist_ok=True)
THEMES={
 'sky':dict(hair='68412e',hair_hi='795034',skin='f4c59b',main='47748c',shirt='e9b649',trim='f4dfb0',pants='486d82',shoe='e7d2ab'),
 'star':dict(hair='302b27',hair_hi='413831',skin='f4c69f',main='f0b52c',shirt='a12e27',trim='f1d6aa',pants='423d38',shoe='982f2a'),
 'forest':dict(hair='67412a',hair_hi='855634',skin='f3c397',main='718447',shirt='6a8041',trim='e8d5ad',pants='62713e',shoe='eddbb5'),
 'fin':dict(hair='77382d',hair_hi='98513f',skin='f5c39b',main='b23d34',shirt='aa3e32',trim='ecd8ad',pants='373633',shoe='a83d31'),
 'rabbit':dict(hair='292622',hair_hi='39342d',skin='f3c49d',main='89669d',shirt='89669d',trim='efddb9',pants='3b3834',shoe='9876ae'),
 'amber':dict(hair='c17a35',hair_hi='d58c43',skin='f2c29b',main='d89a39',shirt='775133',trim='edd8b3',pants='664629',shoe='e8cf9e'),
 'basic':dict(hair='4a3226',hair_hi='644732',skin='f1c49e',main='b95848',shirt='b95848',trim='e6d4b2',pants='55473b',shoe='75523c')
}
COLL=None; GROUP='body'; MATS={};OBJECTS=[]
def rgb(h):return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
def linear(v):return v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4
def mat(h,tag='fixed'):
 key=(h,tag)
 if key in MATS:return MATS[key]
 m=bpy.data.materials.new(tag+'_'+h);m.diffuse_color=(*[linear(v) for v in rgb(h)],1);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=m.diffuse_color;bs.inputs['Roughness'].default_value=.73;bs.inputs['Specular IOR Level'].default_value=.26
 m['srgb']=h;m['tag']=tag;MATS[key]=m;return m
def make(name,verts,faces,h,tag='fixed',smooth=True,group=None,materials=None,indices=None):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 ob=bpy.data.objects.new(name,mesh);COLL.objects.link(ob);ob['group']=group or GROUP
 for color in (materials or [(h,tag)]):mesh.materials.append(mat(*color))
 for i,p in enumerate(mesh.polygons):p.use_smooth=smooth;p.material_index=indices[i] if indices else 0
 # Recalculate normals, including closed sculpt volumes, using bmesh.
 import bmesh
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free();mesh.update()
 OBJECTS.append(ob);return ob
def catmull(p,steps):
 out=[]
 for i in range(len(p)-1):
  a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
  for k in range(steps):
   t=k/steps;out.append(tuple(.5*(2*v+(-a[j]+c[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(-a[j]+3*v-3*c[j]+d[j])*t*t*t) for j,v in enumerate(b)))
 out.append(p[-1]);return out
def surface(name,grid,h,tag='fixed',close=True,cap=True,group=None,materials=None,bands=None):
 # Stripe sections are separate continuous ring patches. A collapse LOD on
 # one multicolour mesh otherwise shreds the horizontal material boundary.
 if bands and materials and len(set(bands))>1:
  start=0
  for end in range(1,len(bands)+1):
   if end==len(bands) or bands[end]!=bands[start]:
    color,material_tag=materials[bands[start]]
    surface(name+' fabric band '+str(start),grid[start:end+1],color,material_tag,close,False,group)
    start=end
  if cap and close:
   for label,row in [('start',grid[0]),('end',grid[-1])]:
    make(name+' cap '+label,row,[tuple(range(len(row)))],h,tag,group=group)
  return
 n=len(grid[0]);v=[p for row in grid for p in row];f=[];idx=[]
 for i in range(len(grid)-1):
  for j in range(n if close else n-1):
   k=(j+1)%n;f.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j));idx.append(bands[i] if bands else 0)
 if close and cap:
  f.append(tuple(reversed(range(n))));f.append(tuple((len(grid)-1)*n+i for i in range(n)));idx.extend([0,0])
 return make(name,v,f,h,tag,group=group,materials=materials,indices=idx)
def loft(name,sections,h,tag='fixed',n=32,steps=3,arc=(0,2*pi),group=None,bandcolors=None,exp=1.0,drape=0):
 # sections: z, x half-width, depth half-width, y center, x center
 sec=catmull(sections,steps);closed=arc[1]-arc[0]>2*pi-.01;grid=[]
 for z,rx,ry,cy,cx in sec:
  row=[]
  for i in range(n if closed else n+1):
   a=arc[0]+(arc[1]-arc[0])*i/n
   # Individual garment folds are shallow, irregular fabric waves which
   # follow the cut rather than floating on the surface as extra ornaments.
   t=(z-sec[0][0])/max(.001,sec[-1][0]-sec[0][0])
   fold=drape*(.56*sin(5*a+1.6*t)+.30*sin(8*a-2.1*t)+.45*sin(2*a+2.9*t))*sin(pi*min(1,max(0,t)))**.65 if drape else 0
   row.append((cx+(max(.001,rx)+fold)*math.copysign(abs(sin(a))**exp,sin(a)),cy-(max(.001,ry)+fold)*math.copysign(abs(cos(a))**exp,cos(a)),z))
  grid.append(row)
 bands=None;materials=None
 if bandcolors:
  materials=[(h,tag)]+[(c,'fixed') for _,_,c in bandcolors]
  bands=[next((j+1 for j,(a,b,c) in enumerate(bandcolors) if a<=(p[0]+q[0])/2<b),0) for p,q in zip(sec,sec[1:])]
 return surface(name,grid,h,tag,closed,closed,group,materials,bands)
def sweep(name,points,h,tag='fixed',n=22,steps=4,group=None,axis=(0,-1,0),bands=None,drape=0):
 # sculpted cross sections along a curve, each with independent width/depth.
 p=catmull(points,steps);grid=[];axis=Vector(axis)
 for i,(x,y,z,w,d) in enumerate(p):
  prev=Vector(p[max(0,i-1)][:3]);nxt=Vector(p[min(len(p)-1,i+1)][:3]);t=(nxt-prev).normalized()
  front=axis-t*t.dot(axis)
  if front.length<.05:front=Vector((1,0,0))-t*t.x
  front.normalize();side=t.cross(front).normalized()
  row=[]
  for j in range(n):
   a=j*2*pi/n;t=i/max(1,len(p)-1)
   fold=drape*(.73*sin(a*4+t*7)+.38*sin(a*7-t*10)+.50*sin(t*20+a*2))*sin(pi*t) if drape else 0
   v=Vector((x,y,z))+side*(cos(a)*(max(.002,w)+fold))+front*(sin(a)*(max(.002,d)+fold));row.append(tuple(v))
  grid.append(row)
 mats=None;inds=None
 if bands:
  mats=[(h,tag)]+[(c,'fixed') for _,_,c in bands]
  inds=[next((j+1 for j,(a,b,c) in enumerate(bands) if a<=(i+.5)/(len(grid)-1)<b),0) for i in range(len(grid)-1)]
 return surface(name,grid,h,tag,True,True,group,mats,inds)
def ell(name,x,y,z,rx,ry,rz,h,tag='fixed',group=None,n=24):
 sections=[]
 for i in range(13):
  a=pi*i/12;r=max(.002,sin(a));sections.append((z-rz*cos(a),rx*r,ry*r,y,x))
 return loft(name,sections,h,tag,n=n,steps=1,group=group)
def tube(name,pts,r,h,tag='fixed',group=None,n=10):
 return sweep(name,[(*p,r,r) for p in pts],h,tag,n=n,steps=3,group=group)
def rounded(name,x,y,z,w,h,depth,rad,color,tag='fixed',curve=.08,group=None,angle=0):
 # rounded raised applique follows body curvature rather than a flat box.
 def outline(ww,hh,rr):
  pts=[]
  for cx,cz,a0 in [(ww/2-rr,hh/2-rr,0),(-ww/2+rr,hh/2-rr,pi/2),(-ww/2+rr,-hh/2+rr,pi),(ww/2-rr,-hh/2+rr,pi*1.5)]:
   for j in range(6):
    a=a0+j*pi/2/5;pts.append((cx+rr*cos(a),cz+rr*sin(a)))
  return pts
 rings=[]
 bevel=min(rad*.50,depth*.60)
 for ww,hh,rr,yy in [(w-bevel*2,h-bevel*2,max(.002,rad-bevel),y+depth*.45),(w,h,rad,y+.005),(w,h,rad,y-depth*.45),(w-bevel*2,h-bevel*2,max(.002,rad-bevel),y-depth)]:
  ring=[]
  for u,v in outline(ww,hh,rr):
   xx=u*cos(angle)-v*sin(angle);zz=u*sin(angle)+v*cos(angle)
   ring.append((x+xx,yy+curve*(xx/(w/2+.001))**2,z+zz))
  rings.append(ring)
 return surface(name,rings,color,tag,True,True,group)
def seam(name,pts,r,color,group=None):return tube(name,pts,r,color,group=group,n=8)
def star(name,x,y,z,r,col,group=None):
 pts=[]
 for i in range(10):
  a=pi/2+i*pi/5;q=r if i%2==0 else r*.48;pts.append((x+q*cos(a),z+q*sin(a)))
 verts=[(a,y+d,b) for d in [-.029,.029] for a,b in pts]
 faces=[tuple(range(10)),tuple(reversed(range(10,20)))]+[(i,(i+1)%10,(i+1)%10+10,i+10) for i in range(10)]
 ob=make(name,verts,faces,col,group=group);mod=ob.modifiers.new('Rounded star edges','BEVEL');mod.width=.018;mod.segments=3
 mod=ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return ob
def coat(name,p,col,tag='fixed',short=False,front_panel=None):
 low=.58 if short else .37
 # Flaring, curved outer coat, fully sculpted shell. Opening .32 on either side
 # of the front; the lining is separate and the rounded lapel follows the edge.
 # Every part of the outer garment is outside the inner shirt, including
 # the back. Face colours follow this one cut rather than intersecting panels.
 sec=[(low,.295,.225,.012,0),(low+.035,.365,.265,.014,0),(low+.12,.358,.267,.010,0),(.82,.332,.258,0,0),(1.02,.31,.231,-.006,0),(1.15,.242,.179,0,0),(1.20,.151,.129,.018,0)]
 if front_panel:
  arcs=[(.38,.52,col),(.52,1.10,front_panel),(1.10,2*pi-1.10,col),(2*pi-1.10,2*pi-.52,front_panel),(2*pi-.52,2*pi-.38,col)]
  for a,b,color in arcs:loft(name+' continuous panel',sec,color,tag,n=max(6,round((b-a)*10)),steps=4,arc=(a,b),drape=.009)
 else:loft(name,sec,col,tag,n=44,steps=4,arc=(.38,2*pi-.38),drape=.009)
 for side in [-1,1]:
  sweep(name+' turned edge',[(side*.118,-.202,low+.022,.040,.033),(side*.139,-.241,low+.10,.034,.027),(side*.125,-.24,.80,.035,.030),(side*.12,-.212,1.02,.038,.034),(side*.168,-.143,1.18,.075,.043),(side*.234,-.067,1.18,.068,.034)],col,tag)
  # rolled collar bending back around shoulder
  sweep(name+' collar',[(side*.093,-.167,1.036,.018,.025),(side*.139,-.176,1.12,.054,.036),(side*.235,-.126,1.20,.072,.035),(side*.24,.019,1.245,.054,.038),(side*.16,.125,1.20,.033,.026)],col,tag)
def hood(p,rabbit=False):
 # Sculpt hood as a thick, irregular shell. Its pear-shaped aperture is wider
 # near cheeks, rounded at forehead, narrowing at the neck instead of a torus.
 n=64;rows=24;grid=[];inner=[];cx=0;cz=1.68
 for j in range(rows+1):
  t=j/rows;phi=1.06+(pi-1.06)*t;r=sin(phi);front=-.082-.50*cos(phi)
  row=[];inrow=[]
  for i in range(n):
   a=2*pi*i/n;u=sin(a);v=cos(a)
   xx=.572*r*u*(1+.07*max(0,-v));zz=cz+.565*r*v-.035*r*max(0,-v)**2
   yy=front+.025*v+.065*(u*u)*r
   row.append((xx,yy,zz));inrow.append((xx*.923,yy+.025*cos(phi),cz+(zz-cz)*.923))
  grid.append(row);inner.append(inrow)
 surface('hood exterior',grid,p['main'],cap=False);surface('hood lining',inner,'49374f' if rabbit else '414e2c',cap=False)
 # rolled, naturally shaded edge continuous with rim
 rim=[(*v,.027,.026) for v in grid[0]]
 # explicitly connect ends with matching rings
 bridge=[grid[0],[(v[0]*.975,v[1]-.012,cz+(v[2]-cz)*.975) for v in grid[0]],[(v[0]*.944,v[1]-.008,cz+(v[2]-cz)*.944) for v in grid[0]],inner[0]]
 surface('rolled hood opening',bridge,p['main'],close=True,cap=False)
 # A low-profile central seam joins the hood's fabric panels. Stop before
 # the rolled opening and follow the rear surface, including the crown.
 pts=[]
 for j in range(9):
  phi=1.35+(pi-1.35)*j/8;r=sin(phi)
  pts.append((0,-.082-.50*cos(phi)+.025+.005,cz+.565*r+.004))
 seam('hood central stitched seam',pts,.0045,'675077' if rabbit else '5e703d')
def head(p,theme):
 # A wide cheek, softly turned chin, continuous facial topography.
 loft('sculpted head',[(1.24,.065,.08,-.012,0),(1.27,.209,.166,-.033,0),(1.32,.314,.244,-.041,0),(1.42,.379,.304,-.047,0),(1.55,.393,.326,-.041,0),(1.70,.374,.305,-.017,0),(1.84,.306,.248,.012,0),(1.93,.186,.155,.018,0),(1.97,.016,.02,.018,0)],p['skin'],'skin',n=48,steps=4,exp=.91)
 # Oval eyes inset into the real cheek. No white cartoon eyeballs.
 for side in [-1,1]:
  ell('ear',side*.372,-.025,1.49,.088,.077,.105,p['skin'],'skin',n=24)
  ell('ear inner',side*.414,-.077,1.49,.036,.031,.061,'d89977',n=20)
  eye='ce992e' if theme=='star' else '593727'
  if theme=='amber':
   rounded('smiling closed eye',side*.143,-.355,1.528,.128,.043,.016,.020,eye,curve=.010,angle=side*.02)
  else:
   ell('inset eye',side*.139,-.358,1.543,.043,.023,.066,eye,n=24)
   if theme=='star':ell('warm iris glint',side*.139-.009,-.378,1.56,.010,.006,.018,'e7bd58',n=16)
 if theme=='amber':tube('small smile',[(-.075,-.34,1.416),(-.039,-.355,1.387),(0,-.359,1.378),(.039,-.355,1.387),(.075,-.34,1.416)],.011,'ac6147',n=10)
 if theme=='rabbit':
  for side in [-1,1]:rounded('rabbit tooth',side*.025,-.303,1.325,.045,.057,.025,.010,'fff0d0',curve=.003)
def hair(p,theme):
 hi=p['hair_hi'];dark=p['hair'];is_hood=theme in ['forest','rabbit']
 ell('hair crown',0,.052 if theme in ['sky','fin'] else .024,1.785 if theme in ['sky','fin'] else 1.816,.405 if theme in ['sky','fin'] else .428,.305 if theme in ['sky','fin'] else .329,.215 if theme in ['sky','fin'] else .284,dark,n=40)
 # Sculpted continuous scalp coverage following the actual head rather
 # than disconnected locks. The hairline dips over the entire occiput.
 # Front fringe is unchanged; the back and temple layer closes exposed skin.
 sections=catmull([(1.24,.065,.08,-.012,0),(1.27,.209,.166,-.033,0),(1.32,.314,.244,-.041,0),(1.42,.379,.304,-.047,0),(1.55,.393,.326,-.041,0),(1.70,.374,.305,-.017,0),(1.84,.306,.248,.012,0),(1.93,.186,.155,.018,0),(1.97,.016,.02,.018,0),(2.035,.003,.003,.028,0)],5)
 grid=[]
 for j in range(23):
  t=j/22;row=[]
  for k in range(56):
   a=2*pi*k/56;rear=(1-cos(a))/2
   hairline=1.70-.406*rear-.055*sin(a)**2
   z=hairline+(2.035-hairline)*t
   lo,up=next(((u,v) for u,v in zip(sections,sections[1:]) if u[0]<=z<=v[0]),(sections[-2],sections[-1]))
   q=max(0,min(1,(z-lo[0])/max(.0001,up[0]-lo[0])));rx,ry,cy=[lo[i]+(up[i]-lo[i])*q for i in [1,2,3]]
   envelope=sin(pi*t)**.7
   # A few longitudinal sculpted waves in the rear hair, not skin-coloured gaps.
   extra=(.033+.014*sin(a*9+t*3)*rear+.010*sin(a*5-t*3))*envelope+.018*(1-t)
   if is_hood:extra*=.62
   row.append(((rx+extra)*sin(a),cy-(ry+extra)*cos(a),z))
  grid.append(row)
 surface('continuous back hair shell',grid,dark)
 # Add overlapping tapered locks flowing toward the nape. Their roots are
 # buried in the continuous shell; visible tips produce a natural silhouette.
 if theme=='sky':
  # A single draped back curtain connects naturally to the two long side
  # locks. Broad irregular curves replace the previous equal pointed strips.
  sec=[(.55,.16,.055,.24,.025),(.69,.31,.10,.274,.015),(.87,.37,.135,.302,-.005),(1.12,.365,.151,.326,-.025),(1.36,.35,.155,.316,.012),(1.59,.335,.151,.284,.020),(1.78,.285,.128,.236,-.01),(1.93,.103,.075,.19,-.015)]
  grid=[]
  for j,(z,rx,ry,cy,cx) in enumerate(catmull(sec,5)):
   t=(z-.55)/1.38;row=[]
   for k in range(52):
    a=2*pi*k/52;rear=max(0,-cos(a));wave=.018*sin(5*a+t*5.2)+.010*sin(9*a-t*3.5)
    xx=cx+(rx+.01*sin(t*7+a*2))*sin(a)
    yy=cy-(ry+wave*rear*sin(pi*t)**.6)*cos(a)
    zz=z+.043*(sin(3*a+.5)+.5*sin(5*a-1.2))*max(0,1-t)**3
    row.append((xx,yy,zz))
   grid.append(row)
  surface('continuous long hair back curtain',grid,dark)
  # Two shallow asymmetric flowing lobes follow and overlap the curtain,
  # with their roots and lower ends embedded rather than finger-like tips.
  sweep('left broad flowing rear layer',[(-.09,.32,1.82,.07,.044),(-.19,.397,1.58,.115,.055),(-.145,.452,1.33,.127,.051),(-.208,.453,1.09,.129,.048),(-.24,.405,.89,.083,.044),(-.16,.34,.69,.009,.009)],hi,n=22,steps=6)
  sweep('right broad flowing rear layer',[(.085,.31,1.85,.067,.043),(.176,.396,1.63,.103,.052),(.205,.44,1.40,.115,.050),(.143,.46,1.19,.12,.052),(.21,.435,1.01,.109,.046),(.187,.36,.77,.014,.012)],dark,n=22,steps=6)
 elif not is_hood:
  for i in range(5):
   x=(i-2)*.118;off=abs(i-2)*.015
   sweep('layered nape lock',[(x*.5,.20,1.94,.045,.042),(x*.72,.303-off,1.78,.102,.064),(x,.344-off,1.62,.102,.065),(x*1.10,.292-off,1.44,.071,.047),(x*1.16,.225-off,1.335+off,.004,.006)],hi if i%2 else dark,n=18,steps=4)
 # feathered side locks originating behind the crown, offset and organically tipped
 if not is_hood:
  for side in [-1,1]:
   sweep('temple lock',[(side*.235,.09,1.85 if theme=='sky' else 1.99,.10 if theme=='sky' else .13,.09 if theme=='sky' else .103),(side*.359,.04,1.84,.147,.133),(side*.413,-.005,1.66,.10,.10),(side*.394,-.015,1.52,.065,.064),(side*.348,-.035,1.435,.003,.004)],dark,n=24)
   sweep('nape lock',[(side*.19,.195,1.77 if theme=='sky' else 1.9,.11,.10),(side*.36,.21,1.70,.15,.12),(side*.35,.13,1.51,.11,.10),(side*.29,.09,1.40,.005,.006)],hi,n=24)
 # Front hair is layered leaf-shaped sculpture: no row of identical beads.
 fore=[
  [(-.055,-.025,2.014,.104,.09),(-.18,-.195,1.96,.173,.116),(-.29,-.285,1.80,.163,.092),(-.385,-.285,1.669,.093,.057),(-.467,-.238,1.70,.005,.006)],
  [(.04,-.045,2.018,.108,.079),(-.027,-.237,1.94,.162,.122),(-.133,-.351,1.773,.127,.075),(-.206,-.372,1.656,.071,.042),(-.242,-.341,1.599,.005,.006)],
  [(.099,-.027,2.036,.087,.074),(.135,-.235,1.941,.145,.121),(.075,-.347,1.758,.123,.085),(-.005,-.382,1.650,.060,.037),(-.050,-.343,1.605,.004,.005)],
  [(.126,.014,2.012,.109,.096),(.256,-.194,1.94,.154,.126),(.314,-.288,1.781,.155,.096),(.39,-.257,1.669,.080,.047),(.455,-.19,1.682,.004,.005)]
 ]
 if theme=='star':fore[0]=[(-.028,.025,2.02,.11,.08),(-.17,-.154,1.99,.165,.115),(-.32,-.197,1.86,.123,.075),(-.494,-.119,1.816,.005,.007)]
 if theme=='fin':fore[0]=[(-.027,.023,2.012,.11,.085),(-.175,-.17,1.925,.17,.112),(-.33,-.237,1.78,.117,.075),(-.48,-.12,1.745,.004,.005)]
 if theme=='amber':
  fore[1]=[(-.08,.0,2.02,.11,.09),(-.14,-.187,1.95,.164,.12),(-.27,-.31,1.79,.127,.067),(-.37,-.25,1.66,.006,.006)]
  fore[2]=[(.012,-.02,2.045,.109,.088),(.008,-.23,1.966,.166,.114),(.053,-.354,1.78,.126,.082),(.012,-.367,1.64,.086,.043),(-.042,-.32,1.602,.004,.006)]
 if theme in ['sky','fin']:
  fore=[[(x,y+(.057 if z>1.89 else .0),z-(.08 if z>1.91 else .035 if z>1.80 else 0),w*(.84 if z>1.91 else 1),d*(.72 if z>1.9 else .9)) for x,y,z,w,d in seq] for seq in fore]
 if is_hood:
  fore=[[(x*.91,y+.015,1.79+(z-1.79)*.88,w*.88,d*.88) for x,y,z,w,d in seq] for seq in fore]
 for j,seq in enumerate(fore):
  rx,ry,rz,_,_=seq[0];seq=[(rx*.75,ry+.065,rz-.105,.018,.018)]+seq
  sweep('swept fringe %d'%j,seq,hi if j%2==0 else dark,n=28,steps=6)
 if theme in ['star','amber']:
  sweep('crown swoop',[(-.025,.06,1.933,.012,.012),(-.055,.035,2.032,.12,.075),(-.146,.042,2.117,.115,.07),(-.263,.068,2.142,.085,.054),(-.33,.12,2.19,.005,.007)],hi,n=26)
  sweep('small cowlick',[(.018,.095,1.95,.008,.009),(.032,.08,2.046,.08,.07),(.026,.10,2.16,.069,.065),(-.048,.14,2.205,.005,.007)],dark,n=22)
 if theme=='sky':
  # Separate cascading, curved locks form a thick, asymmetrical silhouette.
  for side in [-1,1]:
   sweep('long cascading back',[(side*.15,.19,1.868,.15,.14),(side*.29,.222,1.70,.173,.176),(side*.37,.233,1.49,.160,.163),(side*.44,.248,1.24,.156,.162),(side*.43,.238,1.00,.16,.153),(side*.46,.215,.76,.133,.13),(side*.36,.20,.55,.09,.086),(side*.25,.17,.47,.004,.004)],dark,n=28,steps=5)
   sweep('long flowing front',[(side*.265,.027,1.80,.10,.095),(side*.352,.039,1.60,.116,.111),(side*.425,.074,1.395,.109,.107),(side*.395,.09,1.19,.105,.105),(side*.489,.083,1.04,.117,.108),(side*.516,.09,.87,.088,.079),(side*.452,.10,.72,.006,.007)],hi,n=28,steps=6)
   sweep('fine trailing lock',[(side*.365,.16,1.47,.09,.08),(side*.446,.18,1.21,.085,.09),(side*.492,.17,.96,.104,.093),(side*.452,.16,.71,.085,.07),(side*.35,.15,.55,.003,.004)],dark,n=24)
 if theme=='star':
  sweep('pony tail large',[(.27,.23,1.77,.12,.13),(.42,.29,1.61,.198,.158),(.56,.28,1.36,.185,.167),(.60,.24,1.12,.129,.116),(.53,.20,.96,.075,.071),(.474,.15,.92,.003,.004)],dark,n=28,steps=6)
  sweep('pony tail curl',[(.348,.19,1.66,.10,.08),(.49,.18,1.45,.11,.10),(.52,.15,1.24,.09,.09),(.48,.14,1.06,.003,.004)],hi,n=24)
  star('star pony tie',.465,-.231,1.72,.112,'f4c842')
def cap(p,theme,tag='fixed'):
 col=p['main'] if theme=='basic' else 'edb947'
 # dome shaped crown with raised seam along one side, wide brim curved down
 # at the corners. Front higher than ears, top crowned rather than a disk.
 grid=[]
 for j in range(18):
  theta=(j/17)*pi/2;rx=.478*cos(theta);ry=.405*cos(theta)
  row=[]
  for i in range(64):
   a=i*2*pi/64;x=rx*sin(a);y=.035-ry*cos(a);z=1.955+.292*sin(theta)-.07*(1-cos(a))*cos(theta)-.067*sin(a)*cos(theta)
   row.append((x,y,z))
  grid.append(row)
 surface('cap fitted crown',grid,col,tag)
 # bill is a single curved thick surface and rolled rim, not stacked ellipsoids.
 top=[]
 for j in range(8):
  t=j/7;row=[]
  for k in range(36):
   a=-pi*.455+pi*.91*k/35;x=(.38+.12*t)*sin(a);y=.035-(.34+.31*t)*cos(a);z=1.955+.012*t-.060*sin(a)-.041*sin(a)**2-.018*t*sin(a)**2
   row.append((x,y,z))
  top.append(row)
 surface('curved cap visor',top,col,tag,close=False,cap=False)
 bottom=[[(x,y,z-.039) for x,y,z in row] for row in top]
 surface('visor undersurface',bottom,'ba8534' if theme=='sky' else col,tag,close=False,cap=False)
 surface('rounded visor wall',[top[-1],bottom[-1]],col,tag,close=False,cap=False)
 tube('rolled bill edge',top[-1],.010,col,tag,n=10)
 for a in [.9]:
  pts=[]
  for j in range(17):
   t=j/16*pi*.92;pts.append((.472*sin(a)*sin(t),.035-.389*cos(a)*sin(t),1.940+.297*cos(t)-.07*(1-cos(a))*sin(t)))
  if theme=='sky':tube('muted blue crown seam',pts,.014,'74949d',n=10)
 ell('cap crown button',0,.035,2.237,.039,.032,.026,col,tag,n=20)
 if theme=='sky':ell('metal strap button',.392,-.184,1.91,.045,.025,.041,'b2b1a2',n=20)
def hats(p,theme,hat=None):
 if theme=='sky':cap(p,theme)
 if theme=='fin':
  loft('red tilted beret',[(1.90,.378,.332,.022,0),(1.95,.467,.376,.026,-.025),(2.04,.49,.376,.040,-.035),(2.115,.389,.302,.06,-.071),(2.14,.13,.12,.07,-.09),(2.145,.012,.012,.07,-.09)],'ad3a33',n=48,steps=4)
  sweep('red curled shark fin',[(.056,.06,2.07,.16,.09),(.09,.077,2.17,.14,.075),(.15,.095,2.263,.095,.048),(.238,.12,2.325,.004,.008)],'bb4139',n=28,steps=5,axis=(0,-1,0))
 if theme=='forest':
  for xx,yy,zz,r in [(.015,.10,2.14,.14),(.106,.28,2.05,.107)]:
   sweep('dinosaur crest',[(xx,yy,zz,.086,r),(xx+.01,yy+.017,zz+.10,.067,r*.72),(xx+.022,yy+.048,zz+.198,.006,.008)],'e9b94b',n=22)
 if theme=='rabbit':
  for side in [-1,1]:
   pts=[(side*.205,.015,2.10,.092,.075),(side*.29,.013,2.27,.107,.086),(side*.389,.018,2.43,.097,.080),(side*.432,.035,2.49,.052,.054),(side*.427,.035,2.51,.005,.007)]
   if side<0:pts=[(x*.8,y,z+.03*(z-2.1),w,d) for x,y,z,w,d in pts]
   sweep('white bunny ear',pts,'f5e3c7',n=28,steps=5)
   inner=[(pts[0][0]+side*.045,pts[0][1]-.05,pts[0][2]+.08,.006,.006)]+[(x,y-d*.88,z,w*.64,d*.23) for x,y,z,w,d in pts[1:-1]]+[(pts[-1][0],pts[-1][1]-.021,pts[-1][2]-.025,.004,.004)]
   sweep('pink inner ear',inner,'eda7a1',n=22,steps=4)
  for j in range(2):tube('purple hair clip',[(.15,-.325,1.83-j*.06),(.233,-.318,1.872-j*.06),(.303,-.268,1.894-j*.06)],.015,'9a79b2',n=10)
 if theme=='basic':
  if hat=='cap':
   loft('soft beret crown',[(1.98,.356,.318,.025,0),(2.017,.454,.405,.03,-.022),(2.08,.492,.431,.04,-.027),(2.16,.45,.40,.055,-.046),(2.21,.21,.203,.055,-.044),(2.235,.025,.023,.045,-.042)],p['main'],'primary',n=44,steps=4)
   loft('beret bound edge',[(1.986,.4,.355,.022,-.009),(2.016,.449,.398,.027,-.022),(2.04,.451,.40,.03,-.022)],'9f463b','primary',n=34)
   ell('beret button',-.045,.045,2.232,.044,.037,.025,'cb7b68','primary',n=18)
  elif hat=='brim':
   loft('felt hat brim',[(1.99,.394,.35,0,0),(2.015,.54,.48,0,0),(2.045,.55,.49,0,0),(2.075,.40,.365,0,0)],p['main'],'primary',n=44)
   loft('felt hat crown',[(2.035,.402,.365,0,0),(2.075,.40,.36,0,0),(2.215,.34,.31,0,0),(2.265,.255,.23,0,0),(2.28,.055,.05,0,0)],p['main'],'primary',n=40)
   loft('felt hat band',[(2.055,.406,.369,0,0),(2.111,.393,.353,0,0)],'bb9d65')
  elif hat=='point':
   loft('wizard brim',[(2.005,.49,.445,0,0),(2.04,.53,.48,0,0),(2.075,.403,.365,0,0)],p['main'],'primary',n=44)
   loft('wizard hat dark band',[(2.067,.41,.375,0,0),(2.11,.384,.352,0,0)],'735c48',n=30)
   sweep('bent wizard hat',[(0,0,2.06,.403,.365),(0,.02,2.19,.32,.30),(-.033,.045,2.34,.16,.15),(-.119,.10,2.48,.005,.005)],p['main'],'primary',n=28)
  elif hat=='top':
   loft('top hat brim',[(2.005,.48,.437,0,0),(2.04,.51,.464,0,0),(2.075,.40,.365,0,0)],'383633',n=40)
   loft('top hat crown',[(2.055,.40,.365,0,0),(2.095,.401,.366,0,0),(2.315,.39,.35,0,0),(2.365,.356,.32,0,0)],p['main'],'primary',n=40)
   loft('top hat band',[(2.082,.41,.373,0,0),(2.145,.402,.367,0,0)],'d3b36c')
def footwear(p,theme,side):
 group='legL' if side<0 else 'legR';x=side*.157
 # Anatomically stylized flat-soled sneaker, smoothly rounded upper and
 # independent rubber toe, heel, stitched edging, tongue and laces.
 sole='e3cba6' if theme!='star' else '792c25'
 loft('moulded sole',[(.014,.144,.195,-.038,x),(.025,.159,.216,-.047,x),(.064,.162,.217,-.048,x),(.081,.153,.209,-.048,x)],sole,n=36,group=group)
 loft('shoe upper',[(.078,.150,.207,-.046,x),(.105,.15,.204,-.043,x),(.153,.141,.177,-.022,x),(.191,.11,.122,.006,x),(.209,.08,.083,.02,x)],p['shoe'],n=36,group=group)
 if theme!='star':
  loft('toe bumper',[(.074,.14,.095,-.16,x),(.106,.143,.109,-.16,x),(.14,.121,.091,-.149,x),(.164,.09,.055,-.12,x)],p['trim'],n=28,group=group)
  for k in range(2):
   sweep('shoe lace',[(x-.077,-.087-k*.049,.178-k*.006,.012,.012),(x,-.106-k*.045,.191-k*.011,.014,.014),(x+.077,-.087-k*.049,.178-k*.006,.012,.012)],p['trim'],n=10,group=group)
 else:
  seam('boot welt',[(x-.10,-.14,.112),(x,-.197,.112),(x+.10,-.14,.112)],.009,'a74034',group)
 tag='skin' if theme=='fin' else 'fixed'
 if theme=='fin':
  loft('leg sock',[(.186,.096,.096,.016,x),(.208,.107,.104,.011,x),(.242,.105,.105,.010,x),(.288,.101,.097,.010,x)],'e6d1ab',group=group)
  loft('calf',[(.275,.095,.092,.014,x),(.34,.105,.107,.006,x),(.39,.107,.11,.001,x)],p['skin'],tag,group=group)
 low=.36 if theme=='fin' else .18
 # asymmetric cloth silhouette made from a shaped trouser leg rather than a
 # cylinder. Small gather above foot; smooth outer thigh wall.
 loft('tailored trouser leg',[(low,.129,.13,.012,x),(low+.038,.15,.151,.007,x),(low+.105,.15,.149,.002,x),(.43,.143,.146,-.006,x),(.55,.154,.156,-.010,side*.143),(.635,.153,.151,-.005,side*.135)],p['pants'],n=32,steps=4,group=group,drape=.007)
 if theme in ['sky','forest','fin','rabbit']:
  cuff={'sky':'8da8ae','forest':'77884c','fin':'44403d','rabbit':'3f3d3a'}[theme]
  loft('folded trouser cuff',[(low+.016,.153,.157,.012,x),(low+.025,.17,.172,.01,x),(low+.074,.168,.17,.006,x),(low+.091,.159,.162,.005,x)],cuff,n=32,group=group)
 # Curved outside seam and subtle knee gather integrated with trouser cut.
 edge=side*(.157+.142)
 seam('trouser side topstitch',[(edge,-.001,low+.103),(edge+side*.005,-.018,.40),(edge-side*.004,-.014,.52),(side*.270,-.012,.615)],.005,'587889' if theme=='sky' else '66604d' if theme in ['forest','amber'] else '4b4742',group)
 if theme=='sky' and side>0:
  rounded('cargo pocket',x+.066,-.142,.43,.179,.155,.045,.025,'5e8294',curve=.014,group=group,angle=-.07)
  rounded('cargo flap',x+.065,-.192,.51,.179,.057,.025,.019,'7394a1',curve=.009,group=group,angle=-.07)
  ell('cargo brass stud',x+.073,-.221,.509,.019,.01,.019,'dfb768',group=group,n=16)
def sleeve(p,theme,side,outfit=None):
 group='armL' if side<0 else 'armR';skin=p['skin'];tag='primary' if theme=='basic' else 'fixed'
 sleevecol=p['shirt'] if theme=='sky' else p['main']
 if theme=='basic' and outfit in ['vest','cape']:sleevecol='e4d3b5' if outfit=='vest' else 'bfb2a0';tag='fixed'
 if theme in ['amber','fin']:sleevecol=p['trim'] if theme=='amber' else p['main']
 # Entire sleeve is a continuously fitted bent volume, its sloping shoulder
 # seam and forearm have different radii; sleeve ends at an actual cuff.
 pts=[(side*.216,.001,1.116,.074,.086),(side*.291,.006,1.072,.136,.129),(side*.344,.009,.951,.145,.130),(side*.405,.001,.839,.127,.117),(side*.443,-.015,.753,.111,.108)]
 bands=None
 if theme=='sky':bands=[(.26,.39,p['trim']),(.56,.69,p['trim']),(.83,.98,p['trim'])]
 if theme=='forest':bands=[(.71,.86,p['trim'])]
 if theme=='fin':bands=[(.77,.86,p['trim'])]
 if theme=='amber':bands=[(.83,.93,p['main'])]
 sweep('shaped sleeve',pts,sleevecol,tag,n=32,steps=6,group=group,bands=bands,drape=.006)
 # A distinct rolled cuff, thick enough to cast an actual occlusion seam.
 cuff=p['shirt'] if theme=='sky' else p['main'] if theme in ['forest','amber'] else p['trim']
 if theme=='basic':cuff=p['trim']
 sweep('soft folded cuff',[(side*.417,-.006,.798,.113,.109),(side*.438,-.014,.768,.126,.118),(side*.446,-.016,.737,.119,.109),(side*.45,-.019,.724,.105,.099)],cuff,group=group,n=28,steps=3)
 # Mitten hand sculpt from an asymmetric loft. Thumb is fused with hand
 # before export (voxel sculpt remesh avoids the separate-bead appearance).
 handgroup='handL' if side<0 else 'handR'
 hand=loft('hand sculpture',[(.568,.045,.047,-.048,side*.493),(.593,.093,.088,-.049,side*.488),(.663,.108,.102,-.043,side*.479),(.716,.088,.088,-.031,side*.462),(.753,.070,.074,-.026,side*.442)],skin,'skin',n=32,steps=4,group=handgroup)
 thumb=ell('thumb',side*.408,-.085,.654,.049,.061,.070,skin,'skin',group=handgroup,n=24)
 # Union the thumb into the manifold geometry, then soften its surface.
 bpy.ops.object.select_all(action='DESELECT');hand.select_set(True);thumb.select_set(True);bpy.context.view_layer.objects.active=hand
 bpy.ops.object.join();OBJECTS.remove(thumb)
 mod=hand.modifiers.new('Sculpted hand union','REMESH');mod.mode='VOXEL';mod.voxel_size=.012;mod.use_smooth_shade=True
 bpy.ops.object.modifier_apply(modifier=mod.name)
 mod=hand.modifiers.new('Soft sculpt surface','SMOOTH');mod.factor=.52;mod.iterations=4;bpy.ops.object.modifier_apply(modifier=mod.name)
 for q in hand.data.polygons:q.use_smooth=True
 if theme=='rabbit' and side>0:
  for dz in [0,-.067]:
   tube('sleeve yellow chevron',[(.32,-.121,.99+dz),(.371,-.128,.963+dz),(.423,-.107,.984+dz)],.014,'e0b047',group=group,n=10)
def body(p,theme,outfit=None):
 tag='primary' if theme=='basic' else 'fixed';main=p['main'];trim=p['trim'];pants=p['pants']
 for side in [-1,1]:footwear(p,theme,side)
 # The torso is tailored to the broad head and narrow shoulder. It narrows at
 # the collar, and curves through the waist into the legs.
 sec=[(.53,.269,.197,.009,0),(.59,.312,.228,.01,0),(.72,.306,.225,.014,0),(.88,.285,.207,.01,0),(1.035,.268,.18,.014,0),(1.143,.211,.147,.014,0),(1.192,.113,.108,.013,0)]
 bands=[(.83,.875,trim),(.954,1.003,trim),(1.07,1.115,trim)] if theme=='sky' else None
 if theme=='sky':sec=[(.63,.229,.169,.01,0),(.72,.284,.201,.011,0)]+sec[3:]
 loft('fitted knit torso',sec,('dfceb0' if outfit=='vest' else '6a5a4c' if outfit=='coat' else 'bfb2a0' if outfit=='cape' else 'a38c73') if theme=='basic' else p['shirt'],'fixed' if theme=='basic' else tag,n=40,steps=4,bandcolors=bands,drape=.006 if theme=='sky' else .009)
 loft('neck',[(1.151,.111,.111,0,0),(1.197,.113,.112,0,0),(1.257,.108,.106,0,0),(1.294,.10,.092,0,0)],p['skin'],'skin',n=28)
 loft('crew neckline',[(1.132,.166,.134,-.007,0),(1.153,.162,.132,-.007,0),(1.19,.132,.116,.002,0)],p['shirt'] if theme not in ['sky','basic'] else trim,tag if theme=='star' else 'fixed',n=32)
 if theme=='sky':
  loft('denim waist and hips',[(.505,.249,.178,.012,0),(.548,.286,.196,.011,0),(.637,.298,.215,.002,0),(.73,.300,.221,-.012,0)],main,n=40)
  # bib and bib patch curve around torso and have explicitly stitched pocket seams
  rounded('overall bib',0,-.191,.858,.45,.32,.064,.072,main,curve=.045)
  rounded('bib stitched pocket',0,-.246,.851,.235,.165,.026,.055,'537b90',curve=.012)
  seam('top bib seam',[(-.113,-.271,.925),(0,-.28,.925),(.113,-.271,.925)],.006,'7598a8')
  seam('bib pocket twin stitched border',[(-.101,-.274,.899),(-.101,-.275,.846),(-.076,-.280,.795),(0,-.284,.781),(.076,-.280,.795),(.101,-.275,.846),(.101,-.274,.899)],.0045,'86a2a5')
  for side in [-1,1]:
   seam('bib edge topstitch',[(side*.201,-.234,.976),(side*.211,-.239,.886),(side*.199,-.249,.79),(side*.151,-.252,.72)],.0045,'7795a1')
  seam('denim fly',[(0,-.209,.55),(.025,-.226,.61),(.023,-.238,.69)],.007,'42677f')
  seam('waist seam',[(-.267,-.14,.722),(-.165,-.22,.719),(0,-.24,.717),(.165,-.22,.719),(.267,-.14,.722)],.009,'385d71')
  for side in [-1,1]:
   sweep('soft denim suspender',[(side*.168,-.224,.985,.044,.021),(side*.163,-.194,1.087,.042,.023),(side*.158,-.11,1.176,.043,.020),(side*.167,.020,1.205,.044,.021),(side*.202,.16,1.097,.044,.021)],main,n=22)
   rounded('brass suspender buckle',side*.164,-.224,1.044,.082,.061,.015,.013,'a98a5c',curve=.001)
   rounded('buckle inset',side*.164,-.241,1.044,.049,.035,.008,.007,'4d7081',curve=.001)
   ell('bib brass button',side*.168,-.252,.963,.022,.014,.022,'d9b16a',n=16)
   sweep('rear denim suspender',[(side*.167,.021,1.205,.043,.021),(side*.187,.145,1.108,.041,.023),(side*.189,.194,.96,.041,.021),(side*.156,.224,.80,.043,.021),(side*.128,.23,.727,.04,.020)],main,n=18)
   seam('denim rear pocket seam',[(side*.203,.199,.649),(side*.19,.219,.57),(side*.13,.226,.535),(side*.069,.219,.57),(side*.058,.22,.647)],.005,'7493a0')
  seam('rear denim waistband',[(-.265,.115,.722),(-.17,.194,.723),(0,.225,.72),(.17,.194,.723),(.265,.115,.722)],.007,'466d82')
 elif theme=='star':
  coat('long ochre coat',p,main)
  rounded('dark belt',0,-.211,.574,.252,.062,.026,.012,'443b2e',curve=.018)
  rounded('silver buckle',0,-.239,.574,.102,.06,.018,.012,'b7aca0',curve=.001)
  rounded('dark buckle inset',0,-.259,.574,.066,.030,.008,.006,'43382b',curve=.001)
  for side in [-1,1]:
   rounded('coat pocket',side*.216,-.214,.617,.164,.173,.037,.037,'e4a02d',curve=.018,angle=side*-.10)
   rounded('coat pocket flap',side*.215,-.267,.681,.166,.071,.021,.022,'e9b23b',curve=.006,angle=side*-.1)
   ell('coat pocket button',side*.214,-.294,.679,.02,.014,.02,'e8b754',n=16)
   seam('coat pocket topstitch',[(side*.216-.063,-.252,.661),(side*.216-.07,-.262,.576),(side*.216,-.265,.538),(side*.216+.07,-.262,.576),(side*.216+.063,-.252,.661)],.005,'b97b2a')
  for z in [.795,.87,.943]:ell('coat brass buttons',.15,-.246,z,.018,.012,.018,'d7a448',n=16)
  rounded('diamond pin',.175,-.231,1.023,.072,.072,.014,.009,'cdac62',curve=.001,angle=pi/4)
  rounded('diamond inset',.175,-.246,1.023,.041,.041,.008,.004,'f4d17c',curve=.001,angle=pi/4)
 elif theme=='forest':
  # Curved leather apron, down to upper thigh, with real placket and pockets.
  rounded('leather apron',0,-.193,.728,.55,.64,.075,.075,'875535',curve=.048)
  rounded('apron chest',0,-.25,.931,.33,.23,.027,.041,'97633c',curve=.027)
  for side in [-1,1]:
   sweep('apron shoulder strap',[(side*.151,-.24,.989,.035,.02),(side*.16,-.196,1.086,.035,.021),(side*.155,-.10,1.179,.039,.020),(side*.18,.04,1.174,.035,.020),(side*.203,.128,1.058,.028,.02)],'a47747',n=22)
   ell('apron fastener',side*.156,-.279,.992,.032,.014,.031,'c59561',n=20)
   rounded('apron tool pouch',side*.132,-.282,.613,.23,.235,.043,.043,'9a673e',curve=.013)
   for j in range(4):rounded('apron stitch',side*.132-.072+j*.047,-.347,.716,.024,.009,.007,.003,'d5aa70',curve=0)
  for side in [-1,1]:
   seam('apron bound side edge',[(side*.238,-.245,.97),(side*.26,-.25,.80),(side*.26,-.25,.63),(side*.23,-.253,.457)],.006,'bd8d56')
   seam('apron pouch seam',[(side*.132-.093,-.318,.692),(side*.132-.10,-.322,.57),(side*.132-.065,-.33,.518),(side*.132+.065,-.33,.518),(side*.132+.10,-.322,.57),(side*.132+.093,-.318,.692)],.005,'c29762')
  for j in range(9):rounded('bottom running stitch',-.204+j*.051,-.274+.032*((-.204+j*.051)/.22)**2,.454,.025,.010,.007,.003,'d6a76b',curve=0)
  # Stylized tools seated inside pouches.
  sweep('spade shaft',[(-.146,-.31,.74,.017,.015),(-.15,-.316,.812,.018,.016),(-.16,-.321,.883,.018,.015)],'b0a48b',n=14)
  sweep('spade blade',[(-.16,-.326,.82,.050,.014),(-.16,-.326,.88,.048,.014),(-.16,-.32,.952,.008,.006)],'aba892',n=20)
  for side in [-1,1]:sweep('garden tongs',[(.025,-.315,.715,.013,.013),(.04+side*.03,-.316,.839,.015,.012),(.053+side*.026,-.312,.93,.012,.011)],'ada99b',n=12)
  sweep('leaf handle',[(.16,-.309,.725,.014,.011),(.175,-.314,.80,.014,.011),(.195,-.316,.865,.015,.013)],'baa174',n=14)
  sweep('leaf',[(.185,-.322,.825,.008,.006),(.22,-.335,.878,.036,.016),(.255,-.326,.93,.004,.006)],'769651',n=16)
 elif theme in ['fin','amber']:
  coat('varsity jacket shaped shell',p,main,short=True,front_panel='e9d2ac' if theme=='fin' else None)
  for side in [-1,1]:
   # Tapered and recessed pocket welt; trim follows the diagonal opening.
   sweep('jacket angled welt pocket',[(side*.176,-.244,.725,.009,.010),(side*.211,-.235,.696,.017,.013),(side*.245,-.218,.662,.015,.010)],p['trim'],n=12,steps=4)
   # Structured shaping at waistband and collar, no floating rectangular hem.
   sweep('varsity collar',[(side*.084,-.175,1.044,.016,.02),(side*.148,-.176,1.105,.048,.029),(side*.215,-.109,1.177,.065,.036),(side*.228,.035,1.185,.054,.031),(side*.15,.13,1.16,.023,.016)],'3c423e' if theme=='fin' else 'c2812e',n=22)
  loft('knitted jacket hem',[(.545,.289,.228,.008,0),(.56,.344,.26,.01,0),(.585,.373,.281,.01,0),(.609,.376,.279,.01,0),(.626,.365,.27,.01,0)],main,n=34,steps=2,arc=(.38,2*pi-.38),bandcolors=[(.566,.585,trim)])
  for z in [.64,.79,.94]:ell('jacket snap',0,-.217,z,.020,.012,.020,trim,n=16)
  if theme=='fin':
   for side in [-1,1]:tube('sewn triangular logo',[(.17+side*.064,-.231,.862),(.17,-.24,.974)],.016,main,n=10)
   tube('logo line',[(.103,-.239,.844),(.235,-.228,.844)],.012,main,n=10)
  else:
   ell('paw large pad',.208,-.234,.932,.043,.012,.035,trim,n=20)
   for x,z in [(.161,.984),(.193,1.009),(.231,1.006),(.252,.974)]:ell('paw toe',x,-.232,z,.018,.010,.023,trim,n=16)
 elif theme=='rabbit':
  loft('hoodie ribbed waistband',[(.533,.282,.215,.006,0),(.555,.324,.239,.008,0),(.607,.325,.234,.010,0),(.626,.309,.226,.009,0)],trim,n=40)
  # Soft kangaroo pocket: shaped hem and diagonal hand openings with piping.
  grid=[]
  for z,w,depth in [(.616,.20,.205),(.64,.225,.251),(.71,.20,.277),(.80,.125,.266),(.82,.107,.239)]:
   grid.append([(w*(2*j/20-1),-depth+.035*(2*j/20-1)**2,z) for j in range(21)])
  surface('kangaroo pocket fitted fabric',grid,'9d7cb0',close=False,cap=False)
  for side in [-1,1]:
   seam('hoodie pocket diagonal bound opening',[(side*.11,-.242,.817),(side*.151,-.256,.774),(side*.2,-.246,.709),(side*.224,-.216,.64)],.011,'b294c0')
  seam('kangaroo pocket topstitch',[(-.204,-.233,.637),(-.12,-.257,.63),(0,-.264,.63),(.12,-.257,.63),(.204,-.233,.637)],.005,'76588d')
  for side in [-1,1]:
   tube('hoodie drawstring',[(side*.062,-.215,1.16),(side*.078,-.236,1.096),(side*.067,-.244,.986)],.019,trim,n=14)
   rounded('drawstring end',side*.068,-.249,.96,.042,.085,.024,.018,trim,curve=0)
 elif outfit=='coat':
  coat('standard tailored coat',p,main,'primary')
  for side in [-1,1]:
   rounded('coat bellows pocket',side*.224,-.232,.625,.157,.171,.032,.032,main,'primary',curve=.015,angle=-side*.07)
   rounded('stitched pocket flap',side*.224,-.271,.689,.16,.064,.017,.018,'cc7563','primary',curve=.009,angle=-side*.07)
   ell('brass flap clasp',side*.224,-.29,.686,.015,.009,.016,'e3bb73',n=14)
   seam('coat pocket bound edge',[(side*.224-.058,-.283,.672),(side*.224-.065,-.273,.571),(side*.224,-.267,.55),(side*.224+.065,-.273,.571),(side*.224+.058,-.283,.672)],.0045,'9f7660')
  for z in [.767,.858,.947]:ell('coat antique brass fastener',.135,-.253,z,.018,.013,.018,'d1aa70',n=16)
  seam('coat rear center tailoring',[(0,.254,.405),(0,.27,.622),(.009,.267,.82),(.009,.231,1.02),(0,.18,1.15)],.007,'a16b55')
  rounded('inner shirt belt',0,-.227,.59,.21,.046,.016,.012,'544534',curve=.015)
  rounded('belt buckle',0,-.246,.59,.067,.043,.012,.009,'bb9d67',curve=.002)
 elif outfit=='cape':
  # Flared cloth shell, with continuous raised edging and a curved draped
  # collar; the front under-tunic remains a distinct material.
  loft('back cape',[(.43,.353,.276,.025,0),(.47,.401,.295,.025,0),(.78,.348,.271,.022,0),(1.06,.315,.238,.008,0),(1.17,.226,.173,.002,0)],main,'primary',n=44,steps=4,arc=(.68,2*pi-.68),drape=.025)
  for side in [-1,1]:
   sweep('bound cape leading edge',[(side*.226,-.21,.46,.024,.018),(side*.243,-.218,.57,.027,.018),(side*.216,-.217,.78,.024,.016),(side*.197,-.178,1.01,.022,.017),(side*.147,-.141,1.15,.030,.021)],'d49379','primary',n=15,steps=4)
   sweep('draped shoulder mantle',[(side*.065,-.166,1.09,.025,.020),(side*.195,-.144,1.13,.064,.035),(side*.269,-.045,1.17,.067,.033),(side*.224,.10,1.17,.054,.032),(side*.136,.16,1.13,.028,.021)],main,'primary',n=22)
  ell('cape clasp',0,-.196,1.084,.063,.027,.056,'c9a468',n=24)
  rounded('cape clasp inset',0,-.227,1.084,.055,.055,.01,.015,'574334',curve=.005,angle=pi/4)
  rounded('tunic leather belt',0,-.229,.68,.37,.067,.023,.016,'6b4c37',curve=.041)
  rounded('tunic belt clasp',0,-.258,.68,.085,.057,.017,.01,'d9b475',curve=.002)
 elif outfit=='explorer':
  # Fitted travel jacket and real continuous leather shoulder strap.
  coat('travel jacket',p,main,'primary',short=True)
  for side in [-1,1]:
   rounded('travel patch pocket',side*.223,-.226,.70,.142,.129,.023,.026,main,'primary',curve=.012)
   rounded('pocket flap',side*.223,-.256,.748,.143,.045,.014,.012,'ca7c63','primary',curve=.007)
  sweep('continuous leather shoulder strap',[(-.195,-.12,1.17,.047,.023),(-.148,-.223,1.047,.045,.023),(-.048,-.273,.914,.044,.021),(.082,-.28,.78,.043,.021),(.209,-.237,.651,.043,.021)],'825339',n=18,steps=4)
  sweep('back travel strap',[(-.195,.105,1.18,.045,.023),(-.108,.224,1.035,.045,.021),(.047,.267,.863,.044,.023),(.181,.221,.704,.041,.021)],'825339',n=16)
  rounded('strap brass buckle',-.10,-.261,.974,.105,.075,.018,.012,'c6a16b',curve=.002,angle=-.67)
  rounded('strap buckle inset',-.10,-.281,.974,.06,.04,.008,.007,'906139',curve=.002,angle=-.67)
  rounded('satchel molded leather',.219,-.23,.624,.243,.244,.067,.048,'9e7049',curve=.022,angle=-.06)
  rounded('satchel flap',.219,-.291,.719,.237,.104,.027,.026,'bf9060',curve=.012,angle=-.06)
  seam('satchel stitched edge',[(.112,-.30,.69),(.112,-.308,.57),(.17,-.315,.528),(.26,-.315,.528),(.323,-.308,.57),(.323,-.3,.69)],.0045,'d7b27c')
  ell('satchel clasp',.219,-.328,.691,.021,.011,.021,'dac298',n=16)
 else:
  # Tailored vest forms one garment from chest to waist, with an open
  # V neckline instead of the two former rectangular chest slabs.
  coat('fitted vest shell',p,main,'primary',short=True)
  for side in [-1,1]:
   sweep('vest neckline piping',[(side*.079,-.209,.815,.012,.014),(side*.119,-.22,.966,.018,.016),(side*.212,-.157,1.15,.026,.021)],'d18a76','primary',n=12)
   sweep('vest bound welt pocket',[(side*.161,-.235,.69,.012,.012),(side*.211,-.231,.677,.016,.013),(side*.254,-.218,.665,.01,.01)],'d18a76','primary',n=12)
  for z in [.67,.78,.89]:ell('vest button',.085,-.257,z,.019,.012,.019,'dfbc80',n=16)
  rounded('vest rear adjuster',0,.254,.66,.21,.05,.016,.010,'9e694f','primary',curve=.008)
 for side in [-1,1]:sleeve(p,theme,side,outfit)
def pose_hand(style):
 skin='f3c49d'
 loft('pose palm',[(0,.047,.043,0,0),(.027,.069,.047,0,0),(.097,.095,.052,0,0),(.145,.082,.047,0,0),(.161,.05,.035,0,0)],skin,'skin',n=28,steps=3)
 for j in range(4):
  x=-.063+j*.042;length=.107 if style=='open' else .044
  if style=='middle' and j==1:length=.205
  if j in [0,3] and style=='open':length-=.021
  if style=='middle' and j!=1:
   sweep('curled finger',[(x,0,.131,.027,.029),(x,-.026,.158,.026,.027),(x,-.057,.144,.021,.024),(x,-.062,.116,.016,.014)],skin,'skin',n=16,steps=3)
  else:
   sweep('extended finger',[(x,0,.137,.025,.026),(x,0,.18,.024,.024),(x,.005,.137+length-.018,.021,.021),(x,.009,.137+length,.004,.005)],skin,'skin',n=18,steps=3)
 sweep('hand thumb',[(-.055,-.004,.066,.029,.031),(-.102,-.014,.105,.028,.026),(-.116,-.023,.146 if style=='open' else .115,.022,.023),(-.112,-.025,.16 if style=='open' else .118,.008,.009)],skin,'skin',n=18)
def new_collection(name):
 global COLL,OBJECTS
 COLL=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(COLL);OBJECTS=[];return COLL
def add_volume(objects):
 # Independent front-to-back shaping, including the clothes and hats so that
 # seams, eyes and hair stay attached. The existing height/width and poses
 # are unchanged. This is applied to the editable sculpt before export.
 for ob in objects:
  for v in ob.data.vertices:
   v.co.y*=1.16
  ob.data.update()
def build(theme,p=None,outfit=None,hat=None,only_hat=False):
 p=p or THEMES[theme]
 if only_hat:hats(p,theme,hat);add_volume(OBJECTS);return
 body(p,theme,outfit);head(p,theme)
 if theme in ['forest','rabbit']:hood(p,theme=='rabbit')
 hair(p,theme)
 hats(p,theme,hat)
 add_volume(OBJECTS)
def plinth():
 loft('stone miniature pedestal',[(-.16,.62,.53,0,0),(-.13,.68,.58,0,0),(-.035,.68,.58,0,0),(0,.64,.55,0,0)],'9a8268',n=64)
def evaluated_objects(objects):
 deps=bpy.context.evaluated_depsgraph_get();out=[]
 for ob in objects:
  if ob.type!='MESH':continue
  ev=ob.evaluated_get(deps);me=ev.to_mesh();me.calc_loop_triangles();out.append((ob,ev,me))
 return out
def save_pack(name,objects):
 # Indexed per-corner mesh. 16-bit positions, signed normalized normals,
 # RGB8 diffuse and a recolour tag. AO is stored separately as a scalar.
 evals=evaluated_objects(objects);vv=[];ff=[]
 for ob,ev,me in evals:
  off=len(vv);vv.extend([ev.matrix_world@v.co for v in me.vertices])
  ff.extend(tuple(off+i for i in t.vertices) for t in me.loop_triangles)
 bvh=BVHTree.FromPolygons(vv,ff,all_triangles=True)
 # 8 stable hemisphere directions give baked soft contact shading. No
 # external images or online textures are used.
 def ambient(pos,n):
  axis=Vector((0,0,1)) if abs(n.z)<.85 else Vector((0,1,0));u=n.cross(axis).normalized();v=n.cross(u).normalized()
  origin=pos+n*.006;oc=0.
  for k in range(8):
   a=k*2*pi/8+0.37;z=.42 if k%2 else .78;l=math.sqrt(1-z*z);d=(u*(cos(a)*l)+v*(sin(a)*l)+n*z).normalized()
   hit,_,_,dist=bvh.ray_cast(origin,d,.18)
   if hit is not None:oc+=1-max(0.,dist/.18)
  return max(.63,1-.38*oc/8)
 # Reuse same vertices and AO for both preview and mobile LOD.
 groups=collections.defaultdict(lambda:{'v':bytearray(),'i':[],'seen':{}})
 tags={'fixed':0,'primary':1,'skin':2}
 for ob,ev,me in evals:
  group=ob['group'];g=groups[group];seen=g['seen'];mats=me.materials;normmat=ev.matrix_world.to_3x3().inverted_safe().transposed()
  ao={}
  for tri in me.loop_triangles:
   poly=me.polygons[tri.polygon_index];m=mats[poly.material_index] if len(mats)>poly.material_index else mat('bca88d')
   color=[round(v*255) for v in rgb(m.get('srgb','bca88d'))];tag=tags.get(m.get('tag','fixed'),0)
   for li,vi in zip(tri.loops,tri.vertices):
    v=me.vertices[vi];pos=ev.matrix_world@v.co
    normal=(normmat@me.corner_normals[li].vector).normalized()
    key=tuple(round(q*10000) for q in (*pos,*normal))+(tuple(color),tag)
    if key not in seen:
     if vi not in ao:ao[vi]=ambient(pos,normal)
     # x/y/z in game space, y = Blender z, +z = Blender -y.
     # quantization 1/10000 units, no visible loss at wardrobe zoom.
     x,y,z=pos;nx,ny,nz=normal
     seen[key]=len(g['v'])//13
     g['v'].extend(struct.pack('<hhhbbbBBBB',round(x*10000),round(z*10000),round(-y*10000),round(nx*127),round(nz*127),round(-ny*127),*color,tag|(round(ao[vi]*63)<<2)))
    g['i'].append(seen[key])
 for ob,ev,me in evals:ev.to_mesh_clear()
 result={}
 for k,g in groups.items():
  count=len(g['v'])//13
  if count>=65535:raise RuntimeError('group exceeds 16 bit mesh '+name+k)
  result[k]={'v':base64.b64encode(g['v']).decode(),'i':base64.b64encode(struct.pack('<'+'H'*len(g['i']),*g['i'])).decode(),'count':count}
 print('PACK',name, sum(len(g['i'])//3 for g in groups.values()),flush=True)
 return result
def decimate(objects,budget):
 # Separate imported model LOD, not a different drawn placeholder. Preserve
 # small details, decimate broad surfaces; no topology crosses rig groups.
 deps=bpy.context.evaluated_depsgraph_get()
 for ob in objects:
  ev=ob.evaluated_get(deps);me=ev.to_mesh();me.calc_loop_triangles();tris=len(me.loop_triangles);ev.to_mesh_clear()
  if tris<110:continue
  d=ob.modifiers.new('Game LOD decimation','DECIMATE');d.ratio=max(.18,min(.9,budget*(1.28 if tris<400 else 1.0)));d.use_collapse_triangulate=True
def render_one(coll,path,theme):
 # Render the same created scene with soft studio lighting and PBR clay
 # materials for studio inspection; actual game-render verification is separate.
 scene=bpy.context.scene
 for ob in list(scene.objects):ob.hide_render=ob.name not in {x.name for x in coll.objects}
 def light(name,loc,power,size,color):
  a=bpy.data.lights.new(name,'AREA');a.energy=power;a.shape='DISK';a.size=size;a.color=color;o=bpy.data.objects.new(name,a);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,1.16))-o.location).to_track_quat('-Z','Y').to_euler();return o
 lights=[light('soft key',(-3,-4,5),520,4,(1,.87,.74)),light('soft fill',(3,-3,2.9),175,4,(.78,.87,1)),light('rim',(1.8,3,4),260,3,(1,.86,.67))]
 camera=bpy.data.cameras.new('studio camera');c=bpy.data.objects.new('studio camera',camera);scene.collection.objects.link(c);c.location=(1.15,-6.5,3.15);c.rotation_euler=(Vector((0,0,1.16))-c.location).to_track_quat('-Z','Y').to_euler();camera.type='ORTHO';camera.ortho_scale=2.85;scene.camera=c
 scene.render.engine='CYCLES';scene.cycles.samples=64;scene.cycles.use_denoising=False;scene.render.resolution_x=560;scene.render.resolution_y=640;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.filepath=path
 scene.world.color=(.055,.074,.050);scene.view_settings.view_transform='AgX';scene.render.film_transparent=False
 bpy.ops.render.render(write_still=True)
 for ob in lights+[c]:bpy.data.objects.remove(ob,do_unlink=True)
 for ob in scene.objects:ob.hide_render=False
def main():
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [];mode=args[0] if args else 'all'
 if mode=='preview':
  theme=args[1] if len(args)>1 else 'sky';c=new_collection(theme);build(theme);plinth()
  bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP,theme+'-sculpt.blend'));render_one(c,os.path.join(TMP,theme+'-studio.png'),theme);return
 if mode=='previews':
  for theme in list(THEMES.keys())[:-1]:
   c=new_collection(theme);build(theme);plinth();render_one(c,os.path.join(TMP,theme+'-studio.png'),theme)
   for ob in list(c.objects):bpy.data.objects.remove(ob,do_unlink=True)
   bpy.data.collections.remove(c)
  return
 names=list(THEMES.keys())[:-1] if mode=='all' else ['sky'] if mode=='refresh' else [mode];pack={}
 for theme in names:
  c=new_collection(theme);build(theme);objs=list(OBJECTS)
  # Blender source retains the sculpt meshes before LOD modifiers.
  decimate(objs,.385);hi=save_pack(theme+' high',objs)
  for ob in objs:
   d=ob.modifiers.get('Game LOD decimation')
   if d:d.ratio*=.24
  lo=save_pack(theme+' mobile',objs)
  for ob in objs:
   d=ob.modifiers.get('Game LOD decimation')
   if d:ob.modifiers.remove(d)
  pack[theme]={'hi':hi,'lo':lo};c.hide_render=True
 if mode in ('all','refresh'):
  for outfit in ['vest','coat','cape','explorer']:
   c=new_collection('standard '+outfit);build('basic',outfit=outfit,hat='none');objs=list(OBJECTS)
   decimate(objs,.35);hi=save_pack('basic '+outfit+' high',objs)
   for ob in objs:
    d=ob.modifiers.get('Game LOD decimation')
    if d:d.ratio*=.26
   lo=save_pack('basic '+outfit+' mobile',objs)
   for ob in objs:
    d=ob.modifiers.get('Game LOD decimation')
    if d:ob.modifiers.remove(d)
   pack['basic_'+outfit]={'hi':hi,'lo':lo};c.hide_render=True
  for hat in ['cap','brim','point','top']:
   c=new_collection('standard hat '+hat);build('basic',hat=hat,only_hat=True);objs=list(OBJECTS)
   decimate(objs,.58);hi=save_pack(hat+' high',objs)
   for ob in objs:
    d=ob.modifiers.get('Game LOD decimation')
    if d:d.ratio*=.5
   lo=save_pack(hat+' mobile',objs)
   for ob in objs:
    d=ob.modifiers.get('Game LOD decimation')
    if d:ob.modifiers.remove(d)
   pack['hat_'+hat]={'hi':hi,'lo':lo};c.hide_render=True
 if mode=='all':
  for style in ['open','middle']:
   c=new_collection('pose hand '+style);pose_hand(style);objs=list(OBJECTS)
   decimate(objs,.4);lo=save_pack('gesture '+style,objs);pack['pose_'+style]={'hi':lo,'lo':lo};c.hide_render=True
 # First-load bundle is exclusively low LOD. High-detail wardrobe assets are
 # fetched on demand as compressed JSON (served by our existing Node server).
 low={}
 if mode=='refresh':
  prior=gzip.decompress(open(os.path.join(OUT,'low.js.gz'),'rb').read()).decode().strip()
  low=json.loads(prior[len('window.MafiaModelData='):-1])
 low.update({name:value['lo'] for name,value in pack.items()})
 def zipped(path,data):
  with open(path,'wb') as f:f.write(gzip.compress(data.encode('utf-8'),compresslevel=9,mtime=0))
 zipped(os.path.join(OUT,'low.js.gz'),'window.MafiaModelData='+json.dumps(low,separators=(',',':'))+';\n')
 for name,value in pack.items():
  if not name.startswith('pose_'):zipped(os.path.join(OUT,name+'.json.gz'),json.dumps(value['hi'],separators=(',',':')))
 bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP,'sculpted-avatars.blend'))
 print('COMPLETE',list(pack),flush=True)
if __name__=='__main__':main()
