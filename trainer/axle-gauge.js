import {axleTravel,juniorEdge,juniorPost,juniorSpindle} from './fr4.js';

// ES-24U on the block. The cuts and the pinion size change where the
// tooth band sits on the boss. Read the fitted rim, not the collar,
// washer stack or the nominal centre of the gear.
export function axleReading(car,travel=0){
 const shaft=car.getObjectByName('rear-spindle');
 const stops=shaft?.userData.stops;
 if(!stops)return null;
 const bearing=car.getObjectByName('gear-bearing');
 const rim=bearing.getObjectByName('teeth');
 if(!rim.geometry.boundingBox)rim.geometry.computeBoundingBox();
 const face=bearing.position.z+rim.position.z+rim.geometry.boundingBox.min.z;
 const shift=axleTravel(stops,'playRest',travel);
 return {shift,washer:stops.drive-shift,wheel:stops.wheel+shift,
  // Axial projection of the moving teeth on the stationary board edge.
  board:face-juniorEdge-shift};
}

// Keep the stationary edge fixed on screen while the user moves the axle.
export function gaugeTarget(reading,board,axis){
 if(board)return {height:2.1,z:juniorEdge+(reading.board+reading.shift)/2,span:2.85};
 return {height:axis+.48,z:juniorPost.seat+juniorSpindle.bearing.lip,span:4.25};
}

// Dimension lines on the undistorted rear elevation only. The numbers
// stay in the two measurement buttons during arbitrary camera orbits.
export function drawAxleGauge(ctx,reading,board,top,scale){
 const {width:w,height:h}=ctx.canvas;
 const px=h*.0005/top;
 const gap=board?reading.board:reading.washer;
 const right=w*.5+(board?(gap+reading.shift)*.5*px:0);
 const left=right-gap*px;
 if(left<0||right>w)return;
 // At full zoom the washer's top is behind the header. Slide the
 // arrowheads down the two planes, keeping their axial positions.
 const y=Math.max(h*.24,h*.5-(board?.78:2.2)*px);
 const end=Math.max(y+8*scale,h*.5+(board?.08:-1.3)*px);
 const tail=21*scale;
 ctx.save();
 ctx.lineJoin=ctx.lineCap='round';
 for(const [color,line] of [['#fffdf4',4],['#07594d',1.8]]){
  ctx.strokeStyle=color;ctx.lineWidth=line*scale;
  ctx.beginPath();
  for(const [x,sign] of [[left,-1],[right,1]]){
   ctx.moveTo(x,y-5*scale);ctx.lineTo(x,end);
   ctx.moveTo(x+sign*tail,y);ctx.lineTo(x,y);
   for(const a of [-1,1]){
    ctx.moveTo(x+sign*7*scale,y+a*4*scale);ctx.lineTo(x,y);
   }
  }
  ctx.stroke();
 }
 ctx.restore();
}
