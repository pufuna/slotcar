import {fitMounts} from './chassis.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {fitWheels,printFrontWheels,rearX,rearRadius} from './wheels.js';
import {specular,roomUniforms} from './light.js';

// Two-tone body and contrasting decals. A driver's choice is per class.
export const liveries=[
 {id:'scarlet',name:'Алый',base:'#ff2615',accent:'#ffbd08'},
 {id:'azure',name:'Кобальт',base:'#125af1',accent:'#39e4ff'},
 {id:'mint',name:'Бирюза',base:'#00ddce',accent:'#dbff1d'},
 {id:'pink',name:'Фуксия',base:'#fc207f',accent:'#baff33'},
 {id:'sun',name:'Янтарь',base:'#ffcb06',accent:'#ff4c11'},
 {id:'lime',name:'Лайм',base:'#a5fa0e',accent:'#00acca'},
 {id:'violet',name:'Ультрафиолет',base:'#8332e8',accent:'#ff749f'},
 {id:'pearl',name:'Жемчуг',base:'#f6f7fa',accent:'#ff4523'}
];
const defaults={es24:'scarlet',es32:'mint',prod24:'azure',prod32:'pink',f132:'sun'};
export function liveryFor(id,choice){
 return liveries.find(p=>p.id===choice)??liveries.find(p=>p.id===defaults[id]);
}

// Draw the wrap on the developed shell. Canvas coordinates are millimetres.
function wrap(id,scheme,stretch){
 const production=id.startsWith('prod'),small=id.endsWith('32');
 const c=document.createElement('canvas');
 c.width=2048;c.height=1536;
 const ctx=c.getContext('2d');
 ctx.translate(1024,768);ctx.scale(10,10);
 const ink='#0b1321',white='#fffcf4',{base:hot,accent:gold}=scheme;
 const poly=(color,...points)=>{
  ctx.fillStyle=color;ctx.beginPath();
  points.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.fill();
 };
 const text=(s,x,y,sz,width,color)=>{
  ctx.fillStyle=color;ctx.font='italic 1000 '+sz+'px Arial, sans-serif';
  ctx.textAlign='center';ctx.fillText(s,x,y,width);
 };
 if(production)paintTouring(ctx,small,poly,text,scheme);
 else {
 ctx.fillStyle=hot;ctx.fillRect(-102,-77,204,154);
 for(const side of [-1,1]){
  ctx.save();ctx.scale(1,side);
  poly(ink,[-90,43],[-90,15],[-55,20],[-7,25],[28,22],[-13,39],[50,41],[90,8],[90,77],[-90,77]);
  poly(white,[-85,14],[-85,12],[-4,22],[38,17],[-14,34],[-50,24],[-10,29],[12,24],[-7,25]);
  poly(gold,[-85,3],[-85,6],[-34,11],[10,15],[0,13],[-27,8]);
  poly(hot,[-86,41],[-40,34],[42,42],[86,18],[86,41],[40,56],[-70,54]);
  poly(white,[-38,53],[51,51],[84,38],[81,49],[35,54],[-60,57]);
  poly(gold,[-86,59],[72,54],[90,58],[90,60],[-86,61]);
  // Offset racing flashes running across the rear wheel arches.
  for(let n=0;n<5;n++){
   const x=-71+n*4;
   poly(gold,[x,25],[x+2.6,25],[x+9,33],[x+7,33]);
  }
  poly(ink,[27,19],[58,19],[79,4],[54,14]);
  poly(white,[17,13],[60,8],[74,6],[59,11]);
  // Printed headlamp clusters and brake cooling vents.
  poly(ink,[48,31],[59,26],[72,27],[76,38],[54,38]);
  for(let i=0;i<3;i++){
   const x=59+i*5;
   poly('#687783',[x-4,36],[x-3,29],[x,28],[x+2,36]);
   poly(white,[x-3,36],[x-2,30],[x-1,29],[x,36]);
  }
  for(const x of [30,34,38,42,46])poly(ink,[x,27],[x+2,27],[x,37],[x-3,37]);
  for(const x of [-53,-49,-45,-41,-37])poly(ink,[x,29],[x+2,29],[x-1,37],[x-4,37]);
  ctx.restore();
  ctx.save();ctx.translate(0,side*46);if(side===-1)ctx.rotate(Math.PI);
  ctx.fillStyle=white;ctx.fillRect(-10,-6,20,13);
  text(small?'32':'24',0,6,16,19,ink);
  text('SLOT',-24,4,8,21,white);text('CAR',23,4,8,18,white);
  ctx.restore();
 }
 ctx.fillStyle=ink;ctx.fillRect(77,-42,7,84);
 ctx.fillStyle=gold;ctx.fillRect(75,-40,2,80);
 ctx.save();ctx.translate(49,0);ctx.rotate(-Math.PI/2);
 ctx.fillStyle=white;ctx.beginPath();ctx.ellipse(0,0,12,12,0,0,2*Math.PI);ctx.fill();
 text(small?'32':'24',0,6,17,21,ink);ctx.restore();
 ctx.save();ctx.translate(-74,0);ctx.rotate(-Math.PI/2);
 text('S L O T C A R',0,5,14,66,white);ctx.restore();
 }
 printFrontWheels(ctx,stretch);
 const map=new T.CanvasTexture(c);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
 return map;
}

function lacquer(options){
 const material=new T.MeshStandardMaterial({roughness:.245,metalness:.14,side:T.DoubleSide,...options});
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);
  shader.vertexShader='varying vec3 panelPos;varying vec3 P;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   panelPos=position;P=(modelMatrix*vec4(position,1.)).xyz;`);
  shader.fragmentShader='varying vec3 panelPos;varying vec3 P;\n'+specular+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 V=normalize(P-cameraPosition);
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float rim=pow(1.-clamp(abs(dot(V,N)),0.,1.),4.);
   vec3 R=reflect(V,N);
   float clearcoat=.65+.35*smoothstep(-.12,.32,R.y);
   float coating=detailLevel>1.5?.22:.14;
   outgoingLight+=hallReflection(P,R,.055)*(coating+.53*rim)*clearcoat;
   if(detailLevel>1.5){
    vec3 gleam=hallReflection(P,R,.008);
    vec2 sampleUV=vec2(panelPos.x+.68*panelPos.y,panelPos.z+panelPos.y*.8);
    vec4 flakes=texture2D(grainMap,sampleUV*.018);
    float edge=max(1.-smoothstep(1.6,4.2,panelPos.y),smoothstep(78.,84.,panelPos.x));
    float abrasion=smoothstep(.68,.90,flakes.r)*edge;
    outgoingLight*=.85+.22*flakes.g;
    outgoingLight+=vec3(.36,.34,.31)*abrasion;
    outgoingLight+=vec3(.075,.067,.088)*smoothstep(.80,.98,flakes.b);
    // Warm grazes across the curved vacuum-formed shoulders.
    float softbox=pow(max(0.,dot(R,normalize(vec3(-.25,.84,-.63)))),64.);
    outgoingLight+=vec3(1.,.79,.57)*softbox*(.41+rim);
    float paneLight=pow(max(0.,dot(R,normalize(vec3(.4,.25,.92)))),22.);
    outgoingLight+=vec3(.57,.74,1.)*paneLight*.33;
    outgoingLight+=pow(max(vec3(0.),gleam-.48),vec3(2.))*(.15+.22*rim);
   }
   #include <opaque_fragment>`);
 };
 return material;
}

// Exploit the symmetry of a vacuum-formed body. The X axis points forwards.
// [X, half width, centre height, channel height, fender height, side height]
const sections=[
 [-85,41,34.4,34.4,34.4,33],[-83,41,33,33,33,32],
 [-74,41,26,26,27,26],[-63,41,21,21,24,23],[-53,41,20,19,23,22],
 [-36,41,21,15,20,19],[-21,41,20,12,18,17],[-5,41,16,11,17,15],
 [12,41,14,10,16,14],[26,41,13,9,18,16],[42,41,12,8,21,19],
 [52,41,11,7,21,18],[61,41,10,6,18,15],[72,41,7,5,11,8],
 [78,41,4,4,6,4],[83,41,2,2,2,2]
];
// Production shells have a continuous bonnet, a full-width windscreen and a raised roof.
// Roof curves share the stations of the deck. Each point gives flat half width and added height.
const touring=[
 [-85,41,34.4,34.4,34.4,33],[-80,41,30,30,31,29],[-69,41,22,22,24,22],
 [-55,41,20,20,22,21],[-43,41,20,20,22,20],[-32,41,20,20,21,19],
 [-20,41,20,20,21,18],[-7,41,20,20,20,18],[6,41,20,20,20,18],
 [18,41,19,19,20,18],[30,41,17,17,20,18],[40,41,15,15,20,18],
 [52,41,14,14,20,18],[65,41,12,12,16,14],[75,41,9,9,11,9],[83,41,3,3,4,3]
];
const roofSpline=points=>new T.SplineCurve(points.map(([w,h])=>new T.Vector2(w,h)));
const sedanRoof=roofSpline([[20,0],[20,0],[20,0],[22,0],[21,4],[20,10],[19,13],[19,14],[19,13],[21,7],[23,1],[23,0],[23,0],[20,0],[20,0],[20,0]]);
const sportRoof=roofSpline([[12,0],[12,0],[14,0],[15,1],[15,3],[15,7],[15,11],[15,12],[15,11],[16,5],[17,0],[17,0],[17,0],[16,0],[15,0],[15,0]]);
function paintTouring(c,small,poly,text,{base:paint,accent:highlight}){
 const white='#fffcf4',ink='#101929';
 c.fillStyle=paint;c.fillRect(-102,-77,204,154);
 c.fillStyle=small?ink:paint==='#f6f7fa'?highlight:white;c.fillRect(-89,-8,176,16);
 for(const side of [-1,1]){
  c.save();c.scale(1,side);
  poly(highlight,[-86,9],[74,9],[84,11],[-86,11]);
  poly(ink,[-87,23],[-68,35],[0,31],[51,21],[14,33],[82,40],[90,69],[-86,69]);
  poly(paint,[-87,27],[-50,36],[14,33],[38,28],[12,38],[76,43],[85,51],[-86,55]);
  poly(white,[-85,42],[-41,37],[16,40],[55,31],[39,42],[-46,44]);
  poly(highlight,[-82,56],[37,52],[72,46],[31,55],[-82,59]);
  poly(ink,[49,26],[63,23],[74,31],[69,38],[54,35]);
  poly(white,[53,27],[63,25],[72,31],[69,34],[58,32]);
  poly(highlight,[57,33],[68,35],[69,37],[55,34]);
  for(const x of [37,41,45])poly(ink,[x,16],[x+2,16],[x,24],[x-3,24]);
  // Printed glazing on the molded shell.
  const w=small?15:19;
  const glass=c.createLinearGradient(-40,0,28,8);
  glass.addColorStop(0,'#14223a');glass.addColorStop(.6,'#355277');glass.addColorStop(1,'#0b172b');
  poly(glass,[6,-.1],[27,-.1],[25,w+3],[7,w]);
  poly(glass,[-45,-.1],[-25,-.1],[-24,w],[-44,w+2]);
  poly(glass,[-35,w+6],[-22,w+1],[-12,w+1],[-12,w+7]);
  poly(glass,[-10,w+1],[6,w+1],[20,w+7],[-10,w+7]);
  poly('#d5e9ff55',[7,w-4],[8,w-5],[25,w-1],[25,w+1]);
  c.restore();
  c.save();c.translate(0,side*47);if(side===-1)c.rotate(Math.PI);
  c.fillStyle=white;c.fillRect(-31,-7,19,13);text(small?'32':'24',-22,5,15,16,ink);
  text('SLOTCAR',10,4,10,37,white);c.restore();
 }
 c.fillStyle=paint;c.fillRect(76,-42,8,84);c.fillStyle=ink;c.fillRect(81,-42,3,84);c.fillRect(68,-19,10,38);
 for(let i=-16;i<=16;i+=4){c.fillStyle='#536379';c.fillRect(69,i,7,1.3)}
 c.save();c.translate(47,0);c.rotate(-Math.PI/2);c.fillStyle=white;
 c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.fill();text(small?'32':'24',0,6,17,21,ink);c.restore();
 c.save();c.translate(-75,0);c.rotate(-Math.PI/2);
 c.fillStyle=ink;c.fillRect(-38,-8,76,15);text('S L O T C A R',0,5,13,66,white);c.restore();
}

// The open-wheel car uses its own millimetre geometry rather than a scaled closed shell.
function makeFormula({add,slab,oval,red:paint,black,scheme}){
 const white=lacquer({color:0xffffff}),accent=lacquer({color:scheme.accent});
 // Loft elliptical sections along the axis. End stations close the nose and tail.
 function hull(stations,z,mat){
  const curves=stations[0].map((_,k)=>new T.SplineCurve(stations.map(a=>new T.Vector2(a[0],a[k]))));
  const points=[],indices=[];
  for(let i=0;i<=64;i++){
   const [x,y,w,h]=curves.map(c=>c.getPoint(i/64).y);
   for(let j=0;j<32;j++){
    const a=2*Math.PI*j/32,b=i*32+j,n=i*32+(j+1)%32;
    points.push(x,y+Math.cos(a)*h,z+Math.sin(a)*w);
    if(i)indices.push(b-32,n-32,n,b-32,n,b);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));geo.setIndex(indices);geo.computeVertexNormals();
  add(mat,geo);
 }
 slab(black,-6,1.3,0,65,1,51);
 slab(black,2,1.3,0,123,1,27);
 hull([[-64,8,1,1],[-55,8,12,6],[-37,9,16,8],[-19,10,16,9],[0,9,13,8],
 [22,8,11,7],[48,7,8,5],[64,6,6,4],[73,6,4,3],[75,6,0,0]],0,paint);
 hull([[-54,12,0,0],[-38,14,7,4],[-22,16,8,6],[-12,19,6,8],[-8,19,4,6],[-7,18,0,0]],0,paint);
 oval(black,-8,22,0,1.9,3.8,4);
 oval(black,3,15,0,15,4,9.3);
 oval(accent,1,19,0,6.6,6.8,6.4);oval(white,2,21,0,6.3,2,6.45);
 oval(black,3.1,20.5,0,5.55,2,6.6);
 add(black,new T.TorusGeometry(3.2,.65,6,24).rotateY(1.3),14,17,0);
 slab(black,-44,8.3,0,2.4,2.4,49);
 slab(black,-61,15,0,3,19,6);
 slab(black,-61,22,0,14,1.5,35);
 add(paint,new T.BoxGeometry(15,1.3,35).rotateZ(-.32),-61,26.5,0);
 slab(black,63,2,0,21,1.4,65);
 for(const s of [-1,1]){
  hull([[-37,5,0,0],[-31,8,8,6],[-12,9,9.2,8],[12,9,9.2,8],[20,9,9,7],[21,9,0,0]],s*16,paint);
  slab(paint,-6,8,23*s,54,12,5);
  slab(black,-6,4.2,s*25.55,53,2.6,.25);
  oval(black,20,9,s*17,1.85,4.5,6);
  oval(paint,6,16,s*6,7,2,2);
  for(const x of [-18,-14,-10,-6,-2])slab(black,x,17,16*s,1.9,.45,6);
  for(const dx of [-1,1])add(black,new T.BoxGeometry(1.5,1.3,26).rotateY(s*dx*.52),43-6*dx,7.6,s*18);
  slab(accent,-6,14.4,s*25.55,53,1.3,.25);
  slab(accent,-61,21,s*17.4,17,16,.95);
  slab(black,63,5,s*32,22,7,.8);
  add(paint,new T.BoxGeometry(16,1.3,24).rotateZ(-.19),62,5,s*19);
  add(black,new T.BoxGeometry(9,.85,19).rotateZ(-.22),59,7.4,s*20);
 }
 const c=document.createElement('canvas');c.width=512;c.height=128;
 const ctx=c.getContext('2d');ctx.fillStyle=scheme.accent;ctx.fillRect(0,0,512,128);
 ctx.fillStyle='#161a28';ctx.font='italic 1000 91px Arial';ctx.textAlign='center';ctx.fillText('SLOTCAR',256,100,475);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const logo=lacquer({map});
 for(const s of [-1,1])add(logo,new T.PlaneGeometry(34,8.5).rotateY(s<0?Math.PI:0),-6,9.7,25.78*s);
 const num=document.createElement('canvas');num.width=num.height=192;
 const pen=num.getContext('2d');pen.fillStyle='#111627';pen.font='italic 1000 134px Arial';pen.textAlign='center';pen.fillText('07',96,141,179);
 const mark=new T.CanvasTexture(num);mark.colorSpace=T.SRGBColorSpace;
 add(new T.MeshBasicMaterial({map:mark,transparent:true}),new T.PlaneGeometry(13,13).rotateZ(Math.PI/2).rotateX(-Math.PI/2).rotateZ(-.115),34,14.05,0);
}

function shell(id,add,liner,stretch){
 const production=id.startsWith('prod');
 const shape=production?touring:sections;
 const points=[],uv=[],faces=[];
 const profiles=shape[0].map((_,j)=>new T.SplineCurve(shape.map(s=>new T.Vector2(s[0],s[j]))));
 const row=2*13+1;
 const r=rearRadius(id),well=r+2.35;
 const wellEdges=[];
 for(let i=0;i<=320;i++){
  let [x,w,c,v,f,h]=profiles.map(s=>s.getPoint(i/320).y);
  if(id==='es32'){f+=Math.exp(-((x-45)**2)/575)*3;h+=Math.exp(-((x-45)**2)/575)*2}
  const roof=production?(id==='prod32'?sportRoof:sedanRoof).getPoint(i/320):null;
  // The cut-out follows the top half of the rear tyre, then drops to
  // the sill. Raise the fender over the full tyre width, not just its edge.
  const dx=Math.abs(x-rearX)/stretch;
  const bottom=dx<well?r+Math.sqrt(well*well-dx*dx):1.45;
  const flare=Math.exp(-((dx/14)**4));
  const crown=Math.max(0,2*r+4.4-h)*flare;
  h+=crown;f=Math.max(f,h+.8*flare);v=Math.max(v,(2*r+1.6)*flare);
  const decalBlend=T.MathUtils.smoothstep(Math.abs(x-49),9.2,15);
  h=T.MathUtils.lerp(18.7,h,decalBlend);
  // A rolled shoulder and a shallow crease below the door line.
  const inset=(1-flare)*T.MathUtils.smoothstep(80-Math.abs(x),0,20);
  w-=.65*inset;
  wellEdges.push([x,bottom,w]);
  const round=Math.min(1,Math.max(0,(82-x)/10),Math.max(0,(x+85)/10));
  const half=[[7,c-.25],[12,c-round],[16,(c+v)/2],[19,v+.4*round],[21,v],[23,v+round],
   [27,f-1.6*round],[31,f],[36,f-.14*round],[38,f-.4*round],[w-1.05,h],[w-.29,h*.84+.16*bottom],[w,bottom]];
  if(production){
   const height=roof.y;
   for(const a of half){
    const t=T.MathUtils.clamp((a[0]-roof.x)/8,0,1);
    a[1]+=height*(1-t*t*(3-2*t));
   }
  }
  const cross=[...half.slice().reverse().map(([z,y])=>[-z,y]),[0,c+(roof?.y||0)],...half];
  for(let j=0;j<row;j++){
   const [z,y]=cross[j];
   points.push(x,y,z);
   const side=Math.abs(z)>w-1.05?Math.sign(z)*(40+h-y):z;
   uv.push(.5+x/204.8,.5-side/153.6);
   const a=i*row+j;
   if(i&&j)faces.push(a-row-1,a-row,a,a-row-1,a,a-1);
  }
 }
 // Return the cut edge into the dark wheel housing. A thin exposed lip
 // separates the glossy wrap from the inset, matte foam sidewall.
 for(const side of [-1,1]){
  const verts=[],triangles=[];
  for(const [x,y,w] of wellEdges){
   const i=verts.length/3;
   verts.push(x,y,side*w,x,y,side*(w-.58),x,y,side*20,x,Math.min(y,13),side*17.9);
   if(i)for(let k=i;k<i+3;k++)triangles.push(k-4,k-3,k,k-3,k+1,k);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(verts.length/3*2),2));
  geo.setIndex(triangles);geo.computeVertexNormals();
  add(liner,geo);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(faces);geo.computeVertexNormals();
 return geo;
}

export function buildModel(id,choice){
 const formula=id==='f132',small=id.endsWith('32'),production=id.startsWith('prod');
 const scheme=liveryFor(id,choice),paint=scheme.base;
 const car=new T.Group();
 car.userData.livery=scheme.id;
 if(small&&!formula)car.scale.set(id==='es32'?.00081:.00078,.00089,.00077);
 else car.scale.setScalar(.001);
 const red=lacquer({color:paint}),tinted=lacquer({color:0x07121d,transparent:true,opacity:.61,depthWrite:false,forceSinglePass:true});

 const black=new T.MeshStandardMaterial({color:0x10141b,roughness:.44});
 const yellow=lacquer({color:scheme.accent});
 const batches=new Map();
 function add(material,geometry,x=0,y=0,z=0){
  if(!batches.has(material))batches.set(material,[]);
  batches.get(material).push(geometry.translate(x,y,z));
 }
 function oval(material,x,y,z,l,h,w){
  add(material,new T.SphereGeometry(1,48,20).scale(l,h,w),x,y,z);
 }
 function slab(material,x,y,z,l,h,w){
  add(material,new T.BoxGeometry(l,h,w),x,y,z);
 }
 if(formula)makeFormula({add,slab,oval,red,black,scheme});
 else {
 const liner=new T.MeshStandardMaterial({color:0x0b0d12,side:T.DoubleSide,roughness:1});
 const stretch=car.scale.y/car.scale.x;
 add(lacquer({map:wrap(id,scheme,stretch)}),shell(id,add,liner,stretch));
 slab(black,0,1.45,0,168,.64,36);
 for(const side of [-1,1]){
  slab(liner,rearX,7.2,side*17.9,26,11.8,.6);
  slab(black,22.5,1.45,side*29,119,.64,22);
  slab(black,-75,1.45,side*29,18,.64,22);
 }
 slab(black,-84.4,16,0,1,30,81);
 slab(red,-85,30,0,.8,8,82);
 slab(black,81,1.65,0,9,1,82.6);
 // Cockpit, driver insert, roll hoop and polycarbonate canopy.
 if(!production){
 oval(black,-2,14.4,0,34,5.8,14.2);
 oval(red,-25,19,0,27,11,9.6);
 oval(black,-10,20,0,10,8.5,10);
 oval(yellow,-1,22.7,0,7,7.5,6.6);
 oval(lacquer({color:0x100f19}),1.4,24,0,5.9,2.4,6.7);
 oval(lacquer({color:0xf7e6bf}),0,26,0,6.47,1.03,6.56);
 oval(yellow,0,26,0,6.5,.75,6.8);
 if(id==='es24'){
  add(tinted,new T.SphereGeometry(1,48,20,0,Math.PI*2,0,Math.PI/2).scale(35,19.5,14.1),-2,13,0);
  oval(red,-12,30,0,13,2.9,8);
  // Moulded lower lip and rubber seam around the cockpit.
  add(black,new T.TorusGeometry(1,.026,8,96).scale(35.2,14.4,18).rotateX(Math.PI/2),-2,14,0);
 }else{
  oval(tinted,16,15,0,18,8,13);
  oval(red,-17,24,0,6,9,7);
  oval(black,-14,29,0,4,3,5);
  for(const s of [-1,1])oval(red,0,16,s*12,32,4,2.6);
 }
 add(black,new T.TorusGeometry(4,.7,6,24).rotateY(1.2),14,20,0);
 for(const s of [-1,1]){
  oval(red,1,20,s*7,12,2.5,2.2);
  oval(yellow,12,20,s*4,2.6,2.3,2);
 }
 }
 for(const s of [-1,1]){
  slab(red,-77,28,s*40,16,11,.5);
  slab(black,-85.15,21,s*28,.8,5,21);
  slab(red,-85.6,21,s*28,.3,2,19);
  slab(black,-85.15,7,s*26,.6,6,25);
  for(let i=0;i<4;i++)slab(black,-83,5,s*(5+i*4),5,7,.6);
 }
 }
 fitWheels(car,id);
 for(const [material,list] of batches){
  const geo=mergeGeometries(list);
  car.add(new T.Mesh(geo,material));
 }
 const number=document.createElement('canvas');number.width=192;number.height=128;
 const label=number.getContext('2d');
 label.fillStyle=paint;label.fillRect(0,0,192,128);
 const {r,g,b}=new T.Color(paint);
 label.fillStyle=.2126*r+.7152*g+.0722*b>.29?'#111526':'white';label.font='italic 1000 135px Arial';label.textAlign='center';label.fillText(formula?'07':small?'32':'24',96,112,175);
 const decal=new T.CanvasTexture(number);decal.colorSpace=T.SRGBColorSpace;
 const sticker=new T.MeshBasicMaterial({map:decal});
 for(const s of [-1,1]){
  const panel=new T.Mesh(new T.PlaneGeometry(15,10),sticker);if(formula)panel.position.set(-61,22,18*s);
  else panel.position.set(-77.35,27.5,41.1*s);
  if(s<0)panel.rotation.y=Math.PI;
  car.add(panel);
 }
 const shade=document.createElement('canvas');shade.width=256;shade.height=128;
 const ctx=shade.getContext('2d');
 ctx.shadowColor='#000';ctx.shadowBlur=11;ctx.shadowOffsetX=3;ctx.shadowOffsetY=-3;
 if(formula){
  ctx.fillRect(43,23,125,82);ctx.fillRect(166,46,74,36);
  for(const y of [16,90])ctx.fillRect(186,y,27,22);
 }else ctx.fillRect(23,14,210,100);
 // Local contact shadows beneath the real tyres, including exposed F1 fronts.
 for(const side of [-1,1]){
  const patch=(x,y,w,h)=>{
   ctx.save();ctx.translate(x,64+side*y);ctx.scale(w,h);
   const blur=ctx.createRadialGradient(0,0,0,0,0,1);
   blur.addColorStop(0,'#000');blur.addColorStop(.58,'#000d');blur.addColorStop(1,'#0000');
   ctx.fillStyle=blur;ctx.shadowColor='transparent';ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  };
  patch(formula?64:66,formula?39:37,14,20);
  if(formula)patch(191,46,13,9);
 }
 const contact=new T.Mesh(new T.PlaneGeometry(209,103),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,opacity:.86}));
 if(formula)contact.scale.set(.84,.80,1);
 contact.name='shadow';contact.rotation.x=-Math.PI/2;contact.position.y=.12;car.add(contact);
 fitMounts(car,id);
 return car;
}
