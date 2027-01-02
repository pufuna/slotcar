export const driveAngle=3;
export const filmAngles=['За моделью','Сверху','Сбоку','Привод'];

// The first three views stay oriented to the road during a spin.
// The transmission view travels with the chassis instead.
export function filmLens(camera,course,track,index,scale,{body,distance,exercise=false,braking=false,compact=false,band},angle){
 const {x,y,z}=body,h=y+.012*scale;
 const size=Math.max(.78,scale)*Math.max(1,1.35/camera.aspect);
 // Leave room for the practice controls below the car, with a wider
 // view of the bend. The very same camera also serves close-up replays.
 const rear=angle===driveAngle;
 camera.userData.railCut=0;
 camera.fov=rear?29:exercise?54:angle===1?41:35;
 // Keep the rear edge above the controls even at the 560 px minimum.
 // Widen the shot without backing into the wall or the deck of a bridge.
 if(compact&&!rear)camera.fov+=braking?6:3;
 let framing=braking?(compact?.155:.125):exercise?.085:compact?.075:0;
 if(exercise&&band&&band.bottom>band.top){
  // Keep the focus halfway between the title and the actual controls.
  // Open the field of view for short windows without moving the camera
  // into a bridge or changing the cut used by the transmission view.
  framing=.5-(band.top+band.bottom)/2;
  const widen=Math.max(1,.45/(band.bottom-band.top));
  if(widen>1)camera.fov=360/Math.PI*Math.atan(Math.tan(camera.fov*Math.PI/360)*widen);
 }
 if(framing)camera.setViewOffset(camera.aspect,1,0,framing,camera.aspect,1);
 else if(camera.view?.enabled)camera.clearViewOffset();
 if(rear){
  // Sight through the cut Lexan just above the axle. Follow the pitch
  // on ramps as well as the yaw after guide release. Clip the scenery
  // behind the tail when the car slides up against a barrier.
  const elevation=.093-body.pitch;
  const reach=.22*size;
  const d=reach*Math.cos(elevation);
  camera.position.set(x-d*Math.cos(body.yaw),h+reach*Math.sin(elevation),z-d*Math.sin(body.yaw));
  camera.up.set(0,1,0);
  camera.near=.005;
  camera.userData.railCut=reach-.096*scale;
 }else if(angle===1){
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

// In the paired replay one pixel represents the same distance at either
// end of a bridge. Follow the tangent halfway along the groove, without
// rotating with either driver's tail slide. Travel is left to right.
export function pairLens(camera,track,aspect,scale,view,other){
 const a=view.body,b=other.body;
 const yaw=track.pose(view.distance+other.gap/200).yaw;
 const u=Math.cos(yaw),v=Math.sin(yaw),dx=b.x-a.x,dz=b.z-a.z;
 const along=Math.abs(dx*u+dz*v)*.5,across=Math.abs(dx*v-dz*u)*.5;
 const size=Math.max(.78,scale);
 // Reserve the bottom of the window for both rows of telemetry.
 const radius=Math.max(.224*size,(along+.124*size)/(.9*aspect),(across+.114*size)/.42);
 camera.left=-radius*aspect;camera.right=radius*aspect;
 camera.top=.8*radius;camera.bottom=-1.2*radius;
 const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5,y=Math.max(a.y,b.y);
 camera.position.set(x,y+1,z);
 camera.up.set(v,0,-u);
 camera.near=.922;camera.far=6;
 camera.lookAt(x,y,z);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}

export const pickupAngle=filmAngles.length;
export const tailAngle=pickupAngle+1;
export const replayAngles=[...filmAngles,'Флажок','Сзади ¾'];

// Three-quarter rear view. Keep the spur on the far side of the opening
// so that the nearer tyre does not cover its teeth. Follow the actual
// chassis through a spin, with a level horizon to judge body roll.
export function tailLens(camera,{body,braking,compact},profile){
 const {x,y,z,yaw,pitch}=body,wing=profile.id==='g7';
 const scale=profile.scale,size=Math.max(.78,scale)*Math.max(1,1.48/camera.aspect);
 const reach=.265*size,side=.49;
 const elevation=.135-pitch*Math.cos(side);
 const d=reach*Math.cos(elevation);
 const h=y+(wing?.022:.014)*scale;
 camera.fov=(wing?38:29)+(compact?4:0)+(braking?3:0);
 camera.position.set(x-d*Math.cos(yaw-side),h+reach*Math.sin(elevation),z-d*Math.sin(yaw-side));
 camera.up.set(0,1,0);
 camera.near=.005;
 // After a side impact the wall can touch the near tyre. Discard its
 // foreground all the way to the axle, never the driving surface.
 camera.userData.railCut=reach-.037*scale;
 // The rear corner projects further to the left than the nose does
 // to the right. Centre the silhouette, leaving space for the timeline.
 const framing=braking?(compact?.20:.141):compact?.166:.091;
 camera.setViewOffset(camera.aspect,1,-.101,framing,camera.aspect,1);
 camera.lookAt(x,h,z);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}

// Follow the physical pivot, including the shorter guide arm of some
// G-7 frames. Keep the nose pointing to the right as the chassis spins.
// A high oblique sight line shows both terminals and the gap under them.
export function pickupLens(camera,body,pivot){
 const {yaw}=body,c=Math.cos(yaw),s=Math.sin(yaw);
 const reach=.115*Math.max(1,1.36/camera.aspect);
 const {x,y,z}=pivot;
 camera.fov=32;
 camera.up.set(0,1,0);
 camera.position.set(x-s*reach*.68,y+.003+reach*.78,z+c*reach*.68);
 camera.near=reach-.052;
 camera.userData.railCut=reach-.033;
 camera.setViewOffset(camera.aspect,1,0,.098,camera.aspect,1);
 camera.lookAt(x,y+.003,z);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
