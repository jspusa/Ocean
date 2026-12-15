/* Stream the authored world through production SceneStream and Renderer.
 * Freeze the camera and actor poses while delivering one background chunk
 * per frame. Compare indexed draws and uploaded instance bytes, including
 * the cached static map, against a forced redraw. This is a deterministic
 * work count, not a network timing, GPU performance or pixel measurement. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),scene=path.join(root,'assets/scene');
const source=process.argv.find(a=>a.startsWith('--source='))?.slice(9)||path.join(root,'src/scene_stream.js');
let now=10000;
const context=vm.createContext({console,performance:{now:()=>now},URL,Response,TransformStream,DecompressionStream,AbortController,setTimeout,clearTimeout,
 location:{href:'https://example.test/Ocean/'},fetch:async url=>new Response(fs.readFileSync(path.join(scene,path.basename(url.pathname))))});
vm.runInContext(fs.readFileSync(path.join(root,'src/engine.js'),'utf8')+'\nconst BIO_NEUTRAL=[1,1,1,1],BIO_DEFAULT=[.5,.5,.5,.5];',context);
vm.runInContext(fs.readFileSync(source,'utf8'),context,{filename:source});
const {Renderer,SceneStream}=vm.runInContext('({Renderer,SceneStream})',context);

function fixture(mobile){
 let vao,buffer,pass,draws,clears,cached;
 const gl=new Proxy({
  ARRAY_BUFFER:1,UNSIGNED_SHORT:2,UNSIGNED_INT:4,TRIANGLES:4,
  createBuffer:()=>({}),createVertexArray:()=>({}),bindVertexArray(value){vao=value;},
  bindFramebuffer(_,value){pass=value;},clear(){if(pass==='static')clears++;},
  bindBuffer(target,value){if(target===this.ARRAY_BUFFER)buffer=value;},
  bufferSubData(target,offset,data,start,count){
   assert.equal(target,this.ARRAY_BUFFER);assert.equal(offset,0);
   buffer.bytes=Buffer.from(new Uint8Array(data.buffer,data.byteOffset+start*4,count*4));
  },
  drawElementsInstanced(mode,count,type,offset,instances){
   assert.equal(mode,this.TRIANGLES);assert(vao);
   const index=renderer.batches.findIndex(b=>b.vao===vao),b=renderer.batches[index];
   assert(b&&b.ib.bytes.length>=instances*96,'A resident draw needs uploaded instance data');
   const prefix=crypto.createHash('sha256').update(b.ib.bytes.subarray(0,instances*96)).digest('hex');
   draws.push({pass,index,mesh:b.streamMesh,count,type,offset,instances,prefix});
  }
 },{get:(obj,key)=>key in obj?obj[key]:()=>{}});
 const programs=Object.fromEntries(['program','shadowProgram','skyProgram','waterProgram','pointProgram','volumeProgram','volumeFilterProgram','postProgram','aaProgram','shellProgram'].map(key=>[key,{p:key,u:{}}]));
 const width=mobile?390:1280,height=mobile?844:720;
 const renderer=Object.assign(Object.create(Renderer.prototype),{gl,...programs,mobile,width,height,canvas:{width,height},quality:2,fov:69,batches:[],textures:[],
  shadowSize:mobile?1024:2048,dynamicShadowSize:mobile?512:1024,lighting:'day',shadowFBO:'static',dynamicShadowFBO:'dynamic',sceneFBO:'main',waterCount:6,frame:0,submersible:true,bubbles:[]});
 const stream=renderer.sceneStream=new SceneStream(renderer,JSON.parse(fs.readFileSync(path.join(scene,'index.json'),'utf8')),'assets/scene/index.json');
 // Hold speculative work at the scheduler boundary. Required chunks use
 // real ready()/request(); background loads are released individually below.
 const ahead=new Set();
 stream.enqueue=(chunk,priority)=>{if(priority===1)ahead.add(chunk);};
 function frame(eye,force=false){
  now+=1000/60;draws=[];clears=0;
  if(force)renderer.forceShadow=true;
  const before=renderer.staticShadowUpdates||0;
  if(renderer.render(eye,[eye[0]+.03,eye[1]-.055,eye[2]-1],8)===false){
   assert.equal(clears,0);assert.equal(draws.length,0);return null;
  }
  const required=stream.needed(eye);
  for(const draw of draws)assert(required.has(draw.mesh),'Required set must cover every submitted mesh');
  assert.equal(clears,(renderer.staticShadowUpdates||0)-before);
  const map=draws.filter(d=>d.pass==='static');
  if(clears){assert.equal(clears,1);assert(map.length);cached=map;}
  else assert.equal(map.length,0);
  assert(cached&&draws.some(d=>d.pass==='main'));
  const imageInputs={cached,live:draws.filter(d=>d.pass!=='static'),matrix:Array.from(renderer.renderLightVP)};
  return {imageInputs,clears,draws:map.length,triangles:map.reduce((sum,d)=>sum+d.count/3*d.instances,0)};
 }
 return {stream,ahead,frame};
}

async function replay(mobile,label,eye){
 const {stream,ahead,frame}=fixture(mobile);
 await stream.ready(eye);
 const first=frame(eye);
 assert.equal(first.clears,1);
 const steady=frame(eye);assert.equal(steady.clears,0);assert.deepEqual(steady.imageInputs,first.imageInputs);
 const chunks=[...ahead],extras=[];
 assert(chunks.length,'The authored view must have genuine background loads');
 let refreshes=0,triangles=0,draws=0,releaseRefreshes=0;
 for(const chunk of chunks){
  await stream.load(chunk,new AbortController().signal);
  const required=stream.needed(eye);
  for(const m of stream.chunkMeshes[chunk]){assert(m.resident&&!required.has(m.id));extras.push(m);}
  const loaded=frame(eye);
  assert.deepEqual(loaded.imageInputs,first.imageInputs,'Background geometry changed the stationary draws');
  refreshes+=loaded.clears;draws+=loaded.draws;triangles+=loaded.triangles;
 }
 const forced=frame(eye,true);
 assert.equal(forced.clears,1);assert.deepEqual(forced.imageInputs,first.imageInputs,'Cached shadows differ from a full static pass');
 for(const m of extras){
  stream.release(m);assert(!m.resident);
  const released=frame(eye);assert.deepEqual(released.imageInputs,first.imageInputs);releaseRefreshes+=released.clears;
 }
 // A readiness-only update may advance lastReadyEye without ever drawing
 // the destination. Both the return and a subsequent real cut must be valid.
 const destination=[eye[0]+50,eye[1],eye[2]-30];
 await stream.ready(destination);assert(stream.update(destination,false));
 assert.deepEqual(frame(eye).imageInputs,first.imageInputs);
 const arrival=frame(destination);assert.equal(arrival.clears,1);
 assert.deepEqual(arrival.imageInputs,frame(destination,true).imageInputs);
 const back=frame(eye);assert.equal(back.clears,1);assert.deepEqual(back.imageInputs,first.imageInputs);
 return {profile:mobile?'touch':'desktop',label,chunks:chunks.length,refreshes,draws,triangles,released:extras.length,releaseRefreshes};
}

(async()=>{
 const rows=[];
 for(const mobile of [false,true])for(const [label,eye]of [['entry',[0,-7.3,13.5]],['reef',[-12.8,-6.3,8]],['garden',[0,-8,7]]])rows.push(await replay(mobile,label,eye));
 console.table(rows);
 assert(rows.every(r=>!r.refreshes&&!r.releaseRefreshes),'A mesh never required by this view must not invalidate static shadows on load or release');
 console.log('PASS all six authored views preserve cached and forced draw inputs, with no speculative shadow refreshes');
})().catch(error=>{console.error(error);process.exitCode=1;});
