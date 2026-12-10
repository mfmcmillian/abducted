const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');
let next=10,main={},skip=false,updates=[],removed=[];const transforms=new Map([[1,{position:{x:96,y:11,z:96}}]]);
const v={clone:p=>({...p}),add:(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),scale:(a,n)=>({x:a.x*n,y:a.y*n,z:a.z*n}),distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),create:(x,y,z)=>({x,y,z}),lerp:(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})};
const ui={hud:{mode:'hidden'},zoomUi:{active:false,hint:''}};
// the real camera placement (tests/space-shots.cjs proves where it may stand)
const spaceShot=require('./lib/load.cjs').sandbox().load('src/client/spaceShot.ts',{'@dcl/sdk/math':{Vector3:v},'../layout':'src/layout.ts'});
const ecs={engine:{PlayerEntity:1,CameraEntity:2,addEntity:()=>next++,removeEntity:e=>removed.push(e),addSystem:f=>updates.push(f)},Transform:{getOrNull:e=>transforms.get(e),create:(e,t)=>transforms.set(e,t),getMutable:e=>transforms.get(e)},MainCamera:{getOrNull:()=>main,createOrReplace:(e,c)=>main=c},VirtualCamera:{create:()=>{},Transition:{Time:()=>({})}},InputAction:{IA_PRIMARY:1},PointerEventType:{PET_DOWN:1},inputSystem:{isTriggered:()=>skip}};
const output={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/client/feedingCinematic.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:output,require:n=>n.endsWith('/ecs')?ecs:n.endsWith('/math')?{Vector3:v,Quaternion:{fromLookAt:()=>({})}}:n==='./root'?{ROOT:3,toScene:p=>({...p,y:p.y-10})}:n==='./spaceShot'?spaceShot:ui});
const points=()=>[{x:60,y:14,z:100},{x:140,y:6,z:90}];
ui.hud.mode='playing';output.startFeedingCinematic(26,points);assert.equal(next,10);ui.hud.mode='hidden';
output.startFeedingCinematic(26,points);assert.equal(ui.zoomUi.active,true);assert.equal(updates.length,1);
{const cam=transforms.get(10).position,r=Math.hypot(cam.x-96,cam.z-96),hole=Math.hypot(60-96,100-96);assert.ok(r>31.5&&r<61&&cam.y<28,'the camera stands among the stars, between the ship and the star wall: '+JSON.stringify(cam));assert.ok(r<=hole||r<35,'on the ship side of the hole')}
updates[0](26);assert.equal(ui.zoomUi.active,false);assert.equal(main.virtualCameraEntity,undefined);
output.startFeedingCinematic(26,points);skip=true;updates[0](1);assert.equal(ui.zoomUi.active,false);skip=false;
output.startFeedingCinematic(26,points);main={virtualCameraEntity:999};updates[0](.1);assert.equal(main.virtualCameraEntity,999);assert.equal(removed.length,3);
console.log('PASS: run exclusion, full duration, skip restoration, camera takeover safety and entity cleanup');

assert.match(fs.readFileSync("src/client/cargo.ts","utf8"), /setHum\(0\.9\)[\s\S]*?\{\s*const pass = hole/);
