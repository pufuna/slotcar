import {outerShoulder,shoulderBand} from './tyre-section.js';
import {drives} from './drive.js';

// The cut is perpendicular to travel through the
// rear axle. Mirror the diagram, not the numbers, on the left side.
export function archSection(id,tyres,side,fit){
 const {wheels,leftLoss,rightLoss}=tyres;
 const loss=side<0?leftLoss:rightLoss;
 const unit=drives[id].scale*1000;
 const {overlap,compression,fold,drop,gap,relief}=fit;
 const band=shoulderBand(wheels.wall,unit),remaining=1-loss/wheels.wall;
 const outside=overlap<=0,touch=!!compression;
 // A 0.1 mm clearance is barely two pixels in the general view.
 // Magnify both axes about the point on the rubber below the lip.
 const zoom=!outside&&Math.abs(gap)<.38?4:1,scale=21*zoom;
 const x=zoom===1?100-scale*overlap:78;
 const low=zoom===1?58+scale*relief:58;
 const y=low-scale*(gap+fold-drop);
 const edge=x+scale*overlap;
 const shoulder=outerShoulder.map(([d,h])=>[edge-scale*d*band,low+scale*(h*band*remaining-relief)]);
 // The physical lip stops at the rubber. The dashed extension shows
 // where the crease alone would put it if the tyre were removed.
 const guide=outside?'M100 '+y+'H'+x+' M100 '+(y-3)+'v6 M'+x+' '+(y-3)+'v6':
  touch?'M'+x+' '+y+'v'+(scale*(fold-drop)):
  'M'+x+' '+y+'V'+low+' M'+(x-3)+' '+low+'h6';
 return {
  diameter:2*(wheels.radius-loss),touch,
  label:touch?'Сжатие':outside?'Зазор сбоку':'Зазор сверху',
  value:touch?compression:outside?-overlap:gap,
  x,y,guide,zoom,
  foam:'M'+edge+' 110L'+shoulder.join('L')+'H-4V110Z',
  sheet:'M'+(x+Math.min(fit.inward/3,1)*(y+4))+' -4L'+x+' '+y
 };
}
