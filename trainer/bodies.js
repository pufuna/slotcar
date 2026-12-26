import {dpi,dpiTop} from './dpi.js';
import {junior,juniorTop,hoop} from './junior.js';
import {printArt,raceNumber} from './stencils.js';
import * as T from 'three';
import {shapedHeight} from './mould-profile.js';
import {loftShell,driver,profile} from './eurosport.js';
import {printFrontWheels,rearRadius} from './wheels.js';

// Production: the wide hood is continuous from wing to wing. Heights are
// in the 1:24 mould before the uniform 3/4 transform on the smaller car.
// X, deck height, shoulder height, cabin width and cabin rise.
const touring=[
 [-85,34.4,34.4,22,0],[-82,31.5,31.5,22,0],[-78,27.8,27.8,22,0],
 [-73,25.9,25.9,22,0],[-65,23.5,24.5,22,0],[-54,22.7,24.1,21,.2],
 [-43,22.4,23.7,21,3.8],[-28,21.5,22.1,20,10.1],[-19,21.1,20.5,19,12],
 [-7,20.9,19.5,19,12.4],[3,20.7,19.2,19,11.9],[14,20.4,19.2,20,7.5],
 [25,20,19.3,21,2.1],[31,19.9,19.5,22,.15],[45,19.55,20,22,0],
 [56,18.9,19.1,22,0],[64,17.4,16.3,22,0],[71,14.4,12.7,22,0],
 [76,11.5,9.8,22,0],[78,8.2,6.8,22,0],[80,4.5,4.2,22,0],
 [81,2.3,2.3,22,0],[82,1.93,1.93,22,0],[84,1.65,1.65,22,0]
];
const compact=touring.map(([x,deck,lip,width,roof])=>
 [x,deck,lip,width-1.6,roof*(x<0?.95:1.04)]);

// ES-32: deep channels either side of the open cockpit.
const spider=[
 [-85,41,34.35,34.35,34.35,34.35],[-80,41,31,31,31,31],
 [-68,41,27.5,27.5,27.5,27.5],[-63,41,25.9,25.9,26.8,26.5],
 [-59,41,22.4,21.5,25,24],[-47,41,21,19,24.5,23],
 [-37,41,20,13.7,21,19],[-21,41,19,10.5,18.3,17],
 [-10,41,19,9.7,18,16.9],[8,41,17.8,8.5,17.8,16.7],
 [20,41,15,7.8,18.7,17.6],[38,41,11,7.4,21,18.8],
 [51,41,10,7.8,22,19.5],[58,41,9.5,7.8,19.8,18],
 [67,41,7.9,6.8,14,12],[77,41,5,4.6,7.2,6.5],[84,41,1.65,1.65,1.65,1.65]
];
const prototype=id=>id==='es32'||id==='junior32';
const stationsFor=id=>id==='junior24'?dpi:id==='junior32'?junior:id==='es32'?spider:id==='prod24'?touring:compact;
const {lerp,smoothstep:step}=T.MathUtils;
const hump=x=>Math.exp(-x*x);
function touringTop([x,deck,lip,width,roof],a,small){
 const shoulder=step(a,23,39);
 const shell=step(x,-76,-55)*(1-step(x,70,80));
 let y=lerp(deck,lip,shoulder)+roof*(1-step(a,width-1,width+7))*(1-.05*(a/width)**2);
 // A shallow pair of stamped recesses with a solid raised centre rib.
 const scoop=step(x,30,35)*(1-step(x,small?46:50,small?52:56));
 y+=scoop*(.73*hump(a/1.26)-(small?.87:1.26)*step(a,1,3)*(1-step(a,12,16)));
 y+=scoop*.14*Math.cos(x*3.14)*step(a,3,5)*(1-step(a,11,13));
 y+=.7*hump((a-17+.052*(x-39))/1.51)*step(x,25,36)*(1-step(x,58,68));
 // Wheel shoulders and lamp bevels flow into the continuous bumper.
 y+=shell*(.55*hump((a-30)/2.04)-1.12*step(a,36,40));
 const bezel=((x-66+.39*(a-28))/4.7)**4+((a-28)/8.45)**4;
 y+=.55*hump((bezel-1.14)/.47)-.48*(1-step(bezel,.52,1.11));
 y-=.52*hump((x-76.6+.004*a*a)/.77);
 // Rear spoiler supports and a continuous roof crown.
 y+=4.5*hump((a-15.5)/1.07)*step(x,-82,-77)*(1-step(x,-68,-59));
 if(small)y+=.92*hump(a/3.3)*step(x,-26,-17)*(1-step(x,-14,-12));
 else y+=.92*hump((x+7)/15)*hump(a/17);
 return y;
}

function spiderTop([x,,c,v,f,h],a){
 const front=step(x,16,43)*(1-step(x,60,78));
 const wing=step(x,-66,-55)*(1-step(x,72,84));
 const shoulder=lerp(32,23,front),mid=lerp(14,7,step(x,6,59));
 let y=lerp(c,v,step(a,mid-5,mid+4));
 y=lerp(y,lerp(f,h,step(a,34,40)),step(a,shoulder-5,shoulder+4));
 const tub=((x-3)/14)**4+(a/6.95)**4;
 y-=5.9*(1-step(tub,.42,1.27));
 y+=.57*hump((tub-1.28)/.56);
 y+=8.7*hump(a/5.15)*step(x,-58,-17)*(1-step(x,-15,-9));
 y+=.7*wing*hump((a-37.1)/1.6);
 for(let i=0;i<4;i++)y+=.46*hump((x-25-i*2.35+.06*(a-34))/.72)*step(a,30,32)*(1-step(a,36,38));
 return y;
}

function upperSurface(id,radius,stretch){
 return (row,z)=>{
  const a=Math.abs(z);
  const y=id==='junior24'?dpiTop(row,a):id==='junior32'?juniorTop(row,a):id==='es32'?spiderTop(row,a):touringTop(row,a,id==='prod32');
  // A clearance floor belongs exclusively above the rear wheel. Extending
  // it to the nose would lift both corners of the front lip.
  const d=Math.abs(row[0]+51)/stretch;
  if(d>radius+5)return y;
  const wheelTop=radius+Math.sqrt(Math.max(0,(radius+2.55)**2-d*d));
  return lerp(y,Math.max(y,wheelTop+.52),step(a,14,18)*(1-step(d,radius+2.55,radius+5)));
 };
}

// One paint mask in the developed coordinates of the shell. The transparent
// areas of the transfer expose real geometry through the tinted window film.
export function tailColour(id,base){
 if(!id.startsWith('prod'))return base;
 return base==='#125af1'?'#ad292a':base==='#f6f7fa'?'#1943ad':'#221d35';
}
function transfer(id,scheme,fine,stretch){
 const c=document.createElement('canvas');
 paintTouring(c,id,scheme,stretch,fine?20:10);
 const map=new T.CanvasTexture(c);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
 return map;
}
export function paintTouring(c,id,scheme,stretch,s=c.width/204.8){
 const {base,accent}=scheme;

 c.width=204.8*s;c.height=153.6*s;
 const ctx=c.getContext('2d');
 ctx.translate(c.width/2,c.height/2);ctx.scale(s,s);
 const ink='#0e1524',white='#fffcf3',euro=prototype(id),sedan=id==='prod24',number=raceNumber(scheme,sedan||id==='junior24'?'24':'32');
 function box(col,...rect){ctx.fillStyle=col;ctx.fillRect(...rect)}
 function polygon(col,...points){
  ctx.fillStyle=col;ctx.beginPath();
  for(const [x,z] of points)ctx.lineTo(x,z);
  ctx.closePath();ctx.fill();
 }
 function type(col,text,x,y,h,w){
  ctx.fillStyle=col;ctx.textAlign='center';ctx.font='italic 1000 '+h+'px Arial, sans-serif';
  ctx.fillText(text,x,y,w);
 }
 function glass(...points){
  polygon(ink,...points);ctx.lineJoin='round';ctx.lineWidth=1.42;ctx.strokeStyle=ink;ctx.stroke();
  ctx.globalCompositeOperation='destination-out';ctx.fill();ctx.globalCompositeOperation='source-over';
 }
 box(base,-103,-77,206,154);
 const tail=tailColour(id,base);
 const stock=scheme.stock!==false;
 if(!euro&&stock)box(tail,-88,-77,91,154);
 if(!stock)printArt(ctx,scheme);
 for(const side of [-1,1]){
  ctx.save();ctx.scale(1,side);
  if(id==='junior24'){
   // Compact DPi canopy and sweep over the front wheel shoulders.
   if(stock){
    polygon(white,[-85,28],[-70,32],[-22,18],[19,19],[58,12],[26,24],[-5,24],[-54,34],[-85,37]);
    polygon(accent,[-55,36],[23,21],[70,12],[39,22],[13,25]);
    polygon(ink,[-85,61],[32,57],[68,47],[86,69],[86,77],[-85,77]);
    box(white,-22,59,18,11);
    ctx.save();ctx.scale(side,1);type(ink,number,-13*side,68,11.6,16);
    type(white,'SLOTCAR',15*side,68,8,33);ctx.restore();
   }
   glass([-22,14.3],[-13,10.4],[5,10.1],[20,14.6],[18,15.6],[-19,15.6]);
   polygon(ink,[55,27],[61,25],[74,33],[76,37],[59,36]);
   polygon(white,[57,28],[61,26],[72,33],[73,35],[60,34]);
   for(let j=0;j<3;j++){
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(61+3.6*j,30+j*1.5,1.33,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();continue;
  }
  if(euro){
   if(stock){
   polygon(white,[-85,4],[-44,11],[-8,14],[19,13],[71,4],[33,19],[-34,19],[-68,11]);
   polygon(accent,[-85,6],[-44,13],[-8,16],[19,15],[61,7],[20,20],[-55,18]);
   polygon(ink,[-85,15],[-32,20],[14,20],[74,6],[32,26],[-23,30],[-69,21],[-85,29]);
   polygon(accent,[-64,25],[-15,33],[36,25],[-18,35]);
   }
   if(id==='junior32'){
    polygon(ink,[55,26],[63,26],[70,32],[68,37],[59,36]);
    polygon(white,[58,27],[63,27],[68,32],[67,35],[61,34]);
   }else for(let j=0;j<4;j++)polygon(ink,[24+j*2.35,31],[25+j*2.35,31],[24+j*2.35,37],[23+j*2.35,37]);
  }else{
   // The colour split follows the A-pillar down onto the flanks.
   if(stock)polygon(base,[1,15],[19,27],[4,43],[-17,61],[-42,74],[45,74],[45,15]);
   if(stock)polygon(accent,[-8,57],[-28,69],[-32,69],[-12,57]);
   const w=sedan?19.9:18.3;
   glass([-34,w+5.9],[-23,w+1],[-13,w+.2],[-13,w+6.1]);
   glass([-11,w+.2],[3,w+.2],[19,w+6.1],[-11,w+6.1]);
   // Flush, swept-back headlights on the stamped bonnet.
   polygon(ink,[65.4,20.8],[69.9,21.9],[65.1,35.6],[60.1,35.6],[61.3,32]);
   polygon(white,[66,22],[68.7,22.7],[64.4,34.5],[61.4,34.7]);
   polygon('#9a2c15',[65.6,22],[67.8,22.4],[63.2,34.8],[61,34.9]);
   box(ink,-86,70.8,172,4.5);
   ctx.save();ctx.scale(side,1);
   if(stock){box(white,-7*side-9,58,18,12);type(ink,number,-7*side,68.6,13.2,16)}
   ctx.restore();ctx.restore();continue;
  }
  // Twin printed lamps and the broad lower rocker stripe.
  polygon(ink,[55,26],[60,24],[74,32],[77,38],[58,36]);
  polygon(white,[57,26.5],[60,25],[73,32.4],[75,36.8],[72,36]);
  for(const [x,z,r] of [[60.8,30.1,2.52],[66.5,32.4,2.07],[71.4,34.7,1.1]]){
   const lamp=ctx.createRadialGradient(x-.6,z-.45,0,x,z,r);
   for(const [at,col] of [[0,'#fff'],[.47,'#d9f4ff'],[.62,'#678ba0'],[.85,'#d3dede'],[1,ink]])lamp.addColorStop(at,col);
   ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fillStyle=lamp;ctx.fill();
  }
  if(!stock){ctx.restore();continue}
  polygon(ink,[-86,57],[29,60],[64,48],[86,69],[86,77],[-86,77]);
  polygon(white,[-86,58],[-4,62],[44,56],[-12,67],[-86,62]);
  polygon(accent,[-86,60],[-4,64],[44,56],[8,67],[-86,63]);
  box(ink,-86,71,172,5);
  ctx.save();ctx.scale(side,1);
  box(white,-22*side-9,59.7,18,11.2);type(ink,number,-22*side,69.9,12.9,16);
  type(white,'SLOTCAR',10*side,69,8.9,38);
  ctx.restore();ctx.restore();
 }
 if(id==='junior24'){
  glass([5,-9],[11,-12],[21,-10.7],[26,-5],[27,0],[26,5],[21,10.7],[11,12],[5,9]);
  if(stock){
   box(accent,76,-40,4,80);
   ctx.save();ctx.translate(-77,0);ctx.rotate(-Math.PI/2);
   type(white,'S L O T C A R',0,4,10,67);ctx.restore();
   ctx.save();ctx.translate(48,0);ctx.rotate(-Math.PI/2);
   ctx.fillStyle=white;ctx.beginPath();ctx.arc(0,0,8.8,0,2*Math.PI);ctx.fill();
   type(ink,number,0,4,11.4,15);ctx.restore();
  }
 }else if(!euro){
  const w=sedan?18:16.5;
  glass([5,-w+1],[7,-w],[24,-w-3.5],[27,-w+1],[28,0],[27,w-1],[24,w+3.5],[7,w],[5,w-1]);
  glass([-44,-w+2],[-28,-w+2],[-28,w-2],[-44,w-2],[-47,0]);
  polygon(ink,[76,-14],[76.5,-16],[78,-13],[78,13],[76.5,16],[76,14]);
 }else if(stock){
  ctx.save();ctx.translate(44,0);ctx.rotate(-Math.PI/2);
  ctx.fillStyle=white;ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=.32;ctx.stroke();type(ink,number,-.3,4.1,12,13);
  ctx.restore();ctx.save();ctx.translate(-76,0);ctx.rotate(-Math.PI/2);
  box(ink,-40,-6.8,80,13.6);type(white,'S L O T C A R',0,4,10.6,62);ctx.restore();
 }
 if(stock&&scheme.layers){
  ctx.save();ctx.globalCompositeOperation='source-atop';printArt(ctx,scheme);ctx.restore();
 }
 ctx.scale(1,1.302);printFrontWheels(ctx,1.302*stretch,.858);

}

export function clubHeight(id,stretch){
 const raw=upperSurface(id,rearRadius(id),stretch);
 const stations=stationsFor(id);
 return (x,z)=>raw(profile(x,stations),z);
}
export function clubShell(opts){
 const {id,add,liner,black,lacquer,scheme,stretch,macro}=opts;
 const euro=prototype(id),saloon=id==='prod24',radius=rearRadius(id);
 const geo=loftShell(add,liner,macro,stationsFor(id),shapedHeight(id,scheme.shape,upperSurface(id,radius,stretch)),radius,stretch,opts.rival);
 const map=transfer(id,scheme,macro,stretch);
 const skin=lacquer({map,roughness:.19,metalness:.065,alphaTest:euro?0:.5},true);
 skin.name=id+'-lexan';add(skin,geo);
 if(euro){
  driver(opts,{x:0,z:0});
  if(id==='junior32'){
   const arch=new T.CatmullRomCurve3([[19,-7],[29,-5.7],[hoop.centre,0],[29,5.7],[19,7]]
    .map(([y,z])=>new T.Vector3(hoop.x,y,z)));
   add(black,new T.TubeGeometry(arch,28,hoop.radius,8));
   return;
  }
  add(black,new T.SphereGeometry(1,32,14).scale(1.37,2.35,2.48),-12.65,23.2,0);
  return;
 }
 // Retain only the triangles around the windows. The two passes share the
 // same UVs and use complementary masks, including at the frame edges.
 const glass=lacquer({map,transparent:true,opacity:.19,depthWrite:false,side:T.FrontSide,roughness:.11,color:0x527a90});
 glass.name=id+'-glass';
 const compile=glass.onBeforeCompile;
 glass.customProgramCacheKey=()=>'tintedFilm';
 glass.onBeforeCompile=shader=>{
  compile(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','if(texture2D(map,vMapUv).a>=.5)discard;');
 };
 const pos=geo.attributes.position,idx=geo.index.array,faces=[];
 for(let i=0;i<idx.length;i+=3){
  const k=idx[i];
  if(pos.getX(k)>-51&&pos.getX(k)<31&&Math.abs(pos.getZ(k))<28)faces.push(idx[i],idx[i+1],idx[i+2]);
 }
 const panes=new T.BufferGeometry();
 for(const [name,attr] of Object.entries(geo.attributes))panes.setAttribute(name,attr);
 panes.userData.loft={...geo.userData.loft,glass:true};
 panes.setIndex(faces);add(glass,panes);
 if(id==='junior24'){
  add(black,new T.BoxGeometry(43,.72,21),-.7,12.2,0);
  driver(opts,{x:1,y:1,z:0,scale:.91});
  return;
 }
 add(black,new T.BoxGeometry(69,1,45),-10,17,0);
 driver(opts,{x:0,y:3.5,z:saloon?9:7,scale:1.01});
 const metal=lacquer({color:0xbfc4c9,metalness:.63});
 for(const side of [-1,1]){
  const strut=new T.CatmullRomCurve3([[-39,18,14],[-18,29,16],[2,28,16],[20,18,19]]
   .map(([x,y,z])=>new T.Vector3(x,y,z*side)));
  add(metal,new T.TubeGeometry(strut,32,.72,8));
 }
 add(black,new T.BoxGeometry(7,3.8,40),20,19,0);
}
