// node post-sweep.mjs > incidents.csv
// node post-sweep.mjs --view > sight.csv
import assert from 'node:assert/strict';
import {Vector3,Raycaster,DoubleSide} from 'three';
import {circuit,venues,buildCircuit,count,laneNumber,lane} from './track.js';
import {template,design,templates} from './layout.js';
import {pilotStation} from './lanes.js';
import {marshalPosts,nearestPost} from './marshal-posts.js';
import {postSigns} from './post-signs.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {stopZone} from './stop-zones.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';

function sight(course,id=course.id){
 const mesh=postSigns(course,()=>null),ray=new Raycaster(),car=new Vector3();
 mesh.material.side=DoubleSide;
 let obscured=0,total=0,intersections=0;
 for(let i=0;i<course.lanes;i++){
  const tr=lane(i,course),{x,eyeZ}=pilotStation(course,i);
  for(const h of [.78,1.02,1.32]){
   ray.ray.origin.set(x,h,eyeZ);
   for(let j=0;j<count;j++){
    car.set(...tr.at(tr.length*j/count));
    mesh.userData.sightline(ray.ray.origin,car);
    total++;
    ray.ray.direction.copy(car);
    ray.ray.direction.y+=.012;
    ray.ray.direction.sub(ray.ray.origin);
    ray.far=ray.ray.direction.length();
    ray.ray.direction.normalize();
    const hits=ray.intersectObject(mesh,false);
    if(hits.length)intersections++;
    if(hits.some(h=>mesh.geometry.attributes.color.getW(h.face.a)>0))obscured++;
   }
  }
 }
 console.log([id,course.lanes,total,intersections,obscured].join(','));
 assert.equal(obscured,0,id);
}

function drive(course,v,initial){
 // Reference: same curve-placement algorithm without previous incidents.
 const bare={...course,id:'unseen'};
 assert.equal(marshalPosts(course).length,course.lanes);
 for(const [id,car] of classes.entries())for(let i=0;i<course.lanes;i++){
  let seed=initial+100433*i+331*v+71*id;
  const s=new Session(i,tunedProfile(car.id),course);
  const drive=driver(s,0,()=>(seed=seed*16807%2147483647)/2147483647);
  for(let t=0;t<400/dt&&s.laps.length<16;t++){
   const prev=s.offs;
   s.tick(drive(t),.55);
   if(s.offs===prev)continue;
   const pose=s.track.pose(s.s),u=s.track.roadUV(s.s),zone=stopZone(s);
   const post=nearestPost(course,u);
   const distance=p=>Math.hypot(p.x-pose.p[0],p.z-pose.p[2]).toFixed(5);
   console.log([initial,course.id,car.id,laneNumber(i,course),s.laps.length+1,
    ...[u,...pose.p,pose.k].map(n=>n.toFixed(7)),zone,zone?'':post.number,
    zone?'':distance(post),zone?'':distance(nearestPost(bare,u))].join(','));
  }
  assert.equal(s.laps.length,16);
 }
}

const clubs=venues.filter(v=>!v.plan);
if(process.argv.includes('--view')){
 console.log('track,lanes,samples,hits,blocked');
 for(const v of clubs)sight(circuit(v.id));
 for(const i of templates.keys())for(const n of [4,8])sight(buildCircuit(design(template(i,n))),'template-'+(i+1));
}else{
 console.log('seed,track,class,lane,lap,roadUV,x,y,z,curvature,zone,post,distance,geometryOnlyDistance');
 for(const seed of [2591,34029])for(const [i,v] of clubs.entries())drive(circuit(v.id),i,seed);
}
