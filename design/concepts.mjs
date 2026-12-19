// Screen descriptions shared by the standalone viewer and the Figma importer.
// Produce the demo with node concepts.mjs <target-folder> from this directory.
import fs from 'node:fs';
import {join} from 'node:path';
const dest=process.argv[2]||'out';
import {daylight,outline,paddockHome,paddockHUD} from './paddock.js';
const light=process.argv.includes('--paddock');
const themes=light?daylight:[
 {name:'Рабочее место',dark:'#10131B',card:'#1E232F',ink:'#FFFFFF',muted:'#A9B6CB',accent:'#FF4931',on:'#FFFFFF',second:'#72DFD1',r:6},
 {name:'Стапель',dark:'#F2F1E9',card:'#E3E6E4',ink:'#122638',muted:'#506272',accent:'#164DE1',on:'#FFFFFF',second:'#AC3914',r:2},
 {name:'Эфир',dark:'#151225',card:'#302B46',ink:'#FFFFFF',muted:'#C2BAD6',accent:'#D4FB57',on:'#111729',second:'#BAA9FF',r:22}
];
const actions={home:'Рабочее место',tracks:'Выбор трассы',builder:'Редактор трассы',lane:'Дорожка',drawer:'Ящик с моделями',frame:'Шасси',motor:'Мотор',gear:'Передача',ride:'Ходовая',wheels:'Колёса и шины',repair:'Ремонт',oil:'Обслуживание',aero:'Аэродинамика',bench:'Стенд',tech:'Техосмотр',body:'Кузов',colour:'Покраска',mould:'Форма кузова',inspect:'Осмотр',bots:'Гонка с ботами',friends:'С друзьями',lobby:'Комната',cup:'Соревнования',qual:'Квалификация',career:'Карьера',race:'Заезд',pause:'Пауза',result:'Протокол',settings:'Графика',sound:'Звук',camera:'Камера',hud:'Интерфейс',pad:'Пульт',devices:'Устройства',desk:'Оформление стола',update:'Обновление',parts:'Кнопки и состояния',confirm:'Подтверждение'};
const lanes=['#ED343B','#F4F4F4','#17A869','#F57C20','#2585EA','#F4BD21','#954BCF','#292C32'];
const pages=Object.keys(actions);
const screens=[];
const icons={
 track:outline,chevron:'M9 5L16 12 9 19',slashes:'M1 20L9 4M7 20L15 4M13 20L21 4',
 forward:'M4 12H20M12 4L20 12 12 20',back:'M20 12H4M12 4L4 12 12 20',
 play:'M6 3L20 12 6 21Z',gear:'M6 4H18L23 12 18 20H6L1 12Z M15 12A3 3 0 1 0 9 12A3 3 0 1 0 15 12',
 flag:'M4 21V4L13 2V5L21 4V14L12 15V12L4 14',race:'M2 14L5 6H19L22 14V19H19V17H5V19H2Z M4 12H20 M6 14H8M16 14H18',
 box:'M2 7H22V21H2Z M7 7V3H17V7 M2 13H22 M10 13V16H14V13',
 users:'M14 8A4 4 0 1 0 6 8A4 4 0 1 0 14 8 M2 21V18Q2 14 10 14T18 18V21 M17 4Q23 7 17 11 M20 14Q23 15 23 20',
 pin:'M12 22Q-3 9 8 3Q12 1 16 3Q27 9 12 22 M15 9A3 3 0 1 0 9 9A3 3 0 1 0 15 9',
 cup:'M6 3H18V8C18 17 6 17 6 8Z M6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V21M7 21H17',
 settings:'M2 6H8M12 6H22M2 18H14M18 18H22M8 3H12V9H8Z M14 15H18V21H14Z',
 pause:'M7 5V19M17 5V19',check:'M3 12L9 18 21 5',close:'M5 5L19 19M19 5L5 19'
};
const modes=[['Тренировка','race','play'],['С друзьями','friends','users'],['Гонка с ботами','bots','race'],['Соревнования','cup','cup'],['Карьера','career','flag']];
const menu=[['tracks','pin'],['lane','flag'],['drawer','box'],['body','race'],['settings','settings']];
for(const [theme,t] of themes.entries())for(const key of pages){
 const layers=[],hot=[];
 const {ink,dark,card,muted,accent,on,second,r}=t;
 const A=light||theme===0,B=!light&&theme===1,C=!light&&theme===2;
 const area=(x,y,w,h,go,name=actions[go])=>hot.push({x,y,w,h,go,name});
 const rect=(x,y,w,h,fill=dark,radius=0,opacity=1)=>layers.push({type:'rect',x,y,w,h,fill,r:radius,opacity});
 const pic=(src,x=0,y=0,w=1440,h=900)=>layers.push({type:'pic',src,x,y,w,h});
 const line=(x,y,w,h=1)=>rect(x,y,w,h,ink,0,.14);
 const txt=(str,x,y,size=19,fill=ink,weight=600,anchor='start')=>layers.push({type:'text',x,y,str:String(str),size,fill,weight,anchor});
 const icon=(name,x,y,fill=ink,size=24)=>layers.push({type:'icon',x,y,d:icons[name],stroke:name==='track'?.5:name==='slashes'?3:2,fill,size,name});
 const chip=(x,y,w,h,label,go,primary=false,symbol)=>{
  rect(x,y,w,h,primary?accent:card,C?h/2:r);
  const c=primary?on:ink;
  if(symbol)icon(symbol,x+17,y+h/2-11,c,22);
  txt(label,x+w/2+(symbol?13:0),y+h/2,17,c,700,'middle');
  if(go)area(x,y,w,h,go,label);
 };
 function logo(x,y){
  for(let n=0;n<3;n++)rect(x+n*10,y-14,6,28,accent,2);
  txt('SLOT',x+38,y,26,ink,900);txt('CAR',x+107,y,26,accent,900);
  area(x-5,y-23,185,46,'home');
 }
 function bar(){
  rect(0,0,1440,82,dark);logo(40,41);line(238,20,1,42);
  icon('pin',271,28,accent);txt('Орск',308,32,19);txt('Дворец пионеров   /   49,9 м',308,55,14,muted);
  area(252,12,311,60,'tracks');
  chip(926,20,145,43,'Пульт','pad',false,'settings');
  chip(1083,20,189,43,'Настройки','settings',false,'gear');
  rect(1302,19,45,45,accent,23);txt('07',1325,41,17,on,800,'middle');
  txt('Пилот',1360,42,16);area(1294,10,140,60,'career');
 }
 function metrics(x,y,w,list){
  const n=list.length;
  list.forEach(([a,b],i)=>{
   const l=x+i*w/n;
   if(i)line(l,y,1,54);
   txt(a,l+18,y+9,13,muted,600);
   txt(b,l+18,y+39,21,ink,800);
  });
 }
 function marker(x,y,name,go,flip=false){
  const w=Math.min(288,Math.max(108,20+name.length*10.4)),dx=flip?x-w-20:x+20;
  rect(x-11,y-11,22,22,dark,11);rect(x-5,y-5,10,10,accent,5);
  rect(dx,y-17,w,34,dark,C?17:5,.94);txt(name,dx+w/2,y,15,ink,700,'middle');
  area(Math.min(dx,x-13),y-19,w+34,38,go,name);
 }
 function nav(x,y,w,items,cols=items.length){
  const step=(w+6)/cols;
  items.forEach(([id,label],i)=>chip(x+i%cols*step,y+Math.floor(i/cols)*48,step-6,42,label,id,id===key));
 }
 function list(x,y,w,rows,step=60){
  rows.forEach(([title,value,link,selected],i)=>{
   const b=y+i*step;
   if(selected)rect(x,b,w,step-5,card,r);
   else line(x,b+step-5,w);
   txt(title,x+13,b+step/2-2,17,ink,selected?800:600);
   if(value!=null)txt(value,x+w-(link?40:14),b+step/2-2,16,selected?second:muted,700,'end');
   if(link){icon('forward',x+w-30,b+step/2-10,accent,17);area(x,b,w,step-4,link,title)}
  });
 }
 function title(name,sub,x=44,y=123){
  txt(sub.toUpperCase(),x,y,14,second,800);
  txt(name,x,y+50,A?46:42,ink,800);
 }
 function home(){
  if(light)return paddockHome({t,rect,txt,pic,icon,line,chip,area,marker,lanes,modes,metrics});
  if(A){
   pic('home',220,0,1220,900);
   rect(0,0,423,900,dark);rect(0,119,6,74,accent);
   logo(44,55);txt('ОРСК',42,150,56,ink,900);
   txt('Дворец пионеров    /    49,9 м',46,201,18,muted);
   area(36,113,354,111,'tracks');icon('forward',345,142,accent);
   modes.forEach(([label,to,sym],i)=>{
    const y=260+82*i;rect(36,y,348,69,i?card:accent,6);
    icon(sym,60,y+22,i?accent:on,25);txt(label,104,y+34,21,i?ink:on,800);
    if(!i)icon('forward',335,y+22,on);area(36,y,348,69,to,label);
   });
   chip(36,690,348,54,'Дорожка  2     /     Белая','lane',false,'flag');
   line(39,776,344);chip(36,804,164,50,'Пульт','pad',false,'settings');chip(210,804,174,50,'Система','settings',false,'gear');
   marker(859,429,'Ящик с шасси','drawer');marker(962,669,'Кузов и краска','body');
   rect(470,766,920,96,dark,10,.94);rect(470,766,6,96,accent);
   txt('НА СТАПЕЛЕ',495,792,13,muted,800);txt('Production-24',495,828,27,ink,800);
   metrics(755,787,440,[['Рама','C26'],['Передача','9 / 35'],['Клиренс','0,80 мм']]);chip(1205,788,163,52,'Осмотр','inspect',false,'race');
   area(485,775,695,84,'frame');
  }else if(B){
   pic('home',0,0,1100,900);rect(985,0,455,900,dark);
   for(let j=0;j<90;j++)rect(985,j*10,j%5?7:15,1,ink,0,.4);
   logo(1030,51);txt('02    /    08',1393,51,17,muted,600,'end');
   title('Орск','Выбор трассы',1032,127);
   txt('Дворец пионеров  ·  49,9 м',1033,223,18,muted);area(1020,98,380,157,'tracks');
   chip(1031,266,367,60,'Тренировка','race',true,'play');
   list(1023,345,381,[['Дорожка','02','lane',true],...modes.slice(1).map(([v,g])=>[v,'',g])],68);
   chip(1031,744,171,50,'Пульт','pad',false,'settings');chip(1210,744,188,50,'Настройки','settings',false,'gear');
   txt('01   /   РАБОЧЕЕ МЕСТО',1033,850,14,muted,800);
   marker(562,413,'Шасси','drawer');marker(597,667,'Кузов','body');marker(689,558,'Привод','motor');
   rect(36,782,894,85,dark,r);metrics(44,798,700,[['Модель','Production-24'],['Рама','JK C26'],['Трибка','9 зубьев'],['Клиренс','0,80 мм']]);
   chip(747,800,159,49,'Осмотр','inspect',true);
  }else{
   pic('home',0,0,1440,830);
   rect(32,26,1376,78,dark,39,.96);logo(64,65);
   txt('Орск    /    Дворец пионеров',293,65,19);area(277,42,337,47,'tracks');icon('pin',601,52,accent);
   chip(757,42,168,45,'Дорожка  2','lane');chip(939,42,175,45,'Пульт','pad',false,'settings');chip(1126,42,254,45,'Настройки','settings',false,'gear');
   marker(807,399,'Ящик с шасси','drawer');marker(813,608,'Покраска','body');
   rect(40,502,306,150,dark,25,.96);txt('НА СТАПЕЛЕ',65,533,14,second,800);
   txt('Production-24',65,575,30,ink,800);txt('JK C26   ·   9 / 35',65,619,18,muted);icon('forward',281,607,accent);
   area(40,502,306,150,'inspect');
   rect(0,708,1440,192,dark);txt('РЕЖИМ ЗАЕЗДА',48,744,15,second,700);
   modes.forEach(([v,to,sym],i)=>{
    const x=44+i*274;rect(x,779,258,84,i?card:accent,25);icon(sym,x+21,808,i?second:on,25);
    txt(v,x+60,821,20,i?ink:on,800);area(x,779,258,84,to,v);
   });
  }
 }
 // Each section is addressable directly and through the model on the desk.
 const systems=[['settings','Графика'],['sound','Звук'],['camera','Камера'],['hud','Интерфейс'],['pad','Пульт'],['devices','Устройства'],['desk','Стол'],['update','Обновления']];
 const tools=[['frame','Шасси'],['motor','Мотор'],['gear','Передача'],['ride','Ходовая'],['wheels','Шины'],['repair','Ремонт'],['oil','Привод'],['aero','Аэро'],['bench','Стенд'],['tech','Осмотр']];
 const paints=[['body','Кузов'],['mould','Форма'],['colour','Краска'],['inspect','Осмотр']];
 const event=[['bots','С ботами'],['friends','С друзьями'],['cup','Турнир'],['career','Карьера']];
 const circuit=[['tracks','Трассы'],['builder','Редактор'],['lane','Дорожки']];
 const setup=tools.some(([i])=>i===key),system=systems.some(([i])=>i===key);
 const group=system?systems:setup?tools:paints.some(([i])=>i===key)?paints:circuit.some(([i])=>i===key)?circuit:event;
 const pagesData={
  tracks:['map','Россия   /   5 трасс',[['Орск','49,90 м','lane',1],['Уфа  ·  СЮТ','8 дорожек','lane'],['Уфа  ·  Умелец','42,49 м','lane'],['Санкт-Петербург','Анаконда','lane'],['Кузнецк','8 дорожек','lane']],'Выбрать дорожку','lane'],
  builder:['map','Моя трасса   /   Эскиз',[['Модуль','Поворот',null,1],['Угол','90°'],['Радиус','0,75 м'],['Дорожки','8'],['Проверить стыки','Готово','tech']],'Сохранить трассу','tracks'],
  lane:['map','Орск   /   Вид со стороны пилотов',[['Длина круга','49,90 м'],['Лучший круг','4,825 с'],['Дорожка','02   Белая',null,1]],'К столу','home'],
  frame:['frames','Production-24  /  Ящик 01',[['JK C26','X-12','motor',1],['JK C95','Без щёток','motor'],['C25','X-12','motor'],['420','X-12','motor']],'На стапель','home'],
  motor:['motor','Production-24   /   JK C26',[['Двигатель','Коллекторный',null,1],['Якорь','X-12'],['Щётки','В норме','oil'],['Трибка','9 зубьев','gear'],['Проверить сборку','Стенд','bench']],'На стапель','home'],
  gear:['gear','Production-24   /   JK C26',[['Модуль','0,40 мм',null,1],['Профиль','Прямой'],['Трибка','9'],['Шестерня','35'],['Прямая в Орске','52,25 км/ч','bench']],'Применить пару','home'],
  ride:['ride','Production-24   /   Развесовка',[['Клиренс','0,80 мм',null,1],['Балласт','2,0 г'],['Передняя ось','Свободная'],['Задняя ось','2,36 мм'],['Проверка','Допуск','tech']],'Применить','home'],
  wheels:['wheels','Задняя ось   /   Комплект 01',[['Состав','Чёрный',null,1],['Износ','12 %',null,.12],['Клиренс','0,70 мм'],['Новый комплект','0,80 мм','ride']],'Сменить шины','ride'],
  repair:['ride','После заезда   /   2 контакта',[['Переднее ухо','Погнуто',null,1],['Щётки','Осмотр','oil'],['Ось','В норме'],['Кузов','В норме','body']],'Выправить ухо','tech'],
  oil:['motor','Обслуживание   /   18 кругов',[['Мотор','54 °C','motor'],['Щётки','82 %',null,.82],['Смазка пары','40 %',null,.4],['Износ шестерни','6 %','gear']],'Смазать пару','gear'],
  aero:['body','Кузов   /   Production-24',[['Высота крыла','6 мм',null,.6],['Профиль','Кольцевой','mould'],['Прижим','Средний'],['Баланс','Сравнить','bench']],'Применить','home'],
  bench:['gear','Расчёт   /   Орск   /   10,34 м',[['Вход на прямую','7,00 м/с'],['А    C26    9 / 42','46,66 км/ч','gear'],['Б    C26    9 / 35','52,25 км/ч','gear',1],['Разница','+5,59 км/ч'],['Проверка','Техосмотр','tech']],'Принять Б','home'],
  tech:['ride','Допуск   /   Production-24',[['Шасси','JK C26','frame'],['Клиренс','0,80 мм','ride'],['Мотор','X-12','motor'],['Трансмиссия','9 / 35','gear'],['Заключение','Допущен',null,1]],'К старту','race'],
  body:['body','На стапеле   /   Production-24',[['Форма кузова','Кольцевой','mould'],['Основной цвет','Синий','colour',1],['Трафарет','Два тона','colour'],['Стартовый номер','24'],['Заднее крыло','6 мм','aero']],'Осмотреть модель','inspect'],
  colour:['body','Слой 02   /   Трафарет',[['Заливка','Синяя',null,1],['Второй цвет','Красный'],['Маска','Диагональ','mould']],'Сохранить окраску','body'],
  mould:['body','Форма   /   Production-24',[['Профиль 01','Кольцевой',null,1],['Профиль 02','Низкий'],['Профиль 03','Высокий'],['Настройка крыла','6 мм','aero']],'Выбрать форму','body'],
  bots:['track','Одиночная гонка   /   Орск',[['Соперники','7 ботов',null,1],['Уровень','Клубный'],['Дистанция','20 кругов'],['Ошибки пилотов','Вкл.'],['Дорожка','02','lane']],'Начать гонку','race'],
  friends:['home','Сетевая игра   /   SC36',[['Ник','Пилот 07',null,1],['Создать комнату','Орск','lobby'],['По приглашению','Войти','lobby'],['Локальная сеть','Поиск','lobby']],'Открыть комнату','lobby'],
  lobby:['home','Орск   /   3 из 8 участников',[['01   Алексей','Готов'],['02   Пилот 07','За столом','home',1],['03   Даниил','Готов'],['Приглашение','Поделиться','friends']],'Я готов','race'],
  cup:['map','Смена дорожек   /   8 серий',[['Класс','Production-24','drawer'],['Заезд','3 мин',null,1],['Квалификация','Лучший круг','qual'],['Моя смена','2 → 4 → 6 → 8'],['Допуск','Проверить','tech']],'На техосмотр','tech'],
  career:['track','Сезон 01   /   Клубный зачёт',[['Позиция','3 из 12'],['Очки','42'],['Пройдено','2 из 5',null,.4],['Следующий этап','Орск','cup'],['Последний этап','Протокол','result']],'К соревнованиям','cup'],
  settings:['home','Параметры   /   Видео',[['Качество','Высокое',null,1],['Частота кадров','Без лимита'],['Сглаживание','4×'],['Тени','Высокие'],['Отражения','Вкл.']],'Сохранить','home'],
  sound:['track','Параметры   /   Микшер',[['Громкость','65 %',null,.65],['Двигатель','85 %',null,.85],['Соперники','48 %',null,.48],['Стыки и сходы','58 %',null,.58],['Эхо зала','24 %',null,.24]],'Сохранить','home'],
  camera:['track','Параметры   /   Пилот',[['Масштаб','110 %',null,.4],['Слежение','95 %',null,.6],['Упреждение','40 %',null,.4],['Угол обзора','65°',null,.5]],'Применить','home'],
  hud:['track','Параметры   /   Экран',[['Время круга','Вкл.',null,1],['Дельта','Вкл.'],['Метка пилота','Вкл.'],['Прозрачность','25 %',null,.25],['Элементы','Примеры','parts']],'Сохранить','home'],
  pad:['motor','Управление   /   Курок',[['Скорость','50 %',null,.5],['Ступень чока','2 из 6',null,.33],['Тормоз','55 %',null,.55],['Мёртвая зона','3 %',null,.2],['Калибровка','Xbox 360','devices']],'Сохранить','home'],
  devices:['home','Управление   /   Вход газа',[['Контроллер','Xbox 360',null,1],['Газ','RT  /  R2'],['Ноль','0,00'],['Максимум','1,00'],['Проверка газа','72 %',null,.72]],'Записать калибровку','pad'],
  desk:['home','Рабочее место   /   Комплект',[['Ящик','Графит',null,1],['Стапель','Алюминий'],['Коврик','Сетка'],['Паяльник','Красный'],['Модель','Production-24','drawer']],'Применить','home'],
  update:['home','Система   /   Windows x64',[['Установлено','0.27.0'],['Доступно','0.28.1',null,1],['Передача','Расчёт скорости','gear'],['Пульт','Настройки','pad']],'Обновить','confirm']
 };
 function controls(x,y,w,step,rows){
  list(x,y,w,rows.map(([a,b,c,d])=>[a,b,c,d===1]),step);
  rows.forEach(([, , ,d],i)=>{
   if(d>0&&d<1){
    const cy=y+step*i+step-10;
    rect(x+12,cy,w-24,4,card,2);rect(x+12,cy,(w-24)*d,4,accent,2);
    rect(x+6+(w-24)*d,cy-4,12,12,accent,6);
   }
  });
  if(['lane','colour'].includes(key)){
   const yy=y+3*step+17;
   const palette=key==='lane'?lanes:['#2564E5','#D62239','#EE8E1B','#FFF5CE','#8538C6','#09C2D3','#1BB278','#13151A'];
   palette.forEach((c,i)=>{
    const xx=x+w/8*(i+.5);
    rect(xx-21,yy-3,42,42,(key==='lane'?1:0)===i?accent:card,C?22:r);
    rect(xx-17,yy+1,34,34,c,C?18:r);txt(i+1,xx,yy+18,15,[1,3,5].includes(i)&&key==='lane'||key==='colour'&&[2,3,5].includes(i)?'#141523':'#FFFFFF',800,'middle');
   });
  }
 }
 function pane(){
  const [src,sub,rows,label,go]=pagesData[key];
  const many=group.length>5;
  const section=system?'ПАРАМЕТРЫ':setup?'МАСТЕРСКАЯ':group===paints?'КУЗОВ':group===circuit?'ТРАССА':'РЕЖИМЫ';
  const name=actions[key];
  const link=setup?'drawer':'home',back=setup?'В ящик':'К столу';
  if(!C){
   const l=A?0:890,x=l+36,w=478,v=A?550:0;
   rect(0,0,1440,900);
   const compact=['map','body','track'].includes(src);
   if(compact){
    rect(v,82,890,818,card);
    pic(src,v,198,890,src==='body'?442:554);
    txt('ОРСК    /    ДВОРЕЦ ПИОНЕРОВ',v+36,141,16,muted,800);
    txt('02   /   08',v+848,141,16,ink,800,'end');
   }else pic(src,v,82,890,818);
   rect(l,82,550,818,dark);
   if(B)for(let i=0;i<80;i++)rect(890,i*10+86,i%5?7:16,1,ink,0,.32);
   else rect(l,123,5,81,accent);
   title(name,sub,x,130);
   nav(x,236,w,group,many?group.length/2:group.length);
   controls(x,many?356:318,w,many?66:73,rows);
   chip(x,791,164,64,back,link,false,'back');chip(x+177,791,301,64,label,go,true,'check');
   rect(v+30,774,828,84,dark,r,.96);
   const details=system?[['Профиль','Пилот 07'],['Дисплей','1440 × 900'],['Частота','75 Гц']]:group===circuit?[['Город','Орск'],['Трасса','49,90 м'],['Дорожки','8']]:[['Модель','Production-24'],['Шасси','C26'],['Передача','9 / 35']];
   metrics(v+40,789,618,details);
   chip(v+675,791,158,50,system?'Интерфейс':group===circuit?'Дорожка':'Осмотр',system?'hud':group===circuit?'lane':'inspect',true);
   if(!compact&&key!=='frame'&&!system)marker(v+(key==='gear'?344:457),key==='gear'?368:447,key==='gear'?'Трибка':'На стапеле',key==='gear'?'motor':'frame');
   bar();
  }else{
   rect(0,0,1440,900);
   const full=['home','track','map','body'].includes(src);
   if(src==='map'){rect(0,0,1440,559,card);pic(src,335,0,770,470)}
   else if(full)pic(src,0,0,1440,532);
   else{rect(0,0,1440,559,card);pic(src,382,0,680,550)}
   rect(28,26,344,62,dark,31);icon('back',51,44,accent);
   txt(back,90,57,18);txt(' /   '+section,189,57,14,second,700);
   area(28,26,344,62,link);
   chip(1202,28,206,56,system?'Рабочее место':'Осмотр',system?'home':'inspect',false,'race');
   rect(32,452,1376,104,dark,27);
   rect(0,504,1440,396,dark);
   nav(57,477,1326,group,group.length);
   line(60,546,1320);
   title(name,sub,60,595);
   txt('Орск   /   Дворец пионеров',60,715,18,muted);
   chip(60,781,366,68,label,go,true,'check');
   line(609,575,1,274);
   controls(658,574,714,56,rows);
  }
 }
 function drawer(){
  rect(0,0,1440,900);pic('rack',0,79,1440,707);bar();
  const names=['Production-24','Production-32','ES-32','ES-24','F1-32'];
  rect(0,773,1440,127,dark);
  rect(34,112,422,92,dark,r,.97);txt('РАБОЧЕЕ МЕСТО',61,137,13,second,800);
  txt('Ящик с моделями',61,173,29,ink,800);
  names.forEach((name,i)=>{
   const x=301+i*172;
   area(x,296,158,390,'frame',name);
   chip(226+i*234,808,218,58,name,'frame',!i);
  });
  chip(32,808,170,58,'К столу','home',false,'back');
  chip(1159,119,248,55,'Выбрать шасси','frame',true,'forward');
 }
 function inspection(){
  pic('car');
  rect(35,30,525,76,dark,r,.96);
  icon('back',59,55,accent);txt('Production-24',106,67,23);txt('C26   /   Орск',520,67,18,muted,700,'end');
  area(35,30,525,76,'home');
  chip(1157,36,244,60,'Покраска','colour',true,'race');
  rect(46,784,1348,88,dark,r,.97);
  nav(66,807,1308,[['inspect','Кузов'],['frame','Рама'],['motor','Мотор'],['gear','Пара'],['wheels','Диски'],['ride','Снизу'],['home','К столу']]);
 }
 function race(){
  if(light)return paddockHUD({t,rect,txt,pic,chip,metrics,line});
  pic('track');
  const data=[['КРУГ','08 / 20'],['СЕЙЧАС','3,712'],['ПРОШЛЫЙ','4,863'],['ЛУЧШИЙ','4,825']];
  if(A){
   rect(0,805,1440,95,dark,0,.97);
   rect(34,825,55,55,'#FFFFFF',5);txt('2',61,852,26,'#10131B',900,'middle');
   txt('Production-24',113,852,22,ink,800);metrics(324,825,689,data);
   txt('ГАЗ     84 %',1055,834,15,muted,800);rect(1055,859,180,8,card,4);rect(1055,859,151,8,accent,4);
   chip(1270,828,139,49,'Пауза','pause',false,'pause');
  }else if(B){
   rect(28,27,321,161,dark,2,.97);rect(28,27,6,161,accent);
   txt('02    /    PRODUCTION-24',57,57,15,accent,800);txt('3,712',55,108,52,ink,900);
   txt('8 из 20 кругов',58,160,17);txt('−0,038',316,160,17,accent,800,'end');
   rect(29,793,559,80,dark);metrics(41,805,531,[...data.slice(2),['ГАЗ','84 %']]);
   chip(1248,812,165,60,'Пауза','pause',false,'pause');
  }else{
   rect(39,37,296,60,dark,30,.97);rect(50,46,42,42,'#FFFFFF',21);
   txt('2',71,67,19,dark,800,'middle');txt('Production-24',111,67,19);
   chip(1240,37,160,57,'Пауза','pause',false,'pause');
   rect(262,773,916,98,dark,49,.97);
   metrics(290,794,673,data);rect(986,796,157,49,accent,25);txt('−0,038 с',1064,821,22,on,800,'middle');
  }
 }
 function overlay(){
  const paused=key==='pause';
  if(paused){race();hot.length=0}else pic('home');
  rect(0,0,1440,900,'#050611',0,.57);
  const x=A?95:B?780:440,y=C?374:200;
  rect(x,y,560,436,dark,r);
  if(A)rect(x,y,6,436,accent);
  title(paused?'Пауза':'Обновить игру?',paused?'Орск    /    Круг 08 из 20':'Версия 0.28.1',x+40,y+45);
  txt(paused?'Дорожка 2    ·    Production-24':'Игра закроется для установки новой версии.',x+40,y+149,18,muted);
  if(paused){
   chip(x+40,y+200,480,63,'Продолжить','race',true,'play');
   chip(x+40,y+276,480,57,'Начать заново','race');
   chip(x+40,y+346,480,57,'Главное меню','home',false,'back');
  }else{
   txt('Сохраните настройки модели перед выходом.',x+40,y+190,18,muted);
   chip(x+40,y+321,195,64,'Отмена','update');
   chip(x+248,y+321,272,64,'Установить','home',true);
  }
 }
 function results(){
  const qual=key==='qual';
  pic('track');rect(0,0,1440,900,'#111522',0,.47);
  rect(112,60,1216,780,dark,r);title(qual?'Квалификация':'Результаты',qual?'Орск    /    Лучший круг':'Орск    /    Гонка с ботами',165,116);
  chip(1045,117,228,57,'Главное меню','home',false,'back');
  const cols=[188,292,600,772,951,1120];
  const rows=qual?[
   ['МЕСТО','ПИЛОТ','ДОРОЖКА','ЛУЧШИЙ, С','КРУГИ','ОТСТАВАНИЕ, С'],
   ['01','Алексей','2','4,791','10','—'],['02','Пилот 07','2','4,825','12','+0,034'],
   ['03','Даниил','2','4,944','11','+0,153'],['04','Михаил','2','5,013','10','+0,222'],
   ['05','Андрей','2','5,092','11','+0,301'],['06','Кирилл','2','5,105','10','+0,314'],
   ['07','Илья','2','5,162','9','+0,371'],['08','Олег','2','—','0','—']
  ]:[
   ['МЕСТО','ПИЛОТ','ДОРОЖКА','КРУГИ','ФИНИШ, С','ЛУЧШИЙ, С'],
   ['01','Алексей','1','20','102,163','4,791'],['02','Пилот 07','2','20','104,859','4,825'],
   ['03','Даниил','3','19','—','4,944'],['04','Михаил','4','19','—','5,013'],
   ['05','Андрей','5','18','—','5,092'],['06','Кирилл','6','18','—','5,105'],
   ['07','Илья','7','17','—','5,162'],['08','Олег','8','16','—','5,201']
  ];
  rows.forEach((row,i)=>{
   const y=236+i*54;
   if(i===2)rect(163,y-24,1110,49,card,r);
   else line(165,y+26,1110);
   if(i)rect(643,y-9,18,18,lanes[qual?1:i-1],5);
   row.forEach((s,j)=>txt(s,cols[j],y,i?18:13,i===2?accent:i&&j===3?second:i?ink:muted,i===2||j===3?800:600));
  });
  txt('Лучший круг    /    4,791 с',183,765,20,second,800);
  chip(1021,735,252,60,qual?'В финал':'Ещё заезд','race',true,'play');
 }
 function components(){
  rect(0,0,1440,900,dark);bar();title('Элементы управления','Система   /   '+t.name,64,143);
  const labels=['ОСНОВНАЯ','ВТОРИЧНАЯ','НАВЕДЕНИЕ','НЕДОСТУПНА'];
  labels.forEach((v,i)=>{
   const x=64+i*333;
   txt(v,x,278,14,muted,800);
   if(i===2)rect(x-4,306,301,72,second,r+3);
   chip(x,310,293,64,['Старт','Отмена','Осмотр','Ремонт'][i],['race','home','inspect',null][i],!i,['play','close','race','gear'][i]);
   if(i===3)rect(x,310,293,64,dark,0,.57);
  });
  rect(64,428,607,300,card,r);txt('СОСТОЯНИЕ МОДЕЛИ',92,468,14,muted,800);
  [['Шасси готово','check','tech'],['Нужна замена шин','gear','wheels'],['Нет сигнала пульта','close','devices']].forEach(([s,k,a],i)=>{
   const y=533+i*70;icon(k,93,y-12,i===0?second:accent);txt(s,142,y,20);icon('forward',608,y-12);area(84,y-25,568,53,a);
  });
  controls(732,426,629,62,[['Газ','84 %',null,.84],['Скорость','50 %',null,.5],['Тормоз','55 %',null,.55],['Дорожка','02   Белая','lane',1]]);
  lanes.forEach((c,i)=>rect(748+76*i,697,61,15,c,5));
  chip(64,779,302,61,'Настройки','settings',false,'back');chip(1067,779,291,61,'Диалог','confirm',true,'forward');
 }
 if(key==='home')home();
 else if(key==='drawer')drawer();
 else if(key==='inspect')inspection();
 else if(key==='race')race();
 else if(key==='pause'||key==='confirm')overlay();
 else if(key==='result'||key==='qual')results();
 else if(key==='parts')components();
 else pane();
 screens.push({key,theme,layers,hot});
}

const read=(file)=>fs.readFileSync(file,'utf8');
const b64=file=>fs.readFileSync(file).toString('base64');
const names=[...new Set(screens.flatMap(s=>s.layers.filter(l=>l.type==='pic').map(l=>l.src)))];
const images=Object.fromEntries(names.map(name=>[name,b64('../docs/interface-0280/bg-'+name+'.jpg')]));
const bundle=JSON.stringify({light,themes,actions,pages,screens,images}).replaceAll('<','\\u003c');
for(const s of screens)for(const h of s.hot){
 if(!actions[h.go]||h.x<0||h.y<0||h.x+h.w>1440||h.y+h.h>900)throw Error(JSON.stringify(h));
}
const reachable=new Set(['home']);
for(const node of reachable)for(const h of screens.find(s=>!s.theme&&s.key===node).hot)reachable.add(h.go);
if(reachable.size!==pages.length)throw Error('Missing link '+pages.filter(k=>!reachable.has(k)));
const fonts=['latin','cyrillic'].map((lang,i)=>'@font-face{font-family:Manrope;font-weight:200 900;src:url(data:font/woff2;base64,'+b64('../trainer/fonts/manrope-'+lang+'-wght-normal.woff2')+') format("woff2");unicode-range:'+(i?'U+0400-052F,U+2116':'U+0000-03FF,U+2000-2115,U+2117-27FF')+'}').join('');
fs.mkdirSync(dest,{recursive:true});
const save=(name,str)=>fs.writeFileSync(join(dest,name),str);
save(light?'Paddock-Light.html':'Slotcar-Interface.html',read('viewer.html').replace('/*fonts*/',()=>fonts).replace('/*bundle*/',()=>bundle)+'\n<!--\n'+read('../trainer/fonts/manrope-LICENSE.txt').replaceAll('--','—')+'\n-->');
save('code.js','const demo='+bundle+';\n'+read('figma.js'));
const manifest=JSON.parse(read('manifest.json'));
if(light){
 manifest.name='Slotcar Training · Светлое оформление';
 manifest.id='1683354279218401294';
}
save('manifest.json',JSON.stringify(manifest,null,2));
save('README.md',read('README.md').split('## Сравнение без скачивания')[0]);
console.log(pages.length+' pages, '+screens.length+' designs, '+names.length+' photos');
