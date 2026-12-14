/* Real contact API and archived poses. Count JS operations in an isolated VM,
 * not memory bytes, GC pauses or FPS. Use --baseline=path for shallow clones. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),ref='56aad422c888da220f8f81f99a70204a981ca9cb';
const option=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
const baseline=option('baseline')?fs.readFileSync(option('baseline'),'utf8'):cp.execFileSync('git',['show',ref+':src/rock_contact.js'],{cwd:root,encoding:'utf8'});
assert.equal(crypto.createHash('sha256').update(baseline).digest('hex'),'13409634a541494f351353f55e2a6bdac8e3f38a145bae4f3b003402fbbfe152');
const source=fs.readFileSync(option('source')||path.join(root,'src/rock_contact.js'),'utf8');
const index=JSON.parse(fs.readFileSync(path.join(root,'assets/scene/index.json'),'utf8'));
const poses=[...index.life,...index.decorLife,...index.shoal].map(id=>index.nodes[id].p);
function fixture(script){
 const context=vm.createContext({data:JSON.stringify({rocks:index.rockContact,poses})});
 vm.runInContext(script,context,{filename:'rock_contact.js'});
 vm.runInContext(`
  const api=OceanRockContact,{rocks,poses}=JSON.parse(data);
  api.install(rocks);
  const counters={sets:0,maps:0,from:0},map=Array.prototype.map,from=Array.from;
  Set=class extends Set{constructor(...args){super(...args);counters.sets++;}};
  Array.prototype.map=function(...args){counters.maps++;return map.apply(this,args);};
  Array.from=function(...args){counters.from++;return from.apply(this,args);};
 `,context);
 return expression=>structuredClone(vm.runInContext(`(()=>{
  api.resetQueryStats();counters.sets=counters.maps=counters.from=0;
  const result=(()=>{${expression}})();
  return {result,stats:api.status(),counts:{...counters}};
 })()`,context));
}
const before=fixture(baseline),after=fixture(source);
function compare(name,expression){
 const old=before(expression),next=after(expression);
 assert.deepEqual(next.result,old.result,name+' contact outputs');
 assert.deepEqual(next.stats,old.stats,name+' candidate, node and triangle counts');
 console.log('PASS '+name+' '+old.stats.queries+' queries, '+old.stats.triangles+' triangle visits');
 return {old,next};
}
// A fixed 40 cm test sphere at every archived centre exercises both blocked
// and clear probes. These are synthetic queries, not animal collision radii.
const actors=compare('all archived animal centres',`
 const result=[];
 for(const p of poses)result.push(api.overlaps(p,.4));
 return result;
`);
assert.equal(actors.next.stats.queries,poses.length);
assert(actors.next.result.includes(true)&&actors.next.result.includes(false));
assert(actors.next.stats.triangles>0);
const actual=compare('short and long sweeps, clearance reports and floor queries',`
 const a=[-9.26135443333204,-10.314916159002705,1.3035874453487086],b=[-9.298775874837707,-10.374002750165536,1.306487524725955];
 const results=[api.sweep(a,b),api.sweep([-10000,8,5],[10000,8,5],.2)];
 for(let k=0;k<rocks.instances.length;k+=23){
  const {p}=rocks.instances[k],above=[p[0],p[1]+6,p[2]],q=p.slice(),report={};
  results.push(api.topAt(p[0],p[2]),api.sweep(above,p,.15),api.resolve(q,.2,above,report),report);
 }
 return results;
`);
assert(actual.next.result[0]?.fraction>0&&actual.next.result[0].fraction<1);
const boundary=compare('negative cell limits, typed arrays and duplicate candidates',`
 const results=[];
 // At -260, Float32Array.map rounds +/- EPS back to -260 inside one cell.
 for(const x of [-260,-256,-16,0,16]){
  const mesh={positions:[0,-1,-1,0,1,-1,0,0,1],indices:[0,1,2],closed:false};
  api.install({format:rocks.format,meshes:[mesh],instances:[{mesh:0,p:[x-.000005,-7,-7]},{mesh:0,p:[x+.000005,-7,-7]},{mesh:0,p:[x,-7,-7],yaw:.6}]});
  for(const point of [[x,-7,-7],new Float32Array([x,-7,-7]),new Float64Array([x,-7,-7])]){
   results.push(api.overlaps(point,0),api.status().candidates,api.sweep(point,[x+1,-7,-7],.02));
  }
  results.push(api.sweep([x-1,-7,-7],[x+1,-7,-7],.02));
 }
 return results;
`);
assert(boundary.next.result.at(-1)?.fraction>0);
const ties=compare('equal-distance hits retain insertion order',`
 const meshes=[1,-1].map(s=>({positions:[0,-1,0,-s,1,-1,s,1,1],indices:[0,1,2],closed:false}));
 const results=[];
 for(const order of [[0,1],[1,0]]){
  api.install({format:rocks.format,meshes,instances:order.map(mesh=>({mesh,p:[-7,-7,-7]}))});
  results.push(api.sweep([-8,-7,-7],[-6,-7,-7]));
 }
 return results;
`);
assert.equal(ties.next.result[0].fraction,ties.next.result[1].fraction);
assert.notDeepEqual(ties.next.result[0].normal,ties.next.result[1].normal);
const giant=compare('large instance outside regular cell lists',`
 const mesh={positions:[0,-1,-1,0,1,-1,0,0,1],indices:[0,1,2],closed:false};
 api.install({format:rocks.format,meshes:[mesh],instances:[{mesh:0,p:[-7,-7,-7],s:[1,1024,1024]}]});
 return api.sweep([-8,-7,-7],[-6,-7,-7],.1);
`);
assert.equal(giant.next.stats.large,1);
assert(giant.next.result?.fraction>0&&giant.next.result.fraction<.5);
const a=actors.old.counts,b=actors.next.counts;
console.log('Archived overlap operations',a,'->',b);
assert.equal(a.sets,poses.length);
for(const key of ['sets','from'])assert(b[key]<a[key]/2,'Avoid repeated '+key+' in ordinary single-cell overlap queries');
// For each dedupe Set avoided, the four corresponding coordinate / grid map
// calls should be gone too. Unrelated maps can still occur during narrow phase.
assert(a.maps-b.maps>=4*(a.sets-b.sets),'Avoid temporary single-cell bounds arrays');
console.log('PASS fewer temporary collections for the same archived animal overlap queries');
