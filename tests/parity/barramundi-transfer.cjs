/* Exercise the optional loader at the network and bitmap boundaries. The
 * owner fixture uses the shipped assets, SHA checks and a controlled clock. */
'use strict';
const assert=require('node:assert/strict');
const {fixture,flush}=require('./barramundi-owner-contract.cjs');

function holdMaps(mobile){
 const f=fixture({mobile,quality:2,memory:16}),fetch=f.c.fetch,decode=f.c.createImageBitmap;
 const waiting=[],sizes=[];
 f.c.fetch=async(url,options)=>{
  const response=await fetch(url,options);
  if(url===f.assets.geometry)return response;
  return new Promise(resolve=>waiting.push({url,signal:options.signal,release:()=>resolve(response),fail:()=>resolve({ok:false})}));
 };
 f.c.createImageBitmap=(blob,options)=>{
  assert(f.bitmaps.every(b=>b.closed),'Only one decoded bitmap may be held at a time');
  sizes.push(blob.size);
  return decode(blob,options);
 };
 return {f,waiting,sizes};
}

async function run(){
 // Fixed latency per request, regardless of concurrency. This demonstrates
 // the deadline effect for a latency-bound link, not a device speed estimate.
 {
  const f=fixture(),fetch=f.c.fetch;
  f.c.fetch=async(url,options)=>{
   const response=await fetch(url,options);
   const delay=url===f.assets.geometry?1000:4000;
   return new Promise(resolve=>f.c.setTimeout(()=>resolve(response),delay));
  };
  const op=f.begin();
  await f.advance(4999);assert.equal(op.state.state,'pending');
  await f.advance(1);const atFiveSeconds=f.api.status();
  await f.advance(7000);
  assert.equal(await f.settled(op),true,'The 12 s owner deadline expired under simulated latency');
  assert(atFiveSeconds.ready);assert.equal(f.uploads.length,3);
  assert.equal(f.timers.size,0);f.api.dispose();
 }
 for(const mobile of [true,false]){
  const {f,waiting,sizes}=holdMaps(mobile),op=f.begin(),profile=mobile?512:1024;
  await flush();
  assert.equal(waiting.length,3,'All three selected maps must start before the first response');
  assert.deepEqual(waiting.map(w=>w.url),['baseColor','orm','normal'].map(name=>f.assets[name+profile]));
  assert.equal(f.requests.length,4);assert.equal(f.api.load(f.renderer),op.promise);
  // Simulated delays within the original 12 s deadline. Normal arrives first.
  await f.advance(4000);waiting[2].release();await flush();assert.equal(sizes.length,0);
  await f.advance(1000);waiting[0].release();await flush();
  assert.equal(f.uploads.length,1,'Decode the base while ORM is still transferring');
  assert.equal(f.batches.length,0);assert(!f.api.status().ready);
  await f.advance(1000);waiting[1].release();
  assert.equal(await f.settled(op),true);
  assert.deepEqual(sizes,mobile?[337265,250166,245310]:[1234001,925661,863789]);
  assert.deepEqual(f.uploads.map(u=>u.format),[f.gl.SRGB8_ALPHA8,f.gl.RGBA8,f.gl.RGBA8]);
  assert.equal(f.batches.length,1);assert.equal(f.timers.size,0);
  f.api.dispose();assert.equal(f.deleted.length,3);
 }
 // A later failure must reach the owner even if an earlier request stalls.
 {
  const {f,waiting}=holdMaps(true),old=f.begin();await flush();
  waiting[0].release();await flush();assert.equal(f.uploads.length,1);
  waiting[2].fail();assert.equal(await f.settled(old),false);
  assert.equal(f.api.status().errorCode,'asset-http');assert(waiting[1].signal.aborted);
  assert.equal(f.deleted.length,1);assert.equal(f.batches.length,0);assert.equal(f.timers.size,0);
  const retry=f.api.retry();await flush();
  for(const job of waiting.slice(3))job.release();
  await flush();assert.equal(f.api.status().ready,true);assert.equal(await retry,true);
  waiting[1].release();await flush();
  assert.equal(f.uploads.length,4);assert.equal(f.batches.length,1);assert.equal(f.get('life.length'),1);
 }
 // An aborted decode that later resolves must close once without uploading.
 {
  const {f,waiting}=holdMaps(false);f.changeMode('pending-bitmap');const op=f.begin();await flush();
  waiting[0].release();await flush();assert.equal(f.deferred.length,1);
  waiting[1].fail();assert.equal(await f.settled(op),false);
  assert.equal(f.api.status().errorCode,'asset-http');assert(waiting[2].signal.aborted);
  f.deferred[0].resolve(f.bitmaps[0]);waiting[2].release();await flush();
  assert.equal(f.bitmaps.length,1);assert(f.bitmaps[0].closed);assert.equal(f.uploads.length,0);
 }
 {
  const {f,waiting}=holdMaps(true),op=f.begin();await flush();
  await f.advance(11999);assert.equal(op.state.state,'pending');
  await f.advance(1);assert.equal(await f.settled(op),false);
  assert.equal(f.api.status().errorCode,'timeout');assert(waiting.every(w=>w.signal.aborted));
  for(const job of waiting)job.release();
  await flush();assert.equal(f.uploads.length,0);assert.equal(f.batches.length,0);
 }
 console.log('PASS both profiles overlap transfers, preserve decode order, abort peers and clean up on failure, timeout and retry');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
