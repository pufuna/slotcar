import {MathUtils} from 'three';
import {distanceRings} from './driver-distance.js';
const {sin,cos,PI}=Math;
const bump=x=>Math.exp(-x*x);

// Local origin at the elbow on both bones. The inner edge of the arm
// blends over a longer arc, while the point of the elbow stays defined.
export function armSkin(tools,side,face,photo){
 const {count,finish,vertex,triangles,reduced}=tools;
 const n=photo?12:20,start=count();
 const rings=[
  [-232,27,25],[-223,28,26],[-207,30,27],
  [-190,32,29],[-150,38,34],[-116,42,38],[-93,44,40],[-77,44,41],
  [-62,43,41],[-47,42,40],[-34,41,39],[-23,40,39],[-12,39,39],
  [0,39,39],[12,39,40],[24,39,40],[36,40,41],[51,41,43],[67,42,45],
  [85,43,46],[102,43,47],[121,42,47],[139,41,45],[154,39,42]
 ];
 // The cropped editor portrait ends above the elbows. On the podium
 // the arm disappears behind the plinth. Close it below the camera
 // frame at -150 mm, keeping the complete sleeve and elbow profile.
 const rows=photo?rings.filter((_,k)=>k===4||k>=7&&k%2===1)
  :[...rings.slice(0,13),[-6,39,39],rings[13],[6,39,39.4],...rings.slice(14)];
 finish(.62,side,-5);
 for(const [y,w,d] of rows){
  for(let k=0;k<n;k++){
   const a=k*2*PI/n,s=sin(a),c=cos(a);
   const inner=.83*c-.558*s*side;
   const h=Math.abs(y);
   // The skin rolls over a broad arc behind the elbow. Ease out to
   // the rigid bones before reaching the cuff and the wrist.
   const inside=MathUtils.smoothstep(inner,-.36,1);
   const roll=Math.tanh(h/42);
   const crease=h/(116+46*inside);
   const raw=roll+(crease-roll)*inside;
   const rigid=MathUtils.smoothstep(h,30,72+36*inside);
   const flex=photo?MathUtils.smoothstep(h,0,62):raw+(1-raw)*rigid;
   const blend=.5+.5*flex*Math.sign(y);
   const tendon=1.1*bump((y+208)/45)*cos(a*6-.011*y);
   const muscle=2.2*bump((y+107)/52)*cos(3*a*side-.008*y);
   const r=tendon+muscle;
   // Restore volume at the inside crease and along the ulna when
   // the two frames converge on the bent grip. Portrait arms hang down.
   const point=bump(y/17)*Math.max(0,-inner)**6;
   const pad=photo?0:inner*(inner>0?28:17)*bump(y/(inner>0?58:33))-3.2*point;
   // Distinct extensor ridge above the wrist and triceps under the sleeve.
   const lateral=.83*s*side+.558*c;
   const ridge=photo?0:3*bump((y+85)/42)*bump((lateral-.65)/.49);
   const upper=photo?0:3.2*bump((y-81)/41);
   const x=(w+r+ridge+upper*.46)*s-.558*side*pad;
   const z=(d+r+upper+ridge)*c+.83*pad+1.6*bump((y+115)/64);
   const fold=bump(y/9)*Math.max(0,inner)**4;
   const shade=1-.13*fold-.32*MathUtils.smoothstep(y,96,151)-.1*MathUtils.smoothstep(-y,230,260);
   vertex(x,y,z,face,shade,blend,'elbow'+side);
  }
 }
 distanceRings(triangles,start,rows.length,n,n,1,!photo);
 if(!photo)distanceRings(reduced,start,rows.length,n,n/2,2,true);
 return {start,n};
}


// The watch, its face and the fabric strap share the forearm transform.
// Work in the same mm coordinates for the turned case and the dial.
const watchAngle=.71;
const sx=sin(watchAngle),sz=cos(watchAngle);
export function wristwear({loft,finish},side,accent){
 const watch=side===1,strap=watch?0x192132:accent;
 finish(watch?.73:.89,0,watch?-14:-12);
 loft(strap,[[-250,28,26,0,0,.59],[-248,31,29,0,0,.86],[-246,32,31],[-224,33,32],
  [-222,32,31,0,0,.91],[-220,29,27,0,0,.64]],28);
 if(!watch)return;
 const caseFit=p=>{
  const x=p.x,y=p.y;
  p.set(sz*x+sx*y,-235-p.z,sz*y-sx*x);
 };
 const rim=0x465163;
 finish(.37,.58);
 loft(rim,[[24,17,17],[29,20,20],[31,21,21],[36,21,21],[37,20.6,20.6,0,0,1,0xc3c5bf],
  [38,20.2,20.2,0,0,1,0x151e2f],[39,19.5,19.5],[39,17.8,17.8],[38.6,17.5,17.5]],32,caseFit);
 finish(.26,.17,-13);
 loft(0x151c29,[[38.8,17.55,17.55],[39.18,17.55,17.55],[39.32,16.9,16.9]],32,caseFit);
 finish(.34,.58);
 loft(rim,[[19,2.1,2.1],[21,2.9,2.9],[23,2.9,2.9],[23.6,2.3,2.3,0,0,1,0xababab]],12,
  p=>{p.set(p.y,33-p.x,p.z);caseFit(p)});
}

export function wristMaterial(shader,clock){
 shader.uniforms.driverSeconds=clock;
 shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
 uniform float driverSeconds;
 float pointerLine(vec2 p,float a,float radius,float thickness,float edge){
  vec2 u=vec2(sin(a),cos(a));
  float t=clamp(dot(p,u),-2.8,radius);
  return seam(length(p-u*t),thickness,edge);
 }
 vec3 stopwatch(vec3 paint,vec3 p,float px){
  vec2 q=vec2(p.x*${sz.toFixed(7)}-p.z*${sx.toFixed(7)},p.y+235.);
  float r=length(q),edge=max(.16,px*.52),visible=1.-smoothstep(1.7,5.5,px);
  float a=atan(q.x,q.y+.0001);
  float ticks=seam(sin(6.*a)*2.5,.51,edge)*seam(r-14.4,1.36,edge);
  float hashMarks=seam(sin(30.*a),.37,edge)*seam(r-15.72,.63,edge);
  paint+=vec3(.39)*hashMarks*(1.-smoothstep(.38,1.1,px));
  float seconds=driverSeconds*.104719755;
  float minute=pointerLine(q,seconds/60.,10.4,.74,edge);
  float second=pointerLine(q,seconds,14.4,.46,edge);
  paint=mix(paint,vec3(.82,.87,.91),max(ticks,minute)*visible);
  paint=mix(paint,vec3(1.,.112,.045),max(second,seam(r,1.29,edge))*visible);
  return paint+vec3(.034,.04,.05)*smoothstep(2.,11.,q.y-.6*q.x);
 }
 void main() {`).replace('/* wrist finish */',`if(vFinish.z< -13.5&&vFinish.z> -14.5){
   float edge=max(.21,.56*pixelSize);
   float a=atan(vPanel.x,vPanel.z)-.71;
   float t=vPanel.y+235.;
   float stitch=seam(abs(t)-9.,.42,edge)*(.55+.45*cos(a*57.));
   float hole=seam(abs(sin(a*12.))*2.5,1.16,edge)*seam(t,1.3,edge)*smoothstep(1.,1.4,abs(a));
   diffuseColor.rgb*=1.+(.73*stitch-.68*hole)*(1.-smoothstep(1.2,3.8,pixelSize));
  }else if(vFinish.z< -12.5&&vFinish.z> -13.5){
   diffuseColor.rgb=stopwatch(diffuseColor.rgb,vPanel,pixelSize);
  }`);
}
