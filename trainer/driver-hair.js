import {MathUtils,Vector3,Vector4} from 'three';
import {scalpPoint} from './driver-scalp.js';
const {sin,cos,acos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);

// The same coordinates describe the tapered hairline on the skin and the
// growing direction of the locks in the mesh. Lengths are in millimetres.
export function haircut(cut,i){
 const direction=cos(i*1.7+.34)>0?1:-1;
 const sweep={cap:0,bun:0,tied:0,swept:1.04,crop:.12,short:.42}[cut];
 const fringe={cap:3,bun:.125,tied:0,swept:10,crop:-4,short:4}[cut];
 return new Vector4(.996+.033*sin(i*1.82),sweep*direction,fringe,i*1.93);
}

export function crown({loft,finish,count,vertex,triangles,reduced},i,cut,hair,photo){
 const {x:width,y:sweep,z:fringe,w:seed}=haircut(cut,i);
 const cap=cut==='cap',bound=cut==='bun'||cut==='tied',crop=cut==='crop';
 const height=({cap:0,tied:7,bun:9,swept:20,crop:4,short:11})[cut];
 const lines=cap?[0,.055,.115,.187,.245,.31,.64,1]:
  [0,.064,.13,.194,.269,.344,.419,.494,.569,.644,.719,.794,.869,.944,1];
 function lock(p,a,t,lift=0){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  const brim=60+55*smoothstep(c,-.75,-.12)+47*smoothstep(c,.27,.76)
   -26*hump((c-.28)/.161)-fringe*front*hump((s+.2*sweep)/.69);
  const edge=brim+1.6*sin(5*a+seed)+1.17*sin(11*a)+.85*sin(23*a+2*seed);
  // Sample the neutral head in radial coordinates. Start inside the
  // skin and grow beyond it before laying in longer locks on the crown.
  const phi=acos(clamp((edge-110)/95,-.97,.97))*(1-t);
  const roots=smoothstep(t,0,.24);
  const flow=a+sweep*(1.4*t-.6*t*t)+.06*sin(4*a+5*t+seed);
  const part=front*hump((s-.55*sweep+.31*t*sweep)/.096);
  const wave=bound?.46*cos(8*a+4*t):sin(13*flow)+.67*sin(19*flow+seed)+.72*cos(6*a+t)+.34*cos(23*flow);
  const ridge=(wave*(crop?.29:.64)-part*4.82*Math.abs(sweep))*(.4+.6*roots);
  scalpPoint(p,i,a,Math.max(phi,.006),width);
  const rise=smoothstep(t,0,.166);
  const side=cap?3.2:crop?3.67:bound?5.12:5.72;
  const top=smoothstep(1-phi/1.53,.1,1);
  const crest=front*Math.abs(sweep)*6*sin(t*PI);
  const length=side+(height+.89-side)*top+crest+ridge*(1-t*t);
  const depth=rise*(length+lift)-(1-rise)*2.65;
  p.setLength(p.length()+depth);
  p.y+=110;p.z-=9;
  if(cap){
   // Fade the hair under the back panels and leave room for the peak.
   const hide=smoothstep(p.y-13*c,126,150);
   p.x*=1-.15*hide;
   p.z=(p.z+9)*(1-.16*hide)-9;
   p.y-=hide*2.7;
  }else{
   p.x-=8*sweep*top*top;
  }
  finish(.78+.12*(1-roots),t,-3);
  return Math.max(.39,(.91+.079*ridge+.13*t)*(.8+.2*roots));
 }
 loft(hair,lines.map(t=>[t,1,1]),cap?44:bound?48:52,(p,a,k)=>[hair,lock(p,a,lines[k])]);
 if(!cap&&!bound){
  // Lay tapered strips along the comb direction. A strand at the part
  // sweeps farther than those near the ear. Short cuts stay close to
  // the scalp. Gathered styles instead follow the tie in the shader.
  const p=new Vector3();
  for(let n=0;n<(crop?33:50);n++){
   const fringe=n<33;
   const start=fringe?.056*(n-16)+.019*sin(n*6.9+seed):1.24*sin(n*2.39996+seed);
   const front=smoothstep(cos(start),.18,.88);
   const jitter=sin(21.33*n+seed);
   const width=fringe?.046+.024*jitter:.015+.012*jitter;
   const span=fringe?.52+.1*sin(n*7.4):.33+.108*(1+sin(n*1.18));
   const low=fringe?.055+.025*jitter:.023+.16*(1+cos(n*1.37));
   const comb=sweep*(1.12+.31*jitter);
   for(let j=0;j<=5;j++){
    const u=j/5,t=low+span*u,curve=sin(PI*u);
    const a=start-comb*(1.36*t-.6*t*t)+.079*sin(7*t+start+seed);
    const lift=(crop?1.24:2.33+.51*jitter)*curve-2.42;
    const k=count();
    for(const sign of [-1,1]){
     const angle=a+width*(.16+.88*curve)*sign;
     const shade=lock(p,angle,t,lift);
     if(fringe){
      const hanging=(crop?.14:.94+1.53*Math.abs(sweep))*(1-u)**2*front;
      p.y-=hanging*(.86+.39*jitter);
      p.x+=hanging*(.74*sweep+.13*jitter);
      p.z+=front*(crop?1.45:3.24)*(1-smoothstep(u,0,.41));
     }
     // Fractional texture coordinates use the roughness and spare
     // metalness fields of these strips. Keep nail data untouched.
     finish(.59+.18*u,4+2*n+.5+.5*sign,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1.01+.13*sin(7.5*n)+.1*sign));
    }
    if(!j)continue;
    triangles.push(k-2,k-1,k,k,k-1,k+1);
    if(!photo)reduced.push(k-2,k-1,k,k,k-1,k+1);
   }
  }
 }
 finish();
}

// The strand axis turns with the head. Project growth towards the
// crown, the elastic, or the end of the tail onto the local tangent plane.
export const strandAxis=`
 vStrandAxis=vec3(0.);
 if(finish.z== -3.){
  vec3 axis=vec3(-.19*combStyle.y,1.,-.31);
  if(abs(combStyle.z)<.25)axis=vec3(0.,combStyle.z>.05?.46:.098,-1.);
  if(finish.y==2.)axis=vec3(.11*sin(position.y*30.),1.,.04);
  if(finish.y==3.)axis=vec3(position.y-.166,-position.x,.013);
  vec3 fibre=axis-scalpNormal*dot(axis,scalpNormal);
  vStrandAxis=mat3(modelViewMatrix)*mat3(skinMatrix)*fibre;
 }
`;

export const strandReflection=`
 if(abs(surface+3.)<.5){
  vec3 view=normalize(vViewPosition);
  vec3 ceiling=mat3(viewMatrix)*vec3(-.31,.89,.34);
  vec3 halfway=view+ceiling;
  float span=length(vStrandAxis);
  float ca=dot(halfway,vStrandAxis)/max(.002,span*length(halfway));
  float shine=exp(-19.*ca*ca)*smoothstep(.0,.41,span);
  float light=clamp(.19+.81*dot(normal,ceiling),0.,1.);
  outgoingLight+=shine*light*(vec3(.009)+.115*sqrt(max(vec3(0.),diffuseColor.rgb)));
 }
`;

export const hairMaterial=`
 uniform vec4 combStyle;
 varying vec3 vStrandAxis;
 uniform highp sampler2D strandTile;

 // A polar field in head space. A fixed axis keeps the comb direction
 // independent of how the triangles rise over the ear. Integer wraps
 // around this axis keep the texture continuous across the back seam.
 vec2 combField(vec3 p,float t,out float repeatCount,out float spread){
  vec3 q=normalize(vec3(p.x/(86.*combStyle.x),(p.y-110.)/95.,(p.z+9.)/114.));
  float seed=combStyle.w,sweep=combStyle.y;
  vec2 section=vec2(q.x+.19*sweep*q.y,q.z+.31*q.y);
  float along=q.y-.22*q.z;
  float curve=sweep*(.53*along-.15);
  repeatCount=6.;
  if(abs(combStyle.z)<.25){
   // The axis passes through the elastic for the tail and through
   // the base of the twist for the bun.
   float slope=combStyle.z>.05?.46:.098;
   section=vec2(p.x,p.y-106.+slope*(p.z+9.))/88.;
   along=-q.z;
   curve=.063*along;
  }
  if(t>1.5&&t<3.5){
   float offset=mix(133.,118.,smoothstep(6.,91.,p.y));
   section=vec2(p.x-5.*cos(p.y*.03),p.z+offset)/29.;
   along=p.y*.011;
   curve=.15*sin(p.y*.04);
   repeatCount=2.;
   if(t>2.5){
    section=vec2(p.y-166.,p.x)/35.;
    curve=.021*(p.z+110.)+.48*length(section);
    along=-p.z*.019;
    repeatCount=3.;
   }
  }
  spread=length(section);
  float a=atan(section.x,section.y+.00001)+curve;
  float flow=a+.025*sin(4.*a+1.6*along+seed)+.009*sin(11.*a+2.3*along);
  return vec2(flow,along);
 }
 vec2 combTexture(vec2 flow,float repeatCount,float spread,float px){
  float lod=log2(max(.01,px)*5.1/max(.12,spread));
  vec2 uv=vec2(flow.x*repeatCount*.159154943,flow.y*.78)+vec2(.121,.07)*combStyle.w;
  return textureLod(strandTile,uv,clamp(lod,0.,6.)).rg-.5;
 }
 float hairEdge(float a,float c,float s){
  return 60.+55.*smoothstep(-.75,-.12,c)+47.*smoothstep(.27,.76,c)
    -26.*spot(vec2((c-.28)/.161,0.))-combStyle.z*smoothstep(.05,.84,c)*spot(vec2((s+.2*combStyle.y)/.69,0.))
    +1.6*sin(5.*a+combStyle.w)+1.17*sin(11.*a)+.85*sin(23.*a+2.*combStyle.w);
 }
 vec3 hairBase(vec3 skin,vec3 p,float fine,vec2 threads){
  vec2 section=vec2(p.x/(86.*combStyle.x),(p.z+9.)/114.);
  float a=atan(section.x,section.y+.00001),s=sin(a),c=cos(a);
  float d=p.y-hairEdge(a,c,s);
  float side=smoothstep(0.,.26,c)*(1.-smoothstep(.33,.56,c));
  float sweep=combStyle.y*(.74+.28*sin(7.*a))-.46*sign(s)*(1.-smoothstep(.05,.84,c));
  // Angle has a constant scale over the ears. Blend the two charts
  // near the nape where the polar coordinate jumps by a full turn.
  float fade=smoothstep(-1.,-.92,c);
  float sweepY=.31*sin(a*22.+p.y*.16)+sweep*(p.y-113.)*smoothstep(-.9,-.2,c);
  float wisp=mix(threads.r,grain(vec2(176.*a+sweepY,p.y*.196)),fade);
  float fringe=mix(threads.g,grain(vec2(56.*a+.05*p.y,p.y*.064)),fade);
  float loose=step(.25,abs(combStyle.z));
  float fibres=fine*(mix(.16,.65,loose)*wisp+threads.g)+mix(.27,.6,loose)*fringe;
  float ear=smoothstep(-.3,-.13,c)*(1.-smoothstep(.04,.22,c))*
    smoothstep(67.,83.,abs(p.x))*(1.-smoothstep(102.,121.,p.y));
  float low=1.-smoothstep(.19,.81,c);
  float veil=smoothstep(-4.-7.*side-3.*low,8.+6.*low,d+fibres*(8.+low*4.))*(1.-ear);
  float buzz=step(combStyle.z,-.5);
  veil*=1.-(.2+.26*buzz)*low*(1.-smoothstep(0.,29.,d));
  skin*=1.-.24*smoothstep(-11.,8.,d)*(1.-ear);
  return mix(skin,hairTint*max(.29,.83+.64*fibres+.46*threads.r),veil);
 }
 vec3 roots(vec3 col,vec3 p,float px,float fine){
  if(p.y<48.||p.y<117.&&p.z>54.)return col;
  float repeats,spread;
  vec2 flow=combField(p,0.,repeats,spread);
  return hairBase(col,p,fine,combTexture(flow,repeats,spread,px));
 }
 vec3 locks(vec3 col,vec3 p,float t,float px){
  if(px>4.7)return col;
  float fade=1.-smoothstep(1.45,4.7,px),fine=1.-smoothstep(.48,1.42,px);
  float repeats,spread;
  vec2 flow=combField(p,t,repeats,spread);
  vec2 strand=combTexture(flow,repeats,spread,px);
  float a=flow.x,h=flow.y;
  float crop=step(combStyle.z,-.5);
  float nearPole=smoothstep(.0,.32,spread);
  float group=sin(13.*a+combStyle.w)+.66*cos(19.*a+.9*h);
  float ribbon=grain(vec2(sin(a)*33.+cos(a)*21.,cos(a)*36.+h*1.1));
  float light=(.073*group+.49*ribbon)*nearPole*fade;
  float shortSide=crop*(1.-smoothstep(120.,188.,p.y));
  col*=max(.25,1.+light+1.58*strand.r+.56*strand.g);
  if(t>1.5&&t<3.5)return col;
  if(t>3.5){
   float u=mod(t-4.,2.),v=(vFinish.x-.59)/.18;
   float strip=floor((t-4.)*.5);
   float thread=u+.042*sin(6.*v+strip);
   float lock=grain(vec2(thread*16.+strip*23.,v*2.4));
   col*=1.+(.52*lock+.06-.13*abs(2.*u-1.))*fade;
   t=mix(.05,.6,v);
  }
  float stubble=grain(vec2(cos(a)*123.+p.y*1.7,sin(a)*123.-p.y*1.1));
  col=mix(col,hairTint*(1.08+stubble*fine+.67*strand.r)+scalp*.047,shortSide*.46);
  float low=1.-smoothstep(18.,84.,p.z);
  float boundary=.25+.138*low;
  if(t<boundary+.1){
   float root=1.-smoothstep(.07,boundary,t+.094*strand.g+.056*ribbon*fade);
   col=mix(col,hairBase(scalp*.84,p,fine,strand),root);
  }
  return col;
 }
`;
