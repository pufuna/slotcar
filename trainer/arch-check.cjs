// Run electron arch-check.cjs [--small] [--staged] [--shots DIR].
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const win=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
  webPreferences:{partition:'arch-test',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+240000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await new Promise(r=>setTimeout(r,140));
  }
  throw Error('Timed out waiting for '+code);
 }
 const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
 const view=side=>js("document.querySelector('[data-view="+side+"]').click();0");
 const adjust=(id,value)=>js("el('"+id+"').value="+value+";el('"+id+"').dispatchEvent(new Event('input',{bubbles:true}));0");
 const status=()=>js("['archDiameter','archDent','archMetric','archReading','shellOffset','rollBefore','rollAfter'].map(k=>el(k).textContent)");
 async function shot(name){
  console.log(name,await status());
  if(at<0)return;
  await frames();await page.capturePage();await frames();
  fs.writeFileSync(join(process.argv[at+1],name+'.jpg'),(await page.capturePage()).toJPEG(95));
 }
 const path=join(__dirname,process.argv.includes('--staged')?'dist/win/resources/app':'','index.html');
 await win.loadFile(path);
 await js("Object.assign(localStorage,{course:'ufa',model:'"+(small?'prod32':'es24')+"',graphicsQuality:'low'});0");
 await win.loadFile(path);
 await js(`window.el=id=>document.getElementById(id);
  window.visible=id=>el(id).getClientRects().length>0;
  window.click=id=>el(id).click();0`);
 await until("visible('practice')&&!el('modal').open&&document.querySelector('[data-tool=body]')?.style.top");
 const open=async()=>{
  await js("click('homePair');0");await until("visible('kitRepair')");
  await js("click('kitRepair');0");await until("visible('repairPanel')");
  await view('archLeft');await until("visible('archSection')");
 };
 await open();
 const fresh=await status();
 assert.equal(fresh[2],'Зазор сбоку');
 await shot('fresh');
 await js("click('exampleHit');0");
 assert.equal(await js("visible('tuneService')"),false);
 assert.equal((await status())[2],'Сжатие');
 assert.equal(await js("el('archTime').getBoundingClientRect().top>=0&&el('rollAfter').getBoundingClientRect().bottom<=el('fitScroll').getBoundingClientRect().bottom"),true);
 await adjust('impactSpeed',8);
 assert.equal(await js("el('archZoom').textContent"),'×4');
 const hit=await status();
 assert.equal(hit[2],'Сжатие');
 assert.notEqual(hit[5],hit[6]);
 await shot('rub');
 await adjust('archTime',20);
 const worn=await status();
 assert.equal(worn[2],'Зазор сверху');
 assert.notEqual(worn[0],hit[0]);
 assert.equal(worn[1],hit[1]);
 assert.equal(worn[5],worn[6]);
 await shot('worn');
 await view('archRight');
 assert.deepEqual((await status()).slice(0,4),worn.slice(0,4));
 assert.ok(await js("el('archSide').getAttribute('transform').startsWith('translate(0 ')"));
 await adjust('archTime',0);
 assert.deepEqual((await status()).slice(0,4),hit.slice(0,4));
 await adjust('archTime',60);
 assert.ok(await js("el('archLimit').classList.contains('warn')"));
 await js("click('exampleHit');0");
 assert.equal((await status())[0],fresh[0]);
 assert.equal(await js("visible('tuneService')&&!visible('archTime')"),true);
 await view('repair');
 assert.equal(await js("visible('archSection')"),false);
 await js("click('exampleHit');0");await adjust('archTime',20);
 await js("click('tuneApply');0");await until("visible('practice')&&!el('modal').open");
 await open();
 assert.deepEqual((await status()).slice(0,5),fresh.slice(0,5));
 assert.equal(await js("visible('archTime')"),false);
 console.log('Both sides, wear, coast, reset and save isolation OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
