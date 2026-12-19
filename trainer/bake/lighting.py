"""Generate diffuse illumination textures in SI space with embreex, numpy, scipy, Pillow."""
import json, numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from PIL import Image
from scipy.ndimage import gaussian_filter
import sys
venue=sys.argv[1] if len(sys.argv)>1 else 'ufa'
d=json.load(open('/tmp/slotcar-'+venue+'.json'))
sx,sz=(1,1) if venue=='ufa' else ((d['halfWidth']+1.85)/7.7,(d['halfDepth']+2.25)/4.7)
prefix='' if venue=='ufa' else venue+'-'
sc=rtcore_scene.EmbreeScene()
meshes=[np.array(m['vertices'],dtype='f').reshape(-1,3,3) for m in d['meshes']]
geo=TriangleMesh(sc,np.concatenate(meshes))
road=np.array([[p[k] for k in ['x','y','z','nx','nz']] for p in d['road']])
rng=np.random.default_rng(59)
def bake(name,p,n,N):
 print(name,p.shape,flush=True)
 a=p.reshape(-1,3).astype('f')
 n=np.broadcast_to(n,p.shape).reshape(-1,3).astype('f')
 a+=n*.006
 illum=np.zeros_like(a)
 # Lambertian environment, short-distance ambient occlusion
 for i in range(24):
  dr=rng.normal(size=a.shape).astype('f')
  dr/=np.linalg.norm(dr,axis=1)[:,None]
  dr+=n
  dr/=np.linalg.norm(dr,axis=1)[:,None]
  t=sc.run(a,dr,query='DISTANCE')
  illum+=((1-np.exp(-2*t))[:,None]*[.28,.27,.25])/24
 # The SYuT has end windows. Orsk and Kuznetsk have windows behind the drivers.
 for i in range(N):
  q=np.empty_like(a)
  if venue in ('orsk','kuznetsk') and i%2==0:
   q[:,0]=rng.integers(-3,4,len(a))*2.12+rng.uniform(-.72,.72,len(a))
   q[:,1]=rng.uniform(.24,2.24,len(a))
   q[:,2]=4.33
   color=[1.55,1.84,2.25];axis=2
  elif venue=='ufa' and i%2==0:
   q[:,0]=rng.choice([-7.48,7.48],len(a))
   q[:,1]=rng.uniform(.1,1.42,len(a))
   q[:,2]=rng.choice([-3.1,0,3.1],len(a))+rng.uniform(-.89,.89,len(a))
   color=[1.55,1.84,2.25];axis=0
  else:
   q[:,0]=rng.integers(-3,4,len(a))*2.4+rng.uniform(0,.6,len(a))
   q[:,1]=2.69
   q[:,2]=rng.integers(-2,3,len(a))*1.8+rng.uniform(0,.6,len(a))
   color=[1.22,1.14,1.04] if venue not in ("umelets","anaconda") else [.93,.88,.84];axis=1
  q*=np.array([sx,1,sz],dtype='f')
  dr=q-a
  dist=np.linalg.norm(dr,axis=1)
  dr/=dist[:,None]
  t=sc.run(a,dr,query='DISTANCE')
  light=(np.maximum(0,(dr*n).sum(axis=1))*np.abs(dr[:,axis])*(t>dist)/(dist**2+1.1))
  illum+=light[:,None]*color*40/N
 illum=gaussian_filter(illum.reshape(p.shape),(1.2,1.2,0))
 print(name, np.percentile(illum,[5,50,95]),flush=True)
 Image.fromarray((np.clip(illum/2.5,0,1)*255).astype('uint8')).save('maps/'+prefix+name+'.png')
def grid(w,h,start,u,v):
 return np.array([sx,1,sz])*(np.array(start)+np.linspace(0,1,w)[None,:,None]*np.array(u)+np.linspace(0,1,h)[:,None,None]*np.array(v))
r=road[::2]
P=r[:,:3][:,None,:]+(r[:,[3,1,4]]*[1,0,1])[:,None,:]*np.linspace(-.54,.54,80)[None,:,None]
bake('road',P,[0,1,0],96)
bake('floor',grid(660,480,[-9,-.76,-7],[18,0,0],[0,0,14]),[0,1,0],64)
# The SYuT room is turned, but the table and shader UVs stay in world space.
facing=-1 if venue=='ufa' else 1
bake('back',grid(576,136,[-8,-.76,-4.67*facing],[16,0,0],[0,3.55,0]),[0,0,facing],64)
for s,name in [(-1,'left'),(1,'right')]:
 bake(name,grid(440,136,[s*facing*7.725,-.76,-5.5],[0,0,11],[0,3.55,0]),[-s*facing,0,0],48)
