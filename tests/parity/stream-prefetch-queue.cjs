/* Production scheduling with all three download slots held at the loader
 * boundary. Manifest byte totals describe avoided work, not measured traffic. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),read=name=>fs.readFileSync(path.resolve(root,name),'utf8');
const source=process.argv.find(a=>a.startsWith('--source='))?.slice(9)||'src/scene_stream.js';
const ctx=vm.createContext({URL,location:{href:'https://example.test/Ocean/'},performance:{now:()=>10000},AbortController,console});
vm.runInContext(read('src/engine.js')+'\n'+read(source),ctx);
const {Renderer,SceneStream}=vm.runInContext('({Renderer,SceneStream})',ctx);
const entry=[0,-7.3,13.5],trench=[766,-7000,-120];
function fixture(mobile){
 const r=Object.assign(Object.create(Renderer.prototype),{mobile,quality:2,batches:[],gl:{UNSIGNED_SHORT:5123}});
 const s=new SceneStream(r,JSON.parse(read('assets/scene/index.json')),'assets/scene/index.json');
 const active=new Map(),loads=[];
 const install=id=>{for(const m of s.chunkMeshes[id]){m.resident=true;m.lastNeeded=10000;}};
 for(const id of s.needed(entry))install(s.meshes[id].meta.chunk);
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
 assert.equal(s.update(entry),true);
 assert.equal(active.size,3);assert(s.queue.length>=3);
 const pending=[...s.queue];assert(pending.every(job=>job.priority===1));
 return {s,pending,loads,drain};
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
  await drain();await Promise.all(dropped.map(j=>j.promise));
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
 await drain();await promise;
 for(const job of [promoted,claimed,shared])assert.equal(loads.filter(id=>id===job.id).length,1);
 console.log('PASS both profiles, foreground and explicit requests, retain range, returns and scheduler cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
