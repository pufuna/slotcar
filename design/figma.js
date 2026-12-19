// The generated file embeds the UI descriptions and JPEGs in "demo".
const rgb=hex=>({r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
const fill=color=>[{type:'SOLID',color:rgb(color)}];
async function importScreens(){
 const {images,pages,actions,themes,screens}=demo;
 const faces={};
 for(const [w,styles] of [[400,['Regular']],[600,['Semi Bold','SemiBold','Medium']],[700,['Bold']],[800,['Extra Bold','ExtraBold','Bold']],[900,['Black','Bold']]]){
  for(const style of styles){
   const f={family:'Inter',style};
   try{await figma.loadFontAsync(f);faces[w]=f;break}catch(e){}
  }
  if(!faces[w])faces[w]=faces[700]||faces[400];
 }
 if(!faces[400])throw Error('Для импорта нужен шрифт Inter.');
 const photos={};
 for(const name of Object.keys(images))photos[name]=figma.createImage(figma.base64Decode(images[name])).hash;
 const start=figma.viewport.center,frames={},roots=[];
 const existing=figma.currentPage.children;
 const left=existing.length?Math.max(...existing.map(n=>n.x+n.width))+200:start.x-720;
 const label=(index,key)=>index+'/'+key;
 for(const s of screens){
  const frame=figma.createFrame(),index=pages.indexOf(s.key);
  frame.name=themes[s.theme].name+' / '+String(index+1).padStart(2,'0')+'  '+actions[s.key];
  frame.resize(1440,900);frame.clipsContent=true;frame.fills=fill(themes[s.theme].dark);
  frame.x=left+s.theme*1620;frame.y=start.y-450+index*1060;
  frames[label(s.theme,s.key)]=frame;
  if(index===0)roots.push(frame);
 }
 const jobs=[];
 for(const s of screens){
  const frame=frames[label(s.theme,s.key)];
  const nodes=[];
  for(const l of s.layers){
   let node,x=l.x,y=l.y;
   if(l.type==='text'){
    node=figma.createText();node.fontName=faces[l.weight]||faces[600];node.fontSize=l.size;
    node.characters=l.str;node.fills=fill(l.fill);node.name=l.str;
    x-=l.anchor==='middle'?node.width/2:l.anchor==='end'?node.width:0;
    y-=node.height/2;
   }else if(l.type==='icon'){
    node=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+l.size+'" height="'+l.size+'" viewBox="0 0 24 24"><path stroke="'+l.fill+'" stroke-width="'+l.stroke+'" fill="none" stroke-linecap="round" stroke-linejoin="round" d="'+l.d+'"/></svg>');
    node.name='Иконка / '+l.name;
   }else{
    node=figma.createRectangle();node.resize(l.w,l.h);
    if(l.type==='pic'){
     node.fills=[{type:'IMAGE',imageHash:photos[l.src],scaleMode:'FILL'}];node.name='Сцена / '+l.src;
    }else{
     node.fills=fill(l.fill);node.opacity=l.opacity;node.cornerRadius=l.r;node.name=l.h<=2?'Линия':'Фон';
    }
   }
   frame.appendChild(node);node.x=x;node.y=y;
   if(l.type!=='pic')nodes.push(node);
  }
  // Keep the text/shape layers editable instead of covering them with a click mask.
  for(const h of s.hot){
   const found=nodes.filter(n=>n.parent===frame&&n.x>=h.x-4&&n.y>=h.y-4&&n.x+n.width<=h.x+h.w+4&&n.y+n.height<=h.y+h.h+4);
   let target;
   if(found.length>1){target=figma.group(found,frame);target.name='Кнопка / '+h.name}
   else if(found.length===1)target=found[0];
   else{
    target=figma.createRectangle();target.resize(h.w,h.h);target.fills=[{type:'SOLID',color:rgb('#FFFFFF'),opacity:0}];
    target.name='Переход / '+h.name;frame.appendChild(target);target.x=h.x;target.y=h.y;
   }
   if(h.go!==s.key&&target.setReactionsAsync){
    const action={type:'NODE',destinationId:frames[label(s.theme,h.go)].id,navigation:'NAVIGATE',transition:null,preserveScrollPosition:false};
    jobs.push([target,[{trigger:{type:'ON_CLICK'},actions:[action]}]]);
   }
  }
  if(s.key==='home')figma.notify('Готовим макеты · '+themes[s.theme].name,{timeout:1200});
 }
 let missed=0;
 for(let i=0;i<jobs.length;i+=40)await Promise.all(jobs.slice(i,i+40).map(async([n,r])=>{
  try{await n.setReactionsAsync(r)}catch(e){missed++}
 }));
 figma.currentPage.selection=roots;figma.viewport.scrollAndZoomIntoView(roots);
 figma.closePlugin('Добавлено экранов — '+screens.length+(missed?' · без переходов — '+missed:''));
}
importScreens().catch(err=>figma.closePlugin('Не удалось импортировать макеты. '+err.message));
