import {armatureWinding,coilLabel} from './winding.js';
import {axialLabel} from './axial.js';
import {brushLabel} from './contacts.js';
import {armDetails,armStand,timingStand,fieldStand,openArmDetails} from './armature-view.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {formatModule} from './gearing.js';
import {armatureLabel,bellLabel,windingLabel} from './equipment.js';

import {armatureCopper} from './armature-copper.js';

// The lead ends are clamped in folded copper tabs. The fibre lashing
// sits on a resin bed packed around the wires, not over an empty shaft.
function termination(arm,spec,mm,angled,steel,fibre){
 const comm=arm.getObjectByName('commutator');
 const seams=arm.getObjectByName('segments');
 const winding=arm.getObjectByName('winding');
 const {blank}=winding.userData;
 const {phase,z,stack}=blank;
 const coil=spec?{turns:spec.turns,wire:spec.wire/mm}:{illustrative:true};
 const {coils,leads,tie,turns}=armatureCopper({...blank,coil});
 const copper=comm.material,dark=seams.material;
 seams.visible=false;
 const barrel=(r,h,at)=>new T.CylinderGeometry(r,r,h,48).rotateX(Math.PI/2).translate(0,0,at);
 const ring=(r,t,at)=>new T.TorusGeometry(r,t,8,56).translate(0,0,at);
 const resin=[barrel(1.76,.18,z-3.04),barrel(2.27,.41,z+.2),
  barrel(tie-.058,.62,z+.72),barrel(2.03,-z-1.14,(z+1.14)/2),ring(2.05,.10,z+1.10),
  barrel(2.21,.17,stack/2+.088),barrel(2.21,.17,-stack/2-.088)];
 const tabs=[],ties=[];
 for(let i=0;i<3;i++){
  const a=phase+i*2*Math.PI/3;
  const contour=[[1.84,-.016],[2.30,-.016],[2.43,.04],[2.96,angled?.24:.12],
   [3.05,.24],[3.02,.37],[2.91,.46],[2.80,.36],[2.83,.27],[2.27,.20],[2.15,.42],[1.84,.42]];
  const shape=new T.Shape(contour.map(([y,d])=>new T.Vector2(-d,y)));
  const tab=new T.ExtrudeGeometry(shape,{depth:.91,bevelSegments:2,bevelThickness:.036,bevelSize:.034});
  tabs.push(tab.translate(0,0,-.455).rotateY(Math.PI/2).translate(0,0,z).rotateZ(a));
 }
 // Wind the binding as a continuous, slightly uneven helix. Tuck both
 // ends into the resin to keep the cut ends invisible when rotated.
 const thread=[];
 for(let j=0;j<=180;j++){
  const a=j*Math.PI/18;
  const r=tie+.015+.012*Math.sin(3*a)-.19*Math.max(0,1-Math.min(j,180-j)/4);
  thread.push(new T.Vector3(-Math.sin(a)*r,Math.cos(a)*r,z+.42+.61*j/180));
 }
 ties.push(new T.TubeGeometry(new T.CatmullRomCurve3(thread),250,.078,7));
 const band=[barrel(2.25,.20,z-3.11),ring(2.19,.06,z-3.19)];
 const created=[];
 winding.geometry=mergeGeometries(coils);created.push(winding.geometry);
 if(spec)winding.userData.turns=turns;
 else winding.userData.illustrative=true;
 for(const [name,geos,material] of [['terminals',tabs,copper],['connections',leads,winding.material],
  ['insulators',resin,dark],['binding',ties,fibre??dark],['comm-band',band,steel]]){
  const piece=new T.Mesh(mergeGeometries(geos),material);
  piece.name=name;arm.add(piece);created.push(piece.geometry);
 }
 return created;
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
  const fibre=kit?.hawk&&!kit.hawk.ps?bell?.getObjectByName('hawk-resin')?.material:null;
  created.push(...termination(arm,windingSpec,mm,open?.name.endsWith('EH'),group.getObjectByName('motor-spindle').material,fibre));
  if(!x12){
   // Race seams are recessed to avoid shimmer. Expose them on the
   // inspection copy, including the green stack of the sealed Hawk.
   const layers=arm.getObjectByName('laminations');
   const r=arm.getObjectByName('winding').userData.blank.radius,k=(r+.006)/(r-.007);
   layers.scale.set(k,k,1);
  }
  created.push(...openArmDetails(arm));
  if(sample){
   const winding=arm.getObjectByName('winding');
   delete winding.userData.turns;
   winding.userData.illustrative=true;
  }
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
 // Keep the supports, dial and live car stationary. Use the same
 // zero as the default view, without accumulating slider roundoff.
 const zero=arm.rotation.z,spindle=group.getObjectByName('motor-spindle');
 function turn(degrees){
  if(stand!=='rotorSide'||(!open&&!x12))return;
  spindle.rotation.z=degrees*Math.PI/180;
  arm.rotation.z=zero+spindle.rotation.z;
 }
 const bounds=new T.Box3().setFromObject(group,true);
 group.position.x=-(bounds.max.x+bounds.min.x)/2;
 return {group,car,turn,length:bounds.max.x-bounds.min.x,floor:bounds.min.y,dispose(){for(const g of created)g.dispose()}};
}
