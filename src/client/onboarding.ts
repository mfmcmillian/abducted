import { tutorialEnding } from './tutorialEnding'
import { Billboard, BillboardMode, engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, VisibilityComponent, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { CARGO_BAY, CENTER, LAUNCHER, LAUNCH_PAD, SPAWN } from '../layout'
import { ROOT, toScene } from './root'
import { toast } from './ui'
export const onboarding = { stage: 'start' as 'start'|'pod'|'catch'|'cargo'|'launch'|'timed'|'done', completed:false, pendingCow:false, carrying:false }
export function startOnboarding() {
  tutorialEnding.active=false
  if(onboarding.carrying) { onboarding.stage='launch'; toast('Take your cow to the launcher and press E on the loading basket.',7); return }
  if(onboarding.stage==='cargo') { toast('Get close to a cargo cow and press E to pick it up.',7); return }
  onboarding.stage='pod'
  toast('Take the pod to the pasture. Catch a cow, bring it back, then launch it into the black hole.',10)
}
export function completeOnboarding(forceEnding = false) {
  if(onboarding.stage==='timed') return
  const wasGuided=forceEnding || !onboarding.completed || onboarding.stage==='launch' || onboarding.stage==='cargo'
  onboarding.completed=true; onboarding.pendingCow=false; onboarding.carrying=false; onboarding.stage=wasGuided?'timed':'done'
  tutorialEnding.active=wasGuided
}
export function finishTutorialHandoff() {
  tutorialEnding.active=false
  if(onboarding.stage==='timed') onboarding.stage='done'
}
export function tutorialPractice() { onboarding.stage='catch' }
export function tutorialCaught() { onboarding.stage='cargo'; onboarding.pendingCow=true }
export function tutorialAborted() { if(onboarding.stage==='catch') onboarding.stage='pod' }
export function syncTutorial(complete:boolean, granted:boolean) {
  onboarding.completed = onboarding.completed || complete
  if(granted || complete) onboarding.pendingCow=false
  // A late profile response must not cancel a guide the player explicitly started.
  if(onboarding.stage==='start') onboarding.stage=complete?'done':granted?'cargo':'start'
}
export function tutorialCarrying(carrying:boolean) {
  onboarding.carrying=carrying
  if(onboarding.stage==='cargo'&&carrying) onboarding.stage='launch'
  else if(onboarding.stage==='launch'&&!carrying) onboarding.stage='cargo'
}
export function createOnboardingGuide() {
  const label=engine.addEntity(),sign=engine.addEntity()
  Transform.create(label,{parent:ROOT,position:Vector3.create(SPAWN.x+5,3.3,SPAWN.z+3)})
  Transform.create(sign,{parent:ROOT})
  for(const e of [label,sign]) Billboard.create(e,{billboardMode:BillboardMode.BM_ALL})
  Transform.getMutable(label).scale = Vector3.create(1.25,1.25,1)
  MeshRenderer.setPlane(label)
  const badgeTexture = Material.Texture.Common({src:'images/tutorial-exclamation.png'})
  Material.setPbrMaterial(label, {texture:badgeTexture,emissiveTexture:badgeTexture,emissiveColor:Color3.White(),emissiveIntensity:1.2,albedoColor:Color4.White(),transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,roughness:1,metallic:0,castShadows:false})
  VisibilityComponent.create(label,{visible:true})
  TextShape.create(sign,{text:'',fontSize:1.5,textColor:Color4.create(1,.85,.15,1),outlineColor:Color4.Black(),outlineWidth:.15})
  const lights:Entity[]=[]
  for(let i=0;i<10;i++){
    const e=engine.addEntity();lights.push(e)
    Transform.create(e,{parent:ROOT,scale:Vector3.Zero()});MeshRenderer.setBox(e)
    Material.setPbrMaterial(e,{albedoColor:Color4.create(1,.75,.08,1),emissiveColor:Color3.create(1,.65,.05),emissiveIntensity:2})
  }
  let clock=0
  engine.addSystem(dt=>{
    clock+=dt
    Transform.getMutable(label).position.y=3.3+Math.sin(clock*2)*.08
    VisibilityComponent.getMutable(label).visible = !onboarding.completed
    const stage=onboarding.stage
    const target=(stage==='pod'||stage==='timed')?LAUNCH_PAD:stage==='cargo'?CARGO_BAY:stage==='launch'?LAUNCHER:null
    const player=Transform.getOrNull(engine.PlayerEntity)?.position
    const pos=player?toScene(player):CENTER
    const visible=target&&Math.abs(pos.y)<8
    TextShape.getMutable(sign).text=visible?(stage==='timed'?'NEXT: TIMED RUN\nSTEP INTO THE POD':stage==='pod'?'STEP INTO THE POD':stage==='cargo'?'GET NEAR A COW\nPRESS E TO PICK UP':'CARRY COW HERE\nPRESS E ON THE BASKET'):''
    if(target)Transform.getMutable(sign).position=Vector3.create(target.x,6,target.z)
    for(let i=0;i<lights.length;i++){
      const tr=Transform.getMutable(lights[i])
      if(!visible||!target){tr.scale=Vector3.Zero();continue}
      const k=(i+1)/(lights.length+1)
      tr.position=Vector3.create(pos.x+(target.x-pos.x)*k,.13,pos.z+(target.z-pos.z)*k)
      const pulse=.75+.25*Math.sin(clock*5-i*.6)
      tr.scale=Vector3.create(.45*pulse,.035,.45*pulse)
    }
  })
}
