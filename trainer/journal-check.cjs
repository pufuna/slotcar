// Run after npm run build with electron journal-check.cjs [--shots directory].
// Use the real timing, lane, service and rendering modules in a disposable profile.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1420,height:850,frame:false,useContentSize:true,
  webPreferences:{partition:'journal-check',backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const wc=win.webContents,js=code=>wc.executeJavaScript(code).catch(error=>{
  console.error('Failed at',code.slice(0,120));throw error;
 });
 wc.on('console-message',event=>{if(event.level==='error')console.error(event.message)});
 const shots=process.argv.indexOf('--shots');
 const shot=async label=>{
  if(shots<0)return;
  await sleep(350);
  const image=await wc.capturePage();
  require('node:fs').writeFileSync(join(process.argv[shots+1],label+'.jpg'),image.toJPEG(93));
 };
 await win.loadFile(join(__dirname,'index.html'));win.focus();wc.focus();
 const scenario=`export default (async()=>{
  const {Session}=await import('./simulation.js');
  const {tunedProfile}=await import('./setup.js');
  const {driver,BotHeat}=await import('./racing.js');
  const {GroupPractice}=await import('./group-practice.js');
  const {requestPit}=await import('./pit-service.js');
  const {circuit,laneIndex}=await import('./track.js');
  const {freshLanes}=await import('./competition.js');
  const {refitPractice}=await import('./refit.js');
  const {practiceTick,changePracticeLane}=await import('./practice.js');
  const {practiceJournal,sprintJournal}=await import('./lap-journal.js');
  const {openJournal}=await import('./lap-journal-ui.js');
  const {padUI}=await import('./pad-ui.js');
  const {racePanels}=await import('./race-panel-ui.js');
  const bank=freshLanes(),course=circuit('umelets'),first=laneIndex(3,course);
  const original=tunedProfile('prod32','black');
  let session=new Session(first,original,course,bank[first]);
  function drive(count,mixed=false){
   const start=session.laps.length,gas=driver(session,1.5,()=>.5);
   for(let i=0;i<12000*count&&session.laps.length<start+count;i++)
    practiceTick(session,gas(i),.55,0,mixed&&session.laps.length===start);
   if(session.laps.length!==start+count)throw Error('Missing laps');
  }
  drive(4);
  session=changePracticeLane(session,laneIndex(6,course),bank);drive(2);
  session=refitPractice(session,tunedProfile('prod32','colour'));drive(3,true);
  session=changePracticeLane(session,first,bank);drive(4);
  session=refitPractice(session,tunedProfile('prod32','colour',{spur:34}));drive(3,true);
  window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  window.read=id=>el(id).textContent;
  window.showLog=()=>openJournal(practiceJournal(session,'Пилот'));
  window.showRace=()=>openJournal(sprintJournal(session,'Пилот'));
  window.showLong=()=>{
   const car=new Session(first,tunedProfile('prod24'),course);
   const heat=new BotHeat(car,[],20,1),go=driver(car,1.5,()=>.5);
   heat.tick=0;
   while(heat.tick<180000&&car.finish==null)heat.step(go(heat.tick),.55,0);
   if(car.finish==null)throw Error('Missing sprint finish');
   openJournal(sprintJournal(car,'Пилот'));
  };
  window.checkPanel=()=>{
   const saved=['liveOrder','liveState','carTags'].map(el);
   const copies=saved.map(e=>e.cloneNode(false));
   saved.forEach((e,i)=>e.replaceWith(copies[i]));
   try{
    document.body.classList.replace('atDesk','driving');
    racePanels()(0,true,{showOrder:true},{own:session,course});
    const rows=[...copies[0].querySelectorAll('tbody tr')];
    return {text:rows.map(r=>r.cells[2].textContent),width:copies[0].offsetWidth,
     hidden:copies[0].hidden,body:document.body.className,
     sizes:rows.map(r=>[...r.cells].map(c=>c.clientWidth+'/'+c.scrollWidth)),
     fits:copies[0].offsetWidth>0&&rows.every(r=>[...r.cells].every(c=>c.scrollWidth<=c.clientWidth+1))};
   }finally{document.body.classList.replace('driving','atDesk');copies.forEach((e,i)=>e.replaceWith(saved[i]))}
  };
  window.showGroup=()=>{
   const rub=freshLanes(),car=new Session(first,original,course,rub[first]);
   const other=new Session(first+1,original,course,rub[first+1]);
   const h=new GroupPractice(car,[other],0,1.5,rub,()=>.5);
   for(let i=0;i<9;i++){
    const s=h.player,gas=driver(s,1.5,()=>.5),end=s.laps.length+2;
    h.tick=0;
    for(let n=0;n<24000&&s.laps.length<end;n++)h.step(gas(h.tick),.55,0);
    if(s.laps.length!==end)throw Error('Missing practice laps');
    if(i===2){
     if(!requestPit(h,s))throw Error('Repair unavailable');
     for(let t=0;t<270;t++)h.step(0,.55,0);
    }
    if(i<8)h.rotate(h.next);
   }
   openJournal(practiceJournal(h.player,'Вираж',true));
  };
  window.choose=index=>{el('bookBuild').focus();el('bookBuild').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
   el('bookBuild').selectedIndex=index;el('bookBuild').dispatchEvent(new Event('change'))};
  window.fits=()=>['bookBuild','bookBack','bookCSV','bookTimes','bookStats','bookLanes'].map(id=>{
   const e=el(id),r=e.getBoundingClientRect();
   return [id,r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.height>0,e.scrollWidth-e.clientWidth];
  });
  const control=padUI({inspect:()=>false,running:()=>false});
  let now=0;
  window.testPad=button=>control({id:'qa',index:0,axes:[0,0,0,0],mapping:'standard',
   buttons:Array.from({length:17},(_,i)=>({value:Number(button===i)}))},'',now+=20,.02);
  showLog();
 })()`;
 const source=require('esbuild').buildSync({stdin:{contents:scenario,resolveDir:__dirname},
  bundle:true,write:false,globalName:'journalQA'}).outputFiles[0].text;
 await js(source+'\njournalQA.default');
 const check=async()=>{
  const fit=await js('fits()');
  console.log(fit);
  for(const [id,visible,overflow] of fit){
   assert.ok(visible,id+' outside window');assert.ok(overflow<=1,id+' overflows by '+overflow);
  }
 };
 const value=id=>js('read("'+id+'")');
 console.log(await js("Array.from(el('bookBuild').options,o=>o.text)"));
 assert.equal(await js("el('bookBuild').options.length"),4);
 assert.equal(await value('bookCount'),'11');
 await check();
 await shot('journal');
 await js("click('bookNext');0");assert.equal(await js("el('bookRows').rows.length"),3);
 await js("testPad();testPad(8);testPad();testPad(15);testPad();0");
 assert.equal(await value('bookCount'),'4');
 assert.equal(await js("el('bookBuild').selectedIndex"),1);
 await js("testPad(0);testPad();testPad(2);testPad();0");
 assert.equal(await js("el('traceLap').options.length"),4);
 assert.equal(await js("el('bookBuild').getClientRects().length"),0);
 await js("testPad(1);testPad();choose(3);click('bookSort');0");
 assert.equal(await value('bookCount'),'3');
 assert.equal(await js("el('bookRows').rows[2].cells[1].textContent"),'9 *');
 await js("el('bookLanes').lastChild.click();0");
 assert.equal(await value('bookCount'),'0');
 assert.equal(await js("el('bookEmpty').hidden"),false);
 await js("choose(2);0");
 assert.equal(await value('bookCount'),'3');
 win.setContentSize(920,560);await sleep(550);
 await check();await shot('filtered');
 const panel=await js('checkPanel()');
 assert.ok(panel.fits,JSON.stringify(panel));
 assert.ok(['Лучший','Сервис','Другая сборка'].every(s=>panel.text.includes(s)));
 await js("click('bookClose');0");await sleep(200);
 await js("showRace();0");assert.equal(await js("el('bookBuildPicker').hidden"),true);
 assert.equal(await value('bookCount'),'11');
 await js("click('bookClose');0");await sleep(200);
 await js("showLog();0");
 assert.equal(await js("el('bookBuild').selectedIndex"),0);
 assert.equal(await value('bookCount'),'11');
 await js("click('bookClose');0");await sleep(300);
 await js("showGroup();testPad();testPad(3);testPad();0");
 assert.equal(await js("el('traceLap').options.length"),4);
 await js("testPad(1);testPad();testPad(2);testPad();0");
 assert.equal(await js("el('bookCondition').hidden"),false);
 assert.equal(await js("el('bookLanes').children.length"),10);
 assert.match(await value('bookCondition'),/Заезд 9/);
 await js("testPad(5);testPad();0");
 assert.equal(await js("el('bookCondition').querySelectorAll('tbody tr').length"),9);
 assert.match(await value('bookCondition'),/3,000 с/);
 await js('testPad(5);testPad();testPad(2);testPad();0');
 assert.equal(await value('bookCount'),'4');
 assert.ok(await js("['bookBack','bookTrace','bookWear','bookCSV'].every(id=>el(id).getBoundingClientRect().right<=innerWidth)"));
 win.setContentSize(1280,790);await sleep(500);
 await js("testPad(2);testPad();testPad(4);testPad();0");
 await shot('visits-long');
 await js("testPad(5);testPad();testPad(5);testPad();testPad(5);testPad();testPad(5);testPad();0");
 assert.match(await value('bookCondition'),/продолжение/);
 await shot('visit-detail');
 console.log('Nine visits, one revisit, X for wear and Y for trace OK');
 await js("click('bookClose');0");await sleep(250);
 win.setContentSize(910,540);await sleep(550);
 await js("showLong();0");await sleep(350);
 assert.equal(await value('bookCount'),'20');
 const points=await js("el('heatLine').getAttribute('points')");
 assert.equal(points.split(' ').length,21);
 const chartFits=()=>js(`(()=>{
  const chart=el('bookHeat'),times=el('bookTimes'),side=el('bookStart').parentElement;
  return !chart.hidden&&chart.getBoundingClientRect().bottom<=side.getBoundingClientRect().bottom+1
   &&times.scrollWidth<=times.clientWidth+1&&times.scrollHeight<=times.clientHeight+1
   &&side.scrollWidth<=side.clientWidth+1;
 })()`);
 assert.ok(await chartFits());
 await shot('sprint-compact');
 const traceFits=()=>js(`['analysis','traceReleases','traceSectors','traceBack'].every(id=>{
  const e=el(id),b=e.getBoundingClientRect();
  return b.width>0&&b.right<=innerWidth&&b.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1;
 })`);
 await js("testPad();testPad(3);testPad();0");
 assert.equal(await js("el('traceLap').options.length"),20);
 const count=await js("document.querySelectorAll('#tracePlot .liftPoint').length");
 assert.ok(count>=2,'missing releases');
 await js("testPad(3);testPad();0");
 assert.equal(await value('traceLift'),'Сброс 1 из '+count);
 assert.match(await value('traceBrake'),/Тормоз 55 %/);
 assert.equal(await value('traceGas'),'0');
 assert.ok(await traceFits());
 await shot('brake-compact');
 await js("testPad(2);testPad();0");
 assert.equal(await value('traceLift'),'Сброс '+count+' из '+count);
 await js("el('tracePosition').dispatchEvent(new KeyboardEvent('keydown',{code:'BracketRight',bubbles:true}));0");
 assert.equal(await value('traceLift'),'Сброс 1 из '+count);
 await js("click('traceLater');0");
 assert.equal(await value('traceLift'),'Сброс 2 из '+count);
 await js("click('traceBack');0");
 await js("click('bookNext');0");
 for(const action of ['','bookSort']){
  if(action)await js("click('bookSort');0");
  assert.equal(await js("el('heatLine').getAttribute('points')"),points);
  const [lap,temp,label,last]=await js(`(()=>{
   const row=el('bookRows').rows[0];
   row.dispatchEvent(new PointerEvent('pointerenter'));
   const label=read('heatAt');
   row.dispatchEvent(new PointerEvent('pointerleave'));
   return [row.cells[1].textContent,row.cells[5].textContent,label,read('heatAt')];
  })()`);
  assert.equal(label,'Круг '+lap+' · '+temp+' °C');
  assert.match(last,/^Круг 20 · /);
 }
 win.setContentSize(1280,790);await sleep(500);
 assert.ok(await chartFits());await shot('long');
 await js("el('bookRows').rows[0].querySelector('button').click();click('traceLater');click('traceLater');0");
 assert.ok(await traceFits());
 await shot('brake');
 await js("click('traceBack');0");
 console.log('Passed journal filter, timing, page, pad, trace, lane, race, motor chart and trigger release navigation.');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
