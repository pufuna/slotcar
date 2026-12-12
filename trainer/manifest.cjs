const fs=require('node:fs');
const files=[];
function collect(dir){
 for(const name of fs.readdirSync('dist/win'+dir)){
  const rel=dir+'/'+name;
  if(fs.statSync('dist/win'+rel).isDirectory())collect(rel);
  else files.push('Delete "$0'+rel.replaceAll('/','\\')+'"');
 }
 files.push('RMDir "$0'+dir.replaceAll('/','\\')+'"');
}
collect('');
fs.writeFileSync('dist/prune.nsh',files.join('\n')+'\n');
