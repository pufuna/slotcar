// node detail-sweep.mjs > detail.csv
// Compare submitted car geometry for the pilot camera at 1080p. This
// is a deterministic geometry budget, not a measure of frame time.
import {Frustum,Matrix4,PerspectiveCamera,Vector3} from 'three';
import {profiles,pixelScale,releaseContext} from './graphics.js';
import {classes} from './classes.js';
import {circuit,venues,lane,laneNumber,laneColor} from './track.js';
import {pilotStation} from './lanes.js';
import {follow} from './sight.js';
import {guided} from './motion.js';
import {tunedProfile} from './setup.js';
import {buildModel,liveries} from './model.js';
import {raceDetail} from './race-detail.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const camera=new PerspectiveCamera(54,16/9,.025,50),aim=new Vector3(),target=new Vector3();
const frustum=new Frustum(),matrix=new Matrix4(),steps=120,watch=3;
const tracks=venues.map(v=>{
 const course=circuit(v.id);
 return {course,paths:Array.from({length:8},(_,i)=>lane(i,course))};
});
console.log('model,venue,quality,zoom,frames,near,middle,far,meshes,triangles');
for(const {id} of classes){
 const p=tunedProfile(id);
 for(const {course,paths} of tracks){
  const cars=paths.map((_,i)=>buildModel(id,liveries[i].id,false,p.tyres,i!==watch,p.setup,
   {number:laneNumber(i,course),color:laneColor(i,course.id)}));
  const post=pilotStation(course,watch);
  camera.position.set(post.x,1.02,post.eyeZ);
  for(const q of profiles)for(const zoom of [1,1.5,2.1]){
   const h=Math.round(1080*pixelScale(q,1920,1080,1,8192));
   let meshes=0,triangles=0;
   const levels=[0,0,0];
   function count(mesh){
    if(!mesh.isMesh||!mesh.material.visible||mesh.frustumCulled&&!frustum.intersectsObject(mesh))return;
    const g=mesh.geometry;
    meshes++;
    triangles+=Math.min(g.drawRange.count,(g.index??g.attributes.position).count-g.drawRange.start)/3;
   }
   // A compact field, each car at the same fraction of its own lane.
   // Warm up for one lap to remove inherited zoom and quality hysteresis.
   for(let j=0;j<2*steps;j++){
    const u=(j%steps)/steps;
    for(const [i,car] of cars.entries()){
     const path=paths[i],s=u*path.length;
     const body=guided(path.pose(s),0,p,0,path,s,0);
     car.position.set(body.x,body.y+.0001,body.z);
     car.rotation.set(0,-body.yaw,body.pitch,'YXZ');
     car.aimPickup(body.heading,body.grade);
     car.setWheelTravel(s);
    }
    target.copy(cars[watch].position);target.y+=.04;
    const path=paths[watch],ahead=path.at(u*path.length+.33);
    camera.fov=follow(camera.position,aim,target,ahead,54,camera.aspect,zoom,0,true);
    camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const car of cars){
     const state=raceDetail(car,camera,h,q.level);
     if(j>=steps){
      levels[state?.level??0]++;
      car.updateMatrixWorld();car.traverseVisible(count);
     }
     state?.restore();
    }
   }
   console.log([id,course.id,q.id,zoom,steps,...levels,meshes,triangles].join(','));
  }
  for(const car of cars)releaseContext(car);
 }
}
