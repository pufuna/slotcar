const root=process.argv[2]||process.cwd();
const load=mod=>import(root+'/'+mod+'.js');
const {tunedProfile}=await load('setup');
const {Session}=await load('simulation');
const {bench}=await load('bench');
const {circuit,venues,lane}=await load('track');
const variants=[['C26',{}],['C95',{frame:'c95',drive:'bldc',unit:'ru9'}],['C26-42',{module:.35,cut:16,pinion:9,spur:42}],['C26-44',{module:.3,pinion:8,spur:44}],['C95-42',{frame:'c95',drive:'bldc',module:.35,cut:16,pinion:9,spur:42}]];
console.log('track,lane,setup,pair,straight_m,kmh_cold,kmh_hot,kmh_bench,ms_3m');
for(const {id} of venues){
 const c=circuit(id);
 for(let i=0;i<8;i++){
  const t=lane(i,c);
  let from=0,to=0,start=-t.length;
  for(let x=start;x<t.length;x+=.02)if(Math.abs(t.pose(x).k)>.01){
    if(x-start>to-from){from=start;to=x}
    start=x+.02;
  }
  from+=.05;to-=.05;
  for(const [name,settings] of variants){
   const car=tunedProfile('prod24',null,settings);
   const b=bench(car,c),warm=bench(car,c,true);
   const speeds=[b.temperature,warm.temperature].map(temp=>{
    const s=new Session(i,car,c);
    s.motorTemp=temp;s.s=from;s.v=s.wheelSpeed=7;s.command=1;
    while(s.clock<2){
     const x=s.s,v=s.v;
     s.tick(1,1,0);
     if(s.s>=to)return 3.6*(v+(s.v-v)*(to-x)/(s.s-x));
    }
    throw Error('missed '+id);
   });
   console.log([id,i,name,car.setup.pinion+'/'+car.setup.spur,...[to-from,...speeds,3.6*b.peak,b.sprint*1000].map(v=>v.toFixed(2))].join(','));
  }
 }
}
