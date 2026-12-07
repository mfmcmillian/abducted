import { AudioSource, Billboard, BillboardMode, engine, Entity, Material, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { CENTER, DOME_RADIUS } from '../layout'
import { CLASSIFICATIONS } from '../shared/classification'
import { ROOT, toScene } from './root'
import { isRadioPlaying } from './radio'
import { tourRunning } from './tour'
import { zoomUi } from './ui'

let active: { cow: Entity; root: Entity; label: Entity; audio: Entity; children: Entity[]; variant: number; t: number; moo: boolean; said: boolean } | null = null
let installed = false
function nearby() {
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!p) return false
  const local = toScene(p)
  return Math.abs(local.y) < 14 && Math.hypot(local.x - CENTER.x, local.z - CENTER.z) < DOME_RADIUS
}
function clear() {
  if (!active) return
  for (const e of [...active.children, active.label, active.audio, active.root]) engine.removeEntity(e)
  active = null
}
export function startClassification(cow: Entity, variant: number) {
  if (!Number.isInteger(variant) || !CLASSIFICATIONS[variant] || !nearby()) return
  clear()
  const root = engine.addEntity()
  Transform.create(root, { parent: ROOT })
  Billboard.create(root, { billboardMode: BillboardMode.BM_ALL })
  const children: Entity[] = []
  for (const [x,y,sx,sy] of [[-2.5,0,0.06,3.5],[2.5,0,0.06,3.5],[0,1.75,5,0.06],[0,-1.75,5,0.06]]) {
    const e = engine.addEntity(); children.push(e)
    Transform.create(e, { parent: root, position: Vector3.create(x,y,0), scale: Vector3.create(sx,sy,0.04) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(0.4,1,0.7,1), emissiveColor: Color3.create(0.4,1,0.7), emissiveIntensity: 2 })
  }
  const label = engine.addEntity()
  Transform.create(label, { parent: root, position: Vector3.create(0,2.6,0) })
  TextShape.create(label, { text: 'IDENTIFYING OBJECT...', fontSize: 2.5, textColor: Color4.White(), outlineColor: Color4.Black(), outlineWidth: 0.15 })
  const audio = engine.addEntity()
  Transform.create(audio, { parent: ROOT })
  active = { cow, root, label, audio, children, variant, t: 0, moo: false, said: false }
  if (!installed) { installed = true; engine.addSystem(update) }
}
function update(dt: number) {
  const a = active
  if (!a) return
  const cow = Transform.getOrNull(a.cow)
  if (!cow || !nearby()) return clear()
  a.t += dt
  Transform.getMutable(a.root).position = Vector3.clone(cow.position)
  const quiet = isRadioPlaying() || tourRunning() || zoomUi.active
  if (quiet && AudioSource.has(a.audio)) AudioSource.getMutable(a.audio).playing = false
  if (a.t >= 1.3 && !a.moo) {
    a.moo = true
    if (!quiet) AudioSource.createOrReplace(a.audio, { audioClipUrl: 'sounds/moo-1.mp3', playing: true, global: true, volume: 0.65 })
  }
  if (a.t >= 3.2 && !a.said) {
    a.said = true
    TextShape.getMutable(a.label).text = CLASSIFICATIONS[a.variant] + '\nCASE CLOSED'
    if (!quiet) AudioSource.createOrReplace(a.audio, { audioClipUrl: 'sounds/incidents/classification-' + a.variant + '.mp3', playing: true, global: true, volume: 0.85 })
  }
  if (a.t >= 9) clear()
}
