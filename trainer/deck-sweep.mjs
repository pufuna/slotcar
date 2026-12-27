// node deck-sweep.mjs > sweep.csv
// Count index ranges on real cameras. Geometry only, independent of GPU or FPS.
import {Group,PerspectiveCamera,Vector3} from 'three';
import {hall} from './room.js';
import {drawDeck} from './deck-view.js';
import {venues,circuit,lane} from './track.js';
import {pilotStation} from './lanes.js';
import {follow,mobileView} from './sight.js';
import {prefs} from './settings.js';
import {guided} from './motion.js';
import {tunedProfile} from './setup.js';

const camera=new PerspectiveCamera(35,16/9,.16,50),aim=new Vector3(),target=new Vector3();
const machine=tunedProfile('prod24'),steps=96;
const shadows={enabled:true,autoUpdate:false,needsUpdate:false};
console.log('track,camera,views,omitted_percent,mean_runs,max_runs');
for(const {id} of venues){
 const course=circuit(id),room=new Group();
 hall(room,null,course,null,true);
 // Top, lining and rails share the same longitudinal fraction.
 const top=room.getObjectByName('running-surface');
 for(const mode of ['pilot','zoom','chase','hood']){
  let frames=0,total=0,runs=0,peak=0;
  for(let i=0;i<course.lanes;i++){
   const track=lane(i,course),post=pilotStation(course,i);
   for(let j=0;j<steps;j++){
    const s=track.length*j/steps;
    const body=guided(track.pose(s),0,machine,0,track,s);
    if(mode==='pilot'||mode==='zoom'){
     camera.position.set(post.x,prefs.eyeHeight/100,post.eyeZ);
     camera.near=.16;
     target.set(body.x,body.y+.0401,body.z);
     camera.fov=follow(camera.position,aim,target,track.at(s+.44),35,camera.aspect,mode==='zoom'?1.5:1,0,true);
    }else mobileView(camera,aim,mode,track,s,body,machine.scale,false,prefs);
    camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    drawDeck(room,camera,shadows,()=>{
     const {groups,index}=top.geometry,partial=Array.isArray(top.material);
     const n=partial?groups.length:1;
     const used=partial?groups.reduce((sum,g)=>sum+g.count,0):index.count;
     if(!used||used>index.count||n>4)throw Error([id,i,j,mode,used,n].join(' '));
     frames++;runs+=n;peak=Math.max(peak,n);total+=used/index.count;
    });
   }
  }
  console.log([id,mode,frames,((1-total/frames)*100).toFixed(2),(runs/frames).toFixed(2),peak].join(','));
 }
}
