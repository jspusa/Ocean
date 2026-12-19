/* Real optional loader and uploaded asset checks. A controlled GL boundary
 * records potentially synchronous reads, without inferring hardware timing. */
'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./barramundi-owner-contract.cjs');

async function check(mobile,cap,{cached=true,failAt=0,consumed=false}={}){
 const f=fixture({mobile,quality:2,memory:16}),{gl,renderer:r}=f;
 const {getParameter,texImage2D}=gl,batch=r.batch,decode=f.c.createImageBitmap;
 const extension=r.aniso={MAX_TEXTURE_MAX_ANISOTROPY_EXT:0x84ff,TEXTURE_MAX_ANISOTROPY_EXT:0x84fe};
 const reads=[],writes=[],bindings=f.bindings();
 let capReads=0,sticky=gl.NO_ERROR,otherPolls=0;
 r.glErrorCount=3; // A historical error must not poison a later load.
 if(cached)r.maxAnisotropy=cap;
 gl.getParameter=function(p){
  if(p!==extension.MAX_TEXTURE_MAX_ANISOTROPY_EXT)return getParameter.call(this,p);
  capReads++;return cap;
 };
 gl.texParameterf=(target,name,value)=>{
  assert.equal(target,gl.TEXTURE_2D);assert.equal(name,extension.TEXTURE_MAX_ANISOTROPY_EXT);
  writes.push(value);
 };
 gl.texImage2D=function(...args){
  texImage2D.apply(this,args);
  if(f.uploads.length===failAt)sticky=0x0505; // OUT_OF_MEMORY
 };
 gl.getError=()=>{
  const result=sticky;sticky=gl.NO_ERROR;reads.push(f.uploads.length);return result;
 };
 f.c.createImageBitmap=(...args)=>{
  // A resize between decodes may already have consumed the driver's error.
  if(consumed&&f.uploads.length===failAt){
   otherPolls++;
   assert.equal(f.get('readRendererError(renderer)'),0x0505);
  }
  return decode(...args);
 };
 let readsAtCommit;
 r.batch=function(...args){readsAtCommit=reads.slice();return batch.apply(this,args);};
 const ok=await f.settled(f.begin());
 assert.equal(f.api.status().profile,mobile?512:1024);
 assert.equal(ok,!failAt);assert.equal(f.api.status().ready,!failAt);
 assert.equal(f.api.assetReady(f.get('life[0]')),!failAt);
 if(!failAt){
  assert.deepEqual(readsAtCommit,[3],'One error poll after all uploads and before the batch');
  assert.deepEqual(reads,[3]);
  assert.equal(f.batches.length,1);assert.equal(f.uploads.length,3);
  assert.equal(f.deleted.length,0);assert.equal(r.glErrorCount,3);
 }else{
  assert.equal(f.api.status().errorCode,'texture-upload');
  assert.equal(f.batches.length,0);assert.equal(readsAtCommit,undefined);
  assert.equal(otherPolls,Number(consumed));assert.equal(sticky,gl.NO_ERROR);
  assert.equal(r.glErrorCount,4);
  assert(f.uploads.length>=failAt);assert.equal(f.deleted.length,f.textures.length);
 }
 assert.equal(capReads,cached?0:1,'Reuse the device anisotropy limit across the texture set');
 assert.deepEqual(writes,Array(f.uploads.length).fill(Math.min(4,cap)));
 assert.deepEqual(f.bindings(),bindings);assert(f.bitmaps.every(b=>b.closed));assert.equal(f.timers.size,0);
 f.api.dispose();assert.deepEqual(r.batches,[f.existing]);assert.equal(f.deleted.length,f.textures.length);
}

async function checkPartialFailure(){
 const f=fixture(),{gl,renderer:r}=f;
 const upload=gl.texImage2D,decode=f.c.createImageBitmap;
 let sticky=gl.NO_ERROR;
 gl.texImage2D=function(...args){
  upload.apply(this,args);
  if(f.uploads.length===1)sticky=0x0505;
 };
 gl.getError=()=>{const value=sticky;sticky=gl.NO_ERROR;return value;};
 f.c.createImageBitmap=(...args)=>{
  if(f.uploads.length===1)throw Error('Second bitmap failed to decode');
  return decode(...args);
 };
 assert.equal(await f.settled(f.begin()),false);
 assert.equal(f.deleted.length,1);assert.equal(f.batches.length,0);
 assert.equal(sticky,gl.NO_ERROR);assert.equal(r.glErrorCount,1);
 f.c.createImageBitmap=decode;
 assert.equal(await f.api.retry(),true);assert.equal(f.batches.length,1);
 f.api.dispose();assert.equal(f.deleted.length,4);
}

(async()=>{
 await checkPartialFailure();
 for(const mobile of [false,true]){
  const cap=mobile?2:8;
  await check(mobile,cap);await check(mobile,cap,{cached:false});
  for(const failAt of [1,2,3])await check(mobile,cap,{failAt});
  await check(mobile,cap,{failAt:1,consumed:true});
 }
 console.log('PASS 512 and 1024 texture sets, single pre-commit GL check, cached/fallback anisotropy, rollback on direct and intervening GL errors');
})().catch(error=>{console.error(error);process.exitCode=1;});
