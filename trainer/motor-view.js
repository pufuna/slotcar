import {armatureWinding,coilLabel} from './winding.js';
import {axialLabel} from './axial.js';
import {brushLabel} from './contacts.js';
import {armDetails,armStand,timingStand,fieldStand,openArmDetails} from './armature-view.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {formatModule} from './gearing.js';
import {armatureLabel,bellLabel,windingLabel} from './equipment.js';

// Pack the straight conductors in one half-slot. Leave space for the
// spindle, the adjacent pole's wires and the overhanging lamination shoe.
// End turn pitch and the placement of individual wires are illustrative.
function paths(arm,coil,mm){
 const h=arm.stack/(2*mm),r=arm.diameter/(2*mm),s=r/4.5;
 const cells=[];
 const shoulder=arm.arm?.68:.47;
 let step=coil.wire/mm;
 for(;step>.1;step*=.98){
  cells.length=0;
  let row=0;
  for(let y=1.38*s;y<r;y+=step*.88,row++){
   for(let x=.96*s+step*(.5+.5*(row%2));x<r;x+=step){
    const d=Math.hypot(x,y);
    if(d<2.2+step/2||d>r-step*.62||x>Math.sqrt(3)*y-step*1.05)continue;
    if(d>3.24*s-step/2&&Math.atan2(x,y)<shoulder+step*.6/d)continue;
    cells.push({x,y});
   }
  }
  if(cells.length>=coil.turns)break;
 }
 // Fill from the pole outward. Stagger the end turns as the layers grow.
 cells.sort((a,b)=>a.x+.35*Math.abs(a.y-2.45*s)-b.x-.35*Math.abs(b.y-2.45*s));
 return cells.slice(0,coil.turns).map(({x,y})=>{
  const points=[];
  for(const sign of [1,-1])for(let k=0;k<=10;k++){
   const a=k*Math.PI/10;
   points.push(new T.Vector3(x*sign*Math.cos(a),y,sign*(h+step*.65+(x-.85*s)*Math.sin(a))));
  }
  return new T.TubeGeometry(new T.CatmullRomCurve3(points,true),48,step*.46,8,true);
 });
}

// The commutator rotates with the arm. Two leads from neighbouring
// coils meet at each lug; the three lugs follow the selected advance.
function termination(arm,wire,angled){
 const comm=arm.getObjectByName('commutator');
 const phase=arm.getObjectByName('segments').rotation.z;
 const z=comm.position.z+1.5;
 const bundle=[],collars=[],tabs=[];
 for(const [r,len,centre] of [[1.87,.42,z-3.1],[2.12,.35,z+.13],[1.51,-z-.4,(z+.4)/2]]){
  collars.push(new T.CylinderGeometry(r,r,len,36).rotateX(Math.PI/2).translate(0,0,centre));
 }
 for(let i=0;i<3;i++){
  const angle=i*2*Math.PI/3,lead=angle+phase;
  // Koford short M255EH and M275EH have angled tabs. Bend and
  // length are illustrative, independently of the electrical advance.
  const tip=angled?new T.BoxGeometry(.86,1.14,.42).rotateX(.61):new T.CylinderGeometry(.46,.51,.73,16);
  tabs.push(tip.translate(0,2.24,z+.1).rotateZ(lead));
  for(const sign of [-1,1]){
   const at=(a,r,h)=>new T.Vector3(-Math.sin(a)*r,Math.cos(a)*r,h);
   const path=[at(lead+sign*.08,2.42,z+(angled?.28:.1)),at(lead+sign*.15,2.51,z+.51),
    at(lead*.58+(angle+sign*.9)*.42,2.58,z*.8),at(angle+sign*.94,2.7,z*.61)];
   bundle.push(new T.TubeGeometry(new T.CatmullRomCurve3(path),16,wire*.43,8));
  }
 }
 return [['terminals',tabs,comm],['connections',bundle,arm.getObjectByName('winding')],
  ['insulators',collars,arm.getObjectByName('segments')]].map(([name,geos,source])=>{
  const part=new T.Mesh(mergeGeometries(geos),source.material);
  part.name=name;arm.add(part);return part.geometry;
 });
}

export function motorLabel({kit,setup:s}){
 if(!kit)return 'Мотор';
 const {coil,shaft,armature}=kit;
 return [armatureLabel(armature)??kit.name,kit.can?.label,kit.hawk?.bell,brushLabel(kit),axialLabel(kit),
  coil?coilLabel(coil,' · '):s.motor==='rpm'?'Оборотистый':s.motor==='torque'?'Тяговый':'',
  s.timing?(kit.can?.arm==='ps'?'≈ ':'')+s.timing+'°':'',
  shaft?'вал '+String(shaft).replace('.',',')+' мм':'',
  kit.bell?.spec.custom?windingLabel(kit.bell.spec):kit.brushless?kit.poles+' магнитов':'',
  kit.bell?bellLabel(kit.bell.spec):'',s.module?'М'+formatModule(s.module):'','трибка '+s.pinion
 ].filter(Boolean).join(' · ');
}

// Share the actual axle, rotor, copper, steel and pinion materials with
// the race model. Build just one inspection-only mesh for detailed turns.
export function motorDisplay(car,profile,field=false,stand=false){
 const shaft=car.getObjectByName('motor-assembly'),kit=profile.kit;
 const mm=shaft.userData.mm??(stand||car.scale.y>.01?car.scale.y:car.scale.y*1000);
 const group=new T.Group();
 const stator=['stator','stator-hex','stator-windings','stator-hub','motor-bearing','bearing-shield','stator-screw','shaft-spacer'];
 for(const obj of shaft.children){
  if(['armature','motor-spindle','drive-pinion',...stator].includes(obj.name))group.add(obj.clone());
 }
 const bell=shaft.getObjectByName('hawk-endbell');
 if(bell){
  // Lift the stationary cover off the spindle and turn the brush face towards the pilot.
  const copy=bell.clone();
  copy.position.z-=12;
  copy.rotation.set(.37,1.08,0,'YXZ');
  group.add(copy);
 }
 const arm=group.getObjectByName('armature');
 arm.rotation.z=group.getObjectByName('drive-pinion').rotation.z=0;
 const created=[];
 const x12=kit?.can?.arm?kit.can:null;
 const open=kit?.armature;
 // The two generic performance profiles have no specified copper.
 // Use this blank's stock winding for the visual only. Never show an
 // inferred turn count, resistance or wire gauge as measured data.
 const sample=open&&!kit.coil?armatureWinding(profile.id,open,{motor:'stock'}):null;
 const windingSpec=kit?.coil??x12??sample;
 if(!kit?.brushless&&arm.getObjectByName('commutator')){
  created.push(...termination(arm,(windingSpec?.wire??.32)/mm,open?.name.endsWith('EH')));
 }
 if(windingSpec){
  const loops=paths(kit.armature??x12,windingSpec,mm);
  const pole=mergeGeometries(loops);
  const detailed=mergeGeometries([1,3,5].map(i=>pole.clone().rotateZ(i*Math.PI/3)));
  const winding=arm.getObjectByName('winding');
  winding.geometry=detailed;created.push(detailed);
  if(sample)winding.userData.illustrative=true;
  else winding.userData.turns=loops.length;
  if(x12){
   created.push(...armDetails(arm,x12,group.getObjectByName('motor-spindle').material));
   if(stand){
    group.getObjectByName('drive-pinion').removeFromParent();
    if(stand==='rotorEnd')created.push(...timingStand(group,x12));
    else{
     arm.rotation.z=.47;
     created.push(...armStand(group));
    }
   }
  }
 }
 if(open){
  // The race mesh recesses thin lamination seams to avoid shimmer
  // at a distance. Bring them to the surface for macro inspection.
  const layers=arm.getObjectByName('laminations');
  const r=open.diameter/(2*mm),k=(r+.006)/(r-.007);
  layers.scale.set(k,k,1);
  created.push(...openArmDetails(arm));
  if(stand==='rotorHousing'){
   // Keep the installed pole positions, brush end, mounting feet and
   // races. Macro winding and collector above belong to the stand only.
   for(const obj of shaft.children){
    if(['armature','motor-spindle','drive-pinion'].includes(obj.name))continue;
    const count=obj.userData.motorIndices;
    if(count===0)continue;
    const copy=obj.clone();
    if(count&&count<obj.geometry.index.count){
     const g=new T.BufferGeometry(),source=obj.geometry;
     g.setIndex(new T.BufferAttribute(source.index.array.slice(0,count),1));
     for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,a);
     // Only include vertices referenced by the motor in the bounds.
     copy.geometry=g.toNonIndexed();created.push(copy.geometry);
    }
    group.add(copy);
   }
  }else if(stand){
   group.getObjectByName('drive-pinion').removeFromParent();
   if(stand==='rotorEnd')created.push(...timingStand(group,profile.setup,mm));
   else if(stand==='rotorSide'){
    const pin=group.getObjectByName('motor-spindle');
    const back=pin.position.z-pin.geometry.parameters.height/2;
    arm.rotation.z=.47;
    created.push(...armStand(group,{back,radius:kit.shaft/(2*mm)}));
   }else created.push(...fieldStand(group,shaft,mm,stand==='rotorSplit'));
  }
 }else if(kit?.brushless){
  // Separate the bell from the stator to reveal the teeth and magnets.
  arm.position.z=-(kit.bell.spec.depth+5)/mm;
  // The press-fit shaft comes out with the bell. Slide the spacer
  // stack and pinion clear of the bearing to expose the shoulder.
  group.getObjectByName('motor-spindle').position.z+=arm.position.z;
  const spacer=group.getObjectByName('shaft-spacer');
  if(spacer)spacer.position.z+=1.55/mm;
  group.getObjectByName('drive-pinion').position.z+=3.2/mm;
 }
 if(field&&kit?.field){
  // The steel straps and both stationary poles come from the race model.
  // Leave the axial positions untouched, open the assembly sideways.
  for(const piece of shaft.children){
   if(!['field-segments','field-strap'].includes(piece.name))continue;
   const copy=piece.clone();
   copy.position.x+=piece.userData.side*(piece.name==='field-strap'?7.6:4.1)/mm;
   group.add(copy);
  }
  group.rotation.x=-.26;
 }else if(!['rotorField','rotorSplit'].includes(stand))group.rotation.y=Math.PI/2;
 group.scale.setScalar(car.scale.y*shaft.parent.scale.y);
 const bounds=new T.Box3().setFromObject(group,true);
 group.position.x=-(bounds.max.x+bounds.min.x)/2;
 return {group,car,length:bounds.max.x-bounds.min.x,floor:bounds.min.y,dispose(){for(const g of created)g.dispose()}};
}
