// Run electron exit-check.cjs after building. The --panel option isolates
// the real journal and physics from the 3D room for quick layout checks.
// --spin or --es24 runs the red lane on SYuT with a G-7 or ES-24 car.
// --tail captures the same frame from the chase and drive cameras.
// --delay checks the pre-throttle wait in a drill and the launch table.
// --choke compares seven switch positions on the same recorded start.
// --trace compares the selected gas profile with the actual command.
// --slip with --panel or --spin checks the wheelspin strip in the drill.
// --captest compares speed at the same track marks. Add --prepared for the recorded lift.
// --climate tests recorded controls on changed tyres, motor and lane.
// --coach compares a failed attempt with a verified finish on its own copy.
// --two-step checks a held trigger, the shift point and return to normal.
// Add --manual to test the pilot's timing, gamepad and manual retry.
// --brake checks the zero-throttle forecast and return to the original graph.
// --pickup checks the guide replay. --sequence --shots DIR saves a
// separate frame at every 240 Hz tick around the actual release.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {buildSync}=require('esbuild');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const at=process.argv.indexOf('--shots'),panel=process.argv.includes('--panel');
 const w=new BrowserWindow({width:1390,height:820,frame:false,useContentSize:true,
  webPreferences:{partition:'exit-qa',backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const wc=w.webContents,js=code=>wc.executeJavaScript(code);
 let error;
 wc.on('console-message',e=>{if(/Uncaught|CONTEXT_LOST|Shader Error/.test(e.message))error=e.message});
 const file=join(__dirname,'index.html');
 wc.session.webRequest.onBeforeRequest((d,done)=>done({cancel:d.resourceType==='script'}));
 await w.loadFile(file);
 wc.session.webRequest.onBeforeRequest(null);
 const quality=process.argv.includes('--high')?'high':'low';
 const euro=process.argv.includes('--es24'),spin=euro||process.argv.includes('--spin');
 const fixture=spin?{course:'ufa',model:euro?'es24':'g7',lane:'7'}:{course:'anaconda',model:'prod24',lane:'5'};
 await js(`Object.assign(localStorage,${JSON.stringify(fixture)},{graphicsQuality:'${quality}',view:'pilot'});0`);
 const captest=process.argv.includes('--captest');
 const prepared=process.argv.includes('--prepared')&&(captest||process.argv.includes('--climate'))&&!panel;
 if(prepared){
  // Compile a test-only entry point with the real renderer and a recorded
  // lift. Do not expose a debug hook or alter the driver's save in the game.
  const source=fs.readFileSync(join(__dirname,'scene.js'),'utf8')+`
   window.wornExit=()=>{
    if(running)change();
    const s=new Session(laneIndex(3,course),tunedProfile('prod24'),course);
    if(!${captest}){
     s.tyres.advance(3000,3000,.23);s.motorTemp=56;
     s.contact.lane.film.fill(.6);s.contact.lane.warmth.fill(.3);
    }
    for(let i=0;i<600&&!s.out;i++){
     const gas=s.s>${captest?10.5:10.2}?1:s.s>8.8?0:i<30?.55:1;
     practiceTick(s,gas,.55,0,false);
    }
    openJournal(practiceJournal(s,'Вы'));
   };
  `;
  const bundle=buildSync({stdin:{contents:source,resolveDir:__dirname},minify:true,bundle:true,write:false}).outputFiles[0].text;
  await js(bundle+';0');
 }else if(!panel)await w.loadFile(file);

 w.focus();wc.focus();
 async function until(expression){
  const limit=Date.now()+(quality==='high'?350000:150000);
  do{
   if(error)throw Error(error);
   if(await js(expression))return;
   await sleep(120);
  }while(Date.now()<limit);
  throw Error('Timed out '+expression);
 }
 const scenario=`
  import {openJournal} from './lap-journal-ui.js';
  import {attachCinema,drawFilm} from './exit-cinema.js';
  import {updateCorner} from './corner-play.js';
  if(${panel}){
   attachCinema({open:()=>true,close:()=>{},draw:()=>{},sound:async()=>null});
   window.drawRun=(step=0)=>{
    updateCorner(performance.now(),null,0,0,null,step,false);
    return drawFilm(performance.now(),true);
   };
   window.squeeze=(ms,gas)=>{
    updateCorner(ms,'qa',gas,gas,null,0,false);
    drawFilm(ms,true);
   };
   window.drawMouse=()=>{
    const now=performance.now()+20;
    updateCorner(now,null,0,0,null,0,false);drawFilm(now,true);
    return read('cornerGas');
   };
  }
  import {Session} from './simulation.js';
  import {practiceTick} from './practice.js';
  import {circuit,laneIndex} from './track.js';
  import {practiceJournal,sprintJournal} from './lap-journal.js';
  import {padUI} from './pad-ui.js';
  import {driver} from './racing.js';
  import {tunedProfile} from './setup.js';
  window.el=id=>document.getElementById(id);
  window.shown=id=>!!el(id).getClientRects().length;
  window.click=id=>el(id).click();
  window.read=id=>el(id).textContent;
  window.openCase=(lift=false,complete=false,conditioned=false,resume=10.2)=>{
   const course=circuit(lift?'ufa':'anaconda'),index=laneIndex(lift?1:3,course);
   const p=tunedProfile(lift?'g7':'prod24'),s=new Session(index,p,course);
   if(conditioned){
    s.tyres.advance(3000,3000,.23);s.motorTemp=56;
    s.contact.lane.film.fill(.6);s.contact.lane.warmth.fill(.3);
   }
   if(lift){
    s.tyres.advance(1800);s.s=28.03;s.v=s.wheelSpeed=2.2;
    s.started=true;s.slide=s.turn=s.v*s.v*s.track.pose(s.s).k/p.grip;
   }
   for(let i=0;i<500&&!s.out;i++){
    const gas=lift?Math.min(1,.55+.45*(i+1)/18):s.s>resume?1:s.s>8.8?0:i<30?.55:1;
    practiceTick(s,gas,.55,0,false);
   }
   if(!s.out)throw Error('Missing departure');
   if(complete){
    const go=driver(s,1.5,()=>.5);
    for(let i=0;i<24000&&s.laps.length<complete;i++)practiceTick(s,go(i),.55,0,false);
   }
   openJournal(practiceJournal(s,'Вы'));
   window.raceLog=()=>openJournal(sprintJournal(s,'Вы'));
  };
  import {bladeTravel} from './motion.js';
  window.peakAtRelease=()=>{
   const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('g7'),c);
   s.started=true;s.s=28.03;s.v=s.wheelSpeed=2.2;
   practiceTick(s,0,.55,0,false);
   s.guideRise=bladeTravel(s.car)*.99;s.guideVelocity=1;
   practiceTick(s,1,.55,0,false);practiceTick(s,0,.55,0,false);
   openJournal(practiceJournal(s,'Вы'));
  };
  window.spinCase=()=>{
   const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('g7'),c);
   for(let i=0;i<5;i++)practiceTick(s,0,.55,0,false);
   for(let i=0;i<500&&!s.out;i++)practiceTick(s,1,.55,0,false);
   openJournal(practiceJournal(s,'Вы'));
  };
  window.softCase=()=>{
   const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('prod24',null,{drive:'bldc',esc:'soft'}),c);
   s.damage.brush=.19;
   for(let i=0;i<5;i++)practiceTick(s,0,.55,0,false);
   for(let i=0;i<750&&!s.out;i++)practiceTick(s,i===10?0:1,.55,0,false);
   openJournal(practiceJournal(s,'Вы'));
  };
  window.unavoidableCase=()=>{
   const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('es24'),c);
   s.started=true;s.s=s.track.length*165/200;
   s.v=s.wheelSpeed=14;s.turn=s.slide=1;
   for(let i=0;i<500&&!s.out;i++)practiceTick(s,i<5?0:1,.55,0,false);
   openJournal(practiceJournal(s,'Вы'));
  };
  window.earlyCase=()=>{
   const s=new Session(3,tunedProfile('prod24'),circuit('ufa'));
   s.started=true;s.s=s.track.length*165/200;s.v=s.wheelSpeed=14;s.turn=s.slide=1;
   practiceTick(s,0,.55,0,false);
   for(let i=0;i<120&&!s.out;i++)practiceTick(s,1,.55,0,false);
   openJournal(practiceJournal(s,'Вы'));
  };
  const nav=padUI({inspect:()=>false,running:()=>false});
  let now=0;
  window.pad=(button,lt=false)=>nav({id:'qa',index:0,axes:[0,0,0,0],mapping:'standard',
   buttons:Array.from({length:17},(_,i)=>({value:Number(button===i||lt&&i===6)}))},'',now+=30,.03);
  window.tap=(n,lt)=>{pad();pad(n,lt);pad()};
  window.fits=ids=>ids.map(id=>{
   const e=el(id),r=e.getBoundingClientRect();
   return [id,Math.ceil(e.scrollWidth-e.clientWidth),Math.ceil(e.scrollHeight-e.clientHeight),r.top>=0&&r.bottom<=innerHeight+1&&r.height>0];
  });
 `;
 const source=buildSync({stdin:{contents:scenario,resolveDir:__dirname},bundle:true,write:false}).outputFiles[0].text;
 await js(source+';0');
 async function check(name,ids){
  await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  for(let i=0;i<2;i++)await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  if(at>0)fs.writeFileSync(join(process.argv[at+1],name+'.jpg'),(await wc.capturePage()).toJPEG(95));
  const bounds=await js('fits('+JSON.stringify(ids)+')');
  console.log(name,bounds);
  for(const [id,x,y,inside] of bounds)assert.ok(x<=1&&y<=1&&inside,id+' overflows');
 }
 const table=['gasSheet','gasModel','gasBack','gasTitle','gasModes','gasConditions','gasVariants','gasDelays','gasRule','gasTable','gasRows','gasNormal','gasDetail'];
 const view=['lapBook','exitPanel','exitPlot','exitMap','exitBack','exitSpin','exitTread'];
 const brakeFields=['filmBrake','brakeJump','brakeCause','brakeAt','brakeOutcome','filmCursor','filmExit','filmBack'];
 async function testBrake(){
  const stamp=await js("[read('lapClock'),read('lap'),read('badge')]");
  const key=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
  const draw=async()=>{if(panel)await js("drawRun()")};
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("click('exitMovie');click('filmExit');0");
  await draw();
  await until("shown('filmBrake')&&read('filmState')==='Вылет'");
  if(panel){
   await js("click('filmBrake');click('filmBrake');tap(1,true);0");
  }else if(euro)key('G');
  else await js("tap(1,true);0");
  await until("shown('brakeJump')||shown('brakeNone')");
  await draw();
  await until("el('brakeOutcome').dataset.result==='clear'");
  assert.ok(await js("!shown('filmGrip')&&shown('brakeJump')&&el('brakeClear').getAttribute('d').length>0"));
  const atBrake=await js("[read('brakeAt'),read('brakeOutcome'),read('filmTime'),read('filmGas'),read('filmSpeed')]");
  console.log('Release point',atBrake);
  await check('brake',brakeFields);
  await js("tap(15);0");
  await draw();
  await until("el('brakeOutcome').dataset.result==='off'");
  await check('late',brakeFields);
  await js("tap(2,true);0");
  await draw();
  await until("el('brakeOutcome').dataset.result==='clear'");
  assert.deepEqual(await js("[read('brakeAt'),read('brakeOutcome'),read('filmTime'),read('filmGas'),read('filmSpeed')]"),atBrake);
  await js("tap(3);tap(5);0");
  await draw();
  if(!panel)await until("read('brakeOutcome')==='Модель уже вне паза'");
  await js("tap(2,true);tap(1,true);0");
  await draw();
  await until("shown('filmGrip')&&!shown('brakeInfo')");
  await check('normal',['filmBrake','filmToggle','filmAngle','filmCursor','filmTime','filmGrip']);
  await js("tap(1);0");
  await until("shown('exitPosition')");
  assert.deepEqual(await js("[read('lapClock'),read('lap'),read('badge')]"),stamp);
  assert.equal(error,undefined);
  console.log('Full release, late tick, pad jump and return OK');
 }
 const manual=process.argv.includes('--manual');
 const timing=['cornerDeck','cornerManual','cornerAim','cornerMeasured','cornerTiming','cornerOffset','cornerPower','cornerState','cornerHint','cornerTarget','cornerForecast'];
 const traceFields=['cornerDeck','cornerTrace','cornerSample','cornerMoment','cornerLargest','cornerPlan','cornerInput','cornerEnd','cornerTarget','cornerForecast','cornerReview','cornerTimeLabel','cornerLengthLabel','cornerState','cornerHint'];
 const slip=process.argv.includes('--slip');
 const slipFields=['cornerDeck','cornerTrace','cornerSlip','cornerSlipStart','cornerSlipPeak','cornerMoment','cornerReview','cornerState','cornerHint','cornerInput','cornerEnd','cornerSample'];
 const spinData="[read('cornerMoment'),read('cornerSlip'),read('cornerInput')]";
 const coach=process.argv.includes('--coach');
 const helpFields=['cornerDeck','cornerState','cornerHint','cornerAdvice','cornerAction','cornerDetail','cornerChange','cornerSample','cornerTrace','cornerHelp','cornerPlan','cornerInput','cornerReview','cornerTimeLabel','cornerBestLabel','cornerLength','cornerTime','cornerGas','cornerBest'];
 const resultFields="[read('cornerTime'),read('cornerBest'),read('cornerLength'),read('cornerHint'),read('cornerGas'),read('cornerState')]";
 const exampleFields="[read('cornerTime'),read('cornerBest'),read('cornerMoment'),read('cornerInput'),read('cornerPlan'),read('cornerGas')]";
 async function checkLimits(){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  const fields=['lapBook','limitPanel','limitValue','limitRange','limitHelp','limitPlot','limitTable','limitResult','limitPresets','limitExport','limitBack'];
  const state="[el('exitCompare').value,el('exitPosition').value,read('exitSpeed'),read('exitNote'),read('lapClock'),read('clearance')]";
  await js("click('exitPrev');0");
  const stamp=await js(state);
  await check('controls',[...view,'exitLimit','exitReason','exitMovie','exitCSV']);
  await js("tap(3,true);0");
  assert.ok(await js("shown('limitPanel')&&!shown('exitPanel')&&document.activeElement.id==='limitRange'"));
  assert.equal(await js("read('limitValue')"),'93%');
  console.log('Limit',await js("[read('limitSpan'),read('limitRows'),read('limitResult')]"));
  await check('approach',fields);
  if(panel||prepared){
   assert.deepEqual(await js("Array.from(el('limitRows').rows[2].cells,c=>c.textContent)"),['Снова газ','10,74','29,42','25,48']);
   assert.match(await js("read('limitResult')"),/ещё в пазу/);
  }
  await js("tap(14);tap(4);0");
  assert.equal(await js("read('limitValue')"),'87%');
  await js("tap(15);tap(5);tap(1);0");
  assert.ok(await js("!shown('limitPanel')&&shown('exitPanel')"));
  assert.deepEqual(await js(state),stamp);
  const key=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
  key('L');await until("shown('limitRange')");
  await js("el('limitPresets').lastElementChild.click();0");
  assert.ok(await js("read('limitValue')==='100%'&&read('limitResult').includes('Вылет повторился')"));
  key('Home');await until("read('limitValue')==='50%'");
  if(panel||prepared)assert.match(await js("read('limitResult')"),/остановилась/);
  await check('minimum',fields);
  key('Escape');await until("shown('exitPosition')");
  assert.deepEqual(await js(state),stamp);
  assert.equal(error,undefined);
  console.log('Approach, trigger limit, keyboard, controller and return OK');
  app.exit(0);
 }
 if(panel&&captest){
  await js("openCase(false,false,false,10.5);click('bookExit');0");
  return checkLimits();
 }
 const climate=process.argv.includes('--climate');
 async function compareConditions(){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  const draw=async()=>panel?js('drawRun();0'):js('new Promise(r=>requestAnimationFrame(()=>r(true)))');
  const stamp=await js("[read('lapClock'),read('lap'),read('badge'),read('clearance')]");
  const ids=['tyres','cold','clean'];
  await js("el('exitPosition').focus();tap(8);0");
  assert.equal(await js("document.activeElement.id"),'exitCompare');
  for(const id of ids){
   const value='condition-'+id;
   for(let i=0;i<5&&await js("el('exitCompare').value")!==value;i++)await js("tap(15);0");
   assert.equal(await js("el('exitCompare').value"),value);
   assert.ok(await js("read('exitVerdict').includes('Те же команды')&&shown('exitTrialJump')"));
   await js("click('exitTrialJump');0");
   assert.ok(await js("read('exitGas')===read('exitRefGas')&&shown('exitCalcLoad')"));
   const index=await js("+el('exitPosition').value");
   const title=await js("el('exitCompare').selectedOptions[0].textContent+' · '+read('exitTrialName')");
   console.log(id,title,index,await js("read('exitVerdict')"));
   await check('graph-'+id,[...view,'exitTrial','exitTrialName','exitCompare','exitVerdict','exitMovie','exitTrialJump']);
   await js("tap(0);0");await draw();
   await until("shown('pairCondition')&&!!read('pairClock')");
   assert.equal(await js("read('pairCondition')"),title);
   assert.equal(await js("+el('filmCursor').value"),index);
   assert.ok(await js("!shown('filmTune')&&!shown('pair100')&&!shown('pair200')&&read('actualGas')===read('trialGas')&&el('filmToggle').getAttribute('aria-pressed')==='false'"));
   await js("tap(3);0");await draw();
   await check('pair-'+id,['pairCondition','pairInfo','pairHeading','pairClock','pairGap','actualGas','trialSpeed','filmCursor','filmBack']);
   assert.ok(await js("+el('filmCursor').value===+el('filmCursor').max&&read('pairClock').includes('от начала')"));
   await js("tap(8);0");await draw();
   assert.ok(await js("!shown('pairInfo')"));
   await js("tap(0,true);0");await draw();
   assert.ok(await js("shown('pairInfo')&&read('actualGas')===read('trialGas')"));
   await js("tap(1);0");await until("shown('exitPosition')");
   assert.equal(await js("el('exitCompare').value"),value);
   assert.deepEqual(await js("[read('lapClock'),read('lap'),read('badge'),read('clearance')]"),stamp);
   await js("el('exitPosition').focus();tap(8);0");
  }
  assert.equal(error,undefined);
  console.log('Three condition comparisons, shared clock, pad and return OK');
  app.exit(0);
 }
 if(panel&&climate){
  await js("openCase(false,false,true);click('bookExit');0");
  return compareConditions();
 }
 if(panel&&coach){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("openCase();click('bookExit');tap(10);drawRun();squeeze(0,0);squeeze(40,1);squeeze(2400,1);0");
  assert.ok(await js("shown('cornerHelp')&&!shown('cornerTrace')&&read('cornerHint').includes('Боковая перегрузка')"));
  const before=await js(resultFields);
  await js("tap(4);0");
  await until("drawRun()&&el('cornerState').dataset.state==='example'");
  console.log('Smooth example',await js(exampleFields));
  assert.deepEqual(await js(exampleFields),['0,285 с',before[0],'0 мс','100%','2,1%','2,1%']);
  await check('smooth',helpFields);
  await js("tap(15,true);drawRun();0");
  assert.equal(await js("read('cornerMoment')"),'4 мс');
  await js("tap(3,true);drawRun();0");
  assert.equal(await js("read('cornerState')"),'Расчёт · финиш');
  await js("tap(4);drawRun();0");
  assert.deepEqual(await js(resultFields),before);
  assert.ok(await js("!shown('cornerTrace')&&!shown('cornerChange')"));
  await js("tap(4);drawRun();tap(0);drawRun();0");
  assert.ok(await js("!shown('cornerHelp')&&!shown('cornerAdvice')&&read('cornerBest')==='—'&&shown('cornerChange')&&read('cornerHint').includes('200 мс')"));
  await js("squeeze(0,0);squeeze(40,1);squeeze(2200,1);0");
  assert.deepEqual(await js(resultFields),before);
  await js("tap(1);el('lapBook').close();0");await sleep(100);
  await js("spinCase();click('bookExit');tap(10);drawRun();squeeze(0,0);squeeze(40,1);squeeze(2000,1);tap(11);drawRun();0");
  const mark=await js(spinData);
  await js("tap(4);0");
  await until("drawRun()&&el('cornerState').dataset.state==='example'");
  assert.ok(await js("!shown('cornerSlip')&&read('cornerAction').includes('отпустите')"));
  await check('coast',helpFields);
  await js("tap(4);drawRun();0");
  assert.deepEqual(await js(spinData),mark);
  assert.ok(await js("shown('cornerSlip')&&el('cornerState').dataset.state==='review'"));
  if(error)throw error;
  console.log('Coaching, smooth ramp, release, restored cursor and retry OK');
  return app.exit(0);
 }
 if(panel&&slip){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("spinCase();click('bookExit');tap(10);drawRun();squeeze(0,0);squeeze(40,1);squeeze(1500,1);0");
  assert.ok(await js("shown('cornerSlip')&&!shown('cornerPlan')&&!shown('cornerLargest')"));
  await check('free',slipFields);
  await js("tap(11);drawRun();0");
  console.log('Free peak',await js(spinData));
  assert.deepEqual(await js(spinData),['67 мс','+6,5 км/ч','100%']);
  await js("tap(8);tap(8);tap(8);drawRun();0");
  await check('drive',[...slipFields,'cornerDrive']);
  await js("tap(2,true);drawRun();0");
  assert.equal(await js("read('cornerMoment')"),'4 мс');
  await js("tap(14,true);drawRun();0");
  assert.equal(await js("read('cornerSlip')"),'0,0 км/ч');
  await js("tap(3);el('gasDelays').children[4].click();el('gasRows').querySelector('[data-percent=\"100\"][data-ms=\"0\"]').click();drawRun();0");
  assert.ok(await js("!shown('cornerTrace')&&shown('cornerPreset')"));
  await js("squeeze(0,0);squeeze(40,.55);squeeze(1600,.55);0");
  assert.ok(await js("shown('cornerPlan')&&shown('cornerLargest')&&read('cornerMoment')==='100 мс'"));
  await js("tap(11);drawRun();0");
  await check('partial',[...slipFields,'cornerPlan','cornerLargest']);
  await js("click('cornerLargest');drawRun();0");
  assert.equal(await js("read('cornerMoment')"),'100 мс');
  await js("el('cornerSample').value=el('cornerSample').max;el('cornerSample').oninput();drawRun();0");
  assert.equal(await js("read('cornerPlan')"),'—');
  await check('beyond',slipFields);
  await js("tap(0);squeeze(0,0);squeeze(40,1);squeeze(1600,1);0");
  assert.ok(await js("shown('cornerSlip')&&shown('cornerPlan')&&!shown('cornerLargest')"));
  await check('match',slipFields);
  await js("tap(0);squeeze(0,0);squeeze(40,.1);squeeze(22000,.1);0");
  assert.ok(await js("!shown('cornerSlip')&&!shown('cornerSlipPeak')&&shown('cornerLargest')"));
  assert.equal(error,undefined);
  console.log('Wheelspin drill, gamepad, full and partial plans, free run and clean retry OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--trace')){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("openCase();click('bookExit');tap(10);drawRun();tap(3);tap(5,true);tap(5,true);tap(8);tap(8);tap(8);tap(0);drawRun();0");
  assert.ok(await js("!shown('cornerTrace')&&read('cornerTarget').includes('Чок 4')"));
  const sample="[read('cornerMoment'),read('cornerPlan'),read('cornerInput')]";
  await js("squeeze(0,0);squeeze(40,.82);squeeze(440,.82);0");
  assert.ok(await js("!shown('cornerTrace')&&read('cornerGas')==='82%'"));
  await js("squeeze(1700,.82);0");
  assert.deepEqual(await js(sample),['50 мс','100%','82%']);
  assert.deepEqual(await js("[read('cornerTime'),read('cornerEnd')]"),['0,288 с','265 мс']);
  await check('limited',traceFields);
  const info="[el('cornerState').dataset.state,read('cornerGas'),read('cornerLengthLabel'),read('cornerTimeLabel'),read('cornerReview')]";
  await js("tap(3,true);drawRun();0");
  assert.deepEqual(await js(info),['review','82%','Пройдено','Финиш','К итогу']);
  const peak=await js("[read('cornerLength'),read('cornerSpeed'),read('cornerTime')]");
  assert.ok(await js("read('cornerState').includes('50 мс')"));
  await check('at-peak',traceFields);
  await js("tap(3,true);drawRun();0");
  assert.deepEqual(await js(info),['finished','82%','Участок','Время','К точке']);
  await js("tap(14,true);drawRun();0");
  assert.deepEqual(await js(sample),['46 мс','0%','0%']);
  assert.deepEqual(await js(info),['review','0%','Пройдено','Финиш','К итогу']);
  await js("tap(15,true);tap(3);tap(1);drawRun();0");
  assert.deepEqual(await js(sample),['50 мс','100%','82%']);
  assert.deepEqual(await js("[read('cornerLength'),read('cornerSpeed'),read('cornerTime')]"),peak);
  await js("tap(0);squeeze(0,0);squeeze(40,1);squeeze(1700,1);0");
  assert.ok(await js("!shown('cornerTrace')&&read('cornerTime')==='0,265 с'"));
  await js("tap(0);squeeze(0,0);squeeze(40,1);squeeze(240,1);squeeze(440,0);squeeze(640,1);squeeze(1700,1);0");
  assert.deepEqual(await js(sample),['100 мс','100%','0%']);
  await check('lift',traceFields);
  await js("tap(3,true);tap(8);tap(8);tap(8);drawRun();0");
  assert.deepEqual(await js(info),['review','0%','Пройдено','Финиш','К итогу']);
  await check('at-lift',traceFields);
  await js("tap(3);tap(2);drawRun();0");
  assert.ok(await js("!shown('cornerTrace')&&!shown('cornerPreset')"));
  assert.equal(error,undefined);
  console.log('Gas trace, release, shared clock, pad seek and retry OK');
  return app.exit(0);
 }
 if(panel&&manual){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("openCase();click('bookExit');tap(10);drawRun();tap(3);tap(8);tap(0);drawRun();tap(5);drawRun();0");
  assert.ok(await js("shown('cornerTiming')&&read('cornerAim').includes('200 мс')&&!shown('cornerActual')"));
  await check('manual-ready',timing);
  for(const [ms,state,offset] of [[150,'off','На 50 мс раньше'],[200,'finished','Точно по времени'],[225,'finished','На 25 мс позже'],[300,'finished','Без дожима']]){
   await js("tap(0);squeeze(0,0);squeeze(40,.8);squeeze(140,.8);0");
   assert.ok(await js("el('cornerManual').disabled&&read('cornerGas')==='80%'"));
   // Poll the held 80% too. A gap above 250 ms with no timestamp is
   // treated as a stalled device when its next command differs.
   for(let t=240;t<40+4*ms;t+=100)await js('squeeze('+t+',.8);0');
   await js('squeeze('+(40+4*ms)+',1);squeeze(2000,1);0');
   assert.deepEqual(await js("[el('cornerState').dataset.state,read('cornerOffset'),shown('cornerActual')]"),[state,offset,ms<300]);
   assert.equal(await js("shown('cornerTrace')"),ms!==200);
   if(ms!==200){
    await check('trace-'+ms,traceFields);
    await js("tap(3,true);drawRun();0");
    assert.equal(await js("read('cornerTimeLabel')"),ms===150?'Вылет':'Финиш');
    await check('review-'+ms,traceFields);
    await js("tap(3,true);drawRun();0");
    assert.equal(await js("el('cornerState').dataset.state"),state);
   }
   await check('manual-'+ms,timing);
  }
  await js("tap(0);drawRun();0");
  const [left,right]=await js("[...el('cornerPower').children].map(el=>{const r=el.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})");
  wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...left});
  await sleep(70);
  assert.equal(await js("drawMouse()"),'80%');
  wc.sendInputEvent({type:'mouseMove',button:'left',modifiers:['leftButtonDown'],...right});
  await sleep(70);
  assert.equal(await js("drawMouse()"),'100%');
  wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...right});
  await sleep(70);
  assert.equal(await js("drawMouse()"),'0%');
  assert.ok(await js("shown('cornerActual')&&read('cornerOffset').includes('раньше')"));
  await js("tap(0);drawRun();0");
  await js("tap(5);drawRun();0");
  assert.ok(await js("!shown('cornerTiming')&&!shown('cornerActual')&&read('cornerBest')==='—'"));
  await js("tap(3);el('gasRows').querySelector('[data-percent=\"80\"][data-hold=\"300\"]').click();drawRun();0");
  assert.ok(await js("!shown('cornerManual')&&!shown('cornerFull')"));
  assert.equal(error,undefined);
  console.log('Manual timing, retry, early, exact, late and no squeeze OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--choke')){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  const saved=await js("localStorage.getItem('control-choke')");
  await js("openCase();click('bookExit');tap(10);drawRun();tap(3);tap(5,true);tap(5,true);tap(8);tap(8);tap(8);0");
  const focus="document.activeElement",pos=focus+'.dataset.step';
  assert.deepEqual(await js("[el('gasRows').querySelectorAll('button').length,"+pos+","+focus+".dataset.percent]"),[28,'4','100']);
  assert.equal(await js(focus+".dataset.best"),'true');
  await check('choke',table);
  await js("tap(14);0");
  assert.equal(await js(pos),'3');
  assert.equal(await js(focus+".dataset.state"),'off');
  await check('off',table);
  await js("tap(5);tap(5,true);0");
  assert.equal(await js(pos),'3');
  await js("tap(4,true);tap(4);tap(15);tap(0);drawRun();0");
  assert.ok(await js("!shown('cornerManual')&&read('cornerTarget').includes('Чок 4')&&read('cornerForecast').includes('0,265 с')"));
  await js("squeeze(10,0);squeeze(80,1);squeeze(1600,1);0");
  assert.ok(await js("read('cornerTime')==='0,265 с'&&read('cornerForecast').includes('время совпало')"));
  await check('finished',['cornerDeck','cornerTarget','cornerForecast','cornerState','cornerTime']);
  await js("tap(3);0");
  assert.equal(await js(focus+".getAttribute('aria-current')"),'true');
  assert.equal(await js(pos),'4');
  await js("tap(8);0");
  assert.equal(await js("el('gasRows').querySelectorAll('[aria-current]').length"),0);
  await js("tap(2);drawRun();0");
  assert.ok(await js("!shown('cornerPreset')"));
  assert.equal(await js("localStorage.getItem('control-choke')"),saved);
  // All four inputs at the class stop. Skip the two disabled squeeze
  // pages and still allow the switch comparison at a nonzero setting.
  await js("tap(1);localStorage['key-gas-anaconda-3']='[55,55,80]';localStorage['control-maximum-prod24']='50';tap(10);drawRun(5);tap(3);tap(8);0");
  assert.deepEqual(await js("[el('gasRows').querySelectorAll('button').length,el('gasColumns').cells[6].textContent]"),[7,'Ваш чок 5']);
  await check('capped',table);
  await js("tap(8);0");
  assert.equal(await js("el('gasRows').querySelectorAll('button').length"),3);
  assert.equal(error,undefined);
  console.log('Choke grid, gamepad, forecast, retry and original setting OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--two-step')){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("openCase();click('bookExit');tap(10);drawRun();tap(3);tap(8);0");
  const active="document.activeElement",hold=active+'.dataset.hold';
  assert.deepEqual(await js("[el('gasRows').querySelectorAll('button').length,"+active+".dataset.percent,"+hold+"]"),[18,'80','200']);
  await check('early',table);
  await js("tap(12);tap(14);0");
  assert.deepEqual(await js("["+active+".dataset.percent,"+hold+",read('gasDetail').includes('1,32 м')]"),['55','150',true]);
  await check('first',table);
  await js("tap(5,true);tap(5);0");
  assert.equal(await js(hold),'150');
  await check('shift',table);
  await js("tap(4,true);tap(4);tap(0);drawRun();0");
  assert.ok(await js("shown('cornerFull')&&!shown('cornerOpen')&&read('cornerForecast').includes('0,266 с')"));
  await check('ready',['cornerTitle','cornerTime','cornerTarget','cornerForecast','cornerFull','cornerHint']);
  await js("tap(3);0");
  assert.equal(await js(active+".getAttribute('aria-current')"),'true');
  await js("tap(8);0");
  assert.ok(await js(hold+"==='350'&&!el('gasRows').querySelector('[aria-current]')"));
  await check('late',table);
  await js("tap(8);0");
  assert.equal(await js("el('gasRows').querySelectorAll('button').length"),28);
  await js("tap(8);0");
  assert.equal(await js("el('gasRows').querySelectorAll('button').length"),12);
  await check('standard',table);
  await js("tap(2);drawRun();0");
  assert.ok(await js("!shown('cornerFull')&&!shown('cornerOpen')&&!shown('cornerPreset')"));
  assert.equal(error,undefined);
  console.log('Two-step gas, pad, delay, conditions, shift point and reset OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--delay')){
  if(process.argv.includes('--compact'))w.setContentSize(920,560);
  await js("openCase();click('bookExit');tap(10);drawRun();tap(3);tap(13);0");
  assert.ok(await js("shown('gasSheet')&&document.activeElement.dataset.percent==='100'"));
  assert.equal(await js("document.activeElement.dataset.state"),'off');
  await check('base',table);
  await js("tap(5,true);tap(5,true);tap(5,true);tap(5,true);0");
  assert.deepEqual(await js("[document.activeElement.firstChild.textContent,read('gasDetail').includes('77 см'),el('gasDelays').querySelector('[aria-pressed=true]').dataset.delay]"),['0,290 с',true,'100']);
  await check('wait',table);
  await js("tap(5);0");
  await check('tyres',table);
  await js("tap(4);tap(4,true);0");
  assert.equal(await js("document.activeElement.dataset.state"),'off');
  await js("el('gasDelays').children[4].click();tap(0);drawRun();0");
  assert.ok(await js("read('cornerTarget').includes('100 мс')&&shown('cornerOpen')"));
  await check('delay-ready',['cornerPreset','cornerHint','cornerTitle','cornerTime','cornerBack']);
  await js("tap(3);0");
  assert.equal(await js("document.activeElement.getAttribute('aria-current')"),'true');
  await js("tap(5,true);0");
  assert.ok(await js("!el('gasRows').querySelector('[aria-current]')"));
  await js("tap(2);drawRun();0");
  assert.ok(await js("!shown('cornerPreset')&&!shown('cornerOpen')"));
  console.log('Delayed press, pad steps, marker and reset OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--brake')){
  await js("openCase();click('bookExit');0");
  await testBrake();
  for(const [fixture,possible] of [['unavoidableCase()',false],['openCase(true)',true]]){
   await js("el('lapBook').close();0");await sleep(100);
   await js(fixture+";click('bookExit');click('exitMovie');click('filmBrake');0");
   await until("shown('brakeJump')||shown('brakeNone')");
   await js("drawRun();0");
   assert.equal(await js("shown('brakeJump')"),possible);
   assert.equal(await js("shown('brakeNone')"),!possible);
   assert.equal(await js("el('brakeClear').getAttribute('d').length>0"),possible);
   if(possible)assert.equal(await js("read('brakeCause')"),'Подъём флажка от тяги');
   await check(possible?'lift':'unavoidable',possible?brakeFields:brakeFields.map(id=>id==='brakeJump'?'brakeNone':id));
   await js("tap(1);0");
   await until("shown('exitPosition')");
  }
  assert.equal(error,undefined);
  console.log('Brake forecast handles lift and no usable release OK');
  return app.exit(0);
 }
 if(panel&&process.argv.includes('--conditions')){
  await js("openCase(false,false,true);click('bookExit');tap(10);drawRun();tap(3);0");
  for(const id of ['recorded','tyres','cold','clean']){
   if(id!=='recorded')await js('tap(5);0');
   assert.equal(await js("el('gasVariants').querySelector('[aria-pressed=true]').dataset.condition"),id);
   await check('comparison-'+id,table);
  }
  await js("tap(2);drawRun();0");
  assert.ok(await js("read('cornerTarget')==='Без наката'&&read('cornerForecast')==='Мои настройки газа'"));
  await js("tap(3);tap(5);tap(5);tap(0);drawRun();0");
  assert.ok(await js("read('cornerTarget').startsWith('Новые шины')"));
  assert.equal(error,undefined);
  console.log('Four isolated conditions and original controls OK');
  return app.exit(0);
 }
 if(!panel){
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  await js("click('practice');0");
  await until("document.body.classList.contains('driving')");
  if(prepared){
   await js("wornExit();click('bookExit');0");
   return captest?checkLimits():compareConditions();
  }
  wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
  await until("read('pct')==='100%'||read('message').startsWith('Круг · ')");
  console.log('Under power',await js("[read('roadSpeed'),read('lapClock'),read('badge'),read('pct')]"));
  await until("read('message').startsWith('Круг · ')");
  console.log('Departure',await js("[read('message'),read('badge')]"));
  wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
  // Let the car finish sliding before looking at the last recording.
  await until("!read('message').startsWith('Круг · ')");
  for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'J'});
  await until("el('lapBook').open");
  assert.ok(await js("shown('bookExit')"));
  await js("click('bookExit');0");
  if(captest)return checkLimits();
  if(climate)return compareConditions();
  const choke=process.argv.includes('--choke');
  const trace=process.argv.includes('--trace');
  if(coach){
   if(process.argv.includes('--compact'))w.setContentSize(920,560);
   const stamp=await js("[read('lapClock'),read('badge'),read('lap')]");
   const hit=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
   hit('D');await until("shown('cornerPower')&&el('cornerState').dataset.state==='ready'");
   wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
   await until("el('cornerState').dataset.state==='off'&&shown('cornerHelp')");
   wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
   const before=await js(resultFields);
   console.log('Deslot',before);
   await check('failed',['cornerDeck','cornerState','cornerHint','cornerHelp']);
   hit('H');await until("el('cornerState').dataset.state==='example'");
   const example=await js(exampleFields);
   console.log('Solution',example,await js("read('cornerAction')"));
   assert.equal(example[1],before[0]);
   assert.ok(await js("shown('cornerChange')&&read('cornerAction').includes('отпустите')"));
   await check('change',helpFields);
   hit('C');await until("read('cornerAngle')==='Сверху'");
   hit('Left');await until("read('cornerGas')==='100%'");
   hit('Right');await until("read('cornerGas')==='0%'");
   await check('above',helpFields);
   await js("el('cornerSample').value=el('cornerSample').max;el('cornerSample').oninput();0");
   await until("read('cornerInput')==='—'&&read('cornerState').includes(read('cornerMoment'))");
   await check('near',helpFields);
   hit('F');await until("read('cornerState')==='Расчёт · финиш'");
   assert.equal(await js("read('cornerTime')"),example[0]);
   await check('finish',helpFields);
   hit('H');await until("el('cornerState').dataset.state==='off'");
   assert.deepEqual(await js(resultFields),before);
   hit('H');await until("el('cornerState').dataset.state==='example'");
   hit('R');await until("el('cornerState').dataset.state==='ready'");
   assert.ok(await js("!shown('cornerTrace')&&!shown('cornerAdvice')&&read('cornerBest')==='—'&&shown('cornerChange')"));
   await check('retry',['cornerChange','cornerHint','cornerState','cornerPower','cornerDeck']);
   hit('R');await until("!shown('cornerChange')");
   await js("tap(1);0");await until("shown('exitPosition')");
   assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
   if(error)throw error;
   console.log('Coaching in 3D, change, finish, record and return OK');
   return app.exit(0);
  }
  if(slip){
   if(process.argv.includes('--compact'))w.setContentSize(920,560);
   const stamp=await js("[read('lapClock'),read('badge'),read('lap')]");
   const hit=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
   hit('D');await until("shown('cornerPower')&&el('cornerState').dataset.state==='ready'");
   hit('T');await until("shown('gasSheet')");
   await js("el('gasDelays').children[4].click();el('gasRows').querySelector('[data-percent=\"100\"][data-ms=\"0\"]').click();0");
   // The car is stopped during the launch delay. There is no separate
   // distance marker until the driver coasts in from a moving approach.
   await until("shown('cornerPreset')&&read('cornerTarget').includes('100 мс')");
   wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
   await until("shown('cornerSlipPeak')");
   wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
   assert.ok(await js("!shown('cornerLargest')&&shown('cornerPlan')"));
   hit('P');await until("el('cornerState').dataset.state==='review'");
   const peak=await js(spinData);
   console.log('Maximum slip',peak);
   assert.ok(peak[1].startsWith('+'));
   await check('peak',slipFields);
   hit('B');await until("read('cornerMoment')==='104 мс'&&read('cornerState').includes('104 мс')");
   await check('onset',slipFields);
   hit('Left');await until("read('cornerState').includes('100 мс')");
   assert.deepEqual(await js(spinData),['100 мс','0,0 км/ч','100%']);
   hit('P');await until("read('cornerSlip')==="+JSON.stringify(peak[1]));
   for(let i=0;i<3;i++){
    const before=await js("read('cornerAngle')");
    hit('C');await until("read('cornerAngle')!=="+JSON.stringify(before));
   }
   await check('drive',[...slipFields,'cornerDrive']);
   assert.equal(await js("el('cornerDrive').querySelectorAll('b')[2].textContent"),peak[1].split(' ')[0]);
   hit('F');await until("el('cornerState').dataset.state==='off'");
   hit('R');await until("!shown('cornerTrace')&&el('cornerState').dataset.state==='ready'");
   await js("tap(1);0");await until("shown('exitPosition')");
   assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
   if(error)throw error;
   console.log('Wheelspin onset, peak, drive camera and paused clock OK');
   return app.exit(0);
  }
  if(trace||choke||process.argv.includes('--delay')||process.argv.includes('--two-step')){
   if(process.argv.includes('--compact'))w.setContentSize(920,560);
   const stamp=await js("[read('lapClock'),read('badge'),read('lap')]");
   const hit=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
   hit('D');await until("shown('cornerPower')&&el('cornerState').dataset.state==='ready'");
   hit('T');await until("shown('gasSheet')");
   const ms="el('gasDelays').querySelector('[aria-pressed=true]').dataset.delay";
   hit('numadd');await until(ms+"==='25'");
   hit('numsub');await until(ms+"==='0'");
   await js("el('gasDelays').children[4].click();0");
   if(trace){
    await js("el('gasRows').querySelector('[data-percent=\"80\"][data-ms=\"0\"]').focus();0");
   }else if(choke){
    for(const mode of ['early','late','choke']){
     hit('D');await until("el('gasModes').querySelector('[aria-pressed=true]').dataset.mode==='"+mode+"'");
    }
    const pick=await js("[...el('gasRows').querySelectorAll('button')].findIndex(b=>b.dataset.state==='finished'&&+b.dataset.step>0)");
    assert.ok(pick>=0);
    await js("el('gasRows').querySelectorAll('button')["+pick+"].focus();0");
    hit('Right');await until("document.activeElement.dataset.step==='2'");
    hit('Left');await until("document.activeElement.dataset.step==='1'");
   }else if(process.argv.includes('--two-step')){
    hit('D');await until("el('gasModes').querySelector('[aria-pressed=true]').dataset.mode==='early'");
    const pick=await js("[...el('gasRows').querySelectorAll('button')].findIndex(b=>b.dataset.state==='finished'&&!b.textContent.includes('Без дожима'))");
    assert.ok(pick>=0);
    await js("el('gasRows').querySelectorAll('button')["+pick+"].focus();0");
   }
   await check(choke?'choke':'delay',table);
   const plan=await js("document.activeElement.firstChild.textContent");
   hit('Enter');
   await until("shown('cornerOpen')&&shown('cornerPreset')");
   if(process.argv.includes('--two-step'))assert.ok(await js("shown('cornerFull')"));
   if(choke)assert.ok(await js("read('cornerTarget').includes('Чок 1')&&!shown('cornerFull')"));
   const fields=['cornerTitle','cornerHint','cornerPreset','cornerGas','cornerTime','cornerPower','cornerState','cornerBack'];
   await check('ready',fields);
   if(trace){
    wc.sendInputEvent({type:'keyDown',keyCode:'X'});
    await until("shown('cornerTrace')");
    wc.sendInputEvent({type:'keyUp',keyCode:'X'});
    const sample="[read('cornerMoment'),read('cornerPlan'),read('cornerInput')]";
    assert.deepEqual(await js(sample),['100 мс','80%','55%']);
    await check('difference',traceFields);
    const result="[read('cornerLength'),read('cornerTime'),read('cornerSpeed'),read('cornerBest'),read('cornerGas')]";
    const finish=await js(result);
    hit('F');await until("el('cornerState').dataset.state==='review'");
    assert.ok(await js("read('cornerGas')==='55%'&&read('cornerState').includes('100 мс')"));
    const startPoint=await js(result);
    assert.notEqual(startPoint[0],finish[0]);
    assert.equal(startPoint[1],finish[1]);
    await check('point',traceFields);
    hit('Left');await until("read('cornerMoment')==='96 мс'");
    assert.deepEqual(await js(sample),['96 мс','0%','0%']);
    hit('Right');await until("read('cornerMoment')==='100 мс'");
    const point=await js("(()=>{const r=el('cornerSample').getBoundingClientRect();return {x:Math.ceil(r.x),y:Math.round(r.y+r.height/2)}})()");
    wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...point});
    await until("read('cornerMoment')==='0 мс'");
    const spot=await js("(()=>{const r=el('cornerSample').getBoundingClientRect();return {x:Math.round(r.x+r.width*.7),y:Math.round(r.y+r.height/2)}})()");
    wc.sendInputEvent({type:'mouseMove',modifiers:['leftButtonDown'],...spot});
    await until("Number(el('cornerSample').value)>30");
    wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...spot});
    await until("read('cornerState').includes(read('cornerMoment'))");
    assert.notEqual((await js(result))[0],startPoint[0]);
    await check('cursor',traceFields);
    console.log('Gas trace at cursor',await js(sample));
    const angle=await js("read('cornerAngle')");
    hit('C');await until("read('cornerAngle')!=="+JSON.stringify(angle));
    await check('overhead',traceFields);
    hit('F');await until("el('cornerState').dataset.state==='finished'");
    assert.deepEqual(await js(result),finish);
    hit('R');await until("!shown('cornerTrace')&&el('cornerState').dataset.state==='ready'");
   }
   if(manual){
    hit('M');await until("shown('cornerTiming')");
    await check('manual-ready',timing);
    wc.sendInputEvent({type:'keyDown',keyCode:'Z'});
    await sleep(1280);
    wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
    await until("['finished','off'].includes(el('cornerState').dataset.state)");
    for(const keyCode of ['Space','Z'])wc.sendInputEvent({type:'keyUp',keyCode});
    assert.ok(await js("shown('cornerActual')&&read('cornerMeasured').includes('мс')"));
    console.log('Measured keyboard',await js("[read('cornerMeasured'),read('cornerOffset'),read('cornerTime')]"));
    await check('manual-finished',timing);
    hit('M');await until("!shown('cornerTiming')&&el('cornerState').dataset.state==='ready'");
    assert.equal(await js("read('cornerBest')"),'—');
   }
   wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
   await until("['finished','off'].includes(el('cornerState').dataset.state)");
   wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
   assert.equal(await js("read('cornerTime')"),plan);
   assert.equal(await js("shown('cornerTrace')"),false);
   assert.ok(await js("read('cornerForecast').includes('время совпало')"));
   await check('finished',fields);
   await js("tap(1);0");await until("shown('exitPosition')");
   assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
   if(error)throw error;
   console.log('Delayed drill matches actual run',plan);
   return app.exit(0);
  }
  if(process.argv.includes('--tail')){
   if(process.argv.includes('--compact'))w.setContentSize(920,560);
   await js("click('exitMovie');click('filmExit');0");
   await until("shown('filmCursor')");
   await js("el('filmCursor').value-=12;el('filmCursor').dispatchEvent(new Event('input'));0");
   const fields=['filmAngle','filmCursor','filmTime','filmTitle','filmBack'];
   await check('chase',fields);
   await js("click('filmAngle');click('filmAngle');click('filmAngle');0");
   await until("read('filmAngle')==='Привод'&&shown('filmDrive')");
   await check('rear',['filmDrive',...fields]);
   const time=await js("read('filmTime')");
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'B'});
   await until("read('filmAngle')==='Сзади ¾'&&!shown('filmDrive')&&!shown('filmPickup')");
   assert.equal(await js("read('filmTime')"),time);
   await check('tail',fields);
   if(process.argv.includes('--compact')){
    await js("click('filmBrake');0");
    await until("shown('brakeJump')||shown('brakeNone')");
    await check('tail-brake',[...fields,'filmBrake']);
    await js("click('filmBrake');0");
   }
   // The forecast may have sought to a different moment. Only the
   // switch of camera itself should leave the current frame intact.
   const before=await js("el('filmCursor').value");
   await js("tap(8);0");
   await until("read('filmAngle')==='За моделью'");
   assert.equal(await js("el('filmCursor').value"),before);
   assert.equal(error,undefined);
   console.log('Rear view OK',quality,fixture,await js("read('filmTime')"));
   return app.exit(0);
  }
  if(process.argv.includes('--brake')){
   await testBrake();
   return app.exit(0);
  }
  if(process.argv.includes('--pickup')){
   if(process.argv.includes('--compact'))w.setContentSize(920,560);
   const fields=['filmPickup','filmTurn','filmLift','filmLoad','filmAngle','filmCursor','filmTime','filmTitle','filmBack'];
   const readouts="['filmTurn','filmLift','filmLoad'].map(read)";
   const original=await js("[read('lapClock'),read('lap'),read('badge')]");
   if(spin){
    await js("click('spinStart');click('exitMovie');0");
    await until("read('filmAngle')==='Привод'&&shown('filmDrive')");
    await js("tap(8);0");
   }else{
    await js("click('exitMovie');click('filmExit');0");
    for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'F'});
   }
   await until("shown('filmPickup')&&read('filmAngle')==='Флажок'");
   assert.ok(!await js("shown('filmDrive')"));
   if(process.argv.includes('--sequence')){
    assert.ok(at>0);
    await js("click('filmExit');0");
    await until("read('filmState')==='Вылет'");
    const [exit,last]=await js("[+el('filmCursor').value,+el('filmCursor').max]");
    assert.ok(exit>=36&&last>=exit+36);
    for(let i=-36;i<=36;i++){
     await js("el('filmCursor').value="+(exit+i)+";el('filmCursor').dispatchEvent(new Event('input'));0");
     const stamp=(i<0?'−':i>0?'+':'')+Math.abs(Math.round(i*(1/240)*1000))+' мс';
     await until("read('filmTime')==='"+stamp+"'");
     await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
     const file='tick-'+String(i+36).padStart(3,'0')+'.jpg';
     fs.writeFileSync(join(process.argv[at+1],file),(await wc.capturePage()).toJPEG(97));
     console.log(file,stamp,await js(readouts));
    }
   }
   await js("click('filmExit');tap(4);0");
   await until("read('filmTime')==='−50 мс'");
   await check('approach',fields);
   const before=await js(readouts);
   console.log('Approach',before);
   assert.ok(before.every(t=>t!=='—'&&t!==''));
   await js("click('filmExit');0");
   await until("read('filmTime')==='0 мс'");
   await check('release',fields);
   const release=await js(readouts);
   console.log('Release',release);
   assert.ok(release.every(t=>t!=='—'&&t!==''));
   await js("tap(5);0");
   await until("read('filmTime')==='+50 мс'");
   assert.deepEqual(await js(readouts),['—','—','—']);
   await check('loose',fields);
   await js("tap(4);tap(4);0");
   await until("read('filmTime')==='−50 мс'");
   assert.deepEqual(await js(readouts),before);
   await js("tap(8);0");
   await until("!shown('filmPickup')&&read('filmAngle')==='Сзади ¾'");
   await check('tail',['filmAngle','filmTime','filmCursor']);
   await js("tap(8);0");
   await until("!shown('filmPickup')&&read('filmAngle')==='За моделью'");
   await check('covered',['filmAngle','filmTime','filmCursor']);
   await js("tap(1);0");
   await until("shown('exitPosition')&&read('exitTime')==='50'");
   assert.deepEqual(await js("[read('lapClock'),read('lap'),read('badge')]"),original);
   assert.equal(error,undefined);
   console.log('Pickup angle, release, slide, rewind, shell and return OK');
   app.exit(0);return;
  }
  if(spin){
   assert.equal(await js("read('exitLane')"),'Дорожка 1');
   assert.ok(await js("shown('spinPeak')&&el('exitPlot').querySelector('.spinPoint')!==null"));
   if(euro){
    await js("click('spinStart');click('exitMovie');0");
    await until("read('filmAngle')==='Привод'&&read('filmTime')==='−233 мс'");
    const meters=['filmDrive','filmTitle','filmCursor','filmTime','filmSpeed','filmAngle','filmLimit','filmPeak','filmPower','filmRequest','filmSlip','filmPlot'];
    assert.equal(await js("read('filmRequest')"),'128%');
    await check('limit',meters);
    await js("tap(3,true);0");
    await until("read('filmTime')==='−217 мс'");
    assert.deepEqual(await js("[read('filmRequest'),read('filmSlip')]"),['112%','2,2']);
    await check('peak',meters);
    await js("tap(2,true);0");
    await until("read('filmTime')==='−8 мс'");
    await check('second',meters);
    await js("click('filmLimit');tap(15);0");
    await until("read('filmTime')==='−229 мс'");
    await js("click('filmExit');tap(5);0");
    await until("read('filmTime')==='+50 мс'");
    assert.ok(await js("['filmGas','filmPower','filmRequest','filmSlip'].every(k=>read(k)==='—')"));
    await check('after',meters);
    assert.ok(await js("shown('filmPair')"));
    await js("tap(0,true);0");
    await until("shown('pairInfo')&&read('actualState')==='Вылет'&&read('trialState')==='В пазу'");
    const pair=['filmCursor','pairInfo','pairClock','pair100','pair200','pairGap','actualSpeed','trialSpeed','filmAngle','filmPress','filmExit'];
    assert.deepEqual(await js("[read('actualSpeed'),read('trialSpeed'),read('pairGap')]"),['37,8 км/ч','32,5 км/ч','Расчёт на 40,0 см позади']);
    await check('pair100',pair);
    await js("tap(0,true);0");
    await until("el('pair200').getAttribute('aria-pressed')==='true'&&read('trialSpeed')!=='32,5 км/ч'");
    await check('pair200',pair);
    await js("click('pair100');tap(2);tap(5);0");
    await until("read('pairClock')==='50 мс от нажатия'");
    await check('opening',pair);
    await js("tap(3);tap(8);0");
    await until("!shown('pairInfo')&&shown('filmDrive')&&read('filmTime')==='0 мс'");
    assert.ok(await js("shown('filmPair')&&shown('filmPeak')&&read('filmState')==='Вылет'"));
    await check('return',meters);
    console.log('ES-24 paired cameras, shared clock and return OK');
    await js("tap(0,true);tap(0,true);0");
    await until("shown('filmTune')&&el('pair200').getAttribute('aria-pressed')==='true'");
    await check('transfer',[...pair,'filmTune']);
    for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'D'});
    await until("shown('gasSheet')");
    assert.deepEqual(await js("[document.activeElement.dataset.percent,document.activeElement.dataset.ms]"),['100','200']);
    await check('plan',table);
    await js("tap(12);tap(12);tap(12);tap(14);tap(14);tap(0);0");
    await until("shown('cornerPreset')&&read('cornerForecast').includes('0,644 с')");
    await check('trial',['cornerTitle','cornerTime','cornerTune','cornerTarget','cornerForecast','cornerPower']);
    wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
    await until("el('cornerState').dataset.state==='finished'||el('cornerState').dataset.state==='off'");
    wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
    assert.deepEqual(await js("[read('cornerTime'),read('cornerGas'),read('cornerState')]"),['0,644 с','30%','Участок пройден']);
    await check('result',['cornerTitle','cornerTime','cornerHint','cornerPreset','cornerForecast','cornerState']);
    console.log('ES-24 from paired replay to complete sector OK');
    await js("tap(1);0");
    await until("shown('exitPosition')&&read('exitTime')==='0'");
    if(error)throw Error(error);
    console.log('ES-24 repeat saturation, gamepad and exit OK');
    app.exit(0);return;
   }
   await js("tap(11);0");
   await until("read('exitTime')==='142'");
   assert.deepEqual(await js("[read('exitSpeed'),read('exitTread'),read('exitSpin')]"),['13,8','20,3','6,5']);
   await check('peak',[...view,'spinPeak','spinStart','exitDrive','exitMovie']);
   await js("tap(0);tap(13);0");
   await until("shown('filmDrive')&&read('filmAngle')==='Привод'&&read('filmTime')==='−142 мс'");
   await js("tap(3);tap(8);0");
   await until("read('filmTime')==='0 мс'&&read('filmAngle')==='Флажок'&&shown('filmPickup')");
   await js("tap(8);0");
   await until("read('filmAngle')==='Сзади ¾'&&!shown('filmPickup')");
   await js("tap(8);0");
   await until("read('filmAngle')==='За моделью'&&!shown('filmPickup')");
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'P'});
   await until("read('filmTime')==='−142 мс'&&read('filmAngle')==='Привод'");
   await check('spin',['filmLimit','filmPeak','filmRequest','filmPower','filmSlip','filmPlot','filmDrive','filmTitle','filmCursor','filmTime','filmSpeed','filmAngle','filmRPM','filmRate']);
   const values=await js("Array.from(el('filmDrive').querySelectorAll('b'),e=>e.textContent)");
   console.log('Wheelspin',values);
   assert.equal(values[0],await js("read('filmSpeed')"));
   assert.ok(Number(values[2].replace(',','.'))>5);
   assert.equal('+'+await js("read('filmSlip')"),values[2]);
   assert.equal(await js("read('filmRequest')"),'128%');
   await js("tap(3);tap(2,true);0");
   await until("read('filmTime')==='−204 мс'&&read('filmToggle')==='Пуск'");
   await check('grip',['filmCursor','filmLimit','filmPlot','filmPower','filmRequest','filmPeak','filmSlip','filmPair']);
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'V'});
   await until("shown('pairInfo')&&read('pairClock')==='0 мс от нажатия'");
   await js("tap(3);0");
   await until("read('actualState')==='Вылет'");
   await check('pair',['pairHeading','pairClock','trialState','actualState','filmPress','filmExit','filmCursor']);
   await js("tap(8);0");
   await until("!shown('pairInfo')&&read('filmTime')==='0 мс'");
   await js("tap(3,true);0");
   await until("read('filmTime')==='−142 мс'");
   await js("tap(1);0");
   await until("shown('exitPosition')&&read('exitTime')==='142'");
   if(error)throw Error(error);
   console.log('G7 rear drive OK');
   app.exit(0);return;
  }
  assert.equal(await js("read('exitLane')"),'Дорожка 3');
  const stamp=await js("[read('lapClock'),read('badge'),read('lap')]");
  await check('graph',[...view,'exitMovie','exitDrive']);
  const corner=['lapBook','cornerRun','cornerDeck','cornerTitle','cornerTime','cornerPower','cornerState','cornerBack'];
  const hit=keyCode=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode})};
  hit('D');
  await until("shown('cornerPower')&&el('cornerState').dataset.state==='ready'");
  assert.equal(await js("read('cornerLength')"),'4,79 м');
  await check('ready',corner);
  await js("tap(8);tap(8);tap(8);0");
  await until("read('cornerAngle')==='Привод'");
  await check('rear-drill',[...corner,'cornerDrive']);
  assert.equal(await js("el('cornerDrive').querySelector('b').textContent"),'49,9');
  await js("tap(8);0");
  await until("read('cornerAngle')==='За моделью'&&!shown('cornerDrive')");
  wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
  await until("el('cornerState').dataset.state==='off'");
  wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
  console.log('Reproduced release',await js("[read('cornerTime'),read('cornerHint'),read('cornerGas')]"));
  assert.equal(await js("read('cornerTime')"),'0,271 с');
  await check('off',corner);
  await js("tap(0);tap(8);tap(12);0");
  await until("el('cornerState').dataset.state==='ready'&&read('cornerAngle')==='Сверху'");
  assert.equal(await js("+el('cornerRate').value"),.5);
  wc.sendInputEvent({type:'keyDown',keyCode:'X'});
  await until("el('cornerState').dataset.state==='finished'");
  wc.sendInputEvent({type:'keyUp',keyCode:'X'});
  assert.deepEqual(await js("[read('cornerTime'),read('cornerBest'),read('cornerGas')]"),['0,448 с','0,448 с','55%']);
  await check('finished',corner);
  hit('T');await until("shown('gasSheet')");
  await check('plan',table);
  hit('E');await until("el('gasVariants').querySelector('[aria-pressed=true]').dataset.condition==='tyres'");
  assert.equal(await js("el('gasRows').querySelectorAll('.gasDiff').length"),12);
  hit('Q');await until("el('gasVariants').querySelector('[aria-pressed=true]').dataset.condition==='recorded'");
  hit('Q');await until("el('gasVariants').querySelector('[aria-pressed=true]').dataset.condition==='clean'");
  assert.ok(await js("!shown('cornerPower')&&el('gasRows').querySelectorAll('button').length===12"));
  hit('Escape');await until("shown('cornerPower')&&read('cornerTime')==='0,448 с'");
  await js("tap(3);0");
  assert.ok(await js("shown('gasSheet')"));
  const cell="[...el('gasRows').querySelectorAll('button')].find(b=>b.dataset.percent==='55'&&b.dataset.ms==='100')";
  const forecast=await js(cell+".firstChild.textContent");
  await js(cell+".click();0");
  await until("shown('cornerPreset')&&el('cornerState').dataset.state==='ready'");
  assert.ok(await js("read('cornerTarget').includes('55%')&&read('cornerForecast').includes("+JSON.stringify(forecast)+")"));
  wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
  await until("el('cornerState').dataset.state==='finished'||el('cornerState').dataset.state==='off'");
  wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
  assert.equal(await js("read('cornerTime')"),forecast);
  assert.ok(await js("read('cornerForecast').includes('время совпало')"));
  await check('confirmed',[...corner,'cornerPreset','cornerTune','cornerTarget','cornerForecast']);
  console.log('Production-24 predicted and finished',forecast);
  await js("tap(3);tap(5);tap(0);0");
  await until("read('cornerTarget').includes('Новые шины')&&el('cornerState').dataset.state==='ready'");
  assert.ok(await js("read('cornerTarget').includes('55%')&&read('cornerBest')==='—'"));
  wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
  await until("el('cornerState').dataset.state==='finished'||el('cornerState').dataset.state==='off'");
  wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
  assert.ok(await js("read('cornerForecast').includes('время совпало')"));
  await check('tyres-finish',[...corner,'cornerPreset','cornerTune','cornerTarget','cornerForecast']);
  console.log('Fresh pair predicted and finished',await js("read('cornerTime')"));
  await js("tap(1);0");
  await until("shown('exitPosition')&&read('exitTime')==='0'");
  assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
  await js("tap(10);0");
  await until("shown('cornerPower')&&el('cornerState').dataset.state==='ready'");
  w.setContentSize(920,560);await sleep(250);
  await js("tap(8);tap(8);tap(8);0");
  await until("read('cornerAngle')==='Привод'");
  await check('small-ready',[...corner,'cornerDrive']);
  await js("tap(3);0");
  await check('small-plan',table);
  await js("tap(1);0");
  assert.ok(await js("shown('cornerPower')&&!shown('cornerPreset')"));
  const point=await js("(()=>{const b=el('cornerPower').getBoundingClientRect();return {x:Math.round(b.x+12),y:Math.round(b.y+12)}})()");
  wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...point});
  await until("el('cornerState').dataset.state==='off'");
  wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...point});
  hit('R');
  await until("el('cornerState').dataset.state==='ready'");
  hit('Escape');
  await until("shown('exitPosition')&&read('exitTime')==='0'");
  assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
  w.setContentSize(1390,820);await sleep(250);
  console.log('Driven corner, mouse, keys, pad, timing and return OK');
  if(process.argv.includes('--corner-only')){app.exit(0);return}
  const movie=['lapBook','exitCinema','filmTitle','filmCursor','filmToggle','filmAngle','filmBack','filmSound','filmRail','filmRPM'];
  await js(`{
   window.replaySources=[];
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    if(this.context instanceof AudioContext&&this.buffer?.numberOfChannels===2&&args[1]>=.086)
     replaySources.push([args[1],this.playbackRate.value]);
    return start.apply(this,args);
   };
  }0`);
  await js("click('exitMovie');0");
  await until("shown('filmCursor')&&read('filmState')!==''");
  console.log('Replay',await js("[read('filmTitle'),read('filmTime'),el('filmCursor').max]"));
  await until("+el('filmCursor').value>0");
  console.log('Audio state',await js("[el('filmSound').title,el('filmSound').disabled,replaySources]"));
  assert.ok(await js("!el('filmSound').disabled"));
  await until("replaySources.length>0");
  assert.equal(await js("replaySources[0][1]"),Math.fround(.1));
  await js("click('filmExit');0");
  await until("read('filmState')==='Вылет'");
  assert.equal(await js("read('filmTime')"),'0 мс');
  await check('release',movie);
  assert.equal(await js("read('filmRPM').replace(/[^0-9]/g,'')"),'62256');
  await js("tap(8);tap(5);0");
  await until("read('filmTime')==='+50 мс'");
  assert.ok(await js("['filmGas','filmPower','filmRequest','filmSlip'].every(k=>read(k)==='—')"));
  await check('slide',movie);
  await js("tap(10);0");
  await until("read('filmState')==='Удар о борт'");
  console.log('Rail',await js("[read('filmTime'),read('filmRPM'),read('filmSpeed')]"));
  await check('rail',movie);
  await js("tap(11);0");
  assert.equal(await js("el('filmSound').getAttribute('aria-pressed')"),'false');
  // Jump and step before the renderer gets a frame, including on slow GPUs.
  assert.equal(await js("tap(11);tap(3);tap(5);+el('filmCursor').value"),132);
  assert.equal(await js("el('filmSound').getAttribute('aria-pressed')"),'true');
  await js("tap(8);tap(4);tap(4);0");
  await until("read('filmTime')==='−50 мс'");
  await check('side',movie);
  await js("tap(8);0");
  await until("read('filmAngle')==='Привод'");
  await js("tap(13);0");
  assert.equal(await js("+el('filmRate').value"),.01);
  await check('rear',[...movie,'filmRate','filmDrive']);
  assert.equal(await js("el('filmDrive').querySelector('b').textContent===read('filmSpeed')"),true);
  await js("tap(0);0");
  await until("replaySources.some(s=>s[1]===Math.fround(.01))");
  await js("tap(0);0");
  await js("tap(10);0");
  await until("read('filmState')==='Удар о борт'");
  await check('rear-rail',[...movie,'filmDrive']);
  assert.equal(await js("el('filmDrive').querySelectorAll('b')[2].textContent"),'—');
  await js("tap(12);0");
  await js("tap(3);tap(4);0");
  await until("read('filmTime')==='−50 мс'");
  await js("tap(1);0");
  await until("shown('exitPosition')&&read('exitTime')==='50'");
  await js("tap(0);0");
  await until("shown('filmCursor')&&read('filmTime')==='−50 мс'");
  wc.sendInputEvent({type:'keyDown',keyCode:'Escape'});
  wc.sendInputEvent({type:'keyUp',keyCode:'Escape'});
  await until("shown('exitPosition')&&read('exitTime')==='50'");
  assert.deepEqual(await js("[read('lapClock'),read('badge'),read('lap')]"),stamp);
  console.log('Movie pause and return OK');
 }
 // Reopen without waiting for the queued close event (slow renderer).
 await js("el('lapBook').close();openCase();0");
 console.log('Practice log',await js("[shown('bookExit'),shown('bookTrace'),read('bookCount'),el('lapBook').className]"));
 assert.ok(await js("shown('bookExit')&&!shown('bookTrace')&&read('bookCount')==='0'"));
 await js("click('bookExit');0");await until("shown('exitPosition')");
 assert.equal(await js("read('exitReason')"),'Боковая перегрузка');
 assert.equal(await js("read('exitSpeed')"),'41,4');
 assert.ok(await js("shown('exitCompare')&&shown('exitTrial')&&el('exitCompare').value==='rise-100'"));
 assert.deepEqual(await js("[read('exitRefSpeed'),read('exitRefGas'),read('exitCalcLoad'),read('exitRefMark')]"),['34,7','100,0','0,0%','В тот же момент']);
 assert.match(await js("read('exitVerdict')"),/22,6 см позади/);
 assert.ok(await js("shown('exitPress')&&el('exitPlot').querySelector('.pressPoint')!==null"));
 await check('exit',[...view,'exitTrial','exitCompare','exitVerdict','exitCalcLift','exitCalcLoad']);
 await js("tap(2);0");
 assert.equal(await js("read('exitRefGas')"),'4,2');
 await js("click('exitPrev');0");
 assert.ok(await js("!shown('exitCalcLift')&&read('exitRefSpeed')==='—'"));
 await js("tap(3);tap(8);tap(15);0");
 assert.deepEqual(await js("[el('exitCompare').value,read('exitRefSpeed')]"),['rise-200','28,0']);
 await js("tap(15);0");
 assert.ok(await js("!shown('exitTrial')&&!shown('exitRefSpeed')&&!shown('exitCalcLoad')"));
 await js("tap(8);0");
 console.log('Isolated ramp, position, hidden samples and gamepad OK');
 await js("click('exitPrev');click('exitPrev');0");
 assert.equal(await js("read('exitTime')"),'100');
 await js("click('exitBack');tap(3);tap(4);0");
 assert.equal(await js("read('exitTime')"),'50');
 await js('tap(5);tap(1);0');
 assert.ok(await js("shown('bookExit')&&!shown('exitPanel')"));
 await js("click('bookClose');0");await sleep(250);
 w.setContentSize(920,560);await sleep(300);
 await js("spinCase();click('bookExit');0");
 assert.ok(await js("shown('spinPeak')&&shown('exitTrial')"));
 await js("click('spinStart');0");
 assert.equal(await js("read('exitTime')"),'204');
 for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'P'});
 await until("read('exitTime')==='142'");
 assert.equal(await js("document.activeElement.id"),'exitPosition');
 assert.deepEqual(await js("[read('exitSpeed'),read('exitTread'),read('exitSpin'),read('exitRefSpin')]"),['13,8','20,3','6,5','0,6']);
 await check('spin-compare',[...view,'exitTrial','spinStart','spinPeak','exitRefSpin','exitRefTread']);
 await js("tap(3);tap(11);tap(8);tap(15);0");
 assert.deepEqual(await js("[read('exitTime'),read('exitSpin'),read('exitRefSpin')]"),['142','6,5','0,0']);
 await js("click('exitBack');click('bookClose');0");await sleep(250);
 console.log('Wheelspin onset, peak, gamepad and both ramps OK');
 if(panel){
  await js("spinCase();click('bookExit');click('spinStart');click('exitMovie');drawRun();0");
  assert.deepEqual(await js("[read('filmAngle'),read('filmTime'),read('filmPower'),read('filmRequest')]"),['Привод','−204 мс','100%','214%']);
  for(const name of ['P','T']){
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:name});
   await until("drawRun()&&read('filmTime')==='"+(name==='P'?'−142':'−8')+" мс'");
  }
  await js("tap(3,true);drawRun();0");
  assert.equal(await js("read('filmSlip')"),'6,5');
  await js("tap(2,true);drawRun();0");
  assert.equal(await js("read('filmTime')"),'−8 мс');
  await js("tap(2,true);drawRun();0");
  assert.equal(await js("read('filmTime')"),'−204 мс');
  await check('small-grip',['filmCursor','filmPlot','filmRequest','filmPeak','filmLimit','filmDrive','filmExit','filmPower','filmPair']);
  await js("tap(0,true);tap(3);drawRun();0");
  assert.deepEqual(await js("[shown('pairInfo'),shown('filmDrive'),read('actualState'),read('trialState'),read('pairGap')]"),
   [true,false,'Вылет','В пазу','Расчёт на 29,9 см позади']);
  await check('small-pair',['filmTune','pairClock','pairInfo','pairHeading','pairGap','pair100','pair200','filmPress','filmAngle','filmCursor']);
  await js("tap(0,true);drawRun();0");
  assert.equal(await js("read('pairGap')"),'Расчёт на 69,7 см позади');
  await js("tap(0,true);drawRun();0");
  assert.ok(await js("shown('filmDrive')&&!shown('pairInfo')&&read('filmTime')==='0 мс'"));
  const point=await js("(()=>{const b=el('filmPlot').getBoundingClientRect();return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+7)}})()");
  for(const type of ['mouseDown','mouseUp'])wc.sendInputEvent({type,...point,button:'left',clickCount:1});
  await until("drawRun()&&Math.abs(+el('filmCursor').value-el('filmCursor').max/2)<=.5");
  assert.ok(await js("Math.abs(el('filmNeedle').getBoundingClientRect().left-"+point.x+")<9"));
  await js("tap(1);click('exitBack');click('bookClose');0");await sleep(250);
  await js("softCase();click('bookExit');el('exitPosition').value=5;el('exitPosition').dispatchEvent(new Event('input'));click('exitMovie');drawRun();0");
  assert.ok(await js("!shown('filmPeak')&&!shown('filmLimit')&&!shown('filmPlot')"));
  assert.deepEqual(await js("[read('filmGas'),read('filmPower'),read('filmSlip')]"),['100%','7%','0,0']);
  await check('no-slip',['filmGas','filmPower','filmRequest','filmSlip','filmCursor']);
  await js("tap(1);click('exitBack');click('bookClose');0");await sleep(250);
  await js("peakAtRelease();click('bookExit');0");
  assert.ok(await js("shown('spinPeak')&&!shown('spinStart')&&read('exitTime')==='0'"));
  await js("click('exitMovie');drawRun();0");
  assert.deepEqual(await js("[read('filmAngle'),read('filmTime'),read('filmToggle')]"),['За моделью','−4 мс','Пауза']);
  await js("tap(1);tap(11);tap(0);drawRun();0");
  assert.deepEqual(await js("[read('filmAngle'),read('filmTime'),read('filmToggle')]"),['Привод','0 мс','Пуск']);
  assert.equal(await js("el('filmDrive').querySelectorAll('b')[2].textContent"),'+1,9');
  assert.equal(await js("read('filmSlip')"),'1,9');
  await js("tap(15);drawRun();0");
  assert.ok(await js("['filmGas','filmPower','filmSlip','filmRequest'].every(k=>read(k)==='—')"));
  assert.equal(await js("el('filmDrive').querySelectorAll('b')[2].textContent"),'—');
  await js("tap(1);click('exitBack');click('bookClose');0");await sleep(250);
  console.log('Peak at release, rewind and slide OK');
 }
 await js("openCase(true);click('bookExit');0");
 assert.equal(await js("read('exitReason')"),'Подъём флажка от тяги');
 assert.equal(await js("read('exitRise')"),'4,90 / 4,90 мм');
 assert.ok(await js("!shown('exitPress')&&shown('exitCompare')&&!shown('exitTrial')&&el('exitCompare').value===''"));
 await check('lift',view);
 if(panel){
  await js("click('exitMovie');drawRun();0");
  assert.ok(await js("!shown('filmPair')&&!shown('pairInfo')"));
  await js("tap(1);0");
 }
 console.log('Lift episode',await js("[read('exitSpin'),read('exitTread'),read('spinPeak'),read('spinStart')]"));
 wc.sendInputEvent({type:'keyDown',keyCode:'Escape'});
 wc.sendInputEvent({type:'keyUp',keyCode:'Escape'});
 await until("shown('bookExit')&&!shown('exitPanel')");
 await js("el('lapBook').close();0");await sleep(250);
 await js("earlyCase();click('bookExit');tap(8);tap(15);0");
 assert.match(await js("read('exitVerdict')"),/Вылет на 175 мс раньше/);
 assert.ok(await js("!shown('exitCalcLoad')&&!shown('exitDelta')&&read('exitRefMark')==='После вылета'&&read('exitRefSpin')==='—'&&read('exitRefTread')==='—'"));
 assert.ok(await js("el('exitPlot').querySelector('.trialEnd')!==null"));
 await check('earlier',[...view,'exitCompare','exitTrial','exitVerdict','exitTrialJump']);
 await js("click('exitTrialJump');0");
 assert.equal(await js("read('exitTime')"),'175');
 if(panel){
  await js("click('exitMovie');click('filmPair');drawRun();0");
  assert.deepEqual(await js("[el('pair200').getAttribute('aria-pressed'),read('actualState'),read('trialState'),read('filmToggle')]"),
   ['true','В пазу','Вылет','Сначала']);
  assert.ok(await js("el('filmCursor').max===el('filmCursor').value"));
  await check('early-pair',['pairInfo','pairClock','pairGap','trialState','actualState','filmCursor']);
  await js("tap(15);drawRun();tap(10);drawRun();0");
  assert.deepEqual(await js("[shown('gasSheet'),document.activeElement.dataset.ms]"),[true,'200']);
  await js("tap(1);tap(1);0");
  assert.equal(await js("read('exitTime')"),'175');
 }
 assert.equal(await js("document.activeElement.id"),'exitPosition');
 await js("tap(2);0");
 assert.ok(await js("shown('exitCalcLoad')&&shown('exitDelta')&&read('exitRefMark')==='В тот же момент'"));
 await js("click('exitBack');click('bookClose');0");await sleep(250);
 console.log('Earlier release truncates calculated trace OK');
 await js("openCase(false,true);0");
 await check('journal',['lapBook','bookExit','bookTrace','bookBack']);
 await js("click('bookTrace');0");await until("shown('tracePosition')");
 await js("click('traceBack');click('bookClose');0");await sleep(250);
 await js("openCase(false,3);click('bookExit');0");
 console.log('Options',await js("[el('exitCompare').options.length,read('exitCompare'),read('exitRefSpeed'),read('exitRefGas')]"));
 assert.ok(await js("shown('exitCompare')&&shown('exitRefSpeed')&&el('exitCompare').options.length===8&&!shown('exitTrial')"));
 const paired=[...view,'exitRefSpeed','exitRefGas','exitCompare','exitDelta','exitPress'];
 await check('compact',paired);
 await js("tap(4);tap(8);tap(15);0");
 assert.equal(await js("el('exitCompare').selectedIndex"),1);
 assert.equal(await js("read('exitTime')"),'50');
 await js("tap(15);0");
 assert.ok(await js("shown('exitTrial')&&!shown('exitTrialJump')&&read('exitTime')==='50'&&el('exitCompare').value==='rise-100'"));
 await check('trial-small',[...paired,'exitTrial','exitCalcLoad','exitCalcLift']);
 if(panel){
  await js("tap(10);drawRun();0");
  assert.ok(await js("shown('cornerStart')&&read('cornerLength')==='2,43 м'&&el('cornerStart').value==='press'"));
  await js("tap(3);drawRun();0");
  assert.deepEqual(await js("[document.activeElement.dataset.percent,document.activeElement.dataset.ms,document.activeElement.firstChild.textContent]"),['80','0','0,252 с']);
  await check('press-plan',table);
  await js("tap(5);0");
  assert.deepEqual(await js("[el('gasVariants').querySelector('[aria-pressed=true]').dataset.condition,document.activeElement.dataset.percent,document.activeElement.dataset.ms]"),['tyres','80','0']);
  await check('new-small',table);
  await js("tap(4);0");
  await js("tap(13);tap(15);0");
  assert.match(await js("read('gasDetail')"),/Вылет за 23 см/);
  await js("tap(15);tap(0);drawRun();0");
  assert.ok(await js("!shown('gasSheet')&&shown('cornerPreset')&&read('cornerForecast').includes('0,285 с')"));
  await js("tap(3);tap(2);drawRun();0");
  assert.ok(await js("!shown('cornerPreset')&&shown('cornerPower')"));
  await js("tap(3);tap(0);drawRun();0");
  await js("tap(15);drawRun();0");
  assert.ok(await js("shown('cornerGas')&&read('cornerGas')==='0%'&&!shown('pairInfo')&&!shown('exitCinema')"));
  assert.equal(await js("read('cornerLength')"),'6,68 м');
  assert.ok(await js("!shown('cornerPreset')"));
  await js("tap(14);drawRun();tap(2);drawRun();0");
  assert.equal(await js("el('cornerState').dataset.state"),'running');
  await js("tap(1);0");
  assert.ok(await js("read('exitTime')==='50'&&el('exitCompare').value==='rise-100'&&!shown('cornerPower')"));
  console.log('Both start points and cursor return OK');
  await js("tap(8);0");
 }
 await js("tap(15);tap(15);0");
 assert.ok(await js("!shown('exitRefSpeed')&&el('exitPlot').querySelectorAll('path:not(.pressPoint)').length===3"));
 await js("tap(14);tap(14);tap(14);tap(14);tap(8);tap(3);0");
 assert.ok(await js("shown('exitRefSpeed')&&read('exitTime')==='0'&&el('exitPlot').querySelectorAll('path:not(.pressPoint)').length===6"));
 w.setContentSize(1390,820);await sleep(300);
 await check('paired',paired);
 await js("tap(2);0");
 console.log('Reapply',await js("[read('exitTime'),read('exitMark'),read('exitDelta'),read('exitRefGas')]"));
 assert.ok(await js("read('exitTime')!=='0'&&read('exitMark').startsWith('10,21')&&read('exitGas')==='100,0'"));
 await check('press',paired);
 await js("click('exitBack');click('bookClose');0");await sleep(250);
 await js("raceLog();0");
 assert.ok(await js("!shown('bookExit')&&!shown('exitPanel')"));
 assert.equal(error,undefined);
 console.log('Solo recording, lane, gamepad, trace and race isolation OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
