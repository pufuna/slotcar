// Run electron condition-check.cjs <folder> [--shots] after both
// condition-sweep.mjs runs with --save=<folder> and npm run build.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const {join}=require('node:path'),{readFileSync,writeFileSync}=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const {conditionCSV}=await import('./stint-condition.js');
 const {savedCupJournal}=await import('./lap-journal.js');
 const {loadCup}=await import('./tour-ui.js');
 const dir=process.argv[process.argv.findIndex(a=>a.endsWith('condition-check.cjs'))+1];
 const fixture=name=>readFileSync(join(dir,name+'.json'),'utf8');
 const data=fixture('ru-7'),{series}=loadCup({getItem(){return data}});
 const w=new BrowserWindow({width:1280,height:824,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-wear-book'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s),file=join(__dirname,'index.html');
 wc.on('console-message',e=>{if(/Uncaught|CONTEXT_LOST|INVALID_OPERATION/.test(e.message)){console.log(e.message);app.exit(3)}});
 const shot=async name=>{
  if(!process.argv.includes('--shots'))return;
  await sleep(600);
  writeFileSync(join(dir,name+'.jpg'),(await wc.capturePage()).toJPEG(94));
 };
 const until=async code=>{
  for(let i=0;i<320;i++){if(await js('Boolean('+code+')'))return;await sleep(150)}
  throw Error('Timed out on '+code);
 };
 await w.loadFile(file);
 const load=async data=>{
  await js("Object.assign(localStorage,{graphicsQuality:'low','club-cup-v1':"+JSON.stringify(data)+"});0");
  await w.loadFile(file);w.focus();wc.focus();
  await js(`window.el=id=>document.getElementById(id);
   window.visible=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.pick=index=>el('bookLanes').children[index].click();
   window.work=()=>document.querySelector('.wearWork').textContent;
   window.lines=()=>[...document.querySelectorAll('#bookCondition tbody tr')].map(tr=>Array.from(tr.cells,c=>c.textContent));
   window.fit=()=>['lapBook','bookCondition','bookWear','bookCSV','bookLanes'].map(id=>{
    const d=el(id);return [id,d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight]
   });
   const create=URL.createObjectURL;
   URL.createObjectURL=b=>{if(b.type.startsWith('text/csv'))window.csv=b.arrayBuffer().then(buffer=>new TextDecoder('utf-8',{ignoreBOM:true}).decode(buffer));return create.call(URL,b)};
   HTMLAnchorElement.prototype.click=function(){window.fileName=this.download};
   click('cup');0`);
 };
 const fit=async()=>{
  const sizes=await js('fit()');
  console.log('Sizing',JSON.stringify(sizes));
  assert.ok(sizes.every(([,w,h])=>w<=1&&h<=1));
 };
 await load(data);
 await js("click('tourHistory');click('bookWear');0");
 assert.ok(await js("visible('bookCondition')&&!visible('bookTimes')"));
 assert.equal((await js('lines()')).length,8);
 await shot('measurements');await fit();
 await js("click('bookCSV');0");
 assert.equal(await js("fileName"),'Slotcar-orsk-service.csv');
 assert.equal(await js('csv'),conditionCSV(savedCupJournal(series)));
 await js("document.querySelectorAll('#bookCondition button')[1].click();0");
 assert.match(await js('work()'),/осталось 1,875 с/);
 await shot('carry');
 await js("el('bookLanes').children[2].blur();pick(3);0");
 assert.match(await js('work()'),/продолжение/);
 const rows=await js('lines()');
 assert.equal(rows[5][2],'0,0');
 assert.equal(rows[6][1],'15,0');
 assert.equal(rows[6][2],'15,0');
 await shot('new-pair');
 await js("click('bookWear');click('bookCSV');0");
 assert.ok(await js("visible('bookTimes')&&!visible('bookCondition')"));
 assert.equal(await js("fileName"),'Slotcar-laps-orsk.csv');
 assert.equal(await js("localStorage['club-cup-v1']=== "+JSON.stringify(data)),true);
 await js(`window.keys=[];
 const pad={index:0,id:'Maintenance',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
 navigator.getGamepads=()=>{
  const down=keys.shift();pad.buttons.forEach((b,i)=>b.value=+(down===i));return [pad];
 };keys.push(-1);0`);
 const press=async n=>{await js('keys.push('+n+',-1);0');await until('keys.length===0')};
 await until('keys.length===0');
 await press(2);await until("visible('bookCondition')");
 await press(5);assert.match(await js('work()'),/Ремонт и шины/);
 await press(4);assert.match(await js('work()'),/продолжение/);
 for(const [x,y] of [[910,540],[1280,720],[1920,1080]]){
  w.setContentSize(x,y);await until('innerWidth==='+x);
  await fit();await js('pick(0);0');await fit();
  if(x===910){
   await press(5);await press(4);
   await shot('compact');
  }
  await js('pick(3);0');
 }
 await press(2);await until("visible('bookTimes')");
 await press(1);await until("!el('lapBook').open");
 console.log('Saved measurements, service split, CSV, gamepad and fit OK');
 w.setContentSize(1280,720);
 await load(fixture('club-7'));
 await js("click('tourHistory');click('bookWear');pick(3);0");
 assert.match(await js('work()'),/перед стартом/);
 assert.equal(await js("document.querySelector('.wearHeading b').textContent"),'3,000 с');
 await load(fixture('ru-1'));
 await js("click('tourResume');0");
 await until("visible('botBar')&&!el('modal').open");
 for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'Escape'});
 await until("visible('tourWear')");
 await js("click('tourWear');0");
 await until("visible('bookCondition')");
 assert.match(await js("el('bookCondition').textContent"),/Сейчас/);
 assert.ok(await js("el('bookLanes').children[3].getAttribute('aria-pressed')==='true'"));
 console.log('Club grid charge and paused service reopening on the next lane OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
