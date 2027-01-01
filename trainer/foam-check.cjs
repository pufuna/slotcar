// Run electron foam-check.cjs. Exercise the real material on WebGL2
// without the room, antialiasing or a moving camera in the comparison.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const {join}=require('node:path');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const wc=win.webContents;
 let error;
 wc.on('console-message',e=>{if(/INVALID_|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message});
 await win.loadURL('about:blank');
 const code=buildSync({entryPoints:[join(__dirname,'foam-check.js')],write:false,bundle:true}).outputFiles[0].text;
 const rows=await wc.executeJavaScript(code+';window.results');
 assert.equal(error,undefined);
 assert.equal(rows.length,12);
 for(const row of rows){
  console.log(JSON.stringify(row));
  assert.equal(row.calls,4);
  for(const key of ['pause','full','back'])assert.equal(row[key].peak,0,key);
  for(const key of ['quarter','worn'])assert.ok(row[key].mean>1,key);
 }
 console.log('Foam rotation, bedding and replacement OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
