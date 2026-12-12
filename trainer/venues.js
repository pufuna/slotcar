// Provisional tracing from oblique event photos. Coordinates describe tangent
// intersections [x,z,radius] in a plan seen from the driver's side (+Z).
// Distances, directions and bridge heights need field measurements.
export const venues=[
 {id:'ufa',city:'Уфа',name:'Станция юных техников',length:36.5,address:'Бакалинская, 64',
  wall:0x809dc5,rail:0x171b22,surface:'#b8b8b9',floor:'#c2beb6',sign:'СТАНЦИЯ ЮНЫХ ТЕХНИКОВ'},
 {id:'orsk',city:'Орск',name:'Дворец пионеров',length:49.9,address:'Кубок России · 2012',
  rail:0x1548af,surface:'#c0b9a7',wall:0x547e69,floor:'#955b36',sign:'КУБОК РОССИИ',
  // The driver bank follows the windows. The first span crosses above
  // the return from the large right-hand hairpin (2012 Cup, photo 8).
  over:0,stationX:-1.35,points:[[-1.35,2.4],[3.18,2.4,1.09],[3.18,.74,1.09],
   [1.52,-.65,1.05],[1.52,-2.14,.97],[4.08,-2.14,1.09],[4.77,-1.47,.84],
   [6.1,-1.47,.96],[6.1,.88,1.03],[4.83,.88,.86],[3.91,.51,.92],
   [-.52,.51,1.25],[-.52,-2.14,1.05],[-2.45,-2.14,.86],[-2.45,.59,.9],
   [-4.26,.59,.7],[-4.26,-2.14,.74],[-6.85,-2.14,1.12],[-6.85,2.4,1.1]]},
 {id:'anaconda',city:'Санкт-Петербург',name:'Анаконда',length:57,address:'Китеж плюс',
  rail:0x243b62,surface:'#a7a5a1',wall:0x28588b,floor:'#144e93',sign:'АНАКОНДА',
  // View from the gym entrance: the pilot straight is on the right.
  // Two lobes near the entrance, diagonal bend at the far end, then
  // the transverse S on the bridge over the inner return.
  over:1,stationX:1.55,points:[[3.9,3.06],[8.42,3.06,1.15],[8.42,1.25,.86],
   [7.05,.26,.81],[7.05,-.72,.79],[8.21,-1.36,.74],[8.21,-3.12,.93],
   [6.32,-3.12,1.5],[3.55,1.12,.93],[2.06,1.12,.76],[2.06,-.53,1.04],
   [-.64,-1.18,1.55],[-3.63,-1.48,1.7],[-4.87,-1.06,1.32],[-7.73,-1.06,1.04],
   [-7.73,-3.19,1.06],[-5.58,-3.19,1.21],[-4.36,-2.78,1.25],[-.47,-2.78,.79],
   [-.47,-1.62,.92],[-1.64,-.14,1.28],[-1.64,1.4,.86],
   [-5.46,1.4,1.03],[-7.74,1.13,.85],[-7.74,3.06,.94],
   [-6.25,3.06,.85],[-5.36,2.75,.95],[-4.19,3.06,1.26]]},
 {id:'kuznetsk',city:'Кузнецк',name:'Центр детского творчества',length:42.5,address:'Белинского, 11',
  rail:0x64b22d,surface:'#9f9e9d',wall:0xe9ded0,floor:'#ac8250',sign:'ЦЕНТР ДЕТСКОГО ТВОРЧЕСТВА',
  // The start is towards the bridge end of the window-side straight.
  // A kink leads into the broad end loop, then two switchbacks and
  // a lower straight between the columns. The last bend is elevated.
  over:1,stationX:.32,points:[[-1.85,2.21],[3.4,2.21,.86],[4.32,1.6,.91],
   [5.18,1.96,1.04],[6.39,1.96,.83],[6.39,-.07,1.13],[4.48,-.07,1.56],
   [2.89,.71,1],[1.64,.71,.99],[1.64,-2.38,.88],[-.12,-2.38,.69],
   [-.12,-.75,.72],[-1.39,-.75,.72],[-2.1,-1.09,.97],
   [-6.92,-1.09,.8],[-6.92,-2.7,.78],[-3.24,-2.7,1.05],
   [-3.24,.77,.79],[-5.09,.77,.72],[-5.09,2.21,.72]]},
 {id:'umelets',city:'Уфа',name:'Умелец',length:42.49,address:'Тухвата Янаби, 53',
  rail:0xb8a684,surface:'#ede3c1',wall:0xa37e60,floor:'#854d32',sign:'ЦДТ «УМЕЛЕЦ»',
  // Gallery side: sweeping double bend into a narrow end hairpin,
  // then the elevated inside loop and the diagonal underneath.
  over:0,stationX:-.9,points:[[-2.15,2.32],[2.83,2.32,.75],[2.83,.87,1.22],
   [5.13,-.54,2.18],[6.75,-.54,.8],[6.75,-2.14,.8],
   [5.39,-2.14,1.19],[4.06,-1.53,1.25],[2.69,-2.25,1.24],
   [1.71,-2.25,.88],[.46,.63,.94],[-3.07,.63,1.35],
   [-3.07,-2.24,1.35],[-.51,-2.24,.77],[-.51,-.69,.77],
   [-3.46,-.69,1.25],[-5.4,-2.02,1.13],[-6.94,-2.02,1.17],
   [-6.94,1.93,1.07],[-5.42,1.93,.89],[-4.38,1.36,.64],[-3.88,2.32,.69]]}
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
