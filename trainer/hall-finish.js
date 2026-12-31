import * as T from 'three';

// Trace the two table levels once when loading a venue. The reflection ray
// can pass below the bridge and through a gap between straights. A single
// filled outline or the floor light map would close both openings.
export function deckMask({road,halfDeck},sx,sz){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=384;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='black';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.setTransform(canvas.width/(18*sx),0,0,canvas.height/(14*sz),canvas.width/2,canvas.height/2);
 ctx.lineWidth=2*halfDeck;ctx.lineJoin='round';ctx.lineCap='butt';
 ctx.globalCompositeOperation='lighter';
 for(const high of [false,true]){
  ctx.beginPath();
  let active=false;
  for(let i=0;i<road.length;i++){
   const a=road[i],b=road[(i+1)%road.length];
   if(((a.y+b.y)*.5>.075)!==high){active=false;continue}
   if(!active)ctx.moveTo(a.x,a.z);
   ctx.lineTo(b.x,b.z);active=true;
  }
  ctx.strokeStyle=high?'#00ff00':'#ff0000';ctx.stroke();
 }
 const texture=new T.CanvasTexture(canvas);
 texture.flipY=false;
 return texture;
}

// There is no second scene render. Sample the footprint along the reflected
// view ray at two typical underside heights. The mip level approximates the
// growing reflection cone over the distance to the underside.
export const reflectedTable=`
 uniform sampler2D deckMask;
 uniform vec3 fascia;
 vec3 floorLight(vec3 point,vec3 r,vec3 lamps){
  vec2 slope=r.xz/max(.015,r.y);
  vec2 scale=1./(vec2(18.,14.)*hallScale);
  vec2 low=(point.xz+(-.072-point.y)*slope)*scale+.5;
  vec2 high=low+.16*slope*scale;
  float blur=clamp(1.75+log2(1./max(.16,r.y)),1.75,4.);
  vec2 ground=textureLod(deckMask,low,blur).rg;
  vec2 bridge=textureLod(deckMask,high,blur).rg;
  float shade=max(ground.x,bridge.y);
  float edge=max(0.,max(bridge.x,bridge.y)-ground.x);
  return mix(lamps,vec3(.034,.031,.029),.94*shade)+fascia*edge*.29;
 }
`;

// One index for the full width so lines on opposite sides meet even on
// very tight turns. Keep the start stripe and the lap seam between joints.
export function panelCount(length){
 return Math.max(1,Math.round(length/1.82));
}
