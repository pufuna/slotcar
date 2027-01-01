import * as T from 'three';
import {openArmDetails} from './armature-view.js';
import {stamping} from './frame.js';

// Local coordinates in mm, +X along the brush from the copper outward,
// -Z towards the mechanic. The tips are lapped to the commutator radius.
const tau=2*Math.PI;
const box=(x,y,z,l,h,w)=>new T.BoxGeometry(l,h,w).translate(x,y,z);
const face=(shape,openings,h,z)=>stamping(shape,openings,h,.018).rotateX(-Math.PI/2).translate(0,0,z);
const line=(points,r,steps=24)=>new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),steps,r,7);
export function carbonBlock(end,half,depth,groove){
 const outline=[[end,-half]];
 if(groove)outline.push([end,-.58],[end-.32,-.53],[end-.32,-.24],[end,-.19]);
 outline.push([end,half]);
 for(let i=0;i<=24;i++){
  const y=half*(1-i/12);
  outline.push([Math.sqrt(2.435**2-y*y),y]);
 }
 return face(outline,[],depth,depth/2);
}

// The remaining useful stroke is an estimate, not the length of the
// entire block. Keep a stub in the guide and the lapped face on the copper.
const stroke=tip=>(tip-2.44)*.37;
export function slidingPart(mesh,tip,kind){
 const geo=mesh.geometry,p=geo.attributes.position;
 const dx=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i);
  // Hawk combines mirrored sides. Other motors mirror the whole mesh.
  // Keep the coil, soldered end and contact face fixed. The last .4 mm
  // (including the shunt notch) travels as one piece with the spring tip.
  const share=kind==='carbon'?(Math.abs(x)-2.46)/(tip-.40-2.46):
   kind==='spring'?(2.29-y)/1.82:(y+1.47)/.80;
  dx[3*i]=-Math.sign(x)*stroke(tip)*T.MathUtils.clamp(share,0,1);
 }
 geo.morphTargetsRelative=true;
 geo.morphAttributes.position=[new T.BufferAttribute(dx,3)];
 mesh.updateMorphTargets();
 mesh.userData.slidingBrush=true;
 return mesh;
}
export function brushMotion(root){
 const parts=[];
 root.traverse(o=>{if(o.userData.slidingBrush)parts.push(o.morphTargetInfluences)});
 return wear=>{
  const amount=T.MathUtils.clamp(wear,0,1);
  for(const weights of parts)weights[0]=amount;
 };
}

// One folded strip, open at both ends. Leave enough overhang for the
// spring and shunt even at the service limit. Section in Y,Z, run along X.
export function foldedHood(tip,half=.92){
 const outline=[];
 function bend(side,r,reverse){
  for(let i=0;i<=5;i++){
   const a=(reverse?5-i:i)*Math.PI/10;
   outline.push([side*(half-.19+r*Math.cos(a)),-.84-r*Math.sin(a)]);
  }
 }
 outline.push([half+.16,.91]);
 bend(1,.35,false);bend(-1,.35,true);
 outline.push([-half-.16,.91],[-half,.91]);
 bend(-1,.19,false);bend(1,.19,true);
 outline.push([half,.91]);
 const end=tip-stroke(tip)-.24;
 return stamping(outline,[],end-2.69,.014).rotateZ(Math.PI/2).translate(end,0,0);
}

export function shuntBraid(path){
 const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
 const frames=curve.computeFrenetFrames(36,false),strands=[];
 // Two alternating lays cross over and under, with the same solder point.
 for(let j=0;j<6;j++){
  const points=[];
  for(let i=0;i<=36;i++){
   const a=tau*(j/6+(j%2?1:-1)*i/18),r=.134+.03*Math.cos(i*Math.PI/3+j*Math.PI);
   points.push(curve.getPointAt(i/36).addScaledVector(frames.normals[i],r*Math.sin(a))
    .addScaledVector(frames.binormals[i],r*Math.cos(a)));
  }
  strands.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),40,.062,5));
 }
 return strands;
}

const circle=(x,y,r,n=20)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(tau*i/n),y+r*Math.sin(tau*i/n)]);
// The slit is cut across a pair of semicircular cheeks, exposing the seat.
export function screwHead(x,y,z,r,angle){
 const cheeks=[];
 for(const a of [angle,angle+Math.PI]){
  const arc=[];
  for(let i=0;i<=12;i++){
   const theta=a+.16+(Math.PI-.32)*i/12;
   arc.push([x+r*Math.cos(theta),y+r*Math.sin(theta)]);
  }
  cheeks.push(face(arc,[],.15,z));
 }
 return cheeks;
}

// The stationary brushes, hoods and springs ride on the endbell.
// A shunt joins a terminal to the outer end of the carbon, clear of the rotor.
export function fitBrushes({shaft,half,steel,ink,brass,copper,resin,metal,rod,part,combine,spec,boxed}){
 const z=-half-1.6;
 const silver=metal(0xced0d2,.73,.23),bronze=metal(0xbc802d,.61,.27);
 const wireMetal=spec.spring==='c255'||spec.spring==='c160'?silver:
  spec.spring==='cam'?metal(0x665057,.45,.27):steel;
 const carbon=spec.soft?metal(0x343338,.21,.65):ink;
 const height=boxed?4.63:4.15,post=boxed?4.07:2.86;
 const tip=(boxed?6.74:5.54)-(spec.short?.43:0);
 const radius=boxed?1.14:1.04;
 for(const sign of [-1,1]){
  const angle=boxed?0:sign*Math.PI/2;
  const x=boxed?sign:1;
  function fit(name,material,geos){
   const item=part(shaft,'brush-'+name,combine(geos),material);
   item.position.z=z;item.rotation.z=angle;
   if(x<0)item.scale.x=-1;
   item.userData.brushEnd=true;
   return item;
  }
  const cylinder=(r,l,dx,dy,dz)=>rod(r,l).translate(dx,dy,dz);
  const end=tip-stroke(tip)-.24,at=(2.69+end)/2;
  const flanges=[],hardware=[];
  for(const a of [-1,1]){
   const cx=at+.08,cy=a*1.72;
   const blank=[[2.69,.92],[end,.92],[end+.12,1.88],[end-.26,2.29],[3,2.29],[2.69,2]]
    .map(([u,v])=>[u,a*v]);
   flanges.push(face(blank,[circle(cx,cy,.25,12)],.16,1.04));
   hardware.push(cylinder(.46,.13,cx,cy,.8),...screwHead(cx,cy,.74,.39,sign*.77+a*.38));
  }
  fit('hood',brass,[foldedHood(tip),...flanges]);
  fit('terminal',bronze,[face([[2.7,-2.08],[3,-2.32],[end+.31,-2.32],[end+.45,-1.23],
    [end+.29,2.01],[end,2.32],[3,2.32],[2.7,2.05]],[],.14,1.21)]);
  fit('screws',steel,hardware);
  const mixed=spec.carbon==='mixed';
  const block=fit('carbon',mixed&&sign<0?metal(0x363438,.24,.68):carbon,[carbonBlock(tip,.86,1.96,spec.groove)]);
  slidingPart(block,tip,'carbon');
  if(mixed)block.userData.grade=sign<0?'ProSlot (−)':'Big Foot (+)';
  const foot=boxed?resin:ink;
  const shelf=end+.56;
  fit('base',foot,[face([[2.68,-1.99],[3.1,-2.42],[shelf-.42,-2.42],[shelf,-2],
   [shelf,2.31],[post+.92,height],[post-.94,height],[post-.96,2.86],[2.68,1.96]],[],.34,1.58),
   cylinder(radius+.19,.39,post,height,1.38),
   cylinder(.23,.71,post-.96,height+radius-.36,1.02)]);
  const cup=boxed?brass:metal(sign<0?0x903323:0x274b78,.52);
  fit('cup',cup,[cylinder(radius-.19,2.38,post,height,.03),cylinder(radius+.15,.23,post,height,1.09),
   new T.TorusGeometry(radius-.17,.13,8,28).translate(post,height,-1.21)]);
  fit('post',silver,[cylinder(.6,.15,post,height,-1.24),
   ...screwHead(post,height,-1.31,.53,sign*.45)]);
  fit('slot',ink,[cylinder(.7,.04,post,height,-1.17)]);
  // One fixed end bears on the stop. The opposite end bends down to
  // the exposed back of the brush, past the open mouth of the hood.
  const points=[[post-1.29,height+radius-.54,.86],[post-1.29,height+radius,.86],[post-.59,height+radius,.86]];
  const n=spec.turns*18+5;
  for(let i=0;i<=n;i++){
   const a=Math.PI/2-(spec.turns+.25)*tau*i/n;
   points.push([post+radius*Math.cos(a),height+radius*Math.sin(a),.84-1.72*i/n]);
  }
  points.push([post+radius+.11,height-.68,-.92]);
  if(boxed)points.push([tip+.06,3.54,-1.78],[tip+.21,2.38,-1.81]);
  points.push([tip+.12,1.47,-.82],
   [tip+.11,.29,-.58],[tip+.11,.22,.46]);
  const spring=fit('spring',wireMetal,[line(points,spec.spring==='c255'?.124:.108,n+24)]);
  spring.userData.turns=spec.turns;
  slidingPart(spring,tip,'spring');
  if(spec.wire){
   const from=tip-(spec.groove?.24:0);
   const strands=shuntBraid([[from,-.4,-.54],[tip+.44,-.58,-1.05],
    [tip+.48,-1.42,-1.4],[end+.78,-1.9,-1.01],[end+.33,-1.76,.86]]);
   slidingPart(fit('shunt',spec.shunts==='silver'?silver:copper,strands),tip,'shunt');
   fit('solder',silver,[new T.SphereGeometry(.38,16,10).scale(1,1,1.25).translate(end+.29,-1.76,.87)]);
  }
  if(boxed){
   fit('lug',copper,[box(4.79,2.46,.75,1.68,1.12,.42),
    face([[4.99,2.41],[5.53,2.41],[5.67,2.59],[5.67,3.19],[4.99,3.19]],
     [circle(5.33,2.86,.19,12)],2.55,.88)]);
  }
 }
 return s=>new T.Vector3(s*5.31,3.12,z-1.58);
}

// Inspection on the work plate. Use the actual car geometry, without
// moving or disposing the racing car's parts. Look from the bearing side.
export function brushDisplay(car,uncovered=false){
 const assembly=car.getObjectByName('motor-assembly'),arm=assembly.getObjectByName('armature');
 const comm=arm.getObjectByName('commutator'),z=comm.position.z;
 const group=new T.Group(),owned=[];
 const ink=arm.getObjectByName('segments').material;
 const steel=assembly.getObjectByName('motor-spindle').material;
 const brass=comm.material;
 function copy(o){
  const piece=o.clone();piece.position.z-=z;
  group.add(piece);return piece;
 }
 const hawk=assembly.getObjectByName('hawk-endbell');
 if(hawk){
  const bell=copy(hawk);
  const seat=assembly.getObjectByName('cover-bearing');
  if(seat)copy(seat).visible=!uncovered;
  bell.getObjectByName('hawk-hoods').visible=!uncovered;
  bell.getObjectByName('hawk-resin').visible=!uncovered;
  bell.getObjectByName('hawk-bushing').visible=!uncovered;
 }else{
  for(const item of assembly.children)if(item.userData.brushEnd){
   if(uncovered&&item.name==='brush-hood')continue;
   copy(item);
  }
 }
 // Make the same three individual copper sectors as the armature view.
 const rotor=new T.Group(),c=comm.clone(),gaps=arm.getObjectByName('segments').clone();
 c.position.z=arm.position.z;
 rotor.add(c,gaps);owned.push(...openArmDetails(rotor));
 gaps.removeFromParent();group.add(rotor);
 const add=(name,g,m)=>{
  const o=new T.Mesh(g,m);o.name=name;o.castShadow=true;o.receiveShadow=true;
  group.add(o);owned.push(g);
 };
 const rod=(r,h)=>new T.CylinderGeometry(r,r,h,48).rotateX(Math.PI/2);
 // The blue block carries a steel register and two recessed fasteners.
 const support=new T.MeshStandardMaterial({color:0x264f69,metalness:.43,roughness:.36});
 const hole=(x,r)=>circle(x,0,r,32);
 const outline=[[-10.6,-5.7],[-9,-7.3],[9,-7.3],[10.6,-5.7],[10.6,5.7],[9,7.3],[-9,7.3],[-10.6,5.7]];
 add('fixture',face(outline,[hole(0,2.7),hole(9.14,.97),hole(-9.14,.97)],2.55,4.2),support);
 add('foot',box(0,0,4.42,20.2,12.9,.45),ink);
 for(const x of [-9.14,9.14]){
  add('hex-seat',face(hole(x,.86),[circle(x,0,.42,6)],.55,2.27),steel);
  add('hex-socket',rod(.87,2.04).translate(x,0,3.29),ink);
 }
 add('bore',rod(2.57,2.75).translate(0,0,2.87),ink);
 add('comm-end',rod(1.48,.24).translate(0,0,-1.62+arm.position.z),ink);
 add('washer',new T.TorusGeometry(1.18,.12,8,36).translate(0,0,-1.81+arm.position.z),brass);
 const axle=assembly.getObjectByName('motor-spindle').geometry;
 axle.computeBoundingBox();
 add('shaft',rod(axle.boundingBox.max.x,6.14),steel);
 group.rotation.x=Math.PI/2;group.scale.setScalar(car.scale.y*assembly.parent.scale.y);
 return {group,wear:brushMotion(group),floor:-4.65*group.scale.y,dispose(){for(const g of owned)g.dispose();support.dispose()}};
}
