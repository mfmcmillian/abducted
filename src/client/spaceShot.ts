import { Vector3 } from '@dcl/sdk/math'
import { CENTER, DOME_RADIUS, STAR_WALL_RADIUS } from '../layout'

/**
 * Where a cinematic camera may stand to film something out among the stars.
 *
 * Space is a set: a cylinder of star wall around the ship (layout.ts STAR_WALL_RADIUS and
 * STAR_WALL_TOP) with no roof. A camera that climbs above the rim, backs through the wall, or
 * looks steeply up from inside sees the world outside the scene. So every space shot is filmed
 * from the ship's side of its subject, looking outward at the wall, from about the subject's
 * own height. tests/space-shots.cjs traces the edges of the picture to prove it.
 */
export const SHOT_ZONE = {
  /** clear of the glass and the window frames */
  inner: DOME_RADIUS + 4,
  /** never closer to the star wall than this */
  outer: STAR_WALL_RADIUS - 8,
  low: 2,
  high: 28
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Distance from the ship's axis, bearing (0 = north, as everywhere else in the scene) and height. */
export function cylindrical(p: Vector3) {
  return { rho: Math.hypot(p.x - CENTER.x, p.z - CENTER.z), phi: Math.atan2(p.x - CENTER.x, p.z - CENTER.z), y: p.y }
}

export const polar = (rho: number, phi: number, y: number) => Vector3.create(CENTER.x + rho * Math.sin(phi), y, CENTER.z + rho * Math.cos(phi))

/**
 * A camera position for filming `subject`: `back` metres nearer the ship, `aside` metres along
 * the lap (so the shot is a three-quarter view, not head-on) and `lift` metres above it.
 */
export function spaceCamera(subject: Vector3, back: number, aside: number, lift: number): Vector3 {
  const s = cylindrical(subject)
  const rho = clamp(s.rho - back, SHOT_ZONE.inner, SHOT_ZONE.outer)
  return polar(rho, s.phi + aside / rho, clamp(s.y + lift, SHOT_ZONE.low, SHOT_ZONE.high))
}

/** The feeding shot: the black hole fills the picture, however much it has grown (`size` 1 = as new). */
export const feedingCamera = (hole: Vector3, size: number) => spaceCamera(hole, 20 + 8 * (Math.max(1, size) - 1), -9, 4)

/**
 * The first delivery: wait beside the cow's way out of the ship and watch it go by, then
 * (`closing`) move in on the spot where the hole opens for it.
 */
export const firstDeliveryCamera = (end: Vector3, closing: boolean) => (closing ? spaceCamera(end, 15, 8, 3) : spaceCamera(end, 22, 12, 4))

/** Pull a camera position back into the zone (a camera easing between two good spots can cut a corner). */
export function keepInSpace(p: Vector3): Vector3 {
  const c = cylindrical(p)
  return polar(clamp(c.rho, SHOT_ZONE.inner, SHOT_ZONE.outer), c.phi, clamp(c.y, SHOT_ZONE.low, SHOT_ZONE.high))
}

// ---- the volley: a round's cows fed to the black hole from the results screen (client/volley.ts) ----

export const VOLLEY = {
  /** cow models in the shot, however many cows the round caught: the line on screen counts the rest in */
  models: 14,
  /** seconds before the first cow leaves the launcher, and between one cow and the next */
  first: 0.5,
  gap: 0.2,
  /** seconds a cow is on its way */
  flight: 2.6,
  /** seconds the hole takes to open, stays after the last cow, and takes to close */
  open: 0.8,
  hold: 1.4,
  close: 0.9,
  /** the hole opened for a volley is the one that passes the windows, at half the size (as for a first delivery) */
  size: 0.5,
  /** how far a cow swings off the straight line on its way, in metres */
  swing: 2.4
}

/** Cow models drawn for a volley of `cows`. */
export const volleyModels = (cows: number) => Math.max(1, Math.min(VOLLEY.models, Math.floor(cows) || 0))

/** How long the shot runs with `models` cows in it. */
export const volleySeconds = (models: number) => VOLLEY.first + (models - 1) * VOLLEY.gap + VOLLEY.flight + VOLLEY.hold + VOLLEY.close

/**
 * Cow `i` of the volley, `t` seconds in: where it is and how big (1, down to 0 as the hole takes it).
 * Null before it has left the launcher and after it has gone. It flies from `from` to `end`, swinging
 * round the straight line between them along the ring and up and down, never out towards the wall.
 */
export function volleyCow(from: Vector3, end: Vector3, i: number, t: number): { position: Vector3; size: number } | null {
  const u = (t - VOLLEY.first - i * VOLLEY.gap) / VOLLEY.flight
  if (u <= 0 || u >= 1) return null
  const phi = cylindrical(end).phi
  const on = Vector3.lerp(from, end, u * u * (3 - 2 * u))
  const r = VOLLEY.swing * Math.sin(Math.PI * u) * (1 - 0.4 * u)
  const a = i * 2.4 + u * 5
  return { position: Vector3.create(on.x + Math.cos(phi) * Math.sin(a) * r, on.y + Math.cos(a) * r * 0.6, on.z - Math.sin(phi) * Math.sin(a) * r), size: u < 0.7 ? 1 : (1 - u) / 0.3 }
}

/** How far open the hole is `t` seconds into a shot of `total` seconds: its scale. */
export const volleyHole = (t: number, total: number) => VOLLEY.size * clamp(t / VOLLEY.open, 0, 1) * clamp((total - t) / VOLLEY.close, 0, 1)

/** How many of the round's `cows` the hole has taken `t` seconds in, when `models` of them are drawn: all of them once the last model has gone. */
export function volleyTaken(cows: number, models: number, t: number) {
  const gone = clamp(Math.floor((t - VOLLEY.first - VOLLEY.flight) / VOLLEY.gap + 1e-6) + 1, 0, models)
  return gone >= models ? cows : Math.floor((cows * gone) / models)
}

/** What the camera looks at: it goes out with the first cows, from the launcher to the hole, and then (`closing`) moves in on the hole. */
export function volleyView(from: Vector3, end: Vector3, t: number): { target: Vector3; closing: boolean } {
  const s = clamp((t - VOLLEY.first) / (VOLLEY.flight * 0.8), 0, 1)
  return { target: Vector3.lerp(from, end, s * s * (3 - 2 * s)), closing: s >= 0.6 }
}
