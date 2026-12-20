import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {stripeColor,paletteIndex} from './lanes.js';
import {marshalPosts,postOffset} from './marshal-posts.js';

export const darkInk=(number,lanes)=>[1,3,5].includes(paletteIndex(number,lanes));

// A little angled enamel plate clamped to the outside face of the rail.
// Atlas, bracket and backing share one draw call.
export function postSigns(course,canvasMap){
 const posts=marshalPosts(course),w=.288,h=.224,tilt=.34;
 const map=canvasMap(1024,512,c=>{
  for(const {number} of posts){
   const j=number-1;
   c.save();c.translate(j%4*256,Math.floor(j/4)*256);
   c.fillStyle='#181c21';c.fillRect(0,0,256,256);
   c.fillStyle='#faf7eb';c.fillRect(11,11,234,234);
   c.fillStyle=stripeColor(number,course.lanes);c.fillRect(17,17,222,222);
   c.fillStyle=darkInk(number,course.lanes)?'#131922':'#fff';
   c.textAlign='center';c.font='900 216px Arial';c.fillText(number,128,205);
   for(const x of [30,226]){
    c.fillStyle='#363e48';c.beginPath();c.arc(x,128,7,0,2*Math.PI);c.fill();
    c.fillStyle='#e6e7e7';c.fillRect(x-4,126,8,3);
   }
   c.restore();
  }
 });
 const panels=[],bounds=[];
 for(const {x,y,z,nx,nz,number} of posts){
  const yaw=Math.atan2(nx,nz);
  const arm=new T.BoxGeometry(.06,.024,postOffset+.008).rotateY(yaw)
   .translate(x-nx*postOffset/2,y-.042,z-nz*postOffset/2);
  const leg=new T.BoxGeometry(.046,.086,.044).translate(x,y-.004,z);
  const rise=y+.056;
  const backing=new T.BoxGeometry(w+.005,.016,h+.004).rotateX(tilt).translate(x,rise-.009,z);
  const plane=new T.PlaneGeometry(w,h).rotateX(tilt-Math.PI/2).translate(x,rise,z);
  const uv=plane.attributes.uv,j=number-1;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(j%4+uv.getX(i))/4,(1-Math.floor(j/4)+uv.getY(i))/2);
  const parts=[arm,leg,backing,plane],box=new T.Box3();
  let size=0;
  for(const part of parts){
   part.computeBoundingBox();box.union(part.boundingBox);
   const slots=part.attributes.uv;
   size+=slots.count;
   if(part!==plane)for(let i=0;i<slots.count;i++)slots.setXY(i,.004,.992);
  }
  bounds.push({center:box.getCenter(new T.Vector3()),half:box.getSize(new T.Vector3()).multiplyScalar(.5),size});
  panels.push(...parts);
 }
 if(!panels.length)return new T.Group();
 const geo=mergeGeometries(panels);
 const color=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*4).fill(1),4);
 geo.setAttribute('color',color);
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,vertexColors:true,alphaTest:.01,depthWrite:false}));
 mesh.userData.sightline=(eye,car)=>{
  let start=0,changed=false;
  for(const b of bounds){
   const alpha=car?Math.fround(T.MathUtils.smoothstep(sightGap(b,eye,car),.1,.26)):1;
   if(color.getW(start)!==alpha){
    for(let i=0;i<b.size;i++)color.setW(start+i,alpha);
    changed=true;
   }
   start+=b.size;
  }
  if(changed)color.needsUpdate=true;
 };
 mesh.name='marshal-posts';
 return mesh;
}

// Separating axes between the eye-to-model segment and the sign's box.
// Include the support so it cannot be left hanging across the car.
// A positive gap is a lower bound on separation in metres.
function sightGap({center:c,half:h},eye,car){
 const x=(car.x-eye.x)*.5,y=(car.y-eye.y)*.5,z=(car.z-eye.z)*.5;
 const a=eye.x+x-c.x,b=eye.y+y-c.y,d=eye.z+z-c.z;
 const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
 const gap=Math.max(Math.abs(a)-ax-h.x,Math.abs(b)-ay-h.y,Math.abs(d)-az-h.z);
 if(gap>=.26)return gap;
 return Math.max(gap,
  (Math.abs(y*d-z*b)-ay*h.z-az*h.y)/Math.max(1e-8,Math.hypot(y,z)),
  (Math.abs(z*a-x*d)-az*h.x-ax*h.z)/Math.max(1e-8,Math.hypot(z,x)),
  (Math.abs(x*b-y*a)-ax*h.y-ay*h.x)/Math.max(1e-8,Math.hypot(x,y)));
}
