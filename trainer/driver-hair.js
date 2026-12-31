import {MathUtils,Vector3,Vector4} from 'three';
const {sin,cos,acos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);

// The same coordinates describe the tapered hairline on the skin and the
// growing direction of the locks in the mesh. Lengths are in millimetres.
export function haircut(cut,i){
 const direction=cos(i*1.7+.34)>0?1:-1;
 const sweep={cap:0,bun:0,tied:0,swept:1.04,crop:.12,short:.42}[cut];
 const fringe={cap:3,bun:0,tied:0,swept:10,crop:-4,short:4}[cut];
 return new Vector4(.996+.033*sin(i*1.82),sweep*direction,fringe,i*1.93);
}

export function crown({loft,finish,count,vertex,triangles,reduced},i,cut,hair,photo){
 const {x:width,y:sweep,z:fringe,w:seed}=haircut(cut,i);
 const cap=cut==='cap',bound=cut==='bun'||cut==='tied',crop=cut==='crop';
 const height=({cap:0,tied:7,bun:9,swept:20,crop:4,short:11})[cut];
 const lines=cap?[0,.05,.12,.27,.54,.79,1]:[0,.051,.113,.19,.298,.42,.559,.7,.84,.943,1];
 function lock(p,a,t,lift=0){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  const brim=60+55*smoothstep(c,-.75,-.12)+47*smoothstep(c,.27,.76)
   -26*hump((c-.28)/.161)-fringe*front*hump((s+.2*sweep)/.69);
  const edge=brim+1.6*sin(5*a+seed)+1.17*sin(11*a)+.85*sin(23*a+2*seed);
  const phi=acos(clamp((edge-110)/(95+height),-.97,.97))*(1-t);
  const flow=a+sweep*(1.4*t-.6*t*t)+.06*sin(4*a+5*t+seed);
  const part=front*hump((s-.55*sweep+.31*t*sweep)/.083);
  const wave=bound?.48*cos(8*a+4*t):sin(13*flow)+.67*sin(19*flow+seed)+.72*cos(6*a+t)+.6*cos(29*flow);
  const roots=smoothstep(t,0,.25);
  const ridge=(wave*(crop?.53:1.03)-part*6.4*Math.abs(sweep))*(.48+.52*roots);
  // Hair starts below the scalp. Gradually increase volume over the
  // forehead and keep the short hairs next to the ear close to the skin.
  const taper=cap?1-.145*smoothstep(edge+(227-edge)*t,89,137):1;
  const fullness=cap?.972+.048*front:
   .892+(crop?0:bound?.041:.053)+front*(crop?.024:.036);
  const side=hump((c-.12)/.41);
  const thickness=fullness-(.172+.031*side)*(1-smoothstep(t,-.042,.26));
  const r=Math.max(.009,sin(phi))*thickness*taper;
  const volume=lift+ridge*(1-t*t)+front*Math.abs(sweep)*6*sin(t*PI);
  p.set((86*width+volume)*s*r-11*sweep*t*t,
   110+(95+height+volume)*cos(phi),
   -9+(114+volume)*r*c);
  if(!cap){
   // Measure the first few rings from the scalp, not from the high
   // crown of the hairstyle. Taper the section beneath the longer locks.
   const angle=acos(clamp((edge-110)/95,-.97,.97))*(1-t);
   const level=110+95*cos(angle);
   const scalp=.856+.031*hump((c-.70)/.237)-.026*hump((c-.37)/.18)
     -.055*hump((c+.67)/.34)*(1-smoothstep(level,73,137));
   const shell=scalp*sin(angle);
   const growth=smoothstep(level-edge,1,front*14+22);
   const reach=(crop?2.45:4.7)+front*(bound?1.9:crop?.91:3.61);
   const depth=growth*(reach+.53*volume)+2.57*(growth-1.);
   const blend=1-smoothstep(t,.07,.58);
   p.x+=blend*((86*width*shell+depth*sin(angle))*s-p.x);
   p.y+=blend*(level+depth*cos(angle)-p.y);
   p.z+=blend*((114*shell+depth*sin(angle))*c-9-p.z);
  }
  finish(.66+.18*(1-roots),t,-3);
  return (.89+.115*ridge+.18*t)*(.71+.29*roots);
 }
 loft(hair,lines.map(t=>[t,1,1]),cap?36:56,(p,a,k)=>[hair,lock(p,a,lines[k])]);
 if(!cap&&!bound){
  // Lay tapered strips along the comb direction. A strand at the part
  // sweeps farther than those near the ear. Short cuts stay close to
  // the scalp. Gathered styles instead follow the tie in the shader.
  const p=new Vector3();
  for(let n=0;n<64;n++){
   const fringe=n<33;
   const start=fringe?.056*(n-16)+.019*sin(n*6.9+seed):n*2.39996+seed;
   const front=smoothstep(cos(start),.18,.88);
   const jitter=sin(21.33*n+seed);
   const width=fringe?.046+.024*jitter:.015+.012*jitter;
   const span=fringe?.52+.1*sin(n*7.4):.33+.108*(1+sin(n*1.18));
   const low=fringe?.055+.025*jitter:.023+.16*(1+cos(n*1.37));
   const comb=sweep*(1.12+.31*jitter);
   for(let j=0;j<=5;j++){
    const u=j/5,t=low+span*u,curve=sin(PI*u);
    const a=start-comb*(1.36*t-.6*t*t)+.079*sin(7*t+start+seed);
    const lift=(crop?1.76:2.86+.73*jitter)*curve-2.22;
    const k=count();
    for(const sign of [-1,1]){
     const angle=a+width*(.16+.88*curve)*sign;
     const shade=lock(p,angle,t,lift);
     if(fringe){
      const hanging=(crop?.43:1.55+2.01*Math.abs(sweep))*(1-u)**2*front;
      p.y-=hanging*(.86+.39*jitter);
      p.x+=hanging*(.74*sweep+.13*jitter);
      p.z+=front*(crop?2.32:5.2)*(1-smoothstep(u,0,.41));
     }
     // Fractional texture coordinates use the roughness and spare
     // metalness fields of these strips. Keep nail data untouched.
     finish(.59+.18*u,4+2*n+.5+.5*sign,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1.04+.23*sin(7.5*n)+.21*sign));
    }
    if(!j)continue;
    triangles.push(k-2,k-1,k,k,k-1,k+1);
    if(!photo)reduced.push(k-2,k-1,k,k,k-1,k+1);
   }
  }
 }
 finish();
}

export const hairMaterial=`
 uniform vec4 combStyle;
 vec3 roots(vec3 col,vec3 p,float fine){
  vec2 section=vec2(p.x/(86.*combStyle.x),(p.z+9.)/114.);
  float a=atan(section.x,section.y+.00001),s=sin(a),c=cos(a);
  float front=smoothstep(.05,.84,c);
  float edge=60.+55.*smoothstep(-.75,-.12,c)+47.*smoothstep(.27,.76,c)
    -26.*spot(vec2((c-.28)/.161,0.))-combStyle.z*front*spot(vec2((s+.2*combStyle.y)/.69,0.));
  float d=p.y-edge-1.6*sin(5.*a+combStyle.w)-1.17*sin(11.*a);
  float side=smoothstep(0.,.26,c)*(1.-smoothstep(.33,.56,c));
  float sweep=combStyle.y*(.74+.28*sin(7.*a))-.46*sign(a)*(1.-front);
  float wisp=grain(vec2(182.*a+sweep*(p.y-136.)+.33*sin(a*22.+p.y*.16),p.y*.196));
  float fringe=grain(vec2(54.*a+.05*p.y,p.y*.064));
  float fibres=fine*wisp+.53*fringe;
  float ear=smoothstep(-.3,-.13,c)*(1.-smoothstep(.04,.22,c))*
    smoothstep(67.,83.,abs(p.x))*(1.-smoothstep(102.,121.,p.y));
  float low=1.-smoothstep(.19,.81,c);
  float veil=smoothstep(-5.-8.*side+2.*front,7.+7.*low,d+fibres*(7.+low*4.))*(1.-ear);
  float buzz=step(combStyle.z,-.5);
  veil*=1.-(.26+.22*buzz)*low*(1.-smoothstep(0.,29.,d));
  col*=1.-.24*smoothstep(-11.,8.,d)*(1.-ear);
  return mix(col,hairTint*(.82+fibres*1.04),veil);
 }
 vec3 locks(vec3 col,vec3 p,float t,float px){
  if(px>4.7)return col;
  float fade=1.-smoothstep(1.45,4.7,px),fine=1.-smoothstep(.48,1.42,px);
  float a=atan(p.x/(86.*combStyle.x),(p.z+9.)/114.+.00001);
  float spread=max(.15,length(p.xz+vec2(0.,9.))/93.);
  float h=p.y*.04,seed=combStyle.w;
  float sideCut=1.-smoothstep(.27,.85,cos(a));
  float rootEnd=.22+.164*sideCut;
  if(t>3.5){
   float crossHair=mod(t-4.,2.);
   float along=(vFinish.x-.59)/.18;
   float strip=floor((t-4.)*.5);
   float thread=crossHair+.077*sin(6.*along+strip);
   float tuft=grain(vec2(thread*12.+strip*23.,along*2.4));
   float fibre=grain(vec2(thread*34.+strip*48.,along*3.1));
   float width=abs(2.*crossHair-1.);
   float tip=1.-smoothstep(.0,.36,along+.18*tuft);
   col*=1.+(.67*tuft+.11-.25*width)*fade+.69*fibre*fine;
   col=mix(col,hairTint*(.83+.73*tuft),.6*tip);
   if(p.y<151.)col=mix(col,roots(scalp*.84,p,fine),sideCut*(1.-smoothstep(121.,151.,p.y)));
   return col;
  }
  float bound=1.-step(.25,abs(combStyle.z));
  float crop=step(combStyle.z,-.5);
  // Angle follows the scalp, so the slope of the hairline next to
  // the ear cannot turn the grain sideways.
  float rise=mix(t,smoothstep(104.,223.,p.y),sideCut*.86);
  float flow=a+combStyle.y*(1.55*rise-.7*rise*rise)+.045*sin(4.*a+5.*rise+seed);
  if(bound>.5)flow=atan(p.x,p.y-144.+.147*p.z)+.0018*sin(a*5.+h);
  float shortSide=crop*(1.-smoothstep(127.,183.,p.y));
  if(t>1.5){
   // Gathered hair is combed around its own axis.
   float offset=mix(133.,118.,smoothstep(6.,91.,p.y));
   flow=atan(p.x-5.*cos(p.y*.03),p.z+offset)+.19*sin(h);
   if(t>2.5)flow=atan(p.y-168.,p.x)+.029*p.z+.003*length(vec2(p.y-168.,p.x));
   spread=.44;
  }
  float group=flow+.012*sin(flow*7.+.34*h)+.007*sin(flow*15.+seed);
  float line=grain(vec2(group*164.,h*.91));
  float locks=grain(vec2(group*44.,h*.53));
  float fineFade=fine*smoothstep(.09,.68,spread);
  float strand=grain(vec2(group*267.+line*.37,h*1.98));
  float sheen=sin(13.*flow+seed)+.59*cos(20.*flow+h);
  col*=1.+(.74*locks+.12*sheen)*fade;
  col*=1.+(.86*line+.54*strand)*fineFade;
  // Match the temples to the shorter hair underneath, breaking up the
  // edge with the same direction of growth instead of a hard contour.
  float stubble=grain(vec2(a*169.,p.y*1.83));
  col=mix(col,hairTint*(1.14+stubble*1.19)+scalp*.08,shortSide*.83);
  if(t<rootEnd+.1){
   float root=1.-smoothstep(.07,rootEnd,t+.083*line*fineFade+.048*locks*fade);
   col=mix(col,roots(scalp*.84,p,fine),root);
  }
  return col;
 }
`;
