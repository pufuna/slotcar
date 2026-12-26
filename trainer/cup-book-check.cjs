// Run with electron cup-book-check.cjs after npm run build. Create a
// genuine checkpoint in a separate profile with deterministic lap times.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const {join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const {createSeries,TimedHeat,freshLanes,assignedLane}=await import('./competition.js');
 const {saveCup}=await import('./tour-ui.js');
 const {circuit}=await import('./track.js');
 const {tunedProfile}=await import('./setup.js');
 const random=()=>.44,course=circuit('orsk'),car=tunedProfile('g7');
 const series=createSeries({course:'orsk',model:'g7',name:'Вираж',lane:2,count:8,level:2,russian:true,entry:5,duration:60},random);
 const banks=[freshLanes()];
 const run=()=>{
  const heat=new TimedHeat(series,course,car,banks,random);
  for(const s of heat.sessions){
   s.laps=Array.from({length:12},(_,i)=>({time:4.7+s.pilotId*.01+i*.003-heat.round*.02}));
   s.started=true;s.clock=60;s.lapStart=58;s.s=s.track.length*.375;
  }
  heat.complete();
 };
 const snapshot=()=>{
  let value;
  assert.ok(saveCup(series,banks,{setItem(k,data){value=data}}));
  return value;
 };
 for(let i=0;i<5;i++)run();
 const lane=assignedLane(series,0),saved=snapshot();
 assert.equal(series.round,3);
 const w=new BrowserWindow({width:1060,height:656,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-cup-book'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){console.log(e.message);app.exit(3)}});
 const file=join(__dirname,'index.html');
 const ready=async code=>{
  for(let i=0;i<160;i++){if(await js("Boolean("+code+")"))return;await sleep(150)}
  throw Error("timeout "+code);
 };
 const reload=async data=>{
  await js("localStorage.setItem('club-cup-v1',"+JSON.stringify(data)+");0");
  await w.loadFile(file);w.focus();wc.focus();
  await js(`window.el=id=>document.getElementById(id);
   window.click=id=>el(id).click();
   window.visible=id=>!!el(id)?.getClientRects().length;
   window.saved=()=>localStorage.getItem('club-cup-v1');
   window.checkFit=()=>['bookPicker','bookBack','bookPilot','bookStage','bookCSV'].every(id=>{
    const rect=el(id).getBoundingClientRect();
    return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight&&rect.height>0;
   });0`);
  await ready("visible('practice')");
  await js("click('cup');0");await ready("visible('tourHistory')");
 };
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low'});0");
 await reload(saved);
 assert.ok(await js("el('tourResume').textContent.endsWith('дор. "+lane+"')"));
 await js("click('tourHistory');0");
 await ready("visible('bookStage')&&checkFit()");
 assert.equal(await js("el('bookCount').textContent"),'36');
 const distance=()=>js("['bookEarned','bookFrom','bookTo','bookThrough'].map(id=>el(id).textContent)");
 assert.deepEqual(await distance(),['36,375 кр.','3 из 8','0,375','36,375']);
 assert.ok(await js("visible('bookDistance')&&!visible('bookCumulative')"));
 assert.equal(await js("el('bookLanes').children[1].children[1].textContent"),'12,375');
 assert.match(await js("el('bookVenue').textContent"),/^Орск/);
 assert.equal(await js("el('bookStage').value"),'final');
 await js("click('bookNext');el('bookLanes').children[2].click();0");
 assert.equal(await js("el('bookCount').textContent"),'12');
 assert.match(await js("el('bookPage').textContent"),/^1–8/);
 assert.deepEqual(await distance(),['12,000 кр.','0,375','0,375','24,375']);
 assert.ok(await js("visible('bookCumulative')"));
 await js(`window.keys=[];
 const pad={index:0,id:'Cup reader',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
 navigator.getGamepads=()=>{
  const down=keys.shift();pad.buttons.forEach((b,i)=>b.value=+(down===i));return [pad];
 };keys.push(-1);0`);
 const press=async n=>{await js('keys.push('+n+',-1);0');await ready('keys.length===0')};
 await ready('keys.length===0');
 await press(8);await press(15);
 assert.equal(await js("el('bookPilot').value"),'1');
 await press(0);await press(14);
 assert.equal(await js("el('bookStage').value"),'qual');
 assert.equal(await js("el('bookCount').textContent"),'24');
 assert.ok(await js("!visible('bookDistance')&&el('bookCountLabel').textContent==='Круги'"));
 assert.equal(await js("el('bookBest').textContent"),'4,690');
 await press(0);await press(5);
 assert.equal(await js("el('bookCount').textContent"),'12');
 await press(1);
 assert.ok(await js("!el('lapBook').open&&visible('tourResume')"));
 assert.equal(await js("saved()"),saved);
 console.log('Saved venue, partial lap, page reset, both qualifying attempts and gamepad OK');
 await js("click('tourResume');0");
 await ready("visible('botBar')&&!el('modal').open");
 assert.equal(await js("el('badge').textContent"),String(lane));
 await js("click('botBar');0");
 await ready("visible('raceHome')");
 await js("click('raceHome');0");
 await ready("visible('practice')&&!el('modal').open");
 while(!series.done)run();
 const done=snapshot();
 w.setContentSize(910,540);
 await reload(done);
 assert.ok(await js("!visible('tourResume')"));
 await js("click('tourHistory');0");await ready('checkFit()');
 assert.equal(await js("el('bookCount').textContent"),'96');
 assert.deepEqual(await distance(),['96,375 кр.','8 из 8','0,375','96,375']);
 assert.ok(await js("['bookDistance','bookStats','bookLanes','bookTimes'].every(id=>el(id).scrollWidth<=el(id).clientWidth+1)"));
 assert.equal(await js("el('bookLanes').children.length"),9);
 assert.ok(await js("el('bookLanes').scrollHeight<=el('bookLanes').clientHeight+1"));
 assert.ok(await js("[...el('bookLanes').children].every(b=>b.firstElementChild.offsetHeight<24)"));
 for(const [width,height] of [[910,540],[1280,720],[1240,824],[1920,1080]]){
  w.setContentSize(width,height);
  await ready("innerWidth==="+width+"&&innerHeight==="+height);
  const fit=await js(`['bookTimes','bookLanes','bookDistance','bookStats'].map(id=>{
   const box=el(id);
   return [id,box.scrollHeight-box.clientHeight,box.scrollWidth-box.clientWidth];
  })`);
  console.log(width,height,JSON.stringify(fit));
  assert.ok(fit.every(([,y,x])=>x<=1&&y<=1));
 }
 assert.equal(await js("saved()"),done);
 console.log('Resumption on the correct lane and completed cup after reload OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
