import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bellSpec} from './equipment.js';
import {runningParts,shellParts} from './shell-detail.js';
import {bellFit} from './bell-fit.js';
import {rimProfile} from './rim-profile.js';

// At 100 px per car the commutator, ball races and tooth gaps are each
// narrower than one pixel. Batch their exterior outline in chassis space.
// Leave the real body, lane number, artwork and contact shadow intact.
function batch(name){
 const parts=[];
 return {
  add(g,color){
   const rgb=new T.Color(color),colors=new Float32Array(3*g.attributes.position.count);
   for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
   g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g);
  },
  mesh(){
   const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.18});
   const mesh=new T.Mesh(mergeGeometries(parts),material);
   mesh.name=name;mesh.visible=false;
   return mesh;
  }
 };
}
const cylinder=(r,h)=>new T.CylinderGeometry(r,r,h,16).rotateX(Math.PI/2);
function runningGear(frame,wheel,axial){
 const {edge,f,scaleMM,half,width,height,shaftR,bl,unit,pinionZ,faceWidth,pitchRadius,pitch,face}=frame.userData.outline;
 const {add,mesh}=batch('race-drive');
 const {x,y,z}=frame.getObjectByName('gear-bearing').position;
 const metal=0x9ca1a6;
 const {kit}=wheel.userData;
 // The axle and gear live under the reflected frame, the motor on a
 // separate angled seat which cancels the scale of the ES-32 mould.
 const stretch=wheel.parent.scale.x;
 add(new T.BoxGeometry(111,.85,2*(f?14:edge-2.5)).translate(3,1.52,0),0x55585e);
 add(cylinder(kit.axle/(2*scaleMM),kit.spindle.length/axial)
  .scale(stretch,1,1).translate(x,y,0),metal);
 const teeth=frame.getObjectByName('teeth');
 add(cylinder(f?6.55:pitch,face).scale(stretch,1,1).translate(x,y,z+teeth.position.z),teeth.material.color);
 const shaft=frame.getObjectByName('motor-assembly'),seat=shaft.parent;
 seat.updateMatrix();shaft.updateMatrix();
 const pose=new T.Matrix4().multiplyMatrices(seat.matrix,shaft.matrix);
 const mount=(g,color)=>add(g.applyMatrix4(pose),color);
 if(bl){
  const spec=bellSpec(unit),fit=bellFit(spec);
  mount(cylinder(spec.bell/(2*scaleMM),(fit.lip-fit.rear)/scaleMM)
   .translate(0,0,(fit.rear+fit.lip)/(2*scaleMM)),spec.parma?0xb63016:0x303641);
  mount(cylinder(2.4/scaleMM,(fit.end-fit.lip)/scaleMM)
   .translate(0,0,(fit.end+fit.lip)/(2*scaleMM)),metal);
 }else{
  mount(cylinder(height,2*half).scale(width/height,1,1),0x67696b);
  mount(cylinder(height*.72,2.4).translate(0,0,-half-1.2),0x35312d);
  mount(cylinder(height*.73,.6).translate(0,0,half),0xb8764a);
 }
 mount(cylinder(shaftR,Math.abs(pinionZ)).translate(0,0,pinionZ/2),metal);
 mount(cylinder(pitchRadius,faceWidth).translate(0,0,pinionZ),shaft.getObjectByName('pinion').material.color);
 const drive=mesh();
 drive.scale.copy(frame.scale);frame.parent.add(drive);
 return drive;
}
function rollingPair(car,wheel,units){
 const {add,mesh}=batch('race-wheels');
 const {kit}=wheel.userData,mm=units*car.scale.y;
 const r=kit.radius/mm,bore=kit.rim.diameter/(2*mm),width=kit.rim.width/(units*car.scale.z);
 const edge=kit.edge/(units*car.scale.z),sponge=wheel.getObjectByName('tyres').material.color;
 const alloy=wheel.getObjectByName('rims').material.color.clone().multiplyScalar(.48);
 const barrel=wheel.getObjectByName('hubs').material.color;
 const {b,w,tip,depth,throat,boss}=rimProfile(kit);
 const section=points=>points.map(([radius,d])=>[radius/mm,d/(units*car.scale.z)]);
 const lip=section([[b,0],[b-.43,.16],throat]);
 const cone=section([throat,boss,[tip,depth-.6],[tip,w],[b,w]]);
 for(const s of [-1,1]){
  const face=edge*s;
  const turn=(path,color)=>add(new T.LatheGeometry(path.map(([a,z])=>new T.Vector2(a,-z)),20)
   .rotateX(s*Math.PI/2).translate(0,0,face),color);
  // Omit the buried cylindrical seat to pay for the separate lip.
  turn([[bore,width],[r,width],[r,.35],[r-.25,0],[bore,0]],sponge);
  turn(lip,barrel);
  turn(cone,alloy);
  add(new T.BoxGeometry(.8,1,.2).translate(0,r-.7,face),0xf6c868);
 }
 const pair=mesh();wheel.add(pair);
 const p=pair.geometry.attributes.position,fresh=p.array.slice();
 let wear=-1;
 function sync(){
  if(wear===car.userData.wear)return;
  wear=car.userData.wear;
  for(let i=0;i<p.count;i++){
   const x=fresh[i*3],y=fresh[i*3+1],rad=Math.hypot(x,y);
   if(rad<=bore)continue;
   const loss=(p.getZ(i)<0?car.userData.leftLoss:car.userData.rightLoss)??0;
   const scale=1-loss*Math.min(1,(rad-bore)/(r-bore))/(mm*rad);
   p.setXY(i,x*scale,y*scale);
  }
  p.needsUpdate=true;
 }
 return {pair,sync};
}

// At intermediate sizes the axle, spur, pinion, motor can and real rims
// remain visible through the tail. Only parts inside the motor or tiny
// fasteners drop out. This also covers a supersampled Ultra race view.
const internal=new Set([
 'grub','set-screw','cover-shoulder','drive-shoulder','cover-socket','drive-socket',
 'inner-race','balls','cage','commutator','laminations','segments','winding',
 'brush-screws','brush-carbon','brush-slot','brush-post','brush-spring','brush-cup',
 'bell-magnets','motor-bearing','stator-windings','stator-screw','stator-hex','traces','solder-pads'
]);
const cache=new WeakMap();
function prepare(car,units=1000){
 const frame=car.getObjectByName('chassis'),wheel=car.getObjectByName('rear-wheels');
 const full=[frame,car.getObjectByName('sill-pins'),car.getObjectByName('guide-pickup'),...wheel.children];
 const hidden=[],small=[],shell=shellParts(car);
 // Below a pixel per millimetre the clear cut is narrower than a sample.
 // Omit its entire transparent pass before it can sparkle in the distance.
 const edge=car.getObjectByName('shell-liner');
 if(edge){small.push(edge);full.push(edge)}
 frame.traverse(o=>{if(o.isMesh&&internal.has(o.name))small.push(o)});
 // The Formula's exposed front wheels remain on their own rotating axle
 // even in the far view. The substitute pair only covers the rear.
 const front=car.getObjectByName('front-axle');
 const distant=front?shell.concat(runningParts(front)):shell;
 let drive,rolling,middle,swapped;
 const state={level:0,show(open=false){
  const far=state.level===2;
  if(far){
   drive??=runningGear(frame,wheel,units*car.scale.z);
   rolling??=rollingPair(car,wheel,units);
   if(units===1){
    const sample=wheel.getObjectByName('tyres');
    for(const mesh of [drive,rolling.pair]){
     mesh.layers.mask=sample.layers.mask;
     mesh.castShadow=sample.castShadow;
     mesh.material.envMap=sample.material.envMap;
     mesh.material.envMapIntensity=sample.material.envMapIntensity;
    }
   }
   rolling.sync();drive.visible=rolling.pair.visible=true;
   swapped=distant;
  }else if(!open){
   // A bare frame in the drawer and the active bench retain the full
   // inspection mesh. At race distance share the actual animated vertices.
   middle??=shell.filter(part=>!part.panel).concat(runningParts(car));
   swapped=middle;
  }
  if(swapped)for(const {mesh,low} of swapped)mesh.geometry=low;
  for(const node of far?full:small){
   if(!node.visible||open&&(node.name==='grub'||node.name==='set-screw'||node.name==='winding'||node.name==='stator-windings'||node.name==='commutator'))continue;
   hidden.push(node);node.visible=false;
  }
 },restore(){
  if(state.level===2){
   drive.visible=rolling.pair.visible=false;
  }
  if(swapped){
   for(const {mesh,original} of swapped)mesh.geometry=original;
   swapped=null;
  }
  for(const node of hidden)node.visible=true;
  hidden.length=0;
 }};
 cache.set(car,state);
 return state;
}

// Table models are already in mm. Keep bare chassis on their real frames
// even in a distant drawer. Preserve the copper visible through motor vents.
export function benchDetail(car,level,open=false){
 if(!level||!car.visible)return;
 const state=cache.get(car)??prepare(car,1);
 state.level=open?1:level;
 state.show(open);
 return state;
}

// Pixel coverage, not distance alone, so telephoto shots also resolve the
// powertrain. Hysteresis prevents popping when the camera tracks a bend.
export function raceDetail(car,camera,height,quality){
 if(!car.visible)return;
 const e=camera.matrixWorldInverse.elements,p=car.position;
 const depth=-(e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]);
 if(depth<=.2)return;
 const px=170*car.scale.x*camera.projectionMatrix.elements[5]*height/(2*depth);
 let state=cache.get(car);
 const far=[154,126,104,82][quality],middle=[308,270,238,205][quality];
 if(px>middle*(state?.level?1.12:1)){
  if(state)state.level=0;
  return;
 }
 state??=prepare(car);
 state.level=px<=far*(state.level===2?1.18:1)?2:1;
 state.show();
 return state;
}
