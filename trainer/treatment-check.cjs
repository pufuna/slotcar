// Run with electron treatment-check.cjs after npm run build. A fresh partition
// protects the player's bench. Add --pad to test the shoulder buttons.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1450,height:850,useContentSize:true,frame:false,
  webPreferences:{partition:'treatment-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents;
 const js=code=>page.executeJavaScript(code);
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+45000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  throw Error('Timed out waiting for '+code);
 }
 const path=join(__dirname,'index.html');
 await win.loadFile(path);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'prod32'});0");
 await win.loadFile(path);
 win.focus();page.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.show=id=>!!el(id)?.getClientRects().length;
  window.click=id=>el(id).click();
  window.coat=()=>document.querySelector('[data-tool=wheels]').click();
  window.treat=()=>JSON.parse(localStorage['setup-prod32']||'{}').treatment;
  window.measure=()=>['wheelLeft','wheelRight','wheelDiff'].map(id=>el(id).textContent);
  window.forecast=value=>{el('wheelTime').value=value;el('wheelTime').dispatchEvent(new Event('input'))};0`);
 // Native modal close is deferred. Wait until the tools are back on
 // the desk before the next click, especially after cancelling a draft.
 const ready="show('practice')&&!el('modal').open&&document.querySelector('[data-tool=wheels]')?.style.top";
 await until(ready);
 const fresh=await js("treat()");
 await js("coat();0");
 await until("show('wheelTreat')");
 if(process.argv.includes('--pad')){
  // Exercise the same polling path as a standard controller. One blank
  // poll after every edge also makes this independent of rendering speed.
  await js(`window.padKeys=[];
   window.testPad={id:'Service Test',connected:true,index:0,mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
   navigator.getGamepads=()=>{
    const down=padKeys.shift();
    testPad.buttons.forEach((b,i)=>b.value=+(down===i));
    return [testPad];
   };0`);
  await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
  async function press(n){
   await js("padKeys.push("+n+",-1)");
   await until("!padKeys.length");
   return js("document.querySelector('.padFocus')?.id");
  }
  const fields=await js("[...el('tuneFields').querySelectorAll('select:not(:disabled)')].map(e=>e.id)");
  for(const name of fields)assert.equal(await press(5),name);
  assert.ok(fields.includes('tune-treatment'));
  assert.equal(await press(4),fields.at(-2));
  assert.equal(await press(5),fields.at(-1));
  assert.equal(await press(5),'wheelTime');
  assert.equal(await press(5),'wheelTreat');
  await press(0);
  assert.equal(await js("el('wheelGrip').textContent"),'+3,50 %');
  assert.equal(await press(4),'wheelTime');
  await press(15);
  assert.equal(await js("el('wheelTime').value"),'1');
  assert.equal(await js("el('wheelCoatTitle').textContent"),'Эффект пропитки · +1 мин');
  await press(1);await until(ready);
  assert.equal(await js('treat()'),fresh);
  console.log('Controller field selection, coating, forecast and cancellation OK');
  app.exit(0);return;
 }
 const wheels=await js('measure()');
 await js("click('wheelTreat');0");
 assert.equal(await js("el('wheelGrip').textContent"),'+3,50 %');
 assert.equal(await js("el('wheelDrag').textContent"),'+0,36 м/с²');
 await js("forecast(10);0");
 assert.equal(await js("el('wheelGrip').textContent"),'+1,37 %');
 assert.notDeepEqual(await js('measure()'),wheels);
 await js("click('wheelTreat');0");
 assert.deepEqual(await js('measure()'),wheels);
 assert.equal(await js("el('wheelGrip').textContent"),'0,00 %');
 await js("click('wheelTreat');click('tuneCancel');0");
 await until(ready);assert.equal(await js('treat()'),fresh);
 await js("coat();click('wheelTreat');click('tuneApply');0");
 await until(ready+"&&treat()==='sticky'");
 await js("coat();0");await until("show('wheelLathe')");
 assert.equal(await js("show('wheelTreat')"),false);
 await js("click('tuneCancel');0");await until(ready);
 console.log('Application, preview and cancellation OK');

 // On an actual practice run, wear the pair and go straight to the bench.
 await js("click('practice');0");
 await until("document.body.classList.contains('driving')");
 page.sendInputEvent({type:'keyDown',keyCode:'Space'});
 await until("Number(el('roadSpeed').textContent)>0");
 page.sendInputEvent({type:'keyUp',keyCode:'Space'});
 await js("click('workshop');0");await until(ready);
 console.log('Back on desk after driving');
 await js("coat();0");await until("show('wheelTreat')");
 assert.equal(await js("el('wheelTreat').textContent"),'Обновить пропитку');
 const actual=await js('measure()');
 await js("click('wheelTreat');0");
 assert.match(await js("el('refitSummary').innerText"),/обновление цепкой/i);
 assert.deepEqual(await js('measure()'),actual);
 await js("click('kitGear');click('kitWheels');0");
 console.log('Return from drive tab OK');
 assert.equal(await js("el('wheelTreat').ariaPressed"),'true');
 await js("click('tuneCancel');0");await until(ready);
 win.setContentSize(920,560);
 await until('innerHeight===560');
 await js("coat();el('wheelTreat').scrollIntoView({block:'center'});el('wheelTreat').focus();0");
 await until("show('wheelTreat')&&document.activeElement===el('wheelTreat')");
 page.sendInputEvent({type:'keyDown',keyCode:'Space'});
 page.sendInputEvent({type:'keyUp',keyCode:'Space'});
 await until("el('wheelTreat').ariaPressed==='true'");
 assert.ok(await js("el('fitScroll').scrollWidth<=el('fitScroll').clientWidth+1&&el('tuneApply').getBoundingClientRect().bottom<=innerHeight"));
 await js("click('tuneApply');0");await until(ready);
 await js("coat();0");await until("show('wheelLathe')");
 assert.equal(await js("show('wheelTreat')"),false);
 assert.deepEqual(await js('measure()'),actual);
 await js("click('tuneCancel');0");await until(ready);
 await js("click('wearButton');0");await until("show('setLabel')");
 assert.match(await js("el('setLabel').textContent"),/\+3,50\s%/);
 assert.equal(await js("el('setSpare').disabled"),true);
 assert.ok(await js("el('tyrePanel').scrollHeight<=el('tyrePanel').clientHeight+1&&el('changeSet').getBoundingClientRect().bottom<=innerHeight"));
 console.log('Worn pair, keyboard recoat, tab change and compact layout OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),300000);
