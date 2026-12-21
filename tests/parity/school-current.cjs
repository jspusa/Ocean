/* Real compiled silver fish, with six deterministic encounter groups.
 * Check the raw path before the separate contact solver can adjust a pose. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const scene=require('../../assets/scene/index.json'),shoal=scene.shoal.map(i=>structuredClone(scene.nodes[i]));
const math=Object.create(Math),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let trig=0;
for(const name of ['sin','cos'])math[name]=x=>{trig++;return Math[name](x);};
const ctx=vm.createContext({shoal,clamp,Math:math,TAU:2*Math.PI,buildReef(){}});
vm.runInContext(fs.readFileSync(require.resolve('../../src/individuals.js'),'utf8'),ctx);
const update=ctx.updateReefSchool;
const homes=[[1,-6.7,-12],[-57,-11,-43],[58,-12,-60],[101,-23,-132],[-14,-28,-183],[321,-19,-36]];
assert.equal(shoal.length,380);
for(const [i,f] of shoal.entries()){
 f.schoolGroup=i<140?0:1+Math.floor((i-140)/48);
 f.schoolHome=homes[f.schoolGroup];f.schoolSpan=[.28,.24,.24,.28,.25,.27][f.schoolGroup];f.encounterEpoch=912333;
}
update(0);trig=0;update(1);
const calls=trig;
const dt=.0001;
let worstPitch=0,count=0;const effort=[];
for(const t of [0,1,2,6,14,17,22,30,65,120,300,500,3000,1]){
 update(t-dt);const prev=shoal.map(f=>f.p.slice());
 update(t+dt);const next=shoal.map(f=>f.p.slice());
 update(t);
 for(const [i,f] of shoal.entries()){
  const [x,y,z]=f.p.map((v,j)=>v-f.schoolHome[j]);
  assert(Math.hypot(x,z)<=16*f.schoolSpan);assert(Math.abs(y)<=1.44*f.schoolSpan);
  const [vx,vy,vz]=next[i].map((v,j)=>(v-prev[i][j])/(2*dt));
  assert(Number.isFinite(f.yaw)&&f.effort>=0&&f.effort<=1);
  effort.push([Math.hypot(vx,vz),f.effort]);
  const expected=clamp(Math.atan2(vy,Math.hypot(vx,vz)),-.24,.24);
  worstPitch=Math.max(worstPitch,Math.abs(expected-f.pitch));count++;
 }
}
console.log({calls,count,worstPitch});
assert(worstPitch<.00001,'Pitch must follow the direction of vertical travel');
assert(calls<=6*12,'Shared wave trigonometry should scale with schools');
effort.sort((a,b)=>a[0]-b[0]);
assert(effort.at(-1)[1]-effort[0][1]>.3,'tail effort should vary with speed');
for(let i=1;i<effort.length;i++)assert(effort[i][1]+1e-7>=effort[i-1][1],'faster fish should not ease effort');

// Three equally spaced slots with identical genes and no static vertical
// offsets. Neighbor differences remove the whole school's vertical drift.
// A pulse at the front must pass over the next pair a half second later.
const probe=shoal[0],slot=(rad,phase=0)=>({...probe,phase,rad,p:[0,0,0],schoolOffset:[0,0,0]});
const gap=.48*.5/(.65*5.3);
const rear=slot(.2),middle=slot(.2+gap),front=slot(.2+gap*2);
shoal.splice(0,shoal.length,rear,middle,front);
let strongest=0;
for(let i=0;i<20;i++){
 update(i);const leading=front.p[1]-middle.p[1];strongest=Math.max(strongest,Math.abs(leading));
 update(i+.5);assert(Math.abs(middle.p[1]-rear.p[1]-leading)<1e-10,'wave lost on its way back');
}
assert(strongest>.003,'pulse is too small to measure');

// The two lateral waves cancel at opposite slots half a wavelength apart.
// Recover the horizontal route center independently from their midpoint.
const radius=Math.PI/(2*.65*5.3),a=slot(radius),b=slot(radius,Math.PI);
shoal.splice(0,shoal.length,a,b);
function midpoint(t){update(t);return [(a.p[0]+b.p[0])/2,(a.p[2]+b.p[2])/2];}
const directions=new Set();
for(let time=0;time<300;time+=7){
 const before=midpoint(time-.05),after=midpoint(time+.05),mid=midpoint(time);
 const cross=(mid[0]-before[0])*(after[1]-mid[1])-(mid[1]-before[1])*(after[0]-mid[0]);
 if(Math.abs(cross)<1e-12)continue;
 directions.add(Math.sign(cross));
 assert.equal(Math.sign(a.bank),Math.sign(cross),'bank against the curve');
 assert.equal(a.bank,b.bank);assert(Math.abs(a.bank)<=.17);
}
assert.equal(directions.size,2);
console.log('PASS front-to-rear wave and coordinated banking in both directions');
