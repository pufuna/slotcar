import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// A removable foam insert, in mm. Each well contains the driver's actual
// chassis for that class, with its fitted motor, gears and tyres.
export const slots=['prod24','prod32','es32','es24','f132'];
export const offset=i=>(i-2)*88;
export function tray(profiles,current,make){
 const box=new T.Group();
 function part(color,x,y,z,w,h,d){
  const piece=new T.Mesh(new RoundedBoxGeometry(w,h,d,1,1.3),
   new T.MeshStandardMaterial({color,roughness:.65}));
  piece.position.set(x,y,z);piece.receiveShadow=true;box.add(piece);
 }
 part(0x596573,0,-12,0,456,14,244);
 part(0x252a32,0,-4,0,446,8,232);
 for(const side of [-1,1]){
  part(0x9ca5ae,side*226,-2,0,4,28,246);
  part(0x55616f,0,-2,side*121,456,28,5);
 }
 part(0x20232b,0,-4,130,86,13,16);
 for(const side of [-1,1]){
  part(0x626e7a,side*184,-19,-129,12,11,166);
  part(0xbfc6d1,side*184,-20,-78,9,7,158);
 }
 for(let i=0;i<5;i++){
  const profile=profiles[i],x=offset(i),selected=profile.id===current;
  const model=make(profile);
  model.showChassis(true);model.rotation.y=-Math.PI/2;
  model.position.set(x,1,-11);
  box.add(model);
  part(selected?0xe73e22:0x15191f,x,1,96,84,3,33);
  for(const s of [-1,1])part(0x363b40,x+s*43,4,-13,1.8,9,180);
  const c=document.createElement('canvas');c.width=512;c.height=192;
  const pen=c.getContext('2d');pen.textAlign='center';pen.fillStyle='#fff';
  pen.font='bold 59px sans-serif';pen.fillText(profile.name,256,77,465);
  pen.fillStyle=selected?'white':'#a9c1d9';pen.font='bold 40px sans-serif';
  pen.fillText(profile.kit.frame,256,147,461);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const label=new T.Mesh(new T.PlaneGeometry(83,31),new T.MeshBasicMaterial({map,transparent:true}));
  label.rotation.x=-Math.PI/2;label.position.set(x,2.7,96);box.add(label);
 }
 return box;
}
// Cast into a local mm-space ray. Test the drawer as five wells rather
// than the hundreds of individual meshes of the motor and running gear.
export function pickTool(ray,o,drawer){
 const a=new T.Vector3(),b=new T.Vector3(),hit=new T.Vector3(),bounds=new T.Box3(a,b);
 let result,dist=Infinity;
 function test(tool,x,y,z,w,h,d){
  a.set(x-w/2,y-h/2,z-d/2);b.set(x+w/2,y+h/2,z+d/2);
  if(ray.intersectBox(bounds,hit)){
   const t=hit.distanceTo(ray.origin);
   if(t<dist){dist=t;result=tool}
  }
 }
 if(drawer){
  slots.forEach((id,i)=>test(id,offset(i),138,42,88,36,235));
 }else{
  const h=[322,335,200,442][o.box];
  test('case',0,h/2,-235,[440,475,484,555][o.box],h,198);
  test('body',0,24,121,232,51,133);
  if(o.extra<slots.length)test('spare',-228,19,126,165,42,99);
  if(o.rack!==3)test('tyres',-248,35,-48,163,66,54);
  if(!o.extras)test('service',139,44,-50,134,86,49);
  if(o.iron!==3)test('repair',327,42,163,105,82,211);
 }
 return result;
}
