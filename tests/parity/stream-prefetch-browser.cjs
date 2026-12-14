/* Serve v0.18.55 and this checkout on two local HTTP ports. Hold the first
 * three speculative jobs at the loader entrance, before fetch starts. A cut
 * now has a reproducible pending queue. Release those three jobs and count
 * actual chunk requests and HTTP Content-Length values. No timing inference. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const option=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)||fallback;
const root=path.resolve(__dirname,'../..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const urls={before:option('before','http://127.0.0.1:8766/'),after:option('after','http://127.0.0.1:8765/')};
const sources={before:'aba4894d7349e5a2b3c1e408cb3fb5b00be25921b5b842088746be7c5b70bcb5',after:hash(fs.readFileSync(path.join(root,'src/scene_stream.js')))};
const out=path.resolve(option('out',path.join(root,'qa/parity/stream-prefetch-browser.json')));
const rows=[],errors=[];
async function run(context,label,touch){
 const page=await context.newPage(),requests=[],responses=[],reads=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>errors.push([r.url(),r.failure()]));
 page.on('request',request=>{
  const file=new URL(request.url()).pathname.split('/').pop();
  if(file.endsWith('.bin.gz'))requests.push(file);
  if(file==='reef.mesh.gz')errors.push('Unexpected full archive');
 });
 page.on('response',response=>{
  const url=new URL(response.url());
  if(url.pathname.endsWith('/src/scene_stream.js'))reads.push(response.body().then(hash));
  if(url.pathname.endsWith('.bin.gz'))responses.push({file:url.pathname.split('/').pop(),status:response.status(),bytes:Number(response.headers()['content-length'])});
 });
 await page.addInitScript(()=>{
  localStorage.setItem('return-blue.shilang.v1',JSON.stringify({settings:{quality:2,adaptive:false,startWithSound:false,third:false,reduced:true}}));
  document.addEventListener('load',e=>{
   if(!e.target.src?.includes('/src/scene_stream.js'))return;
   const load=SceneStream.prototype.load,hold=[];
   window.networkGate={hold,load};
   SceneStream.prototype.load=function(...args){
    if(this.jobs.get(args[0])?.priority!==1)return load.apply(this,args);
    return new Promise((resolve,reject)=>hold.push({id:args[0],resume:()=>load.apply(this,args).then(resolve,reject)}));
   };
  },true);
 });
 await page.goto(urls[label]+(urls[label].includes('?')?'&':'?')+'still');
 await page.waitForFunction(()=>window.__ocean?.ready,null,{timeout:180000});
 const proof=await page.evaluate(async()=>{
  const s=renderer.sceneStream,g=renderer.gl;
  g.finish(); // Settle the initial draw outside the controlled transfer.
  const {hold,load}=networkGate;
  SceneStream.prototype.load=load;
  const zone=[766,-7000,-120],origin=eye.slice(),old=s.queue.map(j=>j.id),active=hold.map(h=>h.id);
  const blocked=!s.update(zone),queued=s.queue.map(j=>j.id);
  const wait=Promise.all([...s.jobs.values()].map(j=>j.promise));
  hold.forEach(h=>h.resume());await wait;await new Promise(requestAnimationFrame);
  const ok=s.update(zone,false);
  const chunks=ids=>ids.map(id=>({id,url:s.index.chunks[id].url,bytes:s.index.chunks[id].bytes}));
  return {version:document.documentElement.dataset.version,origin,active:chunks(active),old:chunks(old),queued,blocked,ok,
   errors:[...s.failures],jobs:s.jobs.size,mobile:renderer.mobile,scale:renderer.dynamicScale,quality:renderer.quality,gl:g.getError(),lost:g.isContextLost()};
 });
 assert.deepEqual(await Promise.all(reads),[sources[label]]);
 assert(proof.blocked&&proof.ok&&!proof.lost&&proof.jobs===0&&proof.old.length>0&&proof.gl===0);
 assert.equal(proof.mobile,touch);assert.equal(proof.scale,1);assert.equal(proof.quality,2);
 assert.deepEqual(proof.errors,[]);assert.deepEqual(errors,[]);assert.equal(proof.active.length,3);
 function verifyTransfers(chunks,expected){
  let bytes=0;
  for(const {url,bytes:size} of chunks){
   assert.equal(requests.filter(v=>v===url).length,expected,url);
   const received=responses.filter(v=>v.file===url);assert.equal(received.length,expected);
   for(const r of received){assert.equal(r.status,200);assert.equal(r.bytes,size);bytes+=r.bytes;}
  }
  return bytes;
 }
 verifyTransfers(proof.active,1);
 const bytes=verifyTransfers(proof.old,label==='before'?1:0);
 if(label==='after')for(const key of ['origin','active','old'])assert.deepEqual(proof[key],rows.at(-1)[key],key);
 rows.push({touch,label,source:sources[label],bytes,...proof});
 console.log('PASS',label,touch?'touch':'desktop',proof.old.length,'queued jobs,',bytes,'compressed bytes fetched for them');
}
(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 try{
  for(const touch of [false,true])for(const label of ['before','after']){
   const context=await browser.newContext({viewport:{width:96,height:72},deviceScaleFactor:1,isMobile:touch,hasTouch:touch});
   try{await run(context,label,touch);}finally{await context.close();}
  }
  assert.deepEqual(errors,[]);
 }finally{
  await browser.close();
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({urls,rows,errors},null,2)+'\n');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
