// A controlled incident at a real post. Capture at exactly the same
// instants on a discrete GPU or a software renderer.
import * as T from 'three';
import {hall} from './room.js';
import {circuit,laneNumber,laneColor} from './track.js';
import {pilotStation} from './lanes.js';
import {makeOptics} from './optics.js';
import {configureScene,profiles} from './graphics.js';
import {detailLevel} from './light.js';
import {buildModel,liveries} from './model.js';
import {unseated,guided} from './motion.js';
import {Session,dt} from './simulation.js';
import {tunedProfile} from './setup.js';
import {marshalTeam} from './marshal-scene.js';
import {marshalPosts} from './marshal-posts.js';
import {raceDetail} from './race-detail.js';

window.capture=async(id,level,wide,movie=false)=>{
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),optics=makeOptics(renderer);
 renderer.shadowMap.enabled=level>0;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.info.autoReset=false;
 scene.background=new T.Color(0xdbe4ef);
 const course=circuit(id),profile=tunedProfile('prod24');
 const pi=({orsk:1,umelets:3,ufa:1,kuznetsk:2,anaconda:2})[id];
 const post=marshalPosts(course)[pi],index=post.nx*course.road[post.i].nx+post.nz*course.road[post.i].nz>0?5:2;
 const s=new Session(index,profile,course);
 const road=s.track;
 s.s=course.distances[index][post.i];if(course.reverse)s.s=road.length-s.s;
 const car=buildModel(profile.id,liveries[2].id,false,profile.tyres,false,profile.setup,
  {number:laneNumber(index,course),color:laneColor(index,course)});
 scene.add(car);
 await new Promise((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve;
  T.DefaultLoadingManager.onError=url=>reject(new Error(url));
  hall(scene,()=>{},course,new T.DataTexture(new Uint8Array(8),8,1,T.RedFormat));
 });
 const team=marshalTeam(scene);
 const quality=profiles[level];
 const w=movie?960:wide?1248:768,h=w*9/16;
 configureScene(scene,quality,renderer);detailLevel.value=level;
 renderer.setDrawingBufferSize(w,h,1);
 renderer.shadowMap.needsUpdate=true;
 const rows=[];
 let heat=null;
 const [x,y,z]=s.track.at(s.s);
 const mark=(out,up,across=0)=>[post.x-post.nx*out-post.nz*across,y+up,post.z-post.nz*out+post.nx*across];
 function view(key,from,to,fov,mode='all'){
  const c=new T.PerspectiveCamera(fov,16/9,.025,60);
  c.layers.enable(1);c.layers.enable(3);
  c.position.set(...from);c.lookAt(...to);c.updateMatrixWorld();
  const b=s.loose?unseated(s.loose,profile):guided(road.pose(s.s),0,profile,0,road,s.s);
  car.position.set(b.x,b.y+.0001,b.z);car.rotation.set(b.roll??0,-b.yaw,b.pitch,'YXZ');
  car.aimPickup(0);car.setLaneLight(course.laneLight,index,road.roadUV(s.s),s.loose);
  const active=raceDetail(car,c,h,level);
  team.draw(course,s,heat,s,mode,c,1);
  const n=team.group.children.filter(o=>o.isSkinnedMesh&&o.visible).length;
  const job=team.posts[pi].job;
  if(movie&&rows.length)renderer.shadowMap.needsUpdate=false;
  renderer.info.reset();optics.draw(scene,c,level,0);
  const {calls,triangles}=renderer.info.render;
  const jpeg=renderer.domElement.toDataURL('image/jpeg',.96);
  const gl=renderer.getContext();
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error(key+' WebGL error');
  rows.push({key,n,calls,triangles,assigned:!!job,jpeg});
  active?.restore();
 }
 const camera=pilotStation(course,s.index);
 function close(key){view(key,mark(1.65,.54,1.48),mark(.25,.382),33)}
 function pilot(key){view(key,[camera.x,1.02,camera.eyeZ],[x,y+.02,z],19,'pilot')}
 if(movie){
  // 240 Hz dynamics, output at 48 fps for a half-speed, 24 fps replay.
  for(let tick=0;tick<600;tick++){
   if(tick===36){s.v=3.1;s.slide=.7;s.deslot()}
   if(tick%5===0)close(String(tick/5).padStart(3,'0'));
   s.tick(0);
  }
  return rows;
 }
 if(wide){
  view('hall',[0,2.31,course.station+2.39],[0,.16,-.46],64);
  close('waiting');pilot('pilot');
  heat={series:{},cars:[s],active:0,tick:0,stops:[[{}]],stoppage:{left:480,involved:new Set([s])}};
  view('stop',mark(2.13,.66,1.20),mark(.14,.519),36);
  heat=null;
 }
 s.v=.53;s.deslot();
 while(!s.loose.rest&&s.out>1)s.tick(0);
 const c=new T.PerspectiveCamera(40,16/9,.01,50);c.updateMatrixWorld();
 team.draw(course,s,null,s,'all',c,1);
 while(s.out>.152)s.tick(0);
 close('pickup');
 if(wide){
  pilot('race');
  view('grip',mark(.91,.24,.68),[s.loose.x,s.loose.y+.086,s.loose.z],27);
  while(s.out)s.tick(0);
  for(let i=0;i<dt**-1;i++)s.tick(0);
  close('back');
 }
 return rows;
};
