/* Compare the shipped 0.18.56 full-grid render method and the new one in
 * one WebGL context. Same VAOs, actor poses, camera, waves and time. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const cp=require('node:child_process'),assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'../..'),opt=(name,d)=>process.argv.find(s=>s.startsWith('--'+name+'='))?.slice(name.length+3)||d;
const ref='93d4acc840d05a418fd9ed7d1d20661e4207a7c5',url=process.argv.find(s=>/^https?:/.test(s))||'http://127.0.0.1:8765/';
const original=opt('baseline')?fs.readFileSync(opt('baseline'),'utf8'):cp.execFileSync('git',['show',ref+':src/engine.js'],{cwd:root,encoding:'utf8'});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.equal(sha(original),'939deefb4d4f238f6ccb42c93484f294e5ff2dc827cc59f55fb2104a3d5ad10b');
const baseline=vm.runInNewContext(original+'\nRenderer.prototype.render.toString()');
const out=path.resolve(opt('out',root+'/qa/parity/water-visible-browser.json')),version=opt('expected-version',fs.readFileSync(root+'/VERSION','utf8').trim());
const report={status:'running',url,version,ref,engine:sha(fs.readFileSync(root+'/src/engine.js')),rows:[],errors:[]};
const save=()=>{fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');};
const views=[
 ['entry',[0,-7.3,13.5],-.04,-.13,8],
 ['reef',[-12.8,-6.3,8],.03,-.055,8.5],
 ['down',[0,-8,6],.3,-1.2,9],
 ['window',[0,-8,6],.3,1.2,9.5],
 ['grazing',[0,-.18,6],1.1,.006,10],
 ['air',[0,2,6],2.1,-.55,10.5],
 ['zoom',[390,-32,-184],-.42,1.35,11,22],
 ['relative',[767.999,-500.001,-128.001],.788,1.4,11.5],
 ['trench',[766,-7000,-120],0,0,12],
 ['return',[0,-7.3,13.5],-.04,-.13,8]
];
async function compare({baseline,view,index}){
 const r=renderer,g=r.gl,s=r.sceneStream,[id,p,yaw,pitch,time,zoom]=view;
 const check=(ok,msg)=>{if(!ok)throw Error(id+' '+msg);};
 check(window.__freeze&&!settings.adaptive&&r.quality===2&&r.dynamicScale===1&&s,'streamed fixed quality');
 const oldRender=eval('({'+baseline+'}).render'),aim=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)].map((v,i)=>p[i]+v);
 t=time;updateLife(t);r.photoFov=zoom;
 await s.ready(p);
 // Settle the regional arrivals before comparing the two render methods.
 // A cold return can retire old casters while a slow readback is in flight.
 check(s.update(p),'region preparation');
 await Promise.all([...s.jobs.values()].map(job=>job.promise));
 const water=r.waterVAO,draw=g.drawArrays,arr=[];
 const capture=fn=>{
  const count=arr.length;
  r.forceShadow=true;
  check(fn.call(r,p,aim,t)!==false,'blocked view');
  const bytes=new Uint8Array(g.drawingBufferWidth*g.drawingBufferHeight*4);
  g.readPixels(0,0,g.drawingBufferWidth,g.drawingBufferHeight,g.RGBA,g.UNSIGNED_BYTE,bytes);
  check(g.getError()===0&&!g.isContextLost(),'WebGL failure');
  const draws=arr.slice(count);
  check(draws.length<=1,'multiple water draws');
  return {bytes,vertices:r.submittedVertices,triangles:r.submittedTriangles,draws:r.drawCalls,shadows:r.shadowDraws,water:draws[0]||[0,0]};
 };
 let before,after,negative;
 try{
  let vao;
  const bind=g.bindVertexArray;
  g.bindVertexArray=function(value){vao=value;return bind.call(this,value);};
  g.drawArrays=function(mode,first,count){if(vao===water)arr.push([first,count]);return draw.call(this,mode,first,count);};
  try{
   if(index%2){after=capture(r.render);before=capture(oldRender);}
   else{before=capture(oldRender);after=capture(r.render);}
   if(id==='window'){
    // Negative control. Omitting a visible surface must change this image.
    const full=r.waterCount;
    try{r.waterCount=0;negative=capture(oldRender);}finally{r.waterCount=full;}
   }
  }finally{g.bindVertexArray=bind;}
 }finally{g.drawArrays=draw;}
 const [first,n]=after.water,total=before.water[1],saved=total-n;
 check(before.water[0]===0&&total===(r.sunless?0:r.waterCount),'baseline range');
 check(saved>=0&&first>=0&&first+n<=total&&before.vertices-after.vertices===saved&&before.triangles-after.triangles===saved/3,'work mismatch');
 check(before.shadows===after.shadows,'unequal shadow passes');
 check(before.draws-after.draws===(total&&!n?1:0),'unexpected draw count '+before.draws+' -> '+after.draws);
 check(before.bytes.every((b,i)=>b===after.bytes[i]),'RGBA mismatch');
 check(!negative||negative.bytes.some((b,i)=>b!==before.bytes[i]),'water negative control');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',after.bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 return {id,mobile:r.mobile,quality:r.quality,scale:r.dynamicScale,msaa:r.msaaSamples,size:[r.canvas.width,r.canvas.height],first,total,n,saved,rgba:hash,negativeControl:!!negative};
}
(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 try{
  for(const mobile of [false,true]){
   const viewport=mobile?{width:72,height:128}:{width:128,height:72};
   const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
   const page=await context.newPage(),sources=[];
   page.on('pageerror',e=>report.errors.push(e.message));
   page.on('response',r=>{if(new URL(r.url()).pathname.endsWith('/src/engine.js'))sources.push(r.body().then(sha));});
   await page.addInitScript(()=>localStorage.setItem('return-blue.shilang.v1',JSON.stringify({settings:{quality:2,adaptive:false,third:false,reduced:true,startWithSound:false}})));
   await page.goto(url+(url.includes('?')?'&':'?')+'still');await page.waitForFunction(()=>window.__ocean?.ready,null,{timeout:180000});
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.version),version);
   assert.deepEqual(await Promise.all(sources),[report.engine]);
   for(const [index,view]of views.entries()){
    const row=await page.evaluate(compare,{baseline,view,index});
    assert.equal(row.mobile,mobile);assert.equal(row.msaa,4);assert.equal(row.quality,2);assert.equal(row.scale,1);
    if(row.id==='down')assert.equal(row.n,0);
    if(row.id==='entry')assert(row.n>0&&row.saved>0);
    report.rows.push(row);save();console.log('PASS',mobile?'touch':'desktop',row.id,row.total,'->',row.n,'exact RGBA');
   }
   await context.close();
  }
  assert.deepEqual(report.errors,[]);report.status='passed';
 }catch(e){report.failure=e.stack;report.status='failed';throw e;}
 finally{await browser.close();save();}
})().catch(e=>{console.error(e);process.exitCode=1;});
