// Keep the lens on the infield side of the selected slot. During a
// spin the chassis can rotate independently of the observer.
export function filmLens(camera,course,track,index,scale,{body,distance,exercise=false},angle){
 const {x,y,z}=body,h=y+.012*scale;
 const size=Math.max(.78,scale)*Math.max(1,1.35/camera.aspect);
 // Leave room for the practice controls below the car, with a wider
 // view of the bend. The very same camera also serves close-up replays.
 camera.fov=exercise?54:angle===1?41:35;
 if(exercise)camera.setViewOffset(camera.aspect,1,0,.085,camera.aspect,1);
 else if(camera.view?.enabled)camera.clearViewOffset();
 if(angle===1){
  // Cut away any upper deck in plan view. Neither the road nor the
  // model is hidden by the near plane, even under a crossover.
  const height=(exercise?1.12:.55)*size;
  camera.position.set(x,h+height,z);
  camera.up.set(0,0,-1);
  camera.near=height-.072;
 }else{
  const side=Math.sign(course.mid-index)*track.direction||1;
  const az=track.pose(distance).yaw+side*(angle===2?1.64:2.31);
  const reach=(angle===2?.254:.355)*size;
  const dx=reach*Math.cos(az),dz=reach*Math.sin(az);
  // Inspect the entire sight line for bridge decks. Ease below their
  // fascia before the camera reaches the opening, including in reverse.
  let height=(angle===2?.128:.226)*size;
  for(let i=0;i<course.road.length;i+=5){
   const p=course.road[i];
   if(p.y-y<.115)continue;
   const a=p.x-x,b=p.z-z;
   const t=Math.max(0,Math.min(1,(a*dx+b*dz)/(reach*reach)));
   const edge=Math.hypot(a-t*dx,b-t*dz)-course.halfDeck;
   if(edge<.6)height=Math.min(height,Math.max(.055,p.y-h-.112)+Math.max(0,edge-.09)*.62);
  }
  camera.near=.005;
  camera.position.set(x+dx,h+height,z+dz);
  camera.up.set(0,1,0);
 }
 camera.lookAt(x,h,z);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
