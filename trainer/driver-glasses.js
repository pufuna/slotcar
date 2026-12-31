import {BufferGeometry,Float32BufferAttribute,DoubleSide,Mesh,ShaderMaterial,Vector3} from 'three';

// All frame dimensions are in the same millimetre space as the face.
// Generate both the optical surface and the eyewire from this boundary.
const black=0x252631,metal=0xa9b1bc;
const {sin,cos,PI}=Math;
const depth=(x,y)=>94.6-.158*(x-34)+.088*(y-102)-.0028*(x-34)**2-.0031*(y-102)**2;
function rim(p,side,t,r=1){
 const a=t-.169*sin(4*t);
 const u=cos(a),v=sin(a);
 const spread=x=>Math.sign(x)*Math.abs(x)**.624;
 const x=34.3+r*(24.75*spread(u)+1.2*v);
 const y=101.2+r*(13.85*spread(v)+.72*u+1.13*v*v);
 return p.set(x*side,y,depth(x,y));
}

// The podium has a smaller surface budget. Match the glass boundary to
// its frame at either resolution and only thin the interior rings.
const segments=photo=>photo?24:32;
export function spectacles({count,vertex,triangles,reduced,finish,loft},width,ear,photo){
 const steps=segments(photo);
 const p=new Vector3(),next=new Vector3();
 const profile=[[0,1.66],[1.25,1.21],[1.18,-1.43],[-1.02,-1.58],[-1.18,1.07]];
 const stride=profile.length;
 finish(.34,.25);
 for(const side of [-1,1]){
  const base=count();
  const angle=k=>k*2*PI/steps;
  for(let k=0;k<steps;k++){
   const t=angle(k);
   rim(p,side,t-.001);
   rim(next,side,t+.001).sub(p);
   const length=Math.hypot(next.x,next.y);
   const dx=next.y/length,dy=-next.x/length;
   rim(p,side,t);
   for(const [w,z] of profile){
    vertex(p.x+dx*w,p.y+dy*w,p.z+z,black,z<0?.65:1);
   }
  }
  // Match the head's invariant silhouette across camera distances.
  function shell(out){
   for(let k=0;k<steps;k++){
    const row=base+k*stride,other=base+((k+1)%steps)*stride;
    for(let i=0;i<stride;i++){
     const n=(i+1)%stride;
     out.push(row+i,row+n,other+i,other+i,row+n,other+n);
    }
   }
  }
  shell(triangles);
  if(!photo)shell(reduced);
  // From the hinge the temple flares just beyond the cheekbone, rests
  // on the top of the ear and turns down behind the pinna.
  const top=ear+2.42;
  const arm=[[58.5,110,89.7,1.76],[62,110,87,2.22],[65.4,110,84,2.18],[66.5,110,81,2.06],
   [67.5,110,77,2.1],[69,110,60,1.8],[72,110,33,1.62],[76*width,top,5,1.9],
   [78*width,top,-14,2],[78*width,top-.46,-22,2],[78*width,top-3.1,-31,2.1],
   [77*width,top-11,-38,2.3],[75*width,top-22,-42,1.55]];
  loft(black,arm.map((_,k)=>[k,1,1]),4,(v,a,k)=>{
   const [x,y,z,h]=arm[k],bend=k<9?0:(k-9)*.39;
   const tint=k===2?0x9197a1:black;
   v.set(side*x+1.47*sin(a+PI/4),y+h*1.35*cos(a+PI/4)*cos(bend),z-h*1.35*cos(a+PI/4)*sin(bend));
   return [tint,k===3?.62:1];
  });
  // An angled nose pad and the metal foot between it and the eyewire.
  loft(0x968078,[[94.1,.62,1,85,side*10.4],[96,1.48,2.86,84.7,side*9.5],
   [101,1.34,2.61,84.1,side*8.25],[103,.57,1.71,83.5,side*8]],5);
  loft(metal,[[0,1,1],[1,1,1],[2,1,1]],4,(v,a,k)=>{
   v.set(side*9-.77*sin(a),98+.74*cos(a)+k,85.6+5.25*k);
  });
 }
 // The bridge arches over the root of the nose.
 loft(black,[[0,1,1],[1,1,1],[2,1,1],[3,1,1],[4,1,1]],6,(v,a,k)=>{
  const t=(k-2)*.5;
  v.set(t*10.6,108.7-2.6*t*t-1.63*sin(a),98.3-1.6*t*t+1.41*cos(a));
 });
 finish();
}

function lenses(photo){
 const steps=segments(photo),rings=photo?2:3;
 const positions=[],normals=[],indices=[],uv=[],p=new Vector3(),n=new Vector3();
 for(const side of [-1,1]){
  const centre=positions.length/3;
  for(let r=0;r<=rings;r++){
   for(let k=0;k<(r?steps:1);k++){
    rim(p,side,2*PI*k/steps,r/rings);
    positions.push(p.x*.001,p.y*.001,p.z*.001);
    n.set(side*(.158+.0056*(side*p.x-34)),.0062*(p.y-102)-.088,1).normalize();
    normals.push(n.x,n.y,n.z);
    uv.push((p.x-34.3*side)/25,(p.y-101.2)/14);
    if(!r)continue;
    const i=centre+1+(r-1)*steps+k,j=centre+1+(r-1)*steps+(k+1)%steps;
    if(r===1)indices.push(centre,i,j);
    else indices.push(i-steps,i,j,j,j-steps,i-steps);
   }
  }
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setAttribute('normal',new Float32BufferAttribute(normals,3));
 g.setIndex(indices);
 return g;
}

// The uncoated rim catches more light than the centre. Two broad window
// reflections move with the normal, even in the orthographic profile.
export function fitLenses(head,owner,photo){
 const material=new ShaderMaterial({
  transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
  vertexShader:`
   varying vec3 eyeRay,lensNormal;
   varying vec2 sector;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    lensNormal=normalMatrix*normal;
    eyeRay=isOrthographic?vec3(0.,0.,1.):-p.xyz;
    sector=uv;
   }`,
  fragmentShader:`
   varying vec3 eyeRay,lensNormal;
   varying vec2 sector;
   float strip(float x,float w,float feather){
    return 1.-smoothstep(w-feather,w+feather,abs(x));
   }
   void main(){
    vec3 n=normalize(lensNormal),v=normalize(eyeRay);
    vec3 r=reflect(-v,n);
    float incidence=abs(dot(v,n));
    float edge=max(.014,length(fwidth(r))*.63);
    float sky=strip(r.y+.125,.21,.062+edge)*smoothstep(-.13,.37,r.z);
    float window=strip(r.x+.345,.156,.016+edge)*(1.-strip(r.x+.345,.012,.007+edge));
    float light=strip(r.y+.15,.041,.016+edge)*strip(r.x-.39,.36,.15+edge);
    float gleam=sky*(.223*window+.116*light)*(.17+.75*smoothstep(-.31,-.137,r.y));
    float rim=smoothstep(.86,1.,max(abs(sector.x),abs(sector.y)));
    float fade=smoothstep(0.,.16,incidence);
    gl_FragColor=vec4(mix(vec3(.049,.081,.11),vec3(.69,.85,1.),smoothstep(.0,.13,gleam)),
     fade*(.063+.081*rim+.23*pow(1.-incidence,4.)+gleam));
    #include <colorspace_fragment>
   }`
 });
 const pair=new Mesh(lenses(photo),material);
 pair.name='pilot-lenses';
 head.add(pair);
 owner.addEventListener('dispose',()=>{
  pair.removeFromParent();pair.geometry.dispose();material.dispose();
 });
 return pair;
}
