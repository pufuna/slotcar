const {app,BrowserWindow,Menu,ipcMain,net,dialog}=require('electron');
app.setName('Slotcar Training');
const fileIO=require('node:fs');
const viewFile=require('node:path').join(app.getPath('userData'),'display.json');
const view={sync:true,fullscreen:false};
try{
 const config=JSON.parse(fileIO.readFileSync(viewFile,'utf8'));
 view.sync=config.sync!==false;view.fullscreen=config.fullscreen===true;
}catch{/* First run or damaged settings. */}
const activeSync=view.sync;
if(!activeSync){
 app.commandLine.appendSwitch('disable-frame-rate-limit');
 app.commandLine.appendSwitch('disable-gpu-vsync');
}
if(!app.requestSingleInstanceLock())app.quit();
let win;
app.on('second-instance',()=>{if(win){win.restore();win.focus()}});
app.whenReady().then(()=>{
 Menu.setApplicationMenu(null);
 win=new BrowserWindow({title:'Slotcar Training',width:1440,height:900,fullscreen:view.fullscreen,minWidth:920,minHeight:600,backgroundColor:'#fffaf4',
 webPreferences:{backgroundThrottling:false,preload:require("node:path").join(__dirname,"preload.cjs"),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.loadFile(require('node:path').join(__dirname,'index.html'));
});
app.on('window-all-closed',()=>app.quit());
app.whenReady().then(()=>{
 const session=win.webContents.session;
 session.setPermissionCheckHandler((wc,permission)=>wc===win.webContents&&permission==='serial');
 session.on('select-serial-port',(event,list,wc,callback)=>{
  event.preventDefault();
  if(wc!==win.webContents||!list.length){callback('');return}
  let answered=false;
  const choose=(id)=>{if(!answered){answered=true;callback(id)}};
  const items=list.map(p=>({label:p.displayName||p.portName,click:()=>choose(p.portId)}));
  items.push({type:'separator'},{label:'Отмена',click:()=>choose('')});
  Menu.buildFromTemplate(items).popup({window:win,callback:()=>setImmediate(()=>choose(''))});
 });
});

const updater=require('./update.cjs');
const version=require('./package.json').version;
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
let busy=false,offer=null;
function trusted(event){
 return win&&!win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame;
}
// Only the focused game's own pixels. No path, image or shell command
// is accepted from the renderer. Never overwrite a previous capture.
let capturing=false,lastShot=0;
ipcMain.handle('trainer:shot',async event=>{
 if(!trusted(event)||!win.isFocused()||capturing||Date.now()-lastShot<500)return;
 capturing=true;
 try{
  const image=await win.webContents.capturePage();
  if(image.isEmpty())return;
  lastShot=Date.now();
  const dir=path.join(app.getPath('pictures'),'Slotcar');
  const name='Slotcar-'+new Date(lastShot).toISOString().replace(/[:.]/g,'-')+'.png';
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,name),image.toPNG(),{flag:'wx'});
  return name;
 }catch{return null}
 finally{capturing=false}
});
ipcMain.handle('display:read',event=>{
 if(trusted(event))return {...view,active:activeSync};
});
ipcMain.handle('display:set',(event,name,value)=>{
 if(!trusted(event)||!['sync','fullscreen'].includes(name)||typeof value!=='boolean')return;
 fileIO.writeFileSync(viewFile,JSON.stringify({...view,[name]:value}));
 view[name]=value;
 if(name==='fullscreen')win.setFullScreen(value);
});
ipcMain.on('display:restart',event=>{
 if(!trusted(event)||busy||activeSync===view.sync)return;
 app.relaunch();app.quit();
});
ipcMain.on('trainer:paste-invite',event=>{
 if(trusted(event)&&win.isFocused())win.webContents.paste();
});
ipcMain.handle('trainer:releases',async event=>{
 if(!trusted(event)||busy)return false;
 await require('electron').shell.openExternal('https://github.com/pufuna/slotcar/releases/latest');
 return true;
});
ipcMain.handle('trainer:check',async event=>{
 if(!trusted(event)||busy)return {status:'busy'};
 busy=true;offer=null;
 try{
  const result=await updater.check((...args)=>net.fetch(...args),version);
  offer=result.candidate;
  return {status:result.status,version:offer?.version};
 }catch(err){return {status:err.message==='release'?'invalid':'failed'}}
 finally{busy=false}
});
ipcMain.handle('trainer:install',async event=>{
 if(!trusted(event)||busy||!offer||process.platform!=='win32')return 'failed';
 busy=true;
 const candidate=offer;
 let installer;
 try{
  const {response}=await dialog.showMessageBox(win,{type:'question',title:'Обновление Slotcar Training',
   message:'Установить версию '+candidate.version+' с GitHub и перезапустить тренажёр?',
   detail:'Загрузка '+Math.ceil(candidate.size/1048576)+' МБ. Текущий заезд завершится. Рекорды и настройки сохранятся.',
   buttons:['Обновить','Отмена'],defaultId:1,cancelId:1});
  if(response!==0)return 'cancelled';
  installer=await updater.download((...args)=>updater.installerRequest(net,...args),candidate,app.getPath('temp'),pct=>{
   if(!trusted(event))throw Error('closed');
   event.sender.send('trainer:progress',pct);
  });
  if(!trusted(event))throw Error('closed');
  const child=spawn(installer,[],{detached:true,stdio:'ignore',cwd:path.dirname(installer)});
  await new Promise((ok,fail)=>{child.once('error',fail);child.once('spawn',ok)});
  child.unref();offer=null;app.quit();return 'starting';
 }catch(err){
  if(installer)await fs.unlink(installer).catch(()=>{});
  return installer?'launchFailed':err.message==='integrity'?'invalid':'failed';
 }finally{busy=false}
});
