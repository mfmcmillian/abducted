import { AudioSource, ColliderLayer, engine, Entity, GltfContainer, InputAction, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { createHoleLook, HoleLook, updateHoleLook } from './blackHole'
import { launcherShot } from './cargo'
import { t } from './i18n'
import { ROOT } from './root'
import { playGlobal, SFX } from './sfx'
import { firstDeliveryCamera, keepInSpace, VOLLEY, volleyCow, volleyHole, volleyModels, volleySeconds, volleyTaken, volleyView } from './spaceShot'
import { hud, zoomUi } from './ui'

/**
 * The volley: FEED THE BLACK HOLE on the results screen, and LAUNCH ALL COWS on the ship's dock
 * (client/game.ts). The cows leave the launcher a beat apart and a black hole, opened for them out
 * past the glass, takes every one. It is the pay-off of a round: nobody walks anywhere for it.
 *
 * The server has already taken the cows and paid for them when this starts (kudosServer.ts
 * feedVolley), so the shot is only a picture: E or F cuts it short and nothing is lost. However
 * many cows the round caught, VOLLEY.models of them are drawn, and the line at the foot of the
 * screen counts all of them in.
 *
 * It is filmed the way the first delivery is (firstLaunch.ts): from among the stars, on the ship's
 * side of the hole, where spaceShot.ts lets a camera stand. The timing and the cows' paths are
 * there too (volleyCow and the rest), so tests/space-shots.cjs can trace the whole shot.
 */

const COW_SCALE = 1.6
/** Seconds into the shot before a press cuts it short: the press that started it is not that press. */
const SKIP_AFTER = 0.6

interface Shot {
  cows: Entity[]
  /** which of the cows have left the launcher (each makes its sound once) */
  left: boolean[]
  hole: Entity
  look: HoleLook
  camera: Entity
  speaker: Entity
  from: Vector3
  end: Vector3
  t: number
  total: number
  count: number
  kudos: number
  /** false once whatever the shot belongs to (the results screen, the deck) has gone: the shot ends */
  live: () => boolean
  done: () => void
}

let shot: Shot | null = null
let installed = false

/** A volley has the screen. */
export const volleyBusy = () => shot !== null

/**
 * Fire `count` cows (`golden` of them golden) at the black hole and call `done` when the shot is
 * over or cut short. False, and nothing happens, when something else has the camera. `live` is
 * asked every frame: the shot ends when it says no (by default, when the results it was fed from have gone).
 */
export function startVolley(count: number, golden: number, kudos: number, done: () => void, live: () => boolean = () => hud.mode === 'feeding'): boolean {
  if (shot || zoomUi.active || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return false
  const { from, end } = launcherShot()
  const models = volleyModels(count)
  // the golden ones go last, where they are seen best
  const gold = Math.min(models, Math.max(0, golden))
  const cows: Entity[] = []
  for (let i = 0; i < models; i++) {
    const cow = engine.addEntity()
    Transform.create(cow, { parent: ROOT, position: Vector3.clone(from), scale: Vector3.Zero() })
    GltfContainer.create(cow, { src: i >= models - gold ? 'models/cow-gold.glb' : 'models/cow.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
    cows.push(cow)
  }
  const hole = engine.addEntity()
  Transform.create(hole, { parent: ROOT, position: Vector3.clone(end), scale: Vector3.Zero() })
  const look = createHoleLook(hole)
  const camera = engine.addEntity()
  const at = firstDeliveryCamera(end, false)
  Transform.create(camera, { parent: ROOT, position: at, rotation: Quaternion.fromLookAt(at, from) })
  VirtualCamera.create(camera, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.5) } })
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
  const speaker = engine.addEntity()
  Transform.create(speaker, { parent: ROOT, position: Vector3.clone(end) })
  AudioSource.create(speaker, { audioClipUrl: SFX.blackHole, playing: true, loop: false, global: true, volume: 0.45 })
  zoomUi.active = true
  shot = { cows, left: cows.map(() => false), hole, look, camera, speaker, from, end, t: 0, total: volleySeconds(models), count, kudos, live, done }
  caption(shot)
  if (!installed) {
    installed = true
    engine.addSystem(update)
  }
  return true
}

/** The line at the foot of the screen: the cows counted in, then what they paid. */
function caption(s: Shot) {
  const taken = volleyTaken(s.count, s.cows.length, s.t)
  zoomUi.hint = taken < s.count
    ? t('FEEDING TIME  ·  {0} of {1}  |  E to skip', taken, s.count)
    : s.count === 1 ? t('1 COW FED  ·  +{0} KUDOS', s.kudos) : t('{0} COWS FED  ·  +{1} KUDOS', s.count, s.kudos)
}

function finish(s: Shot) {
  shot = null
  // the camera goes back only if it is still ours: whatever took it meanwhile keeps it
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === s.camera) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
  zoomUi.active = false
  zoomUi.hint = ''
  for (const e of [...s.cows, s.camera, s.speaker]) engine.removeEntity(e)
  engine.removeEntityWithChildren(s.hole)
  s.done()
}

function update(dt: number) {
  const s = shot
  if (!s) return
  s.t += dt
  const cut = s.t > SKIP_AFTER && (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN) || inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN))
  // over, cut short, or what it belongs to has gone (the pilot fell out of the pasture, or left the deck) or lost the camera
  if (cut || s.t >= s.total || !s.live() || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity !== s.camera) return finish(s)

  for (let i = 0; i < s.cows.length; i++) {
    const at = volleyCow(s.from, s.end, i, s.t)
    const cow = Transform.getMutable(s.cows[i])
    if (!at) {
      cow.scale = Vector3.Zero()
      continue
    }
    if (!s.left[i]) {
      s.left[i] = true
      // every other cow: fourteen launches a fifth of a second apart are a drum roll, not a launcher
      if (i % 2 === 0) playGlobal(SFX.launch, 0.3, 0.9 + (i % 5) * 0.04)
    }
    cow.position = at.position
    cow.rotation = Quaternion.fromEulerDegrees(s.t * 140 + i * 40, s.t * 90 + i * 70, i * 25)
    cow.scale = Vector3.create(COW_SCALE * at.size, COW_SCALE * at.size, COW_SCALE * at.size)
  }
  const open = volleyHole(s.t, s.total)
  Transform.getMutable(s.hole).scale = Vector3.create(open, open, open)
  updateHoleLook(s.look, dt, s.end)

  const view = volleyView(s.from, s.end, s.t)
  const tr = Transform.getMutable(s.camera)
  tr.position = keepInSpace(Vector3.lerp(tr.position, firstDeliveryCamera(s.end, view.closing), Math.min(1, dt * 2)))
  tr.rotation = Quaternion.fromLookAt(tr.position, view.target)
  caption(s)
}
