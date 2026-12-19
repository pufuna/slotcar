// Reproduce a grid of same-class impacts independently of rendering.
// node contact-sweep.mjs > contacts.csv
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
import {bendObstacle} from './contact-bend.js';
import {Session} from './simulation.js';
import {template,design} from './layout.js';
import {venues,circuit} from './track.js';
import {Contacts} from './collisions.js';
import {guided} from './motion.js';
import {footprint} from './drive.js';
import {pressTool} from './obj-mould.js';
import {points} from './mould-profile.js';

// Same tool offsets as the examples in the FBX and OBJ template kit.
const fleet=classes.flatMap(({id})=>{
 const adjustments=id==='f132'?{front:1.6,sides:1.4,middle:-.8,back:1.4}:{front:3.4,middle:1.4,sides:3.8,back:1.6};
 const body=pressTool(id,new Float64Array(points),adjustments);
 return frameList(id).map(([frame],i)=>tunedProfile(id,null,{frame,wing:i%2?'low':'high'},body));
});
// --club uses 30 slots on five custom tracks, including both ends
// of the allowed spacing range and both crossing directions.
const catalog=process.argv.includes('--club')?[104,108,110,120,130].map((spacing,i)=>{
 const course=design({...template([3,0,1,1,3][i],4+i,spacing),reverse:!!(i%2)});
 venues.push(course);return course;
}):venues;
const tracks=catalog.map(v=>circuit(v.id));
const position=s=>s.loose??guided(s.track.pose(s.s),s.slide,s.car,s.drift,s.track,s.s,s.overload);

// Check residual overlap on the deck after resolution, excluding the lift
// by the marshal, independently of the continuous impact detector.
function penetration(a,b){
 const p=position(a),q=position(b);
 if(Math.abs(p.y-q.y)>.03||[a,b].some(s=>s.loose?.rest&&s.out<s.loose.rest.duration))return 0;
 const [l,w]=footprint[a.car.id];
 const r=(body,angle)=>l*Math.abs(Math.cos(body.yaw-angle))+w*Math.abs(Math.sin(body.yaw-angle));
 return Math.min(...[p.yaw,q.yaw,p.yaw+Math.PI/2,q.yaw+Math.PI/2].map(angle=>
  r(p,angle)+r(q,angle)-Math.abs((q.x-p.x)*Math.cos(angle)+(q.z-p.z)*Math.sin(angle))));
}
const towardsRail=process.argv.includes('--rail');
function trial(course,lane,car,angle,offset,speed){
 const a=new Session(lane,car,course),b=new Session(lane===course.lanes-1?lane-1:lane+1,car,course);
 a.s=b.s=0;a.v=speed;b.deslot();b.tick(0);
 const frame=position(a),[l,w]=footprint[car.id],d=.22*car.scale,c=Math.cos(frame.yaw),s=Math.sin(frame.yaw);
 // Zero centres the wreck on the slot. Otherwise its closest edge sits
 // at a fraction of the incoming car's half-width from the centreline.
 const radius=Math.abs(l*Math.sin(angle))+Math.abs(w*Math.cos(angle));
 const edge=offset?radius+offset*w:0;
 // Outward approaches start with both bodies inside the barriers.
 // A rotated shell can touch the wall even before the initial hit.
 const space=course.rail-Math.abs(lane-course.mid)*course.pitch-radius;
 const z=(towardsRail?-Math.min(space,edge):edge)*(lane<=course.mid?1:-1)*a.track.direction;
 Object.assign(b.loose,{x:frame.x+d*c-z*s,z:frame.z+d*s+z*c,yaw:frame.yaw-angle,y:frame.y});
 const queue=new Contacts(),pair=[a,b];
 let depth=0;
 for(let i=0;i<90;i++){
  a.tick(.22);b.tick(0);queue.resolve(pair);
  depth=Math.max(depth,penetration(a,b));
 }
 return {hit:a.impacts>0,off:a.offs>0,passed:a.s>.24,depth};
}
if(process.argv.includes('--bends')){
 console.log('yaw_rad,turn_sign,entry_m_s,trials,hits,deslots,max_overlap_mm');
 for(const angle of [0,.45,Math.PI/2])for(const speed of [1,3,7])for(const sign of [-1,1]){
  let total=0,off=0,hits=0,depth=0;
  for(const course of tracks)for(const car of fleet)for(let lane=0;lane<course.lanes;lane++){
   const pair=bendObstacle(course,lane,car,sign,angle,speed);
   const queue=new Contacts(),[a,b]=pair;
   for(let i=0;i<80;i++){
    a.tick(.2);b.tick(0);queue.resolve(pair);
    depth=Math.max(depth,penetration(a,b));
   }
   total++;if(a.impacts)hits++;if(a.offs)off++;
   assert.ok(a.impacts&&a.offs&&depth<.002,[course.id,car.id,car.setup.frame,lane+1,sign,angle,speed].join(' '));
  }
  console.log([angle.toFixed(5),sign,speed,total,hits,off,(depth*1000).toFixed(4)].join(','));
 }
}else{
 console.log('yaw_rad,edge_offset,entry_m_s,trials,hits,deslots,passed_240mm,max_overlap_mm');
 for(const angle of [0,.45,Math.PI/2])for(const offset of [0,.36,.83])for(const speed of [1,3,7,13,22]){
  let total=0,passed=0,hit=0,off=0,depth=0;
  for(const course of tracks)for(const car of fleet)for(let lane=0;lane<course.lanes;lane++){
   const result=trial(course,lane,car,angle,offset,speed);
   total++;hit+=result.hit;off+=result.off;passed+=result.passed;
   depth=Math.max(depth,result.depth);
   const label=[course.id,car.id,car.setup.frame,lane+1,angle,offset,speed].join(' ');
   assert.ok(result.hit&&result.depth<.002,label);
   if(!offset||speed>=13)assert.ok(result.off,label);
   if(!towardsRail&&offset===.83&&speed<=3)assert.ok(!result.off&&result.passed,label);
  }
  console.log([angle.toFixed(5),offset,speed,total,hit,off,passed,(depth*1000).toFixed(4)].join(','));
 }
}
