// node compare.mjs output.html — standalone comparison, no external URLs.
import {readFileSync,writeFileSync} from 'node:fs';
const shots=[
 ['kuznetsk-wide3','Кузнецк','Свет на паркете'],
 ['orsk-grid3','Орск','Место пилота'],
 ['ufa-wide3','Уфа · СЮТ','Боковые окна'],
 ['anaconda-grid3','Анаконда','Свет из верхнего ряда окон'],
 ['umelets-wide3','Уфа · Умелец','Потолочные панели'],
 ['orsk-bridge3','Орск','Вид от моста'],
 ['orsk-close3','Орск','ES-24 на старте'],
 ['kuznetsk-close3','Кузнецк','G-7 на старте'],
 ['orsk-grid0','Орск','Место пилота · низкое качество']
];
const src=(key,file)=>'data:image/jpeg;base64,'+readFileSync(new URL(file+'/'+key+'.jpg',import.meta.url)).toString('base64');
const data=shots.map(([key,hall,title])=>({hall,title,before:src(key,'before'),after:src(key,'after')}));
const html=`<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Slotcar Training · Сравнение света</title>
<style>
*{box-sizing:border-box}
body{margin:0 auto;width:min(100%,1440px,151vh);background:#faf6f0;color:#201f1d;padding:clamp(12px,2vw,24px);font:16px/1.3 Arial,sans-serif}
header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
b{font:italic 1000 21px Arial;letter-spacing:-.7px}b i{color:#c33323}
h1{font-size:clamp(20px,3vw,32px);line-height:1.04;margin:20px 0 12px;letter-spacing:-.6px}
button,select{font:inherit;font-weight:600;cursor:pointer;background:white;color:inherit;padding:10px 12px;border:1px solid #dcd7d0;border-radius:9px;min-height:44px;max-width:100%}
button:hover,select:hover{border-color:#b32416}button:active{color:#b32416}
button:focus-visible,select:focus-visible,#frame:focus-within{outline:3px solid #bd321f;outline-offset:3px}
#frame{aspect-ratio:16/9;position:relative;overflow:hidden;border-radius:12px;background:#d3d0cd;--cut:50%;isolation:isolate}
img,input{width:100%;height:100%;position:absolute;inset:0;pointer-events:none}
#old{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
input{padding:0;margin:0;opacity:0;pointer-events:auto;cursor:ew-resize;touch-action:pan-y}
.badge{position:absolute;top:3%;left:2%;font-weight:600;letter-spacing:.3px;background:#18191bd4;color:white;font-size:clamp(11px,1.3vw,15px);padding:6px 12px;border-radius:6px}
.new{background:#b63020;right:2%;left:auto}
#seam{position:absolute;left:var(--cut);height:100%;top:0;width:2px;background:white;box-shadow:0 0 5px #0005}
#seam:after{content:'‹ ›';position:absolute;top:50%;left:1px;transform:translate(-50%,-50%);white-space:pre;background:#fff;color:#c33223;font:bold 24px/42px Arial;width:42px;text-align:center;border-radius:50%;box-shadow:0 2px 8px #0004}
footer{padding-top:14px}small{color:#625f59;font-size:14px}.row{gap:6px}
@media(max-width:720px){body{width:100%}select{width:100%;font-size:14px}h1{margin-top:8px}#seam:after{width:32px;line-height:32px}button{font-size:14px}}
</style>
<header><b><i>///</i> SLOT<i>CAR</i></b><small id="count"></small><select id="shot" aria-label="Ракурс"></select></header>
<h1 aria-live="polite"></h1>
<div id="frame">
<img id="now" alt="Новый свет"><img id="old" alt="Прежний свет">
<span class="badge">0.90.0</span><span class="badge new">0.91.0</span><div id="seam"></div>
<input type="range" min="0" max="100" value="50" step="0.5" aria-label="Доля прежнего кадра в процентах">
</div>
<footer><small>Потяни границу или нажимай ← и →. Ракурс и разрешение в паре одинаковые.</small>
<div class="row"><button data-cut="100">Было</button><button data-cut="50">Сравнить</button><button data-cut="0">Стало</button></div></footer>
<script>
const shots=${JSON.stringify(data)};
const $=q=>document.querySelector(q),range=$('input'),menu=$('select');
shots.forEach((s,i)=>menu.add(new Option(s.hall+' · '+s.title,i)));
function setCut(value){
 range.value=value;
 $('#frame').style.setProperty('--cut',value+'%');
 $('#seam').hidden=value==0||value==100;
 $('.new').hidden=value>82;
 $('.badge').hidden=value<18;
}
function show(){
 const index=Number(menu.value),s=shots[index];
 $('#old').src=s.before;$('#now').src=s.after;
 $('h1').textContent=s.hall+' / '+s.title;
 $('#count').textContent=(index+1)+' из '+shots.length+'   ·   1440 × 810   ·   '+(index===8?'Низкое':'Ультра');
}
menu.onchange=show;range.oninput=()=>setCut(range.value);
document.querySelectorAll('button').forEach(b=>b.onclick=()=>setCut(b.dataset.cut));
show();setCut(50);
</script>
</html>`;
writeFileSync(process.argv[2]||'Slotcar-lighting-0.91.0.html',html);
