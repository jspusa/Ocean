/* Compare the live body-contact owner to 0.18.56 on the same archived rocks.
 * Count rock queries, including all interpolation work. No frame timing.
 * Shallow checkouts can pass --baseline=path/to/0.18.56/player_contact.js. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),ref='93d4acc840d05a418fd9ed7d1d20661e4207a7c5';
const option=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
const baseline=option('baseline')?fs.readFileSync(option('baseline'),'utf8'):cp.execFileSync('git',['show',ref+':src/player_contact.js'],{cwd:root,encoding:'utf8'});
assert.equal(crypto.createHash('sha256').update(baseline).digest('hex'),'ad15ceae6354910fbd26322f0f2c986350862582bd7efc073b7b6077887425c1');
const current=fs.readFileSync(option('source')||path.join(root,'src/player_contact.js'),'utf8');
const context=vm.createContext({});
const evaluate=(script,filename)=>vm.runInContext(script,context,{filename});
for(const file of require(root+'/scene_inputs.cjs').MODULES)evaluate(fs.readFileSync(path.join(root,'src',file),'utf8'),file);
const rock=evaluate('OceanRockContact');
rock.install(JSON.parse(fs.readFileSync(path.join(root,'assets/scene/index.json'),'utf8')).rockContact);
const owner=source=>evaluate('(()=>{'+source+'\nreturn OceanDiverContact;})()','player_contact.js');
const before=owner(baseline),after=owner(current);
const pose=(p,yaw=0,pitch=0)=>({p,yaw,pitch,scale:.85});
function run(body,start,steps){
 body.reset();
 let prev=body.move(start);
 assert(prev,'fixture must initialize a body');
 const frames=[];
 rock.resetQueryStats();
 for(const request of steps){
  const accepted=body.move(request,1/60);
  const between=prev.p.map((v,k)=>(v+accepted.p[k])*.5);
  frames.push({accepted,rendered:body.renderPose(between),stored:body.snapshot()});
  prev=accepted;
 }
 return {frames,stats:rock.status()};
}
function compare(label,start,steps){
 const old=run(before,start,steps),next=run(after,start,steps);
 assert.deepEqual(next.frames,old.frames,label+' accepted, interpolated and retained poses');
 assert.equal(next.stats.builds,old.stats.builds,label+' must not rebuild rocks');
 console.log('PASS',label,steps.length,'steps, rock queries',old.stats.queries,'->',next.stats.queries);
 return {old,next};
}
const initial=pose([40,-5,40]);
const swim=Array.from({length:120},(_,i)=>pose([40,-5,40-(i+1)*2.35/60]));
const straight=compare('steady translation',initial,swim);
assert.deepEqual(structuredClone(straight.next.frames.at(-1).accepted),swim.at(-1));
const still=compare('stationary and sub-margin steps',initial,[initial,pose([40.001,-5,40]),pose([40.002,-5,40]),initial]);
assert.equal(still.next.stats.queries,0);
const turns=compare('rotation and combined motion',initial,swim.slice(0,36).map((q,i)=>pose(i<12?initial.p:q.p,.3+i*.1,.12*Math.sin(i*.2))));
assert.deepEqual(turns.next.stats,turns.old.stats);
assert(turns.next.stats.queries>0);
compare('signed zero angles',pose(initial.p,-0,-0),[pose(swim[0].p,-0,-0),swim[1]]);
// Approach an actual archived rock, then keep requesting blocked positions.
const edge=[-9.26135443333204,-10.314916159002705,1.3035874453487086],n=[.53459202150954,.8440941594690159,-.041429705389237924];
const approach=d=>pose(edge.map((v,i)=>v+d*n[i]),Math.atan2(-n[0],n[2]),Math.asin(-n[1]));
const requests=[approach(-2.7),approach(-2.7),approach(-2.7),approach(2.8)];
const contact=compare('swept collision, repeated push and retreat',approach(2.8),requests);
assert(contact.next.stats.triangles>0);
assert(Math.hypot(...contact.next.frames[0].accepted.p.map((v,k)=>v-requests[0].p[k]))>1,'a real sweep must stop the diver');
// Every step exceeds the 3.5 cm certificate and is clear in this fixture.
// Only the redundant zero-arc sweep and second overlap test can be removed.
assert.equal(straight.old.stats.queries-straight.next.stats.queries,swim.length*before.profile.length*2,'skip exactly two duplicate rock queries per volume');
console.log('PASS no redundant body turn on straight swims');
