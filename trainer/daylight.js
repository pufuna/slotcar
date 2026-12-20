import * as T from 'three';
import {wallPlane,apron} from './hall-plan.js';
import {roomUniforms} from './light.js';

// One panorama atlas per room. The facade and nearer trees have separate
// projection distances, so they move behind the frames as the eye moves.
function courtyard(c,w,h){
 let seed=7123;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 h/=2;
 const sky=c.createLinearGradient(0,0,0,h);
 for(const [t,col] of [[0,'#93b7e5'],[.41,'#d7eaff'],[.59,'#fffbe8'],[.76,'#b1b59c'],[1,'#979d81']])sky.addColorStop(t,col);
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 // A distant residential block, through the haze.
 const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
 for(let i=0;i<5;i++){
  const start=[0,295,698,1064,1650][i],end=[295,630,927,1531,2048][i];
  const y=151+rand()*96;
  rect(start,y,end-start,240,'#ded9cd');rect(start,y,end-start,6,'#acb8bb');
  rect(start+13,y-12,31,12,'#c4c6bf');
  for(let x=start+13;x<end-24;x+=39){
   for(let j=0;j<5;j++){
    const a=y+j*41+18;
    rect(x-3,a-2,28,26,'#eee9df');
    rect(x,a,22,22,rand()<.52?'#91a7bb':'#b8c5cc');
    rect(x+8,a,2,22,'#f3ede6');rect(x,a+5,22,1.3,'#f3ede6');
   }
  }
  rect(start,y,end-start,246,'#eeeeea59');
 }
 // Broken tree silhouettes on the transparent half of the atlas.
 c.save();c.translate(0,h);c.beginPath();c.rect(0,0,w,h);c.clip();
 for(let n=0;n<21;n++){
  const x=n*100+16*rand(),base=168+rand()*150;
  const trunk=x+rand()*52-26;
  c.lineWidth=4;c.strokeStyle='#6c6555';c.beginPath();c.moveTo(trunk,h);
  c.quadraticCurveTo(trunk,base+60,x,base);c.stroke();
  const tint=n%3;
  for(let k=0;k<32;k++){
   const a=x+(rand()+rand()-1)*119,b=base+rand()*192;
   c.strokeStyle='#615d4599';c.lineWidth=1.6;c.beginPath();c.moveTo(trunk,b+56);c.lineTo(a,b);c.stroke();
   const hue=74+tint*10+rand()*16,bright=32+rand()*20;
   for(let i=0;i<82;i++){
    const dx=(rand()+rand()-1)*39,dy=(rand()+rand()-1)*42;
    c.fillStyle='hsla('+hue+',33%,'+(bright-dy*.48+rand()*13)+'%,.84)';
    c.beginPath();c.arc(a+dx,b+dy,1+rand()*4,0,2*Math.PI);c.fill();
   }
  }
 }
 c.restore();
}
export function daylight(canvasMap){
 const map=canvasMap(2048,1024,courtyard);
 map.wrapT=T.ClampToEdgeWrapping;
 const glass=new T.MeshBasicMaterial({map});
 glass.name='courtyard';
 glass.onBeforeCompile=s=>{
  roomUniforms(s);
  s.vertexShader='varying vec3 worldPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   worldPoint=(modelMatrix*vec4(position,1.)).xyz;
  `);
  s.fragmentShader='varying vec3 worldPoint;uniform float detailLevel,roomFacing;uniform vec2 hallScale;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   vec3 ray=normalize(worldPoint-cameraPosition);
   vec3 across=abs(normalize(cross(dFdx(worldPoint),dFdy(worldPoint))).x)>.9 ?
    vec3(0.,0.,1.) : vec3(1.,0.,0.);
   float lateral=dot(ray,across),u=dot(worldPoint,across);
   float cosine=clamp(abs(dot(ray,across.zyx)),.18,1.);
   vec2 slope=vec2(lateral,ray.y)/cosine;
   vec2 view=vec2(u,worldPoint.y-.87);
   vec2 farUV=(view+21.*slope)/vec2(86.,43.);
   vec2 treeUV=(view+8.5*slope)/vec2(42.,21.);
   vec3 sky=texture2D(map,vec2(.5+farUV.x,clamp(.74+farUV.y,.525,.975)),1.5).rgb;
   vec4 leaf=texture2D(map,vec2(.5+treeUV.x,clamp(.245+treeUV.y,.025,.475)),1.9).rgba;
   vec3 outside=mix(sky*1.72,vec3(.17,.18,.19)+leaf.rgb*1.02,leaf.a);
   // Interior luminaires reflected in the glass. Fade at grazing angles.
   if(detailLevel>1.5){
    // Outside is brighter than diffusely lit plaster. Keep the deeper
    // green of foliage while letting the sky reach the lens shoulder.
    outside*=mix(vec3(1.50,1.53,1.61),vec3(1.08,1.12,1.16),leaf.a);
    vec3 mirrorRay=reflect(ray,across.zyx);
    vec2 fixture=worldPoint.xz+mirrorRay.xz*(2.72-worldPoint.y)/max(ray.y,.01);
    vec2 cell=abs(mod(fixture*roomFacing/hallScale-vec2(.3)+vec2(1.2,.9),vec2(2.4,1.8))-vec2(1.2,.9));
    outside+=.19*(1.-smoothstep(.20,.39,max(cell.x,cell.y)))*smoothstep(.1,.24,ray.y);
   }
   diffuseColor.rgb=mix(outside,vec3(.53,.61,.68),.17+.48*pow(1.-cosine,3.));
  `);
 };
 return glass;
}

// Depth is measured from the inside plaster, positive towards the room.
// Cross-sections stay in metres even in the longer halls.
export function installWindows({windows,sx,sz,box,mat,canvasMap,front}){
 if(!windows.length)return;
 const glass=daylight(canvasMap),pvc=mat(0xfaf8ef,{emissive:0x696b69,roughness:.36});
 const rubber=mat(0x474849),reveal=mat(0xe4e4dc,{emissive:0x5c6268});
 const radiator=mat(0xf4eee2,{roughness:.53,emissive:0x21211e}),pipe=mat(0x989d99);
 for(const {wall,at,low,high,width} of windows){
  const side=wall==='left'||wall==='right',sign=wall==='front'||wall==='right'?-1:1;
  front(wall==='front');
  const plane=wallPlane[wall]-(wall==='front'?apron:0);
  const W=width*(side?sz:sx),H=high-low,mid=(low+high)*.5;
  function b(u,y,z,w,h,d,m){
   if(side)box(plane+sign*z/sx,y,at+u/sz,d/sx,h,w/sz,m);
   else box(at+u/sx,y,plane+sign*z/sz,w/sx,h,d/sz,m);
  }
  for(const s of [-1,1]){
   b(s*(W/2-.009),mid,-.075,.018,H,.15,reveal);
   b(0,mid+s*(H/2-.009),-.075,W-.036,.018,.15,reveal);
  }
  const rail=(u,y,w,h)=>{
   b(u,y,-.132,w+.016,h+.016,.057,rubber);
   b(u,y,-.114,w,h,.066,pvc);
  };
  b(0,mid,-.161,W-.028,H-.028,.008,glass);
  for(const s of [-1,1]){
   rail(s*(W/2-.048),mid,.06,H-.036);
   rail(0,mid+s*(H/2-.048),W-.156,.06);
  }
  if(width<.5)continue;
  const split=high-H*.255;
  rail(0,mid,.066,H-.156);rail(0,split,W-.156,.054);
  b(0,low,-.004,W+.098,.047,.31,pvc);
  for(const s of [-1,1]){
   b(s*.052,mid-.086,-.073,.026,.067,.028,pvc);
   b(s*.052,mid-.132,-.047,.015,.127,.03,pvc);
   for(const y of [low+.186,split-.146])b(s*(W/2-.081),y,-.08,.02,.094,.024,pvc);
  }
  // Sectional radiator under its sill, with recessed water channels.
  const n=Math.floor((W-.22)/.094),length=n*.094;
  b(0,-.331,.072,length-.019,.403,.081,pipe);
  for(let j=0;j<n;j++){
   const u=(j-(n-1)*.5)*.094;
   b(u,-.331,.102,.077,.46,.115,radiator);
   b(u,-.331,.162,.055,.449,.018,radiator);
  }
  for(const y of [-.16,-.51]){
   b(0,y,.098,length+.09,.043,.054,radiator);
   b(length/2+.033,y,.05,.032,.032,.1,pipe);
  }
 }
 front(false);
}
