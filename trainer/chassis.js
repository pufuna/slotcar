import {runningPair,gearHub} from './gear-cut.js';
import {fitSolderJoints} from './motor-fillet.js';
import {armatureCopper} from './armature-copper.js';
import {x12Cheek} from './motor-steel.js';
import {brushTrack,varnishTag,caseTag,steelFinish} from './joint-finish.js';
import {closedArch,shellShift,shellUnit} from './shell-fit.js';
import {archView} from './arch-view.js';
import {bodyPin,euroMounts} from './euro-mounts.js';
import {shaftAngle,pinionDirection} from './reaction.js';
import {hawkClass,canDriveClass,salon12} from './frame-family.js';
import {laminate,group16,axleStops} from './fr4.js';
import {axialKit} from './axial.js';
import {fitRearBearings} from './euro-bearing.js';
import {rearSpindle} from './axle-view.js';
import {fitBearings} from './bearing-view.js';
import {brushKit} from './contacts.js';
import {brushMotion,fitBrushes} from './brush-view.js';
import {formulaParts,panEdge,formulaSeat} from './formula-spec.js';
import {fitEuroField} from './euro-casing.js';
import {euroField,formulaField,euroHousing} from './euro-field.js';
import {hawkBell} from './hawk.js';
import {hawkSpec,bellSpec,rotorSpec,productionMotor,usesFalcon} from './equipment.js';
import {openBell} from './open-motor.js';
import {leadPair} from './lead-view.js';
import {ballastPlan} from './ballast.js';
import {bsrPinionZ} from './production-mount.js';
import {outrunner} from './brushless.js';
import {productionMounts} from './production.js';
import {wingMounts,wingSeat,wingFoot} from './wing-spec.js';
import {pivotMM} from './drive.js';
import {bindFinish,metal} from './model-finish.js';
import {pickups} from './pickup.js';
import {contactCentre,leadMotion} from './pickup-leads.js';
import {buildFrame,stamping} from './frame.js';
import {drives,sideGear} from './drive.js';
import {gearDimensions} from './gearing.js';
import * as T from 'three';
import {registerTurns} from './shell-detail.js';
import {mergeGeometries,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

// Approximate hardware in model millimetres. Axles are parallel to Z.
const tau=2*Math.PI;
const mounts=(id,setup)=>id==='g7'?wingMounts(setup?.frame):id==='junior24'?{xs:laminate(setup?.frame).mounts,edge:40.4,y:1.84+laminate(setup?.frame).gauge}:canDriveClass(id)?productionMounts(id,setup?.frame):id==='f132'?{xs:formulaParts(setup?.frame).pins,edge:panEdge,y:3.1}:euroMounts(id,setup?.frame);
const rod=(r,length)=>new T.CylinderGeometry(r,r,length,24).rotateX(Math.PI/2);
// Extrusions contain separate vertices at hard edges. Keep the much larger
// smooth tubes and turned surfaces indexed when batching with those parts.
function combine(geos){
 for(const g of geos)if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
 return registerTurns(mergeGeometries(geos),geos);
}
// Inline Formula pinion for the face-cut crown.
function crownTooth(radius,halfWidth,depth,face,root){
 const shape=new T.Shape();
 shape.moveTo(root,-halfWidth);
 shape.lineTo(radius+depth*.55,-halfWidth*.58);
 shape.lineTo(radius+depth,0);
 shape.lineTo(radius+depth*.55,halfWidth*.58);
 shape.lineTo(root,halfWidth);
 shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:face-.054,bevelThickness:.027,bevelSize:.026,bevelSegments:2});
 g.translate(0,0,-face/2+.027);
 g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
 return g;
}
// Turn the web, bushing and pinion around Z with an open centre.
function sleeve(outer,bore,width,edge=.04){
 const h=width/2,e=Math.min(edge,(outer-bore)*.32);
 const profile=[[bore+e,-h],[outer-e,-h],[outer,-h+e],[outer,h-e],
  [outer-e,h],[bore+e,h],[bore,h-e],[bore,-h+e],[bore+e,-h]];
 return new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),48).rotateX(Math.PI/2);
}
function part(parent,name,geometry,material){
 const mesh=new T.Mesh(geometry,material);
 mesh.name=name;parent.add(mesh);return mesh;
}

export function fitMounts(car,id,setup){
 const k=mounts(id,setup);
 const {xs,edge,y,stations}=k;
 const pins=[];
 if(stations){
  for(const p of stations)for(const s of [-1,1])pins.push(bodyPin(k,p,s));
 }else for(const x of xs)for(const s of [-1,1]){
  // Horizontal pin seated in the tube at the very bottom of the side skirt.
  pins.push(rod(.33,10).translate(x,y,s*(edge-5)));
  pins.push(new T.SphereGeometry(.92,16,10).scale(1,1,.54).translate(x,y,s*edge));
 }
 const mesh=part(car,'sill-pins',mergeGeometries(pins,!!stations),metal(0xece7df));
 if(stations)mesh.userData.mounts=k;
 // The drivetrain is also visible through the open tail during a lap.
 const body=car.children.filter(m=>!['rear-axle','front-axle','shadow'].includes(m.name));
 assembly(car,id,setup);
 const offsets=body.map(m=>m.position.z);
 const flex=closedArch(id)&&archView(id,body,car);
 const cover={value:0};
 const finish=bindFinish(car,cover);
 const applyCarbon=brushMotion(car.getObjectByName('motor-assembly'));
 const heights=body.map(m=>m.position.y),unit=1000*drives[id].scale;
 let float=0,raised=0;
 function shade(){
  const strength=id==='f132'?0:id==='g7'?.46:1;
  cover.value=car.showLeads?0:strength*(1-T.MathUtils.smoothstep(raised+float,0,24));
 }
 function lift(){
  shade();
  for(let i=0;i<body.length;i++){
   // Pin heads stay on the tubes as the cut shell moves around them.
   body[i].position.y=heights[i]+(raised+(body[i]===mesh?0:float))/unit;
  }
 }
 car.setDamage=(d,condition=d,motion=0)=>{
  if(float!==motion){float=motion;lift()}
  finish(d,condition);
  applyCarbon(condition.carbon??0);
  car.setMotorSeat(condition.motorSeat??0);
  const offset=shellShift(id,d)/shellUnit(id);
  for(let i=0;i<body.length;i++)body[i].position.z=offsets[i]+offset;
  if(flex)flex(d);
  car.bendPickup(d.brush??0);
 };
 car.liftCover=mm=>{raised=mm;lift()};
 car.showChassis=visible=>{
  car.showLeads=visible;
  shade();
  car.syncLeads();
  car.getObjectByName('frame-contact').visible=visible;
  car.getObjectByName('shadow').visible=!visible;
  for(const m of body)m.visible=!visible;
 };
 car.showChassis(false);
}
function assembly(car,id,setup){
 const salon=salon12(id,setup?.frame);
 const f=id==='f132',prod=canDriveClass(id),open=id==='es24',g7=id==='g7';
 const {xs,edge,y,stations}=mounts(id,setup);
 const rear=car.getObjectByName('rear-axle').position;
 const frame=new T.Group();frame.name='chassis';car.add(frame);
 // Reflect the assembled anglewinder across the centreline. This keeps
 // the motor bracket, leads, pinion and spur on the same side as a unit.
 // The inline Formula retains its original crown gear orientation.
 if(!f)frame.scale.z=-1;
 const pair=gearDimensions(id,setup);
 const steel=metal(0xa2a5aa,.61,.38),brass=metal(0xd3a258,.56,.27),ink=metal(0x23252b,.18),
  copper=metal(0xdd7545,.63,.24),titanium=metal(0x71757a,.54,.42),drive=metal(pair?.colour??0xd22362,.055,.4);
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
 const canvas=document.createElement('canvas');
 canvas.width=640;canvas.height=352;
 const ctx=canvas.getContext('2d');
 ctx.translate(320,176);ctx.scale(3.2,3.2);
 ctx.shadowColor='#000';ctx.shadowBlur=12;
 ctx.fillStyle='#0009';
 const lands=f||g7||setup?.drive==='bldc'?null:[];
 buildFrame(id,{lands,setup,add,box,metal,steel,brass,titanium,ink,rod,xs,edge,y,rear,ctx});
 // Indexed batches keep frame blanks first. Stop the brushed finish
 // before adding the axle, motor and other turned parts in the same mesh.
 const blanks=new Map();
 for(const m of [steel,titanium]){
  const stock=batches.get(m);
  if(stock)blanks.set(m,stock.reduce((n,g)=>n+g.attributes.position.count,0));
 }
 const rearSet=car.getObjectByName('rear-wheels').userData.kit;
 const spec=rearSet.spindle?.bearing;
 const bearings=spec&&fitRearBearings({id,frame,car,rear,spec,add,steel,titanium});
 // Frame-only inspection uses the first range of each existing material
 // batch. There is no second mesh or additional race-time draw call.
 const ranges=new Map();
 for(const [m,parts] of batches)ranges.set(m,parts.reduce((n,g)=>n+(g.index??g.attributes.position).count,0));
 const axleRadius=rearSet.axle/(2000*car.scale.y);
 const axleEnd=rearSet.edge-rearSet.rim.width*(rearSet.rim.offset?.48:.28);
 const axle=rearSet.spindle?rearSpindle(rearSet).scale(.001/car.scale.x,.001/car.scale.y,.001/car.scale.z):
  rod(axleRadius,2*axleEnd/(1000*car.scale.z)).scale(car.scale.y/car.scale.x,1,1);
 // A shaft with machined flats or a measurable shim stack must
 // move independently of the bearing frame during inspection.
 const stops=id==='junior24'?axleStops(rearSet):null;
 steelFinish(axle);
 const spindle=stops?combine([axle,...stops.washers.map(({width,z})=>
  sleeve(width>1?1.91:1.86,axleRadius+.025,width).translate(0,0,z))]):axle;
 const movingShaft=(stops||rearSet.spindle?.flats)&&part(frame,'rear-spindle',spindle,steel);
 if(movingShaft){
  movingShaft.position.copy(rear);
  if(stops)movingShaft.userData.stops=stops;
 }else add(steel,axle,rear.x,rear.y,0);
 // Driven gear, with face teeth for the inline Formula transmission.
 const {pinion:count,spur}=setup??drives[id],ratio=spur/count;
 if(setup?.ballast)frame.add(leadPair(ballastPlan(id,setup),metal));
 // Cancel shell stretch in the fixed bearing frame. The gear itself
 // must rotate in a circular XY plane at every tooth angle.
 const bearing=new T.Group();bearing.name='gear-bearing';frame.add(bearing);
 bearing.position.set(rear.x,rear.y,f?2.45:sideGear.plane);
 bearing.scale.x=car.scale.y/car.scale.x;
 const gear=new T.Group();gear.name='driven-gear';bearing.add(gear);
 // Scale the pitch circles and shift the complete motor with the mesh.
 // Production-32 geometry is in shell units before the 3/4 transform.
 const gearMM=1000*car.scale.y;
 const pitch=pair?pair.gear/gearMM:6.25;
 const face=pair?pair.width/gearMM:1.75;
 if(f){
  const teeth=[sleeve(6.55,2.77,.57),sleeve(3.2,2.48,1.42)];
  for(const side of [-1,1]){
   teeth.push(new T.TorusGeometry(6.14,.39,8,64).translate(0,0,.23*side));
   teeth.push(new T.TorusGeometry(3.18,.13,8,48).translate(0,0,.4*side));
  }
  for(let i=0;i<spur;i++)teeth.push(new T.BoxGeometry(1.32,18.3/spur,1.24)
   .translate(5.88,0,-.95).rotateZ(tau*i/spur));
  part(gear,'teeth',combine(teeth),drive);
  part(gear,'collar',sleeve(2.54,axleRadius+.016,3.3,.12),steel);
  part(gear,'grub',new T.CylinderGeometry(.76,.76,.55,6).translate(0,2.4,-1.02),ink);
 }
 if(rearSet.spindle?.flats){
  const face=axleRadius-rearSet.spindle.depth;
  part(gear,'set-screw',new T.CylinderGeometry(.44,.4,2.13-face,16)
   .translate(0,(2.13+face)/2,-1.02),titanium);
 }
 // Folded can around an exposed armature. The angular mount is positioned
 // from the gear mesh so the pinion sits on the shaft even on shorter cars.
 const seat=new T.Group();frame.add(seat);
 const shaft=new T.Group();shaft.name='motor-assembly';seat.add(shaft);
 // Keep the full-size C-can, endbell, brushes and armature in physical
 // millimetres. The rear gear remains in the stretched shell's units.
 const scaleMM=salon?1:gearMM,stretch=car.scale.y/car.scale.x;
 seat.scale.set(stretch,1,car.scale.y/car.scale.z).multiplyScalar(scaleMM/gearMM);
 shaft.userData.mm=scaleMM;
 const pitchRadius=f?5.88/ratio:pair.pinion/scaleMM;
 const centre=(salon?pitch*gearMM:pitch)+pitchRadius;
 // The wider Group 12/16 can needs more rake to clear the rear axle.
 const can=setup?.drive==='bldc'?null:id==='junior24'?group16(setup?.can):id==='prod24'||salon?productionMotor(setup?.can,setup):null;
 const tilt=-shaftAngle(id,setup,pair);
 // Fit between the two rear uprights in the narrower ES-32 chassis.
 // The inline motor moves relative to its fixed flange. Keep the
 // pinion at the crown pitch circle, independent of motor depth.
 const inlineX=f&&setup?.drive==='bldc'?formulaSeat(bellSpec(setup.unit).depth):-25;
 const pinionZ=id==='prod24'&&setup?.drive==='bldc'?bsrPinionZ(bearing.position.z,tilt):f?inlineX-rear.x-5.88:salon?18.7:id==='es32'?15.4:can?18.7:open||g7?16.5:17.5;
 // The narrower Salon pinion runs 0.30 mm inboard of the spur
 // mid-plane. Keep the two pitch circles tangent at the new station.
 const inset=salon?.30:0;
 seat.position.set(f?inlineX:rear.x+(centre-pinionZ*Math.sin(tilt))*seat.scale.x,
  rear.y,f?0:bearing.position.z-(inset+pinionZ*Math.cos(tilt))*seat.scale.z);
 const seatX=seat.position.x,unitX=1000*car.scale.x;
 car.setMotorSeat=mm=>{seat.position.x=seatX+mm/unitX};
 shaft.rotation.y=tilt;
 const falcon=usesFalcon(id,setup?.frame),sealed=hawkClass(id)||falcon,boxed=prod||salon||falcon,x12=can?.group===12;
 const hawk=hawkClass(id)&&setup?.drive!=='bldc'?hawkSpec(setup??{}):null;
 const rotorBlank=can??(setup?.drive!=='bldc'&&rotorSpec(id,setup?.rotor));
 const enamel=metal(rotorBlank?.zhb?.slotted?0x904411:can?.code==='d16'?0x9e572b:hawk?0xb4551d:sealed?0x266c54:x12?(can.arm==='ps'?0xc35627:can.arm==='hand'?0xda8d36:0xc57922):f?0xad531a:0xb54b18,.55,.215);
 const resin=metal(hawk?(hawk.ps?0x0d5363:0xe9c887):falcon?0x292a2e:can?.code==='u'?0xbd345e:x12?0x173968:0x1d1b20,.12,.43);
 const compact=id==='es32';
 const width=sealed?7.45:can?can.diameter/2+.18+(can.magnet?.thickness??3.81)+.58:g7?8.24:open?7.875:compact?7.645/scaleMM:7.55;
 const height=sealed?6.48:can?(can.magnet?.height??13.97)/2+.48:g7?6.096:open?5.45:compact?5.46/scaleMM:5.33;
 const half=falcon?9.35:sealed?10.6:can?9.35:g7?8.12:open?7.75:f?6.98:7.23;
 const motorParts=new Map();
 function motor(m,g,x=0,y=0,z=0){
  if(!motorParts.has(m))motorParts.set(m,[]);
  motorParts.get(m).push(g.translate(x,y,z));
 }
 const mbox=(m,x,y,z,l,h,w)=>motor(m,new T.BoxGeometry(l,h,w),x,y,z);
 const cap=(r,z,w,m)=>motor(m,rod(r,w),0,0,z);
 const armature=new T.Group();armature.name='armature';shaft.add(armature);
 const faceWidth=f?2.83:sealed?1.65:salon?1.16:can?1.54:id==='es32'?1.72:id==='prod24'?2.22:2.50;
 const terminalZ=-half-2.32;
 const bl=setup?.drive==='bldc';
 const axial=axialKit(id,setup??{});
 const shaftR=bl?bellSpec(setup.unit).shaft*.5/scaleMM:falcon?1:prod||salon?1/scaleMM:(setup?.shaft??1.5)*.5/scaleMM;
 // Silhouettes for distant race views use this exact motor seat and gear mesh.
 frame.userData.outline={edge:edge??Math.min(...stations.map(p=>p.edge)),f,scaleMM:gearMM,half,width,height,shaftR,bl,unit:setup?.unit,
  pinionZ,faceWidth,pitchRadius,pitch,face};
 let powerPad,brushPad;
 if(bl){
  powerPad=outrunner({id,setup,rearX:rear.x,shaft,armature,pinionZ,faceWidth,seat,frame,rod,part,combine,metal,steel,titanium,copper,ink,add,collar:sleeve});
 }else{
 // The radial clearance is specified in physical mm. The ES-32
 // shell and its motor seat have different local coordinate scales.
 const rotorRadius=sealed?4.5:rotorBlank.diameter*.5/scaleMM;
 const stack=sealed?half*1.05:rotorBlank.stack/scaleMM;
 const fieldRadius=sealed?4.85:can?rotorRadius+.18:rotorRadius+(setup?.airGap??.2)/scaleMM;
 const pack=can?null:g7?euroField(rotorBlank,setup?.segments??20):id.startsWith('es')?euroField(rotorBlank,setup?.segments??6):
  f&&!sealed?formulaField(rotorBlank,setup?.segments):null;
 const fieldLength=sealed?half*1.72:can?(can.magnet?.length??12.7):stack+.13;
 const poleAngle=boxed?1.05:Math.asin((height-.48)/fieldRadius);
 const field=sealed?titanium:pack?metal(0x716c71,.38,.35):metal(0x363136,.32,.4);
 const strap=boxed?steel:metal(0x87898a,.61,.32);
 const rect=(w,l)=>[[-w,-l],[w,-l],[w,l],[-w,l]];
 if(open||compact&&!salon||g7){
  fitEuroField({pack,shaft,mm:scaleMM,half,pinionZ,bore:fieldRadius*scaleMM,pair,axle:rearSet.axle,part,combine,field,strap,mbox});
 }else for(const s of [-1,1]){
  // Arched field magnets, wrapped in a rolled steel cheek.
  const profile=[],magnet=[];
  for(let i=0;i<=16;i++){
   const t=Math.PI*(i/16-.5);
   profile.push([s*(width-3+3*Math.cos(t)),height*Math.sin(t)]);
   magnet.push([s*(width-3+2.42*Math.cos(t)),(height-.48)*Math.sin(t)]);
  }
  profile.push(...magnet.slice().reverse());
  for(let i=40;i>=0;i--){
   const a=poleAngle*(i/20-1);
   magnet.push([s*fieldRadius*Math.cos(a),fieldRadius*Math.sin(a)]);
  }
  if(can)part(shaft,'ferrite',stamping(magnet,[],fieldLength,.017).rotateX(-Math.PI/2),field).position.z=fieldLength*.5;
  else if(!pack&&boxed)motor(field,stamping(magnet,[],fieldLength,.017).rotateX(-Math.PI/2),0,0,fieldLength*.5);
  else if(!pack){
   const pole=part(shaft,'field-segments',stamping(magnet,[],fieldLength,.017).rotateX(-Math.PI/2),field);
   pole.position.z=fieldLength*.5;pole.userData={side:s,count:1};
  }
  else{
   // Trim the ends to the existing strap, preserve the proportions
   // of the pole cards and grind a concentric cylindrical bore.
   const blocks=[],edge=height-.48,bevel=.014/scaleMM;
   const length=pack.length/scaleMM-2*bevel;
   let y=-edge;
   for(const share of pack.shares){
    const from=y+2.35*bevel;
    y+=2*share*edge;
    const to=y-2.35*bevel;
    const steps=Math.max(4,Math.ceil(share*50)),arc=[];
    const outer=range=>Math.asin(range/edge);
    const inner=range=>Math.asin(range/(fieldRadius+bevel));
    for(let i=0;i<=steps;i++){
     const a=outer(from)+(outer(to)-outer(from))*i/steps;
     arc.push([s*(width-3+2.42*Math.cos(a)-bevel),edge*Math.sin(a)]);
    }
    for(let i=steps;i>=0;i--){
     const a=inner(from)+(inner(to)-inner(from))*i/steps;
     arc.push([s*(fieldRadius+bevel)*Math.cos(a),(fieldRadius+bevel)*Math.sin(a)]);
    }
    blocks.push(stamping(arc,[],length,bevel).rotateX(-Math.PI/2).translate(0,0,length*.5));
   }
   const pole=part(shaft,'field-segments',combine(blocks),field);
   pole.userData={side:s,count:pack.shares.length,code:pack.code};
  }
  // Retain the stamped ends but smooth the rolled wall of the can.
  const shell=x12?x12Cheek(s,width,height,half,can.code):
   steelFinish(toCreasedNormals(stamping(profile,[],half*2,.035),.53).rotateX(-Math.PI/2),caseTag);
  if(can)part(shaft,'can-cheek',shell,strap).position.z=half;
  else if(boxed)motor(strap,shell,0,0,half);
  else{
   const cheek=part(shaft,'field-strap',shell,strap);
   cheek.position.z=half;cheek.userData.side=s;
  }
  if(falcon){
   // Continuous crimped shell on the ZHB. The brush end faces the flag.
   mbox(steel,0,s*(height-.24),0,2*width-5.8,.48,2*half);
   for(const a of [-1,1])mbox(titanium,a*3.13,s*height,-half+1,1.38,.14,1.48);
  }else if(prod||salon){
   // Production: the width of the window and weight relief at the
   // ends of the bridge vary between Cahoza O, U, UL and SpeedFX.
   const radius=sealed?2.69:x12?5.7:3.85;
   const length=sealed?4.7:x12?5.78:4.15;
   const vent=[];
   for(const a of [1,-1])for(let i=0;i<=10;i++){
    const t=Math.PI*i/10;
    const x=Math.cos(t);
    vent.push(sealed?[a*radius*Math.cbrt(x),a*(length+1.05*Math.cbrt(Math.sin(t)))]:[a*radius*x,a*(length+1.85*Math.sin(t))]);
   }
   const holes=[vent];
   if(can?.code==='u'||can?.code==='ul'){
    const d=can.code==='ul'?3.88:2.9;
    for(const side of [-1,1])for(const end of [-1,1]){
     const a=side*6.92,b=end*(half-.48);
     holes.push([[a,b],[a-side*d,b],[a,b-end*d]]);
    }
   }
   const plate=stamping(rect(width-2.95,half),holes,.46,.045);
   // The stamped window extends from y=0 to +0.46 before bevels.
   // Keep the full-size Salon can flush on the two magnet cheeks.
   if(can)part(shaft,'can-window',plate,steel).position.y=salon?(s>0?height-.46:-height):s*height-.23;
   else motor(steel,plate,0,s*height-.23,0);
  }
  if(!boxed||hawk&&s<0)continue;
  const end=s*half;
  const hole=s<0?2.54:axial?axial.drive.od*.5/scaleMM+.035:0;
  const aperture=Array.from({length:36},(_,i)=>[hole*Math.cos(i*tau/36),hole*Math.sin(i*tau/36)]);
  if(can){
   const outline=rect(width-2.5,height);
   const ports=[aperture];
   for(const a of [-1,1]){
    ports.push([[a*3.4,-5.85],[a*7.37,-5.85],[a*7.37,1.36],[a*4,-1.43]]);
    if(x12)ports.push([[a*.93,3.53],[a*2.39,4.6],[a*6.7,6.53],[a*.93,6.53]]);
   }
   const cover=stamping(outline,ports,.76,.045).rotateX(-Math.PI/2);
   motor(s<0?resin:steel,cover,0,0,end+.38);
  }else if(hawk){
   motor(steel,stamping(rect(width-2.5,height),[aperture],.67,.025).rotateX(-Math.PI/2),0,0,end+.335);
  }else mbox(s<0?resin:steel,0,0,end,2*width-5,2*height,.67);
  for(const a of [-1,1]){
   mbox(steel,a*(width-3.1),0,end,1.3,2*height,1);
   motor(steel,rod(.74,.97),a*3.47,3.55,end);
   motor(ink,rod(.41,1.04),a*3.47,3.55,end);
  }
 }
 if(hawk){
  armature.userData.rotor=hawk.rotor;
  brushPad=hawkBell({shaft,half,shaftR,steel,ink,brass,copper,resin,metal,rod,part,combine,sleeve,socketR:axial.cover.od/2/scaleMM,spec:hawk,brushes:brushKit(id,setup??{})});
 }else if(!boxed)brushPad=openBell({id,shaft,half,wing:g7?pack.can:null,cover:axial.cover,coverR:axial.cover.od/2/scaleMM,driveR:axial.drive.od/2/scaleMM,steel,brass,ink,copper,metal,rod,part,motor,mbox});
 // Terminate the shaft at the pinion rather than inside the rear tyre.
 const tip=pinionZ+faceWidth/2+.045;
 const back=axial?fitBearings({k:axial,shaft,armature,half,mm:scaleMM,steel,brass,ink,metal,sleeve,part,combine,hawk})/scaleMM:-half-5;
 const spindle=part(shaft,'motor-spindle',steelFinish(rod(shaftR,tip-back)),steel);
 armature.position.z=(axial?.shift??0)/1000/scaleMM;
 spindle.position.z=(tip+back)/2+armature.position.z;
 if(!axial){
  cap(3.42,half+.58,1.15,steel);
  cap(2.15,half+1.26,1.24,brass);
  cap(1.33,half+2,1.38,titanium);
 }
 part(armature,'commutator',brushTrack(rod(2.39,3)),copper).position.z=-half-1.6;
 if(!axial){
  cap(boxed?3.23:2.61,-half-3.68,1.02,boxed?resin:steel);
  cap(1.64,-half-4.12,1.5,brass);
 }
 // Individual winding bundles wrap the laminated poles. Their angular
 // position follows the pinion rather than the slower rear axle.
 const phase=(can?.timing??setup?.timing??0)*Math.PI/180;
 const winding={radius:rotorRadius,stack,z:-half-.1,phase,x12};
 const {coils,leads,tie}=armatureCopper(winding);
 const laminations=[rod(2.18,stack)];
 const shaftScale=rotorRadius/4.5;
 const poleHalf=x12?.68:.47;
 // The slotted S-arm in the shop photo has a red surface finish.
 // Relief width and balance marks are estimated from that side view.
 const slot=rotorBlank?.zhb?.slotted?0.72/scaleMM:0;
 const varnish=slot||f&&!sealed?metal(0x9c1124,.43,.24):x12?metal(can.arm==='ps'?0x235e68:can.arm==='hand'?0x66162c:0x9b2031,.35,.22):null;
 if(x12)armature.userData.rotor=can.label;
 if(rotorBlank?.zhb)armature.userData.rotor=rotorBlank.name;
 for(let i=0;i<3;i++){
  const t=(i+.5)*tau/3;
  // The edges of a rectangular pole shoe would sweep through the
  // magnet tips. Machine the outside to a constant radius instead.
  const shoe=[];
  for(const sign of [1,-1])for(let n=0;n<=16;n++){
   const a=sign*poleHalf*(n/8-1),r=sign>0?rotorRadius-.015:3.26*shaftScale;
   shoe.push([r*Math.sin(a),r*Math.cos(a)]);
  }
  const depth=slot?(stack-slot)/2:stack;
  for(const end of slot?[-slot/2,stack/2]:[stack/2]){
   const cap=stamping(shoe,[],depth-.03,.015).rotateX(-Math.PI/2).translate(0,0,end-.015).rotateZ(t);
   if(slot){
    // Occlusion inside the narrow relief between the two red shoes.
    // The recess stays open, including the view from the shaft end.
    const {position:p,uv,normal:n}=cap.attributes;
    for(let k=0;k<p.count;k++){
     if(Math.abs(p.getZ(k))<=slot/2+.03&&Math.abs(n.getZ(k))>.5)uv.setXY(k,varnishTag,.08);
    }
   }
   cap.setIndex(Array.from({length:cap.attributes.position.count},(_,i)=>i));
   laminations.push(cap);
  }
  const web=new T.BoxGeometry(1.82*shaftScale,2.1*shaftScale,stack-.04).translate(0,2.86*shaftScale,0).rotateZ(t);
  if(slot){
   const {uv}=web.attributes;
   for(let j=0;j<uv.count;j++)uv.setXY(j,varnishTag,.17);
  }
  laminations.push(web);
 }
 part(armature,'winding',mergeGeometries([...coils,...leads]),enamel).userData.blank=winding;
 part(armature,'poles',mergeGeometries(laminations),varnish??(hawk&&!hawk.replacement?metal(0x456148,.41):titanium));
 {
  // Laminations along each exposed pole and the commutator segment gaps.
  const plates=[],slots=[],slit=x12||!boxed;
  const surface=rotorRadius+(x12?.016:-.007);
  for(let j=0;j<3;j++){
   const a=tau*(j+.5)/3;
   const layers=Math.floor((stack/2-.05)/.317);
   for(let i=-layers;i<=layers;i++){
    if(slot&&Math.abs(i*.317)<slot/2+.055)continue;
    plates.push(new T.CylinderGeometry(surface,surface,x12?.065:.047,x12?32:16,1,true,Math.PI-poleHalf+.02,2*poleHalf-.04)
     .rotateX(Math.PI/2).translate(0,0,i*.317).rotateZ(a));
   }
   if(slot&&j===0){
    // Balance marks stay on one pole. Curve them onto the two shoes
    // and batch with the existing dark seams, clear of the magnets.
    for(const sign of [-1,1]){
     const disc=new T.CircleGeometry((sign<0?.29:.48)/scaleMM,24);
     const p=disc.attributes.position;
     for(let k=0;k<p.count;k++){
      const angle=p.getX(k)/surface;
      p.setXYZ(k,Math.sin(angle)*(surface+.015),Math.cos(angle)*(surface+.015),sign*stack*.275-p.getY(k));
     }
     disc.computeVertexNormals();
     plates.push(disc.rotateZ(a));
    }
   }
   slots.push(new T.BoxGeometry(.14,.16,slit?3.03:2.69).translate(0,2.325,-half-1.6).rotateZ(a));
   if(slit)slots.push(new T.BoxGeometry(.14,.92,.07).translate(0,1.94,-half-3.1).rotateZ(a));
  }
  part(armature,'laminations',combine(plates),ink);
  // A single sleeve under the lead ends in race views. The stand
  // substitutes the individual tabs and lashing for this batch.
  slots.push(rod(tie,.76).translate(0,0,winding.z+.57),rod(1.89,-winding.z).translate(0,0,winding.z/2));
  part(armature,'segments',mergeGeometries(slots),ink).rotation.z=phase;
  if(boxed&&!hawk)for(const s of [-1,1]){
   motor(brass,rod(.84,.92),s*3.47,3.55,-half-.31);
   motor(ink,new T.BoxGeometry(1.25,.23,.09).rotateZ(s*.6),s*3.47,3.55,-half-.79);
  }

 }
 if(falcon)for(const s of [-1,1])mbox(brass,s*4,1.3,terminalZ,1.58,2,4.7);
 if(!hawk&&!sealed){
  const lug=fitBrushes({shaft,half,steel,ink,brass,copper,resin,metal,rod,part,combine,spec:brushKit(id,setup??{}),boxed});
  if(boxed)brushPad=lug;
 }
 // Keep one draw per material in the race. A loose motor on the
 // workbench should not take the chassis saddle with it.
 const detached=new Map();
 if(!boxed)for(const [mat,list] of motorParts){
  const indices=list.reduce((n,g)=>n+(g.index??g.attributes.position).count,0);
  detached.set(mat,indices);
 }
 // The in-line motor and the wing car have their own brackets.
 if(lands){
  const housing=open||compact&&!salon?euroHousing(pack):null;
  fitSolderJoints({shaft,seat,half,width,height,housing,stock:lands,steel,motor});
 }else for(const s of [-1,1]){
  const baseY=((g7?wingSeat(setup?.frame)+.74:1.96)-rear.y)*gearMM/scaleMM;
  const z=s*(half+.76);
  mbox(titanium,0,baseY,z,12.8,.64,g7?1.44:4.48);
  for(const a of [-1,1]){
   mbox(steel,a*4.75,(baseY+1)/2,z,2.21,1-baseY,.76);
   motor(brass,rod(.81,1.52),a*4.75,-1.62,z);
  }
  if(falcon){
   for(const a of [-1,1])mbox(steel,a*8.02,baseY+.53,z,5.1,.75,2.4);
  }else if(f)mbox(steel,0,baseY-.36,z,28,.76,2.55);
  else{
   const foot=wingFoot(seat,tilt,9,s*(half-.06));
   motor(steel,stamping(foot,[],.72,.02),0,baseY-.72,0);
  }
 }
 for(const [m,geos] of motorParts){
  const item=part(shaft,'motor',combine(geos),m);
  if(m===steel&&shaft.userData.fillets){
   item.userData.beforeSolder=item.geometry.index.count-geos.at(-1).index.count-geos.at(-2).index.count;
  }
  if(!boxed)item.userData.motorIndices=detached.get(m)??0;
 }
 }
 const pinion=new T.Group();pinion.name='drive-pinion';pinion.position.z=pinionZ+armature.position.z;shaft.add(pinion);
 if(f){
  const root=Math.max(shaftR+.06,pitchRadius-.33);
  const cogs=[sleeve(root+.085,shaftR+.01,faceWidth-.03)];
  const blank=crownTooth(pitchRadius,.286,.33,faceWidth,root);
  for(let i=0;i<count;i++)cogs.push(blank.clone().rotateZ(tau*i/count));
  part(pinion,'pinion',combine(cogs),brass);
 }else{
  const cut=runningPair({pair,count,spur,rake:-tilt,inset,shaft:shaftR,faceWidth,
   unit:gearMM,motorUnit:scaleMM,zUnit:1000*car.scale.z,prod});
  part(gear,'teeth',cut.teeth,drive).position.z=cut.offset;
  const hub=gearHub(axleRadius+.016,prod?sideGear.offset-sideGear.width/2:-1.65,
   prod?sideGear.offset+sideGear.width/2:1.65,prod);
  part(gear,'collar',hub.collar,steel);
  part(gear,'grub',hub.grub,ink);
  part(pinion,'pinion',cut.pinion,prod?brass:steel);
 }
 // Guide plate, paired braids and silicone lead wires.
 const guide=pivotMM(id,setup?.frame)+5;
 pickups(car,guide,metal,open);
 const fitLead=leadMotion(car,frame,car.guide,f);
 const lug=contactCentre/(1000*car.scale.z);
 const jacket=open?metal(0xffc913,.042,.28):ink;
 if(open){
  const blue=metal(0x1346bd,.59,.22);
  add(blue,new T.CylinderGeometry(4.5,4.7,2.5,32),64,4,0);
  add(steel,new T.CylinderGeometry(2.59,2.59,.41,32),64,5.25,0);
  for(let i=0;i<6;i++)add(ink,new T.CylinderGeometry(.56,.56,.27,14),
   64+3.54*Math.cos(tau*i/6),5.18,3.54*Math.sin(tau*i/6));
  // Cable ties and the small stop on the sliding centre rail.
  for(const [x,z] of [[-15,-2.62],[3,0],[43,0]]){
   const sleeve=new T.CylinderGeometry(1.23,1.23,x<0?2.45:.74,24).rotateZ(Math.PI/2).scale(1,1,1.91);
   add(x<0?metal(0xc22515,.09):titanium,sleeve,x,x<0?5.4:3.72,z);
  }
  // The transverse stop rests on the two rear keepers of the centre blade.
  add(steel,rod(.74,6.05),-23,2.95,0);
  for(const s of [-1,1]){
   add(steel,rod(2.18,.4),rear.x,rear.y,11.38*s);
   add(titanium,rod(1.97,.28),rear.x,rear.y,11.12*s);
   add(steel,rod(1.43,1.28),rear.x,rear.y,10.4*s);
   add(steel,new T.TorusGeometry(2.58,.15,9,38),rear.x,rear.y,13.07*s);
  }
 }else{
  const nut=metal(prod?0x175286:0xb37726,.48,.27);
  add(nut,new T.CylinderGeometry(4.42,4.59,2.49,prod?28:6),guide-5,4,0);
  add(steel,new T.TorusGeometry(2.43,.2,8,32).rotateX(Math.PI/2),guide-5,5.25,0);
  for(let i=0;i<6;i++)add(ink,new T.CylinderGeometry(.42,.42,.18,12),
   guide-5+3.38*Math.cos(tau*i/6),5.24,3.38*Math.sin(tau*i/6));
  if(!prod)for(const s of [-1,1]){
   const z=s*(f?14:13);
   add(steel,new T.TorusGeometry(2.29,.19,8,32),rear.x,rear.y,z);
   add(brass,rod(1.91,.54),rear.x,rear.y,z+.44*s);
  }
 }
 bolt(guide-5,5.5,0);
 for(const s of [-1,1]){
  // Insulated leads loop over the side pans, with slack for chassis flex.
  const end=bl?powerPad(s):(brushPad?brushPad(s):new T.Vector3(s*(sealed?4:5.25),sealed?1.7:4,terminalZ-.9))
    .applyEuler(shaft.rotation).multiply(seat.scale).add(seat.position);
  add(steel,new T.SphereGeometry(bl&&setup.board&&setup.board!=='club'?.91:1.31,12,8),end.x,end.y,end.z);
  const points=[end];
  const point=(x,h,z)=>points.push(new T.Vector3(x,h,z*s));
  // Take up the Formula slack behind the front upright. Both motor
  // types run inside the stub shaft and the projecting bushing.
  const formulaLoop=()=>{
   if(bl)point(26,3.98,3.72);
   point(30,4.25,9.93);point(34.1,4.65,14.4);point(42,4.41,6.26);
   point(50,4.75,9.78);point(53.42,4.69,8.5);point(guide,4.63,lug);
  };
  if(bl){
   if(setup.board&&setup.board!=='club')point(end.x+2.55,end.y+1.21,Math.abs(end.z)*.81);
   else point(22,4.28,2.48);
   if(f)formulaLoop();
   else{
    point(guide-23,4.19,2.52);point(guide-15,4.8,12.25);point(guide-10,4.87,15.75);
    point(guide-4,4.72,12.94);point(guide,4.63,lug);
   }
  }else if(g7){
   point(-23,6,2.1-3*s);point(-13,4.6,1.08);point(12,4.26,1.08);
   point(guide-24,4.26,1.2);point(guide-15,4.51,12);point(guide-10,4.6,15.6);
   point(guide-4,4.66,12.8);point(guide,4.63,lug);
  }else if(open){
   point(-29,7.2,-6*s);point(-20,5.86,1.22-4*s);
   point(-15,5.4,1.04-2.62*s);point(3,3.72,1.04);
   point(27,3.72,1.06);point(43,3.72,1.11);
   point(48,4.1,3.71);point(51,4.54,12.5);point(57,4.55,17.5);
   point(64,4.28,12.68);point(guide,4.63,lug);
  }else{
   if(salon){
    // Both terminals face the same pan. Bring both leads inboard of
    // the front pin and run them either side of the centre spring.
    point(-12,7.88,-9*s+2.7);point(-5,5.8,2.4);point(12,4.4,1.8);
    point(28,4.95,2.1);point(39,4.31,2.4);
   }else if(prod){
    // Twin leads run together along the centre rail before the guide loop.
    point(-22,6.48,1.08-6*s);point(-9,4.51,1.06-3*s);
    point(12,3.96,1.06);point(38,3.86,1.07);
    add(titanium,new T.TorusGeometry(1.02,.16,8,16).rotateY(Math.PI/2),12,3.96,1.06*s);
   }else{
    if(!f&&s<0)point(-23,7.1,16);
    if(!f&&s>0)point(-14,8,-9);
    const r=f?7.55:10.72;
    point(-3,5.81,3);
    for(let j=0;j<=16;j++){
     const t=tau*j/16;
     point(7+(r+.68)*Math.sin(t)+s*(1-Math.cos(t)),5.58-2.34*j/16,3.1+r*(1-Math.cos(t)));
    }
    point(27,3,2.4);
   }
   if(f)formulaLoop();
   else{
    point(guide-20,4.7,5);point(guide-14,5.42,12.53);
    point(guide-9,5.7,16.1);point(guide-4,5.49,13.03);
    point(guide,4.63,lug);
   }
  }
  const path=new T.CatmullRomCurve3(points);
  const cable=new T.TubeGeometry(path,points.length*7,.86,9,false);
  cable.userData.lead=path.getLength();
  cable.userData.longLoop=open&&!bl;
  add(!open&&s>0?metal(0xb7231c,.08):jacket,cable,0,0,0);
 }
 for(const [material,geos] of batches){
  const finish=blanks.has(material)?metal(material.color,material.metalness,material.roughness,blanks.get(material)):material;
  const mesh=part(frame,'hardware',combine(geos),finish);
  if(material===brass&&rearSet.spindle?.bush){
   // Keep the bronze distinct on the brass Parma pan with one draw call.
   const rgb=new Float32Array(mesh.geometry.attributes.position.count*3).fill(1);
   let offset=0;
   for(const g of geos){
    if(g.userData.bronze)rgb.set(g.userData.bronze,offset);
    offset+=g.attributes.position.count*3;
   }
   mesh.geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
   // The motor brushes and pinion still use plain brass without RGB data.
   mesh.material=metal(brass.color,brass.metalness,brass.roughness);
   mesh.material.vertexColors=true;
  }
  // Insulated leads are last in the black, red or yellow batches.
  if(geos.at(-1).userData.lead){
   fitLead(mesh,geos);
   mesh.userData.beforeLeads=geos.reduce((n,g)=>n+(g.userData.lead?0:g.index.count),0);
  }
  mesh.userData.frameCount=ranges.get(material)??0;
  // On Production and ES the spindle immediately follows the frame in the steel
  // batch. Include it only when the bench is showing the assembled bridge.
  if(material===steel&&rearSet.spindle&&!movingShaft)mesh.userData.spindleCount=axle.index.count;
 }
 // Separate soft contact patches follow the exposed metalwork.
 for(const s of [-1,1]){
  ctx.fillRect(rear.x-7,s*(f?25:30)-8,14,16);
  if(f)ctx.fillRect(37,s*30-3,12,6);
 }
 ctx.fillRect(rear.x-1,-15,21,30);
 ctx.fillRect(guide-7,-7,14,14);
 const shade=part(car,'frame-contact',new T.PlaneGeometry(200,110),
  new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.66}));
 shade.rotation.x=-Math.PI/2;shade.position.y=.12;
 const rotor=car.getObjectByName('rear-wheels');
 const moving=[];
 if(axial)for(const side of ['cover','drive']){
  const bearing=shaft.getObjectByName(side+'-bearing');
  for(const item of bearing.children){
   if(item.name==='inner-race')moving.push([item,1]);
   if(item.name==='balls'||item.name==='cage')moving.push([item,bearing.userData.orbit]);
  }
 }
 const move=car.setWheelTravel;
 car.setWheelTravel=(distance,roll,gauge)=>{
  move(distance,roll);
  // Only the hand gauge resolves the pitch-circle eccentricity.
  // Never alias this at racing speed or displace the tyre contacts.
  gear.position.x=gauge?gauge.offset/gearMM:0;
  gear.position.y=gauge?gauge.vertical/gearMM:0;
  gear.rotation.z=rotor.rotation.z;
  if(movingShaft)movingShaft.rotation.z=rotor.rotation.z;
  if(bearings){
   const {inner,cages}=bearings;
   inner.rotation.z=rotor.rotation.z;
   if(cages)cages.rotation.z=-(distance/rotor.userData.radius*cages.userData.orbit)%tau;
  }
  const rotation=(distance/rotor.userData.radius*ratio+(gauge?.rock??0))*pinionDirection(id);
  armature.rotation.z=pinion.rotation.z=rotation%tau;
  for(const [item,fraction] of moving)item.rotation.z=rotation*fraction%tau;
 };
 return frame;
}
