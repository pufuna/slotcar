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
