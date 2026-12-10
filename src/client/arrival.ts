import { engine, Entity, InputModifier, LightSource, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER, DOME_CAP, DOME_WALL, SPAWN } from '../layout'
import { burstImpact, puffTrail } from './fx'
import { attachLoop, playAt, SFX } from './sfx'
import { startUi, zoomUi } from './ui'
import { ROOT } from './root'

/**
 * You were just beamed up. The opening (client/startScreen.tsx) takes the player from their
 * kitchen table in a white-out; this is where the white clears. The way in is the hatch in the
 * middle of the deck. The mothership parked under the apex has its tractor beam running down
 * through the open hatch to the field, and the player has come up it: the white clears on the
 * hatch standing open and full of light under their feet, the beam around them, bands of light
 * still travelling up it and sparks coming up with them. They are held over it while the hatch
 * irises shut beneath them; then the beam sets them down on it, lets go and draws back up into
 * the hull, and the pad settles to a slow idle glow. A new player is handed to HOW TO PLAY as
 * they are set down (startUi.onLanded).
 *
 * Nobody is moved: the scene cannot put a hole in the deck or carry a player through it. What
 * says "up" is the open hatch, the bands and the sparks, all going one way.
 *
 * Replaces the old emote-props diorama in the centre.
 */

const BEAM = Color3.create(0.45, 1, 0.75)
const PAD_R = 3.2 // the collar round the hatch
const HATCH_R = 2.6 // the hatch
const BEAM_R = HATCH_R * 0.96 // the beam comes through it
const HULL_Y = DOME_WALL + DOME_CAP - 7 - 0.4 // bottom of the apex saucer (dome.ts createApexUfo)
const FLOOR_Y = 0.08

// What lies on the deck, by the height of its top face. Each is a clear step above the one under
// it, so no two faces share a depth, and the whole stack is lower than the sole of a shoe.
const COVER_TOP = 0.08 // the collar's top is at 0.07
const SEAM_TOP = 0.087
const HUB_TOP = 0.092
const WELL_TOP = 0.1

const SNAP_T = 0.35 // the white clears
const HOLD_T = 2.4 // you are held in it
const RETRACT_T = 0.9
const TOTAL_T = SNAP_T + HOLD_T + RETRACT_T
// The hatch, in parts of the hold: open, then closing, and shut before the beam lets go at 0.8
const SHUT_FROM = 0.4
const SHUT_BY = 0.76

// Bands of light travelling up the beam
const BANDS = 3
const BAND_TOP = 6.5
const BAND_SPEED = 3.2 // metres a second

let beam: Entity
let padRing: Entity
let padLight: Entity
let well: Entity
const bands: Entity[] = []
let setHum: (v: number) => void = () => {}
let seq: { t: number; locked: boolean; sealed: boolean } | null = null
let idleClock = 0

function glass(entity: Entity, alpha: number, glow: number) {
  Material.setPbrMaterial(entity, {
    albedoColor: Color4.create(BEAM.r, BEAM.g, BEAM.b, alpha),
    emissiveColor: BEAM,
    emissiveIntensity: glow,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
    roughness: 1,
    metallic: 0
  })
}

/** Beam column from the hull down to `bottom` (world y). */
function setBeam(bottom: number, radius: number) {
  const h = Math.max(0.01, HULL_Y - bottom)
  const t = Transform.getMutable(beam)
  t.position = Vector3.create(CENTER.x, bottom + h / 2, CENTER.z)
  t.scale = Vector3.create(radius * 2, h, radius * 2)
}

/** A flat disc lying on the deck with its top face at `top`. */
function disc(radius: number, top: number, thick = 0.01) {
  const e = engine.addEntity()
  Transform.create(e, { parent: ROOT, position: Vector3.create(CENTER.x, top - thick / 2, CENTER.z), scale: Vector3.create(radius * 2, thick, radius * 2) })
  MeshRenderer.setCylinder(e)
  return e
}

/** How far open the hatch is, 1 to 0: what is seen of the light below is a circle closing to nothing, as an iris does. */
function setHatch(open: number) {
  const r = Math.max(0.001, HATCH_R * open)
  Transform.getMutable(well).scale = Vector3.create(r * 2, 0.01, r * 2)
}

/** The bands going up the beam: `strength` 1 while the hatch is open, falling to nothing as it shuts. */
function setBands(clock: number, strength: number) {
  for (let i = 0; i < BANDS; i++) {
    const at = ((clock * BAND_SPEED) / BAND_TOP + i / BANDS) % 1
    const y = FLOOR_Y + at * BAND_TOP
    const r = strength > 0 ? BEAM_R * 0.97 * (1 - 0.2 * (y / HULL_Y)) : 0.001 // the beam narrows toward the hull
    const t = Transform.getMutable(bands[i])
    t.position = Vector3.create(CENTER.x, y, CENTER.z)
    t.scale = Vector3.create(r * 2, 0.03, r * 2)
    // bright as it leaves the hatch, gone by the top of its climb
    glass(bands[i], 0.3 * strength * (1 - at), 3 * strength * (1 - at))
  }
}

export function createArrivalBeam() {
  // the collar: a glowing ring on the deck round the hatch
  padRing = engine.addEntity()
  Transform.create(padRing, { parent: ROOT, position: Vector3.create(CENTER.x, 0.05, CENTER.z), scale: Vector3.create(PAD_R * 2, 0.04, PAD_R * 2) })
  MeshRenderer.setCylinder(padRing)
  Material.setPbrMaterial(padRing, { albedoColor: Color4.create(0.02, 0.06, 0.05, 1), emissiveColor: BEAM, emissiveIntensity: 0.6, roughness: 0.6 })

  // the hatch, shut: a dark plate, the six seams where its blades meet, and the boss in the middle
  const cover = disc(HATCH_R, COVER_TOP)
  Material.setPbrMaterial(cover, { albedoColor: Color4.create(0.05, 0.07, 0.08, 1), metallic: 0.7, roughness: 0.4 })
  for (let i = 0; i < 3; i++) {
    const seam = engine.addEntity()
    Transform.create(seam, {
      parent: ROOT,
      position: Vector3.create(CENTER.x, SEAM_TOP - 0.005, CENTER.z),
      rotation: Quaternion.fromEulerDegrees(0, i * 60, 0),
      scale: Vector3.create(HATCH_R * 2 - 0.12, 0.01, 0.05)
    })
    MeshRenderer.setBox(seam)
    Material.setPbrMaterial(seam, { albedoColor: Color4.create(0.01, 0.03, 0.03, 1), emissiveColor: BEAM, emissiveIntensity: 0.9, roughness: 0.8 })
  }
  const hub = disc(0.32, HUB_TOP)
  Material.setPbrMaterial(hub, { albedoColor: Color4.create(0.09, 0.12, 0.13, 1), metallic: 0.7, roughness: 0.35 })

  // the hatch, open: the light coming up through it, drawn over the plate and closed by shrinking it
  well = disc(0.001, WELL_TOP)
  Material.setPbrMaterial(well, { albedoColor: Color4.create(0.75, 1, 0.9, 1), emissiveColor: BEAM, emissiveIntensity: 3.5, roughness: 1, castShadows: false })

  padLight = engine.addEntity()
  Transform.create(padLight, { parent: ROOT, position: Vector3.create(CENTER.x, 4, CENTER.z) })
  LightSource.create(padLight, { active: true, color: BEAM, intensity: 300, range: 14, shadow: false, type: LightSource.Type.Point({}) })

  beam = engine.addEntity()
  Transform.create(beam, { parent: ROOT, position: Vector3.create(CENTER.x, HULL_Y, CENTER.z), scale: Vector3.create(0.01, 0.01, 0.01) })
  MeshRenderer.setCylinder(beam, 1, 0.8)
  glass(beam, 0, 0)
  setHum = attachLoop(beam, SFX.beamHum, 0)

  for (let i = 0; i < BANDS; i++) {
    const band = disc(0.001, FLOOR_Y, 0.03)
    glass(band, 0, 0)
    bands.push(band)
  }

  engine.addSystem(system)
}

/**
 * Fires a beat after the engine knows where the player is (so the world has drawn in first),
 * and not before the start screen has let go: going outside is what gets you taken, and
 * the screen is white when it hands over.
 */
let started = false
let armIn = 1.2

function startArrival() {
  started = true
  seq = { t: 0, locked: true, sealed: false }
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  playAt(SFX.lift, Vector3.create(SPAWN.x, 2, SPAWN.z), 1)
  setHum(0.7)
  // the player came up the beam: it is on, and the hatch is open, before the white clears
  setHatch(1)
  setBeam(FLOOR_Y, BEAM_R)
  glass(beam, 0.35, 3)
  // the opening hands over on a full white-out; without one the beam brings its own flash
  zoomUi.white = Math.max(zoomUi.white, 0.7)
}

/**
 * The beam lets go. A new player is handed to HOW TO PLAY, which keeps the controls until it
 * is put down; anyone else is free to walk.
 */
function setDown() {
  if (!seq || !seq.locked) return
  seq.locked = false
  if (!startUi.onLanded() && InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
}

/** The hatch starts to shut: once, with the hiss of it sealing. */
function seal() {
  if (!seq || seq.sealed) return
  seq.sealed = true
  playAt(SFX.podSeal, Vector3.create(SPAWN.x, 0.5, SPAWN.z), 0.6)
}

const easeOut = (x: number) => 1 - (1 - x) * (1 - x)
const smooth = (x: number) => x * x * (3 - 2 * x)

function system(dt: number) {
  if (!started) {
    if (!Transform.getOrNull(engine.PlayerEntity)) return
    if (startUi.open) {
      armIn = Math.min(armIn, 0.2)
      return
    }
    armIn -= dt
    if (armIn <= 0) startArrival()
    return
  }
  idleClock += dt

  if (!seq) {
    // idle: the collar breathes
    const g = 0.5 + 0.5 * Math.sin(idleClock * 1.4)
    Material.setPbrMaterial(padRing, { albedoColor: Color4.create(0.02, 0.06, 0.05, 1), emissiveColor: BEAM, emissiveIntensity: 0.4 + 0.5 * g, roughness: 0.6 })
    LightSource.getMutable(padLight).intensity = 200 + 200 * g
    return
  }

  seq.t += dt
  const t = seq.t
  // the UI flash fades fast whatever the phase
  zoomUi.white = Math.max(0, zoomUi.white - dt * 1.6)

  if (t < SNAP_T) {
    // the white is clearing: the beam at its brightest, the hatch wide open under the player
    const u = easeOut(t / SNAP_T)
    setBeam(FLOOR_Y, BEAM_R)
    glass(beam, 0.45 - 0.1 * u, 5 - 2 * u)
    setBands(t, 1)
    LightSource.getMutable(padLight).intensity = 1600
    return
  }
  if (t < SNAP_T + HOLD_T) {
    const u = (t - SNAP_T) / HOLD_T
    if (seq.t - dt < SNAP_T) burstImpact(Vector3.create(CENTER.x, 0.4, CENTER.z), BEAM, 2.5) // clear of the hatch
    // held over the open hatch, which then irises shut beneath the player
    const shut = smooth(Math.max(0, Math.min(1, (u - SHUT_FROM) / (SHUT_BY - SHUT_FROM))))
    if (u >= SHUT_FROM) seal()
    setHatch(1 - shut)
    setBands(t, 1 - shut)
    setBeam(FLOOR_Y, BEAM_R * (1 + 0.06 * Math.sin(idleClock * 9)))
    glass(beam, 0.3 - 0.1 * u, 2.6 + Math.sin(idleClock * 7) * 0.5)
    LightSource.getMutable(padLight).intensity = 1600 - 500 * shut
    // sparks coming up through the hatch and spiralling up around you, for as long as it is open
    if (Math.random() < 0.6 * (1 - shut)) {
      const a = idleClock * 5 + Math.random() * 0.8
      const r = 1 + Math.random() * 1.2
      puffTrail(Vector3.create(CENTER.x + Math.sin(a) * r, 0.3 + u * 5 + Math.random(), CENTER.z + Math.cos(a) * r), BEAM, 0.5)
    }
    // the hatch is shut: let go a little before the beam lifts, so the release feels like the beam setting you down
    if (u > 0.8) setDown()
    return
  }
  if (t < TOTAL_T) {
    // the beam draws back up into the hull
    const u = (t - SNAP_T - HOLD_T) / RETRACT_T
    seal()
    setHatch(0)
    setBands(t, 0)
    setBeam(FLOOR_Y + (HULL_Y - FLOOR_Y) * easeOut(u), BEAM_R * (1 - u * 0.5))
    glass(beam, 0.25 * (1 - u), 2.5 * (1 - u))
    setHum(0.7 * (1 - u))
    LightSource.getMutable(padLight).intensity = 1100 - 800 * u
    return
  }
  // done
  setDown()
  seal()
  setHatch(0)
  setBands(t, 0)
  Transform.getMutable(beam).scale = Vector3.create(0.01, 0.01, 0.01)
  glass(beam, 0, 0)
  setHum(0)
  seq = null
}
