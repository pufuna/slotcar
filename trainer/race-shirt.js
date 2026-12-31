import {Color} from 'three';

const {sin,cos,PI}=Math;
const bump=x=>Math.exp(-x*x);
const cubic=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3;

// A continuous front, back and pair of set-in sleeves. A shoulder seam
// uses the very same vertices on both panels, including in the low LOD.
function panels({attach,count,finish,vertex,triangles,reduced},id,jersey,photo){
 const q=photo?5:8,m=photo?8:10,phase=id*.71;
 const width=.987+.034*sin(2.35*id+.48);
 const waist=1+.025*cos(id*1.76);
 const rows=[
  [-10,163,116,0,.62],[-7,168,122,0,.85],[3,170,125],[8,169,123],[19,168,122],
  [38,164,119],[56,162,117],[76,166,122],[92,160,119],[112,156,117],
  [145,150,115],[195,147,114],[239,145,116],[276,141,118],[310,138,121]
 ];
 const under=rows.length;
 for(let h=0;h<=m;h++){
  const t=h/m;
  rows.push([339+170*t,137-11*sin(PI*t)+7*t,
   124+9*sin(PI*t)-36*t**3,-9*t]);
 }
 rows.push([521,118,78,-8],[532,92,68,-7],[538,57,51,-6,.62]);
 // Each row has two strips, running from left to right. Split the
 // endpoints only between the armpit and the shoulder.
 const bands=[],opening=[[],[]];
 finish(.91,0,-1);
 for(let j=0;j<rows.length;j++){
  const [height,span,depth,centre=0,shade=1]=rows[j];
  const k=j-under,open=k>0&&k<m;
  const u=Math.min(1,Math.max(0,k/m))*PI;
  const row=[];
  for(const front of [1,-1]){
   const ids=[];
   for(let h=-q;h<=q;h++){
    const edge=Math.abs(h)===q,s=h<0?-1:1;
    if(edge&&!open&&front<0){
     ids.push(row[0][q+h]);continue;
    }
    const a=PI*.5*h/q,b=Math.abs(sin(a)),c=cos(a);
    const y=height+(open?(424-85*cos(u)-height)*b**3:0);
    const root=sin(u);
    const w=waist+(width-waist)*Math.min(1,Math.max(0,y/255));
    const ripple=(2.7*sin(a*7+.022*y+phase)+1.4*cos(a*13-.04*y))*bump((y-155)/176);
    const line=y-66-29*sin(2*a+.41*phase)-15*sin(a*5+phase);
    const drape=(5.4*bump(line/12)-4.5*bump((line-15)/9))*(.32+.68*b);
    const tension=(.5+.5*cos(a*4+phase))*bump((y-357)/69);
    const crease=sin(.139*y-7*b+phase)*tension;
    const pull=y-295-76*b+12*cos(3*a+phase);
    const gather=(4.3*bump(pull/14)-5.9*bump((pull-19)/12))*b**2;
    const fold=ripple+drape+3.1*crease+gather;
    // Compress the side panel where the inside of a tucked arm
    // brushes the ribs without changing the chest or front print.
    const tuck=4.8*b**5*bump((y-229)/68);
    const x=(span*w+fold+5*bump((y-404)/80)-tuck)*sin(a);
    const z=centre+front*(depth*c+root*(front>0?83:79)*(1-c)+fold*c);
    const drop=Math.max(0,(height-335)/205);
    const yp=y-10*front*c*drop-8*c**6*drop**3+2.2*sin(4*a+phase)*bump((y-50)/82);
    const ao=shade*(1+.022*fold-.18*b**6*bump((y-339)/66)-.08*bump((y-529)/18));
    const index=count();
    ids.push(index);vertex(x,yp,z,jersey,ao);
    if(edge&&k>=0&&k<=m)opening[s<0?0:1][front===1?k:2*m-k]={index,x:s*x,y:yp,z};
   }
   row.push(ids);
  }
  bands.push(row);
 }
 const connect=(out,a,b,c,d,flip)=>{
  if(flip)out.push(a,c,b,b,c,d);
  else out.push(a,b,c,b,d,c);
 };
 for(const [out,step] of photo?[[triangles,1]]:[[triangles,1],[reduced,2]]){
  let last=bands[0];
  for(let j=1;j<bands.length;j++){
   if(step===2&&j>under&&j<under+m&&(j-under)%2)continue;
   for(let f=0;f<2;f++)for(let h=0;h<2*q;h+=step){
    const a=last[f],b=bands[j][f];
    connect(out,a[h],a[h+step],b[h],b[h+step],f===1);
   }
   last=bands[j];
  }
 }
 for(const s of [-1,1]){
  const seam=opening[s<0?0:1];
  attach('sleeve'+s);
  // From a tilted armhole, roll over the deltoid and turn down
  // towards the hem. The folds deepen on the inside of a bent arm.
  const first=seam.map(p=>p.index);
  first.push(first[0]);
  const rings=[first];
  const cap=photo?6:9;
  const levels=Array.from({length:cap},(_,i)=>[(i+1)/cap,0,0,1]);
  levels.push([1,16,-1,.91],[1,27,1,1],[1,33,-.6,.81],
   [1,36,1.4,1],[1,41,1.5,.9],[1,43,-.5,.69],[1,42,-3.6,.45],[1,24,-2.8,.29]);
  for(const [t,length,roll,shade] of levels){
   const ring=[];
   for(let k=0;k<2*m;k++){
    const {x,y,z}=seam[k],u=k*PI/m,r=cos(u),f=sin(u);
    const outer=.5-.5*r,inner=(1-outer)**3;
    const end=311-14*outer;
    const yp=cubic(y, y-15+outer*9, end+31+53*outer,end,t)-length+2.7*f*t;
    const wave=sin(.168*yp+phase*s-3.5*f);
    const folds=wave*(1.9+3.5*inner)*bump((yp-334)/51)+1.5*sin(5*u+.022*yp+s*phase);
    const radius=roll+folds-2.6*length/43;
    const xp=cubic(x,x+46*outer+15*f*f,172-57*r,171-55*r,t)-r*radius*t;
    const zp=cubic(z,z+7*f,2+79*f,3+64*f,t)+f*radius*t;
    const ao=(1-.29*inner-.11*bump((yp-285)/12)+.042*folds*t)*shade;
    // Distance along the pattern is reused by the material for
    // the inset stitch, tape and ribbing. The last ring turns inwards.
    finish(.86,158*t+length,-2);
    ring.push(count());
    const blend=1-(1-t)**2;
    vertex(s*xp,yp,zp,jersey,ao,1-blend,'torso');
   }
   ring.push(ring[0]);
   rings.push(ring);
  }
  for(const [out,step] of photo?[[triangles,1]]:[[triangles,1],[reduced,2]]){
   let last=rings[0];
   for(let i=1;i<rings.length;i++){
    if(step===2&&i%2&&i<rings.length-2)continue;
    const cur=rings[i];
    for(let k=0;k<2*m;k+=step)connect(out,last[k],last[k+step],cur[k],cur[k+step],s===1);
    last=cur;
   }
  }
 }
 finish();
}

export function shirt(tools,i,{jersey,accent},photo){
 const {loft,finish}=tools,dark=0x172233;
 finish(.85,0,-12);
 loft(dark,[[516,86,79,-6,0,.67],[530,92,81,-5],[546,83,73,-5],[548,82,72,-5,0,1,accent],
  [551,81,72,-5,0,1,accent],[553,80,71,-5],[555,76,68,-5],[546,62,60,-3,0,.5]],20,
  (p,a)=>{
   p.x*=.85;p.z=.87*p.z-1;
   p.y-=11*Math.cos(a)+4*Math.cos(a)**6;
  });
 panels(tools,i,jersey,photo);
}

// Print follows the rest coordinates of each panel, not the camera.
// Sub-pixel piping and the small woven emblem fade out with distance.
export function kitMaterial(shader,style){
 Object.assign(shader.uniforms,{
  teamAccent:{value:new Color(style.accent)},
  teamTrim:{value:new Color(style.detail)},
  teamDesign:{value:style.design}
 });
 shader.vertexShader='varying vec3 vPanel;\n'+shader.vertexShader
  .replace('#include <begin_vertex>','#include <begin_vertex>\n vPanel=position*1000.;');
 shader.fragmentShader=`
  varying vec3 vPanel;
  uniform vec3 teamAccent,teamTrim;
  uniform float teamDesign;
  float seam(float z,float r,float edge){
   return 1.-smoothstep(-edge,edge,abs(z)-r);
  }
  vec3 uniformPrint(vec3 base,vec3 p,float panel,float px){
   float edge=max(.38,px*.52);
   float thread=1.-smoothstep(3.,11.,px);
   float x=p.x,y=p.y,xx=abs(x);
   vec3 ink=vec3(.009,.015,.029);
   vec3 paint=base;
   if(panel>0.){
    float tape=y+xx*.1;
    paint=mix(paint,teamAccent,seam(tape-380.,11.,edge));
    paint=mix(paint,teamTrim,seam(tape-361.,2.,edge)*thread);
    paint=mix(paint,ink,.65*smoothstep(185.,190.,panel));
    paint=mix(paint,teamAccent,.8*seam(panel-194.,2.,edge));
    float stitch=.53+.47*sin((p.z+.78*y)*1.32);
    paint*=1.-.24*seam(panel-3.,1.4,edge)*thread;
    paint*=1.+.38*stitch*seam(panel-7.,.55,edge)*thread;
    paint*=1.-.27*seam(panel-186.,.89,edge)*thread;
   }else{
    float side=xx+.33*(y-330.);
    paint=mix(paint,ink,.62*smoothstep(169.-edge,169.+edge,side));
    paint=mix(paint,teamTrim,.72*seam(side-167.,1.4,edge)*thread);
    float path=y-296.,halfBand=22.;
    if(teamDesign<.5){
     path-=.38*x;halfBand=19.;
    }else if(teamDesign<1.5){
     path-=.45*xx;halfBand=26.;
    }else if(teamDesign<2.5){
     path+=.55*x+15.;halfBand=28.;
    }else if(teamDesign<3.5){
     path=xx-105.-.14*(y-260.);halfBand=15.;
    }else if(teamDesign<4.5){
     path+=.35*xx;halfBand=29.;
    }else{
     path+=.12*x;halfBand=18.;
    }
    paint=mix(paint,teamAccent,seam(path,halfBand,edge));
    paint=mix(paint,teamTrim,seam(path+halfBand+9.,3.,edge)*thread);
    paint=mix(paint,teamTrim,seam(y-23.,2.,edge)*thread);
    // The pulling force runs from the armpit to the lower ribs.
    float fold=y-233.-.76*xx+9.*cos(.044*x);
    float gather=exp(-.00027*(xx-132.)*(xx-132.));
    paint*=1.+.11*(seam(fold,7.,edge+4.)-seam(fold-11.,4.,edge+4.))*gather;
    if(p.z>0.){
     float openZip=smoothstep(410.,418.,y);
     float tape=seam(xx-8.,1.,edge)*openZip*thread;
     paint*=1.-.34*tape;
     paint=mix(paint,ink,seam(x,5.,edge)*openZip);
     float teeth=seam(xx-2.1,1.1,edge)*(.55+.45*cos(y*2.7+step(0.,x)*3.14));
     paint=mix(paint,vec3(.39),teeth*openZip*(1.-smoothstep(.72,2.,px)));
     paint=mix(paint,teamTrim,seam(x,1.1,edge)*openZip*thread*.57);
     float link=seam(x,4.7,edge)*seam(y-429.,9.5,edge);
     float loop=seam(x,2.4,edge)*seam(y-425.,2.,edge);
     paint=mix(paint,vec3(.63-.24*sin(x)),(link-loop)*thread);
     float bib=seam(y-396.,17.,edge)*seam(x+83.,32.,edge);
     paint=mix(paint,ink,bib);
     float line=x+84.-.37*(y-396.);
     float marks=seam(line+13.,3.8,edge)+seam(line,3.8,edge)+seam(line-13.,3.8,edge);
     paint=mix(paint,vec3(.96),marks*seam(y-396.,10.,edge)*thread*bib);
     float tag=seam(x-84.,23.,edge)*seam(y-396.,11.,edge);
     float flag=sin((x-84.)*.405)*sin((y-396.)*.425);
     vec3 tile=mix(ink,vec3(.91,.93,.95),smoothstep(-.05-edge*.135,.05+edge*.135,flag));
     paint=mix(paint,ink,seam(x-84.,25.,edge)*seam(y-396.,13.,edge)*thread);
     paint=mix(paint,tile,tag*thread);
    }else{
     float mark=x-.38*(y-457.);
     float stripes=seam(mark+12.,3.8,edge)+seam(mark,3.8,edge)+seam(mark-12.,3.8,edge);
     paint=mix(paint,ink,seam(x,32.,edge)*seam(y-457.,17.,edge)*thread);
     paint=mix(paint,vec3(.89),seam(y-457.,10.,edge)*min(1.,stripes)*thread);
    }
   }
   float knit=1.-smoothstep(.35,1.26,px);
   float weft=cos((x+.73*p.z)*2.02+cos(y*2.45));
   paint*=1.+knit*(.1*weft+.055*sin(y*2.45));
   float shadow=seam(y-9.,1.8,edge+1.);
   return paint*(1.-.17*shadow);
  }
 `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 footprint=fwidth(vPanel);
  if(vFinish.z< -11.5){
   // Knitted cuffs, neck and wrist bands.
   float u=atan(vPanel.x,vPanel.z);
   float thread=1.-smoothstep(.37,1.3,pixelSize);
   float rib=vPanel.y>0.?222.:88.;
   diffuseColor.rgb*=1.+thread*(.157*cos(rib*u)+.059*sin(4.5*vPanel.y));
   if(vPanel.y<0.){
    float border=seam(abs(vPanel.y+258.)-9.,.73,max(.22,pixelSize*.63));
    diffuseColor.rgb*=1.-.51*border;
   }
  }else if(vFinish.z> -4.5&&vFinish.z< -3.5){
   float edge=max(.32,.54*max(footprint.x,footprint.y));
   float tape=vPanel.x-.4*(vPanel.y-171.);
   // Six vertical seams on the cap and a woven badge on the front.
   float u=atan(vPanel.x,vPanel.z+13.);
   float panelSeam=sin(3.*u)*31.;
   float stitch=seam(abs(panelSeam)-2.15,.42,edge)*(.55+.45*cos(vPanel.y*2.1));
   float fabric=.08*sin(vPanel.y*3.1)*cos(u*253.);
   float thread=1.-smoothstep(.49,1.16,pixelSize);
   diffuseColor.rgb*=1.-.41*seam(panelSeam,.85,edge)*(1.-smoothstep(1.,4.,edge))
     +thread*(fabric+.71*stitch+.17*grain(vPanel.xy*1.6));
   if(vPanel.z>80.){
    float mark=seam(tape+11.,3.2,edge)+seam(tape,3.2,edge)+seam(tape-11.,3.2,edge);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87),min(1.,mark)*seam(vPanel.y-171.,9.,edge));
   }
  }else if(vFinish.z> -3.5&&vFinish.z< -2.5){
   // Directional locks with antialiased fine strands on the near lens.
   float a=atan(vPanel.x,vPanel.z+13.);
   float h=vPanel.y*.04,phase=26.*a+1.8*sin(3.*a+h)+h;
   float fade=1.-smoothstep(1.3,4.,max(footprint.x,footprint.z));
   float nearHair=1.-smoothstep(.42,1.28,length(footprint)*.67);
   float comb=85.*a+2.35*h+5.4*sin(3.*a+.82*h)+1.2*sin(9.*a+.46*h);
   float strands=grain(vec2(comb*1.72,vPanel.y*.091));
   float locks=grain(vec2(.51*comb,vPanel.y*.044));
   diffuseColor.rgb*=1.+.62*locks*fade+.89*strands*nearHair;
   diffuseColor.rgb*=1.+(.16*sin(phase)+.095*cos(phase*2.+h))*fade;
   float root=smoothstep(.22,1.,vPlate+nearHair*(.72*strands+.38*locks));
   diffuseColor.rgb=mix(diffuseColor.rgb,scalp*.53,root*.26);
  }else if(vFinish.z> -2.5&&vFinish.z<-.5){
   diffuseColor.rgb=uniformPrint(diffuseColor.rgb,vPanel,vPlate,max(footprint.x,footprint.y));
  }`);
}
