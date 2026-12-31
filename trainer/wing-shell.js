import * as T from 'three';
import {loftShell,profile} from './eurosport.js';
import {shapedHeight} from './mould-profile.js';
import {splitterCut} from './lexan.js';
import {wingHeight} from './aero.js';
import {wingOutline,lips,wingNose,wingTail} from './wing-spec.js';
import {printArt,raceNumber} from './stencils.js';

// A wedge vacuum formed in one sheet. High along the rear wheel arches,
// with a low raised nose, shallow cockpit blister and a short centre rib.
// The taped fences and air dam are separate clear parts cut to fit it.
const rows=[
 // x     deck    shoulder  rib   blister
 [-85,   29,     29,        0,    0],
 [-81,   27,     27.2,      0,    0],
 [-68,   24,     25.3,      .5,   0],
 [-53,   21,     23.9,      1.5,  0],
 [-40,   19.7,   21,        1.55, .4],
 [-24,   17.7,   18.2,      1.5,  2],
 [-10,   15.9,   16.7,      .9,   4.1],
 [  5,   14,     15.2,      .4,   5.2],
 [ 12,   13,     14.5,      .1,   5],
 [ 22,   12,     13.3,      0,    3.2],
 [ 33,   11,     12.4,      0,    .3],
 [ 47,   10.1,   11,        0,    0],
 [ 63,   9.35,   10.2,      0,    0],
 [ 72,   7.25,    8.5,      0,    0],
 [ 80,   4.65,    5.4,      0,    0],
 [ 84,   3.3,     3.3,      0,    0]
];
function top([x,deck,shoulder,rib,roof],z,shape=0){
 const a=Math.abs(z),ridge=shape===2?11.2:0;
 const crease=Math.exp(-(((a-ridge)/1.4)**2));
 const bulge=1-T.MathUtils.smoothstep(a,5,21);
 const flare=T.MathUtils.smoothstep(a,21,35);
 return T.MathUtils.lerp(deck,shoulder,flare)+crease*rib*(shape===1?1.8:1)
  +roof*bulge*(shape===1?.4:shape===2?.66:1)+.32*Math.exp(-(((a-35)/1.8)**2))*T.MathUtils.smoothstep(84-x,0,9);
}
export const wingSurface=(x,z)=>top(profile(x,rows),z);

export function paintWing(canvas,scheme,s=canvas.width/204.8){
 canvas.width=s*204.8;canvas.height=s*153.6;
 const c=canvas.getContext('2d'),ink='#09142a',ivory='#fffef2',accent=scheme.accent;
 c.translate(canvas.width/2,canvas.height/2);c.scale(s,s);
 c.fillStyle=scheme.base;c.fillRect(-104,-80,208,160);
 function polygon(col,...points){
  c.fillStyle=col;c.beginPath();c.moveTo(...points[0]);
  for(const p of points.slice(1))c.lineTo(...p);
  c.closePath();c.fill();
 }
 function type(text,x,y,h,width,col,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);
  c.fillStyle=col;c.font='italic 1000 '+h+'px Arial, sans-serif';
  c.textAlign='center';c.fillText(text,0,h*.35,width);c.restore();
 }
 if(scheme.stock!==false){
  for(const sign of [-1,1]){
   c.save();c.scale(1,sign);
   polygon(ink,[-90,4],[-25,12],[12,21],[70,20],[86,27],[86,76],[-90,76]);
   polygon(accent,[-87,9],[-22,16],[22,27],[67,24],[81,29],[26,33],[-16,22]);
   polygon(ivory,[-86,6],[-20,14],[18,23],[62,21],[25,25],[-20,16]);
   polygon(scheme.base,[-88,20],[-48,28],[-12,37],[34,36],[72,31],[90,37],[90,54],[-90,59]);
   polygon(ivory,[-85,24],[-10,39],[-74,32]);
   polygon(accent,[-88,34],[-14,42],[28,42],[-24,45]);
   for(let j=0;j<7;j++){
    const x=-68+4.4*j;
    polygon(ivory,[x,16],[x+2.7,16.45],[x+5,20],[x+2.4,19.5]);
   }
   for(let i=0;i<5;i++){
    const u=22+i*5.2;
    polygon(i===0?accent:ivory,[u,13],[u+2,12.9],[u-3.1,18],[u-5,18.3]);
   }
   c.fillStyle=accent;c.fillRect(-86,70,173,4.4);c.fillRect(79,-.1,4,43);
   c.fillStyle=ivory;c.fillRect(76.5,-.1,1.3,43);
   c.restore();
  }
  type(raceNumber(scheme,'7'),-40,0,38,34,ink,-Math.PI/2);
  type(raceNumber(scheme,'7'),-39,0,35,32,ivory,-Math.PI/2);
  type('G–7',-73,0,8,21,ivory,-Math.PI/2);
  type('SLOT',65,0,7.2,21,ink,-Math.PI/2);
  type('CAR',71,0,7.5,21,ivory,-Math.PI/2);
  for(const side of [-1,1])type('G–7    /    OPEN',-2,side*65,6,36,ivory,side>0?0:Math.PI);
 }
 printArt(c,scheme);
}

// Single-sided outlines are shared by the two faces of the Lexan.
// Explicit cut edges stay legible in a side view without sorting layers
// against the opaque body. Keep all geometry within the measured contour.
function face(points,place){
 const g=new T.ShapeGeometry(new T.Shape(points.map(p=>new T.Vector2(...p))));
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++)pos.setXYZ(i,...place(pos.getX(i),pos.getY(i)));
 g.computeVertexNormals();
 return g;
}
export function wingBody({add,black,liner,macro,rival,scheme,setup,lacquer,red}){
 const height=wingHeight('g7',setup?.wing),lip=setup?.spoiler??lips[0];
 const canvas=document.createElement('canvas');
 paintWing(canvas,scheme,macro?20:10);
 const map=new T.CanvasTexture(canvas);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
 const body=lacquer({map,roughness:.18,metalness:.1},true);
 body.name='g7-lexan';
 const shape=scheme.shape;
 const upper=shapedHeight('g7',shape,(row,z)=>top(row,z,shape));
 add(body,loftShell(add,liner,macro,rows,upper,9.652,1,rival));
 add(red,new T.BoxGeometry(.15,2.1,80.8),83.93,2.22,0);
 const film=lacquer({color:0xb6d5e0,transparent:true,opacity:.16,depthWrite:false,roughness:.17});
 film.name='clear-interceptors';film.forceSinglePass=true;
 const tape=lacquer({color:scheme.accent,roughness:.3});tape.name='trim-coat';
 const seam=new T.MeshStandardMaterial({color:0xb9c6d1,metalness:.32,roughness:.29,side:T.DoubleSide});
 const outline=wingOutline(height);
 for(const side of [-1,1]){
  const coords=(x,y)=>[x,y,side*41.09];
  const cut=outline.slice();
  for(let i=1;i<=52;i++){
   const x=wingNose-(wingNose-wingTail)*i/53;
   cut.push([x,upper(profile(x,rows),39)-1.25]);
  }
  add(film,face(cut,coords));
  // Coloured safety tape around the leading edges, folded on both sides.
  const fold=outline.slice(5);
  add(tape,face([...fold,...fold.slice().reverse().map(([x,y])=>[x-1.6,y-1.4])],
   (x,y)=>[x,y,side*41.18]));
  const rim=outline.slice(1,6);
  add(seam,face([...rim,...rim.slice().reverse().map(([x,y])=>[x,y-.27])],coords));
  add(seam,new T.BoxGeometry(.46,height-31,.42),-84.7,(height+28)/2,side*40.85);
  for(const x of [-76,-34,11,45,68]){
   const y=upper(profile(x,rows),39)-.55;
   add(seam,new T.CylinderGeometry(.55,.55,.3,10).rotateX(Math.PI/2),x,y,side*41.12);
  }
  add(black,new T.BoxGeometry(20,.44,.63),-74,1.6,side*40.4);
 }
 // The brake spans the rear between the fences. Leave the motor visible below it.
 const brake=face([[-41,28],[41,28],[41,height-1.6],[-41,height-1.6]],(z,y)=>[wingTail,y,z]);
 add(film,brake);
 add(seam,new T.BoxGeometry(.36,.34,82),wingTail,height-1.8,0);
 add(tape,new T.BoxGeometry(.38,1.26,82),wingTail,28.7,0);
 const nose=wingNose+lip,round=[];
 for(let j=0;j<=12;j++){
  const a=j*Math.PI/24;round.push([nose-5+5*Math.sin(a),35.6+5*Math.cos(a)]);
 }
 const edge=[[82,40.6],...round,...round.slice().reverse().map(([x,z])=>[x,-z]),[82,-40.6]];
 add(film,face(edge,(x,z)=>[x,1.18+(x-82)*.031,z]));
 add(liner,splitterCut(edge));
 const inner=round.map(([x,z],i)=>[x-.48*Math.sin(i*Math.PI/24),z-.48*Math.cos(i*Math.PI/24)]);
 const band=[...round,...round.slice().reverse().map(([x,z])=>[x,-z]),
  ...inner.map(([x,z])=>[x,-z]),...inner.reverse()];
 add(tape,face(band,(x,z)=>[x,1.22+(x-82)*.031,z]));
}
