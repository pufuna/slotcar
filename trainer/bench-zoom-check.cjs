// Run electron bench-zoom-check.cjs after npm run build. Optional --small
// or --compare, with --shots DIRECTORY for captures. The camera is
// controlled only through game input.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const win=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
  webPreferences:{partition:'lens-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 const file=join(__dirname,'index.html');
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+65000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  console.error(await js("[el('desk').dataset.page,el('benchLens').hidden,el('lensScale').value,document.activeElement?.id,document.querySelector('dialog[open]')?.id]"));
  throw Error('Timed out waiting for '+code);
 }
 const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
 const key=keyCode=>{
  for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
 };
 async function shot(name){
  if(at<0)return;
  await frames();
  fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
 }
 const {presets}=await import('./pit-parts.js');
 await win.loadFile(file);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'"+(small?'low':'ultra')+"',model:'es32','pit-desk-v1':"+
  JSON.stringify(JSON.stringify(presets[small?1:0]))+"});0");
 await win.loadFile(file);
 win.focus();page.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.tool=id=>document.querySelector('[data-tool='+id+']');
  window.pot=()=>tool('ink-ffcd11');
  window.xy=b=>{const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
  window.activeLens=()=>el('homeLoupe').ariaPressed==='true';0`);
 const ready="document.hasFocus()&&!el('benchLens').hidden&&pot()?.style.top&&!el('modal').open";
 await until(ready);
 const pos=await js('xy(pot())'),center=await js("xy(el('pitCanvas'))");
 if(process.argv.includes('--compare')){
  // Lower the eye towards the car. Switch the existing optics preference
  // on the same seat without changing the lens or tool position.
  const [x,y]=center.map(Math.round);
  page.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,x,y});
  page.sendInputEvent({type:'mouseMove',modifiers:['leftButtonDown'],x:x+35,y:y-58});
  page.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:x+35,y:y-58});
  await frames();
  await js("tool('body').focus({preventScroll:true});0");
  key('f');await until('activeLens()');await frames();
  await js("document.activeElement.blur();0");await sleep(400);await frames();
  assert.ok(await js("el('lens').checked"));
  const body=await js("xy(tool('body'))");
  const sample=()=>js(`(()=>{
   const c=el('pitCanvas');
   const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height);
   let hash=0;
   for(let i=0;i<data.length;i+=64)hash=Math.imul(hash+data[i],31)|0;
   return hash;
  })()`);
  const on=await sample();await shot('optical');
  await js("el('lens').click();0");
  // A fresh user zoom also invalidates a stationary workbench.
  key('f');await until('!activeLens()');await frames();
  await js("tool('body').focus({preventScroll:true});0");
  key('f');await until('activeLens()');await frames();
  await js("document.activeElement.blur();0");await sleep(400);await frames();
  assert.equal(await js("el('lens').checked"),false);
  assert.deepEqual(await js("xy(tool('body'))"),body);
  const off=await sample();await shot('plain');
  if(small)assert.equal(on,off);else assert.notEqual(on,off);
  console.log('Fixed view, lens on / off',body,on,off);
  app.exit(0);return;
 }
 await shot('desk');
 const [x,y]=pos.map(Math.round);
 assert.equal(await js("document.elementFromPoint("+x+","+y+").id"),'pitCanvas');
 page.sendInputEvent({type:'mouseMove',x,y});
 page.sendInputEvent({type:'mouseWheel',x,y,deltaY:945,deltaX:0});
 await until("activeLens()");
 await frames();
 const moved=await js('xy(pot())');
 console.log('Wheel',pos,moved,await js("el('lensScale').value"));
 assert.ok(Math.hypot(moved[0]-x,moved[1]-y)<6);
 assert.notEqual(await js("getComputedStyle(el('homeLoupe').querySelector('svg')).color===getComputedStyle(el('homeLoupe')).backgroundColor"),true);
 await shot('paints');

 // Panning must not select a different pot on release.
 page.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,x,y});
 page.sendInputEvent({type:'mouseMove',modifiers:['leftButtonDown'],x:x+68,y:y-30});
 page.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:x+68,y:y-30});
 await frames();
 const after=await js('xy(pot())');
 assert.ok(Math.abs(after[0]-moved[0]-68)<1&&Math.abs(after[1]-moved[1]+30)<1);
 assert.equal(await js("document.querySelector('dialog[open]')?.id||el('desk').dataset.page"),'');
 key('Escape');await until('!activeLens()');await frames();
 assert.deepEqual(await js('xy(pot())'),pos);
 console.log('Pan and return OK');

 for(const [id,file] of [['service','oil'],['tyres','tyres'],['body','car'],['ink-ffcd11','focus']]){
  await js("tool('"+id+"').focus({preventScroll:true});0");
  key('f');await until("activeLens()");await frames();
  const focus=await js("xy(tool('"+id+"'))");
  console.log(id,focus,center);
  assert.ok(Math.hypot(focus[0]-center[0],focus[1]-center[1])<1);
  await js('document.activeElement.blur();0');
  await frames();
  await shot(file);
  if(id.startsWith('ink'))break;
  key('f');await until('!activeLens()');await frames();
 }
 await js("el('lensMore').click();0");await frames();
 assert.equal(await js("el('lensScale').value"),'7,5×');
 await js("el('lensLess').click();0");await frames();
 assert.equal(await js("el('lensScale').value"),'5,0×');
 key('=');await until("el('lensScale').value==='7,5×'");
 key('-');await until("el('lensScale').value==='5,0×'");await frames();
 const [px,py]=center.map(Math.round);
 for(const type of ['mouseDown','mouseUp'])page.sendInputEvent({type,button:'left',clickCount:1,x:px,y:py});
 await until("el('studio').open");
 assert.equal(await js("el('coatBase').value"),'#ffcd11');
 assert.ok(await js("el('benchLens').hidden&&!activeLens()"));
 await js("el('coatCancel').click();0");await until("!el('studio').open");
 if(await js("!el('bodyBar').hidden"))await js("document.querySelector('#bodyBar .toDesk').click();0");
 await until(ready);
 console.log('Picked exact pigment and exited studio');
 await js("el('homeLoupe').click();0");await until('activeLens()');
 key('c');await until("el('pitHall').ariaPressed==='true'&&el('benchLens').hidden&&!activeLens()");
 key('c');await until(ready);await frames();
 assert.deepEqual(await js('xy(pot())'),pos);
 console.log('Hall, desk and perspective reset OK');

 // Use the normal controller polling path, including the default RT throttle.
 await js(`window.pad={connected:true,index:0,id:'Desk',mapping:'standard',axes:[0,0,0,0],
   buttons:Array.from({length:17},(_,i)=>({value:i===7?1:0}))};
  window.ticks=0;navigator.getGamepads=()=>{ticks++;return [pad]};0`);
 await until("ticks>6&&el('noPad').hidden&&el('padMenus').checked");
 assert.equal(await js('activeLens()'),false);
 await js("pad.buttons[7].value=0;ticks=0");await until('ticks>3');
 await js("pad.buttons[7].value=1;0");
 await until('activeLens()');
 await js("pad.buttons[7].value=0;pad.buttons[1].value=1;0");
 await until('!activeLens()');await frames();
 assert.deepEqual(await js('xy(pot())'),pos);
 console.log('RT neutral interlock, zoom and B OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
