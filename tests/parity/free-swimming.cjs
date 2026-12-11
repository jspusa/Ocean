/* CPU integration checks for one continuous ocean; no GPU or browser stubs are
 * treated as visual evidence. Real terrain, collision and movement run here. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('src/'+name+'.js','utf8'),plain=x=>JSON.parse(JSON.stringify(x));
const nodes=new Map();function node(){const classes=new Set(),children=new Map();return {classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle(x,on){if(on)classes.add(x);else classes.delete(x);},contains:x=>classes.has(x)},addEventListener(){},append(){},querySelector(x){if(!children.has(x))children.set(x,node());return children.get(x);},querySelectorAll(){return []},style:{},textContent:'',innerHTML:''};}
const c=vm.createContext({console,document:{createElement:node,body:node()},active:true,modal:null,photoOpen:false,auto:false,follow:null,t:0,player:{p:[-24,-2,43],velocity:[0,0,0],yaw:Math.PI/2,pitch:0},settings:{speed:1,third:false,sensitivity:1},lookStick:[0,0],stick:[0,0],verticalInput:0,keys:new Set(),cameraCut:false,collisionNotice:0,renderer:{batches:[{sceneRole:'research-vessel',instances:[{p:[-24,0,43]}]}]},voyage:{state:{mode:'journey',completed:[],visited:[],features:{expedition:{guest:null}},resume:null},awaitingResume:false},safe:s=>s,toast(){},radio(){},setAutoUI(){},resetInput(){},closePanel(){},saveVoyage(){},currentOrder:()=>null});
c.document.getElementById=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};c.stopAuto=()=>{c.auto=false;c.follow=null;};c.startDive=()=>{c.active=true;};c.jumpTo=()=>{};c.renderMap=()=>{};
for(const name of ['engine','world','reef_detail','next_reef','individuals','open_world','trench','regions'])vm.runInContext(read(name),c,{filename:name+'.js'});
const abyssWorld=read('abyss_world');vm.runInContext(abyssWorld.slice(0,abyssWorld.indexOf('// Keep old chart')),c,{filename:'abyss-habitats.js'});
const app=read('app');for(const [from,to]of [['function collide(','function startDive('],['function lerpAngle(','function updateCamera(']])vm.runInContext(app.slice(app.indexOf(from),app.indexOf(to)),c);
const features={},states={};c.oceanFeatures={register:f=>{features[f.id]=f;states[f.id]=f.initial();},state:id=>states[id],addMenu(){},pointerCaptured:()=>false};
for(const name of ['navigation','deepsea'])vm.runInContext(read(name),c,{filename:name+'.js'});
features.navigation.init();features.deepsea.init();const get=s=>vm.runInContext(s,c),T=get('OceanTrench'),R=get('DeepseaRules'),deep=get('oceanDeepsea');let count=0;
function check(name,fn){fn();count++;console.log('PASS '+name);}
check('legacy journey saves have no boat radius or mooring unlock gates',()=>{const N=get('NavigationRules'),p=[240,-2,43];assert(N.moorings.every(m=>N.unlocked(m,c.voyage.state)));assert.deepEqual(plain(N.constrain(p,[-24,0,43])),p);assert.deepEqual(plain(c.collide(p.slice())),p);});
check('surface swimming crosses both old reef and trench boundaries continuously',()=>{for(const edge of [260,270,620]){const a=[edge-.01,-2,-90],b=[edge+.01,-2,-90];assert.deepEqual(plain(c.collide(b.slice(),a)),b);assert.deepEqual(plain(c.collide(a.slice(),b)),a);}assert.deepEqual(plain(c.collide([760,-2,-90])),[760,-2,-90]);});
check('the continental slope is continuous and agrees with the global collision floor',()=>{for(const z of [-300,-90,100]){assert(Math.abs(T.groundHeight(260,z)-get('trenchCoastalGround')(260,z))<.001);for(let x=260;x<900;x+=2.5){const y=T.groundHeight(x,z);assert(Number.isFinite(y));assert.equal(y,get('groundHeight')(x,z));}}assert(T.groundHeight(480,-90)<-3000);});
check('a deep swimmer can ascend to the surface without a deployment boundary',()=>{states.deepsea.deployed=false;c.player.p=[760,-700,-90];assert(deep.isActive());for(let y=-700;y<=-1;y+=3){const p=c.collide([760,y,-90]);assert(Math.abs(p[1]-y)<.0001);}c.player.p=[760,-2,-90];assert(!deep.isActive());});
check('seabed and the finite 1400m shelf still stop a descending swimmer',()=>{const floor=T.groundHeight(800,-150),p=c.collide([800,-7100,-150]);assert(Math.abs(p[1]-(floor+.82))<1e-7);const shelf=c.collide([763,-1415,-111],[763,-1390,-111]);assert(shelf[1]>-1402);assert(!get('OceanRegions').pointBlocked(shelf,.399));});
check('legacy and newly swum deep positions resume without a deployment flag',()=>{for(const p of [[-24,-2,43],[450,-800,-90],[766,-7000,-120]])assert(R.canResume(null,p));for(const p of [[901,-10,0],[760,-Infinity,-90],[760,-8000,-90],[760,-7000]])assert(!R.canResume(null,p));assert.equal(R.sanitize({deployed:true,station:'hadal',visited:['hadal']}).deployed,false);assert.deepEqual(plain(R.sanitize({station:'hadal',visited:['hadal']})).visited,['hadal']);});
check('real movement reaches and crosses the old reef edge',()=>{c.player.p=[258,-2,-90];c.player.velocity=[0,0,0];c.player.yaw=Math.PI/2;c.player.pitch=0;c.keys.add('KeyW');for(let i=0;i<180;i++)c.updatePlayer(1/60);c.keys.clear();assert(c.player.p[0]>270);assert(c.player.p[1]>-3);});
// The 3600m mud habitat now occupies the old 3500m speed-test neighbourhood.
// 4600m is an empty sample; the 5400–6600m movement interval also avoids
// the new 3600/5200m encounter slowdown envelopes while retaining 1200m/10s.
check('deep currents cross kilometres and slow beside small animals',()=>{assert(R.swimScale([760,-4600,-90])>60);assert(R.swimScale([776,-7000,-130])<3);c.player.p=[760,-5400,-90];c.player.velocity=[0,0,0];c.verticalInput=-1;for(let i=0;i<600;i++)c.updatePlayer(1/60);c.verticalInput=0;assert(c.player.p[1]<-6600);assert.equal(c.settings.speed,1);});
check('the current guide travels from the reef to the hadal station across observation stops',()=>{
 c.player.p=[-24,-2,43];c.player.velocity=[0,0,0];
 assert(deep.travel('hadal'));
 for(let frame=0;frame<18000&&deep.snapshot().travelTarget;frame++){
  c.updatePlayer(1/60);
  features.deepsea.afterCamera(1/60);
  if(deep.snapshot().guideMode==='observing')assert(deep.resumeTravel());
 }
 assert.equal(deep.snapshot().travelTarget,null);
 assert.deepEqual(plain(c.player.p),[766,-7000,-120]);
 assert(c.active);assert.equal(deep.snapshot().vehicle,false);assert(states.deepsea.visited.includes('hadal'));
});
check('currents release swimmers around every relocated deep animal habitat',()=>{for(const [id,habitat]of Object.entries(get('AbyssWorldRules.sites')))for(const home of habitat.homes){assert(R.swimScale(home)<3,id+' approach speed');assert(R.swimScale([home[0]+3,home[1],home[2]])<3,id+' observation envelope');}assert(R.swimScale([760,-4600,-90])>60,'empty water still permits long-distance swimming');});
check('offshore area names depend on actual position and depth rather than a distant reef or station',()=>{
 for(const [p,name]of [[[535,-38,-205],'外海大陸坡'],[[304,-216,-210],'大陸坡岩礁'],[[390,-680,-170],'深海中層'],[[465,-1450,-220],'深海'],[[640,-6600,-250],'海溝深處']])assert.equal(R.areaName(p),name);
 for(const station of T.stations)assert.equal(R.areaName(station.p),station.name);assert.equal(R.areaName([-24,-2,43]),null);assert.equal(R.areaName([NaN,-38,-205]),null);
});
vm.runInContext(app.slice(app.indexOf('function checkLandmarks('),app.indexOf('function updateHUD(')),c);
vm.runInContext(app.slice(app.indexOf('function takePhoto('),app.indexOf('function viewPhoto(')),c);
check('HUD, photographic caption and saved metadata agree across offshore depth layers',()=>{
 const captions=[],canvas={width:640,height:360,toDataURL:()=> 'data:image/jpeg;base64,fixture',getContext:()=>({drawImage(){},createLinearGradient:()=>({addColorStop(){}}),fillRect(){},fillText:text=>captions.push(text)})};
 c.document.createElement=type=>type==='canvas'?canvas:node();c.oceanAudio={cue(){}};c.oceanFeatures.call=()=>{};c.renderer.canvas={width:640,height:360};c.renderer.render=()=>{};c.updateCamera=()=>{};c.eye=[0,0,0];c.target=[0,0,-1];c.nextPhotoDate=()=>1234;c.setTimeout=()=>0;c.focusFish=null;c.lastArea=0;
 for(const p of [[535,-38,-205],[390,-680,-170],[465,-1450,-220]]){c.player.p=p.slice();c.t+=1;c.lastPhoto=0;c.checkLandmarks();features.deepsea.tick();const expected=R.areaName(p);assert.equal(nodes.get('areaName').textContent,expected);const photo=c.takePhoto();assert.equal(photo.area,expected);assert(captions.at(-2).includes(expected));features.deepsea.photoMetadata(photo);assert(photo.area.startsWith(expected+' · '));assert(photo.area.includes((-p[1]).toLocaleString()));}
});
console.log(count+' continuous swimming checks passed');
