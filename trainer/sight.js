import {MathUtils,Vector3} from 'three';

// A fixed eye follows the car. Smooth the distant sweeps and avoid changing
// focal length abruptly when the model passes in front of the driver.
export function follow(eye,aim,target,ahead,oldFov,aspect,zoom,delta,snap){
 const distance=eye.distanceTo(target);
 const near=MathUtils.clamp((5-distance)/3,0,1);
 const desired=Math.max(36+21*near,2*Math.atan(.76/aspect)*180/Math.PI)/zoom;
 const fov=snap?desired:MathUtils.lerp(oldFov,desired,1-Math.exp(-delta*5));
 const focus=new Vector3(...ahead).lerp(target,.4+.28*near);
 focus.y+=.045;
 aim.lerp(focus,snap?1:1-Math.exp(-delta*(16+14*near)));
 // Bound lag in screen space, including on tight inside lanes at high zoom.
 const radius=.49*distance*Math.tan(fov*Math.PI/360)*Math.min(aspect,1);
 if(aim.distanceToSquared(target)>radius*radius){
  aim.sub(target).setLength(radius).add(target);
 }
 return fov;
}

// Both mobile views use interpolated race distance, independent of screen
// refresh rate. Follow the slot behind the car so tight hairpins don't push
// the lens through a wall. Stay below the bridge rather than above the deck.
export function mobileView(camera,aim,mode,track,s,body,scale,loose,settings){
 const {position:eye}=camera;
 const fov=settings.roadFov;
 const pose=track.pose(s);
 if(mode==='hood'){
  // Keep the horizon level during a release. The lens stays above the car,
  // while a spin can't fling the driver's view through a full revolution.
  const heading=pose.yaw+MathUtils.clamp(Math.atan2(Math.sin(body.yaw-pose.yaw),
   Math.cos(body.yaw-pose.yaw)),-.34,.34);
  const c=Math.cos(heading),z=Math.sin(heading);
  const slope=Math.atan(pose.slope);
  const back=.021*scale;
  eye.set(body.x-back*c,Math.max(body.y,pose.p[1])+.048*scale-back*pose.slope,body.z-back*z);
  aim.set(c,Math.tan(slope-.16),z).add(eye);
  camera.near=.004;
  camera.fov=fov;
  return;
 }
 const distance=settings.chaseGap/100;
 const point=track.at(s-distance);
 eye.fromArray(point);
 eye.y+=settings.chaseHeight/1000;
 // An extended coast may cross adjacent slots. Keep following the car
 // while the camera remains on the original lane.
 const lead=loose?0:Math.min(.048,distance*.15);
 const forward=track.at(s+lead);
 aim.set(body.x+forward[0]-pose.p[0],body.y+.021*scale+forward[1]-pose.p[1],
  body.z+forward[2]-pose.p[2]);
 camera.near=.013;
 camera.fov=fov;
}
