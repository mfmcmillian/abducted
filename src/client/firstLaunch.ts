import { AudioSource, ColliderLayer, engine, Entity, GltfContainer, InputAction, inputSystem, MainCamera, Material, MeshRenderer, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ROOT } from './root'
import { hud, toast, zoomUi } from './ui'
import { completeOnboarding } from './onboarding'
import { tutorialEnding } from './tutorialEnding'
type Shot = { cow:Entity; hole:Entity; ring:Entity; speaker:Entity; camera:Entity; from:Vector3; end:Vector3; t:number; local:boolean; ownsCamera:boolean; finished:boolean; kudos:number; preview?:boolean }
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
  const cow=engine.addEntity(),hole=engine.addEntity(),ring=engine.addEntity(),camera=engine.addEntity(),speaker=engine.addEntity()
  for(const e of [cow,hole,ring,camera,speaker])Transform.create(e,{parent:ROOT,position:Vector3.clone(from)})
  Transform.getMutable(cow).scale=Vector3.create(1.6,1.6,1.6)
  GltfContainer.create(cow,{src:'models/cow.glb',visibleMeshesCollisionMask:ColliderLayer.CL_NONE,invisibleMeshesCollisionMask:ColliderLayer.CL_NONE})
  MeshRenderer.setSphere(hole)
  Material.setPbrMaterial(hole,{albedoColor:Color4.Black(),roughness:1,metallic:0})
  GltfContainer.create(ring,{src:'models/beam-ring.glb',visibleMeshesCollisionMask:ColliderLayer.CL_NONE,invisibleMeshesCollisionMask:ColliderLayer.CL_NONE})
  Transform.getMutable(hole).position=Vector3.clone(end);Transform.getMutable(hole).scale=Vector3.Zero()
  const rt=Transform.getMutable(ring);rt.position=Vector3.clone(end);rt.scale=Vector3.Zero();rt.rotation=Quaternion.fromEulerDegrees(65,0,0)
  VirtualCamera.create(camera,{defaultTransition:{transitionMode:VirtualCamera.Transition.Time(.7)}})
  const ownsCamera=local&&!zoomUi.active&&hud.mode==='hidden'&&!MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  const s:Shot={cow,hole,ring,camera,speaker,from,end,t:0,local,ownsCamera,finished:false,kudos,preview};shots.push(s)
  if(ownsCamera){
    const tr=Transform.getMutable(camera);tr.position=Vector3.add(from,Vector3.create(7,4,-7));tr.rotation=Quaternion.fromLookAt(tr.position,from)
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
    Transform.getMutable(s.hole).scale=Vector3.create(open*3,open*3,open*3);Transform.getMutable(s.ring).scale=Vector3.create(open*4,open*4,open*4)
    if(s.ownsCamera){
      const target=s.t<4?position:s.end
      const desired=Vector3.add(target,s.t<4?Vector3.create(8,4,-8):Vector3.create(10,5,-14))
      const tr=Transform.getMutable(s.camera);tr.position=Vector3.lerp(tr.position,desired,Math.min(1,dt*2));tr.rotation=Quaternion.fromLookAt(tr.position,target)
      zoomUi.hint=s.t<4?'YOUR COW IS HEADING INTO SPACE  |  E to skip':s.t<7.5?'THE BLACK HOLE CONSUMES THE COW  |  E to skip':s.preview?'PREVIEW ONLY  |  No rewards awarded':'+'+s.kudos+' KUDOS  |  Feed the black hole. Earn kudos.'
      if(s.t>=3&&!AudioSource.has(s.speaker))AudioSource.create(s.speaker,{audioClipUrl:'sounds/black-hole.mp3',playing:true,global:true,volume:.45})
    }
    if(s.t>=10){finish(s);for(const e of [s.cow,s.hole,s.ring,s.camera,s.speaker])engine.removeEntity(e);shots.splice(i,1)}
  }
}
