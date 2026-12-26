// Run with electron club-final-check.cjs after npm run build. A full
// simulated club cup restores its last lane in an isolated game window.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const {join}=require('node:path');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.whenReady().then(async()=>{
 const {createSeries,TimedHeat,freshLanes,protocol,finalRows}=await import('./competition.js');
 const {tunedProfile}=await import('./setup.js');
 const {driver}=await import('./racing.js');
 const {circuit}=await import('./track.js');
 const {saveCup,loadCup}=await import('./tour-ui.js');
 const course=circuit('orsk'),car=tunedProfile('prod24'),random=()=>.44;
 const series=createSeries({model:car.id,course:course.id,level:2,russian:false,paint:'azure',
  lane:2,qual:30,duration:15,count:16,name:'Вираж'},random);
 let roads=[freshLanes()];
 while(series.phase!=='final'||series.round!==7){
  const heat=new TimedHeat(series,course,car,roads,random),go=driver(heat.player,1.3,random);
  while(!heat.results)heat.step(heat.tick<0?0:go(heat.tick),.55,0);
  if(heat.qual||heat.round===7)roads=series.groups.map(freshLanes);
 }
 const w=new BrowserWindow({width:1240,height:824,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-club-final'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s),file=join(__dirname,'index.html');
 const until=async code=>{
  for(let i=0;i<660;i++){if(await js('Boolean('+code+')'))return;await wait(180)}
  throw Error('Timed out on '+code+' · '+await js("el('tourLabel').textContent+' '+el('botBar').textContent"));
 };
 const shot=async name=>{
  if(!process.argv.includes('--shots'))return;
  const dir=process.argv[process.argv.indexOf('--shots')+1];
  await wait(600);
  require('node:fs').writeFileSync(join(dir,name+'.jpg'),(await wc.capturePage()).toJPEG(94));
 };
 await w.loadFile(file);
 let start;
 assert.ok(saveCup(series,roads,{setItem(k,d){start=d}}));
 await js("Object.assign(localStorage,{course:'ufa',model:'es24',graphicsQuality:'low','club-cup-v1':"+JSON.stringify(start)+"});0");
 await w.loadFile(file);w.focus();wc.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.visible=id=>!!el(id)?.getClientRects().length;
  window.click=id=>el(id).click();
  window.tab=n=>document.querySelector('#tourGroups [data-group="'+n+'"]').click();
  window.mine=()=>document.querySelector('#tourRows tr.me .pilotTimes').click();
  window.entries=()=>[...el('tourRows').rows].map(r=>[r.cells[0].textContent,r.querySelector('.pilotTimes').textContent,r.cells[3].textContent]);
  window.distance=()=>['bookEarned','bookFrom','bookTo','bookThrough'].map(id=>el(id).textContent);
  window.throttle=down=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'KeyZ'}));0`);
 await js("click('cup');click('tourResume');0");
 console.log('Resumed last lane of club final B');
 await until("visible('botBar')&&!el('modal').open");
 await js("throttle(true);0");
 await until("/0:1[12]/.test(el('botBar').textContent)");
 await js("throttle(false);click('pause');mine();0");
 await until("visible('bookDistance')");
 assert.match(await js("el('bookMode').textContent"),/Финал Б/);
 const paused=await js("distance()");
 await wait(450);
 assert.deepEqual(await js('distance()'),paused);
 assert.equal(await js("localStorage.getItem('club-cup-v1')"),start);
 console.log('Lane 8 on pause',paused);
 await js("click('bookClose');click('tourGo');throttle(true);0");
 await until("visible('tourRows')&&el('tourLabel').textContent.includes('ЗАВЕРШЁН')");
 await js("throttle(false);0");
 console.log('Reached club finish');
 const data=await js("localStorage.getItem('club-cup-v1')");
 const {series:done}=loadCup({getItem(){return data}});
 assert.ok(done.done);
 const order=finalRows(done);
 const rows=protocol(done).slice(1).split('\r\n').slice(1).map(s=>s.slice(1,-1).split('";"')).filter(r=>r.at(-1));
 const board=await js('entries()');
 assert.equal(board.length,16);
 for(const [i,p] of order.entries()){
  const row=rows.find(r=>r[3]===p.name);
  assert.deepEqual(board[i],[String(i+1),p.name,row[6]]);
  assert.equal(row.at(-1),String(i+1));
 }
 assert.ok(await js("el('tourNext').textContent.includes('"+(order.findIndex(p=>!p.id)+1)+" из 16')"));
 await js("el('tourRows').closest('.tableScroll').scrollTop=0;0");
 await shot('places');
 await js("tab(0);0");assert.equal((await js('entries()')).length,8);
 await js("tab(1);0");assert.equal((await js('entries()')).length,8);
 await js("tab(-2);mine();0");
 await until("visible('bookDistance')");
 assert.equal(await js("distance()[0]"),board.find(r=>r[1]==='Вираж')[2]+' кр.');
 await shot('stage');
 await js("el('bookLanes').children[2].click();0");
 const active=await js("distance()");
 await js("click('bookSort');0");
 assert.deepEqual(await js("distance()"),active);
 await shot('lane');
 await js("click('bookClose');click('raceHome');0");
 await until("visible('practice')&&!el('modal').open");
 await js("click('cup');click('tourHistory');el('bookLanes').children[2].click();0");
 assert.deepEqual(await js("distance()"),active);
 assert.equal(await js("el('bookPilot').value"),'0');
 assert.deepEqual(await js("[...el('bookPilot').options].map(o=>[+o.value,o.textContent])"),
  order.map((p,i)=>[p.id,(i+1)+' место · '+p.name]));
 await shot('saved');
 assert.equal(await js("localStorage.getItem('club-cup-v1')"),data);
 console.log('Both groups, podium order, protocol, lane carry and saved results OK',active);
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),420000);
