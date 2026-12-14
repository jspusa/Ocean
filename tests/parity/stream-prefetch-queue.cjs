/* Production scheduling with all three download slots held at the loader
 * boundary. Manifest byte totals describe avoided work, not measured traffic. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),read=name=>fs.readFileSync(path.resolve(root,name),'utf8');
const source=process.argv.find(a=>a.startsWith('--source='))?.slice(9)||'src/scene_stream.js';
let now=10000;
const ctx=vm.createContext({URL,location:{href:'https://example.test/Ocean/'},performance:{now:()=>now},AbortController,console});
vm.runInContext(read('src/engine.js')+'\n'+read(source),ctx);
const {Renderer,SceneStream}=vm.runInContext('({Renderer,SceneStream})',ctx);
const entry=[0,-7.3,13.5],trench=[766,-7000,-120];
function afterDrain(promise){
 // All mocked jobs are already finished. A dangling promise alone would let
 // Node exit successfully without ever exercising the remaining scenarios.
 return Promise.race([promise,new Promise((_,reject)=>setImmediate(()=>reject(Error('Unsettled job after scheduler drained'))))]);
}
function fixture(mobile,start=entry){
 const r=Object.assign(Object.create(Renderer.prototype),{mobile,quality:2,batches:[],gl:{UNSIGNED_SHORT:5123}});
 const s=new SceneStream(r,JSON.parse(read('assets/scene/index.json')),'assets/scene/index.json');
 const active=new Map(),loads=[];
 const install=id=>{for(const m of s.chunkMeshes[id]){m.resident=true;m.lastNeeded=now;}};
 for(const id of s.needed(start))install(s.meshes[id].meta.chunk);
 s.load=(id,signal)=>new Promise(resolve=>{
  assert(!signal.aborted);assert(!active.has(id));assert(active.size<3);loads.push(id);
  active.set(id,()=>{assert(!signal.aborted);install(id);active.delete(id);resolve();});
 });
 async function drain(){
  for(let cycles=0;s.jobs.size;cycles++){
   assert(cycles<200&&active.size>0,'Queued jobs must have a live path to completion');
   for(const finish of [...active.values()])finish();
   await new Promise(setImmediate);
  }
  assert.equal(s.queue.length,0);assert.equal(active.size,0);assert.equal(s.active,0);
  assert.equal(s.failures.size,0);assert.equal(s.retryAfter.size,0);
 }
 assert.equal(s.update(start),true);
 if(start===entry){assert.equal(active.size,3);assert(s.queue.length>=3);}
 const pending=[...s.queue];assert(pending.every(job=>job.priority===1));
 return {s,pending,loads,drain,active};
}
async function blockedAscent(mobile){
 // Hold the first three downloads on a 260 m/s current. A late chunk
 // pauses movement, but the remaining path is still useful for preloading.
 const {s,loads,drain,active}=fixture(mobile,trench);
 for(let frame=1;frame<=60;frame++){
  const eye=[766,trench[1]+frame*260/60,-120],queued=[...s.queue];
  now+=1000/60;
  if(s.update(eye))continue;
  assert.equal(s.active,3);assert(s.requiredMissing.size>0);
  for(const id of s.requiredMissing)assert.equal(s.jobs.get(id)?.priority,0);
  // Sample actual future requirements at 100 ms intervals, independently
  // of the scheduler's spacing and its extra preload margin.
  const local=s.needed(eye,128),future=new Set();
  for(let tick=1;tick<=30;tick++)for(const id of s.needed([766,eye[1]+tick*26,-120]))future.add(id);
  const forward=queued.filter(job=>s.chunkMeshes[job.id].every(m=>!local.has(m.id))&&s.chunkMeshes[job.id].some(m=>future.has(m.id)));
  assert(forward.length>0,'Expected queued geometry beyond the local retention band');
  for(const job of forward)assert.equal(s.jobs.get(job.id),job,'Do not drop queued lookahead on a blocked moving frame');
  // Deliver only enough for the blocked view. The first resumed velocity
  // estimate spans the 400 ms stall, so it undershoots the normal lookahead.
  now+=400;
  for(let cycle=0;!s.update(eye,false);cycle++){
   assert(cycle<10&&active.size>0);
   for(const finish of [...active.values()])finish();
   await new Promise(setImmediate);
  }
  const waiting=forward.filter(job=>s.queue.includes(job));
  assert(waiting.length>0);
  assert(s.update([eye[0],eye[1]+260/60,eye[2]]));
  for(const job of waiting)assert.equal(s.jobs.get(job.id),job,'Do not churn queued lookahead on the first resumed frame');
  await drain();
  assert(s.update(eye,false));
  for(const job of forward)assert.equal(loads.filter(id=>id===job.id).length,1);
  console.log('PASS blocked ascent '+(mobile?'touch':'desktop')+' at frame '+frame+', retained '+forward.length+' forward jobs');
  return;
 }
 assert.fail('Expected an incomplete frame on the delayed ascent');
}
(async()=>{
 for(const mobile of [false,true]){
  const {s,pending,loads,drain}=fixture(mobile),initial=loads.slice();
  const distant=s.needed(trench,128);
  assert(pending.every(job=>s.chunkMeshes[job.id].every(m=>!distant.has(m.id))));
  assert.equal(s.update(trench),false,'Missing destination must block an incomplete frame');
  assert.deepEqual(loads,initial,'Keep downloads that have already started');
  const dropped=pending.filter(job=>!s.jobs.has(job.id));
  const sum=key=>dropped.reduce((n,job)=>n+s.index.chunks[job.id][key],0);
  console.log({mobile,queued:pending.length,dropped:dropped.length,compressed:sum('bytes'),decoded:sum('decodedBytes')});
  assert.equal(dropped.length,pending.length,'Do not download obsolete queued prefetches after a cut');
  assert(s.requiredMissing.size>0);
  for(const id of s.requiredMissing)assert.equal(s.jobs.get(id)?.priority,0,'Retain destination work');
  await drain();await afterDrain(Promise.all(dropped.map(j=>j.promise)));
  assert(dropped.every(job=>!loads.includes(job.id)));
  assert(s.update(trench,false));assert(s.update(entry),'Return path must remain playable');
  await drain();
  for(const job of dropped)assert.equal(loads.filter(id=>id===job.id).length,1,'Returning may request an abandoned chunk again');
 }
 const {s,pending,loads,drain}=fixture(false);
 assert(s.update(entry));assert.deepEqual([...s.queue],pending,'Retain useful work in queue order');
 const [promoted,claimed,shared]=pending;
 s.enqueue(promoted.id,0);
 const promise=s.request(claimed.id,1);
 assert.equal(promise,claimed.promise,'An explicit request joins the existing job');
 // Simulate another batch of the same chunk in the retention band but
 // outside the required range. A chunk survives if any of its meshes does.
 const m=s.chunkMeshes[shared.id][0],b=m.batches[0];
 b.instances=[{p:[trench[0]+80,trench[1],trench[2]]}];b.maxDistance=10;
 assert(!s.needed(trench).has(m.id)&&s.needed(trench,128).has(m.id));
 assert(!s.update(trench));
 for(const job of [promoted,claimed,shared])assert.equal(s.jobs.get(job.id),job);
 assert.equal(promoted.priority,0);assert(pending.slice(3).every(job=>!s.jobs.has(job.id)));
 await drain();await afterDrain(promise);
 for(const job of [promoted,claimed,shared])assert.equal(loads.filter(id=>id===job.id).length,1);
 for(const mobile of [false,true])await blockedAscent(mobile);
 console.log('PASS both profiles, foreground and explicit requests, retain range, returns and scheduler cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
