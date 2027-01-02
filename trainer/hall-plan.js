// Raceway coordinates always face the drivers. In Ufa SYuT the table
// faces the trophy wall, so turn the entire room around the raceway.
// Physics, checkpoints, public lane colours and replay data stay local.
// Direction to a low afternoon sun in world space. An artistic choice,
// shared by the offline rays and the moving shadows. Umelets is indoors
// with no glazing. User circuits use their procedural diffuse field.
export function sunDirection(id){
 switch(id){
  case 'orsk':return [.38,.238,1];
  case 'kuznetsk':return [-.36,.262,1];
  case 'ufa':return [1,.191,.38];
  case 'anaconda':return [.23,.326,-1];
  default:return null;
 }
}
export const apron=3.6;
export const nearWall=4.68+apron;
export const roomSide=course=>course.id==='ufa'?-1:1;
export const roomYaw=course=>roomSide(course)<0?Math.PI:0;
export function hallScale(course){
 return course.id==='ufa'?{sx:1,sz:1}:
  {sx:(course.halfWidth+1.85)/7.7,sz:(course.halfDepth+2.25)/4.7};
}
// Position of the timing desk in the room's own coordinates, before
// the SYuT rotation. The seated judge faces the centre of the raceway.
export const timingDesk=({sx,sz})=>({x:7.72*sx-.51,z:2.98*sz});
export function rowPosition(course,n){
 const {sx,sz}=hallScale(course),side=roomSide(course);
 const free=Math.max(0,6.18*sx-n*.49);
 return {x:-side*Math.min(2.85*sx,free),y:-.012,z:side*(nearWall*sz-1.82)};
}

// Fit the actual outline of the deck and both ends of the
// workbench row, reserving the left side of the home view for the menu.
// Each point gives two limits on the aim point for a given lens distance.
export function hallView(course,n,aspect,menu=0){
 const row=rowPosition(course,n),side=roomSide(course);
 const fov=48,angle=.405,yaw=-.155;
 const ca=Math.cos(angle),sa=Math.sin(angle),cy=Math.cos(yaw),sy=Math.sin(yaw);
 const slope=Math.tan(fov*Math.PI/360);
 const left=(2*menu-.93)*slope*aspect,right=.93*slope*aspect,top=.76*slope,bottom=-.87*slope;
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
 const z0=Math.abs(row.z)-2.5;
 function include(x,y,z){
  const u=x*cy-(z-z0)*sy,along=x*sy+(z-z0)*cy;
  const v=y*ca-along*sa,d=y*sa+along*ca;
  l=Math.min(l,u+left*d);r=Math.max(r,u+right*d);
  b=Math.min(b,v+bottom*d);t=Math.max(t,v+top*d);
 }
 for(const p of course.road){
  for(const s of [-course.halfDeck,course.halfDeck])include((p.x+p.nx*s)*side,p.y+.04,(p.z+p.nz*s)*side);
 }
 for(const s of [-1,1]){
  const x=side*row.x+s*n*.49;
  include(x,0,side*row.z+.34);include(x,.45,side*row.z-.36);
 }
 const distance=Math.max(5.1,(r-l)/(right-left),(t-b)/(top-bottom));
 const u=(l+r-distance*(left+right))/2;
 const v=Math.max(t-distance*top,Math.min(0,b-distance*bottom));
 return {fov,yaw,angle,distance,x:u*cy-v*sa*sy,y:v*ca,z:z0-u*sy-v*sa*cy};
}

// Wall coordinates before hall scaling. Leaf, trim and thresholds keep
// their actual dimensions even when the raceway changes the room size.
export const jambHalf=.49,trimHalf=.534,doorHead=2.073;
export function hallDoors(id){
 const oak=0xab683c,cream=0xf3ece0,beech=0xdfc79c;
 const door=(wall,at,tone,exit=false,glazed=true)=>({wall,at,tone,exit,glazed});
 switch(id){
  case 'ufa':return [door('back',-.48,cream,true)];
  case 'orsk':return [door('back',-3.65,oak,true),door('back',5.55,oak)];
  case 'umelets':return [door('back',-1.91,cream)];
  case 'anaconda':return [door('back',-5.71,cream),
   door('right',-1.34,beech,true,false),door('right',.32,beech,false,false)];
  case 'kuznetsk':return [door('left',3.42,cream,true)];
  default:return [];
 }
}
export function doorPose({wall,at},sx,sz){
 if(wall==='back')return [at*sx,-4.67*sz,0];
 const side=wall==='left'?-1:1;
 return [side*7.725*sx,at*sz,-side*Math.PI/2];
}

// In plan metres along each wall. Heights are relative to the table.
// Both the cut-outs and the reflection shader use these same window banks.
export function windowBanks(id){
 const front={wall:'front',count:7,pitch:2.12,width:1.75,low:.05,high:2.43};
 const side={count:3,pitch:3.1,width:1.96,low:.06,high:1.50};
 switch(id){
  case 'ufa':return [{...side,wall:'left'},{...side,wall:'right'}];
  case 'orsk':return [front];
  case 'kuznetsk':return [front,{wall:'back',count:7,pitch:2,width:1.69,low:-.025,high:1.91}];
  case 'anaconda':return [{wall:'back',count:13,pitch:1.14,width:.32,low:1.61,high:2.58}];
  default:return [];
 }
}
export const wallPlane={back:-4.67,front:nearWall,left:-7.725,right:7.725};
export function hallWindows(id){
 return windowBanks(id).flatMap(bank=>Array.from({length:bank.count},(_,i)=>
  ({...bank,at:(i-(bank.count-1)/2)*bank.pitch})));
}
