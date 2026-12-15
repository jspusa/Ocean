/* Exercise real compressed uploads, streaming gates and retirement. A small
 * renderer adapter consumes the same forceShadow flag as a completed lit pass. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const filename=process.argv.find(a=>a.startsWith('--source='))?.slice(9)||path.resolve(__dirname,'../../src/scene_stream.js');
const raw=Buffer.alloc(156);raw.writeUInt32LE(1,148);raw.writeUInt32LE(2,152);
const bytes=zlib.gzipSync(raw),context=vm.createContext({
 URL,Response,TransformStream,DecompressionStream,AbortController,setTimeout,clearTimeout,location:{href:'https://example.test/Ocean/'},
 performance:{now:()=>10000},fetch:async()=>new Response(bytes)
});
vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
const SceneStream=vm.runInContext('SceneStream',context),eye=[0,0,0],shadowCenter=[0,-4,-12];
function fixture(){
 const renderer={mobile:false,quality:2,batches:[],forceShadow:false,gl:{UNSIGNED_SHORT:5123,deleteBuffer(){},deleteVertexArray(){}},
  deferredBatch(meta,instances){const b={...meta,instances};this.batches.push(b);return b;},
  attachBatchMesh(b,mesh){assert.deepEqual(Array.from(mesh.indices),[0,1,2]);b.vao={};b.vb={};b.eb={};b.ib={};}
 };
 // A chunk may serve independent meshes and one mesh may have multiple batches.
 const batch=(meshID,node,props={})=>({meshID,instanceIDs:[node],visible:true,shadow:true,dynamic:false,kind:0,maxDistance:2,...props});
 const index={nodes:[{p:[36,0,0]},{p:eye.slice()},{p:[44,0,0]},{p:[450,0,0]}],
  batches:[batch(0,0,{shadow:false}),batch(0,0),batch(1,1,{shadow:false}),batch(2,1,{kind:3}),batch(3,1,{dynamic:true}),batch(4,2),batch(5,3)],
  chunks:[0,1].map(id=>({url:id+'.gz',bytes:bytes.length,decodedBytes:raw.length})),
  meshes:[0,0,0,0,0,1].map(chunk=>({chunk,vertexOffset:0,vertexFloats:36,indexOffset:144,indexCount:3,radius:1}))};
 const stream=new SceneStream(renderer,index,'assets/scene/index.json');
 stream.enqueue=()=>{}; // Explicit delivery allows a blocked frame between chunks.
 const load=id=>stream.load(id,new AbortController().signal);
 const frame=(expected,label)=>{
  assert.equal(stream.update(eye),true,label+' must be ready');
  assert.equal(renderer.forceShadow,expected,label);
  renderer.forceShadow=false;
 };
 return {renderer,stream,nodes:index.nodes,load,frame};
}
(async()=>{
 const {renderer,stream,nodes,load,frame}=fixture();
 await load(0);
 frame(false,'preload, non-casters, swaying plants and dynamic shadows cannot dirty a cached static map');
 stream.release(stream.meshes[4]);frame(false,'unseen prefetch retired');
 nodes[0].p=shadowCenter.slice();
 assert(!stream.needed([120,0,0]).has(0));
 assert(stream.needed(eye).has(0),'caster is needed only by the rounded shadow centre');
 frame(true,'first required instance of a shared mesh');frame(false,'steady view');
 stream.release(stream.meshes[0]);nodes[0].p=[36,0,0];
 frame(true,'retirement of a previously required caster');frame(false,'clean after refresh');
 renderer.forceShadow=true;await load(0);stream.release(stream.meshes[4]);
 frame(true,'background work must preserve explicit refresh requests');
 frame(false,'reattaching outside the view must not repeat the refresh');
 nodes[0].p=shadowCenter.slice();nodes[3].p=eye.slice();
 assert.equal(stream.update(eye),false,'required chunk still missing');
 assert.equal(stream.requiredMissing.size,1);
 await load(1);
 assert.equal(stream.update(eye,false),true,'readiness can be checked before a draw');
 frame(true,'a declined or readiness-only update must not lose a pending refresh');
 frame(false,'the completed map is reusable');
 console.log('PASS shared casters, non-casters, retirement, reattachment, explicit refresh and blocked frames');
})().catch(error=>{console.error(error);process.exitCode=1;});
