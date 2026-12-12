"""Generate orthographic miniature circuits. Run with Blender 4.3 + scipy."""
import bpy as b, sys, random, json, numpy as np
from math import *
from mathutils import Vector
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'assets'
mode=sys.argv[-1]
random.seed(134)
R=random.uniform
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=12
sc.cycles.max_bounces=2
sc.cycles.use_denoising=False
sc.render.resolution_percentage=100
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=.55
sc.world=b.data.worlds.new("Sky")
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.49,.61,.85,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.67
b.ops.object.light_add(type='SUN',location=(-8,6,9))
sun=b.context.object
sun.rotation_euler=Vector((.85,-.54,-1)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=4.2
sun.data.color=(1,.845,.64)
sun.data.angle=.11
b.ops.object.camera_add(location=(0,-sqrt(1-.72**2)*80,57.6),rotation=(acos(.72),0,0))
cam=sc.camera=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=36
mats=[]; verts=[]; faces=[]; ids=[]
def mat(c,metal=0,rough=.6,noise=None):
 m=b.data.materials.new(str(c));m.use_nodes=True;nt=m.node_tree
 p=nt.nodes.get('Principled BSDF');p.inputs[0].default_value=(*c,1)
 p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 if noise:
  for i,s in enumerate(noise):
   a=nt.nodes.new("ShaderNodeTexNoise");a.inputs['Scale'].default_value=s
   t=nt.nodes.new('ShaderNodeTexCoord');nt.links.new(t.outputs['Object'],a.inputs[0])
   n=nt.nodes.new("ShaderNodeValToRGB")
   for k,v in enumerate(n.color_ramp.elements):
    v.position=.25+.5*k
    v.color=(*(x*(.25+1.6*k) for x in c),1)
   nt.links.new(a.outputs[0],n.inputs[0])
   if i==0: first=n
   else:
    mix=nt.nodes.new("ShaderNodeMixRGB");mix.inputs[0].default_value=.53
    nt.links.new(first.outputs[0],mix.inputs[1]);nt.links.new(n.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],p.inputs[0])
    bump=nt.nodes.new("ShaderNodeBump");bump.inputs['Distance'].default_value=.035
    nt.links.new(a.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],p.inputs['Normal'])
 mats.append(m);return len(mats)-1
def face(points,m):
 i=len(verts);verts.extend(points);faces.append(range(i,len(verts)));ids.append(m)
def flush():
 me=b.data.meshes.new("Model");me.from_pydata(verts,[],faces)
 for m in mats:me.materials.append(m)
 me.polygons.foreach_set('material_index',np.array(ids,dtype=np.int32))
 ob=b.data.objects.new("Model",me);sc.collection.objects.link(ob)
 verts.clear();faces.clear();ids.clear()
 return ob
def box(x,y,z,w,d,h,m,a=0):
 u=cos(a);v=sin(a)
 q=[(x+i*u-j*v,y+i*v+j*u,z+k) for k in (0,h) for i,j in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]]
 for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:face([q[i] for i in f],m)
def ring(x,y,z,r,n=10):
 return [(x+cos(i*tau/n)*r,y+sin(i*tau/n)*r,z) for i in range(n)]
def join(a,d,m):
 for i in range(len(a)):face([a[i-1],a[i],d[i],d[i-1]],m)
def pole(x,y,z,r,h,m,n=10):
 a=ring(x,y,z,r,n);d=ring(x,y,z+h,r,n);join(a,d,m);face(d,m)
black=mat((.008,.01,.014));white=mat((.81,.81,.76));red=mat((.68,.016,.009))
steel=mat((.48,.5,.5),.72,.26);dark=mat((.056,.063,.072),.65,.32)
glass=mat((.026,.061,.092),.66,.14)
def label(x,y,z,body,size,m,rot=(0,0,0)):
 b.ops.object.text_add(location=(x,y,z),rotation=rot)
 tx=b.context.object.data;tx.body=body;tx.align_x='CENTER';tx.align_y='CENTER';tx.size=size;tx.shear=.21
 tx.font=b.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
 tx.materials.append(mats[m])
if mode in ('car','blue'):
 exec(open(str(out.parent/'tools/car.py')).read())
 sys.exit()
asphalt=mat((.033,.037,.045),0,.76,(1.6,35))
grass=mat((.068,.13,.025),0,.95,(.75,22))
sand=mat((.45,.36,.25),0,.94,(4,32))
cement=mat((.25,.25,.244),0,.92,(3,37))
rubber=mat((.023,.024,.026))
layouts=[
[(-6,-6.1),(0,-6.1),(6,-6.1),(9,-6),(11.8,-4.8),(13.1,-2),(12.7,.6),(11,3.8),(8.9,5.9),(6.4,6.1),(4.5,4.6),(3.1,1.3),(1.6,-1.15),(-.7,-1.45),(-2.2,.15),(-2.5,3.8),(-4.2,5.95),(-7,6.12),(-10,4.55),(-12.4,1.2),(-13,-1.6),(-12,-4.45),(-9.4,-5.95)],
[(-6,-6.1),(1,-6.1),(7,-6.1),(10,-5.9),(12.5,-4.5),(13,-2.1),(11.6,-.3),(8.2,.1),(6.2,1.25),(6.1,3.9),(4.65,5.95),(2,6.12),(-2,4.45),(-5,4.65),(-8.5,5.85),(-11.1,5.12),(-13,2.4),(-12.75,-.4),(-11,-4),(-9,-5.65)]]
pts=np.array(layouts[int(mode)]+[layouts[int(mode)][0]])
dist=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
curve=CubicSpline(dist,pts,bc_type='periodic')
dense=curve(np.linspace(0,dist[-1],5000))
ds=np.r_[0,np.cumsum(np.linalg.norm(np.diff(dense,axis=0),axis=1))]
N=round(ds[-1]/.081)
path=curve(np.interp(np.arange(N)*ds[-1]/N,ds,np.linspace(0,dist[-1],5000)))
D=np.roll(path,-1,axis=0)-np.roll(path,1,axis=0);D/=np.linalg.norm(D,axis=1)[:,None]
norm=D[:,::-1]*[-1,1]
k=np.sum((np.roll(D,-1,axis=0)-np.roll(D,1,axis=0))*norm,axis=1)/.162
tree=cKDTree(path)
print(N,k.min(),k.max(),flush=True)
(out/(mode+'.js')).write_text('window.paths['+mode+']='+json.dumps((path-.53*norm).round(5).tolist(),separators=(',',':'))+';\n')
box(0,0,-.4,42,38,.3,grass)
def strip(i,u,v,z,m,dz=0):
 face([(*(path[j]+norm[j]*off),z+h) for j,off,h in [(i,u,0),(i+1,u,0),(i+1,v,dz),(i,v,dz)]],m)
for i in range(-1,N-1):
 strip(i,-1.245,1.245,0,asphalt)
 for sign in (-1,1):
  def rail(u,v,z,m,dz=0):strip(i,u*sign,v*sign,z,m,dz)
  rail(1.235,1.32,-.002,black,-.1)
  rail(1.13,1.18,.003,white)
  rail(.426,.634,.003,black)
  for off in (.441,.572):
   rail(off,off+.047,.008,steel)
   rail(off,off+.007,.009,white)
  if k[i]*sign>.125:
   m=white if (i//4)%2 else red
   rail(1.216,1.46,0,m,.054);rail(1.46,1.49,.054,m,-.148)
  if k[i]*sign<-.098:
   rail(1.25,2.36,-.087,sand)
  if k[i]*sign<-.05 or sign<0:
   for j in range(3):rail(2.04,2.11,j*.103-.07,steel,.091);rail(2.11,2.04,j*.103+.021,dark,.012)
   if i%7==0:
    x,y=path[i]+norm[i]*sign*2.14;box(x,y,-.1,.082,.09,.43,dark)
# Start grid
for i in range(18):
 for j in range(3):box(-3.85+.133*j,-7.23+.133*i,.004,.133,.133,.002,white if (i+j)%2 else black)
for i in range(3):
 for y in (-6.63,-5.57):
  x=-4.15-1.85*i+(.35 if y>-6 else 0)
  for dy in (-.442,.442):box(x-.5,y+dy,.012,1,.031,.003,white)
  box(x,y,.012,.042,.88,.003,white)
# pit pavilion
cx=-7.18; cy=-1.24
box(cx,cy,-.097,6.4,4.85,.06,cement)
for j in range(10):box(cx-2.7+.6*j,cy-1.88,-.03,.026,1.05,.01,white)
box(cx,cy,0,5.68,2,1.16,dark)
for j in range(6):
 x=cx-2.35+.94*j
 box(x,cy-1,.04,.86,.06,.65,black)
 for h in range(5):box(x,cy-1.044,.33+h*.067,.79,.07,.058,steel)
 box(x-.46,cy-1.04,0,.058,.17,.72,red)
 label(x,cy-1.09,.71,'0'+str(j+1),.115,white,(pi/2,0,0))
box(cx,cy,.78,5.98,2.45,.075,white)
box(cx,cy,.86,5.77,2.09,.52,glass)
for j in range(19):box(cx-2.84+j*.316,cy-1.049,.859,.025,.02,.51,steel)
box(cx,cy,1.36,6.08,2.45,.12,red)
box(cx,cy,1.48,5.89,2.31,.064,dark)
label(cx,cy,1.55,'SLOT  CAR',.94,white)
for i in (-1,1):
 for j in range(3):box(cx+i*(2+j*.21),cy,1.55,.105,.67,.011,red,-.26)
for x in [-9.8,-9,-8.2,-7.4,-6.6,-5.8,-5]:
 pole(x,cy+1.5,-.1,.025,2.24,steel)
 face([(x,cy+1.5,2.13),(x,cy+1.5,1.76),(x+.6,cy+1.38,1.67),(x+.6,cy+1.38,2.04)],red if x%1 else white)
# trackside billboards
for x,y,a in ([(8,1.83,.07),(8,-3.15,0),(-.2,7.98,0)] if mode=='0' else [(-1,1,-.12),(9,3.38,.2)]):
 box(x,y,.11,3.2,.13,.61,red,a)
 for j in [-1,1]:pole(x+j*1.36*cos(a),y+j*1.36*sin(a),-.1,.033,.54,dark)
 label(x+.075*sin(a),y-.075*cos(a),.412,'SLOT CAR',.47,white,(pi/2,0,a))
# grandstand
if mode=='0':
 blue=mat((.012,.084,.39)); yellow=mat((.98,.49,.01));skin=mat((.53,.237,.105))
 for j in range(6):
  y=-1.52+j*.395
  z=j*.16
  box(7.84,y,-.1,4.35,.4,z+.12,cement)
  for i in range(14):
   x=5.91+i*.293
   box(x,y,z+.03,.254,.26,.115,red if i<5 or i>8 else white)
   if R(0,1)<.27: continue
   pole(x,y,z+.148,.118,.217,random.choice([blue,red,black,white,white,yellow,dark]),7)
   pole(x,y,z+.363,.082,.135,skin,8)
   pole(x,y,z+.458,.092,.064,random.choice([black,red,white,dark]),8)
 for x in [5.66,10.02]:
  pole(x,.54,-.1,.044,1.46,steel)
  pole(x,-1.7,-.1,.044,.46,steel)
for i in range(43):
 x=-6.93+i*.33
 for j in range(2):
  m=red if (i//4)%2 else white
  pole(x,-8.49,-.09+j*.145,.162,.143,m)
  pole(x,-8.49,.195,.087,.003,black)
# forest
trunk=mat((.095,.049,.016))
needles=[mat(c) for c in [(.022,.064,.021),(.039,.109,.029),(.064,.142,.041),(.091,.165,.029),(.034,.079,.033),(.13,.185,.049)]]
def fir(x,y,h):
 pole(x,y,-.1,.05*h,.43*h,trunk,6)
 color=random.randint(0,3)
 for l in range(11):
  z=h*(.12+.077*l);r=h*(.254-.0195*l)
  top=(x,y,z+h*(.24-.008*l))
  pts=[]
  for j in range(32):
   a=j*tau/32+l*2.7
   t=R(.85,1.22) if j%2 else R(.24,.56)
   pts.append((x+cos(a)*r*t,y+sin(a)*r*t,z+r*R(-.25,.25)+r*(1-t)*.63))
  for j in range(32):face([pts[j-1],pts[j],top],needles[color+random.randint(0,1)])

for it in range(1430):
 x=R(-18.5,18.5);y=R(-13,13)
 d,idx=tree.query((x,y))
 if d<2.39 or (-10.75<x<-3.8 and -4<y<2.65) or (-9.85<y<-7 and abs(x)<9.8):continue
 if mode=='0' and (5<x<10.5 and -4<y<2.5 or abs(x)<2 and y>6 and y<9):continue
 if mode=='1' and abs(y-1)<1 and abs(x+1)<2:continue
 h=min(R(1.05,3.6),1.2*(d-1.2))
 if y<0 and d<4:h*=.66
 if y< -8:h*=.77
 fir(x,y,h)

 if len(verts)>320000: flush()
for it in range(22000):
 x=R(-17,17);y=R(-14,14)
 if tree.query((x,y))[0]<2.38 or (-10.6<x<-3.9 and -3.7<y<1.5):continue
 h=R(.028,.079)
 face([(x-.04,y,-.1),(x+.04,y,-.1),(x+.03,y,-.1+h)],random.choice(needles))
flush()
sc.render.resolution_x=2592;sc.render.resolution_y=1440
sc.render.filepath='/tmp/track'+mode+'.png'
b.ops.render.render(write_still=True)
