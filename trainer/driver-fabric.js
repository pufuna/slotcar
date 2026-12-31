// Rest coordinates stay attached to each piece of fabric as the
// driver bends. Suppress weave and stitches below their projected size.
// The two skin matrices at the knee already contain the thigh and shin
// rotations. Their relative angle drives both the silhouette of the fold
// and its shading, with no additional uniform or per-frame mesh update.
export const kneeFold=`
 #ifdef USE_SKINNING
 if(finish.z== -15.&&position.y<-.35&&position.y>-.521){
  vec3 thighAxis=normalize(boneMatX[1].xyz);
  vec3 shinAxis=normalize(boneMatY[1].xyz);
  float flex=smoothstep(.008,.079,1.-dot(thighAxis,shinAxis));
  vec3 p=position*1000.;
  float behind=1.-smoothstep(-52.,18.,p.z);
  float level=(p.y+432.)/72.;
  float tuck=1.-smoothstep(.24,1.,abs(level));
  float wave=sin(p.y*.117+abs(p.x)*.052+.035*p.z);
  vPlate=flex*tuck;
  transformed.z-=.0038*vPlate*behind*wave;
 }
 #endif
`;

export const fabricMaterial=`
 vec3 denim(vec3 col,vec3 p,float px){
  float x=abs(p.x),y=p.y,z=p.z;
  float edge=max(.51,.68*px);
  float near=1.-smoothstep(.88,2.1,px);
  float hip=smoothstep(-250.,-80.,y);
  float outside=smoothstep(83.,126.,x);
  float line=z+8.+8.*sin(y*.012);
  float hem=y+825.-13.*smoothstep(-4.,46.,z)-8.*smoothstep(12.,56.,-z)+2.4*sin(x*.066);
  float inner=seam(line+11.,1.4,edge)*(1.-outside);
  float side=seam(line,1.53,edge)*outside;
  float thread=seam(line+4.4,.74,edge)*outside;
  float fly=abs(x-12.*smoothstep(-94.,-57.,y));
  float zip=seam(fly,1.,edge)*smoothstep(-106.,-86.,y)*smoothstep(54.,88.,z);
  float waist=seam(y+29.+.094*z,1.5,edge);
  float stitch=seam(hem-3.1,.88,edge);
  float fade=spot(vec2((y+302.)/205.,(x-94.)/54.))*smoothstep(11.,74.,z);
  vec2 uv=vec2(p.x+sign(p.x)*z*.76,y);
  col*=1.+.22*fade+.13*grain(uv*.053)+.062*grain(uv*.24);
  // Shallow diagonal creases wrap the loaded knee and ankle.
  float crease=spot(vec2((y+442.)/58.,(z+33.)/52.));
  float pull=crease*(.48+vPlate)+.83*spot(vec2((y+782.)/34.,z/64.));
  float fold=y*.117+x*.052+.035*z;
  col*=1.+pull*(.17*sin(fold)+.064*sin(fold*1.88));
  col*=1.+vPlate*(.14*smoothstep(9.,53.,z)-.18*crease);
  // Welt and piping of the front pocket, patch pocket at the rear.
  if(hip>.0){
   float opening=y+49.+.94*(x-102.);
   float pocket=seam(opening,2.6,edge)*smoothstep(78.,95.,x)*smoothstep(1.,37.,z);
   float ox=abs(x-85.);
   float lower=y+151.-.44*ox;
   float upper=y+54.+.084*x;
   float bound=max(ox-47.,max(upper,-lower));
   float back=smoothstep(46.,89.,-z);
   float patchMask=back*(1.-smoothstep(-1.,1.,bound));
   float piping=back*(seam(bound,1.65,edge)+.68*seam(bound+4.7,.76,edge));
   col*=1.+hip*(.082*patchMask-.44*pocket-.38*piping-.29*zip-.31*waist);
   thread+=pocket*.82+patchMask*seam(bound+5.9,.8,edge);
  }
  float grainy=grain(uv*1.6)+.34*sin(dot(uv,vec2(2.84,1.82)));
  col*=1.-.39*(side+inner)-.31*seam(hem,1.68,edge)+.139*near*grainy;
  float seamLight=thread*(.66+.34*cos(y*1.45))+stitch*(.71+.29*sin(x*1.4));
  return col+vec3(.052,.039,.028)*seamLight*(.65+.35*near);
 }

 vec3 sneaker(vec3 col,vec3 p,float surface,float px){
  float edge=max(.29,.64*px),fine=1.-smoothstep(.43,1.48,px);
  float x=abs(p.x),y=p.y,z=p.z;
  if(surface> -16.5){
   float quarter=smoothstep(20.,36.,x);
   float toe=y-36.-.078*(z-178.);
   float heel=z+43.-.23*(y-42.);
   float facing=z*.441+y-104.;
   float panel=1.-smoothstep(-2.,6.,heel);
   float mesh=smoothstep(22.,38.,z)*(1.-smoothstep(155.,175.,z));
   float light=smoothstep(45.,74.,y);
   float tongue=mesh*(1.-smoothstep(19.,34.,x))*light;
   float band=(1.-smoothstep(0.,8.,toe))*(smoothstep(119.,152.,z));
   float material=max(band,max(panel,1.-smoothstep(-8.,1.,abs(facing)-7.)));
   vec2 weave=vec2(p.x+p.z,p.y+.51*p.z);
   float pores=smoothstep(.33,.86,sin(2.7*weave.x)*cos(3.*weave.y));
   col*=1.+.36*tongue+.19*material+.22*grain(weave*.72)*fine;
   col*=1.-.53*pores*fine*(1.-material);
   // Eyelets follow the same five pairs of crossed laces as the last.
   // The two facings curve differently around the instep and medial arch.
   float row=clamp(floor((z-55.)/14.),0.,5.);
   float rise=abs(p.x-5.*vPlate);
   float inset=step(0.,-p.x*vPlate)*4.2*(1.-smoothstep(54.,107.,z));
   float rim=24.+1.4*row-inset;
   float ring=length(vec2((rise-rim)*1.25,z-62.-14.*row));
   float eyelets=1.-smoothstep(3.,4.7,ring);
   float collar=smoothstep(29.,52.,y);
   col*=1.-.81*eyelets*collar;
   col+=vec3(.21,.22,.24)*seam(ring-3.37,.68,edge)*collar*fine;
   float tape=abs(y-42.-.126*z);
   float panelSide=smoothstep(-42.,-29.,z)*(1.-smoothstep(56.,97.,z))*quarter;
   float piping=seam(tape,3.8,edge)*panelSide;
   float patchMask=seam(y-60.,4.,edge)*(1.-smoothstep(-72.,-57.,z));
   col=mix(col,teamAccent*.72,max(.83*piping,patchMask));
   float join=seam(facing+5.,.66,edge)*mesh*quarter
     +seam(heel,.58,edge)+seam(toe,.65,edge)*smoothstep(137.,163.,z);
   float seamBand=seam(tape-6.,.56,edge)*panelSide;
   col+=vec3(.097)*(join+seamBand)*(.5+.5*abs(sin(z*1.54+y*.7)))*fine;
  }else if(surface> -17.5){
   float grooves=seam(mod(z+8.,14.)-7.,1.05,edge);
   float heel=smoothstep(66.,76.,-z);
   float stripe=seam(y-14.-.12*max(z-125.,0.),.86,edge);
   float flex=1.-smoothstep(7.,11.,y-heel*5.);
   col*=1.-.29*stripe-.47*grooves*flex+.091*grain(p.zy*1.8)*fine;
  }else{
   col*=1.+.21*fine*sin(p.x*3.1)*cos(p.z*2.7);
  }
  return col;
 }`;
