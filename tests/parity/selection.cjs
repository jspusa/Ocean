/* Production observation, selection and ecology seams. Positions are test setup;
 * no knowledge or selected identity is fabricated in the behavior under test. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,'src',f),'utf8');
const elements=new Map(),classes=()=>{const set=new Set();return {add:(...xs)=>xs.forEach(x=>set.add(x)),remove:(...xs)=>xs.forEach(x=>set.delete(x)),contains:x=>set.has(x),toggle:(x,on)=>{if(on===undefined)on=!set.has(x);on?set.add(x):set.delete(x);return on;}}};
function node(id){if(!elements.has(id))elements.set(id,{id,style:{setProperty(k,v){this[k]=v}},classList:classes(),textContent:'',dataset:{},setAttribute(){},addEventListener(){},querySelector:()=>node(id+'circle'),getBoundingClientRect:()=>({left:0,top:0,width:1000,height:700}),append(){},prepend(child){child.parentElement=this}});return elements.get(id);}
let feature,stored,occluded=false,saves=0;
const c=vm.createContext({console,performance:{now:()=>100},window:{addEventListener(){}},active:true,modal:null,photoOpen:false,focusFish:null,focusSeconds:0,focusId:null,follow:null,auto:false,eye:[0,-5,0],player:{p:[0,-5,0],velocity:[0,0,0],yaw:0,pitch:0},renderer:{canvas:node('ocean'),fov:69},innerWidth:1000,innerHeight:700,persistent:{seen:[]},settings:{hints:true},voyage:{state:{},photoMode:false},document:{hidden:false,hasFocus:()=>true,body:{classList:classes()},addEventListener(){},getElementById:node,querySelectorAll:()=>[]},$:node,blocked:()=>occluded,saveVoyage:()=>saves++,setCount(){},log(){},toast(){},oceanAudio:{cue(){}},releaseMouseLook(){},stopAuto(){},keys:new Set(),stick:[0,0],verticalInput:0,collide:p=>p,dir:()=>[0,0,-1],oceanFeatures:{register:m=>feature=m,state:()=>stored,pointerCaptured:()=>false},matchMedia:()=>({matches:false}),safe:String});
vm.runInContext(read('engine.js')+'\n'+read('world.js')+'\n'+read('open_world.js').match(/const dolphinSpec=.*?\nSPECIES\.push\(dolphinSpec\);/s)[0]+'\n'+read('fauna.js')+'\n'+read('cetaceans.js')+'\n'+read('fauna_world.js'),c);
if(fs.existsSync(path.join(root,'src/selection.js')))vm.runInContext(read('selection.js'),c);
vm.runInContext(read('ecology.js'),c);
vm.runInContext(read('app.js').match(/function observe\(dt\)\{[\s\S]*?(?=\nfunction checkLandmarks)/)[0],c);
vm.runInContext(read('app.js').match(/function observeNearest\(\)\{[^\n]+/)[0]+'\n'+read('gamepad_ui.js')+'\n'+read('gamepad_pointer.js')+'\n'+read('voyage.js').match(/function disconnectGamepad\(\)\{[\s\S]*?(?=\nfunction initVoyage)/)[0],c);
const actors=vm.runInContext('life',c),eco=vm.runInContext('oceanEcology',c),selection=vm.runInContext('typeof oceanSelection===\'undefined\'?null:oceanSelection',c);
function fresh(){stored=feature.initial();feature.reset();actors.length=0;c.active=true;c.modal=null;c.photoOpen=false;c.focusFish=null;c.focusSeconds=0;c.focusId=null;c.follow=null;c.eye=[0,-5,0];c.player.p=[0,-5,0];c.persistent.seen=[];c.settings.hints=true;c.voyage.photoMode=false;c.voyage.gamepadButtons=[];c.pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};c.navigator={getGamepads:()=>[c.pad]};occluded=false;vm.runInContext('renderer.vp=mm(perspective(69*Math.PI/180,1000/700,.1,1000),lookAt(eye,V.add(eye,[0,0,-1])))',c);selection?.clear();}
function actor(uid='clown-001',p=[0,-5,-2],species=0){const f={uid,species,p:p.slice(),s:[1,1,1],yaw:0,pitch:0,bioSeed:1};actors.push(f);return f;}
function step(seconds){for(let i=0;i<Math.ceil(seconds/.1);i++){c.observe(.1);feature.tick(.1);}}
let count=0;function check(name,fn){fresh();fn();count++;console.log('PASS '+name);}
check('A central unselected animal cannot reveal a name or earn discovery',()=>{actor();step(3);assert.equal(c.focusFish,null);assert.deepEqual([...c.persistent.seen],[]);assert.deepEqual(Object.keys(stored.field),[]);assert(node('focusCard').classList.contains('hidden'));});
check('An explicit screen pick observes the actual UID and preserves existing ecology credit',()=>{const f=actor();assert.equal(selection.pick(500,350),f);assert(selection.select(f.uid,'pointer'));step(1.6);assert.equal(c.focusFish,f);assert(c.persistent.seen.includes('clown'));assert.equal(eco.knowledge(stored.field.clown),1);assert(stored.individuals[f.uid].seconds>=1.2);});
check('Hover never selects or accumulates knowledge',()=>{actor();selection.hover(500,350);step(3);assert.equal(selection.target(),null);assert.equal(c.focusFish,null);assert.deepEqual([...c.persistent.seen],[]);});
// Drive the canvas listeners installed by setupControls, with a browser-like
// lock transition between the acquisition click and the observation click.
function canvasInput(run) {
 const app=read('app.js'),canvas=node('ocean'),handlers=new Map();
 const bindings=app.slice(app.indexOf(' let lookGesture=null;'),app.indexOf(" window.addEventListener('keydown',event=>{if(event.code!=='Escape'"));
 const originalAdd=canvas.addEventListener;
 canvas.addEventListener=(type,fn)=>handlers.set(type,fn);
 canvas.requestPointerLock=()=>{};
 c.inputCleanup=[];
 let requests=0;
 c.lockMouseLook=()=>{requests++;};
 c.mouseLookUnavailable=()=>{};
 try{
  vm.runInContext('(function(){'+bindings+'})()',c);
  run((type,overrides={})=>handlers.get(type)({type,pointerId:1,pointerType:'mouse',clientX:760,clientY:350,button:0,...overrides}),()=>requests);
 }finally{
  canvas.addEventListener=originalAdd;
  delete canvas.requestPointerLock;delete c.document.pointerLockElement;c.settings.lookLock=false;
 }
}
check('Free mouse-look acquires lock first and the next primary click observes the central actor',()=>{
 const center=actor('clown-001',[0,-5,-4]);actor('clown-002',[2,-5,-4]);c.settings.lookLock=true;
 canvasInput((send,requests)=>{
  send('pointerdown');send('pointerup');assert.equal(requests(),1);assert.equal(selection.target(),null);
  c.document.pointerLockElement=node('ocean');
  send('pointerdown',{button:2});send('pointerup',{button:2});assert.equal(selection.target(),null);
  send('pointerdown');send('pointerup');assert.equal(selection.target(),center);assert.equal(requests(),1);
  assert.equal(selection.snapshot().source,'pointer');assert.deepEqual([...c.persistent.seen],[]);
 });
});
check('Leaving the canvas clears the stale hover aim before keyboard observation',()=>{
 const center=actor('clown-001',[0,-5,-4]),side=actor('clown-002',[2,-5,-4]);
 canvasInput(send=>{
  send('pointermove');c.observeNearest();assert.equal(selection.target(),side);
  send('pointerleave');c.observeNearest();assert.equal(selection.target(),center);
 });
});
check('Gamepad B explicitly picks the central animal despite an older pointer over another UID',()=>{const center=actor('clown-001',[0,-5,-4]),side=actor('clown-002',[2,-5,-4]),before=JSON.stringify(c.player);assert.equal(selection.pick(760,350),side);selection.hover(760,350);c.pollGamepad();assert.equal(selection.target(),null);c.pad.buttons[1].pressed=true;c.pollGamepad();assert.equal(selection.target(),center);assert.equal(selection.snapshot().source,'key');assert.equal(JSON.stringify(c.player),before);});
check('Holding gamepad B cannot silently retarget and releasing it preserves pointer-based keyboard selection',()=>{const first=actor('clown-001',[0,-5,-4]),second=actor('clown-002',[2,-5,-4]);selection.hover(760,350);c.pad.buttons[1].pressed=true;c.pollGamepad();assert.equal(selection.target(),first);first.p=[2,-5,-4];second.p=[0,-5,-4];for(let i=0;i<10;i++)c.pollGamepad();assert.equal(selection.target(),first);c.pad.buttons[1].pressed=false;c.pollGamepad();c.pad.buttons[1].pressed=true;c.pollGamepad();assert.equal(selection.target(),second);c.observeNearest();assert.equal(selection.target(),first);assert.equal(selection.snapshot().source,'key');});
check('Gamepad B over empty central water clears an earlier selection instead of following the stale pointer',()=>{const side=actor('clown-002',[2,-5,-4]);selection.hover(760,350);assert(selection.select(side.uid,'pointer'));assert.equal(selection.pick(500,350),null);c.pad.buttons[1].pressed=true;c.pollGamepad();assert.equal(selection.target(),null);step(2);assert.equal(c.focusFish,null);assert(node('focusCard').classList.contains('hidden'));assert.deepEqual([...c.persistent.seen],[]);});
check('Gamepad B uses the current canvas centre after layout changes while point selection stays at the point',()=>{const canvas=node('ocean'),oldBounds=canvas.getBoundingClientRect,center=actor('clown-001',[0,-5,-4]),side=actor('clown-002',[2,-5,-4]);canvas.getBoundingClientRect=()=>({left:23,top:31,width:390,height:844});try{assert.equal(selection.pick(318,453),side);selection.hover(318,453);c.pad.buttons[1].pressed=true;c.pollGamepad();assert.equal(selection.target(),center);assert.equal(selection.pick(318,453),side);assert(selection.select(side.uid,'pointer'));assert.equal(selection.target(),side);assert.equal(selection.snapshot().source,'pointer');}finally{canvas.getBoundingClientRect=oldBounds;}});
check('A selected animal never silently changes to another nearby animal',()=>{const a=actor(),b=actor('clown-002',[.2,-5,-2]);selection.select(a.uid);a.p=[0,-5,-80];step(2);assert.equal(selection.target(),null);assert.equal(c.focusFish,null);assert(!stored.individuals[b.uid]);});
check('Switching two same-species UIDs resets unfinished observation',()=>{const a=actor(),b=actor('clown-002',[.2,-5,-2]);selection.select(a.uid);step(.7);selection.select(b.uid);step(.6);assert(!c.persistent.seen.includes('clown'));assert.equal(c.focusId,b.uid);});
check('Disabled hints do not disable intentional discovery',()=>{const f=actor();c.settings.hints=false;selection.select(f.uid);step(1.6);assert(c.persistent.seen.includes('clown'));});
check('Absent, hidden, occluded, distant and counterfeit actors are rejected',()=>{const f=actor();f.ecologyPresent=false;assert(!selection.select(f.uid));f.ecologyPresent=true;f.faunaVisibility=.5;assert(!selection.select(f.uid));f.faunaVisibility=1;occluded=true;assert(!selection.select(f.uid));occluded=false;f.p=[0,-5,-80];assert(!selection.select(f.uid));f.p=[0,-5,-2];assert(!selection.select('clown-999'));selection.select(f.uid);actors.splice(0,1,{...f});assert.equal(selection.target(),null);});
check('A selected target survives a panel without accruing dwell',()=>{const f=actor();selection.select(f.uid);step(.6);c.modal='camera';step(2);assert(!c.persistent.seen.includes('clown'));assert.equal(selection.target(),f);c.modal=null;step(.7);assert(!c.persistent.seen.includes('clown'));});
check('Interaction controls do not auto-target an unselected neighbour',()=>{const f=actor();feature.tick(.2);assert.equal(eco.snapshot().target,null);assert(!eco.beginGesture(500,350));selection.select(f.uid);c.observe(.1);eco.setTool('pet');assert(eco.beginGesture(500,350));eco.endGesture(true);});
check('Explicit picking never changes the diver position or camera direction',()=>{const f=actor(),before=JSON.stringify(c.player);selection.select(f.uid);assert.equal(JSON.stringify(c.player),before);});
check('Short tap and an out-and-back drag are classified differently',()=>{const r=vm.runInContext('SelectionRules',c);let g=r.begin(1,10,20,0,'mouse');r.move(g,13,22);assert(r.tap(g,200));g=r.begin(1,10,20,0,'touch');r.move(g,60,20);r.move(g,10,20);assert(!r.tap(g,200));g=r.begin(1,10,20,0,'touch');assert(!r.tap(g,900));g.cancelled=true;assert(!r.tap(g,100));});
check('Clearing and resetting cannot erase saved knowledge or serialize a selection',()=>{const f=actor();selection.select(f.uid);step(2);const before=JSON.stringify(stored);selection.clear();assert.equal(selection.target(),null);assert.equal(JSON.stringify(stored),before);feature.reset();assert.equal(JSON.stringify(stored),before);assert(!JSON.stringify(stored).includes('selectedUID'));});
check('Research vehicle leaves the existing partner in shallow water and preserves its record',()=>{const f=actor('dolphin-001',[0,-5,-2],11);stored.individuals[f.uid]={trust:24,seconds:6,strokes:0,feeds:0};assert(eco.befriend(f.uid));const saved=JSON.stringify(stored);c.oceanDeepsea={isActive:()=>true};try{c.player.p=[760,-7000,0];for(let i=0;i<100;i++)eco.afterLife(i*.1);assert.deepEqual([...f.p],[0,-5,-2]);assert.equal(JSON.stringify(stored),saved);assert(!eco.whistle());assert.equal(eco.snapshot().partnerPosition,undefined);}finally{delete c.oceanDeepsea;}});
check('The production HUD reads real 7000m depth and the research-vehicle label',()=>{c.localStorage={getItem:()=>null,setItem(){}};c.window={};c.paintIndividualUI=()=>{};c.timeText=()=>"00:00";c.diveSeconds=0;c.OceanTrench={};c.oceanDeepsea={isActive:()=>true};vm.runInContext(read('app.js').match(/const oceanDiveUI=\(\(\)=>\{[\s\S]*?(?=\nfunction setupControls)/)[0],c);vm.runInContext(read('app.js').match(/function updateHUD\(\)\{[\s\S]*?(?=\nfunction applyVisualSettings)/)[0],c);c.player.p=[760,-7000,0];vm.runInContext("oceanDiveUI.setVehicleLabel('研究潛航');updateHUD()",c);assert.equal(node('depth').textContent,'7000');assert.equal(node('airStatus').textContent,'研究潛航');assert(Number.parseFloat(node('depthFill').style.height)<100);delete c.OceanTrench;});
console.log(count+' selection behavior checks passed ('+saves+' saves)');
