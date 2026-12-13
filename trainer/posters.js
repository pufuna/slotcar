// Original canvas drawings. No photos, remote textures or dependencies at runtime.
// The event artwork and placement references are listed in README.md.
export const posters={
 orsk:{width:1600,height:608},
 kuznetsk:{width:1440,height:720},
 umelets:{width:1200,height:900},
 anaconda:{width:1200,height:880}
};
export function drawPoster(id,c,w,h){
 function shade(y,b,...colours){
  const g=c.createLinearGradient(0,y,0,b);
  colours.forEach((v,i)=>g.addColorStop(i/(colours.length-1),v));return g;
 }
 function rect(x,y,a,b,col){c.fillStyle=col;c.fillRect(x,y,a,b)}
 function line(col,...pts){
  c.fillStyle=col;c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill();
 }
 function oval(x,y,a,b,col){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill();
 }
 function label(s,x,y,size,ink,width,edge='',font='900'){
  c.textAlign='center';c.font=font+' '+size+'px Arial, sans-serif';c.lineJoin='round';
  if(edge){c.lineWidth=size*.085;c.strokeStyle=edge;c.strokeText(s,x,y,width)}
  c.fillStyle=ink;c.fillText(s,x,y,width);
 }
 function local(x,y,scale,fn){c.save();c.translate(x,y);c.scale(scale,scale);fn();c.restore()}
 function wheel(x,y,r){
  for(const [a,col] of [[1,'#0e111c'],[.76,'#525366'],[.66,'#151826'],[.25,'#d7e5ef']])oval(x,y,r*a*.66,r*a,col);
  for(let i=0;i<12;i++){
   const u=Math.cos(i*Math.PI/6)*r*.44,v=Math.sin(i*Math.PI/6)*r*.67;
   line('#adb5c5',x-2,y-2,x+u,y+v,x+2,y+2);
  }
 }
 function gt(col){
  oval(20,66,300,18,'#1111228a');
  line(shade(-95,64,'white',col,col,'#201e2e'),-260,30,-239,-9,-110,-42,-23,-102,96,-108,202,-59,284,-52,293,25,156,56,-48,68,-254,58);
  line('#182338',-90,-44,-19,-96,77,-99,18,-41);
  line('#202639',40,-42,90,-97,181,-56);
  line('#bed7ed',-80,-50,-15,-95,65,-97,-26,-79);
  line('#ffffffcc',-245,4,-94,-41,18,-38,-131,-9);
  line('#162439',-236,21,-83,25,-105,56,-212,54);
  line('#131e2e',-250,6,-224,7,-206,18,-242,16);
  line('#e9fcff',-181,12,-96,-6,-104,10,-154,19);
  line('#d4ecfa',65,31,190,-34,125,23);
  line('#1a2339',221,-46,231,-101,237,-101,234,-47);
  rect(180,-110,131,12,'#202537');rect(295,-116,13,26,col);
  wheel(1,27,51);wheel(233,2,47);label('59',93,9,39,'#fff',52,'#172a43');
 }
 function checks(x,y,size){
  const wave=(i,j)=>y+j*size+size*1.25*Math.sin(i*.45+j*.13)-i*size*.24;
  for(let j=0;j<7;j++)for(let i=0;i<16;i++){
   const a=x+i*size-j*size*.37,b=a-size*.37;
   line((i+j)%2?'#111628ed':'#ffffffdd',a,wave(i,j),a+size+1,wave(i+1,j),b+size+1,wave(i+1,j+1)+1,b,wave(i,j+1)+1);
  }
 }
 function ribbon(y){
  for(let x=0;x<w;x++){
   const t=y+14*Math.sin(x*.012);
   for(const [i,col] of ['#fbfbff','#155ab0','#e62c32'].entries())rect(x,t+i*11,1.3,12,col);
  }
 }
 const white='#fbfdff',navy='#11244e',red='#da1c2a';
 if(id==='orsk'){
  rect(0,0,w,h,shade(0,h,'#0464c5','#6bcef4','#eefaff'));
  for(let i=0;i<17;i++)line('#ffffff20',50,540,470+i*146,-240,560+i*183,-240);
  ribbon(262);
  label('ПЕРВЕНСТВО и ЧЕМПИОНАТ',800,79,76,'#ffec22',1080,navy);
  label('РОССИИ',800,155,82,'#ffec22',640,navy);
  label('ТРАССОВЫЙ АВТОМОДЕЛИЗМ',800,227,71,'#ffec22',1130,navy);
  label('24–31 марта',454,315,49,navy,425,white);
  label('Орск 2017 г.',1155,315,49,navy,420,white);
  for(const x of [123,1477]){
   for(const [r,col] of [[69,white],[62,navy],[55,white],[43,red]])oval(x,234,r,r,col);
   label(x===123?'АВТО-КАРТ':'ОРСК',x,245,30,white,108);
  }
  local(781,440,.89,()=>{
   oval(0,70,325,24,'#1b2c5960');
   wheel(-142,-39,64);wheel(289,41,66);
   rect(-306,-105,149,27,navy);rect(-307,-108,136,18,red);
   line(shade(-100,73,'#ffd3ce',red,'#790f21'),-272,-79,-160,-99,-91,-67,-1,-58,101,-7,309,62,282,78,49,53,-230,5);
   line('#ff6752',-191,-59,-98,-56,180,25,-140,-17);
   oval(0,-39,46,19,navy);oval(-6,-56,23,21,'#ffd126');rect(-3,-63,23,10,navy);
   line(navy,156,34,350,61,340,86,163,58);rect(325,45,19,38,red);
   wheel(-258,-14,68);wheel(120,54,64);label('17',-116,-3,44,white,76);
  });
  label('Дворец пионеров и школьников  •  г. Орск, Орское шоссе, 16',800,584,28,navy,1300);
 }else if(id==='kuznetsk'){
  rect(0,0,w,h,shade(0,h,'#4280bb','#afc6eb',white));
  for(let i=0;i<20;i++)line('#ffffff42',0,544,160+i*120,-50,246+i*120,-50);
  checks(707,210,56);checks(5,517,32);
  local(1169,395,.78,()=>gt('#1958b6'));
  local(923,524,1.1,()=>gt(red));
  for(const [i,s] of ['ЧЕМПИОНАТ','И ПЕРВЕНСТВО РОССИИ','ПО АВТОМОДЕЛЬНОМУ','СПОРТУ','ТРАССОВЫЕ МОДЕЛИ'].entries()){
   const x=[540,436,431,441,402][i],y=97+i*86;
   label(s,x+4,y+6,76,navy,810);
   label(s,x,y,76,[navy,'#1751aa',red,red,navy][i],810,white,'italic 900');
  }
  rect(0,635,w,85,white);
  label('К У З Н Е Ц К    •    А В Т О М О Д Е Л Ь Н Ы Й   С П О Р Т',720,691,36,navy,1290);
 }else if(id==='umelets'){
  rect(0,0,w,h,shade(0,h,'#dfcdb9','#fbfbf2','#8aa0b4','#314666'));
  ribbon(181);
  label('ЧЕМПИОНАТ И ПЕРВЕНСТВО',600,83,73,'#c89b5c',1080,navy);
  label('РОССИИ',600,197,101,white,630,navy);
  label('ТРАССОВЫЕ АВТОМОДЕЛИ',600,299,49,'#88673d',1040,white);
  label('У Ф А',600,385,68,navy,306,white);
  for(const [x,scale,col] of [[226,.69,red],[974,.69,'#1862b9'],[600,1.17,'#e1e9fb']])local(x,scale>1?691:549,scale,()=>{
   oval(0,116,260,20,'#16293688');
   line(shade(-160,100,white,col,col,'#596377'),-235,104,-220,-37,-163,-76,-125,-160,125,-160,163,-76,220,-37,235,104);
   line('#1f2c3b',-155,-71,-119,-151,119,-151,155,-71);
   line('#788d9e',-143,-80,-115,-142,59,-142);
   line('#202936',-129,31,-106,5,106,5,129,31,100,108,-100,108);
   for(const side of [-1,1]){
    line(navy,side*217,-24,side*116,-5,side*141,26,side*213,12);
    line(white,side*210,-16,side*144,2,side*206,5);
    rect(side*175-34,45,68,44,navy);
   }
   label('2016',0,-14,44,navy,154,white);
  });
 }else{
  rect(0,0,w,h,shade(0,490,'#008ac9','#9bccee','#ffcf98','#42376c'));
  label('Первенство России и Кубок России',600,78,60,navy,1120,white);
  label('по автомодельному спорту',600,153,59,navy,1090,white);
  label('«Трассовые модели»',600,223,56,navy,1030,white);
  rect(0,416,1200,154,'#234673');
  for(let i=0;i<90;i++)rect(i*14,448+i*39%111,7+i%8*4,2,i%3?'#ffc65490':'#639ff7');
  for(const dir of [-1,1]){
   c.save();c.translate(600,411);c.scale(dir,1);
   rect(246,0,395,32,'#252341');line('#222439',178,20,236,-155,340,-133,301,20);
   for(let i=0;i<16;i++)rect(178+i*29,13,9,4,'#ffc883');
   for(let i=0;i<9;i++)rect(197+i*6,-15-i*15,95,2,'#74669a');
   c.restore();
  }
  rect(591,272,5,114,'#a78133');rect(581,352,25,60,'#ffdb6c');
  rect(535,386,130,31,'#ffb73b');
  line('#353541',0,540,1200,494,1200,880,0,880);
  for(let i=0;i<2;i++)line('#ffce26',0,826+23*i,1200,577+23*i,1200,590+23*i,0,839+23*i);
  local(586,693,1.9,()=>gt('#ff941a'));
 }
 // Printed hem with metal eyelets and a low-contrast ripple in the fabric.
 for(let x=0;x<w;x+=2){
  const f=Math.sin(x*.028)+Math.sin(x*.073);
  rect(x,0,2,h,f<0?'rgba(0,0,0,'+(-f*.045)+')':'rgba(255,255,255,'+f*.044+')');
 }
 c.strokeStyle='#ffffff88';c.lineWidth=3;c.strokeRect(7,7,w-14,h-14);
 for(const x of [17,w/2,w-17])for(const y of [17,h-17]){
  oval(x,y,10,10,'#c6c7cb');oval(x,y,5,5,'#262533');
 }
}
