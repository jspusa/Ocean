/* Replay the production water upload and entire render method on a recording
 * WebGL adapter. An independent Sutherland-Hodgman clipper checks the
 * continuous water slab against the six clip planes actually sent to GL.
 * Counts describe submitted vertices. No device timing is inferred. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const file=process.argv.find(a=>a.startsWith('--source='))?.slice(9)||path.resolve(__dirname,'../../src/engine.js');
const {Renderer,WATER_VS,WATER_FS}=vm.runInNewContext(fs.readFileSync(file,'utf8')+'\n;({Renderer,WATER_VS,WATER_FS})',{performance},{filename:file});
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
// Freeze the 0.18.56 water field, winding and arithmetic used by the oracle.
assert.equal(sha(WATER_VS),'9cfbffc88c8f3d23b6ace4b0edeb1fec0d804d3e2867f23717c0c219c0a0a296');
assert.equal(sha(WATER_FS),'c67556acdec54924a15a53ec35080bde7a1e6f032d9d44d6945413d4a72adb58');
const amplitude=Array.from({length:10},(_,i)=>.023/(1+i*.18)/(.105*1.62**i)).reduce((a,b)=>a+b);
assert(amplitude<.47);

// Every displaced vertex has |Y| < .47, as each filter and sine is at
// most one in magnitude. At Y=0 expand each clip plane by its support
// over ±.5 m, then intersect the actual grid footprint against each plane.
// Keeping an independent Y for every plane is deliberately conservative.
function clipWater({uVP:m,uCamera:eye,uRenderOrigin:o},radius){
 let polygon=[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]];
 function at([x,z],row){return m[row]*(eye[0]+x-o[0])-m[row+4]*o[1]+m[row+8]*(eye[2]+z-o[2])+m[row+12];}
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const distance=p=>at(p,3)+sign*at(p,axis)+.5*Math.abs(m[7]+sign*m[4+axis]);
  const result=[];
  for(let k=0;k<polygon.length;k++){
   const a=polygon[k],b=polygon[(k+1)%polygon.length],da=distance(a),db=distance(b);
   if(da>=0)result.push(a);
   if((da>=0)!==(db>=0)){
    const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
   }
  }
  if(!result.length)return null;
  polygon=result;
 }
 const z=polygon.map(p=>p[1]);
 return [Math.min(...z),Math.max(...z)];
}

function fixture(mobile){
 let vao,program,data,water,uniforms;
 const gl=new Proxy({
  TRIANGLES:4,POINTS:0,ARRAY_BUFFER:34962,
  createBuffer:()=>({}),createVertexArray:()=>({}),bindVertexArray(value){vao=value;},
  bufferData(target,bytes){assert.equal(target,this.ARRAY_BUFFER);assert(!data);data=bytes;},
  useProgram(p){program=p;},getUniformLocation:(_,name)=>name,
  uniformMatrix4fv(name,transpose,value){if(program==='waterProgram'){assert.equal(transpose,false);uniforms[name]=new Float32Array(value);}},
  uniform3fv(name,value){if(program==='waterProgram')uniforms[name]=new Float32Array(value);},
  drawArrays(mode,first,count){
   if(vao!==r.waterVAO&&program!=='waterProgram')return;
   assert.equal(program,'waterProgram');assert.equal(vao,r.waterVAO);assert.equal(mode,this.TRIANGLES);
   assert(!water,'Only one contiguous water draw is needed');assert(count>0);water={first,count};
  }
 },{get:(o,k)=>k in o?o[k]:()=>{}});
 const programs=Object.fromEntries(['program','shadowProgram','skyProgram','waterProgram','pointProgram','volumeProgram','volumeFilterProgram','postProgram','aaProgram'].map(key=>[key,{p:key,u:{}}]));
 const width=mobile?390:1280,height=mobile?844:720;
 const r=Object.assign(Object.create(Renderer.prototype),{gl,...programs,mobile,width,height,canvas:{width,height},quality:2,fov:69,batches:[],textures:[],
  shadowSize:mobile?1024:2048,dynamicShadowSize:mobile?512:1024,lighting:'day',shadowFBO:'static',dynamicShadowFBO:'dynamic',sceneFBO:'main',frame:0,submersible:true,bubbles:[]});
 r.setupWater();
 assert.equal(sha(data),mobile?'49ace320e669e94fb8d0c43b4fa94c7333fe2d3e6ee91b4c1181817efbba802a':'d93d507ef0d8ccb5bd3c4b26e51ed0bf45e795eee93d3051cacbab7764fecbb0');
 const n=mobile?64:112,row=n*6,total=row*n;
 assert.equal(data.length,total*3);assert.equal(r.waterCount,total);
 const limits=Array.from({length:n},(_,i)=>data[i*row*3+2]);limits.push(data.at(-4));
 const stats={frames:0,skipped:0,rowsChecked:0,rowsRequired:0,referenceVertices:0,submittedVertices:0};
 function frame(eye,yaw,pitch,fov=69,near=.16){
  const target=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)].map((v,i)=>v+eye[i]);
  r.photoFov=fov;r.photoNear=near;water=null;uniforms={};r.render(eye,target,8);
  const {first,count}=water||{first:0,count:0};
  assert(first>=0&&first+count<=total&&first%row===0&&count%row===0);
  assert.equal(r.submittedVertices,count);assert.equal(r.submittedTriangles,count/3);
  if(r.sunless){assert.equal(count,0);return 0;}
  stats.frames++;stats.referenceVertices+=total;stats.submittedVertices+=count;if(!count)stats.skipped++;
  const inputs={uVP:r.renderVP,uCamera:new Float32Array(eye),uRenderOrigin:new Float32Array(r.renderOrigin)};
  if(count)for(const [key,v]of Object.entries(inputs))assert.deepEqual(uniforms[key],new Float32Array(v));
  const z=clipWater(inputs,limits[n]);
  for(let i=0;i<n;i++){
   stats.rowsChecked++;
   if(!z||limits[i]>z[1]||limits[i+1]<z[0])continue;
   stats.rowsRequired++;
   if(i*row<first||(i+1)*row>first+count)assert.fail(JSON.stringify({mobile,eye,yaw,pitch,fov,near,first,count,z,omittedRow:i}));
  }
  return count;
 }
 return {frame,stats,total};
}

for(const mobile of [false,true]){
 const {frame,stats,total}=fixture(mobile);
 const views={entry:[[0,-7.3,13.5],-.04,-.13],reef:[[-12.8,-6.3,8],.03,-.055],offshore:[[390,-32,-184],.03,-.055],rise:[[0,-8,6],.3,1.2],down:[[0,-8,6],.3,-1.2]};
 const counts={};
 for(const [key,args]of Object.entries(views)){
  const [eye,yaw,pitch]=args;let sum=0;
  for(let i=0;i<24;i++){const n=frame(eye,yaw+i*Math.PI/12,pitch);if(!i)counts[key]={first:n};sum+=n;}
  counts[key].mean=sum/24;
 }
 for(const depth of [8,.46,.001,-.001,-.18,-.46,-8,-499.999,-500.001,-960,-1400]){
  for(const yaw of [0,.788,Math.PI/2,Math.PI,-.7])for(const pitch of [-1.54,-.62,-.00001,0,.00001,.65,1.54]){
   for(const [fov,near]of [[12,.002],[67,.16],[90,.16]])frame([767.999,depth,-128.001],yaw,pitch,fov,near);
  }
 }
 assert.equal(frame([766,-7000,-120],0,0),0);
 // Moving back from an omitted frame must restore the correct strip.
 assert.equal(frame(...views.entry),counts.entry.first);
 console.log(JSON.stringify({mobile,total,counts,stats}));
 assert(counts.entry.first<total&&counts.reef.first<total&&counts.offshore.first<total,'The production draw still submits the entire grid');
 assert.equal(counts.down.mean,0);assert(stats.rowsRequired>0);
}
console.log('PASS full grid bytes, shader identity and every potentially visible water row across both profiles');
