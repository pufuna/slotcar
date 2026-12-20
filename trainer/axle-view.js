import * as T from 'three';

// Profiles in real mm. Positive Z faces the wheel. Only the catalogue
// diameters and length are specified. Shoulders, chamfers, running gap
// and the depth of the external groove follow the product photograph.
const turn=(points,n)=>new T.LatheGeometry(points.map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2);
const lip=.54;
export const flangeSeat=.505; // .92 stock and .045 bevel in shell units
export function axleBush({bore,od,length},n=48){
 const a=bore/2+.012,r=od/2,f=r+.54,t=lip-length;
 const start=[a+.095,t];
 const g=turn([start,[r-.13,t],[r-.04,t+.08],[r-.04,t+.32],[r-.115,t+.39],
  [r-.39,t+.45],[r-.41,t+.51],[r-.41,t+.67],[r-.36,t+.72],
  [r-.055,t+.78],[r,t+.84],[r,0],[f-.04,0],[f,.055],[f,lip-.09],
  [f-.082,lip],[r+.16,lip],[r+.10,lip-.029],[r+.045,lip],
  [a+.15,lip],[a+.055,lip-.055],[a,lip-.14],[a,t+.09],start],n);
 // Bake the shadow of the bore and groove into just the two turned parts.
 // Store as metadata until the brass geometry batch has been assembled.
 const p=g.attributes.position,shade=[];
 for(let i=0;i<p.count;i++){
  const radius=Math.hypot(p.getX(i),p.getY(i));
  const k=radius<a+.06?.48:radius<r-.30&&radius>a+.18?.67:1;
  shade.push(.75*k,.57*k,.77*k);
 }
 g.userData.bronze=shade;
 return g;
}
export function rearSpindle({spindle,axle},n=40){
 const h=spindle.length/2,r=axle/2;
 return turn([[0,-h],[r-.095,-h],[r,-h+.095],[r,h-.095],[r-.095,h],[0,h]],n);
}

// Two loose bushes on the setup block, turned over to show both faces.
// Use the same turned section as the installed parts, without shell scale.
export function bushDisplay({spindle:{bush}}){
 const group=new T.Group();
 const bronze=new T.MeshStandardMaterial({color:0xd3a258,roughness:.37,metalness:.52,vertexColors:true});
 const geometry=axleBush(bush,112);
 geometry.setAttribute('color',new T.Float32BufferAttribute(geometry.userData.bronze,3));
 const patch=new T.RingGeometry(0,4.2,64,20).rotateX(-Math.PI/2);
 const tint=[],pos=patch.attributes.position;
 for(let i=0;i<pos.count;i++){
  const r=Math.hypot(pos.getX(i),pos.getZ(i));
  tint.push(0,0,0,.53*(1-T.MathUtils.smoothstep(r,2.16,4.18)));
 }
 patch.setAttribute('color',new T.Float32BufferAttribute(tint,4));
 const shade=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
 for(const side of [-1,1]){
  const mesh=new T.Mesh(geometry,bronze);
  mesh.position.set(side*3.65,side<0?bush.length-lip:lip,0);
  mesh.rotation.x=side*Math.PI/2;
  mesh.castShadow=true;
  const shadow=new T.Mesh(patch,shade);
  shadow.position.set(mesh.position.x+.08,.008,.07);
  group.add(mesh,shadow);
 }
 return {group,floor:0,dispose(){geometry.dispose();bronze.dispose();patch.dispose();shade.dispose()}};
}
