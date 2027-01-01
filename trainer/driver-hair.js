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

// Short styles hug the head just behind the ear, descend into a
// rounded sideburn and recede at the temples. The same edge is traced
// on the skin by hairEdge, below. Keep caps and tied hair independent.
export function templeLine(c){
 const taper=(c-.271)/.151;
 return 60+43*smoothstep(c,-.77,-.155)+4*smoothstep(c,-.14,.33)
  +55*smoothstep(c,.33,.77)-15*hump(taper*taper);
}

// Let the hairline recede a little at both corners of the brow. The
// lower locks sit off centre. Use the same contour on the skin beneath.
function fringeLine(s,c,sweep,seed){
 const shift=s+.14*sweep+.085*sin(seed+1);
 return smoothstep(c,.51,.86)*(4.7*smoothstep(Math.abs(shift),.22,.68)
  -3.4*hump(shift/.24)+1.55*sin(14*shift+seed));
}

// The continuous part of combField(), without pixel-scale ripples.
// A line of constant bearing runs along a lock. Sample on the actual
// triangles so each head's profile and the lift at the part are included.
function lockBearing(p,width,sweep){
 const x=p.x/(86*width),y=(p.y-110)/95,z=(p.z+9)/114;
 const inv=1/Math.sqrt(x*x+y*y+z*z);
 const across=(x+.19*sweep*y)*inv,front=(z+.38*y)*inv;
 const along=(y-.22*z)*inv;
 let bend=sweep*(.68*along-.15);
 const sign=Math.sign(sweep);
 if(Math.abs(sweep)>.9){
  const side=sign*p.x/width-.31*p.z+.36*(p.y-193);
  const heading=-.83+1.55*smoothstep(side,-4,5);
  bend+=(sweep*heading*(along-.48)-bend)*smoothstep(z*inv,-.87,.59);
 }
 const r=Math.sqrt(across*across+front*front);
 return Math.atan2(across,front)+bend+sign*.75*(1-smoothstep(r,0,.74));
}

export function crown({loft,finish,count,vertex,triangles,reduced},i,cut,hair,photo){
 const {x:width,y:sweep,z:fringe,w:seed}=haircut(cut,i);
 const sidePart=cut==='swept',short=cut==='short';
 const cap=cut==='cap',bound=cut==='bun'||cut==='tied',crop=cut==='crop';
 const trimmed=short||crop||sidePart;
 const height=({cap:0,tied:6,bun:8,swept:19,crop:4,short:13})[cut];
 const lines=cap?[0,.055,.115,.187,.245,.31,.64,1]:
  bound?[0,.079,.161,.24,.317,.394,.471,.548,.625,.702,.779,.856,.93,1]:
  [0,.064,.13,.194,.269,.344,.419,.494,.569,.644,.719,.794,.869,.944,1];
 function edgeAngle(a){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  const border=trimmed?templeLine(c):60+55*smoothstep(c,-.75,-.12)
   +47*smoothstep(c,.27,.76)-26*hump((c-.28)/.161);
  const brim=border-fringe*front*hump((s+.2*sweep)/.69)
   +(short||sidePart?fringeLine(s,c,sweep,seed):0);
  // The clipped band above the ears is shaded directly on the skull.
  // Keep the edge of the raised shell under the denser hair above it.
  const cropped=trimmed?(crop?19:short?8:5)*(1-smoothstep(c,.22,.85)):0;
  const edge=brim+cropped+1.6*sin(5*a+seed)+1.17*sin(11*a)+.85*sin(23*a+2*seed);
  return acos(clamp((edge-110)/95,-.97,.97));
 }
 function lock(p,a,t,lift=0){
  const s=sin(a),c=cos(a),front=smoothstep(c,.05,.84);
  // Sample the neutral head in radial coordinates. Start inside the
  // skin and grow beyond it before laying in longer locks on the crown.
  const phi=edgeAngle(a)*(1-t);
  const roots=smoothstep(t,0,.24);
  const flow=a+sweep*(1.4*t-.6*t*t)+.06*sin(4*a+5*t+seed);
  const part=front*hump((s-.48*sweep+.34*t*sweep)/.098);
  // Lift only the long side. On the other side of the part the
  // short locks follow the temple instead of swelling over the brow.
  const quiff=sidePart?front*(1-smoothstep(s*sweep,.064,.49)):0;
  const wave=bound?.47*cos(8*a+4*t)+.26*sin(13*a-6*t+seed):
   sin(13*flow)+.67*sin(19*flow+seed)+.72*cos(6*a+t)+.34*cos(23*flow);
  const loose=sidePart?sin(15*a-8*t+seed)+.39*cos(31*a-13*t):0;
  const ridge=(wave*(crop?.47:.82)+quiff*1.06*loose-part*7.9*Math.abs(sweep))*(.4+.6*roots);
  scalpPoint(p,i,a,Math.max(phi,.006),width);
  const rise=smoothstep(t,0,.166);
  const side=cap?3.2:crop?3.58:bound?5.12:5.02;
  const top=smoothstep(1-phi/1.53,.1,1);
  // Give the shorter cut a lifted, uneven front and taper the hair
  // towards the temples. The part has a higher ridge on the long side.
  const brushed=short?front*hump((t-.43)/.3)*(5.3-7.4*s*sweep+1.53*sin(flow*7+seed)):0;
  const crest=front*Math.abs(sweep)*(sidePart?2.45:5)*sin(t*PI)+9.52*quiff*hump((t-.36)/.235)+brushed;
  // Uneven layers break up the round silhouette. Fade at the pole
  // where all the meridians share a single tip. The nape has little
  // volume to spare, so taper the relief there too.
  const layer=short||sidePart?(1.19*sin(6*flow+seed-2*t)+.78*cos(14*flow+seed+8*t)
   +.87*sin(9*a-5*t+seed))*smoothstep(t,.18,.43)*(1-smoothstep(t,.71,.99))
   *(.45+.55*smoothstep(c,-.86,.05)):0;
  // Overlapping groups lift away from the crown. Fade the variation
  // before the pole so the final ring has a common height.
  const tuft=short||sidePart?smoothstep(t,.36,.78)
   *(2.16+(.72*sin(flow*8+5*t)+.35*cos(flow*16-7*t+seed)-.91*part)*(1-smoothstep(t,.61,.92))):0;
  const crownFade=short||sidePart?1-smoothstep(t,.61,.96):1;
  // Soften the small ridges towards the top where adjacent sectors
  // become too narrow to describe a whole lock.
  const relief=short||sidePart?1-.48*smoothstep(t,.34,.73):1;
  const length=side+(height+.89-side)*top+crest+relief*ridge*(1-t*t)*crownFade+layer+tuft;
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
   p.x-=sweep*(9*top*top+quiff*5.2*sin(PI*t)+brushed*1.35);
   if(short){
    p.z+=.47*brushed;
    p.x-=sweep*8.6*top;
   }
  }
  finish(.78+.12*(1-roots),t,-3);
  return Math.max(.39,(.91+.105*ridge*crownFade+.13*t)*(.8+.2*roots));
 }
 // Keep the triangulated surface so the fine strands sit on the
 // finished haircut. The bun, cap and clipper cut use complete lofts.
 const sectors=cap||bound?44:52;
 let rim;
 const shell=short||sidePart||cut==='tied'?new Float32Array(lines.length*sectors*4):null;
 if(!shell){
  loft(hair,lines.map(t=>[t,1,1]),sectors,(p,a,k)=>[hair,lock(p,a,lines[k])]);
 }else{
  const p=new Vector3(),pitch=2*PI/sectors;
  const last=lines.length-1,ring=sectors*4,tip=last*ring;
  for(let j=0;j<=last;j++)for(let k=0;k<sectors;k++){
   const off=j*ring+4*k;
   shell[off+3]=lock(p,pitch*k,lines[j]);
   p.toArray(shell,off);
  }
  // At the pole the closely spaced meridians describe the same
  // point. Use a single fan so they cannot fold back on one another.
  for(let c=0;c<4;c++){
   let sum=0;
   for(let k=0;k<sectors;k++)sum+=shell[tip+4*k+c];
   for(let k=0;k<sectors;k++)shell[tip+4*k+c]=sum/sectors;
  }
  // Round off angular steps across the part and along the high
  // points of the quiff. Leave the first three rows at the skin
  // untouched and preserve the wider asymmetry of the cut.
  const source=new Float32Array(tip+ring);
  for(let pass=0;pass<2;pass++){
   source.set(shell);
   for(let j=3;j<last;j++){
    const weight=smoothstep(lines[j],.13,.37);
    for(let k=0;k<sectors;k++){
     const off=j*ring+4*k;
     const left=k?-4:ring-4,right=k===sectors-1?4-ring:4;
     for(let c=off;c<off+4;c++){
      const side=source[c+left]+source[c+right]-2*source[c];
      const along=source[c-ring]+source[c+ring]-2*source[c];
      shell[c]+=weight*(.214*side+.105*along);
     }
    }
   }
  }
  const base=count();
  function pair(a,b,c,d,e,f){
   triangles.push(a,b,c,d,e,f);
   if(!photo)reduced.push(a,b,c,d,e,f);
  }
  // Cut out four rows by four columns at the nape. The final row
  // of the binding shares these exact vertices with the crown.
  const neck=sectors/2;
  if(cut==='tied'){
   rim=[];
   for(let i=0;i<16;i++){
    const dx=clamp(4-Math.abs((i+4)%16-8),-2,2);
    const dy=clamp(4-Math.abs(i-8),-2,2);
    const edge=base+(3+dy)*sectors+neck-dx;
    rim.push({edge,outer:edge+(Math.abs(dy)===2?Math.sign(dy)*sectors:0)
     -(Math.abs(dx)===2?Math.sign(dx):0)});
   }
  }
  // The bottom edge is buried in the head. No disk across the skull.
  for(let j=0;j<=last;j++){
   const t=lines[j];
   finish(.78+.12*(1-smoothstep(t,0,.24)),t,-3);
   for(let k=0;k<(j===last?1:sectors);k++){
    const off=j*ring+4*k;
    vertex(shell[off],shell[off+1],shell[off+2],hair,shell[off+3]);
    if(j&&j<last){
     if(rim&&j>=2&&j<=5&&k>=neck-2&&k<neck+2)continue;
     const u=base+j*sectors+k,v=base+j*sectors+(k+1)%sectors;
     pair(u-sectors,v-sectors,u,u,v-sectors,v);
    }
   }
  }
  const end=count()-1,top=end-sectors;
  for(let k=0;k<sectors;k+=2)pair(top+k,top+k+1,end,top+k+1,top+(k+2)%sectors,end);
 }
 function layerRow(t){
  let j=0;
  while(j<lines.length-2&&t>lines[j+1])j++;
  return j+(t-lines[j])/(lines[j+1]-lines[j]);
 }
 function surface(p,angle,row,lift){
  const u=(angle/(2*PI)%1+1)%1*sectors;
  const col=Math.floor(u),j=Math.floor(row);
  const a=4*(j*sectors+col),b=4*(j*sectors+(col+1)%sectors);
  const c=a+4*sectors,d=b+4*sectors;
  const x=u-col,y=row-j;
  // Same diagonal as loft(). The two ends must be inside the mesh
  // even where the strip crosses the first column of the last ring.
  function sample(k){
   if(j===lines.length-2)return (1-y)*((1-x)*shell[a+k]+x*shell[b+k])+y*shell[c+k];
   return x+y<=1?(1-x-y)*shell[a+k]+x*shell[b+k]+y*shell[c+k]:
    (x+y-1)*shell[d+k]+(1-y)*shell[b+k]+(1-x)*shell[c+k];
  }
  p.set(sample(0),sample(1)-110,sample(2)+9);
  p.setLength(p.length()+lift);
  p.y+=110;p.z-=9;
  return sample(3);
 }
 if(bound){
  // Lay a few tapered locks over the combed scalp. Their roots are
  // buried near the temples and both sides sweep back to the tie.
  const p=new Vector3();
  const tilt=Math.atan((cut==='bun'?.46:.098)*114/95);
  const locks=cut==='bun'?16:9;
  for(let n=0;n<locks;n++){
   const sign=n%2?-1:1;
   const rand=cos(17.39*n+seed),row=(n+.35)/locks;
   // Rotate a meridian towards the gathering point. Parameterising
   // along the tilted pole keeps lines level as they pass over the ear.
   const heading=.08+1.52*row+.068*rand;
   const start=.79+.84*row+.16*sin(4.52*n)+(cut==='bun'?.26:0);
   const end=2.57+.26*rand;
   for(let j=0;j<=6;j++){
    const u=j/6,bow=sin(PI*u);
    const beta=start+(end-start)*u;
    const k=count();
    for(const dir of [-1,1]){
     const w=(n%3===0?.0015:.003+.001*rand)*(.03+.97*bow);
     const alpha=sign*(heading+.055*rand*bow)+dir*w;
     const x=sin(beta)*sin(alpha),v=sin(beta)*cos(alpha);
     const y=v*cos(tilt)-cos(beta)*sin(tilt);
     const z=v*sin(tilt)+cos(beta)*cos(tilt);
     const a=Math.atan2(x,z);
     const t=clamp(1-acos(y)/edgeAngle(a),0,1);
     const lift=(.82+.34*rand)*bow-3.6*(1-bow)**2;
     const shade=rim?surface(p,a,layerRow(Math.min(t,.999)),lift):lock(p,a,t,lift);
     finish(.59+.18*u,4+2*n+.5+.5*dir,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1+.14*rand+.063*dir));
    }
    if(!j)continue;
    triangles.push(k-2,k-1,k,k,k-1,k+1);
    if(!photo)reduced.push(k-2,k-1,k,k,k-1,k+1);
   }
  }
 }else if(!cap){
  // The tapered ends rest on the forehead. Start in the root of
  // a neighbouring lock, lift the middle, bury the opposite end.
  const p=new Vector3();
  const bangs=crop?0:53;
  for(let n=0;n<bangs;n++){
   const bang=n<37,jitter=sin(21.33*n+seed);
   const start=bang?.045*(n-18)+.014*jitter:1.55*sin(n*2.39996+seed);
   const front=smoothstep(cos(start),.18,.88);
   const half=bang?.044+.018*sin(7.5*n+.12):.007+.003*jitter;
   const span=bang?.49+.096*sin(n*7.4):.205+.047*(1+sin(n*1.18));
   // Neighbours share a broad wave, with individual tips of different
   // lengths. Leave a small opening on either side of the part.
   const wave=sin(10.3*start+seed)+.5*sin(18.9*start-seed);
   const part=sidePart?hump((start-.47*sweep)/.13):0;
   const fall=front*(.064+.026*wave+.036*jitter)*(1-.91*part);
   const low=bang?-fall:.19+.14*(1+cos(n*1.37));
   const otherSide=sidePart&&start*sweep>.47;
   const comb=sidePart?(otherSide?.43:-.62)*Math.sign(sweep):sweep;
   // Over the temples a sideways bend can outrun the rising
   // hairline. Straighten the outer locks progressively.
   const reach=bang?1-.86*smoothstep(Math.abs(start),.37,.78):1;
   for(let j=0;j<=5;j++){
    const u=j/5,t=bang?low*(1-u)**3+span*u:low+span*u,curve=sin(PI*u);
    const lean=bang?(comb*.047+.013*wave+.015*jitter)*front*(1-u)**3:0;
    const a=start+reach*(-comb*(1.37*t-.69*t*t)+.06*sin(7*t+start+seed)+.046*curve*jitter+lean);
    const k=count();
    for(const sign of [-1,1]){
     const angle=a+half*(bang?.028+.82*curve**1.45:.049+.93*curve)*sign;
     let shade;
     if(bang&&j<2){
      // Sample the individual forehead along the falling arc. A fixed
      // vertical offset sends long tips through the forehead on wider heads.
      const phi=Math.min(1.31,edgeAngle(angle)*(1-t));
      scalpPoint(p,i,angle,phi,width);
      // Give the lock a shallow cross-section. A high, flat strip
      // breaks into detached flecks at a grazing angle.
      const tilt=(n%2?sign:-sign)*.29;
      const gap=j?2.45+.56*jitter+.26*wave+tilt:1.49+.32*jitter;
      p.setLength(p.length()+gap);
      p.y+=110;p.z-=9;
      shade=.82+.17*j+.12*wave;
     }else{
      // Keep the lifted ends clear of the forehead, then lay the
      // full width of the lock back onto the rounded surface.
      const rise=bang?.77+.27*jitter:.57+.14*jitter;
      const lift=bang?rise*curve-2.67*u**3:rise*curve-.72*(1-curve);
      shade=surface(p,angle,layerRow(t),lift);
     }
     finish(.59+.18*u,4+2*n+.5+.5*sign,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1+.13*sin(7.5*n)+.066*sign));
    }
    if(!j)continue;
    triangles.push(k-2,k-1,k,k,k-1,k+1);
    if(!photo)reduced.push(k-2,k-1,k,k,k-1,k+1);
   }
  }
  function bearing(angle,row){
   surface(p,angle,row,0);
   return lockBearing(p,width,sweep);
  }
  // Keep the same pairs of locks on the podium and at either
  // viewing distance. The second, finer strand breaks the silhouette.
  const pairs=21,tips=crop?69:2*pairs;
  for(let n=0;n<tips;n++){
   const group=crop?n:n%pairs,thin=!crop&&n>=pairs;
   const rand=cos(17.33*group+seed),side=sin(group*1.343+seed);
   const spread=sin(5.21*n+seed);
   const phi=group*2.39996+seed+(thin?(n%2?.034:-.033):0);
   const low=crop?.24+.26*(1+rand):4.87+4.37*(rand+1)*.5+.37*spread;
   const length=crop?.071+.033*side:2.36+.44*side+.31*spread;
   const half=(crop?.0049:thin?.0039:.0076)*(1+(crop?.44:.37)*sin(n+seed));
   let path=phi,row=low,heading=0;
   const pitch=2*PI/sectors;
   for(let j=0;j<=4;j++){
    const u=j/4,t=low+length*u,h=sin(PI*u);
    if(!crop){
     // Trace a contour of the comb field in column/row coordinates.
     // At the whorl a strand can run almost horizontally. Turn both
     // edges with the tangent, even where we cross the last column.
     const value=bearing(path,row);
     const across=sin(bearing(path+.14*pitch,row)-value);
     const up=sin(bearing(path,row+.14)-value);
     const desired=Math.atan2(-up,across)+(.1*side+.074*spread)*cos(u*PI);
     const turn=desired-heading;
     // Choose the closest of the two tangent directions and limit
     // curvature at the part to keep the narrow triangles facing out.
     const delta=.5*Math.atan2(sin(2*turn),cos(2*turn));
     heading+=j?clamp(delta,-.38,.38):delta;
    }
    const k=count();
    for(const dir of [-1,1]){
     let shade;
     if(crop){
      const a=phi-sweep*(t-low)+(.011+.051*side)*h;
      const lift=1.11*(.91+.37*rand)*h-4.5*u**4-2.67*(1-u)**4;
      shade=lock(p,a+dir*half*(.048+h),t,lift);
     }else{
      // Vary the tilt across the part. Keep the low edge close to
      // the surface so a lock seen edge-on still has some depth.
      const crest=(thin?.99:1.16)+.17*rand+.23*spread;
      const rise=dir===(n%2?1:-1)?crest:Math.max(.35,crest-(thin?.23:.41));
      const lift=rise*h-.87*(1-h);
      const offset=dir*half*(.052+h);
      shade=surface(p,path+cos(heading)*offset,row-sin(heading)*offset/pitch,lift);
     }
     finish(.59+.18*u,4+2*(36+bangs+n)+.5+.5*dir,-3);
     vertex(p.x,p.y,p.z,hair,shade*(1+.23*rand+.07*dir));
    }
    if(!crop){
     path+=pitch*length*.25*sin(heading);
     row+=length*.25*cos(heading);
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
     // Follow the triangles of the rounded shell behind the ear,
     // including the seam at the back. Let one edge run down into
     // the undercoat so the curved lock reads in silhouette.
     const lift=(.78+.26*wave+.19*rand*dir)*h-.81*(1-h);
     const shade=crop?lock(p,a,t,.74*(.9+.42*wave)*h-3.1*(1-h)**2):
      surface(p,a,layerRow(t),lift);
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
 return rim;
}

// The strand axis turns with the head. Project growth towards the
// crown, the elastic, or the end of the tail onto the local tangent plane.
export const strandAxis=`
 vStrandAxis=vec3(0.);
 if(finish.z== -3.){
  vec3 axis=vec3(-.66*combStyle.y,1.,-.31);
  if(abs(combStyle.y)>.25){
   // Tangent to the comb field on the smooth scalp. Differentiate the
   // polar angle analytically so the glint crosses a triangle edge
   // without inheriting that triangle's face normal. The omitted
   // 1/r² factor is common to the entire angular gradient.
   float sweep=combStyle.y;
   vec3 size=vec3(.086*combStyle.x,.095,.114);
   vec3 q=normalize((position-vec3(0.,.11,-.009))/size);
   vec2 s=vec2(q.x+.19*sweep*q.y,q.z+.38*q.y);
   float r=length(s),k=clamp(r/.74,0.,1.);
   float bend=.68*sweep,arc=0.;
   if(abs(sweep)>.9){
    float side=position.x*sign(sweep)/combStyle.x-.31*position.z+.36*(position.y-.193);
    float heading=mix(-.83,.72,smoothstep(-.004,.005,side));
    // The blend from the whorl to the part also varies along z.
    // Include its slope so the highlight stays on the raised strand.
    float u=clamp((q.z+.87)/1.46,0.,1.);
    float along=q.y-.22*q.z;
    arc=sweep*(heading*(along-.48)-(.68*along-.15))*u*(1.-u)*(6./1.46);
    bend=mix(bend,sweep*heading,u*u*(3.-2.*u));
   }
   vec2 whirl=-sign(sweep)*(.75*6./.74)*k*(1.-k)*r*s;
   vec2 g=vec2(s.y,-s.x)+whirl;
   vec3 grad=vec3(g.x,.19*sweep*g.x+.38*g.y,g.y)+r*r*vec3(0.,bend,arc-.22*bend);
   vec3 flow=cross(q,grad)*size;
   axis=mix(axis,flow/max(1.e-5,length(flow)),smoothstep(.0,.13,r));
  }
  if(abs(combStyle.z)<.25)axis=vec3(0.,combStyle.z>.05?.46:.098,-1.);
  if(finish.y==2.||finish.y==3.){
   // gatheredHair stores the rest tangent in the unused hand channels.
   // Unpack angle before interpolation to avoid a seam around the coil.
   float phase=(fract(finish.x)-.5)*8.;
   vHeadX=vec3(sin(phase),cos(phase),hairRow);
   vec3 strand=normalize(nail.yzw-128.);
   float root=finish.y==2.?smoothstep(9.,11.,vHeadX.z):0.;
   axis=mix(strand,axis,root);
  }
  vec3 fibre=axis-scalpNormal*dot(axis,scalpNormal);
  vStrandAxis=mat3(modelViewMatrix)*mat3(skinMatrix)*fibre;
 }
`;

export const hairMaterial=`
 uniform vec4 combStyle;
 varying vec3 vStrandAxis;
 uniform highp sampler2D strandTile,lockTile,taperTile;
 float scalpMask=0.,fringeShade=0.,tipSheen=1.;
 // Offset and intensity of the longitudinal glint. Both are sampled in
 // head coordinates so a rotation cannot slide detail across the locks.
 vec2 fibreGlint=vec2(0.,1.);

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
  vec2 section=vec2(q.x+.19*sweep*q.y,q.z+.38*q.y);
  float along=q.y-.22*q.z;
  float curve=sweep*(.68*along-.15);
  repeatCount=6.;
  if(abs(sweep)>.9){
   float r=partLine(p);
   float crown=smoothstep(-.87,.59,q.z);
   float heading=mix(-.83,.72,smoothstep(-4.,5.,r));
   curve=mix(curve,sweep*heading*(along-.48)+.016*sin(6.6*along+seed+q.x*5.),crown);
  }
  if(abs(combStyle.z)<.25){
   // Pull the roots towards the knot, breaking the radial lines into
   // waves of different lengths. Both charts meet behind the elastic.
   bool bun=combStyle.z>.05;
   float slope=bun?.46:.098;
   section=vec2(p.x+(bun?0.:3.),p.y-(bun?106.:89.)+slope*(p.z+9.))/88.;
   if(!bun){
    float gatherHeight=mix(95.+.46*(p.z+124.),89.-slope*(p.z+9.),smoothstep(-117.,-102.,p.z));
    section.y=(p.y-gatherHeight)/88.;
   }
   along=-q.z;
   vec2 gather=section*4.6+along*vec2(1.7,-.85)+seed;
   float bend=grain(gather),curl=grain(gather*2.7+.3*seed);
   curve=.063*along+(.072*bend+.017*curl)*smoothstep(.1,.55,length(section));
   along+=.044*bend;
  }
  // Hide the change of chart underneath the two turns of the band.
  if((t>2.5&&t<3.5)||(t>1.5&&t<2.5&&vHeadX.z<9.)){
   // Actual row of the loose hair, independent of the animated bones.
   // A narrow lock keeps its azimuth as it bends or curls into the bun.
   float row=vHeadX.z;
   section=vHeadX.xy;
   along=t<2.5?row*.148:row*.112;
   repeatCount=t<2.5?2.:3.;
   curve=.026*sin(4.3*along+.57*seed)+.012*sin(8.7*along+1.12*seed);
  }
  spread=length(section);
  if(t>1.5&&t<3.5){
   // Fade the glints at the tucked centre and the two hidden end caps.
   float row=vHeadX.z;
   spread*=t<2.5?mix(.17,.95,smoothstep(0.,2.8,row)):
    1.-smoothstep(8.,12.,row);
  }
  // Twist the flow gradually around a small off-centre whorl instead
  // of converging in straight lines at the top of a short haircut.
  if(abs(combStyle.z)>.25){
   float whirl=1.-smoothstep(.0,.74,spread);
   float ripple=abs(sweep)>.25?.012*sin(seed+along*6.86+q.x*3.1):.039*sin(seed+along*6.86);
   curve+=sign(sweep)*(.75*whirl+ripple*spread);
  }
  if(abs(sweep)>.05){
   // Bend adjacent locks together over the volume of the skull.
   // Working in Cartesian coordinates keeps both sides of the wrap
   // identical and avoids a discontinuity across the back of the head.
   vec2 patchCoord=vec2(4.7*q.x+2.6*q.z,4.2*q.y-2.9*q.z)+sweep*vec2(3.21,6.12);
   float flowBias=grain(patchCoord+vec2(.31,-.18)*seed);
   float crimp=grain(patchCoord*2.7+vec2(.48*seed,4.6*q.x));
   curve+=(.057*flowBias+.009*crimp)*smoothstep(.085,.51,spread)*(1.-.39*abs(q.y));
   along+=.035*flowBias;
  }
  float a=atan(section.x,section.y+.00001)+curve;
  float flow=a+.025*sin(4.*a+1.6*along+seed)+.009*sin(11.*a+2.3*along);
  if(abs(sweep)>.25){
   // Latitude barely changes over the crown. Measure from the actual
   // centre of the whorl to keep strand lengths finite there as well.
   vec3 pole=normalize(vec3(-.19*sweep,1.,-.38));
   along=1.-length(q-pole);
  }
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
  float taper=(c-.271)/.151;
  float border=abs(combStyle.y)>.05?
   60.+43.*smoothstep(-.77,-.155,c)+4.*smoothstep(-.14,.33,c)
    +55.*smoothstep(.33,.77,c)-15.*spot(vec2(taper*taper,0.)):
   60.+55.*smoothstep(-.75,-.12,c)+47.*smoothstep(.27,.76,c)-26.*spot(vec2((c-.28)/.161,0.));
  if(abs(combStyle.y)>.25){
   float shift=s+.14*combStyle.y+.085*sin(combStyle.w+1.);
   border+=smoothstep(.51,.86,c)*(4.7*smoothstep(.22,.68,abs(shift))
    -3.4*spot(vec2(shift/.24,0.))+1.55*sin(14.*shift+combStyle.w));
  }
  return border-combStyle.z*smoothstep(.05,.84,c)*spot(vec2((s+.2*combStyle.y)/.69,0.))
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
  // A neighbouring fragment may be above the roots and skip hairBase.
  // Project the angular pitch onto screen space using the derivatives
  // taken before branching. The gradient of atan also avoids its seam.
  float aspect=114./(86.*combStyle.x);
  vec2 radial=vec2(aspect*p.x,p.z+9.);
  vec2 angular=vec2(aspect*radial.y,-radial.x)*(158./max(1.,dot(radial,radial)));
  vec3 pitch=vec3(angular.x,slope*smoothstep(-.9,-.2,c),angular.y);
  float span=abs(dot(pitch,restX))+abs(dot(pitch,restY));
  float wisp=mix(threads.r,grain(vec2(across,p.y*.14)),fade*(1.-smoothstep(.65,1.68,span)));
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
  if(low>0.&&d<44.&&d> -19.){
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
  // Lay short, fine growth in front of the thicker hairline. Offset
  // the roots along the temples and comb the tips back into the hair.
  // Fade individual hairs before they become narrower than a pixel.
  if(d<16.&&fine>0.&&c>-.3){
   float lay=mix(.34*sign(s),-.39*slope,loose);
   float path=91.*a+d*lay+.19*sin(d*.29+21.*a+combStyle.w);
   float locks=grain(vec2(.117*path,.021*d+.29*combStyle.w));
   float singles=grain(vec2(1.83*path,.043*d+combStyle.w));
   float downy=smoothstep(-9.-3.5*side,6.,d+7.5*locks+3.*singles);
   float strandTip=downy*smoothstep(-.11,.38,singles+.41*locks);
   float detail=fine*(1.-ear)*(1.-.62*buzz)*smoothstep(-.3,.19,c);
   veil+=detail*(1.-veil)*.56*strandTip;
  }
  if(abs(combStyle.y)>.25&&c>.45&&d> -38.&&d<20.){
   // Shorter growth backs the raised fringe. Follow the local lay on
   // either side of the part, with fine fibres over softer clumps.
   float line=86.*a+.65*slope*d+.29*sin(.28*d+15.*a+combStyle.w);
   float clumps=grain(vec2(.114*line,.053*p.y)+combStyle.w);
   float ends=grain(vec2(line*1.41,.054*p.y+.3*combStyle.w));
   float overlap=smoothstep(.45,.82,c)*(1.-smoothstep(3.,20.,d));
   float zone=d+2.6+7.5*clumps+fine*(6.3*ends+3.1*threads.g);
   float tufts=smoothstep(-12.,10.,zone);
   veil=mix(veil,tufts,.44*overlap);
   fringeShade=overlap*smoothstep(-21.,-4.,d+3.4*clumps+1.6*ends*fine)*(1.-.74*veil);
  }
  vec3 colour=hairTint*max(.31,.82+.48*fibres+.46*threads.r);
  if(buzz>.5){
   // A clipper taper leaves the scalp visible between cut ends.
   // Use circumferential distance, avoiding lines when the temple
   // faces the viewer. Crossfade between two charts at their seams.
   float dots=mix(grain(vec2(132.*atan(q.x,-q.z+.00001),1.71*p.y)),
                  grain(vec2(132.*a,1.71*p.y)),smoothstep(-.23,.33,c));
   float frontCut=smoothstep(-7.,12.,d+4.1*fringe+fine*(7.2*dots+3.1*threads.r));
   // Across the ear a clipper follows the skull in a shallow arc.
   // Let the cut height vary more slowly than the actual sideburn.
   float track=mix(d,p.y-96.+14.*smoothstep(.19,.62,c),.61*side);
   float fadeCut=smoothstep(-8.,43.,track+fine*(15.*dots+3.3*threads.r)+5.6*fringe);
   float density=mix(frontCut,fadeCut,1.-smoothstep(.32,.84,c));
   veil=density*(1.-ear);
   colour=mix(colour,hairTint*(.91+.91*dots*fine+.5*threads.r)
     +scalp*(.042+.05*dots*fine),.89);
  }
  if(abs(combStyle.y)>.05&&d> -14.&&d<55.){
   // Short hairs at the temple bend back above the ear. Skin shows
   // through between the tips. Do not extend the fade onto the ear.
   float weight=1.-smoothstep(.31,.77,c);
   float arc=s*c*96.;
   float z=arc+.14*s*p.y+.7*sin(.15*p.y+9.*a+combStyle.w);
   float tufts=grain(vec2(z*.36+.7*combStyle.w,p.y*.081));
   float tips=grain(vec2(z*1.72,p.y*.27));
   float bristle=tufts*.67+tips;
   float bed=smoothstep(-8.,7.,d+6.*tufts+fine*4.6*tips);
   float density=smoothstep(-6.,34.+9.*buzz,d+fine*7.5*bristle+4.*tufts);
   density=mix(.13*bed+.87*density,density,smoothstep(0.,24.,d));
   veil=mix(veil,density*(1.-ear),weight*(1.-smoothstep(27.,54.,d))*(.82-.36*buzz));
   colour*=1.+bristle*(.58-.27*buzz)*fine*weight*(1.-smoothstep(23.,55.,d));
  }
  // Lay a final, sparse band down the curved nape. Use arc length
  // measured from the back so hairs cross the crown UV seam. The two
  // lower tufts sit either side of the hollow above the neck muscles.
  if(c<-.28&&d<56.&&d> -35.){
   float path=87.*atan(q.x,-q.z+.00001);
   float hollow=abs(path-3.*sin(combStyle.w));
   float contour=spot(vec2((hollow-37.)/17.,0.));
   float tilt=.17*sin(.063*path+combStyle.w)-.1*s;
   float strip=path+tilt*d+.37*sin(.17*d+.19*path)+.27*sin(.25*p.y+.45*path);
   float bunch=grain(vec2(.157*strip,.058*p.y)+combStyle.w);
   float drift=grain(vec2(.052*path+.18*combStyle.w,.023*p.y));
   float radius=max(1.,dot(radial,radial));
   vec3 tangent=vec3(-87.*aspect*radial.y/radius,tilt,87.*radial.x/radius);
   float footprint=abs(dot(tangent,restX))+abs(dot(tangent,restY));
   float lod=log2(max(1.,3.8*footprint));
   vec2 cut=textureLod(strandTile,vec2(.0074*strip,p.y*(.055+.064*buzz))+.31*combStyle.w,lod).rg-.5;
   float dots=grain(vec2(1.61*strip,1.53*p.y));
   float tips=fine*mix(.89*cut.r+.48*cut.g+.34*bunch,1.1*dots+.27*cut.r,.23+.68*buzz);
   float extent=(1.-.49*buzz)*(.77+.23*loose);
   float hem=d+extent*(4.+4.8*contour+2.9*drift+1.9*bunch);
   float bed=smoothstep(-9.,19.+11.*buzz+11.*hasCap,hem+2.8*bunch+6.6*tips);
   float hairs=smoothstep(-10.,11.,hem+2.7*bunch)*smoothstep(.04,.44,tips);
   float taper=mix(bed,1.,.43*hairs);
   float strength=(1.-smoothstep(-.76,-.28,c))*(1.-smoothstep(27.,56.,d));
   veil=mix(veil,taper,strength*(1.-ear)*(.79+.12*hasCap-.21*buzz));
   colour*=1.+strength*(.49*tips+.16*bunch+.14*drift);
  }
  // Lay short hairs over the fade. Track millimetres around the nape,
  // with the seam hidden on the forehead. Follow the ear on the sides.
  if(d> -21.&&d<44.&&c<.74&&fine>0.){
   float runner=87.*atan(q.x,-q.z+.00001);
   float slant=(.23+.28*(1.-loose))*s+.12*sin(.062*runner+combStyle.w);
   float line=runner+(p.y-104.)*slant+.42*sin(.148*p.y+.15*runner+combStyle.w);
   float arc=1.75*sin(.25*runner+combStyle.w)+.83*sin(.59*runner);
   float height=d+arc-3.1*buzz+1.85*(1.-smoothstep(-.97,-.53,c));
   vec2 uv=vec2(line/83.+.71*combStyle.w,(height*(1.09+1.23*buzz)+19.)/66.);
   // Use the rest-space derivatives computed before the material split.
   vec3 tangent=vec3(-angular.x*.55,slant,-angular.y*.55);
   float delta=abs(dot(tangent,restX))+abs(dot(tangent,restY));
   float px=max(length(restX),length(restY));
   float lod=log2(max(1.,max(5.3*delta,px*(4.2+4.6*buzz))));
   vec2 hairs=textureLod(taperTile,uv,lod).rg;
   float area=smoothstep(-21.,-9.,d)*(1.-smoothstep(22.,44.,d));
   area*=fine*(1.-ear)*(1.-smoothstep(.42,.74,c))*(1.-.54*buzz);
   // Preserve the soft base between hairs. Stagger the last few
   // millimetres so the lower edge does not form a horizontal band.
   float wisps=smoothstep(-13.,9.,height)*hairs.r;
   float band=1.-smoothstep(4.,24.,d);
   veil=mix(veil,mix(veil*(1.-.27*band),1.,wisps),.78*area);
   colour*=1.+area*1.57*(hairs.g-128./255.);
  }
  skin*=1.-(.2-.11*buzz)*smoothstep(-12.,9.,d)*(1.-ear);
  scalpMask=smoothstep(-3.,12.,d)*(1.-ear);
  skin=mix(skin,scalp*(.84+.16*buzz)*(1.-(.2-.11*buzz)*smoothstep(-12.,9.,d)),scalpMask);
  return mix(skin,colour,veil);
 }
 vec3 roots(vec3 col,vec3 p,float px,float fine){
  if(p.y<25.||p.y<117.&&p.z>54.)return col;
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
  // Near the part and centre of the whorl a pixel can cover many
  // strands. Use the local angular pitch as well as the distance to
  // choose the mip level. Remove the 2π wrap before comparing it.
  vec2 stepAngle=vec2(dFdx(a),dFdy(a));
  stepAngle-=6.2831853*floor(.5+stepAngle*.159154943);
  float pitch=max(abs(stepAngle.x),abs(stepAngle.y));
  float flowing=step(.25,abs(combStyle.y))*fine;
  float crop=step(combStyle.z,-.5);
  float nearPole=smoothstep(.0,.32,spread);
  float group=sin(13.*a+combStyle.w)+.66*cos(19.*a+.9*h);
  float ribbon=grain(vec2(sin(a)*33.+cos(a)*21.,cos(a)*36.+h*1.1));
  float clump=grain(vec2(82.*a+1.46*sin(2.2*h+9.*a),h*2.35));
  clump*=smoothstep(-1.,-.92,cos(a));
  float light=(.094*group+.48*ribbon+.44*clump*fine)*nearPole*fade;
  // Stagger the short ends in the direction of growth. Keep the root
  // value continuous across the wrap and fade out before minification.
  float wavy=grain(vec2(148.*a+1.3*sin(7.*a+4.*h),5.*h));
  float wrap=smoothstep(-1.,-.92,cos(a));
  light+=.45*wavy*fine*nearPole*wrap*(1.-smoothstep(.004,.012,fwidth(a)));
  float shortSide=crop*(1.-smoothstep(148.,195.,p.y));
  // Discrete highlights break up along the length of the lock.
  // Limit contrast as adjacent fibres fall within the same pixel.
  float body=nearPole*fade;
  fibreGlint.x=(.041*group+.14*ribbon+.091*clump*fine+.21*strand.g)*body;
  fibreGlint.y=max(.17,1.+(.36*group+.79*clump+1.85*strand.r+.87*wavy)*body*fine);
  fibreGlint.y*=1.-.7*crop;
  if(abs(combStyle.y)>.05&&fine>0.){
   // A second, sparser layer has a slightly different bend and tip
   // length. Sample the shared mip chain to avoid shimmering at distance.
   float offset=.027*sin(9.*h+5.*a+combStyle.w)+.008*sin(19.*h+7.*a);
   vec2 uv=vec2(a*.795774715+offset,h*1.56-.074*ribbon);
   float lod=log2(max(1.,px*5.9/max(.14,spread)));
   vec2 loose=textureLod(strandTile,uv,lod).rg-.5;
   float wisps=loose.r+.36*loose.g;
   float strength=fine*nearPole*(1.-.55*crop);
   // Break up broad streaks with shorter, overlapping fibres. Each
   // group catches light over only a fraction of its length.
   float split=grain(vec2(78.*sin(a)+57.*cos(a),79.*cos(a)+17.*h));
   light+=strength*(1.84*wisps-.051*clump+.61*min(0.,loose.g)+.42*split);
   if(abs(combStyle.y)>.25){
    // Break the comb wave into local arcs. Both coordinates are fixed in
    // head space. Two turns around the head keep the back seam continuous.
    vec2 side=vec2(sin(a),cos(a));
    vec2 field=mat2(11.,5.,4.,-16.)*side+vec2(4.6,-7.3)*h+combStyle.w;
    float bend=grain(field);
    float root=grain(field*.51+side*2.7);
    vec2 uv=vec2(a*.318309886+.022*root+.009*bend,h*.97+.051*root+.023*split);
    float level=log2(max(1.,max(pitch*164.,px*2.54)));
    vec2 tuft=textureLod(lockTile,uv+vec2(.13,.21)*combStyle.w,level).rg-128./255.;
    // A crossing layer is shorter and less dense. Its highlights shift
    // separately so adjacent locks do not flash as a single sheet.
    vec2 fly=vec2(a*.47746483-.013*bend+.021*root+.018*sin(3.*a+7.*h),
                  2.64*h+.047*split+.131*combStyle.w);
    vec2 ends=textureLod(strandTile,fly,level+.42).rg-.5;
    // In the shorter locks over the ear the grain turns downwards.
    // These wisps cross the sweep of the longer hair coming from above.
    float fall=.027*sin(3.71*h+combStyle.w+.73*side.y)+.008*bend;
    vec2 under=vec2(a*.318309886+fall+.005*root,h*1.41+.034*root);
    vec2 lower=textureLod(lockTile,under,level).rg-128./255.;
    float band=grain(vec2(29.*side.x-20.*side.y-4.*h,35.*side.y+9.*h));
    float layer=smoothstep(-.19,.44,.74*root-.42*bend+.59*band+1.53*lower.r);
    float scatter=1.93*tuft.r+.94*ends.r+.25*bend+.14*root+.32*band;
    scatter=mix(scatter,scatter*.41+lower.r*1.52+.23*band-.078,layer);
    light=mix(light,light*.18+scatter,strength);
    float tilt=mix(tuft.g,lower.g,layer);
    fibreGlint.x+=strength*(.66*tilt+.23*ends.g+.11*bend);
    fibreGlint.y*=1.+strength*clamp(2.07*tuft.r+.85*lower.r+.77*tilt+1.29*ends.g,-.75,1.19);
    // Slightly different pigment per lock, most visible in fair hair.
    float sun=strength*smoothstep(.04,.24,hairTint.r);
    float tint=clamp(band+.91*tuft.r+.59*lower.r,-.64,.64);
    col*=1.+sun*(tint*vec3(.11,.23,.46)+vec3(-.054,-.02,.079));
   }
   fibreGlint.x+=strength*(.18*wisps+.05*clump);
   fibreGlint.y*=1.+strength*clamp(2.18*wisps+.56*clump+.84*split,-.84,1.9);
   // As the radial fibres converge, break up the centre with short
   // overlapping roots. A Cartesian patch has no singularity at the
   // pole. Turn its axes gradually so it follows the surrounding curl.
   if(spread<.39){
    float angle=a+sign(combStyle.y)*(.74-3.1*spread);
    vec2 knot=vec2(cos(angle),sin(angle))*spread;
    float root=grain(knot*vec2(96.,21.)+combStyle.w);
    // Fewer hairs per turn at the core. The angular map wraps once,
    // blurring to the mean just before its axis.
    float turn=a+sign(combStyle.y)*1.76*(1.-smoothstep(.0,.32,spread));
    vec2 ends=vec2(turn*.159154943+.006*root,2.4*spread);
    float level=log2(max(1.,px*.99/max(.01,spread)));
    float growth=textureLod(strandTile,ends,level).r-.5;
    float centre=fine*(1.-smoothstep(.04,.39,spread))*(1.-.55*crop);
    light+=centre*(1.71*growth+.22*root-.105);
    fibreGlint.x+=centre*.16*growth;
    fibreGlint.y*=1.+centre*(.78*growth-.21);
   }
  }
  if(abs(combStyle.z)<.25){
   // Streaks over the temples fan out into shorter hairs. Use the same
   // winding on both sides of the wrap. Mips handle foreshortening.
   vec2 side=vec2(sin(a),cos(a));
   float warp=grain(6.7*side+vec2(3.1,-4.7)*h+combStyle.w);
   float mass=grain(19.2*side+vec2(4.6,5.1)*h+.41*combStyle.w);
   float free=step(1.5,t)*(1.-step(3.5,t));
   if(t<2.5)free*=1.-smoothstep(8.7,9.3,vHeadX.z);
   float wraps=mix(2.,1.,free);
   float stretch=mix(1.23,.9,free);
   float level=log2(max(1.,max(pitch*110.*wraps,px*2.25)));
   vec2 uv=vec2(a*.159154943*wraps+.012*warp+.003*mass,h*stretch+.041*mass)+.39*combStyle.w;
   vec2 tufts=textureLod(lockTile,uv,level).rg-128./255.;
   vec2 lower=vec2(a*.159154943*(wraps+1.)-.015*warp+.006*sin(6.*h+side.y),
                    h*2.06-.039*mass+.25*combStyle.w);
   vec2 crossing=textureLod(strandTile,lower,level+.34).rg-.5;
   float mixIn=smoothstep(-.23,.47,mass-.31*warp+.79*tufts.r);
   float scatter=mix(1.89*tufts.r+.23*mass,1.66*crossing.r-.067,mixIn);
   light=light*(.34+.66*(1.-fine))+body*fine*(scatter+.79*strand.r+.17*warp+.27*mass);
   fibreGlint.x+=body*fine*(.49*tufts.g+.36*crossing.g+.078*warp);
   fibreGlint.y*=1.+body*fine*clamp(2.1*tufts.r+.85*crossing.r+.46*mass,-.78,1.28);
   flowing=fine;
  }
  col*=max(.22,1.+light+(1.-.71*flowing)*(1.86*strand.r+.73*strand.g));
  if(t>1.5&&t<3.5){
   // Occlusion immediately under the elastic and the tucked-in coil.
   float band=dot(p.yz-vec2(95.,-124.),vec2(.739,.674));
   float shadow=t<2.5?spot(vec2(band*.129,0.)):1.-smoothstep(.12,.54,spread);
   if(t<2.5){
    float socket=smoothstep(9.,11.5,vHeadX.z)*smoothstep(94.,125.,-p.z);
    col*=1.-.36*socket*spot(vec2(p.x*.024,(p.y-109.)*.023));
   }
   fibreGlint.y*=1.-.78*shadow;
   return col*(1.-.46*shadow);
  }
  if(abs(combStyle.z)<.25){
   float knots=smoothstep(94.,125.,-p.z);
   col*=1.-.36*knots*spot(vec2(p.x*.024,(p.y-mix(109.,152.,step(.05,combStyle.z)))*.023));
   if(combStyle.z<.05){
    float gap=dot(p.yz-vec2(95.,-124.),vec2(.739,.674));
    col*=1.-.46*spot(vec2(gap*.129,0.))*smoothstep(102.,113.,-p.z);
   }
  }
  float freeTip=0.,fringe=0.;
  if(t>3.5){
   // At the edge of a subpixel strip an MSAA sample can be covered
   // while the pixel centre is outside. Decode the nearest strip and
   // clamp both coordinates before using them as blend weights.
   float strip=floor((t-3.5)*.5);
   float u=clamp(t-4.-2.*strip,0.,1.),v=clamp((vFinish.x-.59)/.18,0.,1.);
   float thread=u+.042*sin(6.*v+strip);
   float lock=grain(vec2(thread*16.+strip*23.,v*2.4));
   col*=1.+(.51*lock+.04-.15*abs(2.*u-1.))*fade;
   fibreGlint.x+=.053*sin(strip*7.31)*fade;
   fibreGlint.y*=1.+(.53*lock+.16)*fade;
   // The ends separate into fibres. Vary coverage across the width
   // and length to soften the outlines over the hairline beneath.
   if(strip<37.&&abs(combStyle.y)>.25){
    float edge=4.*u*(1.-u);
    float split=grain(vec2(thread*9.+strip,.95*v+.19*strip));
    fringe=1.-smoothstep(.15,.43,v);
    freeTip=smoothstep(-.084,.32,v+(.4*split+.33*lock)*fine)*(.21+.79*edge);
    tipSheen=1.-.83*fringe;
    col*=1.+fringe*max(-.48,.5*split-.12);
   }
   t=mix(.05,.6,v);
  }
  if(abs(combStyle.y)>.9){
   float part=partLine(p)+.44*sin(p.y*.38)+.27*sin(p.z*.84)+.6*strand.g;
   float brow=smoothstep(.08,.26,t)*smoothstep(9.,44.,p.z)*fade;
   float shade=1.-smoothstep(.85,5.5,abs(part));
   col*=1.-.31*shade*brow;
   float narrow=.39+.56*grain(vec2(p.y*.51,p.z*.31));
   float scalpLine=1.-smoothstep(.0,.41+narrow+.32*px,abs(part));
   // A narrow strip of irregular roots interrupts the long fibres on
   // either side of the part, with a little scalp visible in the gap.
   float roots=grain(vec2(.73*part,.58*p.z+.19*p.y+combStyle.w));
   float rootsMask=shade*smoothstep(-72.,34.,p.z)*fine;
   col=mix(col,hairTint*(.63+.41*roots+.39*strand.r),rootsMask*.79);
   col=mix(col,scalp*.33,scalpLine*brow*fine*narrow*clamp(.65+.45*roots,0.,1.));
   fibreGlint.y*=1.-.84*rootsMask;
  }
  float stubble=grain(vec2(cos(a)*123.+p.y*1.7,sin(a)*123.-p.y*1.1));
  vec3 clipped=hairTint*(.89+stubble*fine+.41*strand.r)+scalp*(.06+.066*stubble*fine);
  col=mix(col,clipped,crop*(.51+.35*shortSide));
  float low=1.-smoothstep(18.,84.,p.z);
  float boundary=.27+.14*low+.16*crop*low;
  if(t<boundary+.1){
   float root=1.-smoothstep(.073+.029*crop,boundary,t+.074*strand.g+.051*ribbon*fade);
   // The fine tips sit over the shaded forehead. Let only the skin
   // contribution inherit the local contact shadow.
   vec3 backing=hairBase(scalp*(.84+.16*crop-.12*fringe),p,fine,strand);
   col=mix(col,backing,root*(1.-.76*freeTip));
  }
  return col;
 }
`;
