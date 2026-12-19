/* Exercise the actual loader in two published-format builds. The frozen
 * near-fish camera checks GL calls and pixel equality, without timing. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const urls=process.argv.slice(2);
assert.equal(urls.length,2,'Pass the 0.18.57 site URL followed by the candidate URL');
const version=fs.readFileSync(path.resolve(__dirname,'../../VERSION'),'utf8').trim();
async function sample(){
 const r=renderer,g=r.gl,s=r.sceneStream;
 if(!window.__freeze||settings.adaptive||!s)throw Error('Expected a still view and a streamed scene');
 // Finish the unrelated boot frame before starting this isolated comparison.
 await Promise.all([...s.jobs.values()].map(job=>job.promise));
 g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));
 if(g.getError())throw Error('Boot frame WebGL failure');
 const getParameter=g.getParameter,getError=g.getError;
 const reads={anisotropy:0,errors:0};
 g.getParameter=function(key){
  if(r.aniso&&key===r.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)reads.anisotropy++;
  return getParameter.call(this,key);
 };
 g.getError=function(){reads.errors++;return getError.call(this);};
 let ok;
 try{ok=await oceanBarramundi.load(r);}
 finally{g.getParameter=getParameter;g.getError=getError;}
 const f=life.find(f=>f.barramundi);
 const b=r.batches.find(b=>b.instances.includes(f));
 if(!ok||!f.assetReady||b?.material!==18||b.importedMaterial.textures.length!==3)throw Error('Fish not ready '+JSON.stringify(oceanBarramundi.status(r)));
 t=40;updateLife(t);
 const aim=f.p.slice(),p=[aim[0]+Math.sin(f.yaw)*1.25,aim[1]+.12,aim[2]+Math.cos(f.yaw)*1.25];
 await s.ready(p);if(!s.update(p))throw Error('Blocked view');
 await Promise.all([...s.jobs.values()].map(job=>job.promise));
 function capture(){
  r.forceShadow=true;
  if(r.render(p,aim,t)===false||b.visible&&b.drawCount!==1)throw Error('No submitted fish');
  const bytes=new Uint8Array(g.drawingBufferWidth*g.drawingBufferHeight*4);
  g.readPixels(0,0,g.drawingBufferWidth,g.drawingBufferHeight,g.RGBA,g.UNSIGNED_BYTE,bytes);
  if(g.getError()||g.isContextLost())throw Error('WebGL failure');
  return bytes;
 }
 const fish=capture();
 b.visible=false;
 const control=capture();
 let changed=0;
 for(let i=0;i<fish.length;i+=4)if(fish[i]!==control[i]||fish[i+1]!==control[i+1]||fish[i+2]!==control[i+2])changed++;
 const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
 return {reads,hasAniso:!!r.aniso,profile:oceanBarramundi.status(r).profile,quality:r.quality,scale:r.dynamicScale,msaa:r.msaaSamples,
  pixelHash:await hash(fish),controlHash:await hash(control),changed};
}
(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 try{
  for(const mobile of [false,true]){
   const rows=[],errors=[];
   for(const [index,url] of urls.entries()){
    const viewport=mobile?{width:90,height:160}:{width:160,height:90};
    const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
     Object.defineProperty(navigator,'deviceMemory',{value:8});
     localStorage.setItem('return-blue.shilang.v1',JSON.stringify({settings:{quality:2,adaptive:false,reduced:true,third:false,startWithSound:false}}));
    });
    await page.goto(url+(url.includes('?')?'&':'?')+'still');
    await page.waitForFunction(()=>window.__ocean?.ready,null,{timeout:120000});
    const release=await page.evaluate(()=>document.documentElement.dataset.version);
    assert.equal(release,index?version:'0.18.57');
    const {reads,...row}=await page.evaluate(sample);
    console.log(release,JSON.stringify({reads,...row}));
    // Counts include the two retained geometry and instance error checks.
    assert.equal(reads.anisotropy,row.hasAniso&&!index?3:0);
    assert.equal(reads.errors,index?3:5);
    assert.equal(row.profile,mobile?512:1024);assert.equal(row.quality,2);assert.equal(row.scale,1);assert.equal(row.msaa,4);
    assert(row.changed>20,'Hiding the actor must visibly change the image');
    rows.push(row);await ctx.close();
   }
   assert.deepEqual(errors,[]);assert.deepEqual(rows[1],rows[0]);
   console.log('PASS',mobile?'touch':'desktop','visible fish and hidden control, exact RGBA hashes');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
