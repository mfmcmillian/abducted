import { Billboard, BillboardMode, ColliderLayer, engine, Entity, GltfContainer, GltfNodeModifiers, Material, TextureWrapMode, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { ARENA_Y, ARENA_FLY_HEIGHT, CENTER } from '../layout'
import { ROOT } from './root'
const rings: Entity[] = []
let pulse: Entity, caption: Entity
let success = -1
export function createPastureVisuals() {
  const field = engine.addEntity()
  Transform.create(field, { parent: ROOT, position: Vector3.create(CENTER.x,ARENA_Y+.04,CENTER.z) })
  GltfContainer.create(field, { src:'models/pasture-detail.glb',visibleMeshesCollisionMask:ColliderLayer.CL_NONE,invisibleMeshesCollisionMask:ColliderLayer.CL_NONE })
  GltfNodeModifiers.create(field, { modifiers: [
    { path: 'Fence', material: { material: { $case: 'pbr', pbr: { texture: Material.Texture.Common({src:'images/pasture-wood.png',wrapMode:TextureWrapMode.TWM_REPEAT}), albedoColor:Color4.White(), roughness:0.95, metallic:0 } } } },
    { path: 'FlattenedCrop', material: { material: { $case: 'pbr', pbr: { texture: Material.Texture.Common({src:'images/pasture-earth.png',wrapMode:TextureWrapMode.TWM_REPEAT,tiling:{x:8,y:1}}), albedoColor:Color4.White(), roughness:1, metallic:0 } } } }
  ] })
  for(let i=0;i<6;i++) {
    const e=engine.addEntity(); rings.push(e)
    Transform.create(e,{parent:ROOT,scale:Vector3.Zero()})
    GltfContainer.create(e,{src:'models/beam-ring.glb',visibleMeshesCollisionMask:ColliderLayer.CL_NONE,invisibleMeshesCollisionMask:ColliderLayer.CL_NONE})
  }
  pulse=rings.pop()!
  caption=engine.addEntity()
  Transform.create(caption,{parent:ROOT,scale:Vector3.Zero()})
  Billboard.create(caption,{billboardMode:BillboardMode.BM_ALL})
  TextShape.create(caption,{text:'SPECIMEN SECURED',fontSize:1.5,textColor:Color4.create(.6,1,.8,1),outlineColor:Color4.Black(),outlineWidth:.15})
  engine.addSystem(dt=>{
    if(success<0)return
    success+=dt
    const k=Math.min(1,success/1.1),r=1+k*3
    Transform.getMutable(pulse).scale=Vector3.create(r,1,r)
    const c=Transform.getMutable(caption);c.position.y=ARENA_Y+3+k*2;c.scale=Vector3.create(1-k*.3,1-k*.3,1-k*.3)
    if(k>=1){success=-1;Transform.getMutable(pulse).scale=Vector3.Zero();c.scale=Vector3.Zero()}
  })
}
export function captureVisual(x:number,z:number){
  success=0
  Transform.getMutable(pulse).position=Vector3.create(x,ARENA_Y+.15,z)
  Transform.getMutable(caption).position=Vector3.create(x,ARENA_Y+3,z)
}
export function hidePastureBeam(){
  for(const e of rings)Transform.getMutable(e).scale=Vector3.Zero()
  if(pulse){Transform.getMutable(pulse).scale=Vector3.Zero();Transform.getMutable(caption).scale=Vector3.Zero();success=-1}
}
export function drawPastureBeam(x:number,z:number,time:number,state:string,radius:number){
  const live=state==='active'||state==='charging'
  for(let i=0;i<rings.length;i++){
    const tr=Transform.getMutable(rings[i])
    if(!live){tr.scale=Vector3.Zero();continue}
    const p=(time*.65+i/rings.length)%1
    const r=radius*(1-p*.72)
    tr.position=Vector3.create(x,ARENA_Y+.2+p*(ARENA_FLY_HEIGHT-1.8),z)
    tr.scale=Vector3.create(r,1,r)
  }
}
