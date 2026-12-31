import {MathUtils,CatmullRomCurve3,Vector3} from 'three';
const {sin,cos,PI}=Math;
const bump=x=>Math.exp(-x*x);

// A longitudinal last, heel to toes. The inside of the arch is hollow,
// the forefoot broadens at the ball and rolls up towards the big toe.
// z, half width, upper height, lateral offset, outsole lift.
const last=[
 [-81,.01,48,0,7],[-80,12,65,0,6],[-77,22,78,0,5],[-72,31,86,0,4],
 [-66,37,93,0,2],[-58,42,99,0,1],
 [-48,45,103,0,0],[-26,46,99,0,0],[-6,46,95,0,0],[12,45,96,0,1],
 [31,43,101,2,4],[46,42,99,4,5],[61,43,91,5,4],[77,45,84,5,2],
 [93,49,77,5,0],[109,52,71,5,0],[124,54,65,5,0],[140,54,59,3,0],
 [156,51,55,1,1],[170,46,52,-2,3],[181,39,50,-6,6],
 [189,32,48,-10,8],[195,23,46,-12,10],[199,13,44,-13,12],[201,.01,42,-14,13]
];
const edge=[
 [0,0],[.67,0],[.89,.02],[.96,.14],[.99,.23],[1,.32],[1,.47],
 [.98,.58],[.99,.74],[.969,.88],[.94,.97],[.75,1],[0,1]
];
const thickness=z=>29-8*MathUtils.smoothstep(z,-3,135);
const deck=(z,up)=>thickness(z)+up;
function upperPoint(p,s,a,[z,w,h,offset,lift]){
 const u=sin(a),v=-cos(a),height=deck(z,lift);
 const arch=s*u<0?8*bump((z-46)/38):0;
 const rise=Math.max(0,v);
 const x=(w-arch)*.934*u*(1-.18*rise*bump((z-30)/55));
 const y=height-3+(h-height+3)*rise**.94;
 // At each pole inset the upper into the rubber. Matching end planes
 // otherwise put the dark upper directly on the light midsole.
 const seam=(1.03+1.78*(1-rise))*(bump((z+81)/9)-bump((z-201)/12));
 p.set(x+s*offset,y,z+seam);
 return .8+.22*rise-.41*bump(z/52)*rise;
}

export function trainers({loft,finish},s,id){
 const leather=[0x243045,0x353942,0x324252,0x282c35][id%4];
 const outsole=0x20232b,mid=0xd6d5cd;
 const rows=last.map(([z])=>[z,1,1]);
 // Cross-sections are perpendicular to the long axis. Increasing ring
 // angle goes from the ground up the right side, then down the left.
 loft(mid,rows,24,(p,a,k)=>{
  const [z,w,,offset,lift]=last[k];
  const i=Math.round(a*12/PI);
  const [u,h]=edge[i<=12?i:24-i];
  const side=i<=12?1:-1;
  const arch=side===-s?8*bump((z-46)/38):0;
  p.set(side*(w-arch)*u+s*offset,lift+h*thickness(z),z);
  finish(.78,0,-17);
  return [h<=.23?outsole:mid,h<.1?.35:h>.96?.67:1];
 });
 finish(.69,s,-16);
 loft(leather,rows,24,(p,a,k)=>[leather,upperPoint(p,s,a,last[k])]);
 // Padded ankle and a tongue under the last fold of the trousers.
 finish(.83,0,-16);
 loft(leather,[[74,43,58,-8],[96,46,60,-10],[102,46,58,-11],
  [107,42,54,-11],[109,35,45,-9],[101,32,43,-9]],24,(p,a)=>{
   p.y+=4*cos(2*a)-7*cos(a);
  });
 finish(.84,0,-18);
 loft(0x282c36,[[86,32,39,-6],[101,35,41,-5],[141,33,38,-5]],16);
 // The tongue holds a different angle on the medial side of each shoe.
 // Use the very same eyelet layout as the cloth shader. At a crossover
 // one strand dips under its partner, then rises again at the eyelet.
 const lace=id%3===1?0x929ca6:0xd9d8d1;
 finish(.8,0,-18);
 const path=Array.from({length:13},(_,i)=>[i,1,1]);
 const section=[0,0,0,0,0];
 function cross(p,a,k,row,dir){
  const u=-cos(PI*k/12),t=(u*dir+1)*.5;
  const z=62+14*(row+t)+2.35*sin(a);
  const i=last.findIndex(r=>r[0]>=z),start=last[i-1];
  const r=(z-start[0])/(last[i][0]-start[0]);
  for(let j=0;j<section.length;j++)section[j]=start[j]+r*(last[i][j]-start[j]);
  const [,w,,offset]=section;
  const inset=s*u<0?4.2*(1-MathUtils.smoothstep(z,54,107)):0;
  const x=s*5+u*(24+1.4*(row+t)-inset);
  const width=w-(s*u<0?8*bump((z-46)/38):0);
  // Invert the width taper in upperPoint at this exact instep height.
  const taper=.18*bump((z-30)/55),ratio=(x-s*offset)/(.934*width);
  let lateral=ratio;
  for(let n=0;n<4;n++)lateral=ratio/(1-taper*Math.sqrt(1-lateral*lateral));
  upperPoint(p,s,PI-Math.asin(lateral),section);
  const over=dir===s;
  p.y+=1.3+cos(a)*.95+(over?2.62*bump(u/.43):0)-3.4*u**38;
  return [lace,(over?1:1-.71*bump(u/.227))*(1-.43*u**20)*(.81+.19*cos(a))];
 }
 for(let row=0;row<5;row++)for(const dir of [-1,1]){
  loft(lace,path,8,(p,a,k)=>cross(p,a,k,row,dir),true);
 }
 // Bottom bar and tie. The flat braid follows a smooth centreline. Its
 // wide axis turns with the path. Suppress the small pieces at a distance.
 function braid(points,n,width=2.3,height=1.1,tint=lace){
  const curve=new CatmullRomCurve3(points.map(([x,y,z])=>new Vector3(x*s,y,z)));
  const axis=new Vector3(),across=new Vector3(),up=new Vector3();
  const rings=Array.from({length:n+1},(_,i)=>[i,1,1]);
  const base=new Vector3();
  loft(tint,rings,6,(p,a,k)=>{
   if(!a){
    curve.getPoint(k/n,base);
    curve.getTangent(k/n,axis);
    across.set(-axis.z,0,axis.x).normalize();
    up.crossVectors(across,axis);
   }
   p.copy(base).addScaledVector(across,width*sin(a)).addScaledVector(up,height*cos(a));
   return [tint,.74+.21*cos(a)+.045*sin(.84*k)];
  },true);
 }
 braid([[-26,51,132],[-20,58,133],[5,63,133],[30,57,133],[36,50,132]],10);
 for(const d of [-1,1]){
  const inner=d<0;
  const x=inner?-15:29;
  braid([[x,72,62],[x,81,62],[d*16+5,89,61],[d*7+5,95,61],[4,97,63]],8);
  const l=inner?33:39;
  braid([[5,97,64],[4+17*d,101,60],[4+(l-7)*d,94,58],
   [4+l*d,84,63],[4+(l-6)*d,85,70],[4+17*d,93,71],[5,97,65]],16);
  const z=inner?93:84,r=inner?39:41;
  braid([[4,97,61],[4+16*d,94,67],[4+26*d,81,z-13],[4+(r-4)*d,68,z-6],[4+r*d,60,z]],12);
  braid([[4+r*d,60,z],[4+(r+1)*d,54,z+2],[4+(r+2)*d,48,z+3]],3,1.62,1.52,0x87919b);
 }
 braid([[-1,94,67],[1,99,66],[6,101,62],[9,95,59]],7,4.2,2.6);
 finish();
}
