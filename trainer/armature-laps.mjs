// node armature-laps.mjs > laps.csv
// Compare the optional grinds and high-fill ES-32 winds with a fixed
// brake setting, new tyres and the same driver on each stock lane.
import assert from 'node:assert/strict';
import {bench} from './bench.js';
import {readCar,packCar} from './grid.js';
import {driver} from './racing.js';
import {tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';

const specs=[
 ...['h235','h470','s235','s455','s456','s465'].map(rotor=>['f132',{rotor}]),
 ...[20,27,28].map(timing=>['f132',{rotor:'h240',timing}]),
 ['es24',{rotor:'s300',segments:4}],['es24',{rotor:'s456',segments:2}],['es24',{rotor:'s456',segments:4}],
 ...['stock','t23g25','t26g26','t18g24','t19g24_5'].map(motor=>['es32',{rotor:'h300',motor}])
];
const data=specs.map(([model,setup])=>{
 const p=tunedProfile(model,null,setup);
 for(const [key,value] of Object.entries(setup))assert.equal(p.setup[key],value);
 const peer=readCar({model,format:'ru',limit:'dc'},packCar(p,'mint')).profile;
 assert.deepEqual(peer,p);
 const fresh=bench(p,circuit('orsk')),hot=bench(peer,circuit('orsk'),true);
 return {p,fresh,hot};
});
console.log('track,lane,class,rotor,diameter_mm,parts,timing,turns,awg,milliohms20,idle_rpm,cold_3m_ms,cold_stop_m,hot_c,hot_3m_ms,hot_stop_m,lap2_s,peak_mps');
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id);
 for(let i=0;i<course.lanes;i++)for(const {p,fresh,hot} of data){
  const s=new Session(i,p,course),trigger=driver(s,2,()=>.999);
  let peak=0;
  for(let n=0;n<14400&&s.laps.length<2;n++){
   s.tick(trigger(n),.55);
   peak=Math.max(peak,s.v);
  }
  assert.equal(s.laps.length,2);
  const {armature,segments,coil,noLoad}=p.kit;
  const values=[armature.diameter,segments,p.setup.timing,coil.turns,coil.gauge,coil.ohms20*1000,noLoad,
   fresh.sprint*1000,fresh.braking,hot.temperature,hot.sprint*1000,hot.braking,s.laps[1].time,peak];
  assert.ok(values.every(x=>Number.isFinite(x)&&x>0));
  console.log([id,laneNumber(i,id),p.id,armature.name,...values.map(x=>+x.toFixed(5))].join(','));
 }
}
