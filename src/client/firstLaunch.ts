import { AudioSource, ColliderLayer, engine, Entity, GltfContainer, InputAction, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { createHoleLook, HoleLook, updateHoleLook } from './blackHole'
import { ROOT } from './root'
import { firstDeliveryCamera, keepInSpace } from './spaceShot'
import { hud, toast, zoomUi } from './ui'
import { completeOnboarding } from './onboarding'
import { tutorialEnding } from './tutorialEnding'
/** the hole a first cow is delivered to is the one that passes the windows, at half the size */
const HOLE_SCALE=.5
type Shot = { cow:Entity; hole:Entity; look:HoleLook; speaker:Entity; camera:Entity; from:Vector3; end:Vector3; t:number; local:boolean; ownsCamera:boolean; finished:boolean; kudos:number; preview?:boolean }
const shots:Shot[]=[]
let installed=false
function finish(s:Shot){
  if(s.finished)return
  s.finished=true
  if(s.ownsCamera){
    if(MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity===s.camera){
      MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:undefined})
      zoomUi.active=false;zoomUi.hint=''
    }
    if(AudioSource.has(s.speaker))AudioSource.getMutable(s.speaker).playing=false
    s.ownsCamera=false
  }
  if(s.local&&!s.preview){completeOnboarding(true);tutorialEnding.reward=s.kudos;toast('+'+s.kudos+' KUDOS confirmed',5)}
}
export function firstLaunch(from:Vector3,end:Vector3,local:boolean,kudos:number,preview=false){
  const cow=engine.addEntity(),hole=engine.addEntity(),camera=engine.addEntity(),speaker=engine.addEntity()
  for(const e of [cow,hole,camera,speaker])Transform.create(e,{parent:ROOT,position:Vector3.clone(from)})
  Transform.getMutable(cow).scale=Vector3.create(1.6,1.6,1.6)
  GltfContainer.create(cow,{src:'models/cow.glb',visibleMeshesCollisionMask:ColliderLayer.CL_NONE,invisibleMeshesCollisionMask:ColliderLayer.CL_NONE})
  const look=createHoleLook(hole)
  Transform.getMutable(hole).position=Vector3.clone(end);Transform.getMutable(hole).scale=Vector3.Zero()
  VirtualCamera.create(camera,{defaultTransition:{transitionMode:VirtualCamera.Transition.Time(.7)}})
  const ownsCamera=local&&!zoomUi.active&&hud.mode==='hidden'&&!MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  const s:Shot={cow,hole,look,camera,speaker,from,end,t:0,local,ownsCamera,finished:false,kudos,preview};shots.push(s)
  if(ownsCamera){
    // filmed from outside the ship, among the stars, where spaceShot.ts allows a camera to stand
    const tr=Transform.getMutable(camera);tr.position=firstDeliveryCamera(end,false);tr.rotation=Quaternion.fromLookAt(tr.position,from)
    MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:camera});zoomUi.active=true;zoomUi.hint='FIRST DELIVERY  |  E to skip'
  }
  if(!installed){installed=true;engine.addSystem(update)}
}
function update(dt:number){
  for(let i=shots.length-1;i>=0;i--){
    const s=shots[i];s.t+=dt
    if(s.ownsCamera&&(inputSystem.isTriggered(InputAction.IA_PRIMARY,PointerEventType.PET_DOWN)||hud.mode!=='hidden'||MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity!==s.camera))finish(s)
    const fly=Math.min(1,s.t/4),progress=Math.max(0,Math.min(1,(s.t-4)/3.5))
    const near=Vector3.add(s.end,Vector3.create(0,0,-7))
    let position=Vector3.lerp(s.from,near,fly)
    if(s.t>=4){const r=(1-progress)*7,a=progress*Math.PI*4;position=Vector3.add(s.end,Vector3.create(Math.sin(a)*r,Math.sin(a*.5)*r*.35,-Math.cos(a)*r))}
    const cow=Transform.getMutable(s.cow);cow.position=position;cow.rotation=Quaternion.fromEulerDegrees(0,s.t*90,progress*260);const scale=1.6*(1-progress);cow.scale=Vector3.create(scale,scale,scale)
    const open=Math.max(0,Math.min(1,(s.t-3)/1.2))*Math.max(0,Math.min(1,(10-s.t)/2))
    const size=open*HOLE_SCALE;Transform.getMutable(s.hole).scale=Vector3.create(size,size,size);updateHoleLook(s.look,dt,s.end)
    if(s.ownsCamera){
      const target=s.t<4?position:s.end
      // The camera used to trail the cow by a fixed offset, which ended up behind the star wall looking at the world outside.
      const desired=firstDeliveryCamera(s.end,s.t>=4)
      const tr=Transform.getMutable(s.camera);tr.position=keepInSpace(Vector3.lerp(tr.position,desired,Math.min(1,dt*2)));tr.rotation=Quaternion.fromLookAt(tr.position,target)
      zoomUi.hint=s.t<4?'YOUR COW IS HEADING INTO SPACE  |  E to skip':s.t<7.5?'THE BLACK HOLE CONSUMES THE COW  |  E to skip':s.preview?'PREVIEW ONLY  |  No rewards awarded':'+'+s.kudos+' KUDOS  |  Feed the black hole. Earn kudos.'
      if(s.t>=3&&!AudioSource.has(s.speaker))AudioSource.create(s.speaker,{audioClipUrl:'sounds/black-hole.mp3',playing:true,global:true,volume:.45})
    }
    if(s.t>=10){finish(s);for(const e of [s.cow,s.camera,s.speaker])engine.removeEntity(e);engine.removeEntityWithChildren(s.hole);shots.splice(i,1)}
  }
}
