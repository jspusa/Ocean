/* Real regional upload, renderer, and shadow map. Serial GPU correctness check.
 * Drive one reproducible prefetch by retiring a settled preload-only mesh.
 * No production hooks, timing inference, simulated frame clock or camera cuts
 * during the three measured draws. The touch profile is desktop emulation. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'../..'),option=(key,fallback)=>process.argv.find(x=>x.startsWith('--'+key+'='))?.slice(key.length+3)||fallback;
const url=process.argv.find(x=>/^https?:/.test(x))||'http://127.0.0.1:8765/';
const out=path.resolve(root,option('out','qa/parity/stream-shadow-browser.json')),expectedVersion=option('expected-version',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim());
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const sources=['engine.js','scene_stream.js','rock_contact.js'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(root,'src',file)))}));
const report={status:'running',url,expectedVersion,sources,testSHA256:hash(fs.readFileSync(__filename)),profiles:[],errors:[],
 method:'Retire one static caster outside both required ranges. Let the real priority-1 preload restore it. Compare the next cached reef render against a forced refresh (v55 behaviour), then change the lighting key without forcing. Compare every final RGBA byte and every highp sampled normalized shadow-depth Float32 bit, not raw D24 storage. Count actual instanced submissions to both shadow targets. No FPS or hardware performance claim.'};
const save=()=>{fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');};

async function verify(){
 const r=renderer,g=r.gl,s=r.sceneStream;
 function check(ok,why){if(!ok)throw Error(why);}
 check(s&&r.sceneLoad.streamed&&r.sceneLoad.compiled,'Expected an actual streamed scene');
 const bootRequired=s.needed(eye),requestedEye=[-12.8,-6.3,8];
 check(window.__freeze&&!settings.adaptive&&r.quality===2&&r.dynamicScale===1,'Expected frozen high quality');
 t=8;active=true;settings.third=false;settings.lighting='day';settings.lamp=false;
 player.p=requestedEye.slice();player.yaw=.03;player.pitch=-.055;
 OceanDiverContact.reset();cameraCut=true;updateLife(t);updateCamera();applyVisualSettings();
 check(V.dist(eye,requestedEye)<1,'Camera did not reach the reef fixture');
 await s.ready(eye);
 async function settle(){
  const deadline=performance.now()+120000;
  do{
   if(performance.now()>deadline)throw Error('Preload did not settle');
   const ready=s.update(eye);
   if(ready&&!s.jobs.size)return;
   await Promise.all([...s.jobs.values()].map(j=>j.promise));
   await new Promise(requestAnimationFrame);
  }while(true);
 }
 await settle();
 // Allow the normal 5 s eviction age and 500 ms trim cadence to retire
 // boot-only chunks before collecting a fixed-residency comparison.
 await new Promise(resolve=>setTimeout(resolve,5500));await settle();
 const ranges=s.neededRanges(eye),m=s.meshes.find(m=>m.resident&&!m.pinned&&!bootRequired.has(m.id)&&
  ranges.preload.has(m.id)&&!ranges.required.has(m.id)&&s.chunkMeshes[m.meta.chunk].length===1&&
  m.batches.some(b=>b.visible&&b.shadow&&!b.dynamic&&b.kind!==3));
 check(m,'No single-chunk static caster outside the required ranges');
 const chunk=m.meta.chunk,old=m.batches[0].vao,shadow=r.shadowTexture,size=r.shadowSize;
 const draw=()=>{
  const frame=r.frame;
  check(r.render(eye,target,t)!==false&&r.frame===frame+1,'Incomplete frame');
  check(!s.jobs.size&&!s.requiredMissing.size&&r.shadowTexture===shadow&&r.shadowSize===size,'Unstable shadow target or residency');
  check(!r.sunless&&!r.forceShadow&&!r._shadowMapDirty&&r.quality===2&&r.dynamicScale===1,'Unexpected lighting or quality state');
 };
 r.forceShadow=true;draw();
 check(g.getError()===0&&g.isVertexArray(old),'Warm frame or original mesh invalid');
 s.release(m);
 const forcedOnRelease=!!r.forceShadow;
 check(!m.resident&&!m.batches[0].vao&&!g.isVertexArray(old),'Selected mesh was not actually retired');
 check(s.update(eye),'A speculative mesh must not block the current view');
 const job=s.jobs.get(chunk);
 check(job&&job.priority===1&&!job.startup&&s.jobs.size===1,'Expected one real background chunk job');
 await job.promise;await new Promise(requestAnimationFrame);
 const forcedOnArrival=!!r.forceShadow;
 check(!s.jobs.size&&m.resident&&m.batches.every(b=>b.vao!==old&&g.isVertexArray(b.vao))&&!s.needed(eye).has(m.id),'Speculative mesh did not reload cleanly');
 check(g.getError()===0,'Upload GL error');
 const residency=()=>s.meshes.filter(m=>m.resident).map(m=>m.id).join(','),resident=residency();
 const debug=g.getExtension('WEBGL_debug_renderer_info'),high=g.getShaderPrecisionFormat(g.FRAGMENT_SHADER,g.HIGH_FLOAT);
 const info={version:document.documentElement.dataset.version,renderer:debug?g.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
  mobile:r.mobile,quality:r.quality,scale:r.dynamicScale,msaa:r.msaaSamples,resolution:[r.canvas.width,r.canvas.height],eye:eye.slice(),target:target.slice(),
  shadowSize:size,fragmentPrecision:high.precision,chunk,url:s.index.chunks[chunk].url,mesh:m.id,priority:job.priority,forcedOnRelease,forcedOnArrival};
 const caps=[g.BLEND,g.DEPTH_TEST,g.CULL_FACE,g.SCISSOR_TEST,g.DITHER,g.SAMPLE_ALPHA_TO_COVERAGE,g.RASTERIZER_DISCARD];
 const snapshot=()=>{
  const active=g.getParameter(g.ACTIVE_TEXTURE);g.activeTexture(g.TEXTURE15);
  const texture=g.getParameter(g.TEXTURE_BINDING_2D),sampler=g.getParameter(g.SAMPLER_BINDING);g.activeTexture(active);
  return {active,texture,sampler,read:g.getParameter(g.READ_FRAMEBUFFER_BINDING),draw:g.getParameter(g.DRAW_FRAMEBUFFER_BINDING),
   vao:g.getParameter(g.VERTEX_ARRAY_BINDING),program:g.getParameter(g.CURRENT_PROGRAM),viewport:[...g.getParameter(g.VIEWPORT)],
   mask:[...g.getParameter(g.COLOR_WRITEMASK)],enabled:caps.map(c=>g.isEnabled(c))};
 };
 function restore(before){
  g.bindFramebuffer(g.READ_FRAMEBUFFER,before.read);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,before.draw);
  g.bindVertexArray(before.vao);g.useProgram(before.program);g.viewport(...before.viewport);g.colorMask(...before.mask);
  caps.forEach((c,i)=>before.enabled[i]?g.enable(c):g.disable(c));
  g.activeTexture(g.TEXTURE15);g.bindTexture(g.TEXTURE_2D,before.texture);g.bindSampler(15,before.sampler);g.activeTexture(before.active);
  const after=snapshot();
  check(Object.keys(before).every(k=>Array.isArray(before[k])?before[k].every((v,i)=>v===after[k][i]):before[k]===after[k]),'Depth pack changed GL state');
 }
 const vs=`#version 300 es
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
 const fs=`#version 300 es
 precision highp float;precision highp int;
 uniform highp sampler2D uDepth;
 layout(location=0) out uvec4 frag;
 void main(){uint b=floatBitsToUint(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r);frag=uvec4(b&255u,(b>>8)&255u,(b>>16)&255u,b>>24);}`;
 const program=r.makeProgram(vs,fs).p,vao=g.createVertexArray(),fbo=g.createFramebuffer(),color=g.createTexture();
 function depth(){
  const before=snapshot(),bytes=new Uint8Array(size*size*4);
  try{
   g.bindFramebuffer(g.FRAMEBUFFER,r.shadowFBO);
   check(g.getFramebufferAttachmentParameter(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME)===shadow,'Wrong shadow depth attachment');
   g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.viewport(0,0,size,size);caps.forEach(c=>g.disable(c));g.colorMask(true,true,true,true);
   g.useProgram(program);g.bindVertexArray(vao);g.activeTexture(g.TEXTURE15);g.bindSampler(15,null);g.bindTexture(g.TEXTURE_2D,shadow);
   g.uniform1i(g.getUniformLocation(program,'uDepth'),15);g.drawArrays(g.TRIANGLES,0,3);
   g.readPixels(0,0,size,size,g.RGBA_INTEGER,g.UNSIGNED_BYTE,bytes);
  }finally{restore(before);}
  return bytes;
 }
 function capture(mode){
  const prior=r.staticShadowUpdates,stats={mode,key:null,staticDraws:0,staticTriangles:0,dynamicDraws:0,dynamicTriangles:0};
  let current=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING);
  const bind=g.bindFramebuffer,submit=g.drawElementsInstanced;
  const ownBind=Object.hasOwn(g,'bindFramebuffer'),ownSubmit=Object.hasOwn(g,'drawElementsInstanced');
  try{
   g.bindFramebuffer=function(type,target){if(type===g.DRAW_FRAMEBUFFER||type===g.FRAMEBUFFER)current=target;return bind.call(this,type,target);};
   g.drawElementsInstanced=function(primitive,count,type,offset,instances){
    if(current===r.shadowFBO){stats.staticDraws++;stats.staticTriangles+=count*instances/3;}
    if(current===r.dynamicShadowFBO){stats.dynamicDraws++;stats.dynamicTriangles+=count*instances/3;}
    return submit.call(this,primitive,count,type,offset,instances);
   };
   draw();
  }finally{
   if(ownBind)g.bindFramebuffer=bind;else delete g.bindFramebuffer;
   if(ownSubmit)g.drawElementsInstanced=submit;else delete g.drawElementsInstanced;
  }
  check(g.bindFramebuffer===bind&&g.drawElementsInstanced===submit&&resident===residency(),'Recording hooks or residency changed');
  check(stats.staticDraws+stats.dynamicDraws===r.shadowDraws&&g.getParameter(g.READ_FRAMEBUFFER_BINDING)===null,'Missing shadow submissions or final canvas');
  const rgba=new Uint8Array(g.drawingBufferWidth*g.drawingBufferHeight*4);
  g.readPixels(0,0,g.drawingBufferWidth,g.drawingBufferHeight,g.RGBA,g.UNSIGNED_BYTE,rgba);
  const bits=depth(),dv=new DataView(bits.buffer);
  let min=1,max=0;
  for(let i=0;i<bits.length;i+=4){const d=dv.getFloat32(i,true);min=Math.min(min,d);max=Math.max(max,d);}
  check(min>=0&&max<=1&&min<max,'Shadow map must contain real geometry');
  check(rgba.some((v,i)=>i%4!==3&&v>20),'Blank frame');
  Object.assign(stats,{key:r._shadowKey,updates:r.staticShadowUpdates-prior,draws:r.drawCalls,triangles:r.submittedTriangles,
   vertices:r.submittedVertices,depthMin:min,depthMax:max,gl:g.getError(),lost:g.isContextLost()});
  check(!stats.gl&&!stats.lost,'Frame GL error or context loss');
  return {stats,rgba,bits};
 }
 const samples=[];
 try{
  check(g.getAttachedShaders(program).some(shader=>g.getShaderSource(shader)===fs),'Linked highp depth sampler missing');
  const before=snapshot();
  try{
   g.activeTexture(g.TEXTURE15);g.bindTexture(g.TEXTURE_2D,color);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8UI,size,size);
   g.bindFramebuffer(g.FRAMEBUFFER,fbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,color,0);
   check(g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE,'Incomplete depth readback framebuffer');
  }finally{restore(before);}
  samples.push(capture('after-preload'));
  r.forceShadow=true;samples.push(capture('forced-refresh'));
  r.lighting='late';samples.push(capture('lighting-change'));
 }finally{
  r.lighting='day';r.forceShadow=true;
  g.deleteFramebuffer(fbo);g.deleteTexture(color);g.deleteVertexArray(vao);g.deleteProgram(program);
 }
 info.cleanup={gl:g.getError(),lost:g.isContextLost(),deleted:!g.isFramebuffer(fbo)&&!g.isTexture(color)&&!g.isVertexArray(vao)&&!g.isProgram(program)};
 const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 info.frames=[];
 for(const {stats,rgba,bits} of samples){
  info.frames.push({...stats,rgbaSHA256:await digest(rgba),shadowSHA256:await digest(bits),
   equalRGBA:same(rgba,samples[1].rgba),equalShadow:same(bits,samples[1].bits)});
 }
 return info;
}
(async()=>{
 let browser;
 try{
  browser=await chromium.launch(require('./browser-launch.cjs')());
  for(const touch of [false,true]){
   const viewport=touch?{width:72,height:96}:{width:96,height:72};
   const context=await browser.newContext({viewport,isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
   try{
    const page=await context.newPage(),reads=[];
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('response',response=>{
     const file=sources.find(s=>new URL(response.url()).pathname.endsWith('/src/'+s.file))?.file;
     if(file)reads.push(response.body().then(bytes=>({file,sha256:hash(bytes)}),e=>({file,error:e.message})));
    });
    await page.addInitScript(()=>localStorage.setItem('return-blue.shilang.v1',JSON.stringify({settings:{quality:2,adaptive:false,reduced:true,startWithSound:false,third:false}})));
    await page.goto(url+(url.includes('?')?'&':'?')+'still',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__ocean?.ready,null,{timeout:180000});
    const served=await Promise.all(reads),sorted=rows=>rows.slice().sort((a,b)=>a.file.localeCompare(b.file));
    assert.deepEqual(sorted(served),sorted(sources),'Served scripts must match this checkout');
    const row=await page.evaluate(verify);report.profiles.push(row);save();
    assert.equal(row.version,expectedVersion);assert.equal(row.mobile,touch);assert.equal(row.shadowSize,touch?1024:2048);
    assert.equal(row.quality,2);assert.equal(row.scale,1);assert.equal(row.msaa,4);assert(row.fragmentPrecision>=23);
    assert.deepEqual(row.cleanup,{gl:0,lost:false,deleted:true});
    const [cached,forced,changed]=row.frames;
    assert(!row.forcedOnRelease&&!row.forcedOnArrival,'A preload-only caster must leave the map valid');
    assert.equal(cached.updates,0);assert.equal(cached.staticDraws,0);assert.equal(cached.staticTriangles,0);
    assert.equal(forced.updates,1);assert(forced.staticDraws>0&&forced.staticTriangles>0&&forced.dynamicDraws>0);
    assert.equal(cached.draws+forced.staticDraws,forced.draws);
    for(const key of ['key','triangles','vertices','dynamicDraws','dynamicTriangles'])assert.equal(cached[key],forced[key],key);
    assert(cached.equalRGBA&&cached.equalShadow,'Cached output must match a full static redraw');
    assert.notEqual(changed.key,forced.key);assert.equal(changed.updates,1);assert(changed.staticDraws>0);
    assert(!changed.equalRGBA&&!changed.equalShadow,'Changing lighting must change the shadow map and final image');
    console.log('PASS',touch?'touch':'desktop','skipped',forced.staticDraws,'draws and',forced.staticTriangles,'triangles, exact RGBA and shadow depth');
   }finally{await context.close();}
  }
  assert.deepEqual(report.errors,[]);report.status='passed';
 }catch(e){report.failure=e.stack;report.status='failed';process.exitCode=1;}
 finally{
  try{await browser?.close();}catch(e){report.shutdownFailure=e.stack;report.status='failed';process.exitCode=1;}
  save();console.log(JSON.stringify({status:report.status,out,failure:report.failure,shutdownFailure:report.shutdownFailure}));
 }
})();
