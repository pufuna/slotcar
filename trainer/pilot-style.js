export const pilotNames=Object.freeze(['Илья','Ника','Олег','Саша','Кирилл','Рома','Даша','Павел','Анна','Егор','Денис','Лев','Марк','Ирина','Вадим',
 'Лена','Дима','Яна','Пётр','Руслан','Иван','Маша','Артём','Тимур','Полина','Борис','Данила',
 'Вера','Юра','Максим','Ольга','Виктор','Соня','Георгий','Алина','Роман','Лиза','Сергей','Марат']);

// The roster has 39 fixed rivals. The youth grid can omit people, so its
// local participant indices are not necessarily the permanent roster IDs.
// Independent permutations spread the traits over the roster without a
// random draw at load time. These are game tuning parameters, not measured data.
const styles=pilotNames.map((name,i)=>{
 const id=i+1;
 const start=(id*5+3)%8;
 const caution=((id*14+2)%39)/19-1;
 const entry=((id*17+2)%39)/19-1;
 const reaction=start<=1?'Быстрая реакция':start>=6?'Спокойный старт':'Ровный старт';
 const braking=entry>.3?'Поздний сброс':entry<-.3?'Ранний сброс':'Плавный вход';
 const bend=caution>.35?'Запас в поворотах':caution<-.35?'Быстрые повороты':'Ровный темп';
 const label=start<=1?reaction:Math.abs(caution)>Math.abs(entry)?bend:braking;
 const description=[reaction,braking,bend].join(' · ');
 return Object.freeze({name,label,description,
  startDelay:start*.016,reserve:.007*(3.5+2.5*caution),approach:entry*.011,
  // Some tend to miss the braking point, others open too soon.
  lateBias:entry*.26,settling:.016+.008*caution});
});
export function styleFor(id,name){
 if(!id)return;
 const roster=name?pilotNames.indexOf(name):-1;
 return styles[roster<0?id-1:roster];
}
