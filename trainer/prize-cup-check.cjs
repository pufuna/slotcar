// Run electron prize-cup-check.cjs [--out DIR] after npm run build.
// Drive a complete club cup, reload the saved result in the built game,
// and use the real download button in an isolated Electron session.
const {app,BrowserWindow,nativeImage}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const {createSeries,TimedHeat,freshLanes,finalRows}=await import('./competition.js');
 const {tunedProfile}=await import('./setup.js');
 const {driver}=await import('./racing.js');
 const {circuit}=await import('./track.js');
 const {saveCup}=await import('./tour-ui.js');
 const course=circuit('umelets'),car=tunedProfile('es24'),random=()=>.44;
 const series=createSeries({model:car.id,course:course.id,level:2,russian:false,paint:'azure',
  lane:2,qual:30,duration:15,count:8,name:'Вираж'},random);
 let roads=[freshLanes()];
 while(!series.done){
  const heat=new TimedHeat(series,course,car,roads,random),go=driver(heat.player,1.3,random);
  while(!heat.results)heat.step(heat.tick<0?0:go(heat.tick),.55,0);
  if(heat.qual||heat.round===7)roads=series.groups.map(freshLanes);
 }
 const top=finalRows(series).slice(0,3).map(p=>p.name);
 assert.equal(top.length,3);
 console.log('Final standings',top);
 let saved;
 assert.ok(saveCup(series,roads,{setItem(k,data){saved=data}}));
 const w=new BrowserWindow({width:1100,height:736,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-prize-cup'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s),file=join(__dirname,'index.html');
 const at=process.argv.indexOf('--out'),out=at<0?null:process.argv[at+1];
 let error;
 wc.on('console-message',e=>{if(/INVALID_OPERATION|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message});
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low','club-cup-v1':"+JSON.stringify(saved)+"});0");
 await w.loadFile(file);w.focus();wc.focus();
 await js("window.el=id=>document.getElementById(id);el('cup').click();el('tourPodium').click();0");
 assert.equal(await js("el('podium').open"),true);
 const labels=await js("[...el('podiumFocus').children].map(b=>b.textContent)");
 assert.deepEqual(labels,['Призёры','Модели',...top.map((name,i)=>(i+1)+' · '+name)]);
 const tmp=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-save-'));
 try{
  async function save(suffix){
   const download=new Promise((resolve,reject)=>{
    wc.session.once('will-download',(event,item)=>{
     const path=join(tmp,'saved-'+suffix+'.png');
     item.setSavePath(path);
     item.once('done',(e,state)=>state==='completed'?resolve({name:item.getFilename(),path}):reject(Error(state)));
    });
   });
   const expected=await js("el('podiumSave').click();el('awards').toDataURL()");
   const {name,path}=await download;
   assert.equal(name,'Slotcar-es24-'+suffix+'.png');
   const bytes=fs.readFileSync(path);
   assert.ok(bytes.equals(Buffer.from(expected.split(',')[1],'base64')));
   const photo=nativeImage.createFromBuffer(bytes);
   assert.deepEqual(photo.getSize(),{width:1920,height:1000});
   if(out)fs.writeFileSync(join(out,name),bytes);
   console.log(name,bytes.length);
   return bytes;
  }
  const main=await save('winners');
  for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'Right'});
  await js("new Promise(r=>requestAnimationFrame(()=>r(1)))");
  assert.ok(!main.equals(Buffer.from((await js("el('awards').toDataURL()")).split(',')[1],'base64')));
  await js("el('podiumFocus').children[1].click();0");await save('podium');
  await js("el('podiumFocus').children[2].click();0");await save('place-1');
  await js("el('podiumBack').click();0");
  assert.ok(!await js("el('podium').open"));
  await js("el('tourPodium').click();0");
  assert.ok(main.equals(Buffer.from((await js("el('awards').toDataURL()")).split(',')[1],'base64')));
  await js("el('podiumBack').click();0");
  assert.ok(await js("localStorage.getItem('club-cup-v1')")==saved);
  assert.equal(error,undefined);
  console.log('PNG, rotation, reopened cup and saved data OK');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),600000);
