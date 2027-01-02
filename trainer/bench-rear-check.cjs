// Run electron bench-rear-check.cjs [--shots DIRECTORY] [--small] [--wheels] [--formula] after npm run build.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const formula=process.argv.includes('--formula');
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const win=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
  webPreferences:{partition:'roll-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 const file=join(__dirname,'index.html');
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+240000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  console.error(await js("[el('desk').dataset.page,el('rollAngle').value,el('rollPath').textContent,document.activeElement?.id,document.querySelector('dialog[open]')?.id]"));
  throw Error('Timed out waiting for '+code);
 }
 const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
 const key=keyCode=>{
  for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
 };
 async function shot(name){
  if(at<0)return;
  await frames();
  // Under software WebGL the compositor can lag one camera behind
  // the DOM. Flush the old surface before recording each wheel.
  if(name==='left'||name==='right'){
   await page.capturePage();
   await frames();
  }
  fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
 }
 const {presets}=await import('./pit-parts.js');
 const data=[...presets[small?1:0]];
 if(small)data[3]=3;
 await win.loadFile(file);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'"+(small?'low':'ultra')+"',model:'"+(formula?'f132':small?'prod24':'es32')+"','pit-desk-v1':"+
  JSON.stringify(JSON.stringify(data))+"});0");
 await win.loadFile(file);
 win.focus();page.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.visible=id=>el(id).getClientRects().length>0;
  window.stats=()=>['rollLength','rollPath','rollDiameter','rollDegrees'].map(id=>el(id).textContent);
  window.click=id=>el(id).click();0`);
 const ready="document.hasFocus()&&visible('practice')&&!el('modal').open&&document.querySelector('[data-tool=body]')?.style.top";
 await until(ready);
 const saved=await js("localStorage.getItem('pit-desk-v1')");
 await js("click('homeCamera');0");await until("visible('pitRoll')");
 await js("click('pitRoll');0");await until("visible('rollBar')&&!visible('pitAngles')&&!visible('practice')");
 const initial=await js("stats()");
 console.log('Initial',initial);
 assert.equal(initial[1],'0,00 мм');
 assert.equal(initial[3],'0°');
 await shot('rear');
 assert.ok(await js("visible('rollWheels')"));
 await js("el('rollAngle').value=137;el('rollAngle').dispatchEvent(new Event('input'));0");
 const crank=await js('stats()');
 key('Q');await until("el('rollLeft').ariaPressed==='true'&&!visible('rollBody')");
 for(const [side,label] of [['left','Левая шина'],['right','Правая шина']]){
  if(side==='right'){key('E');await until("el('rollRight').ariaPressed==='true'")}
  const stats=await js("stats()");
  assert.equal(stats[1],crank[1]);assert.equal(stats[3],'137°');
  assert.match(stats[0],/^\d+,\d{3} мм$/);
  assert.match(stats[2],/^Ø \d+,\d{3} мм$/);
  assert.equal(await js("el('rollDiameterText').textContent"),label);
  assert.ok(await js("el('rollWheels').getBoundingClientRect().right<=innerWidth"));
  await shot(side);
 }
 await js("click('rollRight');0");
 assert.deepEqual(await js('stats()'),crank);
 assert.ok(await js("visible('rollBody')&&el('rollRear').ariaPressed==='true'"));
 console.log('Both wheels and crank continuity OK');
 if(process.argv.includes('--wheels')){
  assert.equal(await js("localStorage.getItem('pit-desk-v1')"),saved);
  app.exit(0);return;
 }
 if(!formula){
  key('S');await until("visible('ironPanel')&&!visible('rollWheels')");
  for(const label of ['Left','Right']){
   await js("click('iron"+label+"');0");
   await until("el('iron"+label+"').ariaPressed==='true'");
   await shot('iron-'+label.toLowerCase());
  }
  await js("click('rollRear');0");
 }else{
  assert.ok(!await js("visible('rollIron')"));
  await js("click('rollHome');0");
 }
 await until("visible('rollWheels')&&visible('rollBar')&&!visible('ironPanel')");
 assert.deepEqual(await js('stats()'),initial);
 key('End');await until("el('rollAngle').value==='360'");
 assert.equal((await js('stats()'))[1],initial[0]);
 key('Home');await until("el('rollAngle').value==='0'");
 key('X');await until("el('rollBody').textContent==='Поставить кузов'");
 await shot('bare');
 key('X');await until("el('rollBody').textContent==='Снять кузов'");
 key('C');await until("el('rollGear').ariaPressed==='true'&&!visible('rollBody')");
 await js("el('rollAngle').value=180;el('rollAngle').dispatchEvent(new Event('input'));0");
 assert.equal((await js('stats()'))[3],'180°');
 console.log('Half turn',await js('stats()'));
 await shot('gear');
 const teeth=formula?6:small?9:7;
 assert.equal(await js("el('rollSpec').textContent"),formula?'Коронная · 6/27':small?'М0,40 · 64P · 9/35':'М0,35 · 72P · 7/38');
 assert.ok(await js("el('rollPair').getBoundingClientRect().right<=innerWidth"));
 key('X');await until("el('rollIsolate').ariaPressed==='true'");
 assert.equal(await js("el('rollAngle').value"),'180');
 await shot('pair');
 key('E');await until("el('rollAngle').value>180");
 assert.ok(Math.abs(+await js("el('rollAngle').value")-180-360/teeth)<1e-8);
 key('Q');await until("Math.abs(el('rollAngle').value-180)<1e-8");
 await js("click('rollIsolate');click('rollHome');0");
 assert.equal(await js("el('rollIsolate').ariaPressed"),'false');
 await js("click('rollIsolate');for(let i=0;i<"+teeth+";i++)click('toothNext');0");
 assert.equal(await js("el('rollAngle').value"),'360');
 await js("click('toothPrev');0");
 assert.ok(Math.abs(+await js("el('rollAngle').value")-360+360/teeth)<1e-8);
 console.log('Isolated live pair, pitch steps and endpoints OK');
 key('C');await until("el('rollRear').ariaPressed==='true'&&visible('rollBody')");
 assert.equal(await js("el('rollBody').textContent"),'Снять кузов');
 await js("click('rollPlay');0");
 await until("el('rollAngle').value==='360'&&el('rollPlay').textContent==='Повторить'");
 key('Escape');await until(ready);
 assert.equal(await js("localStorage.getItem('pit-desk-v1')"),saved);
 key('V');await until("visible('rollBar')");
 assert.deepEqual(await js('stats()'),initial);
 await js("click('rollPlay');0");
 key('Escape');await until(ready);await frames();
 assert.equal(await js("el('rollAngle').value"),'0');
 assert.equal(await js("el('desk').dataset.page"),'');
 console.log('Angles, cover, mesh, manual stroke, automatic stroke and return OK');
 await js(`window.pad={connected:true,index:0,id:'Desk',mapping:'standard',axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({value:0}))};
  window.ticks=0;navigator.getGamepads=()=>{ticks++;return [pad]};0`);
 await until("ticks>6&&el('noPad').hidden&&el('padMenus').checked");
 async function press(n){
  for(const down of [1,0]){
   await js("ticks=0;pad.buttons["+n+"].value="+down);
   await until(down?"ticks>=1":"ticks>=2");
  }
 }
 key('V');await until("visible('rollBar')");
 await press(15);assert.ok(+await js("el('rollAngle').value")>=5);
 await press(2);assert.equal(await js("el('rollBody').textContent"),'Поставить кузов');
 await press(12);assert.equal(await js("el('rollLeft').ariaPressed"),'true');
 await press(13);assert.equal(await js("el('rollRight').ariaPressed"),'true');
 await press(3);assert.equal(await js("el('rollGear').ariaPressed"),'true');
 assert.equal(await js("visible('rollWheels')"),false);
 assert.equal(await js("el('rollIsolate').ariaPressed"),'false');
 await press(2);assert.equal(await js("el('rollIsolate').ariaPressed"),'true');
 const before=+await js("el('rollAngle').value");
 await press(13);assert.ok(Math.abs(+await js("el('rollAngle').value")-before-360/teeth)<1e-8);
 await press(12);assert.ok(Math.abs(+await js("el('rollAngle').value")-before)<1e-8);
 await press(5);assert.equal((await js('stats()'))[1],initial[0]);
 await press(4);assert.deepEqual(await js('stats()'),initial);
 await press(0);await until("el('rollAngle').value>0");
 await press(1);await until(ready);await frames();
 assert.equal(await js("el('rollAngle').value"),'0');
 assert.equal(await js("localStorage.getItem('pit-desk-v1')"),saved);
 console.log('Controller step, body, camera, stops, play and exit OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
