/* CPU renderer ownership and source contract. Mock GL records allocations and
 * failure cleanup; it does not compile GLSL or substitute for native rendering. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const source=fs.readFileSync(path.join(root,'src/engine.js'),'utf8'),baseline=cp.execFileSync('git',['show','1d6738d3fc0a67fd93696cd13cca7537eec76694:src/engine.js'],{cwd:root,encoding:'utf8'}),published=cp.execFileSync('git',['show','dbd54ec34adcdad177014d01d3536197ea21fb59:src/engine.js'],{cwd:root,encoding:'utf8'});
const v49Commit='11bec02d5507c01ae9cc7ecf4f7ad0ed7e5f3629',v49=cp.execFileSync('git',['show',v49Commit+':src/engine.js'],{cwd:root,encoding:'utf8'});
assert.equal(sha(v49),'f86edf42af9c55594893216ae16ab2d7ebdff2f511f1b4c8940875a65ae50c87','Exact published v49 helper source required');
const context=text=>{const c=vm.createContext({console,Float32Array,Uint16Array,Uint32Array,BIO_NEUTRAL:[1,1,1,1],BIO_DEFAULT:[.5,.5,.5,.5]});vm.runInContext(text,c);return c;},cx=context(source),old=context(baseline),previous=context(published),Renderer=vm.runInContext('Renderer',cx);
function replaceOnce(text,from,to){assert.equal(text.split(from).length,2,'Expected exactly one explicit allowed seam: '+from);return text.replace(from,to);}
function turtleBlock(text){
 const anchor=' if(uMat==5){',start=text.indexOf(anchor);assert(start>=0&&text.indexOf(anchor,start+anchor.length)<0,'Unique turtle material branch required');
 let depth=0;for(let i=start+anchor.indexOf('{');i<text.length;i++){if(text[i]==='{')depth++;else if(text[i]==='}'&&!--depth)return {start,end:i+1,text:text.slice(start,i+1)};}throw Error('Unclosed turtle material branch');
}
const v49Context=context(v49),v49Fragment=vm.runInContext('FS',v49Context),v49Setup=vm.runInContext('Renderer.prototype.setupSurfacePrograms.toString()',v49Context),scuteStart='// Five median and four paired costal shields share continuous boundaries.\n',visibilityStart='float visibility(vec3 n){';
// v54 adds only the reviewed fragment-only cetacean variant. Project its exact
// three setup seams back to v49; every old key, VS recipe and failure path must
// still match the complete historical method. No historical fixture is edited.
const cetaceanSetupSeams=[
 ['[10,0],[9,0]','[10,0]'],
 ['(kind===9||kind===10||kind===11)&&material===0','(kind===10||kind===11)&&material===0'],
 ['deep-terrain, cetacean/abyss/trench-fauna and anemone vertex arithmetic;','deep-terrain, abyss/trench-fauna and anemone vertex arithmetic;']
];
function normalizeCetaceanSetup(text){assert.equal(text.split('[9,0]').length,2,'Exactly one authored cetacean pair is allowed');for(const [from,to]of cetaceanSetupSeams)text=replaceOnce(text,from,to);return text;}
assert.equal(v49Fragment.split(scuteStart).length,2);assert.equal(v49Fragment.split(visibilityStart).length,2);
const retiredScuteHelper=v49Fragment.slice(v49Fragment.indexOf(scuteStart),v49Fragment.indexOf(visibilityStart));
assert.equal(sha(retiredScuteHelper),'d47574d17d46393832a3b49c91702f6234bd9ddd08f2af01b59eccb90d8584e5');
const approvedTurtleBranches={v49:'070ed0c1e0530e039426a9f090e3243387c70be9453dfee418a4d555726fb48e',v50:'af612b0e95312e88ded0af2ffdb8efbae86e5697c0aa7a7f068ff8542d44f99d'};
assert.equal(sha(turtleBlock(v49Fragment).text),approvedTurtleBranches.v49);
// v45 repurposes the unused slot. v50 replaces only the reviewed material-5
// body and removes its obsolete scute helper. Pin both approved bodies; restore
// the helper from exact v49 bytes at its unique original boundary, never erase
// arbitrary helpers. Every other shader byte and vertex rig remains protected.
function normalizeTurtleFragment(actual,reference){
 let text=actual;const branchHash=sha(turtleBlock(text).text);assert(Object.values(approvedTurtleBranches).includes(branchHash),'Review changed turtle material before modifying this scope contract');
 if(branchHash===approvedTurtleBranches.v50){assert(!/\bturtleScuteField\b/.test(text),'Reviewed v50 retires the unused scute helper');text=replaceOnce(text,visibilityStart,retiredScuteHelper+visibilityStart);}
 if(text.includes('uniform sampler2D uTurtleSkin;'))text=replaceOnce(text,'uniform sampler2D uTurtleSkin;','uniform sampler2D uShellN;');
 const a=turtleBlock(text),b=turtleBlock(reference);return text.slice(0,a.start)+b.text+text.slice(a.end);
}
// v46 approved deep-animal seams are pinned separately. Normalization cannot
// hide a subsequent edit even inside those seams; actual rig and material
// behavior is independently exercised by abyss-material CPU/native suites.
function speciesRig(text,species){
 const marker='if(uSpecies=='+species+'){',start=text.indexOf(marker);assert(start>=0&&text.indexOf(marker,start+1)<0,'Unique species rig');
 let depth=0;for(let i=text.indexOf('{',start);i<text.length;i++){if(text[i]==='{')depth++;else if(text[i]==='}'&&!--depth)return {start,end:i+1,text:text.slice(start,i+1)};}throw Error('Unclosed species rig');
}
const approvedAbyssRigs={"27": "390e924aeac110e66ce15f63c615bc79f8eb3f43cb2b550c747c2160ddd2648f", "29": "6eeac8b29819eff3d9c939f382f8199682f83a724b1c0cf01c8ec83e93f64a9b", "30": "fb717757bd0556129f16aadaba6e7b4538eaffa7e32366fe500280f9af32ee4e"};
function normalizeAbyssVertex(actual,reference){
 if(!actual.includes(' if(uKind==10){'))return actual;
 let text=actual;for(const species of [27,29,30]){const a=speciesRig(text,species),b=speciesRig(reference,species);assert.equal(sha(a.text),approvedAbyssRigs[species],'Review changed deep rig before modifying this scope contract');text=text.slice(0,a.start)+b.text+text.slice(a.end);}return text;
}
const oldVariance='vec3 varianceNormal=(uMat==5||(uMat==6&&uKind==1))?geomN:n;',newVariance='vec3 varianceNormal=(uMat==5||(uMat==6&&uKind==1)||(uKind==10&&(uSpecies==27||uSpecies==29||uSpecies==30)))?geomN:n;';
function normalizeAbyssFragment(actual){
 const start=actual.indexOf(' // Abyss skin:'),end=actual.indexOf(' // End abyss skin.\n',start)+' // End abyss skin.\n'.length;
 assert(start>=0&&end>start);assert.equal(sha(actual.slice(start,end)),'8583ce3617125deb63d0f9c01dba3a414fc8f555139dc3d1b60249d05d542ba4','Review changed deep material before modifying this scope contract');
 let text=actual.slice(0,start)+actual.slice(end);
 text=replaceOnce(text,' if(uKind==10&&(uSpecies==27||uSpecies==29||uSpecies==30))rough=clamp(rough+abyssRoughOffset,.10,.98);\n','');
 // Imported source has already replaced varianceNormal with geomN.
 if(text.includes(newVariance))text=replaceOnce(text,newVariance,oldVariance);
 return text;
}
function normalizeFragment(actual,reference){return normalizeTurtleFragment(normalizeAbyssFragment(actual),reference);}
function normalizeEntryTextures(text){
 // v58 caches this immutable device limit. The texture-loading test checks
 // the single query and every applied filter value at two different limits.
 text=replaceOnce(text,'this.maxAnisotropy??=g.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)','g.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)');
 if(text.includes("'turtle_atlas_v50'")){
  text=replaceOnce(text,"const atlas=name==='turtle_atlas_v50',wrap=atlas?g.CLAMP_TO_EDGE:g.REPEAT;g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wrap);","const wrap=name==='turtle_skin_v45'?g.MIRRORED_REPEAT:g.REPEAT;g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wrap);");
  text=replaceOnce(text,'       // Six inset charts share this texture; cap mip support before it can cross a chart.\n       if(atlas)g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAX_LEVEL,3);\n','');
  text=replaceOnce(text,'this.aniso.TEXTURE_MAX_ANISOTROPY_EXT,atlas?1:Math.min(8,g.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))','this.aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,g.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))');
  text=replaceOnce(text,"'turtle_atlas_v50'","'turtle_skin_v45'");
 }
 if(!text.includes("'turtle_skin_v45'"))return text;
 text=replaceOnce(text,"const wrap=name==='turtle_skin_v45'?g.MIRRORED_REPEAT:g.REPEAT;g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wrap);","g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.REPEAT);");
 return replaceOnce(text,"'turtle_skin_v45'","'shell_nor_gl'");
}
const {binaryModel,allPhaseBound}=require('./barramundi-asset-contract.cjs'),raw=fs.readFileSync(path.join(root,'assets/barramundi/geometry.bin')),asset=binaryModel(raw),bounds=allPhaseBound(asset);
const vertices=new Float32Array(asset.positions.length/3*12);for(let i=0;i<asset.positions.length/3;i++){vertices.set(asset.positions.subarray(i*3,i*3+3),i*12);vertices.set(asset.normals.subarray(i*3,i*3+3),i*12+3);vertices.set([1,1,1],i*12+6);vertices.set(asset.uv.subarray(i*2,i*2+2),i*12+9);vertices[i*12+11]=1;}
const mesh={vertices,indices:asset.indices,tangents:asset.tangents,radius:bounds.restRadius},material=()=>({textures:[{tex:'base'},{tex:'orm'},{tex:'normal'}],ready:true,motionAmplitude:.025,normalStrength:1}),actor=()=>({p:[3,-7,-12],s:[1.2,.9,1.1],yaw:.4,pitch:-.2,phase:1});
function mockGL(options={}){
 let sequence=0,vao=null,buffer=null,uploads=0,error=0;const alive=new Map(),deleted=[],attributes=[],uniforms=[],textures=[],programs=[];
 const alloc=type=>{const o={id:++sequence,type};alive.set(o,type);return o;},del=o=>{if(o){assert(alive.has(o),'Duplicate or foreign deletion '+o.id);alive.delete(o);deleted.push(o);}};
 const gl={MAX_VERTEX_ATTRIBS:1,MAX_TEXTURE_IMAGE_UNITS:2,ARRAY_BUFFER:3,ELEMENT_ARRAY_BUFFER:4,STATIC_DRAW:5,DYNAMIC_DRAW:6,UNSIGNED_SHORT:7,UNSIGNED_INT:8,FLOAT:9,NO_ERROR:0,TEXTURE0:100,TEXTURE_2D:10,
 getParameter:k=>k===1?(options.attributes??16):(options.units??16),createVertexArray:()=>alloc('vao'),deleteVertexArray:del,createBuffer:()=>alloc('buffer'),deleteBuffer:del,deleteProgram:del,
 bindVertexArray:o=>{vao=o;},bindBuffer:(target,o)=>{buffer=o;if(target===4&&vao)vao.elements=o;},bufferData:(target,data)=>{uploads++;if(options.throwUpload===uploads)throw Error('injected bufferData failure');if(options.errorUpload===uploads)error=1285;buffer.bytes=typeof data==='number'?data:data.byteLength;},bufferSubData:(target,offset,data,start,count)=>{assert(buffer&&offset+(count??data.length)*4<=buffer.bytes,'Instance upload exceeds allocated buffer');buffer.payload=Array.from(data.subarray(start||0,(start||0)+(count??data.length)));},getError:()=>{const e=error;error=0;return e;},
 enableVertexAttribArray:()=>{},vertexAttribPointer:(loc,size,type,normalized,stride,offset)=>attributes.push({vao,buffer,loc,size,stride,offset}),vertexAttribDivisor:()=>{},bindSampler:(unit,sampler)=>textures.push({unit,sampler}),activeTexture:unit=>{gl.active=unit-100;},bindTexture:(target,texture)=>textures.push({unit:gl.active,texture}),getUniformLocation:(p,name)=>({p,name}),uniform1i:(u,value)=>uniforms.push({name:u.name,value}),uniform1f:(u,value)=>uniforms.push({name:u.name,value}),uniform4f:()=>{},
 alloc,alive,deleted,attributes,uniforms,textures,programs};return gl;
}
function renderer(options={}){
 const r=Object.create(Renderer.prototype),g=r.gl=mockGL(options);r.batches=[];r.mobile=false;r.quality=2;r.surfacePrograms=new Map();r.surfaceProgramFailures=new Map();r.program={p:{legacy:true},u:{}};
 r.makeProgram=(v,f)=>{const call=g.programs.length+1;g.programs.push({v,f});if(options.failProgram===call)throw Error('injected optional compile failure');return {p:g.alloc('program'),u:{}};};return r;
}
const geo=m=>({indexed:mesh,material:18,species:100,shadow:true,importedMaterial:m}),report={scope:'CPU source and mocked GPU ownership only; native shader compilation, visual fidelity, performance and real-device acceptance pending',engineSHA256:sha(source),validatorSHA256:sha(fs.readFileSync(__filename)),assetSHA256:sha(raw),normalization:{v49Commit,v49EngineSHA256:sha(v49),retiredScuteHelperSHA256:sha(retiredScuteHelper),approvedTurtleBranches,setupSurfaceProgramsSHA256:sha(v49Setup),cetaceanSetupSeams},checks:[]};
function check(name,fn){try{report.checks.push({name,passed:true,detail:fn()});}catch(e){report.checks.push({name,passed:false,error:e.stack});}}
// Compare both complete water programs with exact reviewed hashes. Keep the
// original byte checks for every shared optics helper and every fish shader.
const waterHashes={
 POINT_VS:['5bf42a567abe1886b56a485b1712f8ddeb5eea81ba1f18a4e044e6f67f908662','eff2140e78288cccf0507807dacf1cda84cd2d27294a3d5d07b0037febccf594'],
 VOLUME_FS:['310fcfb2cda5f66a8ac7d4f7e8035518a4527bcb7ee42c6c2f87f25346899670','5745448410909d2d8720b97a4ccb57df5f10f979ff3d0256435851b4a4190511']
};
check('all shader bytes and texture transactions remain exact outside reviewed changes',()=>{
 const names=[...baseline.matchAll(/const ([A-Z_]*(?:VS|FS|GLSL))=/g)].map(x=>x[1]);for(const name of names){
  const actual=vm.runInContext(name,cx),reference=vm.runInContext(name,old);
  if(Object.hasOwn(waterHashes,name))assert.deepEqual([sha(reference),sha(actual)],waterHashes[name],name);
  else assert.equal(name==='FS'?normalizeFragment(actual,reference):normalizeAbyssVertex(actual,reference),reference,name);
 }
 for(const [k,m]of [[0,1],[0,2],[0,3],[1,6],[0,12],[0,16],[0,17],[11,0],[3,3],[2,5]])for(const shader of ['VS','FS']){const actual=vm.runInContext(`surfaceShaderSource(${shader},${k},${m})`,cx),reference=vm.runInContext(`surfaceShaderSource(${shader},${k},${m})`,old);assert.equal(shader==='FS'?normalizeFragment(actual,reference):normalizeAbyssVertex(actual,reference),reference);}
 assert.equal(normalizeEntryTextures(Renderer.prototype.loadTextures.toString()),vm.runInContext('Renderer.prototype.loadTextures.toString()',old));
 // v47 shipped the 11th, abyss-only 10:0 variant. Preserve its whole v49 setup
 // after projecting only the explicit v54 12th, fragment-only 9:0 addition.
 assert.equal(normalizeCetaceanSetup(Renderer.prototype.setupSurfacePrograms.toString()),v49Setup);
 const currentImport=vm.runInContext('importedFishShaderSources()',cx),publishedImport=vm.runInContext('importedFishShaderSources()',previous);assert.equal(normalizeAbyssVertex(currentImport.vertex,publishedImport.vertex),publishedImport.vertex);assert.equal(normalizeFragment(currentImport.fragment,publishedImport.fragment),publishedImport.fragment);assert.equal(replaceOnce(vm.runInContext('importedFishShaderSources.toString()',cx),newVariance,oldVariance),vm.runInContext('importedFishShaderSources.toString()',previous));
 return {shaderStrings:names.length,specializedSources:20,entryTexturePromiseUnchanged:true,allowedChanges:['v59 pinned point and volume programs','v58 device anisotropy cache','pinned material-5 body','exact v49 scute helper retirement','slot-5 name/wrap/aniso/max-mip literals','pinned kind10 species27/29/30 normal and skin branches','exact fragment-only kind9 material0 setup addition'],legacyProgramSetupExactPublishedV49:true,importedVertexOutsideDeadAbyssRigsExact:true,importedFragmentOutsideDeadTurtleBranchAndRetiredHelperExact:true};
});
check('narrow turtle normalization cannot hide fish, lighting, imported motion or loader changes',()=>{
 const fragment=vm.runInContext('FS',cx),reference=vm.runInContext('FS',old);
 assert.equal(normalizeFragment(fragment,reference),reference,'Positive control must pass before negative controls');
 for(const [from,to]of [['if(uMat==6)','if(uMat==66)'],['vec3 L=normalize(vWorld.y<0.?uLightDir:uAirLightDir);','vec3 L=vec3(1.);'],['uniform sampler2D uRock;','uniform sampler2D uChangedRock;']]){const changed=replaceOnce(fragment,from,to);assert.notEqual(normalizeFragment(changed,reference),reference);}
 const vertex=vm.runInContext('VS',cx),oldVertex=vm.runInContext('VS',old);assert.throws(()=>normalizeAbyssVertex(replaceOnce(vertex,'p.z+=sin(wave)*amp*tail*tail;','p.z+=sin(wave)*amp*tail;'),oldVertex));assert.throws(()=>normalizeAbyssFragment(replaceOnce(fragment,'height=.000055*dome;','height=.24*dome;')));
 assert.throws(()=>normalizeFragment(replaceOnce(fragment,'height=(grain-.5)*.00016;','height=(grain-.5)*.16;'),reference));
 assert.notEqual(normalizeFragment(replaceOnce(fragment,'vec3 bumped=normal-','vec3 bumped=normal+'),reference),reference);
 assert.throws(()=>normalizeFragment(replaceOnce(fragment,visibilityStart,retiredScuteHelper+visibilityStart),reference));
 const loader=Renderer.prototype.loadTextures.toString(),oldLoader=vm.runInContext('Renderer.prototype.loadTextures.toString()',old);assert.equal(normalizeEntryTextures(loader),oldLoader,'Loader positive control must pass first');
 for(const [from,to]of [['expiresAt=performance.now()+12000','expiresAt=performance.now()+99999'],['retryDelays=[150,400]','retryDelays=[150,999]'],['old.forEach(tex=>g.deleteTexture(tex));','old.forEach(tex=>{});'],['g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false)','g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,true)'],['g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,source','g.RGB8,g.RGBA,g.UNSIGNED_BYTE,source']])assert.notEqual(normalizeEntryTextures(replaceOnce(loader,from,to)),oldLoader);
 for(const [from,to]of [['g.TEXTURE_MAX_LEVEL,3','g.TEXTURE_MAX_LEVEL,2'],['atlas?1:Math.min(8','atlas?2:Math.min(8'],['wrap=atlas?g.CLAMP_TO_EDGE:g.REPEAT','wrap=atlas?g.CLAMP_TO_EDGE:g.MIRRORED_REPEAT']])assert.throws(()=>normalizeEntryTextures(replaceOnce(loader,from,to)));
 const setup=Renderer.prototype.setupSurfacePrograms.toString();assert.equal(normalizeCetaceanSetup(setup),v49Setup);
 for(const [from,to]of [['[0,2]','[0,20]'],['kind===2&&material===5','kind===2&&material===6'],['String(error?.message||error)',"'ignored'"],['[10,0],[9,0]','[10,0],[9,0],[8,0]']])assert.notEqual(normalizeCetaceanSetup(replaceOnce(setup,from,to)),v49Setup,'An old program/VS/fallback edit or unexpected pair must remain visible');
 for(const [from,to]of [['[10,0],[9,0]','[10,0]'],['[10,0],[9,0]','[10,0],[9,0],[9,0]'],['(kind===9||kind===10||kind===11)&&material===0','(kind===9||kind===10||kind===11)&&material===1']])assert.throws(()=>normalizeCetaceanSetup(replaceOnce(setup,from,to)),'Each authored projection seam must match exactly once');
 const imported=vm.runInContext('importedFishShaderSources()',cx),prior=vm.runInContext('importedFishShaderSources()',previous);
 assert.equal(normalizeFragment(imported.fragment,prior.fragment),prior.fragment);assert.equal(normalizeAbyssVertex(imported.vertex,prior.vertex),prior.vertex);
 assert.notEqual(normalizeFragment(replaceOnce(imported.fragment,'vec3 albedo=importedAlbedo*(1.-metallic);','vec3 albedo=vec3(1.);'),prior.fragment),prior.fragment);assert.notEqual(normalizeAbyssVertex(replaceOnce(imported.vertex,'tangent.z+=slope*tangent.x;','tangent.z+=0.;'),prior.vertex),prior.vertex);
 return {positiveControls:5,unrelatedFragmentMutations:3,unrelatedHelperMutation:1,pinnedTurtleMutation:1,retiredHelperReintroduction:1,loaderTransactionMutations:5,pinnedLoaderSeamMutations:3,publishedProgramSetupMutations:4,cetaceanProjectionSeamMutations:3,importedAlbedoAndRigMutations:2};
});
check('frozen motion exact; derived source keeps one sRGB decode, source ORM and transported frame',()=>{
 assert.equal(sha(vm.runInContext('IMPORTED_FISH_MOTION_GLSL',cx)),'70973c8e2ef159b482920df6d7ac03eb3d0a8c5d3272f62c7e65342f8505fab1');
 const s=vm.runInContext('importedFishShaderSources()',cx);assert(s.vertex.includes('const int uKind=13;')&&s.fragment.includes('const int uMat=18;'));assert(s.vertex.indexOf('deformImportedFish(p,n,tangent,uTime);')<s.vertex.indexOf('float pitch=aExtra.y;'));
 assert(s.vertex.includes('tangent.z+=slope*tangent.x;')&&s.vertex.includes('n.x-=slope*n.z;')&&s.vertex.includes('vImportedTangent=vec4(normalize(tangent),aImportedTangent.w);'));
 assert(s.fragment.includes('const vec4 uSurfaceProfile=vec4(-1.,0.,1.,-1.);')&&s.fragment.includes('if(!gl_FrontFacing)discard;')&&s.fragment.includes('vec3 albedo=importedAlbedo*(1.-metallic);')&&!s.fragment.includes('vec3 albedo=pow('));
 return {vertexSHA256:sha(s.vertex),fragmentSHA256:sha(s.fragment),motionSHA256:sha(vm.runInContext('IMPORTED_FISH_MOTION_GLSL',cx))};
});
check('optional prepare compiles exactly two programs with identical vertex source, once',()=>{const r=renderer();assert(r.prepareImportedMaterial());assert(r.prepareImportedMaterial());assert.equal(r.gl.programs.length,2);assert.equal(r.gl.programs[0].v,r.gl.programs[1].v);assert.equal(r.gl.programs[1].f,vm.runInContext('SHADOW_FS',cx));assert.equal(r.gl.alive.size,2);return {programs:2,sharedVertexExact:true};});
check('optional compile/capability failures leave old programs usable and never allocate geometry',()=>{for(const options of [{failProgram:1},{failProgram:2},{attributes:12},{units:13}]){const r=renderer(options);assert.equal(r.prepareImportedMaterial(),false);assert.equal(r.prepareImportedMaterial(),false);assert(r.surfaceProgramFailures.has('13:18'));assert.equal(r.gl.alive.size,0);assert.equal(r.surfaceProgram({kind:1,material:6}),r.program);assert.throws(()=>r.batch(geo(material()),[actor()],13,true));assert.equal(r.batches.length,0);}return {failureCases:4};});
check('actual mesh uploads one sidecar and instance clones share only GPU geometry/material',()=>{
 const r=renderer(),m=material(),b=r.batch(geo(m),[actor()],13,true),c=r.cloneImportedBatch(b,[],12),second=r.batch(geo(m),[actor()],13,true),g=r.gl;assert.equal(g.programs.length,2);assert.equal(b.importedGeometry.refs,3);assert.equal(c.importedGeometry,b.importedGeometry);assert.equal(second.importedGeometry,b.importedGeometry);assert.equal(c.importedMaterial,m);assert.notEqual(c.vao,b.vao);assert.notEqual(c.ib,b.ib);assert.equal(c.data.length,12*24);assert.equal(b.radius,bounds.conservativeRadius);assert(b.radius>bounds.analyticMaximumVertexRadius);assert.equal(b.vertexCount,2188);assert.equal(b.count,11592);
 for(const batch of [b,c,second]){const a=g.attributes.find(x=>x.vao===batch.vao&&x.loc===12);assert.equal(a.buffer,b.tb);assert.equal(a.stride,16);assert.equal(a.size,4);assert.equal(batch.vao.elements,b.eb);}
 assert(!Object.values(b.importedGeometry).includes(mesh)&&!Object.values(b.importedGeometry).includes(vertices)&&!Object.values(b.importedGeometry).includes(asset.tangents));assert.equal([...g.alive.values()].filter(x=>x==='buffer').length,6);return {vertices:2188,triangles:3864,sharedGeometryBuffers:3,independentInstanceBuffers:3,localRadius:b.radius};
});
check('all reference-release orders preserve surviving clones and delete each buffer exactly once',()=>{for(const order of [[0,1,2],[2,0,1],[1,2,0]]){const r=renderer(),m=material(),b=r.batch(geo(m),[actor()],13,true),list=[b,r.cloneImportedBatch(b,[actor()]),r.cloneImportedBatch(b,[])],shared=b.importedGeometry;for(let i=0;i<3;i++){assert(r.releaseImportedBatch(list[order[i]]));assert.equal(r.releaseImportedBatch(list[order[i]]),false);assert.equal(shared.refs,2-i);for(const survivor of list.filter(x=>x.importedGeometry))assert(r.importedBatchReady(survivor));}assert(shared.released);assert.equal(r.batches.length,0);assert.equal([...r.gl.alive.values()].filter(x=>x!=='program').length,0);assert.equal(m.textures.length,3);const again=r.batch(geo(m),[actor()],13,true);assert.notEqual(again.importedGeometry,shared);r.releaseImportedBatch(again);}return {releaseOrders:3,repeatedReleaseSafe:true,recreateAfterFinalRelease:true};});
check('buffer upload failures unwind owned objects and a later retry can succeed',()=>{for(const options of [{throwUpload:1},{throwUpload:2},{throwUpload:3},{throwUpload:4},{errorUpload:1},{errorUpload:3},{errorUpload:4}]){const r=renderer(options);assert.throws(()=>r.batch(geo(material()),[actor()],13,true));assert.equal(r.batches.length,0);assert.equal([...r.gl.alive.values()].filter(x=>x!=='program').length,0);const b=r.batch(geo(material()),[actor()],13,true);assert(r.importedBatchReady(b));r.releaseImportedBatch(b);}return {injectedFailures:7};});
check('incomplete assets and wrong owner cannot make a drawable or steal resource ownership',()=>{const r=renderer(),m=material();m.ready=false;assert.throws(()=>r.batch(geo(m),[actor()],13,true));m.ready=true;const b=r.batch(geo(m),[actor()],13,true),other=renderer();assert.throws(()=>other.cloneImportedBatch(b,[]));assert.equal(other.releaseImportedBatch(b),false);m.ready=false;assert.equal(r.importedBatchReady(b),false);assert.equal(r.surfaceProgram(b),null);r.releaseImportedBatch(b);return {notReadyHidden:true,crossRendererRejected:true};});
check('dedicated samplers use 11/12/13; colour and shadow receive identical motion amplitude',()=>{const r=renderer(),m=material(),b=r.batch(geo(m),[actor()],13,true),p=r.surfaceProgram(b);r.batchUniforms(p,b,{});r.batchUniforms(r.importedShadowProgram,b,{});for(const [name,value]of [['uImportedColor',11],['uImportedORM',12],['uImportedNormal',13]])assert(r.gl.uniforms.some(x=>x.name===name&&x.value===value));assert.deepEqual(r.gl.textures.filter(x=>'texture'in x).map(x=>x.unit),[11,12,13]);assert.deepEqual(r.gl.textures.filter(x=>'sampler'in x).map(x=>x.sampler),[null,null,null]);assert.deepEqual(r.gl.uniforms.filter(x=>x.name==='uImportedMotionAmplitude').map(x=>x.value),[.025,.025]);return {units:[11,12,13],motionUniforms:2};});
report.status=report.checks.every(c=>c.passed)?'passed-cpu-renderer-contract':'failed';report.summary={passed:report.checks.filter(c=>c.passed).length,failed:report.checks.filter(c=>!c.passed).length};const out=path.resolve(root,process.argv.find(x=>x.startsWith('--out='))?.slice(6)||'qa/parity/v01843-textured-fauna/renderer-contract.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,...report.summary,failures:report.checks.filter(c=>!c.passed),out},null,2));if(report.summary.failed)process.exitCode=1;
