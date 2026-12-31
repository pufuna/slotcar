import * as T from 'three';
import {steward,contacts} from './marshal-model.js';
import {assignment,station,animate,floor} from './marshal-pose.js';
import {marshalPosts,nearestPost} from './marshal-posts.js';
import {pilotStation} from './lanes.js';
import {unseated} from './motion.js';
import {playback} from './playback.js';
import {dt} from './simulation.js';

// The pilot can rotate his head but stays at one console for the lap.
// Decide once per post and console, not when a fast car passes behind
// a marshal. Include the outside slots and the spaces between samples.
export function pilotClear(course,p,index){
 const {x,eyeZ:z}=pilotStation(course,index);
 const a=p.x-x,b=p.z-z;
 if(a*a+b*b<1.44)return false;
 const radius=.35+course.length/course.road.length*2;
 for(let i=0;i<course.road.length;i+=4){
  const point=course.road[i];
  const dx=point.x-x,dz=point.z-z;
  const along=a*dx+b*dz;
  if(along<=0)continue;
  const length=dx*dx+dz*dz;
  if(along>=length)continue;
  const extent=radius+course.halfDeck*along/length;
  if((a*dz-b*dx)**2<extent*extent*length)return false;
 }
 return true;
}
const wrap=d=>Math.min(Math.abs(d),1-Math.abs(d));
const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere();
export function showOfficials(mode,level,heat){
 if(mode==='all')return true;
 return !!heat&&(mode==='race'||mode==='auto'&&level>0);
}

// Keep a fixed pool of rigs across changes of venue. Their geometry is
// not part of the static room, the bench, or the model inspection probe.
export function marshalTeam(scene){
 const group=new T.Group();group.visible=false;
 group.name='marshals';scene.add(group);
 const rigs=[];
 let accepted=new WeakSet();
 let layout,posts=[],owner,time;
 function clear(){
  group.visible=false;
  if(owner){
   accepted=new WeakSet();
   for(const p of posts)p.job=null;
  }
  owner=null;
 }
 function map(course){
  layout=course;
  posts=marshalPosts(course).filter(post=>post.open).map((post,i)=>{
   const p=station(post,i);
   p.consoles=[];
   if(!rigs[i]){
    const rig=rigs[i]={...steward(i),...contacts(i)};
    rig.mesh.add(rig.base);group.add(rig.mesh,rig.hand);
   }
   const {mesh}=rigs[i];
   mesh.position.set(p.x,floor,p.z);mesh.rotation.y=p.yaw;
   mesh.scale.setScalar(p.scale);mesh.updateMatrixWorld(true);
   return p;
  });
  rigs.forEach(({mesh,hand},i)=>{mesh.visible=i<posts.length;hand.visible=false});
 }
 function offer(s,t){
  const rest=s.loose?.rest;
  if(!rest||s.finish!=null||accepted.has(rest))return;
  accepted.add(rest);
  const u=s.track.roadUV(s.s);
  let worker,job,score=Infinity;
  for(const p of posts){
   if(p.job)continue;
   const gap=wrap(p.post.u-u)*layout.length;
   // Do not reach across a neighbouring leg of a switchback.
   if(gap>1.34)continue;
   const fit=assignment(p,s);
   if(!fit||fit.reach+gap*.45>=score)continue;
   worker=p;job=fit;score=fit.reach+gap*.45;
  }
  if(worker){
   job.end=t+s.out;
   job.pose=unseated(s.loose,s.car);
   worker.job=job;
  }
 }
 function draw(course,game,heat,watch,mode,camera,fraction){
  const t=heat?.series?heat.tick*dt+3*heat.stops[heat.active].length-(heat.stoppage?.left??0)*dt:
   heat?.tick<0?heat.tick*dt:game.clock;
  if(game!==owner||layout!==course||time>t+dt){
   clear();owner=game;
   if(layout!==course)map(course);
  }
  time=t;
  for(const p of posts){
   const job=p.job;
   if(!job)continue;
   const {s}=job;
   if(!job.cancelled){
    if(s.loose?.rest===job.rest){
     // A cut elsewhere can freeze this particular car mid-pickup.
     job.end=t+s.out;
    }else if(s.out){
     // Another impact sent the car sliding. Retract from the current
     // reach angle instead of snapping the hand to full extension.
     const part=T.MathUtils.clamp((job.end-t-job.rest.duration)/job.approach,0,1);
     job.cancelled=true;job.end=t-.03-.59*part;
    }else job.pose=job.to;
   }
   if(t>=job.end+.76)p.job=null;
  }
  if(heat?.cars){
   for(const s of heat.cars)offer(s,t);
  }else offer(game,t);
  const cut=heat?.stoppage;
  let signalPost,strength=0;
  if(cut){
   const first=cut.involved.values().next().value;
   signalPost=nearestPost(course,first.track.roadUV(first.s));
   const left=cut.left*dt;
   strength=T.MathUtils.smoothstep(3-left,.2,.64)*T.MathUtils.smoothstep(left,.97,1.51);
  }
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  group.visible=true;
  for(const p of posts){
   const {mesh,joints,hand}=rigs[p.i];
   hand.visible=false;
   const {job}=p;
   const pilot=mode==='pilot';
   const visible=mode==='all'||(pilot?(p.consoles[watch.index]??=pilotClear(course,p,watch.index)):
    Math.hypot(p.x-camera.position.x,p.z-camera.position.z)>.68);
   p.signal=p.post===signalPost&&!job?strength:0;
   mesh.visible=visible&&frustum.intersectsSphere(bounds.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld));
   if(!mesh.visible)continue;
   if(job&&!job.cancelled&&job.s.loose?.rest===job.rest){
    job.pose=unseated(playback(job.s,fraction).loose,job.s.car);
   }
   const grip=animate(joints,p,t,job,job?.pose,p.signal);
   if(grip>0&&!job.cancelled){
    const b=job.pose,rest=job.rest;
    const u=T.MathUtils.smoothstep(1-job.s.out/rest.duration,0,1);
    const y=rest.y+(job.to.y-rest.y)*u;
    const slope=rest.pitch+(Math.atan(rest.slot.slope)-rest.pitch)*u;
    hand.position.set(b.x,y+.001,b.z);
    hand.rotation.set(0,-b.yaw,slope,'YXZ');
    hand.material.opacity=grip*(1-.43*Math.sin(u*Math.PI));
    hand.visible=true;
   }
  }
 }
 function release(){
  for(const {mesh} of rigs)mesh.skeleton.dispose();
 }
 return {draw,clear,release,group,get posts(){return posts}};
}
