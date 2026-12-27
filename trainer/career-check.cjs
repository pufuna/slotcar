// Run node career-sweep.mjs <category> --snapshot=<folder>/<category>
// for adult, u14 and u18 first. Then electron career-check.cjs <folder>
// [--shots] [--long-youth]. The latter uses --full --snapshot=<folder>/long-u18.
// Use isolated storage, including a simulated pre-journal result.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const {join}=require('node:path'),{readFileSync,writeFileSync}=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const {careerProtocol,eventTimes}=await import('./career.js');
 const {journalCSV,careerJournal}=await import('./lap-journal.js');
 const {conditionCSV}=await import('./stint-condition.js');
 const dir=process.argv[process.argv.findIndex(a=>a.endsWith('career-check.cjs'))+1];
 const read=id=>JSON.parse(readFileSync(join(dir,id+'.json')));
 const adult=read('adult-done'),u14=read('u14-partial'),u18=read(process.argv.includes('--long-youth')?'long-u18-done':'u18-done');
 delete u18.results[0].runs;
 const w=new BrowserWindow({width:1320,height:950,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-season-results'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s),file=join(__dirname,'index.html');
 wc.on('console-message',e=>{if(/Uncaught|CONTEXT_LOST|INVALID_OPERATION/.test(e.message)){console.log(e.message);app.exit(3)}});
 const shot=async name=>{
  if(!process.argv.includes('--shots'))return;
  await sleep(600);
  writeFileSync(join(dir,name+'.jpg'),(await wc.capturePage()).toJPEG(94));
 };
 const until=async code=>{
  for(let i=0;i<240;i++){if(await js('Boolean('+code+')'))return;await sleep(150)}
  throw Error('Timed out on '+code);
 };
 const reload=async()=>{
  await w.loadFile(file);w.focus();wc.focus();
  await js(`window.el=id=>document.getElementById(id);
   window.visible=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.nav=s=>document.querySelector('[data-season="'+s+'"]').click();
   window.category=s=>document.querySelector('[data-series="'+s+'"]').click();
   window.choose=(id,v)=>{el(id).value=v;el(id).dispatchEvent(new Event('change'))};
   window.load=()=>JSON.parse(localStorage['slotcar-career-v1']);
   window.checkFit=()=>['seasonCalendar','seasonBody'].every(id=>el(id).scrollWidth<=el(id).clientWidth+1)
     &&document.querySelector('.seasonTable').scrollWidth<=document.querySelector('.seasonTable').clientWidth+1;
   const create=URL.createObjectURL;
   URL.createObjectURL=b=>{if(b.type.startsWith('text/csv'))window.csv=b.arrayBuffer().then(buffer=>new TextDecoder('utf-8',{ignoreBOM:true}).decode(buffer));return create.call(URL,b)};
   HTMLAnchorElement.prototype.click=function(){window.fileName=this.download};
   click('career');0`);
 };
 await w.loadFile(file);
 await js("Object.assign(localStorage,"+JSON.stringify({graphicsQuality:'low','slotcar-career-v1':JSON.stringify(adult),
  'slotcar-career-u14-v1':JSON.stringify(u14),'slotcar-career-u18-v1':JSON.stringify(u18)})+");0");
 await reload();
 await js("nav('calendar');0");
 assert.equal(await js("el('seasonCalendar').rows.length"),15);
 assert.ok(await js("checkFit()"));
 for(const [i,result] of adult.results.entries()){
  const times=eventTimes(result.runs);
  const fields=await js("Array.from(el('seasonCalendar').rows["+(i+1)+"].cells,c=>c.textContent).slice(-3)");
  assert.deepEqual(fields,[...['qualifying','racing'].map(k=>times[k].toFixed(3).replace('.',',')),String(result.laps)]);
 }
 await shot('calendar');
 await js("el('seasonLaps13').focus();el('seasonLaps13').scrollIntoView({block:'center'});0");
 await until("el('seasonLaps13').getBoundingClientRect().bottom<=innerHeight");
 await js("click('seasonLaps13');0");
 assert.equal(await js("el('bookPilot').value"),'13');
 await js("click('bookClose');el('modal').scrollTop=0;0");
 await js("click('seasonLaps3');0");
 assert.equal(await js("el('bookStage').value"),'semi');
 assert.equal(await js("el('bookStage').options.length"),2);
 await shot('semi');
 await js("choose('bookStage','qual');click('bookCSV');0");
 assert.equal(await js('csv'),journalCSV(careerJournal(adult,3,'qual')));
 assert.equal(await js('fileName'),'Slotcar-season-1-round-4-qual.csv');
 await js("choose('bookPilot','2');choose('bookStage','final');0");
 assert.equal(await js("el('bookCount').textContent"),String(adult.results[2].laps));
 await js("click('bookClose');nav('race');click('seasonAgain');click('seasonAgain');0");
 assert.equal(await js('load().season'),2);
 await reload();
 await js("nav('calendar');choose('seasonArchive','1');click('seasonExport');0");
 assert.equal(await js('csv'),careerProtocol(adult));
 assert.equal(await js('fileName'),'Slotcar-Season-1.csv');
 assert.equal(await js('load().balance'),adult.balance);
 assert.equal(await js('load().xp'),adult.xp);
 assert.equal(await js('load().results.length'),0);
 assert.ok(await js("checkFit()"));
 await shot('archive');
 await js("click('seasonLaps3');0");
 if(adult.results[3].runs[0].condition){
  await js("click('bookWear');click('bookCSV');0");
  assert.equal(await js("fileName"),'Slotcar-season-1-round-4-semi-service.csv');
  assert.equal(await js('csv'),conditionCSV(careerJournal(adult,3,'semi')));
  await js("choose('bookStage','qual');0");
  assert.ok(await js("visible('bookCondition')&&!visible('bookTimes')"));
  await js("choose('bookPilot','2');choose('bookStage','final');0");
  assert.ok(await js("visible('bookCondition')"));
  await shot('season-wear');
 }else assert.ok(!await js("visible('bookWear')"));
 await js("click('bookClose');0");
 console.log('All 14 events, elimination, season rollover, archive and both CSV files OK');
 await js("category('u18');0");
 assert.equal(await js("visible('seasonLaps0')"),false);
 assert.match(await js("el('seasonCalendar').rows[1].cells[4].textContent"),/за этап/);
 const longest=u18.results.at(-1),count=longest.laps;
 await js("click('seasonLaps4');0");
 assert.equal(await js("el('bookCount').textContent"),String(count));
 await js("for(let i=0;i<1000&&!el('bookNext').disabled;i++)click('bookNext');0");
 assert.ok(await js("el('bookNext').disabled"));
 assert.match(await js("el('bookPage').textContent"),new RegExp('–'+count+' из '+count+'$'));
 await js("click('bookSort');click('bookCSV');0");
 assert.match(await js("el('bookPage').textContent"),/^1–/);
 assert.equal(await js("csv"),journalCSV(careerJournal(u18,4)));
 assert.equal(await js('fileName'),'Slotcar-u18-season-1-round-5-final.csv');
 assert.equal(await js("el('bookMode').textContent"),'6–17 лет · Сезон 1');
 assert.equal(await js("el('bookRows').rows[0].className"),'quickest');
 console.log('Final group, export, last page and fastest lap OK',count);
 await shot('youth');
 await js("click('bookClose');0");
 await js("category('u14');click('seasonLaps1');0");
 assert.equal(await js("el('bookFrom').textContent"),'2 из 8');
 await js("click('bookCSV');0");
 assert.equal(await js('fileName'),'Slotcar-u14-season-1-round-2-final.csv');
 assert.equal(await js("el('bookPilot').options.length"),2);
 await js("click('bookBack');0");
 w.setContentSize(910,540);
 await until('innerWidth===910');
 assert.ok(await js('checkFit()'));
 await shot('partial');
 assert.equal(await js("localStorage['slotcar-career-u14-v1']"),JSON.stringify(u14));
 console.log('Old combined times, in-progress personal journal and compact view OK');
 const out=read('adult-spectator');
 await js("Object.assign(localStorage,"+JSON.stringify({'slotcar-career-selected':'adult','slotcar-career-v1':JSON.stringify(out)})+");0");
 w.setContentSize(1280,720);
 await reload();
 await js("click('seasonAuto');click('seasonStop');0");
 await until("visible('seasonAuto')");
 assert.deepEqual(await js('load()'),out);
 await js("click('seasonAuto');0");
 await until("load().results.length===4&&visible('lastLaps')");
 assert.equal(await js("load().balance"),out.balance+135);
 assert.equal(await js("load().xp"),out.xp+65);
 await js("click('lastLaps');0");
 assert.equal(await js("el('bookStage').value"),'semi');
 assert.equal(await js("el('bookStage').options.length"),2);
 await js(`window.keys=[];
 const pad={index:0,id:'Cup reader',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
 navigator.getGamepads=()=>{
  const down=keys.shift();pad.buttons.forEach((b,i)=>b.value=+(down===i));return [pad];
 };keys.push(-1);0`);
 const press=async n=>{await js('keys.push('+n+',-1);0');await until('keys.length===0')};
 await until('keys.length===0');
 await press(8);await press(14);
 assert.equal(await js("el('bookPilot').value"),'2');
 await press(0);await press(14);
 assert.equal(await js("el('bookStage').value"),'qual');
 await press(1);
 assert.ok(await js("!el('lapBook').open&&visible('lastLaps')"));
 console.log('Final cancellation, single reward after resuming, gamepad and exit OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
