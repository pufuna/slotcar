import {apron} from './hall-plan.js';
import * as T from 'three';
import {drawPoster,posters} from './posters.js';
import {colors} from './track.js';
import {liveBoard} from './timing.js';

// Room coordinates, in metres before compensating for the five table sizes.
export function clubhouse({id,sx,sz,scene,box,mat,canvasMap,wood,metal,ivory,blue,black,door}){
 const pale=mat(0xcfd1cb),trim=mat(0x9e866c),dark=mat(0x403838);
 const metallic=mat(0xc89b4c,{metalness:.24,roughness:.36});
 // A soft contact fringe behind independent wall fixtures.
 const soft=new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false,map:canvasMap(256,128,c=>{
  c.shadowBlur=6;c.shadowColor='black';c.fillRect(10,9,236,110);
 })});
 function plane(name,m,x,y,z,width,height,side,cloth=false){
  if(m.map){
   // Avoid sampling the opposite border. Slightly broaden the pixel footprint
   // of the printed artwork, preserving anisotropy at grazing angles.
   m.map.wrapS=m.map.wrapT=T.ClampToEdgeWrapping;
   if(name!=='timing'&&!m.transparent){
    m.customProgramCacheKey=()=> 'hall-print';
    m.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor *= textureGrad(map,vMapUv,1.42*dFdx(vMapUv),1.42*dFdy(vMapUv));');
    };
   }
  }
  const g=new T.PlaneGeometry(width*(side?sz:sx),height,cloth?48:1,cloth?12:1);
  if(cloth){
   const p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const u=g.attributes.uv.getX(i),v=g.attributes.uv.getY(i);
    const fold=Math.sin(u*19+.7*v)+.55*Math.cos(u*47-2*v);
    p.setY(i,p.getY(i)-.009*Math.sin(Math.PI*u*2)**2);
    p.setZ(i,.008*fold*(.4+Math.sin(v*Math.PI)));
   }
   g.computeVertexNormals();
  }
  const mesh=new T.Mesh(g,m);mesh.name=name;mesh.rotation.y=side*Math.PI/2;
  mesh.position.set(x*sx,y,z*sz);scene.add(mesh);return mesh;
 }
 function sign(name,map,x,y,z,width,height,side,cloth=false){
  plane(name+'-shade',soft,x-side*.022,y-.018,z-(side?0:.022),width*1.12,height*1.21,side);
  const m=mat(0xffffff,{map,roughness:.84});
  m.side=T.FrontSide;
  plane(name,m,x,y,z,width,height,side,cloth);
 }
 if(posters[id]){
  const {width,height}=posters[id];
  const art=canvasMap(width,height,(c,w,h)=>drawPoster(id,c,w,h));
  const [x,y,z,w,side]={
   orsk:[2.76,1.19,-4.59,3.01,0],kuznetsk:[-7.63,1.35,0,4.06,1],
   umelets:[-7.63,1.22,-1.84,2.4,1],anaconda:[-7.63,1.16,-.32,2.63,1]
  }[id];
  sign('event-'+id,art,x,y,z,w,w*(side?sz:sx)*height/width,side,true);
 }
 function monitor(x,y,z,w,side){
  const h=w*sz*.64;
  box(x,y,z,.055,h+.08,w+.075,black);
  box(x,y+h/2+.065,z,.101,.092,w+.15,metal);
  for(const a of [-1,1])box(x,(2.75+y+h/2)/2,z+a*w*.43,.014,2.75-y-h/2,.014,metal);
  const map=canvasMap(960,608,()=>{});
  const screen=plane('timing',new T.MeshBasicMaterial({map,color:0xdfedff}),x+side*.045,y,z,w,h,side);
  scene.userData.updateTiming=liveBoard(screen,id);
 }
 if(id==='umelets')monitor(-7.38,1.22,1.02,2.46,1);
 else if(id==='anaconda')monitor(6.96,1.34,.04,2.15,-1);
 else monitor(7.05,1.48,0,2.43,-1);
 function trophies(x,y,z,side){
  for(const k of [0,1,2])box(x,y+k*.37,z,.3,.026,1.76,dark);
  for(const k of [-1,1])box(x,y+.37,z+k*.89,.32,.78,.035,trim);
  for(let i=0;i<12;i++){
   const h=y+Math.floor(i/6)*.37,d=z-.712+(i%6)*.285;
   box(x,h+.05,d,.15,.07,.15,black);
   box(x+side*.079,h+.05,d,.01,.04,.108,metallic);
   const p=[[.073,0],[.056,.022],[.019,.044],[.016,.115],[.057,.145],[.083,.23],[.087,.249],[.078,.25],[0,.124]];
   const cup=new T.Mesh(new T.LatheGeometry(p.map(([a,b])=>new T.Vector2(a,b)),14),i%4?metallic:metal);
   cup.position.set(x*sx,h+.085,d*sz);cup.scale.y=1-(i*7%5)*.064;scene.add(cup);
  }
 }
 if(id==='umelets')trophies(-7.49,1.01,3.47,1);
 if(id==='anaconda')trophies(7.43,.57,-3.04,-1);
 if(id==='orsk')trophies(7.46,.46,-2.81,-1);
 if(id==='kuznetsk')trophies(7.48,.57,-2.8,-1);
 if(id==='ufa'){
  // Glazed workshop partition, door and coat rail visible in the club photo.
  const glass=mat(0x89969e,{roughness:.18,metalness:.21});
  box(-3.43,.65,-4.585,2.95,2.73,.08,glass);
  for(let j=0;j<=4;j++)box(-4.9+j*.74,.66,-4.514,.053,2.73,.09,pale);
  for(const h of [-.28,1.39,1.99])box(-3.42,h,-4.506,3.04,.056,.09,ivory);
  box(2.55,.91,-4.598,2.96,1.56,.07,trim);
  const notice=canvasMap(1184,624,c=>{
   c.fillStyle='#355886';c.fillRect(0,0,1184,624);
   c.fillStyle='white';c.font='bold 47px Arial';c.fillText('СТАНЦИЯ ЮНЫХ ТЕХНИКОВ',42,72);
   for(let k=0;k<6;k++){
    const x=35+k*188;c.fillStyle='#eeefed';c.fillRect(x,128,171,231);
    c.fillStyle='#6383a3';c.fillRect(x+14,152,125,10);
    for(let i=0;i<13;i++)c.fillRect(x+14,186+i*11,105+(i*29+17*k)%39,3);
    c.fillStyle=['#7b907c','#aa7055','#788fa7'][k%3];c.fillRect(x,396,171,184);
    for(let i=0;i<8;i++){c.strokeStyle=colors[i];c.lineWidth=4;c.beginPath();c.ellipse(x+86,484,42+i*5,25+i*5,-.33,0,Math.PI*2);c.stroke()}
   }
  });
  sign('club-ufa',notice,2.55,.91,-4.546,2.885,1.49,0);
  box(0,1.12,4.76,16,3.9,.16,ivory);
 }
 if(id==='anaconda'){
  for(const z of [-1.04,.64]){
   box(7.59,.36,z,.075,2.24,1.38,trim);
   box(7.51,.35,z,.07,2.18,1.28,ivory);
   box(7.452,.25,z-.47,.07,.041,.14,metal);
  }
  box(7.56,2,0,.26,.23,9.3,pale);
  for(const a of [-1,1])box(7.49,.62,2.11+a*.5,.135,2.53,.08,trim);
  for(let i=0;i<15;i++)box(7.46,-.53+i*.165,2.11,.062,.047,1.06,wood);
  box(7.53,-.665,0,.16,.135,9.34,blue);
  for(const z of [-3.75,3.55])for(let i=0;i<4;i++)box(6.91,-.69+i*.127,z,.82,.123,1.14,i%2?blue:dark);
 }
 if(id==='umelets'||id==='kuznetsk'){
  // Fabric tricolour on the pilot side.
  const flag=canvasMap(384,576,c=>{
   for(const [i,col] of ['#bf2630','#2751a2','#f9f8ef'].entries()){
    c.fillStyle=col;c.fillRect(i*128,0,128,576);
   }
   for(let x=0;x<384;x+=2){
    c.fillStyle='rgba(0,0,0,'+(.065+.064*Math.sin(x*.071))+')';c.fillRect(x,0,2,576);
   }
  });
  plane('flag',mat(0xffffff,{map:flag}),-5.31,1.63,4.268+apron,.8,1.54,2,true).layers.set(3);
 }
 // Contact shadows at the skirting, cable trunking, outlets and duct grilles.
 box(0,-.696,-4.61,15.4,.11,.08,dark);
 box(0,2.69,-4.62,15.46,.092,.13,pale);
 for(const side of [-1,1]){
  box(side*7.616,2.69,apron/2,.14,.092,9.24+apron,pale);
  box(side*7.61,-.68,apron/2,.12,.14,9.24+apron,dark);
  for(const z of [-3.42,3.42]){
   box(side*7.59,2.32,z,.074,.29,.63,pale);
   for(let i=0;i<6;i++)box(side*7.54,2.22+i*.038,z,.025,.02,.56,metal);
  }
 }
 // The workbench side at the technical station has no windows in the reference.
 if(id==='ufa'||id==='umelets'){
  box(0,1.98,4.575,14,.034,.035,metal);
  for(const x of [-5.5,-2,2,5.5]){
   box(x,.35,4.53,1.84,.069,.78,wood);
   for(const k of [-.8,.8])box(x+k,-.2,4.48,.053,1.11,.5,dark);
   for(let i=0;i<5;i++){
    box(x-.64+i*.154,.56,4.43,.14,.35,.26,[door,blue,pale,trim,black][i]);
    box(x-.64+i*.154,.62,4.29,.078,.12,.02,ivory);
   }
  }
 }
}
