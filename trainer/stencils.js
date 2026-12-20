// Vector transfers in tenths of a model millimetre. Network liveries carry
// only bounded numbers and palette colours, never executable drawing data.
export const stencils=['Полоса','Две полосы','Шеврон','Шашки','Молния','Звезда','Пламя','Штрихи','Круг','Номер','Кисть','Надпись'];
export const brush=10,number=9,lettering=11,layerLimit=32,paintLimit=3000;
export const cleanText=value=>value.replace(/[^а-яА-ЯёЁa-zA-Z0-9 .+_#№!/-]/g,'').slice(0,16);
export const raceNumber=(scheme,fallback)=>String(scheme.entry??scheme.layers?.findLast(l=>l.type===number)?.num??fallback);
const hex=(n,width)=>n.toString(16).padStart(width,'0');
export function encodeArt({base,accent,stock,layers}){
 return 'p1'+base.slice(1)+accent.slice(1)+Number(stock)+layers.map(l=>
  '.'+hex(l.type,1)+l.color.slice(1)+hex(l.x+2048,3)+hex(l.y+2048,3)+hex(l.size,3)+
  hex(l.angle+180,3)+hex(l.alpha,2)+Number(l.mirror)+
  (l.type===brush?l.points.map(n=>hex(n+2048,3)).join(''):l.type===number?hex(l.num,3):
    l.type===lettering?Array.from(l.text,c=>hex(c.charCodeAt(0),4)).join(''):'')
 ).join('');
}
export function decodeArt(code){
 if(typeof code!=='string'||code.length>paintLimit||!/^p1[0-9a-f]{12}[01](?:[.][0-9a-f]+)*$/.test(code))return;
 const [header,...items]=code.split('.');
 if(items.length>layerLimit)return;
 const layers=[];
 for(const raw of items){
  const read=(i,n=3)=>parseInt(raw.slice(i,i+n),16);
  if(raw.length<22||read(21,1)>1)return;
  const type=read(0,1),x=read(7)-2048,y=read(10)-2048,size=read(13),angle=read(16)-180,alpha=read(19,2);
  if(type>=stencils.length||Math.abs(x)>1024||Math.abs(y)>768||size<1||
   size>(type===brush?240:1960)||angle>180||alpha>100)return;
  const l={type,color:'#'+raw.slice(1,7),x,y,size,angle,alpha,mirror:!!read(21,1)};
  if(type===brush){
   if(raw.length<28||(raw.length-22)%6)return;
   l.points=[];
   for(let i=22;i<raw.length;i+=3)l.points.push(read(i)-2048);
  }else if(type===number){
   if(raw.length!==25||read(22)>999)return;
   l.num=read(22);
  }else if(type===lettering){
   if(raw.length<26||raw.length>86||(raw.length-22)%4)return;
   l.text='';
   for(let i=22;i<raw.length;i+=4)l.text+=String.fromCharCode(read(i,4));
   if(!l.text.trim()||cleanText(l.text)!==l.text)return;
  }else if(raw.length!==22)return;
  layers.push(l);
 }
 return {id:code,name:'Авторская',base:'#'+header.slice(2,8),accent:'#'+header.slice(8,14),stock:header[14]==='1',layers};
}

export function printStencil(c,type,num,text='ABC'){
 function polygon(...points){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
  c.closePath();c.fill();
 }
 switch(type){
  case 0:c.fillRect(-50,-6,100,12);break;
  case 1:c.fillRect(-50,-10,100,12);c.fillRect(-50,5,100,5);break;
  case 2:polygon([-50,-39],[22,-39],[50,0],[22,39],[-50,39],[25,0]);break;
  case 3:for(let i=0;i<10;i++)for(let j=0;j<4;j++)if((i+j)%2===0)c.fillRect(i*10-50,j*10-20,10,10);break;
  case 4:polygon([-50,17],[2,-22],[-7,-1],[50,-21],[-10,22],[-1,4]);break;
  case 5:polygon(...Array.from({length:10},(_,i)=>{
   const a=Math.PI*i/5,r=i%2?21:50;return [r*Math.cos(a),r*Math.sin(a)];
  }));break;
  case 6:
   c.beginPath();c.moveTo(50,-8);c.bezierCurveTo(32,-32,7,-4,-27,-24);
   c.bezierCurveTo(-17,-12,4,-9,16,-11);c.bezierCurveTo(-2,3,-23,-9,-50,13);
   c.bezierCurveTo(-23,3,-11,15,7,5);c.bezierCurveTo(-2,18,-15,14,-26,24);
   c.bezierCurveTo(6,16,24,34,50,5);c.closePath();c.fill();break;
  case 7:for(let i=-40;i<=20;i+=20)polygon([i-10,20],[i+17,-20],[i+30,-20],[i+3,20]);break;
  case 8:c.beginPath();c.arc(0,0,50,0,Math.PI*2);c.fill();break;
  case lettering:
   c.font='italic 900 29px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.fillText(text,0,1,100);break;
  case number:
   c.font='italic 900 78px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.fillText(String(num),0,3,95);break;
  case brush:c.lineWidth=7;c.beginPath();c.moveTo(-44,15);c.bezierCurveTo(-17,-45,12,45,44,-15);c.stroke();break;
 }
}
export function printArt(c,scheme){
 for(const l of scheme.layers??[]){
  for(const s of l.mirror?[1,-1]:[1]){
   c.save();c.scale(1,s);c.translate(l.x/10,l.y/10);c.rotate(l.angle*Math.PI/180);
   c.fillStyle=c.strokeStyle=l.color;c.globalAlpha=l.alpha/100;
   if(l.type===brush){
    const p=l.points;
    c.lineWidth=l.size/10;c.lineCap=c.lineJoin='round';
    c.beginPath();c.moveTo(p[0]/10,p[1]/10);
    if(p.length===2)c.lineTo(p[0]/10+.001,p[1]/10);
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i]/10,p[i+1]/10);
    c.stroke();
   }else{
    c.scale(l.size/1000,l.size/1000);
    if(l.type===number||l.type===lettering)c.scale(1,s);
    printStencil(c,l.type,scheme.entry??l.num,l.text);
   }
   c.restore();
  }
 }
}
