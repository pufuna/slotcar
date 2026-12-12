import {drives} from './drive.js';
import * as T from 'three';
import {roomUniforms,specular,modelExposure} from './light.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Approximate hardware in model millimetres. Axles are parallel to Z.
const tau=2*Math.PI;
const mounts=formula=>formula?{xs:[-25,15],edge:25.7,y:3.1}:{xs:[-30,31],edge:40.4,y:2.7};
function metal(color,metalness=.38,roughness=.32){
 const material=new T.MeshStandardMaterial({color,metalness,roughness});
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);shader.uniforms.modelExposure=modelExposure;
  shader.fragmentShader='uniform float modelExposure;'+specular+shader.fragmentShader.replace('#include <opaque_fragment>',`
   if(detailLevel>1.5){
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    vec3 v=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    vec3 shine=hallReflection(cameraPosition-v*length(vViewPosition),reflect(-v,n),roughness*.46);
    vec3 brushed=texture2D(grainMap,vec2(vViewPosition.x*2.,vViewPosition.y*30.)).rgb;
    float band=pow(abs(sin(6.*reflect(-v,n).y+.5)),12.);
    outgoingLight*=.69+.34*brushed.g;
    outgoingLight+=(shine*.74+band*.53)*metalness*diffuseColor.rgb;
   }
   outgoingLight*=modelExposure;
   #include <opaque_fragment>`);
 };
 return material;
}
const rod=(r,length)=>new T.CylinderGeometry(r,r,length,24).rotateX(Math.PI/2);
function part(parent,name,geometry,material){
 const mesh=new T.Mesh(geometry,material);
 mesh.name=name;parent.add(mesh);return mesh;
}

export function fitMounts(car,id){
 const formula=id==='f132';
 const {xs,edge,y}=mounts(formula);
 const pins=[];
 for(const x of xs)for(const s of [-1,1]){
  // Horizontal pin seated in the tube at the very bottom of the side skirt.
  pins.push(rod(.33,10).translate(x,y,s*(edge-5)));
  pins.push(new T.SphereGeometry(.92,16,10).scale(1,1,.54).translate(x,y,s*edge));
 }
 part(car,'sill-pins',mergeGeometries(pins),metal(0xece7df));
 // The drivetrain is also visible through the open tail during a lap.
 const body=car.children.filter(m=>!['rear-axle','front-axle','shadow'].includes(m.name));
 assembly(car,id);
 car.showChassis=visible=>{
  car.getObjectByName('frame-contact').visible=visible;
  car.getObjectByName('shadow').visible=!visible;
  for(const m of body)m.visible=!visible;
 };
 car.showChassis(false);
}
function assembly(car,id){
 const f=id==='f132',prod=id.startsWith('prod');
 const {xs,edge,y}=mounts(f);
 const rear=car.getObjectByName('rear-axle').position;
 const frame=new T.Group();frame.name='chassis';car.add(frame);
 const steel=metal(0xc3c8d0),brass=metal(0xeda645),ink=metal(0x23252b,.18),
  copper=metal(0xdd7545),titanium=metal(0x677079),drive=metal(0xd22362,.15);
 const batches=new Map();
 function add(m,g,x,y,z){
  if(!batches.has(m))batches.set(m,[]);
  batches.get(m).push(g.translate(x,y,z));
 }
 const box=(m,x,y,z,l,h,w)=>add(m,new T.BoxGeometry(l,h,w),x,y,z);
 const bolt=(x,h,z)=>{
  add(steel,new T.CylinderGeometry(1.31,1.31,.64,18),x,h,z);
  add(ink,new T.CylinderGeometry(.76,.76,.14,6),x,h+.33,z);
 };
 // Floating pans, flex rails and brass pin tubes.
 const nose=f?51:62,tail=f?-32:-38;
 const span=nose-tail,mid=(nose+tail)/2,pan=f?7:prod?12:9;
 box(steel,mid,1.32,0,span,.94,f?10:prod?13:18);
 box(titanium,nose-3,1.28,0,7,1,2*edge-5);
 for(const s of [-1,1]){
  const outer=s*(edge-pan/2-1);
  box(prod?titanium:brass,mid-2,1.4,outer,span-5,.96,pan);
  box(steel,mid,1.94,s*(edge-2),span-1,.51,1.33);
  for(const n of [0,1])box(steel,mid,1.51,s*(f?7+n*2:12+n*2.7),span,.76,1.48);
  for(const x of xs){
   box(steel,x,1.47,s*(edge/2),3.7,.85,edge-4);
   const length=f?8:11.8;
   add(brass,rod(.87,length),x,y,s*(edge-1-length/2));
   add(ink,rod(.43,.23),x,y,s*(edge-.98));
   for(const a of [2,length-1])box(steel,x,2.14,s*(edge-a),3,1.3,1.3);
  }
  for(const x of [tail+2,nose-9]){
   box(steel,x,1.58,s*(edge/2),4,1.04,edge-3);
   bolt(x,2.3,outer);
  }
  if(prod)for(const x of [-14,12,39]){
   add(steel,new T.BoxGeometry(3,.8,32).rotateY(-s*.65),x,1.54,s*18);
  }
  const mountZ=s*(f?13:15);
  box(titanium,rear.x+6,1.5,mountZ,21,1.05,3);
  box(steel,rear.x,5.9,mountZ,7,9,1.27);
  add(brass,rod(3.13,3.8),rear.x,rear.y,mountZ);
  add(ink,rod(2.07,4),rear.x,rear.y,mountZ);
  if(f)box(steel,43,4.6,s*14,4,7.2,1.4);
 }
 if(f)add(steel,rod(.94,59),43,7.6,0);
 add(steel,rod(1.03,f?56:64),rear.x,rear.y,0);
 // Driven gear, with face teeth for the inline Formula transmission.
 const {pinion:count,spur,ratio}=drives[id];
 const gear=new T.Group();gear.name='driven-gear';frame.add(gear);
 gear.position.set(rear.x,rear.y,f?2.45:17.95);
 gear.scale.x=car.scale.y/car.scale.x;
 const rim=f?6.55:6.16;
 // Turn a recessed web and boss, leaving the axle ends and bearings exposed.
 const teeth=[rod(rim,.52),rod(3.2,1.65)];
 for(const side of [-1,1]){
  teeth.push(new T.TorusGeometry(rim-.52,.55,8,64).translate(0,0,.32*side));
  for(let i=0;i<6;i++)teeth.push(new T.BoxGeometry(3,.55,.44)
   .translate(4.21,0,side*.44).rotateZ(tau*i/6));
 }
 for(let i=0;i<spur;i++)teeth.push(new T.BoxGeometry(f?1.32:.83,18.3/spur,f?1.24:1.75)
  .translate(f?5.88:6.25,0,f?-.95:0).rotateZ(tau*i/spur));
 part(gear,'teeth',mergeGeometries(teeth),drive);
 part(gear,'collar',rod(2.54,3.3),steel);
 part(gear,'grub',new T.CylinderGeometry(.76,.76,.55,6).translate(0,2.4,-1.02),ink);
 for(const side of [-1,1]){
  const z=side*(f?13:15);
  for(const radius of [1.73,2.65])add(steel,new T.TorusGeometry(radius,.16,8,28),rear.x,rear.y,z+side*2);
  // Solder fillet, formed axle bracket and two removable spacers.
  box(titanium,rear.x-2,3,z,3.4,2.4,2.1);
  add(brass,rod(1.71,1.4),rear.x,rear.y,side*(f?16:12));
 }
 // Motor can, end bell, commutator and meshing pinion.
 const shaft=new T.Group();shaft.name='motor-assembly';frame.add(shaft);
 const stretch=car.scale.y/car.scale.x;
 shaft.scale.x=stretch;
 const pitchRadius=(f?5.88:6.25)/ratio;
 const centre=6.25+pitchRadius;
 shaft.position.set(f?-25:rear.x+5.67+centre*stretch,rear.y,f?0:1);
 shaft.rotation.y=f?-Math.PI/2:-.33;
 function can(m,r,w,z){
  part(shaft,'motor',rod(r,w).translate(0,0,z),m);
 }
 can(steel,6.6,17,0);can(ink,6.8,4,10.4);can(copper,5.5,2,-9.5);
 can(ink,6.3,3,-12);can(brass,2.32,3,13);can(steel,.83,f?29:34,f?0:2);
 for(const s of [-1,1]){
  part(shaft,'brush',new T.BoxGeometry(4,4,3.3).translate(s*5,1,-11.5),brass);
  for(let j=0;j<3;j++)part(shaft,'vent',new T.BoxGeometry(2.4,.74,2.6).translate(s*2.8,5.95,j*4-4),ink);
 }
 // The endbell wraps around the commutator. Visible through the rear cut.
 for(const z of [-8.35,7.92])part(shaft,'end-ring',new T.TorusGeometry(6.51,.22,8,48).translate(0,0,z),titanium);
 for(let i=0;i<6;i++){
  const t=i*tau/6;
  part(shaft,'winding',new T.TorusGeometry(1.35,.27,6,16).scale(1,1.16,1)
   .translate(3.65,0,-8.92).rotateZ(t),copper);
  part(shaft,'slot',new T.BoxGeometry(.4,2.5,6.6).translate(6.42,0,-1).rotateZ(t),ink);
 }
 for(const side of [-1,1]){
  part(shaft,'terminal',new T.BoxGeometry(2.4,2.8,4).translate(5.5*side,2,-13),copper);
  const coil=new T.CatmullRomCurve3(Array.from({length:61},(_,i)=>
   new T.Vector3((6.4+.84*Math.cos(tau*i/12))*side,1+.84*Math.sin(tau*i/12),-13+i*.058)));
  part(shaft,'spring',new T.TubeGeometry(coil,60,.13,6,false),steel);
 }
 // Batch stationary parts in motor coordinates, leaving the pinion free.
 const motorParts=new Map();
 for(const child of shaft.children){
  if(!motorParts.has(child.material))motorParts.set(child.material,[]);
  motorParts.get(child.material).push(child.geometry);
 }
 shaft.clear();
 for(const [m,geos] of motorParts)part(shaft,'motor',mergeGeometries(geos),m);
 const pinion=new T.Group();pinion.name='drive-pinion';pinion.position.z=f?13.5:17.5;shaft.add(pinion);
 const cogs=[rod(pitchRadius-.17,2.8)];
 for(let i=0;i<count;i++)cogs.push(new T.BoxGeometry(.68,18.3/spur,2.83).translate(pitchRadius,0,0).rotateZ(i*tau/count));
 part(pinion,'pinion',mergeGeometries(cogs),brass);
 // Guide plate, paired braids and silicone lead wires.
 const guide=f?56:69;
 box(ink,guide,2,0,16,2.5,14);
 add(brass,new T.CylinderGeometry(4,4,2.6,24),guide-5,4,0);
 bolt(guide-5,5.5,0);
 for(const s of [-1,1]){
  box(copper,guide+1,3.48,s*5,12,.54,3.6);
  for(let j=0;j<9;j++)box(brass,guide-4+j,3.82,s*5,.35,.19,3.6);
  const end=new T.Vector3(s*5.5*stretch,2,-13).applyEuler(shaft.rotation).add(shaft.position);
  const wire=new T.CatmullRomCurve3([end,new T.Vector3(f?-5:-19,6,s*(f?8:12)),
   new T.Vector3(17,4.2,s*5),new T.Vector3(guide-13,6.7,s*7),new T.Vector3(guide,4,s*5)]);
  add(s>0?metal(0xde231a,.1):ink,new T.TubeGeometry(wire,50,.87,10,false),0,0,0);
 }
 for(const [material,geos] of batches)part(frame,'hardware',mergeGeometries(geos),material);
 // Separate soft contact patches follow the exposed metalwork.
 const canvas=document.createElement('canvas');
 canvas.width=640;canvas.height=352;
 const ctx=canvas.getContext('2d');
 ctx.translate(320,176);ctx.scale(3.2,3.2);
 ctx.shadowColor='#000';ctx.shadowBlur=12;
 ctx.fillStyle='#0009';
 for(const s of [-1,1]){
  ctx.fillRect(tail,s*(edge-pan/2-1)-pan/2,span,pan);
  ctx.fillRect(rear.x-7,s*(f?25:30)-8,14,16);
  if(f)ctx.fillRect(37,s*30-3,12,6);
 }
 ctx.fillRect(tail,-9,span,18);
 ctx.fillRect(rear.x-1,-15,21,30);
 ctx.fillRect(nose-6,-edge,6,edge*2);
 ctx.fillRect(guide-7,-7,14,14);
 const shade=part(car,'frame-contact',new T.PlaneGeometry(200,110),
  new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.66}));
 shade.rotation.x=-Math.PI/2;shade.position.y=.12;
 const rotor=car.getObjectByName('rear-wheels');
 const move=car.setWheelTravel;
 car.setWheelTravel=(distance,roll)=>{
  move(distance,roll);
  gear.rotation.z=rotor.rotation.z;
  pinion.rotation.z=distance/rotor.userData.radius*ratio%tau;
 };
 return frame;
}
