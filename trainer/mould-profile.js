// The only representation passed between peers is a fixed tool for a given
// class. No indices, triangle buffers, file names or materials travel over
// the network. A sample is a signed height in 0.2 mm local mould units.
export const nx=43,nz=17,points=nx*nz;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const classes={g7:'W',prod24:'P',prod32:'p',junior32:'u',junior24:'U',es24:'E',es32:'e',f132:'F'};
const prefix=id=>'m1'+classes[id];
export const validMould=(id,code)=>typeof code==='string'&&code.length===points+3&&
 code.startsWith(prefix(id))&&/^[A-Za-z0-9_-]+$/.test(code);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function ramp(x,a,b){
 const t=clamp((x-a)/(b-a),0,1);
 return t*t*(3-2*t);
}
// Work in the upper sheet only. Leave the cut edges, wheel openings,
// exposed gears, cockpit and guide in their original positions.
function limits(id,u,v){
 const f=id==='f132',prod=id.startsWith('prod'),x=u*169-85,z=Math.abs(v*39);
 const border=ramp(u,0,.11)*ramp(1-u,0,.11)*ramp(1-Math.abs(v),0,.29);
 if(f)return [-1.6*border,3*border];
 const cockpit=prod?1:1-ramp(24-Math.abs(x-3),0,9)*ramp(24-z,0,9);
 const up=(prod?4.8:5.8)*border*cockpit;
 const wheel=ramp(Math.abs(x+51),14,20);
 const guide=1-ramp(x,30,51)*ramp(25-z,0,10);
 const cabin=prod?1-ramp(39-Math.abs(x+6),0,11)*ramp(27-z,0,10):1;
 const down=(prod?3.2:3)*border*cockpit*wheel*guide*cabin;
 return [-down,up];
}
export function encodeMould(id,samples){
 if(!Object.hasOwn(classes,id)||samples.length!==points)throw Error('Проверьте класс и размер сетки.');
 let code=prefix(id);
 for(let i=0;i<points;i++){
  const n=samples[i];
  if(!Number.isFinite(n))throw Error('Некорректная высота профиля.');
  const [lo,hi]=limits(id,Math.floor(i/nz)/(nx-1),2*(i%nz)/(nz-1)-1);
  code+=alphabet[32+Math.round(clamp(n,lo,hi)*5)];
 }
 return code;
}
export function decodeMould(id,code){
 if(!validMould(id,code))return new Float64Array(points);
 return Float64Array.from(code.slice(3),c=>(alphabet.indexOf(c)-32)/5);
}
export const canonicalMould=(id,code)=>validMould(id,code)&&encodeMould(id,decodeMould(id,code))===code;
// Monotone cubic interpolation through the control net, with zero tangent
// at local extrema. Do not let a spline overshoot a protected area.
function cubic(a,b,c,d,t){
 const slope=(l,r)=>l*r>0?2*l*r/(l+r):0;
 return b+(c-b)*t*t*(3-2*t)+t*(1-t)*((1-t)*slope(b-a,c-b)-t*slope(c-b,d-c));
}
export function pressing(id,shape){
 if(!validMould(id,shape))return null;
 const h=decodeMould(id,shape);
 return (u,v)=>{
  if(u<=0||u>=1||Math.abs(v)>=1)return 0;
  const x=u*(nx-1),y=(v+1)*(nz-1)*.5;
  const i=Math.min(nx-2,Math.floor(x)),j=Math.min(nz-2,Math.floor(y));
  function row(k){
   const b=k*nz+j;
   return cubic(h[b-(j>0?1:0)],h[b],h[b+1],h[b+(j<nz-2?2:1)],y-j);
  }
  return cubic(row(Math.max(i-1,0)),row(i),row(i+1),row(Math.min(nx-1,i+2)),x-i);
 };
}
export const heightLimit=id=>id==='g7'?33:id==='es24'||id==='junior24'?34.9:id==='junior32'?43:id==='es32'?36.4:id==='prod24'?34.95:id==='prod32'?39:Infinity;
export function shapedHeight(id,shape,stock){
 const sample=pressing(id,shape);
 if(!sample)return stock;
 const ceiling=heightLimit(id);
 return (row,z)=>{
  const y=stock(row,z),delta=sample((row[0]+85)/169,z/39);
  return y+Math.min(delta,Math.max(0,ceiling-y));
 };
}
// Half-width at the skirt, shared by the shell and the ES pin heads.
export const skirtEdge=x=>41-.6*ramp(x,67,84)-.14*Math.exp(-(((x-2)/23)**2));
export const trimmedX=x=>x-.165*Math.min(0,x+69)-.111*Math.max(0,x-69);
