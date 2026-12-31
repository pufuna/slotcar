// node standalone.mjs Slotcar-Controller-0.136.0.html
import { readFileSync, writeFileSync } from 'node:fs';
const path = name => new URL('./'+name,import.meta.url);
const ui = readFileSync(path('demo.html'),'utf8');
const files = Array.from({length:9},(_,i)=>'orsk-stroke-'+i+'.jpg')
  .concat('orsk-step-3.jpg','orsk-step-6.jpg');
const frames = files.map(name=>'data:image/jpeg;base64,'+readFileSync(path(name)).toString('base64'));
const ready = ui.replace(/^const frames=.*;$/m,()=> 'const frames='+JSON.stringify(frames)+';');
if (!process.argv[2] || ready===ui) throw Error('Укажите выходной файл и проверьте список кадров в demo.html');
writeFileSync(process.argv[2],ready);
