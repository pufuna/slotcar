import * as T from 'three';

// Nominal wrist posture in the common rig frame. The camera centres on
// this fixed point while the hand follows a slight shift in weight.
export function hold(i){
 const h=1.135+.044*Math.sin(2.07*i+.9);
 const position=new T.Vector3(-.017+.033*Math.cos(i*3+.4),h,.37+.017*Math.sin(1.87*i));
 const rotation=new T.Quaternion().setFromEuler(new T.Euler(
  -.058+.14*Math.sin(i*1.38),-.115+.225*Math.cos(2.7*i),.145*Math.sin(1.93*i-.52),'YXZ'));
 return {position,rotation};
}
export const panelDistance=.585;
const graphite=0x202935;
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

// The sockets have a fixed 40 mm pitch in world space. Convert them
// back to the scaled, reversed rig before routing the three slack leads.
export function leads({loft,tube,attach},scale,deckHeight,index){
 attach('strainRelief');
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
   [84-42*i,y+37,420],[24-41*i,y+93,z-55],[x,y+78,z-5],[x,y+36,z]],44,true);
 }
}

export function cable(count,triangles,vertex,reduced){
 return (col,radius,curve,n,lead=false)=>{
  const path=new T.CatmullRomCurve3(curve.map(a=>new T.Vector3(...a)));
  const g=new T.TubeGeometry(path,n,radius,6);
  const a=g.attributes.position,b=count();
  for(let i=0;i<a.count;i++){
   const h=a.getY(i);
   vertex(a.getX(i),h,a.getZ(i),col,1,lead?T.MathUtils.smoothstep(h,835,937):0,lead?'strainRelief':null);
  }
  const ids=g.index.array;
  for(const faces of [triangles,reduced]){
   for(let i=0;i<ids.length;i+=6){
    faces.push(b+ids[i],b+ids[i+1],b+ids[i+2],b+ids[i+3],b+ids[i+4],b+ids[i+5]);
   }
  }
  g.dispose();
 };
}
