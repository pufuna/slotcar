import {MathUtils} from 'three';
import {ankleHeight} from './driver-stance.js';
import {trainers} from './driver-shoes.js';
const {sin,cos,PI}=Math;
const {smoothstep}=MathUtils;
const hump=x=>Math.exp(-x*x);

// Common rest frame at the centre of the pelvis, in mm. Each section
// records the height, half-width, depth, then fore/aft and lateral bias.
// The fabric is wider at the thigh, follows the tibia and gathers below it.
const shape=[
 [-835,53,68,-9,0],[-834,56,70,-9,0],[-831,57,72,-9,0],[-824,57,71,-9,0],
 [-816,56,70,-9,0],[-813,56,69,-9,0],[-807,54,66,-8,0],[-801,55,65,-7,0],
 [-796,55,63,-5,0],[-791,55,62,-4,0],[-785,53,60,-4,0],[-779,52,58,-3,0],
 [-774,51,56,-3,0],[-768,50,54,-3,0],[-758,49,51,-3,0],[-746,49,51,-4,0],
 [-735,49,52,-4,0],[-725,49,53,-5,0],[-701,51,56,-6,0],[-682,53,59,-7,0],
 [-660,56,62,-8,1],[-638,59,65,-10,1],[-616,61,68,-11,2],
 [-593,63,70,-12,2],[-572,64,71,-12,2],[-551,64,70,-10,2],
 [-529,63,68,-8,2],[-511,62,66,-6,1],[-497,61,64,-4,1],
 [-487,60,63,-3,1],[-478,60,63,-2,0],[-470,60,63,-1,0],
 [-462,61,64,0,0],[-454,61,65,1,0],[-446,62,66,3,0],
 [-438,62,67,4,0],[-430,62,67,4,0],[-422,62,67,4,0],
 [-414,62,66,3,0],[-405,62,66,2,0],[-395,63,67,2,0],
 [-383,64,69,2,0],[-367,65,71,2,0],[-345,67,74,3,0],[-312,69,77,3,0],
 [-269,73,82,1,0],[-231,76,88,0,0],[-193,78,91,-1,1],
 [-168,80,94,-3,1],[-148,81,98,-4,2],[-126,84,101,-5,2]
];
const hip=[
 [-112,167,108,-11],[-93,168,112,-11],[-72,166,112,-10],[-49,162,108,-8],
 [-23,157,101,-6],[-3,152,95,-3],[17,147,90,-1],[40,138,84,0]
];
const sides=28,outer=18;
const crotch=shape.length-1,calf=shape.findIndex(([y])=>y> -700);

// The two halves share their centre front, centre back and inseam
// vertices. The same join is used in the close and distant index sets.
function join(rows,out,side,step){
 let prev=rows[0];
 for(let k=1;k<rows.length;k++){
  // Preserve the transition into the curved inseam even at a distance.
  if(k%step&&(k<crotch-2||k>crotch)&&k!==rows.length-1)continue;
  const row=rows[k],closed=k<=crotch,n=closed?sides:outer;
  for(let j=0;j<n;j+=step){
   const next=closed?(j+step)%n:j+step;
   const a=prev[j],b=prev[next],c=row[j],d=row[next];
   if(side>0)out.push(a,b,c,c,b,d);
   else out.push(a,c,b,c,d,b);
  }
  prev=row;
 }
}

export function runningGear(tools,id){
 const {attach,finish,vertex,triangles,reduced,count}=tools;
 const pants=[0x354257,0x353942,0x273546,0x42474f,0x2a3749,0x3e4e63][id%6];
 const size=.985+.034*sin(1.71*id);
 // A straight cut hangs from the calf. On a tapered pair the cloth
 // follows the shin more closely. Keep the same waist and saddle.
 const ease=.5+.5*cos(1.17*id);
 const centre=new Map();
 attach('pelvis');
 for(const s of [-1,1]){
  attach('shoe'+s);
  trainers(tools,s,id);
  attach('leg'+s);
  attach('calf'+s);
  attach('shinCloth'+s);
  attach('ankleCloth'+s);
  const rows=[];
  const phase=id*.81+s*2.35;
  finish(.89,0,-15);
  function put(row,k,j,x,y,z,tone){
   const key=k*sides+j;
   const shared=k>=crotch&&(j===0||j>=outer);
   if(shared&&centre.has(key)){
    row.push(centre.get(key));return;
   }
   if(shared)centre.set(key,count());
   row.push(count());
   // Blend the hem from the planted shoe into the rotating shin.
   // Above the calf switch to the existing thigh/shin pair.
   if(k<calf){
    vertex(x*s,y,z,pants,tone,smoothstep(y,-814,-732),'shinCloth'+s);
    return;
   }
   const below=y< -300;
   const turn=smoothstep(x,20,90);
   // The cloth at the shared inseam follows the pelvis. Let the
   // thigh take up its own twist below the saddle, away from the join.
   const upper=smoothstep(y,-277,-144)*(1-turn)+turn*smoothstep(y,-203,-2);
   const weight=below?1-smoothstep(y,-536,-339):upper;
   vertex(x*s,y,z,pants,tone,weight,below?'shinCloth'+s:'pelvis');
  }
  for(const [k,[h,w,d,z0,offset]] of shape.entries()){
   if(k===calf)attach('thighCloth'+s);
   const row=[];
   for(let j=0;j<sides;j++){
    const a=2*PI*(j-2.5)/sides,u=sin(a),v=cos(a);
    const front=smoothstep(v,-.1,.78);
    const back=smoothstep(-v,-.25,.78);
    const knee=hump((h+434)/66);
    const hem=hump((h+793)/47);
    const thigh=hump((h+174)/77);
    const tension=sin(2.6*a+phase+.039*h);
    const crease=sin(h*.13+2.7*u+phase)+.36*sin(h*.186-4.2*u+.8*phase);
    const fold=crease*(knee*(.82+1.93*back)+hem*3.4*smoothstep(h,-831,-797)+thigh*front*1.41);
    // The tongue lifts the front of the cuff. A broader ridge rolls
    // outwards on each side, then releases towards the rear seam.
    const breakLine=h+797+11*u*s+7*sin(phase+2*a)-5*front;
    const gather=(3.6*hump(breakLine/10.5)-2.5*hump((breakLine-11)/7.6)
     +2.6*hump((h+765-16*u+8*v)/11))*smoothstep(h,-813,-798);
    // A diagonal break at the instep and two shallow, lengthwise
    // flutes. The creases broaden as they run up the shin.
    const drop=smoothstep(-h,527,708);
    const slack=(.26+.74*ease)*smoothstep(-h,202,433);
    const fall=sin(a*5+phase+.004*h)+.6*sin(a*8-.012*h);
    const stack=h+736+17*u*s+7*sin(phase+a)-14*front;
    const drape=(3.25*hump(stack/16)-2.15*hump((stack-19)/13))*drop;
    const fabric=gather+fold*(1-.18*hem)+1.55*sin(6*a+h*.012+phase)+tension
     +slack*(3.25*drop*fall+drape+1.24*sin(4*a+.023*h+phase));
    const quad=hump((h+298)/125)*front;
    const muscle=back*(5.2*hump((h+584)/80)*hump((u+.34)/.46)
      +3.7*hump((h+555)/69)*hump((u-.41)/.48));
    // Slight inward taper below the kneecap, with extra fabric on
    // the inside above the knee and around the two heads of the calf.
    const patella=hump((h+432)/33)*front*hump(u/.58);
    const inner=hump((h+368)/65)*hump((u+.74)/.38);
    const calfBelly=hump((h+573)/97)*hump((u+.58)/.59);
    const allowance=slack*(4.7+10*drop+3.4*knee-5*smoothstep(-h,778,827));
    const above=smoothstep(-h,174,277)*(1-smoothstep(-h,325,448));
    const leg=2.7*above*(.5+ease)*smoothstep(u,-.76,-.07);
    let x=84+offset+u*(size*w+fabric+allowance+leg+2.1*quad+inner*3.4+calfBelly*2.7);
    let z=z0+v*(size*d+fabric+allowance*.83+leg+muscle+quad*3.5+patella*2.1);
    let y=h+(hem*5.4+knee*6.7+thigh*6.3)*sin(2*a+phase);
    // Raise the front hem over the tongue. The rear drapes over the heel.
    y+=smoothstep(-h,754,819)*(-11+22*front+2*back+1.9*sin(a*3+phase));
    // Ease the front and back of the trousers into a curved saddle.
    // The inseam needs lateral room below the rise, even when weight
    // moves onto the other leg. Both legs end on the same centre line.
    const join=smoothstep(h,-225,-126);
    if(j<=outer){
     const theta=j*PI/outer,side=sin(theta),rim=cos(theta);
     const tx=165*side**.89;
     const tz=-11+rim*(103+15*side**.82);
     x+=join*(tx-x);
     z+=join*(tz-z);
     y+=join*(h-9+10*rim**4-y);
    }else{
     const t=(j-outer)/(sides-outer);
     x*=1-join;
     z+=join*(206*t-114-z);
     y+=join*(h+1-18*sin(PI*t)-y);
    }
    const gap=hump((h+151)/33)*(1-smoothstep(h,-148,-126));
    const inside=smoothstep(-u,.08,.56);
    x+=gap*inside*15;
    z-=gap*inside*(6+9*back)*v;
    y+=inside*(14-4*front)*hump((h+152)/21)*(1-smoothstep(h,-148,-126));
    const ao=(.946+gather*.043+fold*.025+.042*tension+slack*(.037*drape+.052*drop*fall)-.26*join*(j>outer?1:0))
     *(k===0?.37:k===1?.71:1);
    put(row,k,j,Math.max(0,x),y,z,ao);
   }
   rows.push(row);
  }
  for(const [r,[h,w,d,z0]] of hip.entries()){
   const row=[];
   for(let j=0;j<=outer;j++){
    const a=j*PI/outer,u=sin(a),v=cos(a);
    const seat=8*hump((h+86)/45)*Math.max(0,-v)*hump((u-.47)/.36);
    const gather=2.44*sin(9*a+.06*h+s*id)*u*hump((h+87)/58);
    const x=(w+gather)*u;
    const z=z0+(d+gather+seat)*v;
    const y=h+(r===0?6*v**4:0);
    put(row,r+shape.length,j,x,y,z,.99-.36*smoothstep(h,-82,16));
   }
   rows.push(row);
  }
  join(rows,triangles,s,1);
  join(rows,reduced,s,2);
  finish();
 }
}

// Offsetting the auxiliary joints after binding lets both leg segments
// use the same rest coordinates. Normals and cloth seams cross the bend.
export function bindCloth(j,thigh,shin){
 for(const s of [-1,1]){
  j['shoe'+s].add(j['ankleCloth'+s]);
  j['ankleCloth'+s].position.set(-s*.084,thigh+shin+ankleHeight,0);
  j['leg'+s].add(j['thighCloth'+s]);
  j['thighCloth'+s].position.set(-s*.084,0,0);
  j['calf'+s].add(j['shinCloth'+s]);
  j['shinCloth'+s].position.set(-s*.084,thigh,0);
 }
}
