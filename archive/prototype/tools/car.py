# Evaluated by render.py in 'car' mode. Nose points toward +X.
paint=mat((.018,.134,.98) if mode=="blue" else (.94,.008,.003),.25,.18)
for y in [-.36,.36]:
 for x in [-.497,.49]:
  rings=[]
  s=copysign(1,y)
  for off,r in [(-.08,.149),(.06,.149),(.079,.138),(.079,.104),(.083,.1),(.083,.038)]:
   rings.append([(x+r*cos(a),y+off*s,.15+r*sin(a)) for a in np.arange(20)*tau/20])
  for j,m in enumerate([black,black,black,steel,dark]):join(rings[j],rings[j+1],m)
  face(rings[-1],steel)
# GT body sections
prev=None
for x,w,h in [(-.835,.33,.278),(-.74,.405,.327),(-.5,.421,.37),(-.27,.383,.339),(.2,.387,.316),(.49,.414,.353),(.69,.391,.295),(.83,.332,.206),(.87,.285,.134)]:
 q=[(x,i*w,j*h) for i,j in [(-.9,.26),(.9,.26),(1,.57),(.94,.94),(.74,1),(.3,.96),(-.3,.96),(-.74,1),(-.94,.94),(-1,.57)]]
 if prev:join(prev,q,paint)
 else:face(q,paint)
 prev=q
face(q,paint)
box(.73,0,.048,.29,.756,.048,black)
box(-.74,0,.04,.22,.774,.057,black)
prev=None
for x,w,h in [(-.66,.301,.348),(-.273,.274,.556),(-.2,.27,.58),(.095,.255,.564),(.425,.297,.327)]:
 q=[(x,w*i,z) for i,z in [(-1,.31),(-.83,h-.02),(-.7,h),(.7,h),(.83,h-.02),(1,.31)]]
 if prev:join(prev,q,paint if -.27<x<.2 else glass)
 prev=q
for s in [-1,1]:
 box(-.714,.248*s,.27,.044,.143,.04,red)
 box(-.68,.22*s,.32,.036,.027,.198,black)
 box(-.707,.427*s,.486,.19,.02,.1,dark)
 box(.185,.39*s,.373,.092,.13,.062,paint)
 box(.723,.262*s,.283,.165,.118,.032,white,-.34*s)
 box(.69,.269*s,.31,.095,.106,.019,black,-.34*s)
 box(.44,.16*s,.343,.142,.054,.024,black)
 box(-.065,.391*s,.092,.6,.05,.083,black)
 for x,X,z,Z in [(-.27,.091,.561,.57),(.415,.49,.332,.345),(.49,.69,.345,.289),(.69,.831,.289,.199),(-.83,-.663,.28,.348)]:
  if x==-.27:z=.589;Z=.578
  y=s*.063
  face([(x,y-.041,z),(X,y-.041,Z),(X,y+.041,Z),(x,y+.041,z)],white)
box(-.7,0,.5,.16,.856,.034,black)
box(-.695,0,.535,.05,.856,.009,paint)
car=flush()
bev=car.modifiers.new('Edges','BEVEL');bev.width=.008;bev.segments=2
for i in range(64):
 ob=car if i==0 else car.copy()
 if i:sc.collection.objects.link(ob)
 ob.location=((i%8-3.5)*2.6,(3.5-i//8)*2.6/.72-.24,0)
 ob.rotation_euler.z=tau*i/64
cam.data.ortho_scale=2.6*8
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=1536
sc.render.filepath='/tmp/'+mode+'.png'
b.ops.render.render(write_still=True)
