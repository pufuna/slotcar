import {Color} from 'three';

export function shirt({loft,finish},i,{jersey,accent}){
 const width=.97+.048*Math.sin(i*2.35+.48),dark=0x172233;
 const waist=1.006+.026*Math.cos(i*1.76);
 // Rolled hem, folds at the waist, shoulder line and a ribbed collar.
 finish(.91,0,-1);
 loft(jersey,[
  [-11,166,114,0,0,.62],[-7,181,129,0,0,.82],[9,180,131],[13,179,128,1,0,.83],
  [26,182,133],[52,174,128,3],[74,168,122,6,0,.84],[88,174,129,5],
  [121,161,119,4],[178,154,118,5],[234,159,120,5],[297,177,125,4],
  [359,191,131,3],[411,205,129,-1],[456,209,116,-7],[484,200,101,-8],
  [504,184,86,-10],[524,147,75,-8],[537,100,66,-7],[540,60,55,-7,0,.77]
 ],24,(p,a)=>{
  const t=p.y,phase=i*.61;
  const fold=(2+3.1*Math.exp(-(((t-95)/73)**2)))*Math.sin(8*a+.042*t+phase)
   +2.6*Math.cos(5*a-.024*t+phase);
  p.z+=fold*Math.cos(a);
  p.x=(p.x+fold*Math.sin(a))*(waist+(width-waist)*Math.min(1,t/275));
  if(t>480)p.y-=8*Math.cos(a)**6*Math.min(1,(t-480)/45);
  if(t>299)p.y-=Math.cos(a)*11*(t-299)/245;
 });
 finish(.85,0,-12);
 loft(dark,[[516,86,79,-6,0,.67],[530,92,81,-5],[546,83,73,-5],[548,82,72,-5,0,1,accent],
  [551,81,72,-5,0,1,accent],[553,80,71,-5],[555,76,68,-5],[546,62,60,-3,0,.5]],20,
  (p,a)=>{
   p.x*=.85;p.z=.87*p.z-1;
   p.y-=11*Math.cos(a)+4*Math.cos(a)**6;
  });
 finish();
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
   float edge=max(.55,px*.52);
   float thread=1.-smoothstep(3.,11.,px);
   float x=p.x,y=p.y,xx=abs(x);
   vec3 ink=vec3(.009,.015,.029);
   vec3 paint=base;
   if(panel< -1.5){
    float tape=y-abs(x)*.27;
    paint=mix(paint,teamAccent,seam(tape+91.,12.,edge));
    paint=mix(paint,teamTrim,seam(tape+111.,2.,edge)*thread);
    paint=mix(paint,ink,.65*(1.-smoothstep(-213.,-207.,y)));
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
    if(p.z>0.){
     float openZip=smoothstep(410.,418.,y);
     paint=mix(paint,ink,seam(x,5.,edge)*openZip);
     paint=mix(paint,teamTrim,seam(x,1.1,edge)*openZip*thread*.57);
     paint=mix(paint,vec3(.62),seam(x,3.8,edge)*seam(y-428.,9.,edge)*thread);
     float bib=seam(y-396.,17.,edge)*seam(x+83.,32.,edge);
     paint=mix(paint,ink,bib);
     float line=x+84.-.37*(y-396.);
     float marks=seam(line+13.,3.8,edge)+seam(line,3.8,edge)+seam(line-13.,3.8,edge);
     paint=mix(paint,vec3(.96),marks*seam(y-396.,10.,edge)*thread*bib);
     float tag=seam(x-84.,24.,edge)*seam(y-396.,12.,edge);
     paint=mix(paint,teamTrim,tag*thread);
     paint=mix(paint,ink,tag*thread*seam(y-396.,2.,edge));
    }
   }
   float knit=(1.-smoothstep(.42,1.18,px))*.102;
   return paint*(1.+knit*sin(y*2.7)*sin((x+y)*2.5));
  }
 `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 footprint=fwidth(vPanel);
  if(vFinish.z< -11.5){
   // Knitted cuffs, neck and wrist bands.
   float u=atan(vPanel.x,vPanel.z);
   float thread=1.-smoothstep(.37,1.3,pixelSize);
   float rib=vPanel.y>0.?222.:88.;
   diffuseColor.rgb*=1.+thread*(.157*cos(rib*u)+.059*sin(4.5*vPanel.y));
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
   diffuseColor.rgb=uniformPrint(diffuseColor.rgb,vPanel,vFinish.z,max(footprint.x,footprint.y));
  }`);
}
