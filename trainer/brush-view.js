import * as T from 'three';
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

// The stationary brushes, hoods and springs ride on the endbell.
// A shunt joins a terminal to the outer end of the carbon, clear of the rotor.
export function fitBrushes({shaft,half,steel,ink,brass,copper,resin,metal,rod,part,combine,spec,boxed}){
 const z=-half-1.6;
 const silver=metal(0xced0d2,.73,.23),bronze=metal(0xbc802d,.61,.27);
 const wireMetal=spec.spring==='c255'||spec.spring==='c160'?silver:
  spec.spring==='cam'?metal(0x665057,.45,.27):steel;
 const carbon=spec.soft?metal(0x343338,.21,.65):ink;
 const height=boxed?3.56:4.15,post=boxed?4.71:2.86;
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
  // A pair of guide rails, with a removable cover over the carbon.
  const length=tip-3.15,at=2.7+length/2;
  const rails=[],flanges=[],hardware=[];
  for(const a of [-1,1]){
   rails.push(box(at,a*1.07,0,length,.23,2.4));
   flanges.push(box(at,a*1.64,.94,length,1.04,.27));
   const cx=at+.08,cy=a*1.68;
   hardware.push(cylinder(.42,.36,cx,cy,.65),box(cx,cy,.45,.56,.11,.08));
  }
  const lid=face([[2.7,-1.18],[tip-.45,-1.18],[tip-.45,1.18],[2.7,1.18]],
   [[[3.08,-.64],[tip-.78,-.64],[tip-.78,.64],[3.08,.64]]],.2,-1.12);
  fit('hood',brass,[lid,...rails]);
  fit('terminal',bronze,[...flanges,box(at,0,1.08,length,2.28,.19)]);
  fit('screws',steel,hardware);
  const mixed=spec.carbon==='mixed';
  const block=fit('carbon',mixed&&sign<0?metal(0x363438,.24,.68):carbon,[carbonBlock(tip,.86,1.96,spec.groove)]);
  if(mixed)block.userData.grade=sign<0?'ProSlot (−)':'Big Foot (+)';
  // Give both posts a foot. ES and F1 use opposed posts, Production
  // has the pair on one side of the shaft.
  const foot=boxed?resin:ink;
  const end=boxed?7.12:5.47;
  fit('base',foot,[box((end+2.81)/2,0,1.39,end-2.81,4.52,.38),
   box(post,height-.91,1.39,2.48,3.54,.38)]);
  fit('cup',boxed?brass:metal(sign<0?0x903323:0x274b78,.52),[
   cylinder(radius-.2,2.47,post,height,0),cylinder(radius+.17,.22,post,height,1.06)]);
  fit('post',silver,[cylinder(radius-.09,.21,post,height,-1.24),
   cylinder(.54,.17,post,height,-1.41)]);
  fit('slot',ink,[box(post,height,-1.51,.76,.12,.06)]);
  const points=[[post+1.07,height-1.25,.78],[post+1.14,height-.33,.8]];
  const n=spec.turns*18;
  for(let i=0;i<=n;i++){
   const a=-spec.turns*tau*i/n;
   points.push([post+radius*Math.cos(a),height+radius*Math.sin(a),.8-1.65*i/n]);
  }
  points.push([tip+.06,1.38,-.58],[tip+.10,.26,-.32],[tip+.10,.24,.14]);
  const spring=fit('spring',wireMetal,[line(points,spec.spring==='c255'?.124:.108,n+16)]);
  spring.userData.turns=spec.turns;
  if(spec.wire){
   const strands=[];
   // Short, flexible service loop with braided strands and a tinned lug.
   const from=tip-(spec.groove?.24:0);
   const path=new T.CatmullRomCurve3([[from,-.4,-.54],[tip+.39,-.61,-1.08],
    [tip+.48,-1.37,-1.38],[at+.78,-1.98,-1.04],[at-.48,-1.77,.57]].map(a=>new T.Vector3(...a)));
   const frames=path.computeFrenetFrames(32,false);
   for(let j=0;j<5;j++){
    const points=[];
    for(let i=0;i<=32;i++){
     const a=tau*(j/5+i/13);
     points.push(path.getPointAt(i/32).addScaledVector(frames.normals[i],.14*Math.sin(a))
      .addScaledVector(frames.binormals[i],.14*Math.cos(a)));
    }
    strands.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),40,.078,5));
   }
   fit('shunt',spec.shunts==='silver'?silver:copper,strands);
   fit('solder',silver,[cylinder(.32,.44,at-.48,-1.77,.56)]);
  }
  if(boxed){
   fit('lug',copper,[box(4.79,2.46,.75,1.68,1.12,.42),box(5.31,2.85,-.37,.78,1.04,2.55)]);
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
 copy(comm).position.z+=arm.position.z;
 copy(arm.getObjectByName('segments')).position.z+=arm.position.z;
 const add=(name,g,m)=>{
  const o=new T.Mesh(g,m);o.name=name;o.castShadow=true;o.receiveShadow=true;
  group.add(o);owned.push(g);
 };
 const rod=(r,h)=>new T.CylinderGeometry(r,r,h,48).rotateX(Math.PI/2);
 // The blue block carries a steel register and two recessed fasteners.
 const support=new T.MeshStandardMaterial({color:0x264f69,metalness:.43,roughness:.36});
 const hole=(x,r)=>Array.from({length:32},(_,i)=>[x+r*Math.cos(tau*i/32),r*Math.sin(tau*i/32)]);
 const outline=[[-10.6,-5.7],[-9,-7.3],[9,-7.3],[10.6,-5.7],[10.6,5.7],[9,7.3],[-9,7.3],[-10.6,5.7]];
 add('fixture',face(outline,[hole(0,2.7),hole(9.14,.97),hole(-9.14,.97)],2.55,4.2),support);
 add('foot',box(0,0,4.42,20.2,12.9,.45),ink);
 for(const x of [-9.14,9.14]){
  add('hex-seat',rod(.86,2.62).translate(x,0,2.94),steel);
  add('hex-socket',new T.CylinderGeometry(.42,.42,.09,6).rotateX(Math.PI/2).translate(x,0,1.61),ink);
 }
 add('bore',rod(2.57,2.75).translate(0,0,2.87),ink);
 add('comm-end',rod(1.48,.24).translate(0,0,-1.62+arm.position.z),ink);
 add('washer',new T.TorusGeometry(1.18,.12,8,36).translate(0,0,-1.81+arm.position.z),brass);
 const axle=assembly.getObjectByName('motor-spindle').geometry;
 axle.computeBoundingBox();
 add('shaft',rod(axle.boundingBox.max.x,6.14),steel);
 group.rotation.x=Math.PI/2;group.scale.setScalar(car.scale.y*assembly.parent.scale.y);
 return {group,floor:-4.65*group.scale.y,dispose(){for(const g of owned)g.dispose();support.dispose()}};
}
