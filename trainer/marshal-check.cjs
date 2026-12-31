// electron marshal-check.cjs [--out DIR] [--all] [--track orsk] [--movie]
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-crew-'));
 try{
  const file=path.join(dir,'index.html');
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">');
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  const code=buildSync({entryPoints:[path.join(__dirname,'marshal-check.js')],bundle:true,write:false}).outputFiles[0].text;
  const movie=process.argv.includes('--movie');
  const at=process.argv.indexOf('--out'),all=process.argv.includes('--all'),track=process.argv.indexOf('--track');
  let error;
  w.webContents.on('console-message',e=>{
   if(/INVALID_|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message;
  });
  for(const id of all?['orsk','ufa','kuznetsk','anaconda','umelets']:[track>0?process.argv[track+1]:'orsk']){
   await w.loadFile(file);
   const rows=await w.webContents.executeJavaScript(code+';window.capture('+JSON.stringify(id)+','+(all?0:2)+','+!all+','+movie+')');
   assert.equal(error,undefined);
   if(movie){
    assert.equal(rows.length,120);assert.ok(rows[72].assigned&&!rows.at(-1).assigned);
   }
   for(const {key,jpeg,...r} of rows){
    console.log(id,key,JSON.stringify(r));
    if(at>0)fs.writeFileSync(path.join(process.argv[at+1],id+'-'+key+'.jpg'),Buffer.from(jpeg.split(',')[1],'base64'));
    assert.ok(r.calls>0&&r.triangles>0&&r.n>0);
    if(!movie)assert.equal(r.assigned,['pickup','grip','race'].includes(key));
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
