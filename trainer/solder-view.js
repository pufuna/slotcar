import * as T from 'three';
import {filletGeometry} from './motor-fillet.js';
import {stock} from './instrument-parts.js';
import {bonded,solid,melt} from './solder-job.js';

function pencil(group){
 const s=stock();
 function ring(y,h,r,end,color,metal=.72,rough=.34){
  s.add(new T.CylinderGeometry(end,r,h,40),0,y+h/2,0,color,metal,rough);
 }
 ring(0,1.8,.24,.68,0xdedbd4,.82,.22);
 ring(1.8,5.9,.68,1.72,0x776452);
 ring(7.7,2.4,1.72,1.72,0xc17b42);
 ring(10.1,14.4,2.28,2.28,0xbabdc0);
 for(let i=0;i<4;i++){
  ring(11+3*i,.35,2.31,2.31,0x51483c);
  for(let j=0;j<10;j++){
   const a=j*Math.PI/5;
   s.add(new T.SphereGeometry(.48,10,8).scale(1,1.5,1),2*Math.sin(a),12.65+3*i,2*Math.cos(a),0x241d19,.2);
  }
 }
 ring(24.5,3.8,3.12,3.12,0xdbd6c6);
 for(let i=0;i<6;i++)ring(24.8+i*.56,.23,3.2,3.2,0x837b6e);
 ring(28.3,4,3.5,5,0x22242a,.12);
 ring(32.3,2,6,6,0xc43720,.18);
 ring(34.3,62,5.3,5.3,0x1c242c,.08,.54);
 for(let i=0;i<9;i++)ring(36+2.25*i,.8,5.6,5.6,0x343b40,.1,.49);
 const tip=s.finish(group,'iron-tip');
 tip.userData.ironAction='accept';
 return tip;
}
function part(parent,name,geometry,mat,action){
 const mesh=new T.Mesh(geometry,mat);
 mesh.name=name;mesh.userData.ironAction=action;
 parent.add(mesh);return mesh;
}

export function solderView(model,reading){
 const group=new T.Group(),local=new T.Group();
 group.name='motor-iron';group.add(local);
 const shaft=model.getObjectByName('motor-assembly');
 const steel=shaft.children.find(m=>m.userData.beforeSolder!=null);
 // Disconnect the leads while working on the motor. Restore exactly
 // the ranges in use before picking up this iron, even if cancelled.
 const ranges=[];
 function trim(mesh,n){
  const g=mesh.geometry,{start,count}=g.drawRange;
  ranges.push(()=>g.setDrawRange(start,count));g.setDrawRange(0,n);
 }
 trim(steel,steel.userData.beforeSolder);
 for(const m of model.getObjectByName('chassis').children){
  if(m.userData.beforeLeads!=null)trim(m,m.userData.beforeLeads);
 }
 group.restoreFillets=()=>ranges.forEach(restore=>restore());
 const sites=shaft.userData.fillets.map((coords,i)=>{
  const at=new T.Vector3(...coords),action=i?'right':'left';
  const seam=filletGeometry(shaft.userData.seams[i]);
  // Cold tin balls up on the foot. As it wets the surfaces, spread
  // the same vertices onto the actual can and the edge of the frame.
  const cold=seam.attributes.position.clone();
  for(let k=0;k<cold.count;k++){
   const height=.5*(1-Math.cos(Math.PI*(seam.attributes.uv.getY(k)-.17)/.83));
   const phi=2*Math.PI*seam.attributes.uv.getX(k);
   const radius=.16+.55*Math.sin(Math.PI*height)**.5;
   cold.setXYZ(k,at.x+radius*Math.cos(phi),at.y+1.38*height,at.z+radius*Math.sin(phi));
  }
  // Match the specular highlights to the changing surface.
  const hot=seam.attributes.position,normal=seam.attributes.normal;
  seam.setAttribute('position',cold);seam.deleteAttribute('normal');
  seam.computeVertexNormals();
  seam.morphAttributes.position=[cold];
  seam.morphAttributes.normal=[seam.attributes.normal];
  seam.setAttribute('position',hot);seam.setAttribute('normal',normal);
  const bead=part(local,'iron-solder',seam,new T.MeshStandardMaterial({metalness:.78}),action);
  const marker=part(local,'iron-site',new T.TorusGeometry(2.84,.12,8,56).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial(),action);
  marker.position.copy(at);marker.position.y+=1.1;
  marker.scale.x=.65;
  // Make the entire projected ellipse clickable, including its centre.
  part(marker,'iron-target',new T.CircleGeometry(2.84,32).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}),action);
  const flux=part(local,'iron-flux',new T.SphereGeometry(1,16,12),
   new T.MeshStandardMaterial({roughness:.43}),action);
  flux.scale.set(.78,.09,.8);flux.position.copy(at);flux.position.y+=.032;
  return {at,bead,marker,flux};
 });
 const tip=pencil(local);
 const path=new T.CatmullRomCurve3([[0,0,0],[4,2,4.2],[11,4.5,11],[22,9,16],[42,15,28],[78,23,47]].map(v=>new T.Vector3(...v)));
 const wire=part(local,'iron-wire',new T.TubeGeometry(path,76,.38,16),
  new T.MeshStandardMaterial({metalness:.83,roughness:.29,color:0xdfdbd9}),'inspect');
 const axis=new T.Vector3(0,1,0),dir=new T.Vector3();
 group.aim=new T.Vector3();
 group.pick=ray=>{
  // A second click may arrive before the first selection is drawn.
  group.updateWorldMatrix(true,true);
  return ray.intersectObject(group,true).find(h=>h.object.visible)?.object.userData.ironAction;
 };
 group.move=m=>{
  // Retain the reflection, stretch, seat angle and wheel wear pivot.
  model.setMotorSeat(m.seat);
  shaft.updateWorldMatrix(true,false);
  local.matrix.copy(model.parent.matrixWorld).invert().multiply(shaft.matrixWorld);
  local.matrix.decompose(local.position,local.quaternion,local.scale);
  group.aim.lerpVectors(sites[0].at,sites[1].at,.5).applyMatrix4(local.matrix);
  group.aim.y+=3;
  sites.forEach(({at,bead,marker,flux},i)=>{
   const p=m.pads[i],bad=p.burn===1;
   bead.visible=p.tin;
   bead.morphTargetInfluences[0]=1-p.wet;
   bead.material.roughness=p.temp>=melt?.13:bonded(p)?.33:.64;
   bead.material.color.setHex(bad?0x4f3727:p.wet?0xebe6d9:0x9c9b95);
   flux.visible=p.tin||p.burn>0;
   flux.material.color.setHex(0x9c5416).multiplyScalar(1-.93*p.burn);
   marker.material.color.setHex(bad?0xdb4515:solid(p)?0x22ad73:i===m.side?0xffad25:0x789bac);
   marker.scale.y=i===m.side?1.6:1;
  });
  const sign=m.side?1:-1,anchor=sites[m.side].at;
  dir.set(.96,.77,.71*sign).normalize();
  tip.quaternion.setFromUnitVectors(axis,dir);
  tip.position.copy(anchor).addScaledVector(dir,m.down?.4:5);
  tip.position.y+=m.down?.25:2.5;
  wire.scale.z=-sign;
  wire.position.copy(anchor).addScaledVector(axis,m.down?1:3.3);
  wire.position.z-=sign*(m.down?.72:3.5);
  wire.visible=!m.pads[m.side].tin;
 };
 group.move(reading);
 return group;
}
