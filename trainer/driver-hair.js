import {MathUtils,Vector3,Vector4} from 'three';
const {sin,cos,acos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);

// The same coordinates describe the tapered hairline on the skin and the
// growing direction of the locks in the mesh. Lengths are in millimetres.
export function haircut(cut,i){
 const direction=cos(i*1.7+.34)>0?1:-1;
 const sweep={cap:0,bun:0,tied:0,swept:1.04,crop:.12,short:.42}[cut];
 const fringe={cap:3,bun:1,tied:3,swept:18,crop:-1,short:7}[cut];
 return new Vector4(.996+.033*sin(i*1.82),sweep*direction,fringe,i*1.93);
}

export function crown({loft,finish,count,vertex,triangles,reduced},i,cut,hair,photo){
 const {x:width,y:sweep,z:fringe,w:seed}=haircut(cut,i);
 const cap=cut==='cap',bound=cut==='bun'||cut==='tied',crop=cut==='crop';
 const height=({cap:0,tied:11,bun:12,swept:27,crop:6,short:16})[cut];
 const lines=cap?[0,.05,.12,.27,.54,.79,1]:[0,.045,.099,.16,.24,.34,.49,.63,.77,.89,.967,1];
 function lock(p,a,t,lift=0){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  const brim=60+55*smoothstep(c,-.75,-.12)+47*smoothstep(c,.27,.76)
   -23*hump((c-.28)/.16)-fringe*front*hump((s+.2*sweep)/.69);
  const edge=brim+2*sin(5*a+seed)+1.55*sin(11*a)+1.2*sin(23*a+2*seed);
  const phi=acos(clamp((edge-110)/(95+height),-.97,.97))*(1-t);
  const flow=a+sweep*(1.4*t-.6*t*t)+.06*sin(4*a+5*t+seed);
  const part=front*hump((s-.55*sweep+.31*t*sweep)/.083);
  const wave=sin(13*flow)+.67*sin(19*flow+seed)+.72*cos(6*a+t)+.6*cos(29*flow);
  const roots=smoothstep(t,0,.25);
  const ridge=(wave*(crop?.53:1.03)-part*6.4*Math.abs(sweep))*(.48+.52*roots);
  // Hair starts below the scalp. Gradually increase volume over the
  // forehead and keep the short hairs next to the ear close to the skin.
  const taper=cap?1-.145*smoothstep(edge+(227-edge)*t,89,137):1;
  const fullness=.927+(crop?0:bound?.021:.045)+.048*front;
  const side=hump((c-.12)/.41);
  const thickness=fullness-(.172+.031*side)*(1-smoothstep(t,-.042,.26));
  const r=Math.max(.009,sin(phi))*thickness*taper;
  const volume=lift+ridge*(1-t*t)+front*Math.abs(sweep)*6*sin(t*PI);
  p.set((86*width+volume)*s*r-11*sweep*t*t,
   110+(95+height+volume)*cos(phi),
   -9+(114+volume)*r*c);
  finish(.66+.18*(1-roots),t,-3);
  return (.89+.115*ridge+.18*t)*(.71+.29*roots);
 }
 loft(hair,lines.map(t=>[t,1,1]),cap?36:64,(p,a,k)=>[hair,lock(p,a,lines[k])]);
 if(!cap){
  // Separate tapered flyaways follow the comb over the silhouette. Both
  // levels of detail reference the same strips, with no alpha sorting.
  const p=new Vector3();
  for(let n=0;n<36;n++){
   const start=n*2.39996+seed;
   const halfAngle=.009+.012*(1+sin(n*8.34));
   const span=.24+.17*(1+sin(n*1.18));
   const low=.043+.16*(1+cos(n*1.37));
   for(let j=0;j<=5;j++){
    const u=j/5,t=low+span*u,curve=sin(PI*u);
    const a=start-sweep*(1.4*t-.6*t*t)+.07*sin(6*t+start);
    const lift=(crop?2.35:4.7)*curve-1.41;
    const k=count();
    for(const sign of [-1,1]){
     const shade=lock(p,a+halfAngle*(.13+curve)*sign,t,lift);
     vertex(p.x,p.y,p.z,hair,shade*(1.12+.32*sin(7.5*n)+.19*sign));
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
    -23.*spot(vec2((c-.28)/.16,0.))-combStyle.z*front*spot(vec2((s+.2*combStyle.y)/.69,0.));
  float d=p.y-edge-2.*sin(5.*a+combStyle.w)-1.55*sin(11.*a);
  float side=smoothstep(0.,.26,c)*(1.-smoothstep(.33,.56,c));
  float sweep=combStyle.y*(.74+.28*sin(7.*a))-.46*sign(a)*(1.-front);
  float wisp=grain(vec2(161.*a+sweep*d+.36*sin(a*22.+p.y*.16),p.y*.19));
  float fringe=grain(vec2(54.*a+.05*p.y,p.y*.064));
  float fibres=fine*wisp+.53*fringe;
  float ear=smoothstep(-.3,-.13,c)*(1.-smoothstep(.04,.22,c))*
    smoothstep(67.,83.,abs(p.x))*(1.-smoothstep(102.,121.,p.y));
  float veil=smoothstep(-5.-6.*side+2.*front,8.,d+fibres*7.)*(1.-ear);
  col*=1.-.24*smoothstep(-11.,8.,d)*(1.-ear);
  return mix(col,hairTint*(.83+fibres*.89),veil);
 }
 vec3 locks(vec3 col,vec3 p,float t,float px){
  if(px>4.7)return col;
  float fade=1.-smoothstep(1.45,4.7,px),fine=1.-smoothstep(.48,1.42,px);
  float a=atan(p.x/(86.*combStyle.x),(p.z+9.)/114.+.00001);
  float spread=max(.15,length(p.xz+vec2(0.,9.))/93.);
  float h=p.y*.04,seed=combStyle.w;
  float flow=a+combStyle.y*(1.4*t-.6*t*t)+.06*sin(4.*a+5.*t+seed);
  if(t>1.5){
   // Gathered hair is combed around its own axis.
   flow=atan(p.x,p.z+121.)+.27*sin(h);
   if(t>2.5)flow=atan(p.y-168.,p.x)+.017*p.z;
   spread=.44;
  }
  float group=flow+.016*sin(flow*12.+.73*h)+.012*sin(flow*22.+seed);
  float line=grain(vec2(group*161.,h*1.39));
  float locks=grain(vec2(group*44.,h*.53));
  float fineFade=fine*smoothstep(.09,.68,spread);
  float strand=grain(vec2(group*267.+line*.37,h*1.98));
  float sheen=sin(13.*flow+seed)+.59*cos(20.*flow+h);
  col*=1.+(.74*locks+.12*sheen)*fade;
  col*=1.+(.86*line+.54*strand)*fineFade;
  // Match the temples to the shorter hair underneath, breaking up the
  // edge with the same direction of growth instead of a hard contour.
  float root=1.-smoothstep(.039,.232,t+.13*line*fineFade+.084*locks*fade);
  col=mix(col,hairTint*(.83+line*.89*fineFade),root*.81);
  float tips=grain(vec2(a*112.+p.y*.17,p.y*.06));
  float sub=1.-smoothstep(.04,.137,t+.11*tips*fine);
  return mix(col,scalp*.35,.105*sub);
 }
`;
