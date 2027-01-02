// Run with electron grid-check.cjs after npm run build.
// Add --service [--group] [--shots <folder>] to inspect quick-race work.
// Add --pilots [--wide] [--shots <folder>] to check driver traits and reaction clocks.
// Test actual bundled UI on its own isolated clock, independent of GPU speed.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const path=require('node:path');
app.whenReady().then(async()=>{
 const wide=process.argv.includes('--wide');
 const win=new BrowserWindow({width:wide?1380:900,height:wide?884:556,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'input-clock'}});
 const wc=win.webContents;
 wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)});
 const js=code=>wc.executeJavaScript(code);
 const file=path.join(__dirname,'index.html');
 await win.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low',view:'pilot'});0");
 await win.loadFile(file);win.focus();wc.focus();
 await js(`new Promise(resolve=>{
  const raf=window.requestAnimationFrame.bind(window);
  window.painted=()=>new Promise(done=>raf(()=>raf(()=>raf(()=>done(true)))));
  let pending=[],clock=performance.now()+1000;
  window.requestAnimationFrame=cb=>pending.push(cb);
  raf(()=>{
   Object.defineProperty(performance,'now',{value:()=>clock});
   window.pass=ms=>{clock+=ms};
   window.frameFor=ms=>{
    pass(ms);const callbacks=pending;pending=[];
    for(const fn of callbacks)fn(clock);
    return statusOf();
   };
   // The fake race clock stays still while WebGL finishes the first grid.
   window.waitGrid=async()=>{
    for(let n=0;n<240;n++){
     await painted();frameFor(0);
     if(!el('botBar').textContent.includes('Подготовка старта'))return;
    }
    throw Error('Start frame never completed');
   };
   window.el=id=>document.getElementById(id);
   window.click=id=>el(id).click();
   window.sendKey=(code,down=true)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}));
   window.statusOf=()=>({
    running:document.body.classList.contains('driving'),focus:document.hasFocus(),
    t:Number(el('lapClock').textContent.replace(',','.')),
    lap:el('lap').textContent,gas:el('pct').textContent,speed:el('roadSpeed').textContent,
    volts:el('railVolts').textContent
   });
   resolve(true);
  });
 })`);
 if(process.argv.includes('--pilots')){
  await checkPilots(win,js,wide);app.exit(0);return;
 }
 if(process.argv.includes('--service')){
  await checkService(win,js,process.argv.includes('--group'));app.exit(0);return;
 }
 const start=await js(`(async()=>{
  window.tones=[];
  const on=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
   const f=this.frequency.value;
   if(f===660||f===1320)tones.push([f,performance.now()]);
   return on.apply(this,args);
  };
  frameFor(40);click('bots');click('sprintMode');el('botCount').value=1;el('botLaps').value=5;click('botGo');
  sendKey('Space');frameFor(50);await waitGrid();
  for(let i=0;i<26&&!tones.some(([f])=>f===1320);i++)frameFor(173);
  return [tones.map(([f,t])=>[f,Math.round(t-tones[0][1])]),statusOf(),el('botBar').textContent];
 })()`);
 console.log('Green',JSON.stringify(start));
 const [tones,grid]=start;
 assert.deepEqual(tones.map(a=>a[0]),[660,660,660,1320]);
 for(const [i,[,time]] of tones.entries())assert.ok(time>=i*1000&&time<i*1000+173);
 assert.equal(grid.speed,'0');assert.equal(grid.volts,'0,0');
 assert.equal(grid.t,0);assert.equal(grid.gas,'0%');
 const live=await js('frameFor(80)');
 assert.equal(live.gas,'100%');assert.ok(+live.speed>0);
 const first=await js(`(()=>{
  frameFor(50);sendKey('Space',false);click('pause');
  document.querySelector('#botRows tr.me .pilotTimes').click();
  return ['bookStartTitle','bookGas','bookLine','bookRaceTime'].map(id=>el(id).textContent);
 })()`);
 console.log('Viewed from pause',first);
 assert.equal(first[0],'Время заезда');assert.equal(first[1],'0,000 с');
 assert.notEqual(first[2],'—');assert.equal(first[3],'0,129 с');
 const second=await js(`(async()=>{
  click('bookClose');click('botAgain');sendKey('KeyZ');
  frameFor(50);await waitGrid();frameFor(50);frameFor(250);click('pause');frameFor(180);
  sendKey('KeyZ',false);pass(3000);click('botGo');frameFor(50);
  return [el('botBar').textContent,tones.map(([f])=>f),statusOf()];
 })()`);
 console.log('Restart and pause during countdown',JSON.stringify(second));
 assert.match(second[0],/Старт через 3/);
 assert.deepEqual(second[1],[660,660,660,1320,660]);
 assert.equal(second[2].speed,'0');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),240000);

async function checkService(win,js,group){
 const shot=async label=>{
  if(!process.argv.includes('--shots'))return;
  const dir=process.argv[process.argv.indexOf('--shots')+1];
  await new Promise(resolve=>setTimeout(resolve,450));
  require('node:fs').writeFileSync(path.join(dir,label+'.jpg'),(await win.webContents.capturePage()).toJPEG(94));
 };
 const fit=async()=>{
  const sizes=await js(`['bookLanes','bookCondition','lapBook'].map(id=>{
   const d=el(id);return [id,d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight]
  })`);
  console.log('Sizing',sizes);
  assert.ok(sizes.every(([,w,h])=>w<=1&&h<=1));
 };
 const compare=async()=>{
  await js(`click('bookClose');click('botGo');sendKey('KeyZ');run(18000);
   sendKey('KeyZ',false);click('pause');
   document.querySelector('#botRows tr:not(.me) .pilotTimes').click();0`);
  if(group)await js("pick(1);0");
  assert.ok(await js("!el('bookTrace').hidden"));
  const state=await js(`(()=>{
   click('bookTrace');
   const pair=el('traceCompare'),option=pair.querySelector('[data-best]');
   if(!option)throw Error('Missing matching driver on the other lane');
   pair.value=option.value;pair.onchange();
   const laps=el('traceLap');
   if(laps.options.length>1){laps.selectedIndex=1;laps.onchange()}
   const segments=el('traceMap').querySelectorAll('.tracePart');
   segments[10].dispatchEvent(new MouseEvent('click'));
   click('traceCSV');
   const fits=['analysis','lapBook','tracePair','traceSectors'].every(id=>{
    const d=el(id);return d.scrollWidth-d.clientWidth<=1&&d.scrollHeight-d.clientHeight<=1;
   });
   return [option.text,option.value===pair.value,segments.length,+el('tracePosition').value,fits,el('traceMark').textContent];
  })()`);
  console.log('Comparison',state);
  await shot(group?'group-pair':'sprint-pair');
  assert.deepEqual(state.slice(1,5),[true,24,176,true]);
  assert.match(state[5],/Д\d.+Д\d/);
  const csv=await js('csv');
  assert.match(csv,/Пилот сравнения/);assert.equal(csv.split('\r\n').length,386);
  await js("click('traceBack');0");
 };
 await js(`window.table=()=>document.querySelector('#botRows tr.me').lastChild.innerText;
  window.log=()=>document.querySelector('#botRows tr.me .pilotTimes').click();
  window.total=()=>document.querySelector('#bookCondition .wearHeading b').textContent;
  window.work=()=>document.querySelector('#bookCondition .wearWork').textContent;
  window.pick=i=>el('bookLanes').children[i].click();
  const create=URL.createObjectURL;
  URL.createObjectURL=b=>{if(b.type.startsWith('text/csv'))window.csv=b.text();return create.call(URL,b)};
  HTMLAnchorElement.prototype.click=function(){window.fileName=this.download};
  window.run=ms=>{while(ms>250){frameFor(250);ms-=250}if(ms)frameFor(ms)};
  window.grid=async()=>{
   frameFor(35);await waitGrid();
   if(!el('botBar').textContent.includes('Старт через 3'))throw Error(el('botBar').textContent);
   run(3000);
  };
  frameFor(30);click('bots');click('${group?'practiceMode':'sprintMode'}');el('botCount').value=2;
  el('botMinutes').value=0;el('botLaps').value=5;click('botGo');
  (async()=>{await grid();run(125);click('pause');
  if(el('quickRepair').disabled)throw Error('Repair still locked');
  click('quickRepair');run(1125)})()`);
 const bar=await js("el('botBar').textContent");
 console.log('Live',bar);
 assert.match(bar,/До выезда 1,9 с/);
 const progress=await js("click('pause');table()");
 console.log('Pause',progress);
 assert.match(progress,/1,125\s*Ещё 1,875 с/);
 if(!group){
  await js("click('botCSV');0");
  assert.match(await js('csv'),/"Сервис";"1,250";"0";"1,125"/);
 }
 await js("log();click('bookWear');0");
 await fit();
 assert.equal(await js("total()"),'1,125 с');
 assert.match(await js("work()"),/осталось 1,875 с/);
 if(!group){
  await shot('sprint-stop');
  const summary=await js("click('bookCSV');csv");
  assert.match(summary,/"1,125";"1,875"/);
  assert.match(await js('fileName'),/-service.csv/);
  const completed=await js("click('bookClose');pass(90000);click('botGo');run(1875);click('pause');table()");
  assert.equal(completed,'3,000');
  await js("document.querySelector('#botRows tr:not(.me) .pilotTimes').click();click('bookWear');0");
  assert.ok(await js("!el('bookCondition').hidden"));
  assert.equal(await js('total()'),'0,000 с');
  await compare();
  console.log('Sprint, pause, pilot selection, CSV and exact completion OK');
  return;
 }
 await js("(async()=>{click('bookClose');click('groupNext');await grid();run(1875);click('pause');log();click('bookWear')})()");
 assert.equal(await js("total()"),'1,875 с');
 assert.match(await js("work()"),/продолжение/);
 await shot('continuation');
 assert.equal(await js("pick(0);total()"),'3,000 с');
 await fit();
 await shot('visits');
 await js("click('bookCSV');0");
 const csv=await js("csv");
 assert.equal(csv.split('\r\n').length,3);
 assert.match(csv,/"1,125";"1,875"/);
 assert.match(csv,/"1,875";"";"Ремонт и шины \(продолжение\)"/);
 await js("pick(1);click('bookWear');0");
 assert.equal(await js("el('bookLanes').children.length"),2);
 await js("click('bookWear');0");
 assert.equal(await js("total()"),'1,125 с');
 await compare();
 console.log('Grid countdown during service, both visits, CSV and return OK');
}

async function checkPilots(win,js,wide){
 const capture=async name=>{
  if(!process.argv.includes('--shots'))return;
  const dir=process.argv[process.argv.indexOf('--shots')+1];
  // Let Chromium composite the updated panel even with a software GPU.
  // This uses the real RAF without advancing the simulated race clock.
  for(let i=0;i<3;i++){
   await js("painted()");
   try{
    const frame=await win.webContents.capturePage();
    assert.ok(!frame.isEmpty());
    require('node:fs').writeFileSync(path.join(dir,(wide?'':'small-')+name+'.jpg'),frame.toJPEG(94));
    return;
   }catch(error){
    if(i===2||!error.message.includes('VizSentEmptyBitmap'))throw error;
   }
  }
 };
 await js(`window.change=(id,v)=>{el(id).value=v;el(id).dispatchEvent(new Event('change'))};
  window.see=id=>!!el(id).getClientRects().length;
  window.list=()=>Array.from(document.querySelectorAll('#botGrid em'),e=>e.innerText);
  window.openPilot=name=>Array.from(document.querySelectorAll('#botRows button')).find(e=>e.innerText===name).click();
  frameFor(40);click('bots');click('sprintMode');change('botCount',7);change('botLevel',2);0`);
 const grid=await js('list()');
 console.log('Grid',grid);
 assert.equal(grid.length,7);
 assert.ok(new Set(grid).size>=4);
 assert.ok(await js("el('botGrid').scrollWidth<=el('botGrid').clientWidth+1"));
 await capture('grid');
 await js("change('botCars','trials');0");
 assert.ok(await js("Array.from(document.querySelectorAll('#botGrid em')).every(e=>e.hidden)&&see('botReference')"));
 await js("change('botCars','match');0");
 assert.deepEqual(await js('list()'),grid);
 // Drive the real sprint from green, then inspect two named opponents
 // and the player. No manually edited throttle records or UI fixtures.
 await js("change('botCount',2);click('botGo');frameFor(35);waitGrid()");
 // Drain each batch before submitting more draw calls to software WebGL.
 for(let i=0;i<4;i++)await js("for(let i=0;i<4;i++)frameFor(250);painted()");
 await js("frameFor(250);click('pause');openPilot('Илья');0");
 for(const [i,name] of ['Илья','Ника'].entries()){
  if(i)await js("click('bookClose');openPilot('Ника');0");
  assert.ok(await js("see('bookStyle')&&el('lapBook').open"));
  const [signal,description,w,h]=await js(`[el('bookGas').innerText,el('bookStyle').innerText,
   el('lapBook').scrollWidth-el('lapBook').clientWidth,el('lapBook').scrollHeight-el('lapBook').clientHeight]`);
  console.log(name,signal,description,w,h);
  assert.ok(w<=1&&h<=1&&description.includes(grid[i]));
  assert.equal(signal,i?'0,200 с':'0,117 с');
  if(!i)await capture('journal');
 }
 await js("click('bookClose');document.querySelector('#botRows tr.me .pilotTimes').click();0");
 assert.ok(await js("!see('bookStyle')&&el('bookStyle').textContent===''"));
 console.log('PASS');
}
