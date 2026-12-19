/* Alternate two SceneStream implementations in one Chromium JavaScript realm.
 * Replay the same eyes with the complete archived index marked resident. The
 * clock supplied to SceneStream models 60 Hz movement. Timings use the real
 * browser clock and exclude simulation, rendering, network and asset uploads. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'../..'),ref='93d4acc840d05a418fd9ed7d1d20661e4207a7c5';
const opt=(name,d)=>process.argv.find(x=>x.startsWith('--'+name+'='))?.slice(name.length+3)||d;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),read=f=>fs.readFileSync(path.resolve(root,f),'utf8');
const old=opt('baseline')?fs.readFileSync(opt('baseline'),'utf8'):cp.execFileSync('git',['show',ref+':src/scene_stream.js'],{cwd:root,encoding:'utf8'});
assert.equal(sha(old),'6d36c88bedc1c9145c1db3473f8af1a48f30e4c2b19d26156e50cfa1ffbe2617');
const current=read('src/scene_stream.js'),index=read('assets/scene/index.json'),engine=read('src/engine.js');
function replay({old,current,index,engine}){
 function setup(source){
  let now=0;
  const {Renderer,SceneStream}=new Function('performance','location','document',engine+'\n'+source+'\nreturn {Renderer,SceneStream};')({now:()=>now},{href:'http://localhost/'},undefined);
  const r=Object.assign(Object.create(Renderer.prototype),{quality:2,mobile:false,batches:[],gl:{UNSIGNED_SHORT:2}});
  const stream=new SceneStream(r,JSON.parse(index),'assets/scene/index.json');
  const trim=stream.trim;
  return (path,mobile,capture)=>{
   const kept=[];
   r.mobile=mobile;now=10000;stream.lastEye=null;stream.lastTrim=0;
   for(const m of stream.meshes){m.resident=true;m.lastNeeded=now;}
   if(capture)stream.trim=function(ids,time){kept.push([...ids]);return trim.call(this,ids,time);};
   for(const p of path){
    now+=1000/60;
    if(!stream.update(p)||stream.jobs.size)throw Error('Unexpected missing fixture mesh');
   }
   if(capture)delete stream.trim;
   return kept;
  };
 }
 const run={before:setup(old),after:setup(current)},results=[];
 const median=values=>{const v=values.slice().sort((a,b)=>a-b);return (v[5]+v[6])/2;};
 for(const mobile of [false,true])for(const [id,p,axis,speed]of [
  ['reef',[0,-8,7],0,2.35],['offshore',[390,-32,-184],0,2.35],
  ['ascent',[766,-7000,-120],1,260]
 ]){
  const path=Array.from({length:120},(_,i)=>p.map((v,k)=>k===axis?v+speed*i/60:v));
  if(JSON.stringify(run.before(path,mobile,true))!==JSON.stringify(run.after(path,mobile,true)))throw Error(id+' retention order mismatch');
  const samples={before:[],after:[]},warmup={before:[],after:[]};
  for(let i=-4;i<12;i++)for(const label of i%2?['after','before']:['before','after']){
   const start=performance.now();run[label](path,mobile,false);
   const elapsed=performance.now()-start;
   (i<0?warmup:samples)[label].push(elapsed/path.length);
  }
  const before=median(samples.before),after=median(samples.after);
  results.push({id,mobile,before,after,percent:100*(1-after/before),warmup,samples});
 }
 return results;
}
(async()=>{
 const browser=await chromium.launch(require('./browser-launch.cjs')());
 try{
  const page=await browser.newPage(),rows=await page.evaluate(replay,{old,current,index,engine});
  const out=path.resolve(opt('out',root+'/qa/parity/stream-travel-comparison.json'));
  const report={ref,browser:browser.version(),sources:{before:sha(old),after:sha(current),index:sha(index)},rows};
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  for(const {id,mobile,before,after,percent}of rows)console.log(id,mobile?'touch':'desktop',before.toFixed(4),'->',after.toFixed(4),'ms/update',percent.toFixed(1)+'%');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
