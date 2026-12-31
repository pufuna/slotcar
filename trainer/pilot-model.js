import * as T from 'three';

// Same local frame as the marshal rig. The controller body and the left
// hand are at rest relative to the plugs. Only the lever and finger pivot.
export const pivot=[0,.042,.049];
export function hold(i){
 const h=1.135+.044*Math.sin(2.07*i+.9);
 const position=new T.Vector3(-.017+.033*Math.cos(i*3+.4),h,.37+.017*Math.sin(1.87*i));
 const rotation=new T.Quaternion().setFromEuler(new T.Euler(
  -.058+.14*Math.sin(i*1.38),-.115+.225*Math.cos(2.7*i),.145*Math.sin(1.93*i-.52),'YXZ'));
 return {position,rotation};
}
export const panelDistance=.585;
const graphite=0x202935,trim=0xa9bbc0,brass=0xc28b46;
const shirts=[0x304363,0xb32e27,0xd1d7d2,0x203139,0x25736e,0x45495a,0x345389,0x85352c];
const stripes=[0xedc04a,0xedeeee,0x254c88,0xe66a2a,0xe9efed,0xe54831,0xb9dfef,0xe2b574];
export function jerseyFor(i){
 return {jersey:shirts[i%8],accent:stripes[i%8]};
}

export function driverHair({loft,oval,tube},i,colour){
 loft(colour,[[120,82,101,-15],[144,87,104,-13],[181,85,101,-10],[209,72,84,-7],[222,43,59,-3],[228,12,16,2]],20,
  (p,a,j)=>{p.y+=7*Math.sin(a+.63*i)+2*Math.sin(a*7+j*.4);p.x+=j});
 for(let k=-2;k<3;k++)oval(colour,k*20,188+14*Math.cos(k+.6*i),46,31,24,44);
 if(i%3===2){
  oval(colour,0,124,-94,60,59,46);
  loft(colour,[[-42,13,16,-119],[7,42,37,-131],[96,39,35,-122],[134,31,34,-102]]);
 }
 if(i%3!==0)return;
 // Thin frames, temples, bridge. Keep the eyes free of tinted planes.
 for(const s of [-1,1]){
  const frame=[[11,113,91],[50,114,87],[56,108,86],[51,92,87],[19,90,90],[10,96,92],[11,113,91]];
  tube(graphite,1.75,frame.map(([x,y,z])=>[s*x,y,z]),24);
  tube(graphite,1.8,[[s*55,110,86],[s*76,111,52],[s*80,110,-12]],8);
 }
 oval(graphite,0,109,91,13,2,2);
}

export function controller({loft,oval,attach,patch},side,face,accent){
 if(side===1){
  // Palm under the right side of the control box, thumb on the trim.
  oval(face,56,35,-12,29,33,49,14);
  oval(face,44,58,4,16,26,33,14);
  for(let i=0;i<4;i++){
   oval(face,48,50-14*i,35-i*3,13,10,29,14);
   oval(face,36,52-14*i,53-i*3,19,9,11,14);
  }
  return;
 }
 // Moulded grip, heel grommet, metal side plates, vents, brake and
 // sensitivity dials, red bypass button and sprung brass trigger.
 loft(graphite,[[-94,16,20,-21],[-89,21,24,-19],[-21,18,21,-4],[20,19,23],[50,18,24,1]]);
 loft(graphite,[[-110,6,6,-21],[-95,10,10,-21],[-88,10,10,-19]],9);
 function block(col,x,y,z,w,h,d){
  const ring=[[-1,-1],[-1,1],[1,1],[1,-1]];
  loft(col,[[y-h/2,1,1],[y+h/2,1,1]],4,(v,a)=>{
   const [u,f]=ring[Math.round(2*a/Math.PI)];v.x=x+w*u/2;v.z=z+d*f/2;
  });
 }
 block(graphite,0,66,19,58,56,123);
 for(const sign of [-1,1]){
  block(accent,sign*29,68,18,4,43,110);
  for(let i=0;i<6;i++)block(graphite,sign*31,70,17+8*i,2,21,3.8);
  for(const z of [-31,67])for(const y of [52,84])oval(trim,sign*31,y,z,1.6,2.4,2.4,7);
 }
 for(let i=0;i<3;i++){
  const z=55-i*36;
  loft(trim,[[93,14,14,z],[99,14,14,z],[100,12,12,z]]);
  loft(i===2?0xd82e23:graphite,[[99,12,12,z],[113,12,12,z],[116,10,10,z]]);
  oval(0xfaf5e2,0,116,z+6,1.7,1,5,6);
 }
 for(let i=-1;i<2;i++)patch(trim,[i*12,68,81],7,15,3);
 patch(accent,[0,49,81],55,6);
 oval(brass,0,39,49,16,9,9);
 oval(face,-28,-10,-15,26,44,43,14);
 oval(face,-25,-30,-7,22,32,31,14);
 oval(face,-1,15,-26,32,14,15);
 oval(face,20,10,-8,12,12,26);
 for(let i=0;i<3;i++){
  const y=-18-i*17;
  oval(face,-26,y,2-i*4,13,11,27,14);
  oval(face,-5,y,21-i*4,25,9.5,11,14);
  oval(face,15,y,15-i*4,10,9,12);
 }
 attach('lever');
 loft(brass,[[-48,8,7,-1],[-38,10,6,-5],[-13,11,7,-9],[0,9,8,0]],10);
 oval(face,-28,-31,-18,11,10,30,14);
 oval(face,-20,-33,6,16,10,12,14);
 oval(face,0,-34,7,21,9,10);
 oval(face,15,-33,1,10,9,13);
}

// The sockets have a fixed 40 mm pitch in world space. Convert them
// back to the scaled, reversed rig before routing the three slack leads.
export function leads({loft,tube,attach},scale,deckHeight,index){
 attach('loom');
 const {position,rotation}=hold(index);
 const exit=(i,y)=>new T.Vector3(-.004*i,-y,-.021).applyQuaternion(rotation).add(position).multiplyScalar(1000).toArray();
 const y=1000*(deckHeight+.0074)/scale,z=1000*(panelDistance-.013)/scale;
 for(let i=-1;i<=1;i++){
  const col=[0xece9df,0x1e222b,0xbc3027][i+1],x=-40*i/scale;
  loft(col,[[y,6,6,z,x],[y+5,9,9,z,x],[y+11,8,8,z,x],[y+34,8,8,z,x],[y+39,5,5,z,x]],10);
  loft(graphite,[[y+11,8.2,8.2,z,x],[y+16,8.2,8.2,z,x]],10);
  tube(col,2.55,[exit(i,.101),exit(i,.158),
   [-25-19*i,718,319],[13-36*i,455+31*i,346],[84-39*i,503+30*i,400],
   [84-42*i,y+37,420],[24-41*i,y+93,z-55],[x,y+78,z-5],[x,y+36,z]],44);
 }
}

export function cable(points,triangles,vertex){
 return (col,radius,curve,n)=>{
  const path=new T.CatmullRomCurve3(curve.map(a=>new T.Vector3(...a)));
  const g=new T.TubeGeometry(path,n,radius,6);
  const a=g.attributes.position,b=points.length/3;
  for(let i=0;i<a.count;i++)vertex(a.getX(i),a.getY(i),a.getZ(i),col,1);
  for(const i of g.index.array)triangles.push(b+i);
  g.dispose();
 };
}
