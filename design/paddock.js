// Lighter iteration of the Paddock layout. The track outline is the Orsk
// centreline in plan, sampled every 18 points from trainer/track.js.
export const daylight=[
 {name:'Коралл',dark:'#FFFAF4',card:'#F1EAE2',ink:'#282322',muted:'#675F5A',accent:'#CC3927',on:'#FFFFFF',second:'#08735F',r:10},
 {name:'Кобальт',dark:'#F2F7FF',card:'#DFEAFB',ink:'#122742',muted:'#455F7B',accent:'#1756D8',on:'#FFFFFF',second:'#006A74',r:6},
 {name:'Мята',dark:'#F2FBF6',card:'#DDEFE6',ink:'#102F2C',muted:'#446963',accent:'#00705A',on:'#FFFFFF',second:'#933F1E',r:14}
];
export const outline='M3.70 15.61L4.22 15.61L4.74 15.61L5.26 15.61L5.78 15.61L6.30 15.61L6.82 15.61L7.34 15.61L7.86 15.61L8.38 15.61L8.90 15.61L9.42 15.61L9.94 15.61L10.46 15.61L10.98 15.61L11.50 15.61L12.02 15.61L12.54 15.61L13.06 15.61L13.58 15.61L14.10 15.61L14.62 15.61L15.14 15.61L15.66 15.61L16.18 15.61L16.70 15.57L17.14 15.32L17.42 14.88L17.46 14.37L17.37 13.86L17.17 13.38L16.89 12.94L16.57 12.53L16.25 12.12L15.93 11.71L15.61 11.30L15.36 10.85L15.29 10.34L15.33 9.82L15.58 9.37L16.01 9.09L16.52 9.03L17.03 9.14L17.54 9.26L18.04 9.37L18.55 9.51L19.03 9.70L19.51 9.89L20.02 10.00L20.52 9.89L20.99 9.67L21.50 9.58L22.02 9.65L22.49 9.86L22.88 10.20L23.16 10.64L23.29 11.14L23.28 11.66L23.11 12.15L22.81 12.57L22.40 12.89L21.91 13.07L21.40 13.10L20.88 13.04L20.36 12.97L19.85 12.90L19.33 12.83L18.82 12.76L18.30 12.69L17.79 12.63L17.27 12.63L16.75 12.63L16.23 12.63L15.71 12.63L15.19 12.63L14.67 12.63L14.15 12.63L13.63 12.63L13.10 12.63L12.58 12.63L12.06 12.63L11.55 12.54L11.10 12.30L10.74 11.92L10.53 11.45L10.48 10.93L10.48 10.41L10.48 9.89L10.38 9.38L10.12 8.94L9.72 8.60L9.24 8.42L8.72 8.41L8.23 8.58L7.82 8.89L7.55 9.33L7.43 9.84L7.43 10.36L7.43 10.88L7.34 11.39L7.08 11.83L6.67 12.14L6.17 12.28L5.65 12.23L5.20 11.99L4.86 11.60L4.69 11.11L4.67 10.59L4.67 10.07L4.64 9.55L4.42 9.09L4.04 8.74L3.55 8.56L3.03 8.58L2.57 8.80L2.22 9.19L2.04 9.67L2.03 10.19L2.03 10.71L2.03 11.23L2.03 11.75L2.03 12.27L2.00 12.79L1.75 13.24L1.32 13.53L0.92 13.85L0.71 14.32L0.75 14.84L1.01 15.28L1.45 15.55L1.96 15.61L2.48 15.61L3.00 15.61L3.52 15.61Z';
export function paddockHome({t,rect,txt,pic,icon,line,chip,area,marker,lanes,modes,metrics}){
 const {ink,dark,card,accent,on,muted,second,r}=t;
 pic('home',290,0,1150,883);
 rect(0,0,394,900,dark);
 rect(394,0,2,900,ink,0,.14);
 icon('slashes',32,27,accent,38);
 txt('SLOTCAR',78,46,26,ink,900);
 txt('ПАДДОК',355,47,13,muted,800,'end');
 area(32,23,190,49,'home');
 line(32,90,330);
 txt('ТРАССА',34,123,13,muted,800);
 txt('Орск',32,167,42,ink,900);
 txt('Дворец пионеров   ·   49,9 м',34,215,16,muted);
 icon('track',222,84,accent,134);
 icon('chevron',346,139,muted,22);
 area(24,104,348,135,'tracks');
 rect(29,251,336,99,card,r);
 txt('Дорожка 2',48,279,18,ink,800);txt('Белая',323,279,15,muted,700,'end');
 icon('chevron',330,269,muted,20);
 lanes.forEach((v,i)=>{
  const x=48+i*38;
  if(i===1)rect(x-3,302,37,30,ink,6);
  rect(x,305,31,24,v,4);
  txt(i+1,x+15,317,13,[1,3,5].includes(i)?'#141823':'#FFFFFF',800,'middle');
 });
 area(29,251,336,99,'lane');
 rect(29,384,336,74,accent,r);
 icon('play',54,409,on,24);
 txt('Тренировка',98,421,22,on,800);
 icon('forward',311,408,on,25);
 area(29,384,336,74,'race','Тренировка');
 modes.slice(1).forEach(([name,to,symbol],i)=>{
  const cy=514+i*66;
  icon(symbol,48,cy-12,accent,24);
  txt(name,96,cy,19,ink,700);
  icon('chevron',325,cy-10,muted,20);
  line(95,cy+32,261);
  area(35,cy-29,323,58,to,name);
 });
 chip(29,805,147,54,'Пульт','pad',false,'settings');chip(186,805,179,54,'Настройки','settings',false,'gear');
 rect(424,29,245,48,dark,24,.98);icon('pin',442,41,accent,23);
 txt('Рабочее место',478,53,17);icon('chevron',628,43,muted,20);area(424,29,245,48,'desk');
 rect(1234,29,174,48,dark,24);rect(1240,35,36,36,accent,18);
 txt('07',1258,53,14,on,800,'middle');txt('Пилот',1290,53,17);icon('chevron',1371,43,muted,20);
 area(1234,29,174,48,'career');
 marker(864,409,'Ящик с шасси','drawer');
 marker(756,595,'Покраска','colour',true);
 marker(1012,582,'Привод','gear');
 marker(943,686,'Кузов','body');
 rect(394,770,1046,130,dark);
 rect(394,769,1046,1,ink,0,.14);
 rect(430,804,5,62,accent,2);
 txt('НА СТАПЕЛЕ',453,814,13,muted,800);
 txt('Production-24',453,849,26,ink,800);area(424,792,237,85,'frame');
 metrics(686,808,490,[['Шасси','JK C26'],['Передача','9 / 35'],['Клиренс','0,80 мм']]);
 area(686,798,155,73,'frame');area(849,798,155,73,'gear');area(1012,798,155,73,'wheels');
 chip(1202,804,202,62,'Осмотр','inspect',true,'race');
}
export function paddockHUD({t,rect,txt,pic,chip,metrics,line}){
 const {dark,accent,ink,muted,second,card}=t;
 pic('track');
 rect(0,785,1440,115,dark);
 rect(0,785,1440,3,card);rect(0,785,576,3,accent);
 rect(33,813,58,58,ink,11);rect(35,815,54,54,'#FFFFFF',9);
 txt('2',62,842,26,ink,800,'middle');
 txt('ОРСК',113,824,14,muted,800);txt('Production-24',113,856,21,ink,800);
 metrics(307,816,310,[['КРУГ','08 / 20'],['ПРОШЛЫЙ','4,863']]);
 line(617,815,1,55);
 txt('СЕЙЧАС',643,823,13,muted,800);txt('3,712',641,858,32,accent,900);
 metrics(779,816,172,[['ЛУЧШИЙ','4,825']]);
 rect(935,823,115,40,card,9);txt('−0,038',992,843,20,second,800,'middle');
 txt('ГАЗ     84 %',1086,826,14,muted,800);rect(1086,850,132,7,card,4);rect(1086,850,111,7,accent,4);
 chip(1251,814,151,56,'Пауза','pause',false,'pause');
}
