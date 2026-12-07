import { engine, Entity, InputAction, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { ROOT, toScene } from './root'
import { hud, zoomUi } from './ui'

type FeedingShot = { camera: Entity; elapsed: number; duration: number; points: () => Vector3[]; cowCount: number }
let shot: FeedingShot | undefined
let installed = false
function finish() {
  if (!shot) return
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === shot.camera) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
    zoomUi.active = false
    zoomUi.hint = ''
  }
  engine.removeEntity(shot.camera)
  shot = undefined
}
function frame(points: Vector3[]) {
  const low = Vector3.clone(points[0]), high = Vector3.clone(points[0])
  for (const p of points) {
    low.x = Math.min(low.x, p.x); low.y = Math.min(low.y, p.y); low.z = Math.min(low.z, p.z)
    high.x = Math.max(high.x, p.x); high.y = Math.max(high.y, p.y); high.z = Math.max(high.z, p.z)
  }
  const target = Vector3.scale(Vector3.add(low, high), .5)
  const distance = Math.max(38, Vector3.distance(low, high) * 1.15)
  return { target, position: Vector3.add(target, Vector3.create(0, distance, distance * .5)) }
}
/** Camera only. The shared cargo event remains responsible for cows and rewards. */
export function startFeedingCinematic(duration: number, points: () => Vector3[], cowCount = 0) {
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (shot || !player || toScene(player.position).y > 30 || hud.mode !== 'hidden' || zoomUi.active || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return
  const initial = points()
  if (!initial.length) return
  const camera = engine.addEntity(), view = frame(initial)
  Transform.create(camera, { parent: ROOT, position: view.position, rotation: Quaternion.fromLookAt(view.position, view.target) })
  VirtualCamera.create(camera, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(.8) } })
  shot = { camera, elapsed: 0, duration, points, cowCount }
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
  zoomUi.active = true
  zoomUi.hint = 'FEEDING TIME  |  E to skip'
  if (!installed) { installed = true; engine.addSystem(update) }
}
function update(dt: number) {
  if (!shot) return
  shot.elapsed += dt
  if (shot.elapsed >= shot.duration || hud.mode !== 'hidden' || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity !== shot.camera || (shot.elapsed > .75 && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN))) { finish(); return }
  const points = shot.points()
  if (!points.length) { finish(); return }
  const view = frame(points), tr = Transform.getMutable(shot.camera)
  tr.position = Vector3.lerp(tr.position, view.position, Math.min(1, dt * 1.5))
  tr.rotation = Quaternion.fromLookAt(tr.position, view.target)
  zoomUi.hint = shot.cowCount === 0 ? 'BLACK HOLE OPEN  |  No cows in orbit. Launch cows from the cargo bay.  |  E to skip' : points.length > 1 ? 'THE BLACK HOLE IS TAKING THE HERD  |  E to skip' : 'HERD DELIVERED  |  Returning to the dome  |  E to skip'
}
