// Replace the stock icon in the packaged runtime only.
import fs from 'node:fs';
import {NtExecutable,NtExecutableResource,Resource,Data} from 'resedit';
const path='dist/win/Slotcar.exe';
const app=NtExecutable.from(fs.readFileSync(path),{ignoreCert:true});
const res=NtExecutableResource.from(app);
const icons=Data.IconFile.from(fs.readFileSync('slotcar.ico')).icons.map(i=>i.data);
const groups=Resource.IconGroupEntry.fromEntries(res.entries);
if(!groups.length||icons.length<5)throw Error('Missing Windows icon group');
for(const {id,lang} of groups)Resource.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,icons);
res.outputResource(app);
fs.writeFileSync(path,Buffer.from(app.generate()));
