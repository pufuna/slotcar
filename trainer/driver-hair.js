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
 const sidePart=cut==='swept';
 const cap=cut==='cap',bound=cut==='bun'||cut==='tied',crop=cut==='crop';
 const height=({cap:0,tied:7,bun:9,swept:20,crop:4,short:11})[cut];
 const lines=cap?[0,.055,.115,.187,.245,.31,.64,1]:
  [0,.064,.13,.194,.269,.344,.419,.494,.569,.644,.719,.794,.869,.944,1];
 function lock(p,a,t,lift=0){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  const brim=60+55*smoothstep(c,-.75,-.12)+47*smoothstep(c,.27,.76)
   -26*hump((c-.28)/.161)-fringe*front*hump((s+.2*sweep)/.69);
  // The clipped band above the ears is shaded directly on the skull.
  // Keep the edge of the raised shell under the denser hair above it.
  const cropped=crop?23*(1-smoothstep(c,.22,.85)):0;
  const edge=brim+cropped+1.6*sin(5*a+seed)+1.17*sin(11*a)+.85*sin(23*a+2*seed);
  // Sample the neutral head in radial coordinates. Start inside the
  // skin and grow beyond it before laying in longer locks on the crown.
  const phi=acos(clamp((edge-110)/95,-.97,.97))*(1-t);
  const roots=smoothstep(t,0,.24);
  const flow=a+sweep*(1.4*t-.6*t*t)+.06*sin(4*a+5*t+seed);
  const part=front*hump((s-.48*sweep+.34*t*sweep)/.098);
  // Lift only the long side. On the other side of the part the
  // short locks follow the temple instead of swelling over the brow.
  const quiff=sidePart?front*(1-smoothstep(s*sweep,.064,.49)):0;
  const wave=bound?.46*cos(8*a+4*t):sin(13*flow)+.67*sin(19*flow+seed)+.72*cos(6*a+t)+.34*cos(23*flow);
  const loose=sidePart?sin(15*a-8*t+seed)+.39*cos(31*a-13*t):0;
  const ridge=(wave*(crop?.47:.82)+quiff*1.06*loose-part*7.9*Math.abs(sweep))*(.4+.6*roots);
  scalpPoint(p,i,a,Math.max(phi,.006),width);
  const rise=smoothstep(t,0,.166);
  const side=cap?3.2:crop?3.58:bound?5.12:5.56;
  const top=smoothstep(1-phi/1.53,.1,1);
  const crest=front*Math.abs(sweep)*(sidePart?2.45:5)*sin(t*PI)+8.86*quiff*hump((t-.36)/.235);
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
   p.x-=sweep*(9*top*top+quiff*5.2*sin(PI*t));
  }
  finish(.78+.12*(1-roots),t,-3);
  return Math.max(.39,(.91+.105*ridge+.13*t)*(.8+.2*roots));
 }
 loft(hair,lines.map(t=>[t,1,1]),cap?44:bound?48:52,(p,a,k)=>[hair,lock(p,a,lines[k])]);
 if(!cap&&!bound){
  // The tapered ends rest on the forehead. Start in the root of
  // a neighbouring lock, lift the middle, bury the opposite end.
  const p=new Vector3();
  const bangs=crop?0:72;
  for(let n=0;n<bangs;n++){
   const bang=n<37,jitter=sin(21.33*n+seed);
   const start=bang?.052*(n-18)+.017*jitter:1.55*sin(n*2.39996+seed);
   const front=smoothstep(cos(start),.18,.88);
   const width=bang?.034+.022*sin(7.5*n+.12):.011+.008*jitter;
   const span=bang?.43+.086*sin(n*7.4):.29+.12*(1+sin(n*1.18));
   const low=bang?.046+.034*jitter:.015+.18*(1+cos(n*1.37));
   const otherSide=sidePart&&start*sweep>.47;
   const comb=sidePart?(otherSide?.43:-.62)*Math.sign(sweep):sweep;
   for(let j=0;j<=5;j++){
    const u=j/5,t=low+span*u,curve=sin(PI*u);
    const a=start-comb*(1.37*t-.69*t*t)+.06*sin(7*t+start+seed)+.046*curve*jitter;
    const k=count();
    for(const sign of [-1,1]){
     const angle=a+width*(.049+.93*curve)*sign;
     const lift=(1.21+.53*jitter)*curve-4.1*u**4-.96;
     const shade=lock(p,angle,t,lift);
     const length=bang?(1.54+2.05*Math.abs(comb))*(1-u)**2*front*(.76+.53*jitter):0;
     const tail=length*(1+.37*jitter);
     p.y-=tail*.81;p.x+=tail*(1.29*comb+.28*jitter);
     // Keep the tip outside the skull even where the forehead slopes.
     p.z+=front*(1.06+.072*tail)*(1-smoothstep(u,0,.53));
     finish(.59+.18*u,4+2*n+.5+.5*sign,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1+.13*sin(7.5*n)+.066*sign));
    }
    if(!j)continue;
    triangles.push(k-2,k-1,k,k,k-1,k+1);
    if(!photo)reduced.push(k-2,k-1,k,k,k-1,k+1);
   }
  }
  // Taper both ends into the hair. The longer styles carry these
  // locks behind the ears. A clipper cut has only short tufts on top.
  for(let n=0;n<36;n++){
   const k=count(),sign=n%2?-1:1;
   const rand=sin(n*3.812+seed),wave=cos(n*1.479+seed);
   const phi=crop?n*2.39996+seed:sign*(1.99+1.14*(Math.floor(n/2)+.5+.32*rand)/18);
   const low=crop?.55+.156*wave:.060+.058*(1+wave);
   const length=crop?.059+.015*rand:.21+.058*rand;
   for(let j=0;j<=4;j++){
    const u=j/4,t=low+length*u,h=sin(PI*u);
    const bend=crop?.058*u*rand:.046*rand*h+sign*.109*u-.083*sweep*u;
    for(const dir of [-1,1]){
     const a=phi+bend+(.003+.007*h+.003*wave*h)*dir;
     const lift=(crop?.37:1.31)*(.81+.24*wave)*h-3.1*(1-h)**2;
     const shade=lock(p,a,t,lift);
     finish(.59+.18*u,4+2*(n+bangs)+.5+.5*dir,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1+.14*rand+.081*dir));
    }
    if(!j)continue;
    const b=k+2*j;
    triangles.push(b-2,b-1,b,b,b-1,b+1);
    if(!photo)reduced.push(b-2,b-1,b,b,b-1,b+1);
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
  vec3 axis=vec3(-.66*combStyle.y,1.,-.31);
  if(abs(combStyle.y)>.9){
   float side=sign(combStyle.y);
   float split=position.x*side-.31*position.z+.36*(position.y-.193);
   axis.x=mix(axis.x,side*mix(.97,-.71,smoothstep(-.012,.011,split)),smoothstep(-.025,.045,position.z));
  }
  if(abs(combStyle.z)<.25)axis=vec3(0.,combStyle.z>.05?.46:.098,-1.);
  if(finish.y==2.)axis=vec3(-.287*cos(max(0.,.093-position.y)*41.),1.,.15);
  if(finish.y==3.){
   float v=dot(position.yz-vec2(.166,-.111),vec2(.888,.46));
   axis=vec3(v,-.888*position.x,-.46*position.x);
  }
  vec3 fibre=axis-scalpNormal*dot(axis,scalpNormal);
  vStrandAxis=mat3(modelViewMatrix)*mat3(skinMatrix)*fibre;
 }
`;

export const hairMaterial=`
 uniform vec4 combStyle;
 varying vec3 vStrandAxis;
 uniform highp sampler2D strandTile;
 float scalpMask=0.;

 // Distance across the part, measured in the plane of the sloping
 // forehead. Keep the two flows separate even under a grazing view.
 float partLine(vec3 p){
  return p.x*sign(combStyle.y)/combStyle.x-.31*p.z+.36*(p.y-193.);
 }
 // A polar field in head space. A fixed axis keeps the comb direction
 // independent of how the triangles rise over the ear. Integer wraps
 // around this axis keep the texture continuous across the back seam.
 vec2 combField(vec3 p,float t,out float repeatCount,out float spread){
  vec3 q=normalize(vec3(p.x/(86.*combStyle.x),(p.y-110.)/95.,(p.z+9.)/114.));
  float seed=combStyle.w,sweep=combStyle.y;
  vec2 section=vec2(q.x+.19*sweep*q.y,q.z+.31*q.y);
  float along=q.y-.22*q.z;
  float curve=sweep*(.68*along-.15);
  repeatCount=6.;
  if(abs(sweep)>.9){
   float r=partLine(p);
   float crown=smoothstep(-.87,.59,q.z);
   float heading=mix(-.83,.72,smoothstep(-4.,5.,r));
   curve=mix(curve,sweep*heading*(along-.48)+.044*sin(6.6*along+seed),crown);
  }
  if(abs(combStyle.z)<.25){
   // The axis passes through the elastic for the tail and through
   // the base of the twist for the bun.
   float slope=combStyle.z>.05?.46:.098;
   section=vec2(p.x,p.y-106.+slope*(p.z+9.))/88.;
   along=-q.z;
   curve=.063*along;
  }
  if(t>1.5&&t<3.5){
   float below=max(0.,93.-p.y);
   vec2 offset=vec2(7.*sin(below*.041)-3.,-124.-.16*below+.48*max(0.,p.y-100.));
   section=(p.xz-offset)/25.;
   along=p.y*.011;
   curve=.14*sin(p.y*.039);
   repeatCount=2.;
   if(t>2.5){
    vec2 d=p.yz-vec2(166.,-111.);
    float height=dot(d,vec2(.46,-.888));
    section=vec2(p.x-.11*height,dot(d,vec2(.888,.46)))/38.;
    along=atan(height,length(section)*38.)*.7;
    curve=-.91*along-.58*(1.-length(section));
    repeatCount=3.;
   }
  }
  spread=length(section);
  float a=atan(section.x,section.y+.00001)+curve;
  float flow=a+.025*sin(4.*a+1.6*along+seed)+.009*sin(11.*a+2.3*along);
  return vec2(flow,along);
 }
 vec2 combTexture(vec2 flow,float repeatCount,float spread,float px){
  vec2 uv=vec2(flow.x*repeatCount*.159154943,flow.y*.78)+vec2(.121,.07)*combStyle.w;
  // Fine fibres bunch together where their directions meet. Include
  // the projected strand spacing in the mip choice near the part.
  vec2 footprint=fwidth(uv)*vec2(512.,256.);
  float lod=log2(max(max(.01,px)*5.1/max(.12,spread),.8*max(footprint.x,footprint.y)));
  return textureLod(strandTile,uv,clamp(lod,0.,6.)).rg-.5;
 }
 float hairEdge(float a,float c,float s){
  return 60.+55.*smoothstep(-.75,-.12,c)+47.*smoothstep(.27,.76,c)
    -26.*spot(vec2((c-.28)/.161,0.))-combStyle.z*smoothstep(.05,.84,c)*spot(vec2((s+.2*combStyle.y)/.69,0.))
    +1.6*sin(5.*a+combStyle.w)+1.17*sin(11.*a)+.85*sin(23.*a+2.*combStyle.w);
 }
 vec3 hairBase(vec3 skin,vec3 p,float fine,vec2 threads){
  // Measure distance to the edge in the same angular coordinates as
  // the mesh. The depth of each forehead need not equal the template.
  vec3 q=normalize(vec3(p.x/(86.*combStyle.x),(p.y-110.)/95.,(p.z+9.)/114.));
  float a=atan(q.x,q.z+.00001),s=sin(a),c=cos(a);
  float d=mix(p.y,110.+95.*q.y,.91)-hairEdge(a,c,s);
  float side=smoothstep(0.,.26,c)*(1.-smoothstep(.33,.56,c));
  float fade=smoothstep(-1.,-.92,c);
  float low=1.-smoothstep(.22,.82,c);
  float loose=step(.25,abs(combStyle.z)),buzz=step(combStyle.z,-.5);
  float sweep=combStyle.y*(.8+.28*sin(7.*a))-.46*sign(s)*(1.-smoothstep(.05,.84,c));
  float anchor=133.;
  if(abs(combStyle.y)>.9){
   float lay=mix(-.64,.58,smoothstep(-11.,9.,partLine(p)));
   anchor+=20.*smoothstep(.22,.74,c);
   sweep=mix(sweep,combStyle.y*lay,smoothstep(.22,.74,c));
  }
  float slope=mix(-sign(s)*(.52+.94*side),sweep,loose);
  float drift=.91*sin(a*22.+p.y*.09)+slope*(p.y-anchor)*smoothstep(-.9,-.2,c);
  drift+=.73*sin(68.*a+.14*p.y+combStyle.w);
  float across=158.*a+drift;
  float wisp=mix(threads.r,grain(vec2(across,p.y*.14)),fade*(1.-smoothstep(.65,1.68,fwidth(across))));
  float fringe=mix(threads.g,grain(vec2(42.*a+.16*drift,p.y*.052)),fade);
  float micro=mix(wisp,threads.g,.87*(1.-loose));
  float fibres=fine*(.68*micro+.53*threads.g)+.58*fringe;
  float ear=smoothstep(-.3,-.13,c)*(1.-smoothstep(.04,.22,c))*
    smoothstep(67.,83.,abs(p.x))*(1.-smoothstep(102.,121.,p.y));
  float edge=d+fibres*(8.+low*4.)-2.*side;
  edge+=loose*fade*(1.71*sin(34.*a+.072*p.y+combStyle.w)+.78*sin(61.*a+.056*p.y));
  float veil=smoothstep(-5.-6.*side-4.*low,9.+5.*low,edge)*(1.-ear);
  float down=smoothstep(-6.-3.*low,2.,edge)*(1.-ear)*fine;
  veil=mix(veil,1.,.26*down*smoothstep(.02,.46,micro));
  veil*=1.-(.2+.29*buzz)*low*(1.-smoothstep(0.,28.,d));
  // Trace the short hairs downward in millimetres. Put the angular
  // seam on the forehead where this layer has already faded to zero.
  if(low>0.&&d<44.){
   float path=-87.*atan(q.x,-q.z+.00001);
   float bend=.15*sin(path*.38+combStyle.w)+.09*s;
   float strip=path+.036*d+bend*d*.33+.11*sin(.29*d+combStyle.w);
   float field=grain(vec2(path*.25,.052*p.y));
   float cluster=grain(vec2(strip*.73,.032*p.y));
   float roots=grain(vec2(strip*1.63,.081*p.y));
   float soft=d+2.6*field+2.3*cluster+fine*(4.4*roots+3.8*threads.g);
   float fall=smoothstep(-11.,18.+8.*buzz,soft);
   float tips=smoothstep(-10.,6.,soft)*fine*smoothstep(.08,.51,roots+.4*cluster);
   float gradual=mix(fall,1.,.22*tips)*(1.-ear);
   float strength=low*(1.-smoothstep(20.,44.,d));
   veil=mix(veil,gradual,strength*(.65+.21*buzz));
  }
  vec3 colour=hairTint*max(.31,.82+.48*fibres+.46*threads.r);
  if(buzz>.5){
   // A clipper taper leaves the scalp visible between cut ends.
   // Use circumferential distance, avoiding lines when the temple
   // faces the viewer. Crossfade between two charts at their seams.
   float dots=mix(grain(vec2(132.*atan(q.x,-q.z+.00001),1.71*p.y)),
                  grain(vec2(132.*a,1.71*p.y)),smoothstep(-.23,.33,c));
   float frontCut=smoothstep(-6.,10.,d+2.7*fringe+fine*(6.1*dots+2.7*threads.r));
   float fadeCut=smoothstep(-2.,46.,d+fine*(10.*dots+2.2*threads.r));
   float density=mix(frontCut,fadeCut,.82*low);
   veil=density*(1.-ear);
   colour=mix(colour,hairTint*(.89+.83*dots*fine+.41*threads.r)
     +scalp*(.059+.062*dots*fine),.87);
  }
  skin*=1.-(.2-.11*buzz)*smoothstep(-12.,9.,d)*(1.-ear);
  scalpMask=smoothstep(-3.,12.,d)*(1.-ear);
  skin=mix(skin,scalp*(.84+.16*buzz)*(1.-(.2-.11*buzz)*smoothstep(-12.,9.,d)),scalpMask);
  return mix(skin,colour,veil);
 }
 vec3 roots(vec3 col,vec3 p,float px,float fine){
  if(p.y<36.||p.y<117.&&p.z>54.)return col;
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
  float clump=grain(vec2(82.*a+1.46*sin(2.2*h+9.*a),h*2.35));
  clump*=smoothstep(-1.,-.92,cos(a));
  float light=(.096*group+.46*ribbon+.31*clump*fine)*nearPole*fade;
  // Stagger the short ends in the direction of growth. Keep the root
  // value continuous across the wrap and fade out before minification.
  float wavy=grain(vec2(148.*a+1.3*sin(7.*a+4.*h),5.*h));
  float wrap=smoothstep(-1.,-.92,cos(a));
  light+=.45*wavy*fine*nearPole*wrap*(1.-smoothstep(.004,.012,fwidth(a)));
  float shortSide=crop*(1.-smoothstep(148.,195.,p.y));
  col*=max(.25,1.+light+1.58*strand.r+.56*strand.g);
  if(t>1.5&&t<3.5)return col;
  if(abs(combStyle.z)<.25){
   float knots=smoothstep(94.,125.,-p.z);
   col*=1.-.36*knots*spot(vec2(p.x*.024,(p.y-mix(117.,158.,step(.05,combStyle.z)))*.023));
  }
  if(t>3.5){
   float u=mod(t-4.,2.),v=(vFinish.x-.59)/.18;
   float strip=floor((t-4.)*.5);
   float thread=u+.042*sin(6.*v+strip);
   float lock=grain(vec2(thread*16.+strip*23.,v*2.4));
   col*=1.+(.37*lock+.04-.10*abs(2.*u-1.))*fade;
   t=mix(.05,.6,v);
  }
  if(abs(combStyle.y)>.9){
   float part=partLine(p)+.44*sin(p.y*.38)+.27*sin(p.z*.84)+.6*strand.g;
   float brow=smoothstep(.08,.26,t)*smoothstep(9.,44.,p.z)*fade;
   float shade=1.-smoothstep(.85,5.5,abs(part));
   col*=1.-.31*shade*brow;
   float narrow=.39+.56*grain(vec2(p.y*.51,p.z*.31));
   float scalpLine=1.-smoothstep(.0,.41+narrow+.32*px,abs(part));
   col=mix(col,scalp*.26,scalpLine*brow*fine*narrow*.66);
  }
  float stubble=grain(vec2(cos(a)*123.+p.y*1.7,sin(a)*123.-p.y*1.1));
  vec3 clipped=hairTint*(.89+stubble*fine+.41*strand.r)+scalp*(.06+.066*stubble*fine);
  col=mix(col,clipped,crop*(.51+.35*shortSide));
  float low=1.-smoothstep(18.,84.,p.z);
  float boundary=.27+.14*low+.16*crop*low;
  if(t<boundary+.1){
   float root=1.-smoothstep(.073+.029*crop,boundary,t+.074*strand.g+.051*ribbon*fade);
   col=mix(col,hairBase(scalp*(.84+.16*crop),p,fine,strand),root);
  }
  return col;
 }
`;
