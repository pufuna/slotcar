import {archRadius,cutLip,rearStation} from './shell-fit.js';
import {skirtEdge,shapedHeight} from './mould-profile.js';
import {printArt,raceNumber} from './stencils.js';
import * as T from 'three';
import {printFrontWheels} from './wheels.js';

// Millimetres. Longitudinal stations estimated from ISRA Atlantic City
// Euro24 photos 1, 61 and 64. Width runs along Z, nose towards +X.
const stations=[
 // x     deck   bridge  flange   rib    width of centre
 [-85,   34.35, 34.35, 34.35,  0,    8],
 [-82,   32.8,  32.8,  32.8,   0,    8],
 [-78,   30,    30,    30,     0,    8],
 [-73,   28.7,  28.7,  28.7,   0,    8],
 [-65,   28.1,  28.1,  28.1,   0,    8],
 [-62.8, 27.8,  27.8,  27.8,   0,    8],
 [-61.5, 26.8,  27.8,  26.8,   0,    8],
 [-60,   21.8,  27.1,  25.3,   0,    8.6],
 [-55,   21.3,  25.4,  24.7,   1,    9.5],
 [-47,   21.1,  25.3,  23.8,   2.2,  11.6],
 [-40,   19.8,  23.8,  20.1,   3.8,  13],
 [-30,   14.2,  22,    17.9,   5.2,  15],
 [-16,   11.5,  20.7,  17.2,   7,    17.9],
 [-9,    10.4,  20.6,  17.1,   4,    18.8],
 [0,      9.2,  19.8,  16.9,   0,    18.8],
 [15,     8.3,  18,    16.9,   0,    17.7],
 [25,     7.8,  14.7,  17.2,   2.1,  14.9],
 [37,     7.2,  12.5,  18.8,   2,    11.3],
 [49,     6.5,  10.6,  20.4,   0,    9.9],
 [54,     6.4,  10.1,  20.1,   0,    9.7],
 [60,     6.3,   9.8,  17.7,   0,    9.3],
 [64,     6.1,   9.5,  14.7,   0,    8.7],
 [72,     5.2,   8,    10.3,   0,    7.1],
 [79,     4.2,   5.3,   6.1,   0,    4.3],
 [83,     3,     3.1,   3.2,   0,    3],
 [84,     1.65,  1.65,  1.65,  0,    3]
];
const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;
const gaussian=x=>Math.exp(-x*x);
export function profile(x,stations){
 const i=stations.findIndex(s=>s[0]>=x);
 if(i<=0)return stations[i===0?0:stations.length-1];
 const a=stations[i-1],b=stations[i];
 const c=stations[Math.max(0,i-2)],d=stations[Math.min(stations.length-1,i+1)];
 const span=b[0]-a[0],t=(x-a[0])/span;
 return a.map((v,k)=>{
  const left=span*(b[k]-c[k])/(b[0]-c[0]),right=span*(d[k]-v)/(d[0]-a[0]);
  return lerp(v,b[k],t*t*(3-2*t))+t*(1-t)*(left*(1-t)-right*t);
 });
}
function upper(row,z){
 const [x,deck,bridge,lip,crest,w]=row;
 const a=Math.abs(z);
 const cockpit=1-smooth(Math.abs(x-5),10,18);
 const wing=smooth(x,-63,-58)*(1-smooth(x,76,84));
 const centre=1-smooth(a,w-4,w+1.5);
 const front=smooth(x,27,51)*(1-smooth(x,58,68));
 const ridge=lerp(36,20.5,front);
 const shoulder=smooth(a,ridge-4,ridge+2);
 let y=lerp(deck,bridge,centre);
 y=lerp(y,lip,shoulder);
 y+=crest*gaussian((a-.42*w)/(x<0?2.45:3.1));
 y+=wing*(.58*gaussian((a-37.6)/2.3)+.58*gaussian((a-28)/8));
 // Twin moulded pockets. A shallow blank stays alongside the driver.
 const pocket=Math.pow((x-5)/13,4)+Math.pow((a-7.9)/6.7,4);
 y-=(z<0?6.6:2.1)*(1-smooth(pocket,.47,1.26));
 y+=.44*gaussian((pocket-1.22)/.43)*cockpit;
 // Flutes above the motor and short pressure-formed ridges by the front arches.
 for(let i=0;i<4;i++){
  y+=.47*gaussian((x+44-i*2.35+.06*(a-23))/.63)*smooth(a,13,16)*(1-smooth(a,26,29));
  y+=.26*gaussian((x-22-i*1.76)/.55)*smooth(a,30,32)*(1-smooth(a,36,38));
 }
 y+=1.27*gaussian((x+53)/4.3)*gaussian((a-37)/1.6);
 return y;
}
export const euroHeight=(x,z)=>upper(profile(x,stations),z);
export function euroShell(add,trim,fine,rival,shape){
 return loftShell(add,trim,fine,stations,shapedHeight('es24',shape,upper),8.65,1,rival);
}

// Shared cut lines and developed UVs. Track the real tyre radius even when
// the body has different longitudinal and vertical scale (ES-32).
export function loftShell(add,trim,fine,stations,upper,radius,stretch,rival=false){
 const positions=[],uv=[],indices=[];
 // Preserve the same envelope and wheel cutouts on distant opponents.
 const step=rival?2.6:fine?.5:1;
 const xs=[];
 for(let i=0;i<=Math.round(169/step);i++)xs.push(-85+i*step);
 // Exact lower corners keep the wheel opening from leaning with tessellation.
 const well=archRadius(radius),span=well*stretch;
 for(const side of [-1,1])xs.push(rearStation+side*span,rearStation+side*(span+.01));
 xs.sort((a,b)=>a-b);
 const sides=[[],[]];
 let row=0;
 for(const x of xs){
  const shape=profile(x,stations);
  const a=Math.abs(x-rearStation)/stretch;
  const foot=a<=well+1e-6?radius+Math.sqrt(Math.max(0,well**2-a*a)):1.18+.035*Math.sin(x*1.7);
  const edge=skirtEdge(x);
  const cross=[];
  const h=upper(shape,39);
  const v=Math.min(1,(h-foot)*.35);
  for(let j=0;j<=Math.round(78/step);j++){const z=-39+j*step;cross.push([z,upper(shape,z),z])}
  for(const s of [-1,1]){
   const flank=[[edge-.93,h-.19*v,39.62],[edge-.4,h-.62*v,40.1],
    [edge-.14,h-1.27*v,40.55],[edge,foot+(h-foot)*.28,0],[edge,foot,0]];
   for(const [z,y] of flank){
    const p=[s*z,y,s*(74-y)];
    if(s>0)cross.push(p);else cross.unshift(p);
   }
   sides[s===1?1:0].push([x,foot,s*edge]);
  }
  row=cross.length;
  for(let j=0;j<row;j++){
   const [z,y,t]=cross[j],i=positions.length/3;
   positions.push(x,y,z);uv.push(.5+x/204.8,.5-t/153.6);
   if(i>=row&&j)indices.push(i-row-1,i-row,i,i-row-1,i,i-1);
  }
 }
 // The cut edge is exposed at the rear arch and the lip of the wing.
 for(const path of [...sides,Array.from({length:row},(_,j)=>positions.slice(j*3,j*3+3))]){
  const p=[],idx=[];
  for(const [x,y,z] of path){
   const i=p.length/3;
   p.push(x,y,z,x,y-cutLip,z-Math.sign(z)*cutLip);
   if(i)idx.push(i-2,i-1,i,i-1,i+1,i);
  }
  add(trim,mesh(p,new Float32Array(p.length/3*2),idx));
 }
 const sheet=mesh(positions,uv,indices);
 sheet.userData.loft={width:row,arch:rearStation};
 return sheet;
}
function mesh(points,uv,index){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);g.computeVertexNormals();
 return g;
}

// Original two-colour paint masks, with an unprinted border between colours.
// Side artwork is positioned from the sill, independent of the shoulder height.
export function euroPaint(scheme,fine){
 const canvas=document.createElement('canvas');
 paintEuro(canvas,scheme,fine?20:10);
 const map=new T.CanvasTexture(canvas);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
 return map;
}
export function paintEuro(canvas,scheme,s=canvas.width/204.8){
 canvas.width=204.8*s;canvas.height=153.6*s;
 const c=canvas.getContext('2d');
 c.translate(canvas.width/2,canvas.height/2);c.scale(s,s);
 const ink='#121628',ivory='#fffdf5',base=scheme.base,accent=scheme.accent;
 const word=(str,x,y,height,width,colour)=>{
  c.fillStyle=colour;c.font='italic 1000 '+height+'px Arial, sans-serif';
  c.textAlign='center';c.fillText(str,x,y,width);
 };
 const path=(colour,...p)=>{
  c.beginPath();for(const [x,z] of p)c.lineTo(x,z);
  c.closePath();c.fillStyle=colour;c.fill();
 };
 const stock=scheme.stock!==false;
 c.fillStyle=base;c.fillRect(-103,-77,206,154);
 if(!stock)printArt(c,scheme);
 for(const side of [-1,1]){
  c.save();c.scale(1,side);
  if(stock){
  path(ivory,[-62,10],[-18,18],[19,19],[38,36],[72,45],[-62,48]);
  path(accent,[-62,11.4],[-18,19.5],[18.4,20.5],[37.6,37.5],[68,45],[-62,48]);
  path(base,[-64,33],[14,32],[44,46],[-64,53]);
  path(ivory,[-87,50],[-60,53],[10,56],[39,46],[48,47],[10,59],[-87,55]);
  path(accent,[-87,51],[-60,54],[10,57],[39,47],[47,47],[10,62],[-87,58]);
  }
  path(ink,[-85,71],[81,71],[85,78],[-86,78]);
  // Printed light masks with contrasting bezels. No raised headlight glass.
  path(ivory,[58,38],[56,25],[74,32],[77,38]);
  path(ink,[58.6,37.4],[57,26.4],[73.5,32.4],[76,37.4]);
  for(const [x,z,r] of [[60.9,32.4,2.84],[68.9,34,2.05]]){
   const shine=c.createRadialGradient(x-.7,z-.7,.04,x,z,r);
   for(const [t,col] of [[0,'#fff'],[.46,'#fffae7'],[.69,'#8e9ba8'],[.91,'#f4fcff'],[1,'#344358']])shine.addColorStop(t,col);
   c.fillStyle=shine;c.beginPath();c.arc(x,z,r,0,Math.PI*2);c.fill();
  }
  c.save();c.scale(side,1);
  if(stock)word('SLOTCAR',-8*side,68.7,8.2,38,base==='#f6f7fa'||base==='#ffcb06'?ink:ivory);
  c.restore();c.restore();
 }
 if(stock){
 // Narrow nose stripe, race numbers and the rear deck print.
 c.fillStyle=ivory;c.fillRect(22,-3.3,59,6.6);
 c.fillStyle=accent;c.fillRect(22,-.45,59,.9);
 c.save();c.translate(44,0);c.rotate(-Math.PI/2);
 c.fillStyle=ivory;c.beginPath();c.arc(0,0,8.35,0,2*Math.PI);c.fill();
 c.lineWidth=.27;c.strokeStyle=ink;c.stroke();word(raceNumber(scheme,'24'),-.35,4.25,12,12,ink);c.restore();
 c.save();c.translate(-72.3,0);c.rotate(-Math.PI/2);
 word('S L O T C A R',0,4.5,11.6,62,base==='#f6f7fa'||base==='#ffcb06'?ink:ivory);
 c.restore();
 printArt(c,scheme);
 }
 c.save();c.scale(1,1.302);
 printFrontWheels(c,1.302,.858);c.restore();

}

// A shallow vac-formed driver insert with the steering wheel, shoulders,
// harness, gauntlets, full-face helmet, visor pivots and rolled edge.
export function driver({add:put,black,lacquer,scheme,rival},{x=0,y=0,z=-7.65,scale=1}={}){
 function add(m,g,X=0,Y=0,Z=0){
  put(m,g.translate(X,Y,Z-z).scale(scale,scale,scale),x,y,z);
 }
 function oval(m,X,Y,Z,l,h,w){
  add(m,new T.SphereGeometry(1,rival?10:48,rival?6:20).scale(l,h,w),X,Y,Z);
 }
 const white=lacquer({color:0xfff9ea}),glove=lacquer({color:0xffbb0a});
 const suit=new T.MeshStandardMaterial({color:0x233145,roughness:.7});
 const band=lacquer({color:scheme.accent}),visor=lacquer({color:0x07121d,roughness:.12});
 const line=(m,r,...pts)=>{
  const path=pts.map(([x,y,d])=>new T.Vector3(x,y,z+d));
  add(m,new T.TubeGeometry(new T.CatmullRomCurve3(path),rival?6:18,r,rival?4:8,false));
 };
 oval(black,5,14.2,z,12.85,2.67,6.38);
 oval(suit,2,16.7,z,6.45,2.7,5.75);
 oval(black,-3.6,18.3,z,3.6,3.15,5.25);
 for(const side of [-1,1]){
  line(suit,1.6,[1,17,side*3],[3,18.2,side*4.6],[7,17.7,side*4.35],[11,19.2,side*3.1]);
  line(white,.33,[3,19.6,side*4.4],[7,19.18,side*4.3],[10,20.35,side*3.5]);
  line(band,.57,[1,19.9,side*2.7],[4.3,19.3,side*2.15],[6.8,18,side*.8]);
  oval(glove,11.7,19.5,z+side*3.55,1.85,1.43,1.37);
  oval(white,12.5,20.38,z+side*3.15,1.08,.72,.72);
  line(black,.44,[11.7,19.3,side*3.6],[11.3,19,0],[12,17.1,0]);
 }
 add(black,new T.TorusGeometry(3.76,.55,10,40).rotateY(1.33).rotateZ(.27),11.7,18.67,z);
 oval(band,11.36,19.12,z,.82,.91,.93);
 // The shield only spans the front arc, leaving the back of the helmet painted.
 oval(white,-.64,22.58,z,4.64,4.88,4.56);
 oval(white,1.13,20.42,z,3.31,1.82,3.82);
 for(const [y,rise,w,m] of [[22.8,1.52,4.7,black],[22.87,1.2,4.81,visor],[24.05,.25,4.86,band]]){
  const patch=new T.SphereGeometry(1,40,12,Math.PI*.475,Math.PI*1.05,Math.PI*.32,Math.PI*.36);
  add(m,patch.scale(w,rise*1.9,w).rotateX(-.02),-.45,y,z);
 }
 for(const s of [-1,1]){
  oval(band,-.65,22.76,z+s*4.69,.75,.75,.24);
  oval(white,-.65,22.76,z+s*4.9,.37,.37,.1);
  line(band,.4,[-4.5,24.5,s*.9],[-2.2,27.1,s*.93],[.5,27.24,s*.89],[3.22,25.44,s*.68]);
 }
 for(let i=-1;i<=1;i++)oval(black,4.37,20.62,z+i*.82,.18,.51,.19);
}
