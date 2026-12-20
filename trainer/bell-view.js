import * as T from 'three';

export const bellViews=['bellPair','bellInside','bellEnd','bellCore'];

// The sensorless controller sees one electrical cycle per pole pair per
// revolution. This is the ideal 12 V no-load value, not the PWM rate.
export function bellReadings(kit){
 const {spec,kv,poles}=kit.bell;
 const pairs=poles/2,rpm=kv*12;
 return {pairs,rpm,hz:rpm*pairs/60,
  estimate:spec.custom&&kv===16000||!!spec.nine&&kv===9000||
   !spec.custom&&!spec.nine&&!spec.parma&&!spec.doslot};
}

// Close-up finish only. The coefficient of the room reflection varies
// across a ground cylinder and across the individual steel laminations.
function finish(part,mm,owned){
 const core=part.name==='stator',wire=part.name==='stator-windings';
 const ground=part.name==='motor-spindle'||part.name==='rotor-bell';
 const magnets=part.name==='bell-magnets';
 if(!core&&!wire&&!ground&&!magnets)return;
 const m=part.material=part.material.clone();owned.push(m);
 if(magnets)m.color.set(0xb1a589);
 if(core)m.color.set(0x706f68);
 if(wire)m.color.set(0xa53b11);
 m.metalness=wire?.46:.63;m.roughness=ground?.29:.35;
 m.customProgramCacheKey=()=>part.name+'-bench';
 m.onBeforeCompile=shader=>{
  shader.uniforms.mmScale={value:mm};
  shader.vertexShader='varying vec3 turned; uniform float mmScale;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nturned=position*mmScale;');
  shader.fragmentShader='varying vec3 turned;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 reflected=reflect(-normalize(vViewPosition),normal);
   float strip=pow(abs(dot(reflected,normalize(vec3(.86,.42,.34)))),14.);
   float soft=pow(abs(dot(reflected,normalize(vec3(-.5,.82,.26)))),4.);
   float stockNoise=fract(sin(dot(floor(turned*vec3(33.,33.,85.)),vec3(5.17,23.3,8.35)))*2731.)-.5;
   outgoingLight*=.87+.22*soft+.063*stockNoise;
   outgoingLight+=mix(vec3(1.),diffuseColor.rgb,.53)*(.44*strip+.1*soft);
   ${core?`
    float crossSection=1.-smoothstep(.32,.61,abs(turned.z)/max(.001,length(turned.xy)));
    float sheets=turned.z*5.0;
    float fade=1.-smoothstep(.1,.55,fwidth(sheets));
    float edge=abs(fract(sheets)-.5);
    outgoingLight*=1.-fade*crossSection*(.48*smoothstep(.31,.47,edge)+.085*sin(sheets*6.283));
   `:''}
   ${ground?`
    float rings=34.*(turned.z+.08*length(turned.xy));
    outgoingLight*=1.+.065*sin(rings*6.283)*(1.-smoothstep(.22,.58,fwidth(rings)));
   `:''}
   #include <opaque_fragment>`);
 };
}

function shadow(x,r,group,owned){
 const geo=new T.RingGeometry(0,1,64,24).rotateX(-Math.PI/2);
 const pos=geo.attributes.position,tint=[];
 for(let i=0;i<pos.count;i++){
  const d=Math.hypot(pos.getX(i),pos.getZ(i));
  tint.push(0,0,0,.58*(1-T.MathUtils.smoothstep(d,.59,1)));
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(tint,4));
 const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
 const patch=new T.Mesh(geo,m);patch.position.set(x+.36,.014,.52);
 patch.scale.set(r+3,1,r+3.5);group.add(patch);owned.push(m,geo);
}

// Removable components share the race model's meshes, not its transforms.
// Work in physical millimetres even on stretched 1:32 shells. The dark
// stepped sockets are just stands for the two loose parts.
export function bellDisplay(car,mode){
 const shaft=car.getObjectByName('motor-assembly');
 const unit=car.scale.y>.01?car.scale.y:car.scale.y*1000;
 const group=new T.Group(),pair=mode==='bellPair',flip=mode==='bellEnd';
 const owned=[],stand=(color,metalness,roughness)=>{
  const m=new T.MeshStandardMaterial({color,metalness,roughness});
  owned.push(m);return m;
 };
 const base=stand(0x213249,.47,.37),insert=stand(0x121920,.17,.65);
 const edge=stand(0x87959d,.65,.26);
 const turn=(x,path,material)=>{
  const geo=new T.LatheGeometry(path.map(([r,y])=>new T.Vector2(r,y)),80);
  const part=new T.Mesh(geo,material);
  part.position.x=x;part.castShadow=true;group.add(part);owned.push(geo);
 };
 let focus=0;
 function mount(rotor){
  const piece=new T.Group();
  piece.name=rotor?'loose-bell':'loose-stator';
  const names=rotor?['armature','motor-spindle']:
   ['stator','stator-windings','stator-hub','motor-bearing','bearing-shield'];
  for(const node of shaft.children)if(names.includes(node.name)){
   const part=node.clone();
   if(part.name==='armature')part.rotation.z=.26;
   part.traverse(m=>{if(m.isMesh)finish(m,unit,owned)});
   piece.add(part);
  }
  piece.scale.setScalar(unit);
  piece.rotation.x=rotor&&!flip?-Math.PI/2:Math.PI/2;
  const pin=piece.getObjectByName('motor-spindle');
  const x=pair?(rotor?-9.2:9.2):0;
  const bounds=new T.Box3().setFromObject(piece,true);
  // Centre on the motor body. Leave room in the pedestal for whichever
  // end of the stepped shaft points down towards the work surface.
  const body=rotor?new T.Box3().setFromObject(piece.getObjectByName('armature'),true):bounds;
  const foot=Math.max(2.4,body.min.y-bounds.min.y+1);
  const r=Math.max(6.3,body.max.x+.82);
  piece.position.set(x,foot-body.min.y,0);
  group.add(piece);
  focus=Math.max(focus,foot+(body.max.y-body.min.y)*.61);
  shadow(x,r,group,owned);
  const hole=pin?1.36:1.65;
  turn(x,[[hole,0],[r-.18,0],[r,.18],[r,foot-.6],[r-.26,foot-.35],
   [hole,foot-.35],[hole,0]],base);
  turn(x,[[hole,foot-.35],[r-.31,foot-.35],[r-.31,foot-.09],
   [r-.41,foot],[hole,foot],[hole,foot-.35]],insert);
  turn(x,[[r,foot-1.24],[r+.025,foot-1.22],[r+.025,foot-1.03],[r,foot-1.01]],edge);
 }
 if(mode!=='bellCore')mount(true);
 if(pair||mode==='bellCore')mount(false);
 return {group,floor:0,focus,dispose(){for(const item of owned)item.dispose()}};
}
