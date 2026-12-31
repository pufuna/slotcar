import {MathUtils} from 'three';
const {sin,cos,PI}=Math;
const bump=x=>Math.exp(-x*x);

// A longitudinal last, heel to toes. The inside of the arch is hollow,
// the forefoot broadens at the ball and rolls up towards the big toe.
// z, half width, upper height, lateral offset, outsole lift.
const last=[
 [-80,.002,47,0,9],[-78,19,71,0,7],[-74,32,89,0,5],[-63,41,98,0,2],
 [-48,45,103,0,0],[-26,46,99,0,0],[-6,46,95,0,0],[12,45,96,0,1],
 [31,43,101,2,4],[46,42,99,4,5],[61,43,91,5,4],[77,45,84,5,2],
 [93,49,77,5,0],[109,52,71,5,0],[124,54,65,5,0],[140,54,59,3,0],
 [158,50,54,0,2],[173,43,51,-4,5],[186,32,48,-10,9],
 [194,20,45,-14,12],[198,.002,40,-15,14]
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
 const seam=(1.03+1.78*(1-rise))*(bump((z+80)/8)-bump((z-198)/10));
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
 // The two flat runs cross at slightly different heights. Seat both
 // ends below the facing and follow the curved instep between eyelets.
 const lace=id%3===1?0x929ca6:0xd9d8d1;
 finish(.72,0,-18);
 const path=Array.from({length:9},(_,i)=>[i,1,1]);
 const section=[0,0,0,0,0];
 for(let row=0;row<5;row++)for(const direction of [-1,1]){
  loft(lace,path,8,(p,a,k)=>{
   const u=k/4-1;
   const z=62+row*14+7*(1+u*direction)+2.47*sin(a);
   const i=last.findIndex(r=>r[0]>=z),start=last[i-1];
   const r=(z-start[0])/(last[i][0]-start[0]);
   for(let j=0;j<section.length;j++)section[j]=start[j]+r*(last[i][j]-start[j]);
   upperPoint(p,s,PI-u*(.76-.025*row),section);
   const cross=direction>0?2.16*bump(u/.44):0;
   p.y+=1.02+cos(a)*.89+cross-3.1*u**8;
  },true);
 }
 finish();
}
