import { AudioSource, engine, Entity, InputAction, InputModifier, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CARGO_BAY, CENTER, GREETER, LAUNCH_PAD, LAUNCHER, LEADERBOARD } from '../layout'
import { ROOT } from './root'
import { t } from './i18n'
import { earthPosition } from './space'
import { subtitle, toast, zoomUi } from './ui'

/**
 * The ship's tour: the camera glides from station to station while the
 * ship explains why it is here (the black hole is hungry), what it came for (cows) and what to do
 * about arrivals that are not cattle (report them). Scripted camera on a VirtualCamera parented to ROOT, voice lines in
 * sounds/tour-*.mp3 (ElevenLabs, alien-processed), subtitles via toast. E skips the whole thing.
 */

type Stop = { cam: Vector3; look: Vector3; drift: Vector3; voice: string; text: string; seconds: number }

const TRANSITION = 2.4 // seconds gliding between stops
const PAUSE = 0.6 // breath after each line

/** Camera pulled back from a wall station toward the dome centre. */
function wall(station: Vector3, dist: number, height: number, lookY: number, side = 0): { cam: Vector3; look: Vector3 } {
  const dx = CENTER.x - station.x, dz = CENTER.z - station.z
  const len = Math.sqrt(dx * dx + dz * dz)
  const ux = dx / len, uz = dz / len
  // side: slide the camera along the wall (perpendicular to the inward direction)
  return {
    cam: Vector3.create(station.x + ux * dist - uz * side, height, station.z + uz * dist + ux * side),
    look: Vector3.create(station.x, lookY, station.z)
  }
}

function stop(pose: { cam: Vector3; look: Vector3 }, drift: Vector3, index: number, text: string, seconds: number): Stop {
  return { ...pose, drift, voice: `sounds/tour-${String(index).padStart(2, '0')}.mp3`, text, seconds }
}

/** the tour starts and ends on the crew guide by the door */
const COW = GREETER

function buildStops(): Stop[] {
  const earth = earthPosition()
  return [
    stop({ cam: Vector3.create(COW.x - 4.5, 2.4, COW.z - 3.5), look: Vector3.create(COW.x, 1.5, COW.z) }, Vector3.create(1.2, 0.2, 0.6), 0,
      "Crew induction. Stay inside the marked floor. The recording will identify each station.", 5.92),
    stop({ cam: Vector3.create(CENTER.x + 8, 9, CENTER.z + 10), look: Vector3.create(CENTER.x - 4, 2, CENTER.z - 14) }, Vector3.create(-6, 1, 0), 1,
      "Containment is outside the observation glass. Feed cycles are automatic. Do not approach the glass during a discharge.", 7.76),
    stop({ cam: Vector3.create(CENTER.x, 5, CENTER.z), look: Vector3.create(earth.x, earth.y, earth.z) }, Vector3.create(0, 1.5, 0), 2,
      "Collection area: Earth. The transfer system is calibrated for cattle. Report any other arrivals to cargo control.", 7.60),
    stop(wall(LAUNCH_PAD, 15, 5, 4.5, 3), Vector3.create(-3, 1, 0), 3,
      "Enter the pod to reach the pasture. Fly over a cow and hold the beam on it until the transfer completes.", 5.84),
    stop(wall(CARGO_BAY, 11, 4, 1.2, 2), Vector3.create(-2.5, 0.3, 0), 4,
      "Collected cattle arrive here. Carry one to the launcher. Keep the passage clear.", 5.28),
    stop(wall(LAUNCHER, 12, 4.5, 3, -3), Vector3.create(2, 2, 0), 5,
      "Launch cattle through the observation field. Kudos are credited when containment takes the cargo. Check your display for the next feed cycle.", 8.48),
    stop(wall(LEADERBOARD, 12, 5, 5), Vector3.create(1.5, 0.5, 0), 6,
      "The board records completed collection runs. Return to the pod when you are ready.", 5.04),
    stop({ cam: Vector3.create(COW.x - 5, 2.6, COW.z - 2), look: Vector3.create(COW.x, 1.5, COW.z) }, Vector3.create(1.5, 0, 1), 11,
      "Induction complete. Return-channel maintenance remains in progress. Do not reconnect equipment marked out of service.", 6.96)
  ]
}

let camera: Entity
type Tour = { stops: Stop[]; index: number; t: number; from: { cam: Vector3; look: Vector3 }; said: boolean }
let tour: Tour | null = null
let voice: Entity // dedicated speaker so a long line is never cut off by the SFX pool

function setPlayerLocked(locked: boolean) {
  if (locked) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  else if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
}

export const tourRunning = () => tour !== null

export function initTour() {
  camera = engine.addEntity()
  Transform.create(camera, { parent: ROOT, position: Vector3.create(0, -100, 0) })
  VirtualCamera.create(camera, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.8) } })
  voice = engine.addEntity()
  Transform.create(voice, { parent: ROOT })
  engine.addSystem(tourSystem)
}

export function startTour() {
  if (tour) return
  const stops = buildStops()
  const cam = Transform.get(engine.CameraEntity)
  const start = { cam: Vector3.subtract(cam.position, Transform.get(ROOT).position), look: Vector3.add(Vector3.subtract(cam.position, Transform.get(ROOT).position), Vector3.rotate(Vector3.Forward(), cam.rotation)) }
  tour = { stops, index: 0, t: 0, from: start, said: false }
  const tr = Transform.getMutable(camera)
  tr.position = start.cam
  tr.rotation = Quaternion.fromLookAt(start.cam, start.look)
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
  setPlayerLocked(true)
  zoomUi.active = true
  zoomUi.white = 0
  zoomUi.hint = t('E to skip the tour')
}

function endTour() {
  if (!tour) return
  tour = null
  if (AudioSource.has(voice)) AudioSource.getMutable(voice).playing = false
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
  setPlayerLocked(false)
  zoomUi.active = false
  zoomUi.hint = ''
  subtitle('')
  toast(t('Click the cow any time for the tour again.'), 5)
}

const ease = (k: number) => k * k * (3 - 2 * k)

function tourSystem(dt: number) {
  const z = tour
  if (!z) return
  if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) return endTour()
  z.t += dt
  const s = z.stops[z.index]
  const hold = s.seconds + PAUSE
  let cam: Vector3, look: Vector3
  if (z.t < TRANSITION) {
    const k = ease(z.t / TRANSITION)
    cam = Vector3.lerp(z.from.cam, s.cam, k)
    look = Vector3.lerp(z.from.look, s.look, k)
  } else {
    const k = Math.min(1, (z.t - TRANSITION) / hold)
    cam = Vector3.add(s.cam, Vector3.scale(s.drift, k))
    look = s.look
    if (!z.said) {
      z.said = true
      AudioSource.createOrReplace(voice, { audioClipUrl: s.voice, playing: true, loop: false, volume: 1, global: true })
      subtitle(t(s.text), s.seconds + PAUSE + 0.5)
    }
    if (k >= 1) {
      z.from = { cam, look }
      z.index++
      z.t = 0
      z.said = false
      if (z.index >= z.stops.length) return endTour()
    }
  }
  const tr = Transform.getMutable(camera)
  tr.position = cam
  tr.rotation = Quaternion.fromLookAt(cam, look)
}
