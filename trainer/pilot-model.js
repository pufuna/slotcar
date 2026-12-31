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
