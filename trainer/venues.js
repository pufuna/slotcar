// Provisional tracing from oblique event photos. Coordinates describe tangent
// intersections [x,z,radius] in a plan seen from the driver's side (+Z).
// Distances, directions and bridge heights need field measurements.
export const venues=[
 {id:'ufa',city:'Уфа',name:'Станция юных техников',length:36.5,address:'Бакалинская, 64',
  wall:0x809dc5,rail:0x171b22,surface:'#b8b8b9',floor:'#c2beb6',sign:'СТАНЦИЯ ЮНЫХ ТЕХНИКОВ'},
 {id:'orsk',city:'Орск',name:'Дворец пионеров',length:49.9,address:'Кубок России · 2012',
  rail:0x1548af,surface:'#c0b9a7',wall:0x547e69,floor:'#955b36',sign:'КУБОК РОССИИ',
  over:0,points:[[0,2.65],[4,2.65,1.3],[4,-.92,1.22],[.45,-.92,.8],[.45,-2.62,.8],
   [6.8,-2.62,1.6],[8.52,-1,1.4],[8.52,.88,.86],[6.68,.88,.86],[6.68,-.91,.73],
   [5.26,-.91,.68],[5.26,.91,.72],[-1.95,.91,.91],[-1.95,-2.62,.78],[-3.61,-2.62,.8],
   [-3.61,-.87,.75],[-5.21,-.87,.78],[-5.21,-2.62,.83],[-8.5,-2.62,.88],
   [-8.5,-.77,.86],[-6.84,-.77,.74],[-6.84,2.65,1.02]]},
 {id:'anaconda',city:'Санкт-Петербург',name:'Анаконда',length:57,address:'Китеж плюс',
  rail:0x243b62,surface:'#a7a5a1',wall:0x28588b,floor:'#144e93',sign:'АНАКОНДА',
  over:1,points:[[0,3.3],[6.4,3.3,.96],[6.4,.75,.9],[8.3,.75,.83],[8.3,-1.13,.91],
   [4.52,-1.13,1.04],[4.52,1.37,.86],[2.65,1.37,.9],[2.65,-2.98,.8],
   [1.01,-2.98,.8],[1.01,-.68,1.1],[-4.7,-.68,1.2],[-6.03,-1.3,1.14],
   [-8.4,-1.3,.98],[-8.4,-3.3,.98],[-5.7,-3.3,1.18],[-4.6,-2.65,.88],
   [-1.52,-2.65,.92],[-1.52,1.46,1.0],[-8.39,1.46,.88],[-8.39,3.3,.88],
   [-6.18,3.3,.98],[-5.42,2.87,.86],[-4.27,3.3,1.08]]},
 {id:'kuznetsk',city:'Кузнецк',name:'Центр детского творчества',length:42.5,address:'Белинского, 11',
  rail:0x64b22d,surface:'#9f9e9d',wall:0xe9ded0,floor:'#ac8250',sign:'ЦЕНТР ДЕТСКОГО ТВОРЧЕСТВА',
  over:0,points:[[0,2.6],[4.2,2.6,1.1],[5.45,1.68,1.07],[7.12,1.68,.79],[7.12,.02,.79],
   [2.4,.02,.96],[2.4,-2.6,.79],[.75,-2.6,.79],[.75,-.03,.79],[-.91,-.03,.79],
   [-.91,-2.6,.79],[-4.35,-2.6,.91],[-4.35,1.0,.88],[-6.65,1.0,.82],
   [-6.65,-.75,.85],[-2.63,-.75,.81],[-2.63,2.6,.83]]},
 {id:'umelets',city:'Уфа',name:'Умелец',length:42.49,address:'Тухвата Янаби, 53',
  rail:0xb8a684,surface:'#ede3c1',wall:0xa37e60,floor:'#854d32',sign:'ЦДТ «УМЕЛЕЦ»',
  over:1,points:[[0,2.75],[3.7,2.75,.76],[3.7,1.3,1.26],[5.15,-.35,1.36],
   [6.85,-.35,.72],[6.85,-1.88,.75],[4.75,-1.88,.92],[3.6,-.65,.83],
   [2.24,-.65,.73],[2.24,-2.5,.87],[-1.83,-2.5,.73],[-1.83,-.96,.73],
   [.55,-.96,.93],[.55,1.02,.92],[-4,1.02,.91],[-5.3,-.32,.93],[-6.78,-.32,.78],
   [-6.78,-2.0,.82],[-3.85,-2.0,.92],[-3.85,2.75,.76]]}
];

// Circular fillets have a common tangent with the connecting straights.
export function rounded(points){
 const path=[];
 for(let i=0;i<points.length;i++){
  const [x,z,r]=points[i];
  if(!r){path.push([x,z]);continue}
  const [ax,az]=points[i-1],[bx,bz]=points[(i+1)%points.length];
  const a=Math.atan2(z-az,x-ax),b=Math.atan2(bz-z,bx-x);
  const turn=Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const d=r*Math.tan(Math.abs(turn)/2),sr=r*Math.sign(turn);
  const cx=x-d*Math.cos(a)-sr*Math.sin(a),cz=z-d*Math.sin(a)+sr*Math.cos(a);
  const steps=Math.ceil(Math.abs(turn)*r/.007);
  for(let j=0;j<=steps;j++){
   const angle=a+turn*j/steps;
   path.push([cx+sr*Math.sin(angle),cz-sr*Math.cos(angle)]);
  }
 }
 return path;
}
