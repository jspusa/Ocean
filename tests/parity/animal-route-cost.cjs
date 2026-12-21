/* Isolate the contact solver from independent animation changes. Compare both
 * solvers on the same authored routes, terrain, rocks, frame times and intent. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),ref='8eb0748dfe72c97e6870470758108549f898d280';
const file=process.argv.find(x=>x.startsWith('--baseline='))?.slice(11);
const old=file?fs.readFileSync(file,'utf8'):cp.execFileSync('git',['show',ref+':src/individuals.js'],{cwd:root,encoding:'utf8'});
assert.equal(crypto.createHash('sha256').update(old).digest('hex'),'aa387b3060d114036e45eeb9a42f96cff7e3f456fa5607970eb84196db9e544d');
const index=fs.readFileSync(path.join(root,'assets/scene/index.json'),'utf8');
function world(baseline){
 const c=vm.createContext(vm.constants?.DONT_CONTEXTIFY||{});
 c.console=console;c.index=index;
 for(const name of require(path.join(root,'scene_inputs.cjs')).MODULES){
  let source=fs.readFileSync(path.join(root,'src',name),'utf8');
  if(baseline&&name==='individuals.js'){
   const solver=/function contactAnimal\([\s\S]*?\n\}/;
   assert(solver.test(source));source=source.replace(solver,old.match(solver)[0]);
  }
  vm.runInContext(source,c,{filename:name});
 }
 vm.runInContext(`
  const h=JSON.parse(index);
  OceanRockContact.install(h.rockContact);
  obstacles.push(...h.obstacles);
  life.push(...h.life.map(i=>h.nodes[i]));
  decorLife.push(...h.decorLife.map(i=>h.nodes[i]));
  shoal.push(...h.shoal.map(i=>h.nodes[i]));
  allLife=life.concat(decorLife);
  initializeIndividuals({batches:h.batches.map(b=>({...b,instances:b.instanceIDs.map(i=>h.nodes[i])}))});
  const actors=allLife.concat(shoal),hypot=Math.hypot,exp=Math.exp;
  const counts={hypot:0,exp:0};
  Math.hypot=(...a)=>{counts.hypot++;return hypot(...a);};
  Math.exp=x=>{counts.exp++;return exp(x);};
  this.counts=counts;
  this.step=(time,override)=>{
   if(override)updateLifeWithEffects(time,updateLife,()=>{
    for(let i=0;i<actors.length;i+=10)setAnimalContactIntent(actors[i],{speed:.3});
   });
   else updateLife(time);
   return actors.map(f=>{
    const state=animalRockMotion.get(f);
    return [...f.p,f.yaw,f.pitch,f.bank,f.effort,state&&{...state,catalogue:state.catalogue===OceanRockContact.catalogue()}];
   });
  };
  this.stats=()=>OceanRockContact.status();
 `,c);
 return c;
}
const before=world(true),after=world(false);
function compare(time,override=false){
 const step=w=>structuredClone(w.step(time,override));
 assert.deepEqual(step(after),step(before),'pose and contact state at '+time);
}
// Separate ordinary 60 Hz travel from cold placement and rewound rock recovery.
for(let i=0;i<6;i++)compare(i/60);
for(const w of [before,after])w.counts.hypot=w.counts.exp=0;
for(let i=6;i<26;i++)compare(i/60);
console.log('Full-world math calls over 20 steady updates',before.counts,'->',after.counts);
for(const k of ['hypot','exp'])assert(after.counts[k]<before.counts[k]-20*400,'Reduce repeated '+k+' calls');
compare(.44,true);
for(const time of [.45,.45,5,4,4.01])compare(time);
assert.deepEqual(structuredClone(after.stats()),structuredClone(before.stats()));
assert(after.stats().queries>0);
console.log('PASS exact poses and collision history, intent override, repeated time and rewind');
