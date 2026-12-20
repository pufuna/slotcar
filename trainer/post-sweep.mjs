// node post-sweep.mjs > incidents.csv
// node post-sweep.mjs --view > sight.csv
import assert from 'node:assert/strict';
import {Group} from 'three';
import {circuit,venues,buildCircuit,laneNumber} from './track.js';
import {template,design,templates} from './layout.js';
import {hall} from './room.js';
import {marshalPosts,nearestPost} from './marshal-posts.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {stopZone} from './stop-zones.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';

function sight(course,id=course.id){
 const scene=new Group();
 hall(scene,null,course,null,true);
 const stations=scene.children.filter(m=>m.name.startsWith('driver-station-')).length;
 const posts=marshalPosts(course).length;
 const signs=scene.getObjectsByProperty('name','marshal-posts').length;
 console.log([id,course.lanes,posts,signs,stations].join(','));
 assert.equal(signs,0,id);
 assert.equal(posts,course.lanes,id);
 assert.equal(stations,course.lanes,id);
 scene.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose()});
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
 console.log('track,lanes,mapPosts,trackSigns,pilotStations');
 for(const v of clubs)sight(circuit(v.id));
 for(const i of templates.keys())for(const n of [4,8])sight(buildCircuit(design(template(i,n))),'template-'+(i+1));
}else{
 console.log('seed,track,class,lane,lap,roadUV,x,y,z,curvature,zone,post,distance,geometryOnlyDistance');
 for(const seed of [2591,34029])for(const [i,v] of clubs.entries())drive(circuit(v.id),i,seed);
}
