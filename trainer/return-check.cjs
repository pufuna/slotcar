// Run with electron return-check.cjs after npm run build.
// Switch events and reload in the same isolated, in-memory profile.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1060,height:656,frame:false,useContentSize:true,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-return'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){console.log(e.message);app.exit(3)}});
 const file=require('node:path').join(__dirname,'index.html');
 const ready=async code=>{for(let i=0;i<120;i++){if(await js("Boolean("+code+")"))return;await sleep(150)}throw Error("timeout "+code)};
 const load=async()=>{
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.click=id=>el(id).click();
   window.visible=id=>!!el(id)?.getClientRects().length;
   window.tray=()=>!!document.querySelector('[data-tool=removed]');
   window.summary=()=>[...['homeTrack','modelCard','homeFrame','homePair'].map(id=>el(id).querySelector('b').textContent),el('badge').textContent,el('practice').textContent.trim(),tray(),el('paintName').textContent,el('basePaint').value,el('trimPaint').value];
   window.saved=()=>['course','model','lane','prod32Tyres','setup-prod32','paint-prod32'].map(k=>localStorage.getItem(k));
   0`);
  await ready("visible('practice')");
 };
 const exit=async()=>{
  await js("click('botBar');0");
  await ready("visible('raceHome')");
  await js("click('raceHome');0");
  await ready("visible('practice')&&!el('modal').open");
 };
 const start=async()=>{
  if(await js("el('dispatch').open"))await js("click('callStart');0");
  await ready("visible('botBar')&&!el('modal').open");
 };
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',lane:6,model:'es24',graphicsQuality:'low'});0");
 await load();
 await js("click('cup');click('tourGo');0");
 await start();await exit();
 await js("Object.assign(localStorage,{course:'orsk',lane:3,model:'prod32','paint-prod32':'s1:#065853#fed202','setup-prod32':JSON.stringify({spur:35,pinion:9})});0");
 await load();
 await js("click('practice');click('pause');click('wearButton');document.querySelector('[data-tyres=colour]').click();click('backTyres');0");
 await ready("!el('modal').open&&tray()");
 const home=await js('summary()'),prefs=await js('saved()');
 assert.deepEqual(home.slice(0,2),['Орск','Production-32']);
 assert.deepEqual(home.slice(3),['9 / 35','5','Продолжить',true,'Своя','#065853','#fed202']);
 assert.deepEqual(prefs.slice(0,4),['orsk','prod32','3','colour']);
 const check=async label=>{
  assert.deepEqual(await js('saved()'),prefs,label+' preferences');
  assert.deepEqual(await js('summary()'),home,label+' workbench');
  console.log(label+' OK');
 };
 await js("click('bots');click('botGo');0");
 await start();
 await js("click('botBar');click('botAgain');0");
 await start();await exit();await check('Restarted sprint');
 await js("click('bots');click('practiceMode');click('botGo');0");
 await start();
 await js("click('botBar');click('groupNext');0");
 await start();
 assert.notEqual(await js("el('badge').textContent"),home[4]);
 await exit();await check('Group practice after lane change');
 await js("click('cup');click('tourResume');click('callBack');0");
 await ready("visible('practice')&&!el('modal').open");
 await check('Cancelled dispatch');
 const resume=async()=>{
  await js("click('cup');click('tourResume');0");
  await start();
  assert.match(await js("el('venueName').textContent"),/^Уфа/);
  assert.deepEqual(await js('saved()'),prefs,'while racing on another track');
 };
 await resume();await exit();await check('Resumed cup');
 await js("click('career');click('seasonGo');0");
 await start();assert.deepEqual(await js('saved()'),prefs,'during career');
 await exit();await check('Career');
 // A reload restores preferences. An in-progress practice lives only in memory.
 await resume();await load();
 assert.deepEqual(await js('saved()'),prefs);
 const fresh=home.slice();
 fresh[5]='Тренировка';fresh[6]=false;
 assert.deepEqual(await js('summary()'),fresh);
 console.log('Reload during cup OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
