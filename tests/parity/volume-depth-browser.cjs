/* One-pixel horizontal test rays through the real production volume shader.
 * A float target isolates scattering before the display transform. No site
 * or asset downloads, frame timing, or performance claims. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fixedSteps=require('./volume-reference.cjs'),root=path.resolve(__dirname,'../..');
const read=text=>vm.runInNewContext(text+'\n;({POST_VS,VOLUME_FS})',{performance});
const prior=read(cp.execFileSync('git',['show','8eb0748dfe72c97e6870470758108549f898d280:src/engine.js'],{cwd:root,encoding:'utf8'}));
const {POST_VS,VOLUME_FS}=read(fs.readFileSync(path.join(root,'src/engine.js'),'utf8'));
assert.equal(POST_VS,prior.POST_VS);
const programs={prior:prior.VOLUME_FS,current:VOLUME_FS,ref128:fixedSteps(VOLUME_FS,128),ref256:fixedSteps(VOLUME_FS,256)};
assert.throws(()=>fixedSteps(VOLUME_FS.replace('i<12;i++','i<8;i++'),128),/production loop bound/);
for(const n of [128,256]){
 const bounds=[...programs['ref'+n].matchAll(/for\(int i=0;i<(\d+);i\+\+\)/g)].map(m=>+m[1]);
 assert.deepEqual(bounds,[8,n,n],'Keep eight AO taps and replace both march bounds');
}

function probe({vertex,shaders}){
 const g=document.createElement('canvas').getContext('webgl2',{antialias:false});
 if(!g||!g.getExtension('EXT_color_buffer_float'))throw Error('WebGL2 float render target required');
 const compile=(kind,src)=>{
  const shader=g.createShader(kind);g.shaderSource(shader,src);g.compileShader(shader);
  if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
  return shader;
 };
 const vs=compile(g.VERTEX_SHADER,vertex);
 // Sample an open-water depth texture and an independently switchable shadow.
 const texture=(unit,format)=>{
  g.activeTexture(g.TEXTURE0+unit);
  const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,format,1,1);
  for(const key of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,key,g.NEAREST);
  return t;
 };
 const setDepth=value=>g.texSubImage2D(g.TEXTURE_2D,0,0,0,1,1,g.RED,g.UNSIGNED_BYTE,new Uint8Array([value]));
 texture(0,g.R8);setDepth(255);
 const target=texture(2,g.RGBA32F);g.bindFramebuffer(g.FRAMEBUFFER,g.createFramebuffer());
 g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,target,0);
 if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Float framebuffer incomplete');
 texture(1,g.R8);g.viewport(0,0,1,1);
 const results=[];
 for(const [label,fragment] of Object.entries(shaders)){
  const p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,compile(g.FRAGMENT_SHADER,fragment));g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  g.useProgram(p);
  const loc=name=>g.getUniformLocation(p,'u'+name);
  g.uniform1i(loc('Depth'),0);g.uniform1i(loc('VolumeShadow'),1);
  g.uniform1f(loc('Sun'),1);g.uniform3f(loc('LightColor'),1,1,1);
  g.uniform2f(loc('Resolution'),1,1);g.uniform2f(loc('VolumeResolution'),1,1);
  g.uniformMatrix4fv(loc('LightVP'),false,[.001,0,0,0,0,.001,0,0,0,0,.001,0,0,0,0,1]);
  // A level, eight-metre ray at fixed depth. Vary only the projected wave phase.
  const pixel=new Float32Array(4);
  function ray(depth,time,{lamp=0,dark=0,clarity=1,origin=0,sun=1,x=0,z=0}={}){
   g.uniform3f(loc('LightDir'),Math.sqrt(1-sun*sun),sun,0);
   g.uniform1f(loc('Time'),time);g.uniform1f(loc('Lamp'),lamp);g.uniform1i(loc('Sunless'),dark);
   g.uniform1f(loc('Clarity'),clarity);g.uniform3f(loc('RenderOrigin'),x,origin,z);
   g.uniform3f(loc('Eye'),0,-depth-origin,0);
   g.uniformMatrix4fv(loc('InvVP'),false,[1,0,0,0,0,1,0,0,0,0,-4,0,0,-depth-origin,-4,1]);
   g.drawArrays(g.TRIANGLES,0,3);g.readPixels(0,0,1,1,g.RGBA,g.FLOAT,pixel);
   if(pixel[3]!==1||!pixel.every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid open-water RGBA');
   return Array.from(pixel.subarray(0,3));
  }
  // Equal thirds of each independent phase integrate a squared sine sum
  // exactly. Shift the world origin by solving the two wave projections.
  function phaseGrid(){
   const a=.37,b=2.769963,det=Math.sin(b-a),grid=[];
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const u=i*2*Math.PI/(3*.105),v=j*2*Math.PI/(3*.105*1.62);
    grid.push(ray(4,0,{x:(u*Math.sin(b)-v*Math.sin(a))/det,z:(v*Math.cos(a)-u*Math.cos(b))/det}));
   }
   return grid;
  }
  for(const quality of [0,1,2]){
   setDepth(255);g.uniform1i(loc('Quality'),quality);
   const series=(d,opts)=>[0,3,7,13,21,42].map(t=>ray(d,t,opts));
   const row={label,quality,grid:phaseGrid(),shallow:series(4),mid:series(39),oblique:series(31.2,{sun:.8}),deep:series(80),murky:series(48,{clarity:1.5}),
    lit:ray(4,0,{lamp:1}),black:ray(7000,0,{dark:1,origin:-6976}),torch:ray(7000,0,{dark:1,origin:-6976,lamp:1})};
   setDepth(0);row.shadow=ray(4,0);results.push(row);
  }
  if(g.getError()!==g.NO_ERROR||g.isContextLost())throw Error('GL error '+label);
 }
 return results;
}

(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 let rows;
 try{
  const page=await browser.newPage();
  rows=await page.evaluate(probe,{vertex:POST_VS,shaders:programs});
 }finally{await browser.close();}
 const close=(a,b,tol,what)=>assert(Math.abs(a-b)<=tol,what+' '+a+' vs '+b);
 for(const quality of [0,1,2]){
  const {prior:a,current:b,ref128:c,ref256:d}=Object.fromEntries(rows.filter(r=>r.quality===quality).map(r=>[r.label,r]));
  const span=(xs,k)=>Math.max(...xs.map(x=>x[k]))-Math.min(...xs.map(x=>x[k]));
  let worst=0;
  const expected={shallow:1.32,mid:.66,oblique:.66,deep:0,murky:0};
  for(const key of Object.keys(expected))for(let k=0;k<3;k++){
   const before=span(a[key],k),after=span(b[key],k);
   assert(before>1e-5,'Baseline must resolve the passing waves');
   close(after/before,expected[key],.003,key+' contrast');
   for(let i=0;i<b[key].length;i++){
    close(c[key][i][k],d[key][i][k],2e-6,'Reference convergence');
    worst=Math.max(worst,Math.abs(b[key][i][k]-d[key][i][k]));
   }
  }
  for(let k=0;k<3;k++){
   const mean=grid=>grid.reduce((sum,rgb)=>sum+rgb[k],0)/grid.length;
   close(mean(a.grid),mean(b.grid),1e-7,'Mean energy over both wave phases');
   assert.equal(b.black[k],0);assert(b.torch[k]>0);
   close(b.torch[k],a.torch[k],1e-7,'Sunless torch');
   close(b.lit[k]-b.shallow[0][k],b.torch[k],1e-7,'Lit torch contribution');
   close(b.shadow[k],b.shallow[0][k]*.14,1e-7,'Occluded sunlight');
  }
  console.log('q'+quality,'worst absolute RGB error vs 256 steps',worst);
  assert(worst<[.00008,.00004,.000015][quality]);
 }
 console.log('PASS depth and clarity response, shadow and lamp, 128/256-step references at all qualities');
})().catch(e=>{console.error(e);process.exitCode=1;});
