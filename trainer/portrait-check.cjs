// electron portrait-check.cjs --out gallery.jpg [--binding | --fibres [--double] [--no-aa] | --tips | --tails | --coil | --band | --taper | --rim | --flax | --crown | --fringe | --fade | --whorl | --flick | --gather | --rhythm | --lineup | --nails | --grasp | --squeeze | --contour | --features | --throat | --line | --pivot | --studio | --sweepkey | --kit | --close | --hands | --cuff | --watch | --press | --turn | --follow | --specs | --ears | --lenses | --tie | --sweep | --part | --sight | --elbow | --reach | --upper | --focus | --comb | --nape | --blink | --motion | --mood | --cuts | --beard | --smile | --temple | --cap | --legs | --tailoring | --folds | --shoe | --instep | --body | --balance | --shift | --lower | --sequence] [--group 0..5]
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-pilots-'));
 try{
  const file=path.join(dir,'index.html');
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">');
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  const code=buildSync({entryPoints:[path.join(__dirname,'portrait-check.js')],bundle:true,write:false}).outputFiles[0].text;
  const mode=['--binding','--fibres','--tips','--tails','--coil','--band','--taper','--rim','--flax','--crown','--fringe','--fade','--whorl','--flick','--gather','--rhythm','--lineup','--nails','--grasp','--squeeze','--contour','--features','--throat','--pivot','--line','--studio','--sweepkey','--kit','--close','--hands','--cuff','--watch','--press','--turn','--follow','--specs','--ears','--lenses','--tie','--sweep','--part','--sight','--elbow','--reach','--upper','--focus','--comb','--nape','--blink','--motion','--mood','--cuts','--beard','--smile','--temple','--cap','--legs','--tailoring','--folds','--shoe','--instep','--body','--balance','--shift','--lower','--sequence'].find(flag=>process.argv.includes(flag))??'--faces';
  const group=process.argv.indexOf('--group'),out=process.argv.indexOf('--out');
  const index=group<0?0:Number(process.argv[group+1]);
  assert.ok(Number.isInteger(index)&&index>=0&&index<6&&out>0);
  let error;
  w.webContents.on('console-message',e=>{
   if(e.message.startsWith('Head lighting mean difference'))console.log(e.message);
   if(/INVALID_|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error??=e.message;
  });
  await w.loadFile(file);
  const opts={double:process.argv.includes('--double'),noAA:process.argv.includes('--no-aa')};
  const result=await w.webContents.executeJavaScript(code+';window.sheet('+JSON.stringify(mode)+','+index+','+JSON.stringify(opts)+')');
  const save=(file,data)=>{
   assert.equal(error,undefined);
   fs.writeFileSync(file,Buffer.from(data.split(',')[1],'base64'));
  };
  const dest=process.argv[out+1];
  if(mode==='--fibres'||mode==='--flick'||mode==='--gather'||mode==='--rhythm'||mode==='--squeeze'||mode==='--contour'||mode==='--pivot'||mode==='--sweepkey'||mode==='--sequence'||mode==='--shift'||mode==='--lower'||mode==='--press'||mode==='--reach'||mode==='--lenses'||mode==='--turn'||mode==='--follow'||mode==='--focus'){
   fs.mkdirSync(dest,{recursive:true});
   for(let n=0;n<result;n++){
    const png=await w.webContents.executeJavaScript('window.frameAt('+n+')');
    save(path.join(dest,String(n).padStart(3,'0')+'.png'),png);
   }
  }else save(dest,result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
