/* Transform feedback captures production point positions before clipping.
 * A translated identity projection makes clip xyz equal to metres from the eye. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const source=fs.readFileSync(path.join(__dirname,'../../src/engine.js'),'utf8');
const shaders=vm.runInNewContext(source+'\n;({POINT_VS,POINT_FS})',{performance});
(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 try{
  const page=await browser.newPage();
  const rows=await page.evaluate(({POINT_VS,POINT_FS})=>{
   const g=document.createElement('canvas').getContext('webgl2'),program=g.createProgram();
   for(const [type,source] of [[g.VERTEX_SHADER,POINT_VS],[g.FRAGMENT_SHADER,POINT_FS]]){
    const shader=g.createShader(type);g.shaderSource(shader,source);g.compileShader(shader);
    if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
    g.attachShader(program,shader);
   }
   g.transformFeedbackVaryings(program,['gl_Position','vAlpha','vRadiance'],g.INTERLEAVED_ATTRIBS);
   g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
   g.useProgram(program);g.enable(g.RASTERIZER_DISCARD);
   const loc=name=>g.getUniformLocation(program,name);
   g.uniformMatrix4fv(loc('uVP'),false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
   g.uniform3f(loc('uViewForward'),0,0,-1);g.uniform3f(loc('uLightDir'),0,1,0);
   g.uniform4f(loc('uTorchParams'),.7,.9,1,1);g.uniform3f(loc('uLightColor'),1,1,1);
   for(const name of ['uScale','uClarity','uSun'])g.uniform1f(loc(name),1);
   const buffer=g.createBuffer(),v=new Float32Array(8);
   g.bindBuffer(g.TRANSFORM_FEEDBACK_BUFFER,buffer);g.bufferData(g.TRANSFORM_FEEDBACK_BUFFER,v.byteLength,g.STREAM_READ);
   g.bindBufferBase(g.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
   const rows=[];
   for(const depth of [2,8,18,36,7000])for(const time of [0,2.4,6,13])for(const x of [0,.2,5,20]){
    const eye=[0,-depth,6];g.uniform3fv(loc('uCamera'),eye);g.uniform3fv(loc('uRenderOrigin'),eye);
    g.uniform1f(loc('uTime'),time);g.vertexAttrib4f(0,x,-depth,0,.5);
    g.beginTransformFeedback(g.POINTS);g.drawArrays(g.POINTS,0,1);g.endTransformFeedback();
    g.getBufferSubData(g.TRANSFORM_FEEDBACK_BUFFER,0,v);
    if(g.getError()!==g.NO_ERROR)throw Error('Point feedback read failed');
    rows.push({depth,time,x,v:Array.from(v)});
   }
   // Exercise the two independent early exits with the same shader. An
   // ordinary unlit test would give a false positive for the radiance check.
   const rejected=[];
   g.uniform1f(loc('uTime'),0);
   for(const [distance,w] of [[6,1],[6,-1]]){
    const eye=[0,-6,distance];
    g.uniform3fv(loc('uCamera'),eye);g.uniform3fv(loc('uRenderOrigin'),eye);
    g.uniformMatrix4fv(loc('uVP'),false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,w]);
    g.vertexAttrib4f(0,w===1?23.7:0,-6,0,0);
    g.beginTransformFeedback(g.POINTS);g.drawArrays(g.POINTS,0,1);g.endTransformFeedback();
    g.getBufferSubData(g.TRANSFORM_FEEDBACK_BUFFER,0,v);
    if(g.getError()!==g.NO_ERROR)throw Error('Rejected point feedback failed');
    rejected.push(Array.from(v));
   }
   return {samples:rows,rejected};
  },shaders);
  for(const v of rows.rejected){
   assert(v[2]>v[3],'Rejected points must be outside the clip volume');
   assert.deepEqual(v.slice(5),[0,0,0]);
  }
  assert.equal(rows.rejected[0][4],0);assert(rows.rejected[1][4]>0);
  let max=0;
  for(const {depth,time,x,v} of rows.samples){
   const p=[x+.8*Math.sin(time*.08+8.5),-depth-time*.0475,.5*Math.cos(time*.10+5.5)];
   const delta=[v[0]-p[0],v[1]-depth-p[1],v[2]+6-p[2]];
   assert(v.every(Number.isFinite));assert(v[4]>0&&v[4]<=.19);
   const radius=Math.hypot(...delta);
   if(depth<18)assert(v[5]>0&&v[6]>0&&v[7]>0);
   if(depth>=36){assert(radius<.001,'Deep snow must keep its original path');continue;}
   assert(radius>.005&&radius<.23,'Shallow snow must follow the bounded surface swell');
   const phase=.105*(p[0]*Math.cos(.37)+p[2]*Math.sin(.37))+time*Math.sqrt(9.81*.105)*.43;
   const orbit=[Math.cos(.37)*Math.cos(phase),Math.sin(phase),Math.sin(.37)*Math.cos(phase)];
   for(let i=0;i<3;i++)assert(Math.abs(delta[i]-radius*orbit[i])<.0001,'Orbital phase must agree with the longest ocean wave');
   if(depth!==2)assert(radius<.10,'Surge must weaken with depth');
   max=Math.max(radius,max);
  }
  console.log('PASS',rows.samples.length,'world-space snow trajectories, deepest 7000 m, largest displacement',max.toFixed(4),'m');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
