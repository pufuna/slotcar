// node compare.mjs output.html — all screenshots are embedded for offline use.
import {readFileSync,writeFileSync} from 'node:fs';
const shots=[
 ["orsk-aisle","Орск","Паркет у окон"],
 ["umelets-aisle","Уфа · Умелец","Отражения на плитке"],
 ["orsk-grid","Орск","С места пилота"],
 ["umelets-grid","Уфа · Умелец","С места пилота"],
 ["orsk-close","Орск","ES-24 на старте"],
 ["umelets-close","Уфа · Умелец","ES-32 на старте"],
 ["orsk-wide","Орск","Стартовая прямая"],
 ["umelets-wide","Уфа · Умелец","Мост и виражи"],
 ["ufa-wide","Уфа · СЮТ","Солнечный свет"],
 ["kuznetsk-wide","Кузнецк","У окон"],
 ["anaconda-wide","Анаконда","Общий вид"]
];
const read=name=>'data:image/jpeg;base64,'+readFileSync(new URL(name+'.jpg',import.meta.url)).toString('base64');
const data=shots.map(([key,hall,title])=>({hall,title,before:read('old-'+key),after:read('new-'+key),
 preset:key.endsWith('close')?'Ультра':'Высокое'}));
const html=`<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Slotcar Training · Залы и трассы</title>
<style>
*{box-sizing:border-box}
body{margin:auto;max-width:min(1240px,148vh);color:#1e242c;background:#f5f3ed;font:16px/1.35 Arial,sans-serif;padding:clamp(12px,2.4vw,36px)}
header,footer,nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,footer{justify-content:space-between}
header{border-bottom:1px solid #d5cfc4;padding-bottom:16px}
strong{font:italic 1000 23px Arial;letter-spacing:-.7px}b{color:#c23620}
h1{font-size:clamp(21px,3vw,32px);line-height:1.04;margin:22px 0 8px;letter-spacing:-.6px}
#meta{font-size:14px;color:#635f59;margin-bottom:16px;font-variant-numeric:tabular-nums}
button,select{font:inherit;font-weight:600;cursor:pointer;background:white;color:inherit;padding:9px 14px;border:1px solid #d9d4ca;border-radius:8px;min-height:44px;max-width:100%}
button:hover,select:hover{border-color:#b32416}button[aria-pressed=true]{background:#b63020;border-color:#b63020;color:white}
button:focus-visible,select:focus-visible,#frame:focus-within{outline:3px solid #bc301f;outline-offset:3px}
#frame{aspect-ratio:16/9;position:relative;overflow:hidden;border-radius:10px;background:#d3d0cd;--cut:50%;isolation:isolate;margin-bottom:16px}
img,input{width:100%;height:100%;position:absolute;inset:0;pointer-events:none}
#old{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
input{padding:0;margin:0;opacity:0;pointer-events:auto;cursor:ew-resize;touch-action:pan-y}
.badge{position:absolute;top:3%;left:2%;font-weight:600;background:#18191bd4;color:white;font-size:clamp(11px,1.3vw,15px);padding:5px 10px;border-radius:6px}
.new{background:#b63020;right:2%;left:auto}
#seam{position:absolute;left:var(--cut);height:100%;top:0;width:2px;background:white;box-shadow:0 0 5px #0005}
#seam:after{content:"↔";position:absolute;top:50%;transform:translate(-50%,-50%);background:white;box-shadow:0 2px 6px #0004;color:#b63020;border-radius:50%;font:bold 20px/36px Arial;text-align:center;width:36px}
small{color:#615e57}
@media(max-width:500px){nav{width:100%;gap:6px}button{flex:auto;font-size:14px;padding:8px}select{width:100%}}
</style>
<header><strong><b>///</b> SLOT<b>CAR</b></strong><select aria-label="Выбрать ракурс"></select></header>
<h1 aria-live="polite"></h1><div id="meta"></div>
<div id="frame">
<img id="now" alt="Кадр версии 0.126.0"><img id="old" alt="Кадр версии 0.125.0">
<span class="badge">0.125.0</span><span class="badge new">0.126.0</span><div id="seam"></div>
<input type="range" min="0" max="100" value="50" step="0.5" aria-label="Доля прежнего кадра в процентах">
</div>
<footer><small>Потяни границу или нажимай ← и →. Ракурсы в паре совпадают.</small>
<nav><button data-cut="100">Было</button><button data-cut="50">Сравнить</button><button data-cut="0">Стало</button></nav></footer>
<script>
const shots=${JSON.stringify(data)};
const $=q=>document.querySelector(q),range=$('input'),menu=$('select'),buttons=document.querySelectorAll('button');
shots.forEach((s,i)=>menu.add(new Option(s.hall+' · '+s.title,i)));
function setCut(value){
 range.value=value;
 $('#frame').style.setProperty('--cut',value+'%');
 $('#seam').hidden=value==0||value==100;
 $('.new').hidden=value>80;
 $('.badge').hidden=value<20;
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cut==value)));
}
function show(){
 const index=Number(menu.value),s=shots[index];
 $('#old').src=s.before;$('#now').src=s.after;
 $('h1').textContent=s.hall+' / '+s.title;
 $('#meta').textContent=(index+1)+' из '+shots.length+'   ·   '+s.preset;
}
menu.onchange=show;range.oninput=()=>setCut(range.value);
buttons.forEach(b=>b.onclick=()=>setCut(b.dataset.cut));
show();setCut(50);
</script>
</html>`;
writeFileSync(process.argv[2]||'Slotcar-surfaces-0.126.0.html',html);
