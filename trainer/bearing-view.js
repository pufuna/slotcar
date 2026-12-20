import * as T from 'three';
import {motorDisplay} from './motor-view.js';

// All bearing dimensions are physical mm. +Z points towards the pinion.
// The carrier shoulder is fixed, the flange faces outwards.
export function fitBearings({k,shaft,armature,half,mm,steel,brass,ink,metal,sleeve,part,combine,hawk}){
 const cage=metal(0xbd8b40,.64,.34),race=metal(0x9ca5ab,.78,.28);
 const ball=metal(0xe4e9ec,.86,.17),dark=metal(0x445159,.5,.31);
 const r=k.bore/2;
 const ring=(o,i,w,z=0)=>sleeve(o,i,w,Math.min(.035,w*.22)).translate(0,0,z);
 const shoulder=[-half*mm-3.1*mm-.19-k.a/1000,half*mm+.36];
 for(const side of [-1,1]){
  const back=side<0,b=back?k.cover:k.drive;
  const name=back?'cover':'drive',t=(back?k.left:k.right)/1000;
  const z=shoulder[back?0:1],w=b.width,R=b.od/2;
  const bearing=new T.Group();
  bearing.name=name+'-bearing';bearing.userData={...b};
  bearing.scale.setScalar(1/mm);
  bearing.position.z=(z+side*w/2)/mm;
  shaft.add(bearing);
  const a=R-r;
  const fixed=[ring(R,b.kind==='bush'?r+.015:R-a*.24,w)];
  if(b.flange)fixed.push(ring(R+.31,R-.01,.25,side*(w/2-.125)));
  part(bearing,'outer-race',combine(fixed),b.kind==='bush'?cage:race);
  if(b.kind!=='bush'){
   const bore=r+.018,inside=r+.24*a,outside=R-.24*a;
   part(bearing,'inner-race',ring(inside,bore,w),steel);
   if(b.kind==='shield'){
    part(bearing,'dust-shields',combine([-1,1].map(s=>ring(outside,inside+.025,.1,s*(w/2-.105)))),dark);
   }else{
    const balls=[],retainer=[];
    const count=b.key==='mini'?6:8,rad=(inside+outside)/2;
    for(let i=0;i<count;i++){
     const theta=i*2*Math.PI/count;
     balls.push(new T.SphereGeometry(a*.257,12,8).translate(rad*Math.cos(theta),rad*Math.sin(theta),0));
     const p=theta+Math.PI/count;
     retainer.push(new T.BoxGeometry(a*.47,.11,.29).rotateZ(p).translate(rad*Math.cos(p),rad*Math.sin(p),0));
    }
    bearing.userData.orbit=.5*(1-a*.257/rad);
    part(bearing,'balls',combine(balls),ball);
    part(bearing,'cage',combine([...retainer,ring(rad+.07,rad-.07,.09,side*a*.14)]),cage);
   }
  }
  // The shim and collar move with the armature. Even at full travel
  // only the thrust face bears on the inner race.
  const rest=z-side*(back?k.a:k.b)/1000;
  const collar=back?.19:.54;
  const innerRadius=r+.015,lip=r+Math.min(.29,.215*a);
  const onRotor=(label,g,m)=>{
   const mesh=part(armature,name+'-'+label,g,m);mesh.scale.setScalar(1/mm);
  };
  onRotor('shoulder',ring(lip,innerRadius,collar,rest-side*collar/2),dark);
  if(t)onRotor('washer',ring(lip+.025,innerRadius,t,rest+side*t/2),t===.254?ink:brass);
  // Give the plate a drilled annular seat. Hawk uses its own resin bridge.
  if(!back||!hawk){
   const outer=Math.max(R+.24,(back?2.67:3.37)*mm);
   const carrier=part(shaft,name+'-socket',ring(outer,R+.01,Math.min(w-.3,.95),z+side*.29),back?dark:steel);
   carrier.scale.setScalar(1/mm);
  }
 }
 return shoulder[0]-k.cover.width-.15;
}

// The plate holds the very same rotor and seats used in the race. Only
// exploded mode separates pieces on the plate and tips them for inspection.
export function axialDisplay(car,profile,mode){
 const kit=profile.kit.axial,shaft=car.getObjectByName('motor-assembly');
 const stand=motorDisplay(car,profile);
 const g=stand.group,mm=shaft.userData.mm??(car.scale.y<.01?car.scale.y*1000:car.scale.y);
 g.position.set(0,0,0);g.scale.setScalar(mm);
 g.getObjectByName('hawk-endbell')?.removeFromParent();
 const arm=g.getObjectByName('armature'),pin=g.getObjectByName('drive-pinion');
 const open=mode==='axialParts';
 const delta=((mode==='axialCover'?kit.lo:mode==='axialDrive'?kit.hi:kit.shift)-kit.shift)/1000;
 for(const o of [arm,pin,g.getObjectByName('motor-spindle')])o.position.z+=delta/mm;
 let detailX=null;
 const housing=new T.Group(),owned=[];
 const blue=new T.MeshStandardMaterial({color:0x274b62,roughness:.36,metalness:.45});
 const rubber=new T.MeshStandardMaterial({color:0x142331,roughness:.57,metalness:.13});
 const steel=g.getObjectByName('motor-spindle').material;
 function add(shape,m){
  const o=new T.Mesh(shape,m);o.receiveShadow=true;o.castShadow=true;
  owned.push(shape);housing.add(o);
 }
 const ext=new T.Box3().setFromObject(g,true);
 const middle=(ext.max.x+ext.min.x)/2-kit.shift/1000-delta;
 const length=Math.max(40,ext.max.x-ext.min.x+4);
 const depth=open?29:19;
 const floor=ext.min.y-1.6;
 const front=open?6.6:0;
 const shape=new T.Shape();
 const L=length/2,D=depth/2;
 shape.moveTo(-L+1.6,-D);shape.lineTo(L-1.6,-D);shape.lineTo(L,-D+1.6);
 shape.lineTo(L,D-1.6);shape.lineTo(L-1.6,D);shape.lineTo(-L+1.6,D);
 shape.lineTo(-L,D-1.6);shape.lineTo(-L,-D+1.6);shape.closePath();
 add(new T.ExtrudeGeometry(shape,{depth:1.55,bevelSegments:2,bevelThickness:.14,bevelSize:.14})
  .rotateX(-Math.PI/2).translate(0,floor-1.7,0),blue);
 for(const side of [-1,1]){
  const name=side<0?'cover':'drive',b=side<0?kit.cover:kit.drive;
  const part=shaft.getObjectByName(name+'-bearing').clone();
  if(!open){
   g.add(part);
   if(mode===(side<0?'axialCover':'axialDrive'))detailX=part.position.z*mm-middle;
  }
  else{
   part.position.set(side*12,floor+b.width/2,8.35);
   part.rotation.x=-side*Math.PI/2;part.scale.setScalar(1);housing.add(part);
   const washer=arm.getObjectByName(name+'-washer');
   if(washer){
    washer.removeFromParent();washer.scale.setScalar(1);
    washer.geometry=washer.geometry.clone().center();owned.push(washer.geometry);
    washer.position.set(side*5.25,floor+(side<0?kit.left:kit.right)/2000,8.35);
    washer.rotation.x=Math.PI/2;housing.add(washer);
   }
   for(const [x,r] of [[12,3.8],[5.25,2.1]]){
    add(new T.TorusGeometry(r,.08,6,56).rotateX(Math.PI/2).translate(side*x,floor,8.35),steel);
   }
  }
  for(const z of [-D+1.55,D-1.55]){
   add(new T.CylinderGeometry(.72,.72,.21,24).translate(side*(L-2.1),floor,z),steel);
   add(new T.CylinderGeometry(.36,.36,.23,6).translate(side*(L-2.1),floor,z),rubber);
  }
 }
 // Two rubber pads support the stack at its lowest point.
 for(const x of [-1.6,1.6])add(new T.BoxGeometry(1.38,1.65,7.4).translate(x-middle,floor+.8,-front),rubber);
 g.position.set(-middle,0,-front);housing.add(g);
 housing.scale.setScalar(car.scale.y/mm);
 return {group:housing,detailX,floor:(floor-1.85)*housing.scale.y,dispose(){
  stand.dispose();for(const geo of owned)geo.dispose();blue.dispose();rubber.dispose();
 }};
}
