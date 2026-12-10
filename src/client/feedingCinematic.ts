import { engine, Entity, InputAction, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { ROOT, toScene } from './root'
import { feedingCamera, keepInSpace } from './spaceShot'
import { hud, zoomUi } from './ui'

type FeedingShot = { camera: Entity; elapsed: number; duration: number; points: () => Vector3[]; cowCount: number; size: number }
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
/**
 * The shot is of the black hole, filmed from just outside the ship's windows with the star
 * wall behind it; the cows come to it. It used to frame the hole and every cow from far above,
 * which put the camera over the rim of the star set, or behind its wall, looking at the world
 * outside. The camera now only ever stands where spaceShot.ts allows.
 */
function frame(hole: Vector3, size: number) {
  return { target: hole, position: feedingCamera(hole, size) }
}
/**
 * Camera only. The shared cargo event remains responsible for cows and rewards.
 * `points()` returns the black hole's position first, then anything it is taking; an empty
 * list ends the shot. `size` is how much the hole has grown (1 = as new).
 */
export function startFeedingCinematic(duration: number, points: () => Vector3[], cowCount = 0, size = 1) {
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (shot || !player || toScene(player.position).y > 30 || hud.mode !== 'hidden' || zoomUi.active || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return
  const initial = points()
  if (!initial.length) return
  const camera = engine.addEntity(), view = frame(initial[0], size)
  Transform.create(camera, { parent: ROOT, position: view.position, rotation: Quaternion.fromLookAt(view.position, view.target) })
  VirtualCamera.create(camera, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(.8) } })
  shot = { camera, elapsed: 0, duration, points, cowCount, size }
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
  const view = frame(points[0], shot.size), tr = Transform.getMutable(shot.camera)
  // follows the hole along its sweep; easing between two allowed spots can cut a corner, so it is held in the zone
  tr.position = keepInSpace(Vector3.lerp(tr.position, view.position, Math.min(1, dt * 1.5)))
  tr.rotation = Quaternion.fromLookAt(tr.position, view.target)
  zoomUi.hint = shot.cowCount === 0 ? 'BLACK HOLE OPEN  |  No cows in orbit. Launch cows from the cargo bay.  |  E to skip' : points.length > 1 ? 'THE BLACK HOLE IS TAKING THE HERD  |  E to skip' : 'HERD DELIVERED  |  Returning to the dome  |  E to skip'
}
