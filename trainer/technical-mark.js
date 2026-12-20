import * as T from 'three';

// §2.3.6. Centres and printable rectangles in the unscaled frame's
// own coordinates. The two slimmest G-7 plates have only a 4 mm spine.
// The third value is the lower face of the sheet, before tyre wear.
const junior24=(x)=>[x,-34,.8,19,8];
const prod32={c1:[-2,-33.5,1.0667,19,8],c5:[-2,-33.5,1.0667,19,8],parma:[-14.5,-33.5,1.0667,19,8]};
const pan=[-27,-33.25,.8,19,8];
const marks={
 g7:{wide:[-12,0,.8,13,3.55],m531r:[-14,0,.8,13,3.55],narrow:[34,0,.8,14,6]},
 es24:{horky:[-31,-28,.845,14,6],dubick:[-25,-25.75,.845,10,4.4],h16:[-13.5,-22.75,.845,16,7]},
 es32:{horky:[-28,-31,.845,19,8],dubick:[12.5,-2.5,.845,19,8],genesis:[-18,-34,.845,19,8],salon:[15,0,.845,19,8]},
 junior24:{one:junior24(-25.5),split:junior24(-25.5),kolhoza:junior24(-21)},
 prod24:{c26:pan,c95:pan,c26t:pan,c25:[-27,-31.5,.8,19,8],champion:[-5.5,-33.5,.8,19,8],flexi2:[13,-34,.8,19,8]},
 prod32,junior32:prod32,
 f132:{horky:[-3,-20,.845,19,8],dubick:[15,0,.845,19,8],mack:[-20,-20,.845,19,8]}
};

function print(number,bottom){
 const canvas=document.createElement('canvas');
 canvas.width=bottom?512:320;canvas.height=224;
 const pen=canvas.getContext('2d'),width=canvas.width;
 pen.fillStyle='#fff9e7';
 pen.beginPath();pen.moveTo(12,14);pen.lineTo(width-7,7);
 pen.lineTo(width-11,208);pen.lineTo(7,215);pen.closePath();pen.fill();
 pen.fillStyle='#171a22';pen.font='italic 900 184px Arial, sans-serif';pen.textAlign='center';
 pen.fillText(String(number),bottom?135:154,177,bottom?208:242);
 if(bottom){
  // An invented blue inspection flourish, no personal name or signature.
  pen.lineCap='round';pen.lineJoin='round';pen.lineWidth=9;pen.strokeStyle='#12358a';
  pen.beginPath();pen.moveTo(264,81);pen.quadraticCurveTo(307,39,365,52);
  pen.moveTo(329,43);pen.lineTo(286,173);pen.lineTo(373,52);pen.lineTo(345,152);
  pen.lineTo(440,64);pen.quadraticCurveTo(348,122,417,148);
  pen.bezierCurveTo(482,176,505,57,445,118);pen.lineTo(269,165);pen.stroke();
 }
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

// Apply ink to the actual sheet, without adding a plate in the clearance
// gauge. All transforms are mesh-local, including mirrored anglewinders.
function apply(mesh,number,[x,z,y,w,h],bottom){
 const mat=mesh.material,compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
 const map=print(number,bottom);
 const area=new T.Vector4(x,z,1/w,(bottom?mesh.parent.scale.z:-1)/h);
 mat.customProgramCacheKey=()=>key+(bottom?'-checked-under':'-checked-shell');
 mat.onBeforeCompile=shader=>{
  compile.call(mat,shader);
  shader.uniforms.controlMark={value:map};
  shader.uniforms.controlArea={value:area};
  shader.uniforms.sheetY={value:y};
  shader.vertexShader='varying vec3 checkPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n checkPoint=position;');
  shader.fragmentShader='varying vec3 checkPoint;uniform sampler2D controlMark;uniform vec4 controlArea;uniform float sheetY;\n'+
   shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 markUV=(checkPoint.xz-controlArea.xy)*controlArea.zw+.5;
   vec4 ink=texture2D(controlMark,markUV);
   float mask=ink.a*step(max(abs(markUV.x-.5),abs(markUV.y-.5)),.5)*${bottom?'step(abs(checkPoint.y-sheetY),.003)':'step(sheetY,checkPoint.y)'};
   outgoingLight=mix(outgoingLight,ink.rgb*(.85+.15*min(outgoingLight,vec3(1.))),mask);
   #include <opaque_fragment>`);
 };
 mat.addEventListener('dispose',()=>map.dispose());
}

export function markModel(car,id,frame,number){
 if(!Number.isInteger(number)||number<1||number>40)return;
 const metal=car.getObjectByName('chassis');
 const place=marks[id][frame]??Object.values(marks[id])[0];
 const [x,z,y]=place;
 // Pick the actual frame batch (alloys vary with the selected frame).
 metal.updateWorldMatrix(true,true);
 const ray=new T.Raycaster(new T.Vector3(x,-1,z).applyMatrix4(metal.matrixWorld),
  new T.Vector3(0,1,0).transformDirection(metal.matrixWorld));
 const hit=ray.intersectObjects(metal.children.filter(m=>m.userData.frameCount),false)
  .find(h=>h.faceIndex*3<h.object.userData.frameCount&&Math.abs(metal.worldToLocal(h.point).y-y)<.003);
 if(!hit)throw Error('Нет места для маркировки '+id+' '+frame);
 const formula=id==='f132',shell=car.getObjectByName(formula?'base-coat':id+'-lexan');
 const hood=formula?[10,-17,11,10,6.5]:[30,-26,1,14,10];
 apply(shell,number,hood,false);
 // A frame and motor can share one alloy. Keep ink out of the motor's
 // shader, which uses a different origin and may spin with the armature.
 const sheet=hit.object;
 let shared=false;
 car.traverse(part=>{if(part!==sheet&&part.material===sheet.material)shared=true});
 if(shared)sheet.material=sheet.material.clone();
 apply(sheet,number,place,true);
 car.userData.entry=number;
 car.userData.marks={hood,place};
}
