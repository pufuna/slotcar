// From trainer: electron audio-load.cjs [--baseline path/to/previous/trainer]
// Use two checkouts with dependencies installed to compare versions.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
app.whenReady().then(async()=>{
 const views=[],contents=fs.readFileSync(path.join(__dirname,'audio-load.js'),'utf8');
 const dirs=[__dirname];
 const base=process.argv.indexOf('--baseline');
 if(base>0)dirs.unshift(path.resolve(process.argv[base+1]));
 for(const resolveDir of dirs){
  const version=JSON.parse(fs.readFileSync(path.join(resolveDir,'package.json'),'utf8')).version;
  const code=buildSync({stdin:{contents,resolveDir},bundle:true,write:false}).outputFiles[0].text;
  const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  await win.loadURL('about:blank');
  await win.webContents.executeJavaScript(code+';0');
  views.push({version,win});
 }
 console.log('version,run,rate,targets,render_ms,peak,rms,lap');
 let reference;
 for(let i=0;i<4;i++){
  for(const rate of i%2?[96000,48000]:[48000,96000]){
   for(const {version,win} of views){
    const r=await win.webContents.executeJavaScript('window.measureGrid('+rate+')');
    assert.ok(r.peak<1&&r.rms>.001&&r.targets>0&&r.offs===0&&r.lap>0);
    reference??=r.lap;
    assert.equal(r.lap,reference);
    console.log([version,i+1,rate,r.targets,r.ms.toFixed(1),r.peak,r.rms,r.lap].join(','));
   }
  }
  views.reverse();
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
