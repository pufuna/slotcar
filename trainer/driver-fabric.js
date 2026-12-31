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
  // Stretch across the kneecap and let fabric concertina at the back.
  float cap=smoothstep(31.,69.,p.z)*(1.-smoothstep(.0,.63,abs(level)));
  transformed.z+=vPlate*(.0028*cap-.0031*behind*wave);
 }
 #endif
`;

export const fabricMaterial=`
 // Eased ridges and their occluded valleys. Dimensions in millimetres,
 // measured in the garment's rest pose so creases follow the skinning.
 float ridge(float d,float w){
  float n=d/w;
  return exp(-n*n)-.77*exp(-(n-1.22)*(n-1.22));
 }
 float denimHeight=0.;
 vec3 denim(vec3 col,vec3 p,float px){
  float x=abs(p.x),y=p.y,z=p.z;
  float edge=max(.51,.68*px);
  float near=1.-smoothstep(.88,2.1,px);
  float detail=1.-smoothstep(2.,6.,px);
  float hip=smoothstep(-250.,-80.,y);
  float outside=smoothstep(83.,126.,x);
  float front=smoothstep(12.,64.,z),back=smoothstep(28.,80.,-z);
  float line=z+8.+8.*sin(y*.012);
  float hem=y+836.-21.*smoothstep(-4.,46.,z)-2.*smoothstep(12.,56.,-z)+2.4*sin(x*.066);
  float inner=seam(line+11.,1.4,edge)*(1.-outside)*(1.-hip);
  float side=seam(line,1.53,edge)*outside;
  float thread=seam(line+4.4,.74,edge)*outside;
  float waist=seam(y+29.+.094*z,1.5,edge);
  float stitch=seam(hem-3.1,.88,edge);
  vec2 uv=vec2(p.x+sign(p.x)*z*.76,y);
  float cloud=grain(uv*.041);
  float d=x-84.;
  float fade=spot(vec2((y+303.)/198.,(d+7.)/56.))*front;
  float lap=spot(vec2((y+456.)/60.,d/46.))*front;
  col*=1.+.42*fade+.25*lap+.17*cloud+.072*grain(uv*.24)*detail;
  // The broad contact shade follows the inside of each thigh.
  col*=1.-.53*spot(vec2(x/43.,(y+166.)/91.))*(1.-.47*front);
  // Oblique ridges start at the outer seam and bunch behind the knee.
  float crease=spot(vec2((y+442.)/66.,(z+37.)/57.));
  float ankle=spot(vec2((y+778.)/39.,z/64.));
  float pull=crease*(.48+vPlate)+.94*ankle;
  float fold=y*.117+x*.052+.035*z;
  col*=1.+pull*(.21*sin(fold)+.082*sin(fold*1.88));
  col*=1.+vPlate*(.12*front-.22*crease);
  // Fabric pulls from the sides of the kneecap towards the side seam.
  // Leave the loaded front under tension, bunch the unloaded back.
  float bendField=spot(vec2((y+443.)/85.,(d+7.)/79.));
  float shin=spot(vec2((y+679.)/111.,(d-10.)/78.));
  float driftY=y+442.+4.*cloud+sign(p.x)*6.;
  float flank=smoothstep(19.,55.,abs(d));
  float flare=driftY+.42*abs(d);
  float shear=ridge(flare-9.,9.)+.64*ridge(flare+17.,8.);
  float lengthwise=ridge(d+.105*(y+655.)+5.*cloud-21.,13.);
  denimHeight=detail*(1.9*shear*flank*bendField+1.54*shin*lengthwise*front
    +.66*side+.51*seam(hem,2.1,edge));
  if(detail>0.){
   float q=y+437.+2.8*cloud+sign(p.x)*5.;
   float bend=.5+.5*vPlate;
   float tuck=ridge(q+.39*d-3.,6.)+.79*ridge(q-.44*d+23.,7.)
      +.58*ridge(q-.12*d-25.,8.);
   float gather=ridge(y+777.+.32*d+.29*z+4.*cloud,5.6);
   float crumple=tuck*bend*(1.9*crease+.73*lap*flank)+1.57*ankle*gather;
   denimHeight+=detail*crumple;
   col*=1.+detail*(.19*crumple+.095*shear*flank*bendField);
   col*=1.-.19*seam(hem+5.,3.,edge)*detail;
  }
  if(hip>.0){
   // A single asymmetric fly, curved front pockets, yoke and patch pockets.
   float zipEdge=p.x-23.*smoothstep(-126.,-87.,y);
   float placket=seam(p.x,1.87,edge)+.69*seam(zipEdge,1.,edge);
   float opening=y+43.+.0049*(x-70.)*(x-70.)+.3*(x-70.);
   float pocket=seam(opening,2.2,edge)*smoothstep(72.,92.,x)*smoothstep(1.,37.,z);
   float ox=abs(x-85.);
   float lower=y+151.-.44*ox;
   float upper=y+63.+.045*x;
   float bound=max(ox-47.,max(upper,-lower));
   float patchMask=back*(1.-smoothstep(-1.,1.,bound));
   float piping=back*(seam(bound,1.65,edge)+.68*seam(bound+4.7,.76,edge));
   float yoke=y+62.-x*.167;
   float seat=seam(yoke,1.36,edge)+seam(p.x,1.62,edge);
   col*=1.+hip*(.082*patchMask-.54*pocket-.46*piping-.4*placket*front-.4*seat*back-.31*waist);
   thread+=pocket*.82+patchMask*seam(bound+5.9,.8,edge)
       +hip*(front*seam(zipEdge-2.8,.72,edge)+back*seam(yoke-3.,.78,edge));
   float whisker=spot(vec2((x-79.)/68.,(y+155.)/56.))*front;
   float drift=y+148.+cloud*4.3+6.*sign(p.x);
   float drag=ridge(drift+.23*d,8.)+.77*ridge(drift-.19*d+26.,7.)+.64*ridge(drift-.32*d-21.,6.);
   col*=1.+.33*whisker*drag*detail;
   denimHeight+=detail*(1.7*whisker*drag+.89*patchMask+.53*placket*front+.52*seat*back-.35*pocket);
  }
  // Fade individual twill threads and stitch spacing before they alias.
  float yarn=grain(uv*vec2(1.3,.51));
  float twill=sin(dot(uv,vec2(2.84,1.82)));
  col*=1.-.39*(side+inner)-.31*seam(hem,1.68,edge)+.24*near*yarn
    +.073*twill*(1.-smoothstep(.44,.94,px));
  float seamLight=thread*(.66+.34*near*cos(y*1.45))+stitch*(.71+.29*near*sin(x*1.4));
  return col+vec3(.069,.048,.029)*seamLight*detail;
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
   float tab=rise-rim;
   float toeCap=seam(z-174.+.012*x*x,.82,edge)*smoothstep(34.,49.,y);
   col*=1.-.54*toeCap;
   col+=vec3(.11)*seam(z-177.+.012*x*x,.5,edge)*smoothstep(34.,49.,y)*(.51+.49*cos(x*1.65))*fine;
   float strip=smoothstep(50.,61.,z)*(1.-smoothstep(134.,145.,z))*smoothstep(29.,47.,y);
   float shadow=seam(z-62.-14.*row,6.,edge+2.)*smoothstep(14.,21.,rise)*strip;
   col*=1.-.33*shadow-.41*seam(tab+8.,1.,edge)*strip;
   float stitch=seam(abs(tab)-7.,.45,edge)*strip;
   col+=vec3(.11)*stitch*(.6+.4*cos(1.6*z))*fine;
   // Tongue under the crossing strands and the knot.
   float line=abs(z-69.-14.*clamp(floor((z-62.)/14.),0.,4.));
   float lacing=seam(line-rise*7./rim,3.,edge+1.);
   col*=1.-.58*lacing*strip*(1.-smoothstep(-2.,4.,tab))
          -.26*(1.-smoothstep(10.,32.,length(vec2(rise,z-62.))))*light;
   float eyelets=1.-smoothstep(2.6,4.1,ring);
   float collar=smoothstep(29.,52.,y);
   col*=1.-.81*eyelets*collar;
   col+=vec3(.21,.22,.24)*seam(ring-3.21,.66,edge)*collar*fine;
   float tape=abs(y-42.-.126*z);
   float panelSide=smoothstep(-42.,-29.,z)*(1.-smoothstep(56.,97.,z))*quarter;
   float piping=seam(tape,3.8,edge)*panelSide;
   float back=1.-smoothstep(-73.,-58.,z);
   float patchMask=seam(y-60.,4.,edge)*back;
   float tabEdge=seam(abs(p.x)-11.,.7,edge)*smoothstep(41.,56.,y)*back;
   col*=1.-.49*tabEdge-.25*seam(y-77.,.91,edge)*back;
   float rimLight=seam(abs(y-60.)-6.,.5,edge)*back;
   col+=vec3(.085)*rimLight*fine;
   col=mix(col,teamAccent*.72,max(.83*piping,patchMask));
   float join=seam(facing+5.,.66,edge)*mesh*quarter
     +seam(heel,.58,edge)+seam(toe,.65,edge)*smoothstep(137.,163.,z)*quarter;
   float seamBand=seam(tape-6.,.56,edge)*panelSide;
   col+=vec3(.097)*(join+seamBand)*(.5+.5*abs(sin(z*1.54+y*.7)))*fine;
  }else if(surface> -17.5){
   float grooves=seam(mod(z+8.,14.)-7.,1.05,edge);
   float heel=smoothstep(66.,76.,-z);
   float lift=5.*heel+13.*smoothstep(137.,210.,z);
   float stripe=seam(y-14.-lift,.86,edge);
   float lip=seam(y-(24.-7.*smoothstep(0.,128.,z))-lift,.61,edge);
   float flex=1.-smoothstep(7.,11.,y-heel*5.);
   col*=1.-.34*stripe-.25*lip-.49*grooves*flex+.091*grain(p.zy*1.8)*fine;
  }else{
   col*=1.+.27*fine*sin(p.x*2.44+p.z*.7)*cos(p.z*2.5-p.x);
  }
  return col;
 }`;
