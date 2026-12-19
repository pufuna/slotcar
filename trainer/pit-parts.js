// Fixed catalogue shared by the workbench, local save and room protocol 32.
// Only small integers are transmitted. No third-party assets are loaded.
export const fittings=[
 ['box','Ящик',['Чёрный кейс','Деревянный','Компактный','Два яруса']],
 ['top','Столешница',['Берёза','Графит','Орех','Светлая']],
 ['mat','Коврик',['Морская волна','Графит','Синий','Зелёный','Бордовый','Фиолетовый']],
 ['plate','Стапель',['Алюминий','Фенольный','Латунь','Без стапеля']],
 ['iron','Паяльник',['С подставкой','Станция','Компактный','Убрать']],
 ['lamp','Освещение',['Линейное','Настольная лампа','Двойное','Общий свет']],
 ['tint','Свет лампы',['Нейтральный','Тёплый','Холодный']],
 ['rack','Держатель',['Шины','Оси и шестерни','Шины и оси','Убрать']],
 ['tools','Рукоятки',['Красные','Синие','Жёлтые','Бирюзовые','Розовые']],
 ['extra','Вторая модель',['Production-24','Production-32','ES-32','ES-24','F1-32','Убрать','ES-32U','ES-24U','G-7']],
 ['paint','Цвет второй',['Красный','Синий','Бирюза','Розовый','Жёлтый','Зелёный','Фиолетовый','Белый']],
 ['body','На стапеле',['Модель','Шасси без кузова']],
 ['pattern','Разметка',['Миллиметровка','Рамка','Чистый коврик']],
 ['extras','Инструменты',['Полный набор','Только ключ','Убрать']],
 ['trim','Отделка',['Алюминий','Латунь','Чёрный металл']]
];
export const presets=[
 [0,1,1,0,1,0,0,2,0,2,2,0,0,0,0],
 [1,0,3,2,0,1,1,1,2,0,4,0,1,0,1],
 [2,3,2,1,2,1,0,0,1,1,1,0,2,1,2],
 [3,2,0,0,1,2,2,2,3,4,0,1,0,0,0]
];
export function checkDesk(data){
 if(!Array.isArray(data)||data.length!==fittings.length)throw Error('desk');
 const values={};
 fittings.forEach(([key,,list],i)=>{
  const v=data[i];
  if(!Number.isInteger(v)||v<0||v>=list.length)throw Error('fitting');
  values[key]=v;
 });
 return values;
}
function stored(storage,key,fallback){
 try{
  const data=JSON.parse(storage.getItem(key));
  checkDesk(data);return data;
 }catch{return [...fallback]}
}
export function localDesk(storage=localStorage){
 return stored(storage,'pit-desk-v1',presets[0]);
}
export function assignDesks(lanes,seats){
 if(!Array.isArray(lanes)||lanes.length<1||lanes.length>8||new Set(lanes).size!==lanes.length||lanes.some(i=>!Number.isInteger(i)||i<0||i>7)||!Array.isArray(seats)||seats.length!==lanes.length)throw Error('seats');
 return new Map(lanes.map((lane,i)=>{
  checkDesk(seats[i]);return [lane,[...seats[i]]];
 }));
}
export function selectDesk(index,storage=localStorage){
 if(!Number.isInteger(index)||!presets[index])throw Error('variant');
 return stored(storage,'pit-variant-'+index,presets[index]);
}
export function saveDesk(index,data,storage=localStorage){
 checkDesk(data);
 if(!Number.isInteger(index)||!presets[index])throw Error('variant');
 storage.setItem('pit-variant-'+index,JSON.stringify(data));
 storage.setItem('pit-variant',String(index));
 storage.setItem('pit-desk-v1',JSON.stringify(data));
}
