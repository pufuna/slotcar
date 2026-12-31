// The socket is part of the unscaled head. Only the eyelid keys close.
// A single curved surface per eye carries the sclera, iris and pupil.
// Positions here are in metres, except for the loft and shader (mm).
export const eyeLine=.102;
export const eyeCentre=.03065,eyeDepth=.0639,eyeRadius=.0138;
const colours=[0x426b70,0x714832,0x58683f,0x865d35,0x497986,0x633f27];

export function eyes({attach,loft,finish},id){
 attach('eyes');
 const r=eyeRadius*1000;
 const rings=[-.29,0,.27,.54,.73,.85,.92,.962,.987,.998,.99998].map(t=>{
  const radius=r*Math.sqrt(1-t*t);
  return [r*t,radius,radius];
 });
 for(const side of [-1,1]){
  attach('iris'+side);
  finish(.67,0,-8);
  loft(colours[id%colours.length],rings,24,p=>{p.set(p.x,-p.z,p.y)});
 }
 finish();
}

export function aimEyes(j,open,shift,pitch=0){
 const {head,eyes}=j;
 eyes.position.set(0,eyeLine,0).applyQuaternion(head.quaternion).add(head.position);
 eyes.quaternion.copy(head.quaternion);
 // This scale is read by the eyelid shader through a zero-weight bone.
 eyes.scale.y=open;
 const yaw=Math.asin(shift/eyeRadius);
 for(const side of [-1,1]){
  const eye=j['iris'+side];
  eye.position.set(side*eyeCentre,0,eyeDepth).applyQuaternion(head.quaternion).add(eyes.position);
  eye.quaternion.copy(head.quaternion);
  eye.rotateX(pitch);
  eye.rotateY(yaw);
 }
}

// Measure the lid shadow in the head frame so it stays put as the
// optical axis turns. The blink control only scales the vertical column.
export const lidShadow=`
 if(finish.z== -8.){
  vec3 right=boneMatY[0].xyz;
  vec3 up=cross(boneMatY[2].xyz,right);
  vec3 local=mat3(boneMatX)*position*1000.;
  float x=dot(local,right);
  float blink=clamp((1.-length(boneMatY[1].xyz))/.915,0.,1.);
  vPlate=dot(local,up)+(.013-.022*blink)*x*x+6.6*blink;
 }
`;

export const eyeSurface=`
 vec3 eyeColour(vec3 tint,vec3 p,float px,float level){
  // The aperture only affects the shadow. The upper lid crosses
  // the cornea in depth, without changing the pupil's aspect ratio.
  float r=length(p.xy);
  float aa=clamp(.65*px,.15,2.1);
  float fine=1.-smoothstep(.42,1.52,px);
  float corner=smoothstep(4.4,11.8,abs(p.x));
  vec3 sclera=mix(vec3(.505,.472,.44),vec3(.363,.16,.148),corner);
  float tissue=p.y+.25*sin(p.x*1.6)+.28*grain(p.xy*.53);
  float capillary=seam(tissue+1.6,.083,aa)+.71*seam(tissue-.43*p.x+2.7,.095,aa);
  sclera*=1.-corner*fine*capillary*vec3(.04,.31,.23);
  float rim=1.-smoothstep(5.65-aa,5.65+aa,r);
  float pupil=1.-smoothstep(2.24-aa,2.24+aa,r);
  vec2 dir=p.xy/max(.01,r);
  float band=grain(dir*17.4+vec2(.51,-.14)*r);
  float silk=grain(dir*42.1+.63*r);
  float grainy=band+.57*silk;
  float collarette=seam(r-3.23-.63*band,.46,aa);
  vec3 iris=tint*(.94+fine*(.53*band+.78*grainy));
  iris=mix(iris,vec3(.23,.115,.039),.38*collarette*fine);
  iris*=1.-.73*smoothstep(4.55,5.46,r);
  iris=mix(iris,vec3(.002,.003,.004),pupil);
  float shade=1.-.83*smoothstep(-1.4,3.8,level);
  float lower=1.-smoothstep(-4.3,-1.85,level);
  return mix(sclera,iris,rim)*shade*(1.-.23*corner-.22*lower);
 }
`;

export const cornealReflection=`
 if(abs(surface+8.)<.5){
  // The key moves across the cornea as the eye or the light turns.
  // Widen the lobe at a distance while preserving its integrated power.
  vec3 eyeView=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
  eyeRay=reflect(-eyeView,normal);
  eyeRadiusSq=.011+.043*pixelSize*pixelSize;
  eyeGlint=(1.-smoothstep(2.6,4.2,vPlate))*(1.-smoothstep(.83,2.8,pixelSize));
  eyeGlint*=smoothstep(-.1,.56,eyeRay.z);
 }
`;
