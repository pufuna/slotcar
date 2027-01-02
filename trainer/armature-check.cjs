// Run electron armature-check.cjs [--shots DIRECTORY] [--small] [--mount [--club|--laminate|--wing|--formula]|--brushes|--bearings|--bushes|--junior [--play]] after npm run build.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const mount=process.argv.includes('--mount');
 const formula=mount&&process.argv.includes('--formula');
 const wing=mount&&process.argv.includes('--wing');
 const club=mount&&process.argv.includes('--club');
 const laminate=mount&&process.argv.includes('--laminate');
 const brushes=process.argv.includes('--brushes');
 const junior=process.argv.includes('--junior'),plain=process.argv.includes('--bushes');
 const supports=plain||junior||process.argv.includes('--bearings');
 const playOnly=junior&&process.argv.includes('--play');
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const win=new BrowserWindow({width:small?950:mount?1520:1280,height:small?580:mount?900:760,useContentSize:true,frame:false,
  webPreferences:{partition:'armature-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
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
  throw Error('Timed out waiting for '+code);
 }
 async function shot(name){
  await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  if(at>=0){
   // Software WebGL can still be presenting the previous surface when
   // the DOM already reports the new slider or selected cover.
   if(brushes||supports||mount){
    await page.capturePage();
    await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   }
   fs.writeFileSync(join(process.argv[at+1],name+'.jpg'),(await page.capturePage()).toJPEG(97));
  }
  console.log(name);
 }
 await win.loadFile(file);
 const id=formula?'f132':wing?'g7':laminate?'junior24':club?(small?'junior32':'prod32'):plain?'prod24':junior?'junior24':supports||mount?(small?'es32':'es24'):(small?'prod24':'es32');
 const quality=small?'low':'high';
 await js(`Object.assign(localStorage,{course:'orsk',graphicsQuality:'${quality}',model:'${id}',
  'setup-es32':JSON.stringify({frame:'horky',rotor:'z25'}),'setup-prod24':JSON.stringify({arm12:'ps',carbon:'k476',spring:'c255',shunts:'silver'})});0`);
 if(mount){
  const setup=formula?{frame:'dubick',drive:'bldc',unit:small?'d6':'f32'}:wing?{frame:small?'wide':'m531r',drive:'bldc',unit:small?'d6h':'p20'}:
   laminate?{frame:small?'kolhoza':'one',drive:'bldc',unit:small?'p9':'ru9'}:
   club?{frame:small?'parma':'c1',drive:'bldc',unit:small?'p9':'adapter'}:
   {frame:small?'genesis':'dubick',drive:'bldc',unit:small?'zh12':'d6'};
  await js(`localStorage['setup-${id}']=JSON.stringify(${JSON.stringify(setup)});0`);
 }
 await win.loadFile(file);
 await js(`window.el=id=>document.getElementById(id);
  window.shown=id=>!!el(id).getClientRects().length;
  window.click=id=>el(id).click();
  window.view=name=>document.querySelector('#rotorAngles [data-focus="'+name+'"]').click();0`);
 await until("shown('practice')");
 const key='setup-'+id,before=await js("localStorage['"+key+"']");
 await js("click('homePair');0");
 await until("shown('kitMotor')");
 if(mount){
  await js("click('kitMotor');0");
  await until("shown('mountView')");
  await js("el('mountView').scrollIntoView({block:'nearest'});click('mountView');0");
  await until("el('fitName').textContent.startsWith('Стойка')");
  assert.match(await js("el('fitName').textContent"),formula?/Dubick F1/:wing?(small?/Wide Rail Xtra/:/M531R/):laminate?(small?/KOLHOZA/:/Стеклотекстолит/):club?(small?/Parma International/:/Cheetah 11/):small?/Mack Genesis/:/Dubick/);
  if(formula)assert.match(await js("el('kitDescription').textContent"),/четыре проушины/);
  if(wing)assert.match(await js("el('kitDescription').textContent"),small?/заклёпки/:/хвостовику/);
  if(laminate)assert.match(await js("el('kitDescription').textContent"),small?/заклёпки/:/фольге/);
  await shot('fork');
  await js("click('mountView');0");
  await until("el('mountView').textContent==='Рассмотреть стойку'");
  await shot('return');
  assert.equal(await js("localStorage['"+key+"']"),before);
  console.log('mount OK',id);app.exit(0);return;
 }
 if(supports){
  await js(`click('kitRide');
   document.querySelector('#barAngles [data-part=bridge]').click();
   window.axleView=k=>document.querySelector('#bridgePanel [data-view='+k+']').click();
   if(!${playOnly})axleView('bushes');0`);
  await until("shown('bridgeStats')");
  if(plain){
   assert.equal(await js("shown('bearingTurn')||shown('bearingCover')"),false);
   assert.match(await js("el('fitName').textContent"),/B1300/);
   await shot('bushes');
  }else if(!playOnly){
   await until("shown('bearingTurn')&&el('bearingAngle').textContent==='0°'");
   const shield=junior||!small;
   assert.equal(await js("shown('bearingCover')"),shield);
   if(shield)await js("click('bearingCover');0");
   await js("el('bearingTurn').value=210;el('bearingTurn').dispatchEvent(new Event('input',{bubbles:true}));0");
   assert.equal(await js("el('bearingAngle').textContent"),'210°');
   assert.equal(await js("el('fitHint').textContent"),junior?'Сепаратор ≈ 84,7°':'Сепаратор ≈ 79,2°');
   assert.ok(await js(`['bearingTurn','fitReset','bearingAngle','fitHint'].every(id=>{
    const r=el(id).getBoundingClientRect();
    return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
   })`));
   await shot('pair');
   await js("axleView('bearingParts');0");
   await until("!shown('bearingTurn')&&!shown('bearingCover')");
   await shot('parts');
   await js("axleView('bushes');0");
   await until("shown('bearingTurn')&&el('bearingAngle').textContent==='210°'");
   if(shield)assert.match(await js("el('bearingCover').textContent"),/Поставить/);
   await js("click('fitReset');0");
   await until("el('bearingTurn').value==='0'&&el('bearingAngle').textContent==='0°'");
   if(shield)assert.match(await js("el('bearingCover').textContent"),/Снять/);
  }
  if(junior){
   async function read(shift,ring,edge,opposite,mode='gapWasher'){
    await until("shown('axleShift')&&shown('gapBoard')&&!shown('bearingTurn')&&!shown('bearingCover')");
    assert.deepEqual(await js(`[+el('axleShift').value,...['gapWasher','gapBoard','bridgeDepth'].map(id=>el(id).lastElementChild.textContent),el('${mode}').getAttribute('aria-pressed')]`),[shift,ring+' мм',edge+' мм',opposite+' мм','true']);
    assert.ok(await js(`['bridgeViews','rearPlay','bridgeStats'].every(id=>{
     const list=el('fitScroll').getBoundingClientRect(),r=el(id).getBoundingClientRect();
     return r.top>=list.top&&r.bottom<=list.bottom;
    })`));
    assert.ok(await js(`['gapWasher','gapBoard','axleShift','shiftValue','fitReset'].every(id=>{
     const r=el(id).getBoundingClientRect();
     return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
    })`));
   }
   await js("axleView('playRest');0");
   await read(0,'0,122','0,275','0,038');
   await shot('assembled');
   await js("click('gapBoard');axleView('playWheel');0");
   await read(122,'0,000','0,153','0,160','gapBoard');
   await shot('board');
   await js("el('axleShift').value=42;el('axleShift').dispatchEvent(new Event('input',{bubbles:true}));0");
   await read(42,'0,080','0,233','0,080','gapBoard');
   await js("axleView('playGear');0");
   await read(-38,'0,160','0,313','0,000','gapBoard');
   await shot('away');
   await js("click('gapWasher');0");
   await read(-38,'0,160','0,313','0,000');
   if(playOnly){
    await js("el('pitCanvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true,cancelable:true}));0");
    await shot('zoom');
    await js("el('pitCanvas').dispatchEvent(new WheelEvent('wheel',{deltaY:1500,bubbles:true,cancelable:true}));0");
    const {x,y}=await js("(()=>{const r=el('pitCanvas').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()");
    page.sendInputEvent({type:'mouseDown',button:'left',x,y,clickCount:1});
    page.sendInputEvent({type:'mouseMove',modifiers:['leftButtonDown'],x:x-39,y:y+72});
    page.sendInputEvent({type:'mouseUp',button:'left',x:x-39,y:y+72,clickCount:1});
    await shot('orbit');
    await js("click('gapWasher');0");
    await read(-38,'0,160','0,313','0,000');
   }
   await js("axleView('playWheel');0");
   await read(122,'0,000','0,153','0,160');
   await shot('seated');
   await js("click('fitReset');0");
   await read(0,'0,122','0,275','0,038');
   await js("axleView('posts');0");
   await until("!shown('gapBoard')&&!shown('axleShift')");
  }
  await js("click('kitGear');0");await until("!shown('bearingTurn')&&!shown('bearingCover')");
  assert.equal(await js("localStorage['"+key+"']"),before);
  console.log(id,quality,'supports OK');
  app.exit(0);
  return;
 }
 if(brushes){
  await js("click('kitMotor');click('motorBrushes');0");
  await until("shown('brushWear')&&el('brushLoss').textContent==='0%'");
  assert.match(await js("el('fitHint').textContent"),/Износ щёток · 0%/);
  assert.equal(await js(`['brushWear','fitReset','brushLoss','fitHint'].every(id=>{
   const r=el(id).getBoundingClientRect();
   return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
  })`),true);
  await shot('assembled');
  await js("click('brushOpen');0");
  await shot('fresh');
  await js("el('brushWear').value=87;el('brushWear').dispatchEvent(new Event('input',{bubbles:true}));0");
  await until("el('brushLoss').textContent==='87%'");
  assert.match(await js("el('fitHint').textContent"),/Износ щёток · 0%/);
  await shot('worn');
  await js("click('brushFace');0");
  assert.equal(await js("el('brushWear').value"),'87');
  await js("click('fitReset');0");
  await until("el('brushLoss').textContent==='0%'&&el('brushWear').value==='0'");
  await js("el('brushWear').value=100;el('brushWear').dispatchEvent(new Event('input'));click('motorMain');0");
  await until("!shown('brushWear')");
  await js("click('motorBrushes');0");
  await until("shown('brushWear')&&el('brushLoss').textContent==='0%'");
  await js("click('kitGear');0");await until("!shown('brushWear')");
  assert.equal(await js("localStorage['"+key+"']"),before);
  console.log(id,quality,'brushes OK');
  app.exit(0);
  return;
 }
 await js("click('kitMotor');view('rotorSide');0");
 await until("shown('armTurn')&&el('armAngle').textContent==='0°'");
 assert.match(await js("el('fitHint').textContent"),/Износ коллектора/);
 assert.equal(await js(`['armTurn','fitReset','armAngle','fitHint'].every(id=>{
  const r=el(id).getBoundingClientRect();
  return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
 })`),true);
 await shot('stand');
 await js("el('armTurn').value=73;el('armTurn').dispatchEvent(new Event('input',{bubbles:true}));0");
 await until("el('armAngle').textContent==='73°'");
 await shot('turn');
 await js("view('rotorEnd');0");await until("!shown('armTurn')");
 await js("view('rotorSide');0");await until("shown('armTurn')&&el('armAngle').textContent==='73°'");
 await js("click('fitReset');0");await until("el('armAngle').textContent==='0°'&&el('armTurn').value==='0'");
 await js("click('kitGear');0");await until("!shown('armTurn')");
 assert.equal(await js("localStorage['"+key+"']"),before);
 console.log(id,quality,'OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
