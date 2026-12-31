// Run electron outfit-sheet.cjs to exercise standard gamepad bindings,
// a real pointer drag and WebGL cleanup on both Save and Cancel.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {buildSync}=require('esbuild');
const {pathToFileURL}=require('node:url');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-profile-input-'));
 try{
  const path=join(dir,'index.html');
  const html=fs.readFileSync(join(__dirname,'index.html'),'utf8');
  fs.writeFileSync(path,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+'/').href+'">'+html.slice(html.indexOf('<link rel="stylesheet"'),html.indexOf('<script src="scene.min.js"'))+'</body>');
  const w=new BrowserWindow({width:1066,height:728,frame:false,useContentSize:true,
   webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-outfit-input'}});
  const wc=w.webContents,js=script=>wc.executeJavaScript(script);
  let error;
  wc.on('console-message',e=>{if(/INVALID_OPERATION|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))console.error(error=e.message)});
  await w.loadFile(path);w.focus();wc.focus();
  const code=buildSync({stdin:{resolveDir:__dirname,contents:`
    import * as T from 'three';
    import {padUI} from './pad-ui.js';
    import {outfitEditor} from './outfit-ui.js';
    import {originalLook} from './driver-style.js';
    const renderer=new T.WebGLRenderer({antialias:true});
    const editor=outfitEditor(renderer,look=>{window.saved=look;return true});
    const ui=padUI({running:()=>false,inspect:()=>false,desk:{active:false}});
    const pad={index:0,id:'test',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))};
    const poll=()=>ui(pad,'b7',performance.now(),.016);
    window.startTest=()=>editor(originalLook,'Вираж');
    window.mem=()=>renderer.info.memory.geometries;
    window.program=()=>renderer.info.programs.map(p=>p.id);
    window.press=i=>{
     poll();pad.buttons[i].value=1;poll();pad.buttons[i].value=0;poll();
    };
    window.el=id=>document.getElementById(id);
    window.shot=()=>el('driverPhoto').toDataURL();
    window.frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))));
   `},bundle:true,write:false}).outputFiles[0].text;
  await js(code+';startTest();0');
  const initial=await js('shot()'),program=await js('program()');
  assert.equal(program.length,1);
  const [x,y]=await js("(()=>{const b=el('driverPhoto').getBoundingClientRect();return [Math.round(b.x+140),Math.round(b.y+144)]})()");
  wc.sendInputEvent({type:'mouseDown',x,y,button:'left',clickCount:1});
  wc.sendInputEvent({type:'mouseMove',x:x+91,y,modifiers:['leftButtonDown']});
  wc.sendInputEvent({type:'mouseUp',x:x+91,y,button:'left',clickCount:1});
  await js('frame()');
  assert.ok(await js('shot()')!==initial);
  await js("el('outfitReset').click();0");
  assert.ok(await js('shot()')===initial);
  await js('press(5);0');
  assert.ok(await js('shot()')!==initial);
  await js('press(4);0');
  assert.ok(await js('shot()')===initial);
  await js('press(3);0');
  assert.equal(await js("el('outfitLens').ariaPressed"),'true');
  await js('press(3);0');
  assert.match(await js("el('driverPhoto').ariaLabel"),/В полный рост/);
  const standing=await js('shot()');
  await js('press(5);0');
  assert.notEqual(await js('shot()'),standing);
  await js('press(4);press(3);0');
  assert.equal(await js('shot()'),initial);
  await js('press(15);press(0);press(15);0');
  assert.deepEqual(await js("[el('chooseCut').selectedIndex,el('choosePrint').selectedIndex]"),[1,1]);
  assert.deepEqual(await js('program()'),program);
  assert.equal(await js('mem()'),1);
  await js('press(9);frame()');
  assert.deepEqual(await js('program()'),[]);
  assert.deepEqual(await js("[el('outfit').open,saved.cut,saved.print,mem()]"),[false,1,1,0]);
  await js('startTest();press(1);frame()');
  assert.deepEqual(await js("[el('outfit').open,saved.cut,saved.print,mem()]"),[false,1,1,0]);
  assert.equal(error,undefined);
  console.log('Mouse drag, LB/RB, Y, selectors, Start, B and cleanup OK');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),245000);
