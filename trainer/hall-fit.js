import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {apron} from './hall-plan.js';

// Metres, measured up from the finished floor. Only the distances between
// stations scale with the hall. A door leaf or chair keeps its human size.
export function fitHall({id,sx,sz,scene,canvasMap}){
 const batches=new Map(),floor=-.76;
 const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.58});
 const nickel=new T.MeshStandardMaterial({vertexColors:true,metalness:.57,roughness:.33});
 const shade=new T.MeshBasicMaterial({transparent:true,opacity:.46,depthWrite:false,
  map:canvasMap(128,128,c=>{
   const g=c.createRadialGradient(64,64,4,64,64,64);
   g.addColorStop(0,'#1b1009bb');g.addColorStop(.52,'#1b100962');g.addColorStop(1,'#1b100900');
   c.fillStyle=g;c.fillRect(0,0,128,128);
  })});
 const grain=canvasMap(512,512,c=>{
  c.fillStyle='#efe6d8';c.fillRect(0,0,512,512);
  let seed=9421;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<870;i++){
   const y=rand()*512,x=rand()*820-360;
   c.strokeStyle=i%3?'#69321319':'#ffffff41';c.lineWidth=.4+rand()*2.2;
   c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+95,y+5,x+200,y-4,x+325,y);c.stroke();
  }
 });
 const laminate=new T.MeshStandardMaterial({map:grain,vertexColors:true,roughness:.43});
 const glass=new T.MeshStandardMaterial({roughness:.26,vertexColors:true,emissive:0x43403a,
  map:canvasMap(256,512,c=>{
   const g=c.createLinearGradient(0,0,56,510);
   for(const [x,v] of [[0,'#bfd6e2'],[.21,'#fdfffb'],[.53,'#e1e6db'],[1,'#8195a3']])g.addColorStop(x,v);
   c.fillStyle=g;c.fillRect(0,0,256,512);
   for(let i=0;i<256;i+=4){c.fillStyle='#fff3';c.fillRect(i,0,1.7,512)}
   c.fillStyle='#fffffe75';c.fillRect(15,9,16,480);c.fillRect(211,12,22,488);
  })});
 // The timing terminal and the suspended panel share one live canvas.
 const board=scene.getObjectByName('timing'),display=board.material;
 const steel=0x5b6468,foot=0x272b2f,chrome=0xc0c6c7,birch=0xf1c78a;
 function local(x,z,angle=0,layer=0){
  const matrix=new T.Matrix4().makeRotationY(angle).setPosition(x,floor,z);
  function put(g,col,m=enamel){
   if(g.index)g=g.toNonIndexed();
   g.applyMatrix4(matrix);
   if(m.vertexColors){
    const c=new T.Color(col),n=g.attributes.position.count,values=new Float32Array(n*3);
    for(let i=0;i<n;i++){
     const y=g.attributes.position.getY(i)-floor;
     const a=.70+.30*Math.min(1,Math.max(0,y*3.3));
     values[i*3]=c.r*a;values[i*3+1]=c.g*a;values[i*3+2]=c.b*a;
    }
    g.setAttribute('color',new T.BufferAttribute(values,3));
   }
   const key=m.uuid+'-'+layer;
   if(!batches.has(key))batches.set(key,{m,layer,geos:[]});
   batches.get(key).geos.push(g);
  }
  function block(x,y,z,w,h,d,c,m=enamel,r=0,tilt=0){
   const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
   put(g.rotateX(tilt).translate(x,y,z),c,m);
  }
  function tube(c,r,a,b,m=nickel){
   const v=new T.Vector3(...a),u=new T.Vector3(...b),dir=u.clone().sub(v);
   const g=new T.CylinderGeometry(r,r,dir.length(),10);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
   put(g.translate(...v.lerp(u,.5).toArray()),c,m);
  }
  function shadow(x,z,w,d,y=.003){
   put(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(x,y,z),0,shade);
  }
  return {block,tube,shadow};
 }
 // A dark stop on three sides, separate casing, sprung lever and hinges.
 // Hardware sits on the face even where a low skirting runs behind it.
 function entrance(x,z,a,tone,window=true,exit=false){
  const {block:b,tube:t,shadow}=local(x,z,a);
  const dark=0x403731,edge=tone===0xf3ece0?0xc0b7a8:0x7d492a;
  shadow(0,.14,1.57,.48);
  b(0,1.035,.10,1.064,2.07,.15,dark);
  b(0,1.033,.193,.906,2.012,.045,tone,laminate,.006);
  for(const s of [-1,1]){
   b(.498*s,1.04,.2,.069,2.08,.059,edge,enamel,.006);
   b(.498*s,1.04,.23,.054,2.08,.015,tone);
  }
  b(0,2.102,.202,1.068,.068,.071,tone,enamel,.006);
  b(0,.012,.22,.93,.023,.085,chrome,nickel);
  if(window){
   for(const [w,h,d,col,m] of [[.658,1.04,.224,edge,enamel],[.63,1.011,.233,tone,enamel],[.592,.97,.242,0xf5f8ff,glass]]){
    b(0,1.359,d,w,h,.014,col,m);
   }
   b(0,1.641,.252,.602,.025,.014,tone);
  }else b(0,.31,.217,.84,.18,.009,chrome,nickel);
  for(const h of [.23,1.04,1.84])t(steel,.012,[-.455,h-.065,.229],[-.455,h+.065,.229]);
  const key=.391;
  for(const h of [.89,1.005])t(chrome,.032,[key,h,.216],[key,h,.234]);
  t(foot,.008,[key,.89,.234],[key,.89,.239]);
  t(chrome,.015,[key,1.005,.228],[key,1.005,.294]);
  t(chrome,.014,[key+.01,1.005,.293],[key-.13,1.005,.293]);
  if(exit){
   const sign=new T.MeshBasicMaterial({map:canvasMap(384,128,c=>{
    c.fillStyle='#117452';c.fillRect(0,0,384,128);
    c.strokeStyle='white';c.lineWidth=4;c.strokeRect(7,7,370,114);
    c.fillStyle='white';c.font='bold 82px sans-serif';c.textAlign='center';c.fillText('ВЫХОД',192,94);
   })});
   b(0,2.31,.069,.48,.171,.101,foot);b(0,2.31,.125,.451,.15,.016,0,sign);
  }
 }

 function chair(x,z,a,layer=0){
  const {block:b,tube:t,shadow}=local(x,z,a,layer);
  const c=id==='ufa'?0x49718d:birch;
  shadow(0,0,.81,.69);
  for(const s of [-1,1]){
   const side=s*.174;
   for(const v of [-1,1]){
    t(foot,.022,[side,.004,v*.185],[side,.036,v*.182],enamel);
    t(steel,.016,[side,.027,v*.182],[side,.423,v*.145]);
    shadow(side,.18*v,.16,.13,.005);
   }
   t(steel,.014,[side,.416,.18],[side,.416,-.167]);
   t(steel,.015,[side,.38,-.146],[side,.804,-.235]);
  }
  t(steel,.013,[-.17,.239,-.165],[.17,.239,-.165]);
  b(0,.444,.016,.42,.032,.386,c,laminate,.014);
  b(0,.733,-.198,.428,.178,.026,c,laminate,.012,.20);
  for(const s of [-1,1])t(steel,.007,[s*.173,.735,-.21],[s*.173,.735,-.178]);
 }
 function table(x,z,a,kind,layer=0){
  const {block:b,tube:t,shadow}=local(x,z,a,layer);
  const office=kind==='timing',books=kind==='books',w=office?1.31:1.48;
  shadow(0,0,w*1.48,.91);
  b(0,.742,0,w,.036,.644,birch,laminate,.006);
  b(0,.722,0,w-.008,.008,.639,0x765540);
  const half=w*.5-.084;
  for(const s of [-1,1]){
   const d=s*half;
   for(const v of [-1,1]){
    b(d,.375,v*.248,.035,.683,.035,steel,nickel);
    b(d,.02,v*.248,.043,.039,.043,foot);
    shadow(d,.25*v,.22,.21,.005);
   }
   b(d,.68,0,.037,.066,.54,steel,nickel);
   b(d,.155,0,.028,.023,.49,steel,nickel);
  }
  for(const v of [-1,1])b(0,.68,v*.248,w-.17,.073,.03,steel,nickel);
  b(0,.521,-.245,w-.21,.238,.018,id==='orsk'?0x73afa9:0xdfcfb3);
  if(office){
   // Monitor, VESA post, foot, wafer keyboard, mouse and flexible leads.
   b(0,.772,-.082,.36,.024,.195,foot,enamel,.011);
   b(0,.907,-.123,.067,.265,.042,steel);
   b(0,1.08,-.096,.564,.34,.044,foot,enamel,.012);
   b(0,1.085,-.071,.535,.301,.009,0,display);
   b(.243,.923,-.072,.009,.004,.008,0x4ecd96);
   b(-.017,.771,.146,.436,.022,.143,foot,enamel,.01);
   for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    b(j*.137-.155,.785,.1+i*.024,.13,.009,.018,steel);
   b(.326,.78,.149,.061,.042,.098,foot,enamel,.021);
   t(foot,.006,[.102,.955,-.12],[.19,.762,-.302],enamel);
   t(foot,.006,[.19,.762,-.302],[.19,.747,-.345],enamel);
   t(foot,.006,[.19,.747,-.345],[.31,.092,-.356],enamel);
  }else if(books){
   for(let j=0;j<6;j++){
    const d=j*.075-.55;
    b(d,.91,-.09,.071,.30,.243,[0x233555,0x416375,0x89857a][j%3]);
    b(d,.947,.034,.057,.127,.005,0xe7e2d5);
    t(foot,.012,[d,.81,.031],[d,.81,.037],enamel);
   }
  }else{
   b(-.265,.764,.07,.63,.007,.38,0x394f4c);
   // Radio case with aluminium edging, latches and a folding grip.
   b(.347,.89,-.065,.441,.26,.267,0x343b43,enamel,.01);
   for(const h of [.772,.94,.952,1.013])b(.347,h,-.065,.449,.011,.273,chrome,nickel);
   for(const side of [-1,1]){
    b(.347+side*.143,.948,.076,.031,.048,.012,chrome,nickel);
    b(.347+side*.067,1.044,-.065,.013,.055,.021,steel);
   }
   b(.347,1.073,-.065,.147,.021,.022,foot,enamel,.007);
   for(let j=0;j<3;j++){
    const d=-.51+j*.071;
    t([0xc13423,0x304d86,0xe7e7db][j],.026,[d,.77,-.064],[d,.886,-.064],enamel);
    t(foot,.017,[d,.885,-.064],[d,.914,-.064],enamel);
   }
  }
  const dist=office?.6:.47;
  chair(x+Math.sin(a)*dist,z+Math.cos(a)*dist,a+Math.PI+(x>0?.16:-.085),layer);
 }
 const back=-4.668*sz,right=7.72*sx;
 const cream=0xf3ece0,oak=0xab683c;
 if(id==='ufa'){
  entrance(-.48,back,0,cream,true,true);
  for(const x of [-4.6,3.7,5.25])table(x,-3.96,0,'tools');
 }else if(id==='orsk'){
  // Orsk Highway hall. Timber doors have tall bright lights above the
  // lock rail. The wide trophy banner stays between the two openings.
  entrance(-3.65*sx,back,0,oak,true,true);
  entrance(5.55*sx,back,0,oak);
  for(const [x,kind] of [[-1.82,'tools'],[-.56,'books'],[.76,'tools']])
   table(x*sx,back+.44,0,kind);
 }else if(id==='anaconda'){
  entrance(right,-1.34*sz,-Math.PI/2,0xdfc79c,false,true);
  entrance(right,.32*sz,-Math.PI/2,0xdfc79c,false);
  entrance(-5.71*sx,back,0,cream);
 }else if(id==='umelets'){
  // A real recess under the gallery instead of a wall of paired panels.
  entrance(-1.91*sx,back,0,cream,true);
  for(const x of [-4,0,2,4])table(x*sx,back+.445,0,x===2?'books':'tools');
 }else if(id==='kuznetsk'){
  entrance(-right,3.42*sz,Math.PI/2,cream,true,true);
  table(2.67*sx,back+.455,0,'tools');
 }
 if(id==='umelets'||id==='ufa'){
  for(const x of [-5.5,-2,2,5.5])table(x*sx,(4.23+apron)*sz,Math.PI,'books',3);
 }
 table(right-.51,2.98*sz,-Math.PI/2,'timing');
 const root=new T.Group();root.name='hall-furniture';scene.add(root);
 for(const {m,layer,geos} of batches.values()){
  const mesh=new T.Mesh(mergeGeometries(geos),m);
  if(m===display){mesh.name='timing-terminal';mesh.onBeforeRender=board.onBeforeRender}
  mesh.layers.set(layer);mesh.receiveShadow=mesh.castShadow=m!==shade&&m!==display;
  root.add(mesh);
 }
}
