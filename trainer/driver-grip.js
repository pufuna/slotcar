import {Vector3,MathUtils} from 'three';
const blend=MathUtils.smoothstep;

// Fit each hand once in controller space (millimetres), before skinning.
// The bake stores the thumb first, the three fingers around the handle
// next, and the articulated index last, in descending distance from tip.
export function fitGrip(points,side,faces){
 const digits=[];
 let last=-1;
 for(const p of points){
  if(p.d===89){last=-1;continue}
  if(p.d>last)digits.push([]);
  digits.at(-1).push(p);
  last=p.d;
 }
 if(digits.length!==5)throw Error('Grip digit order');
 // Roll the thumbnail away from the plastic, around the long axis
 // of the distal phalanx. Ease out through the metacarpal web.
 const axis=side===1?new Vector3(-.06,.846,.53):new Vector3(.26,.035,.965);
 const at=side===1?new Vector3(33,94,-12):new Vector3(24,18.3,1);
 axis.normalize();
 for(const p of digits[0]){
  p.thumb=true;
  const amount=1-blend(p.d,9,47);
  const turned=new Vector3(p.x,p.y,p.z).sub(at).applyAxisAngle(axis,amount*(side===1?-2.25:.98)).add(at);
  p.x=turned.x;p.y=turned.y;p.z=turned.z;
 }
 if(side===1){
  // Cradle the back of the electronics case. Raise the little finger
  // clear of the moving lever. Carry the distal palm along with the
  // knuckles but keep the wrist loop exactly where the cuff ends.
  for(const p of points){
   const lift=blend(p.z,-38,30)*(1-p.wrist);
   p.y+=lift*(21.9-.04*p.y);
  }
  const squeeze=[0,1.66,2.4,2.82,2.68];
  const stagger=[0,.18,-1.34,-5.7,-.9];
  const spread=[0,.37,-.27,.05,1.97];
  for(const [j,rows] of digits.entries())for(const p of rows){
   const {x,d}=p;
   if(!j){
    // Thumb lies across the upper rear corner.
    const wrap=1-blend(d,22,55);
    p.y-=5.9*wrap;
    p.x-=Math.min(9.44*wrap,x-17.86);
    p.shade=1-.39*(1-blend(p.x,18,26));
    continue;
   }
   const turn=1-blend(d,27,64);
   p.x-=Math.min(squeeze[j]*turn,x-17.87);
   p.shade=1-.45*(1-blend(p.x,18,27));
   p.z+=stagger[j]*turn;
   p.y+=turn*(.67-.0058*(d-17)**2)+spread[j]*(1-blend(d,44,68));
   if(j===3)p.y+=2.05*(1-blend(d,0,20));
  }
 }else{
  for(const [j,rows] of digits.entries())for(const p of rows){
   // Close the gaps between the middle, ring and little fingers.
   if(j===2||j===3)p.y+=(j===2?1.31:3.72)*(1-blend(p.d,41,69));
   const {x,y,z,d}=p;
   if(j===4){
    // The trigger solver follows a 9 mm pad. Restore the missing
    // volume beneath the index without moving its nail or knuckles.
    const soft=blend(-p.dorsal,.12,.92)*(1-blend(Math.abs(x),2,11));
    const pad=46.98+.020*x*x+.079*(y-7)**2;
    p.z-=soft*Math.max(0,z-pad);
    p.shade=1-.38*soft;
    continue;
   }
   // Cross-section of the twelve-sided handle at this height.
   const w=18-Math.max(0,Math.min(1,(y+21)/41));
   const h=20+Math.max(0,Math.min(1,(-21-y)/31))+Math.max(0,(-52-y)/37);
   const cz=y< -52?-12+(y+52)*7/37:y< -21?-4+(y+21)*8/31:Math.min(0,-4+(y+21)*4/41);
   const u=x/w,v=(z-cz)/h,r=Math.hypot(u,v);
   const a=Math.atan2(u,v),step=Math.PI/6;
   const wall=Math.cos(step/2)/Math.cos(a-step*(.5+Math.floor(a/step)));
   const press=(j===0?-.44:j===3?4.7:3.85)*(1-blend(d,39,73));
   const scale=Math.max(wall-.008,r-press*.052)/r;
   p.shade=1-.47*(1-blend(r*scale-wall,0,.42));
   p.x=x*scale;
   p.z=cz+(z-cz)*scale;
  }
 }
 soften(points,faces);
 digits.forEach((rows,j)=>nailFrame(rows,j,side));
}

// Smooth the webbing after the fingers wrap around the case. The wrist
// ring and moving trigger stay fixed. Preserve the compressed pad surface.
function soften(points,faces){
 const around=points.map(()=>new Set());
 for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
  around[faces[i+k]].add(points[faces[i+(k+1)%3]]).add(points[faces[i+(k+2)%3]]);
 }
 const next=new Vector3(),weights=[];
 for(const [i,p] of points.entries()){
  if(p.wrist||p.weight>0)continue;
  if(p.d===89){
   // Blend the ridge just behind the little finger into the outer palm.
   const k=.58*blend(-p.y,26,45)*blend(p.z,-31,-11);
   if(k)weights.push([p,around[i],k,new Vector3()]);
   continue;
  }
  const web=blend(p.d,51,62);
  const polish=(p.thumb ? .58 : .4)*(1-blend(p.d,9,16))*(p.thumb?1:blend(p.dorsal,-.4,.4));
  const roll=p.thumb ? .61*blend(p.d,19,29):0;
  const k=Math.max(.78*web,polish,roll);
  if(k)weights.push([p,around[i],k,new Vector3()]);
 }
 for(let step=0;step<8;step++){
  for(const [p,ring,k,target] of weights){
   next.set(0,0,0);
   for(const v of ring)next.add(v);
   target.copy(p).lerp(next.multiplyScalar(1/ring.size),k*(step>=2&&p.d<18?0:1));
  }
  for(const [p,,,v] of weights){p.x=v.x;p.y=v.y;p.z=v.z}
 }
}

// Derive a stable local frame from the actual distal edge and root of
// each nail. The thumb is rolled across the palm so its global axes do
// not match the other four. Keep a depth gate to exclude the finger pad.
function nailFrame(rows,index,side){
 const bed=rows.filter(p=>p.nail===1);
 const edge=rows.filter(p=>p.nail===2);
 const mean=list=>list.reduce((v,p)=>v.add(p),new Vector3()).divideScalar(list.length);
 const root=mean(bed.slice(0,3)),tip=mean(edge);
 const length=tip.distanceTo(root);
 const along=tip.clone().sub(root).normalize();
 const centre=tip.clone().lerp(root,.51);
 const across=new Vector3();
 for(const a of edge)for(const b of edge){
  const v=new Vector3().subVectors(b,a);
  if(v.lengthSq()>across.lengthSq())across.copy(v);
 }
 across.addScaledVector(along,-across.dot(along)).normalize();
 const normal=new Vector3().crossVectors(across,along);
 if((index===4&&side===-1?normal.z:normal.x)<0)normal.negate();
 const radius=Math.max(...bed.map(p=>Math.abs(new Vector3().subVectors(p,centre).dot(across))));
 const w=Math.min(index?4.95:5.6,Math.max(index===3?2.91:3.72,radius+.18));
 const h=length*.504+.36;
 const byte=v=>Math.max(0,Math.min(255,Math.round(128+v*54)));
 for(const p of rows){
  if(p.d>22)continue;
  const r=new Vector3().subVectors(p,centre);
  const u=r.dot(across)/w,v=r.dot(along)/h;
  const depth=blend(r.dot(normal),-3.1,-1.23);
  p.plate=[byte(u),byte(v),Math.round(255*depth)];
 }
}
