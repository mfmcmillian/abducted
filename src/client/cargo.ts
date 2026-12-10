import { getRealm } from '~system/Runtime'
import { firstLaunch } from './firstLaunch'
import { createHoleLook, HoleLook, updateHoleLook } from './blackHole'
import { lookSize, standOff } from './blackHoleShape'
import { startFeedingCinematic } from './feedingCinematic'
import { isRadioPlaying } from './radio'
import { completeOnboarding, tutorialCarrying, onboarding, syncTutorial } from './onboarding'
import { startClassification } from './classification'
import {
  AvatarAnchorPointType,
  AvatarAttach,
  Billboard,
  BillboardMode,
  ColliderLayer,
  engine,
  Entity,
  Font,
  GltfContainer,
  InputAction,
  inputSystem,
  PointerEventType,
  MainCamera,
  LightSource,
  Material,
  MaterialTransparencyMode,
  MeshCollider,
  MeshRenderer,
  pointerEventsSystem,
  TextAlignMode,
  TextShape,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARCHIVE_CRATE, CARGO_BAY, CARGO_BAY_RADIUS, CENTER, flatDistance, LAUNCHER, SPACE_RADIUS } from '../layout'
import { KUDOS } from '../shared/gameConfig'
import { GOLDEN, rankFor } from '../shared/crew'
import { getPlayer } from '@dcl/sdk/players'
import { room } from '../shared/messages'
import { attachLoop, moo, playAt, playGlobal, SFX } from './sfx'
import { hubUi, hud, zoomUi, kudosHud, pickupHud, toast } from './ui'
import { syncStory } from './story'
import { burstExplosion, PALETTES, puffTrail } from './fx'
import { ROOT, toScene } from './root'
import { t } from './i18n'
import { createLaunchPortal, openPortal, portalOpen } from './portal'

/**
 * The kudos loop, dome side.
 *
 * Cows caught in the pasture wait in the CARGO BAY. Walk near one and press E to carry it (it rides above
 * your head), walk it to the COW LAUNCHER and click to fire it out through the observation
 * deck. Launched cows float in the star ring where everyone can see them; every couple of
 * minutes the BLACK HOLE sweeps through and swallows the lot, and the server pays the owners
 * in kudos. Counts and kudos come from the server (src/server/kudosServer.ts); this file
 * only shows them and animates.
 */

const TAU = Math.PI * 2
const R = SPACE_RADIUS
const PEN_COW_SCALE = 1.3
const CARRY_SCALE = PEN_COW_SCALE
const FLOAT_SCALE = 1.6
const FLOAT_SPEED = 0.35 // m/s along the ring
const FLIGHT_SECONDS = 3.2
const PINK = Color3.create(1, 0.35, 0.8)
const PURPLE = Color3.create(0.65, 0.25, 1)

const polar = (rho: number, phi: number, y: number) => Vector3.create(CENTER.x + rho * Math.sin(phi), y, CENTER.z + rho * Math.cos(phi))
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const lerp = (a: Vector3, b: Vector3, t: number) => Vector3.create(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)

function hideEntity(e: Entity) {
  const t = Transform.getMutable(e)
  t.scale = Vector3.create(0.001, 0.001, 0.001)
  t.position = Vector3.create(CENTER.x, -30, CENTER.z)
}

/** A golden cow is the same cow in gold (tools/build-gold-cow.mjs); worth GOLDEN.multiplier in kudos. */
const cowSrc = (rare: boolean) => (rare ? 'models/cow-gold.glb' : 'models/cow.glb')

function cowModel(entity: Entity, clickable: boolean, rare = false) {
  GltfContainer.create(entity, {
    src: cowSrc(rare),
    visibleMeshesCollisionMask: clickable ? ColliderLayer.CL_POINTER : ColliderLayer.CL_NONE,
    invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
  })
}

// ---- state -----------------------------------------------------------------------------

const state = { cargo: 0, rare: 0, kudos: 0, earned: 0, today: 0, launched: 0, nextHoleIn: KUDOS.holePeriodSeconds, carrying: false, carryingRare: false, synced: false }

function pushHud() {
  kudosHud.synced = state.synced
  kudosHud.kudos = state.kudos
  kudosHud.earned = state.earned
  kudosHud.today = state.today
  kudosHud.cargo = state.cargo
  kudosHud.rare = state.rare
  kudosHud.launched = state.launched
  kudosHud.nextHoleIn = state.nextHoleIn
  kudosHud.carrying = state.carrying
  kudosHud.carryingRare = state.carryingRare
  countFloating()
}

// ---- cargo bay -------------------------------------------------------------------------

interface PenCow {
  entity: Entity
  home: Vector3
  heading: number
  timer: number
  shown: boolean
  /** golden: picking this one up asks the server for a golden cow */
  rare: boolean
}
const pen: PenCow[] = []
let penLabel: Entity
const plasmaBars: Entity[] = []
const PLASMA = Color3.create(0.35, 1, 0.55)

function setPlasma(glow: number) {
  for (const bar of plasmaBars) {
    Material.setPbrMaterial(bar, {
      albedoColor: Color4.create(PLASMA.r, PLASMA.g, PLASMA.b, 0.22 + 0.1 * glow),
      emissiveColor: PLASMA,
      emissiveIntensity: 1.2 + 1.6 * glow,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false,
      roughness: 1,
      metallic: 0
    })
  }
}

// The Meshy pen (models/cow-pen.glb): round fence of gunmetal posts and green rails on a base
// plate, gate gap on its +Z side. Model 1.73 wide, 0.42 tall, origin mid-height, bottom at
// y -0.204 (plate top -0.10, rails at 0.00 / 0.10 / 0.17): lifted so the plate stands on the floor.
const PEN_SCALE = 5.8
/** The base plate's top: the cows, and the archive crate, stand on it. */
export const PEN_FLOOR = 0.02 + (0.204 - 0.1) * PEN_SCALE + 0.03

function createCargoBay() {
  const GATE_FROM = -15 // the fence gap in model degrees from +Z (towards +X)
  const GATE_TO = 45
  const toCentre = Vector3.normalize(Vector3.create(CENTER.x - CARGO_BAY.x, 0, CENTER.z - CARGO_BAY.z))
  const yaw = (Math.atan2(toCentre.x, toCentre.z) * 180) / Math.PI - (GATE_FROM + GATE_TO) / 2 // gate centre faces the dome centre
  const penRoot = engine.addEntity()
  Transform.create(penRoot, { parent: ROOT, position: Vector3.create(CARGO_BAY.x, 0, CARGO_BAY.z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })
  const pen3d = engine.addEntity()
  Transform.create(pen3d, { parent: penRoot, position: Vector3.create(0, 0.02 + 0.204 * PEN_SCALE, 0), scale: Vector3.create(PEN_SCALE, PEN_SCALE, PEN_SCALE) })
  GltfContainer.create(pen3d, { src: 'models/cow-pen.glb', visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })

  // Plasma bars: a translucent green energy band between the two rails, in segments around the
  // fence (none across the gate), pulsing together.
  const BAR_R = 4.7
  const BAR_Y = 0.02 + (0.204 + 0.05) * PEN_SCALE // between the lower rail (model y 0) and the middle one (0.10)
  const BAR_H = 0.5
  const SEGS = 24
  for (let i = 0; i < SEGS; i++) {
    const a0 = (i / SEGS) * 360
    const mid = a0 + 180 / SEGS
    const m = ((mid + 180) % 360) - 180 // -180..180 from +Z
    if (m > GATE_FROM - 4 && m < GATE_TO + 4) continue
    const rad = (mid * Math.PI) / 180
    const bar = engine.addEntity()
    Transform.create(bar, {
      parent: penRoot,
      position: Vector3.create(BAR_R * Math.sin(rad), BAR_Y, BAR_R * Math.cos(rad)),
      rotation: Quaternion.fromEulerDegrees(0, mid, 0),
      scale: Vector3.create((2 * Math.PI * BAR_R) / SEGS + 0.02, BAR_H, 1)
    })
    MeshRenderer.setPlane(bar)
    plasmaBars.push(bar)
  }
  setPlasma(1)

  const title = engine.addEntity()
  Transform.create(title, { parent: ROOT, position: Vector3.create(CARGO_BAY.x, 4.6, CARGO_BAY.z) })
  Billboard.create(title, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(title, { text: t('CARGO BAY'), fontSize: 6, font: Font.F_SANS_SERIF, textColor: Color4.create(0.6, 1, 0.75, 1), outlineColor: Color4.Black(), outlineWidth: 0.12, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })
  penLabel = engine.addEntity()
  Transform.create(penLabel, { parent: ROOT, position: Vector3.create(CARGO_BAY.x, 3.6, CARGO_BAY.z) })
  Billboard.create(penLabel, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(penLabel, { text: '', fontSize: 2.4, font: Font.F_SANS_SERIF, textColor: Color4.White(), outlineColor: Color4.Black(), outlineWidth: 0.1, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })

  const light = engine.addEntity()
  Transform.create(light, { parent: ROOT, position: Vector3.create(CARGO_BAY.x, 5, CARGO_BAY.z) })
  LightSource.create(light, { active: true, color: Color3.create(0.4, 1, 0.55), intensity: 600, range: 16, shadow: false, type: LightSource.Type.Point({}) })

  for (let i = 0; i < KUDOS.penCapacity; i++) {
    const entity = engine.addEntity()
    // anywhere on the plate except where the archive crate stands
    let home = Vector3.create(CARGO_BAY.x, PEN_FLOOR, CARGO_BAY.z)
    for (let tries = 0; tries < 20; tries++) {
      const a = rand(0, TAU)
      const r = Math.sqrt(Math.random()) * (CARGO_BAY_RADIUS - 1.2)
      home = Vector3.create(CARGO_BAY.x + r * Math.sin(a), PEN_FLOOR, CARGO_BAY.z + r * Math.cos(a))
      if (flatDistance(home, ARCHIVE_CRATE) > 1.9) break
    }
    Transform.create(entity, { parent: ROOT, position: home, rotation: Quaternion.fromEulerDegrees(0, rand(0, 360), 0), scale: Vector3.create(PEN_COW_SCALE, PEN_COW_SCALE, PEN_COW_SCALE) })
    cowModel(entity, true)
    const cow: PenCow = { entity, home, heading: rand(0, 360), timer: rand(2, 6), shown: true, rare: false }
    pen.push(cow)
    hideEntity(entity)
    cow.shown = false
  }
  refreshPen()

  // While a new player is being sent here for their first cow, one cow in the pen is marked as theirs.
  const tag = engine.addEntity()
  Transform.create(tag, { parent: ROOT, position: Vector3.create(CARGO_BAY.x, 2.6, CARGO_BAY.z) })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(tag, { text: '', fontSize: 2.2, font: Font.F_SANS_SERIF, textColor: Color4.create(1, 0.85, 0.15, 1), outlineColor: Color4.Black(), outlineWidth: 0.15, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })
  engine.addSystem(() => {
    const cow = pen[0]
    const show = onboarding.stage === 'cargo' && cow.shown
    const text = show ? t('YOUR TRAINING COW\npress E to pick it up') : ''
    if (TextShape.get(tag).text !== text) TextShape.getMutable(tag).text = text
    if (!show) return
    const at = Transform.get(cow.entity).position
    Transform.getMutable(tag).position = Vector3.create(at.x, at.y + 2.4, at.z)
  })
}

function refreshPen() {
  const visible = Math.max(0, state.cargo) // the server already took out any carried cows
  // Golden cows stand at the end of the row that is on show, so the first cow in the pen (the
  // one a trainee is sent to) is never one of them and every golden cow can be seen and chosen.
  const onShow = Math.min(visible, pen.length)
  const golden = Math.max(0, Math.min(state.rare, onShow))
  for (let i = 0; i < pen.length; i++) {
    const cow = pen[i]
    const show = i < visible
    const rare = show && i >= onShow - golden
    if (rare !== cow.rare) {
      cow.rare = rare
      GltfContainer.getMutable(cow.entity).src = cowSrc(rare)
    }
    if (show === cow.shown) continue
    cow.shown = show
    const t = Transform.getMutable(cow.entity)
    if (show) {
      t.position = Vector3.clone(cow.home)
      t.scale = Vector3.create(PEN_COW_SCALE, PEN_COW_SCALE, PEN_COW_SCALE)
    } else hideEntity(cow.entity)
  }
  const extra = visible - pen.length
  const waiting = !state.synced
    ? ''
    : visible === 0
      ? t('empty: play the cow game to catch more cows\n(the saucer waits on the launch pad)')
      : visible === 1
        ? t('1 cow waiting{1}\nwalk near a cow and press E to pick it up', 1, extra > 0 ? t(' ({0} more in the hold)', extra) : '')
        : t('{0} cows waiting{1}\nwalk near a cow and press E to pick it up', visible, extra > 0 ? t(' ({0} more in the hold)', extra) : '')
  const goldenLine = golden > 0 ? '\n' + (golden === 1 ? t('1 GOLDEN COW: worth {0}x kudos', GOLDEN.multiplier) : t('{0} GOLDEN COWS: worth {1}x kudos each', golden, GOLDEN.multiplier)) : ''
  TextShape.getMutable(penLabel).text = waiting + goldenLine
}

// ---- carrying ---------------------------------------------------------------------------

// The herd is shared: a click asks the server for a cow, and the server's penState says who is
// carrying one. Our own cow hangs from our hand; everyone else's hangs from theirs.

/** A cow in someone's right hand: the attach anchor and the cow model hanging from it. */
interface InHand {
  anchor: Entity
  cow: Entity
  rare: boolean
  hidden: boolean
}
let held: InHand | null = null
let pickupPending = 0 // seconds left waiting for the server to hand us the cow
const remoteCarriers = new Map<string, InHand>()

function cowInHand(avatarId: string | undefined, rare: boolean): InHand {
  const anchor = engine.addEntity()
  AvatarAttach.create(anchor, { avatarId, anchorPointId: AvatarAnchorPointType.AAPT_RIGHT_HAND })
  const cow = engine.addEntity()
  Transform.create(cow, { parent: anchor, position: Vector3.create(0, 0.1, 0.3), rotation: Quaternion.fromEulerDegrees(0, 90, 90), scale: Vector3.create(CARRY_SCALE, CARRY_SCALE, CARRY_SCALE) })
  cowModel(cow, false, rare)
  return { anchor, cow, rare, hidden: false }
}

function removeInHand(hand: InHand) {
  engine.removeEntity(hand.cow)
  engine.removeEntity(hand.anchor)
}

/**
 * A carried cow rides in the right hand, which in first person is in front of the camera, and
 * the pasture is first person: carry one into the pod and it fills the view for the whole
 * round. The pasture also hides avatars but not what is attached to them, so other carriers'
 * cows hung in mid air up there. The Earth zoom hides the avatar too and sends a double to the
 * pod in its place, which left the cow hanging where the player had stood. A carried cow is
 * therefore only drawn while its carrier is down in the dome, not in a round and not in a
 * cinematic.
 */
function setHandHidden(hand: InHand, hidden: boolean) {
  if (hand.hidden === hidden) return
  hand.hidden = hidden
  const k = hidden ? 0 : CARRY_SCALE
  Transform.getMutable(hand.cow).scale = Vector3.create(k, k, k)
}

const DOME_CEILING = 30 // scene metres; anyone above this is in the pasture or on the way
let handCheck = 0
function carriedVisibilitySystem(dt: number) {
  if (held) {
    const player = Transform.getOrNull(engine.PlayerEntity)
    setHandHidden(held, hud.mode !== 'hidden' || zoomUi.active || (!!player && toScene(player.position).y > DOME_CEILING))
  }
  handCheck -= dt
  if (handCheck > 0 || remoteCarriers.size === 0) return
  handCheck = 0.5
  remoteCarriers.forEach((hand, address) => {
    const position = getPlayer({ userId: address })?.position
    setHandHidden(hand, !!position && toScene(position).y > DOME_CEILING)
  })
}

/**
 * With the TV as the game's menu (ui.tsx hubUi) nobody is on the deck to carry a cow: the cargo bay is emptied by LAUNCH ALL
 * COWS (client/game.ts). What the server says about carrying one is said about that button instead.
 */
const tvLine = (text: string) => text.replace('Carry one to the launcher, or catch more.', 'LAUNCH ALL COWS feeds them, or catch more.').replace('Carry one to the launcher.', 'LAUNCH ALL COWS feeds them.')

function pickUp(cow: PenCow) {
  if (hubUi.on) return
  if (state.carrying) {
    toast(t('You are already carrying a cow. Drop it in the launcher.'), 4)
    return
  }
  if (pickupPending > 0) return
  pickupPending = 3
  moo(Vector3.create(cow.home.x, 1, cow.home.z), 0.8)
  room.send('cowPickup', { v: 1, rare: cow.rare })
}

function takeCarried(rare: boolean) {
  if (held) return
  pickupPending = 0
  state.carrying = true
  state.carryingRare = rare
  held = cowInHand(undefined, rare)
  pushHud()
  if (rare) playGlobal(SFX.golden, 0.8)
  toast(
    rare
      ? t('A GOLDEN COW. Worth {0}x kudos. Walk it to the COW LAUNCHER and press E to fire it.', GOLDEN.multiplier)
      : t('Got one. Walk it to the COW LAUNCHER by the windows and press E to fire it.'),
    6
  )
}

function dropCarried() {
  if (held) removeInHand(held)
  held = null
  state.carrying = false
  state.carryingRare = false
}

/** Wallets the server says are carrying a golden cow; the loading shot for someone else uses it. */
let rareCarrierList: string[] = []

function onPenState(data: { cows: number; rare: number; carriers: string[]; rareCarriers: string[] }) {
  state.cargo = data.cows
  state.rare = data.rare
  const me = (getPlayer()?.userId || '').toLowerCase()
  const carriers = data.carriers.map((a) => a.toLowerCase())
  rareCarrierList = data.rareCarriers.map((a) => a.toLowerCase())
  const mine = carriers.includes(me)
  // while our own shot is loading, the server still lists us until cowLaunch lands: ignore that
  const loadingOurs = seq !== null && !seq.remote
  if (mine && !state.carrying && !loadingOurs) takeCarried(rareCarrierList.includes(me))
  else if (!mine && state.carrying) {
    dropCarried()
    pushHud()
  }
  for (const address of carriers) {
    if (address === me) continue
    const rare = rareCarrierList.includes(address)
    const existing = remoteCarriers.get(address)
    if (existing && existing.rare === rare) continue
    if (existing) removeInHand(existing)
    remoteCarriers.set(address, cowInHand(address, rare))
  }
  remoteCarriers.forEach((hand, address) => {
    if (carriers.includes(address)) return
    removeInHand(hand)
    remoteCarriers.delete(address)
  })
  refreshPen()
  if (!loadingOurs) tutorialCarrying(state.carrying)
  pushHud()
}

// ---- launcher ---------------------------------------------------------------------------

let muzzle = Vector3.Zero()
let launchDir = Vector3.Forward()
let launcherLabel: Entity

/** Rotation that points a Y-axis primitive (cylinder) along dir. */
/**
 * The Meshy launch pad (models/launch-pad.glb): a round hazard-striped deck with pink pylons and a
 * loading ramp on its +Z side. Model units: 1.77 wide, 0.67 tall with the origin at mid height
 * (bottom at y -0.33), deck top 0.26 above the bottom.
 */
const PAD_SCALE = 6.2
const PAD_DECK = 0.26 * PAD_SCALE // the cannon stands on the deck
/** Where the disc's bottom centre sits in model space; the pad is placed so this lands on the floor at LAUNCHER. */
const PAD_MODEL_CENTRE = Vector3.create(0.08, -0.33, -0.08)

/**
 * The cannon is three Meshy pieces (models/cannon-mount.glb, cannon-barrel.glb, cow-hopper.glb) on a
 * little rig so they can move: the mount stands on the deck facing `out`, the barrel hangs off a
 * pivot in the mount's yoke and tilts/recoils, the hopper sits behind the breech. Each `Fit` maps
 * the raw Meshy model into rig space (barrel: tube along +Z with the muzzle at +Z, pivot at the
 * origin; mount: bottom centre at the origin, yoke opening towards +Z; hopper: bottom centre at the
 * origin, chute towards +Z). Measured in Blender on the raw Meshy output:
 *   barrel 1.9 long along its +X (muzzle, the wider red ring, at +X), 0.7 thick, centred on its origin
 *   mount 1.9 x 1.57 x 1.6, origin mid-height (bottom y -0.8), trunnion axle along X at y 0.16, pink disc facing +Z
 *   hopper 1.9 x 1.56 x 1.79, origin mid-height (bottom y -0.89), bin opening at about y 0.5, lid hinged on the -Z side
 */
interface Fit {
  rotation: Quaternion
  scale: number
  offset: Vector3 // rig-space translation applied after rotate+scale
}
const MOUNT_SCALE = 2.6
const MOUNT_FIT: Fit = { rotation: Quaternion.fromEulerDegrees(0, 0, 0), scale: MOUNT_SCALE, offset: Vector3.create(0, 0.8 * MOUNT_SCALE, 0) }
const PIVOT_H = (0.8 + 0.16) * MOUNT_SCALE // trunnion axle above the deck (rig m)
const BARREL_SCALE = 3.6
const BARREL_LEN = 1.9 * BARREL_SCALE // rig m, breech at -0.38 L, muzzle at +0.62 L
// model +X -> rig +Z; the tube's centre sits 0.12 L ahead of the pivot and rests on top of the axle
const BARREL_FIT: Fit = { rotation: Quaternion.fromEulerDegrees(0, -90, 0), scale: BARREL_SCALE, offset: Vector3.create(0, 0.5, 0.12 * BARREL_LEN) }
const MUZZLE_AT = 0.62 * BARREL_LEN
const REST_TILT = 38
const FIRE_TILT = 52
const HOPPER_SCALE = 1.6
const HOPPER_FIT: Fit = { rotation: Quaternion.fromEulerDegrees(0, 0, 0), scale: HOPPER_SCALE, offset: Vector3.create(0, 0.89 * HOPPER_SCALE, 0) }
const HOPPER_BACK = 4.0 // hopper centre behind the pivot, along -out (its front edge meets the breech)
const HOPPER_TOP = (0.89 + 0.5) * HOPPER_SCALE // rig m above the deck, where the cow drops in

let barrelRoot: Entity
let pivot = Vector3.Zero()
let out = Vector3.Forward()
let hopperTop = Vector3.Zero()
let cannonLight: Entity
let hopperLight: Entity

function fitted(parent: Entity, model: string, fit: Fit, clickable: boolean): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: fit.offset, rotation: fit.rotation, scale: Vector3.create(fit.scale, fit.scale, fit.scale) })
  GltfContainer.create(e, {
    src: model,
    visibleMeshesCollisionMask: clickable ? ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER : ColliderLayer.CL_PHYSICS,
    invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
  })
  return e
}

function dirAtTilt(tiltDeg: number, yawDeg = 0) {
  const t = (tiltDeg * Math.PI) / 180
  const y = (yawDeg * Math.PI) / 180
  // yaw swings the horizontal part of the aim about the vertical axis
  const ox = out.x * Math.cos(y) + out.z * Math.sin(y)
  const oz = out.z * Math.cos(y) - out.x * Math.sin(y)
  return Vector3.create(ox * Math.cos(t), Math.sin(t), oz * Math.cos(t))
}

// Idle: the cannon slowly scans the windows, breathes in tilt, and its glow pulses, so it
// reads as a live machine while nobody is loading it. The sweep eases out when a shot starts.
let idleClock = 0
const IDLE_YAW = 14
const IDLE_TILT = 3
const idleYaw = () => Math.sin(idleClock * 0.45) * IDLE_YAW
const idleTilt = () => Math.sin(idleClock * 0.9 + 1) * IDLE_TILT

const PORTAL_DIST = 6 // metres past the muzzle
/** Where the launch portal opens for a shot along `dir`. */
function portalPoint(dir: Vector3) {
  return Vector3.add(pivot, Vector3.scale(dir, MUZZLE_AT + PORTAL_DIST))
}

/** Points the barrel rig along `dir` (its +Z) and moves the muzzle with it. */
function aimBarrel(dir: Vector3, recoil = 0) {
  launchDir = dir
  const t = Transform.getMutable(barrelRoot)
  t.rotation = Quaternion.lookRotation(dir, Vector3.Up())
  t.position = Vector3.subtract(pivot, Vector3.scale(dir, recoil))
  muzzle = Vector3.add(t.position, Vector3.scale(dir, MUZZLE_AT))
}

function createLauncher() {
  out = Vector3.normalize(Vector3.create(LAUNCHER.x - CENTER.x, 0, LAUNCHER.z - CENTER.z))
  const deck = Vector3.create(LAUNCHER.x, PAD_DECK, LAUNCHER.z)
  pivot = Vector3.create(LAUNCHER.x, PAD_DECK + PIVOT_H, LAUNCHER.z)
  const facing = Quaternion.lookRotation(out, Vector3.Up())

  // the pad, ramp towards the middle of the dome (where you walk in from with a cow)
  const padRot = Quaternion.lookRotation(Vector3.scale(out, -1), Vector3.Up())
  const pad = engine.addEntity()
  Transform.create(pad, { parent: ROOT,
    position: Vector3.subtract(Vector3.create(LAUNCHER.x, 0, LAUNCHER.z), Vector3.scale(Vector3.rotate(PAD_MODEL_CENTRE, padRot), PAD_SCALE)),
    rotation: padRot,
    scale: Vector3.create(PAD_SCALE, PAD_SCALE, PAD_SCALE)
  })
  GltfContainer.create(pad, { src: 'models/launch-pad.glb', visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })

  const mountRoot = engine.addEntity()
  Transform.create(mountRoot, { parent: ROOT, position: deck, rotation: facing })
  fitted(mountRoot, 'models/cannon-mount.glb', MOUNT_FIT, false)

  barrelRoot = engine.addEntity()
  Transform.create(barrelRoot, { parent: ROOT, position: pivot })
  fitted(barrelRoot, 'models/cannon-barrel.glb', BARREL_FIT, false)
  aimBarrel(dirAtTilt(REST_TILT))

  const hopperRoot = engine.addEntity()
  Transform.create(hopperRoot, { parent: ROOT, position: Vector3.subtract(deck, Vector3.scale(out, HOPPER_BACK)), rotation: facing })
  const hopper = fitted(hopperRoot, 'models/cow-hopper.glb', HOPPER_FIT, true)
  hopperTop = Vector3.add(Transform.get(hopperRoot).position, Vector3.create(0, HOPPER_TOP, 0))

  cannonLight = engine.addEntity()
  Transform.create(cannonLight, { parent: ROOT, position: Vector3.create(LAUNCHER.x, PAD_DECK + 6, LAUNCHER.z) })
  LightSource.create(cannonLight, { active: true, color: PINK, intensity: 900, range: 22, shadow: false, type: LightSource.Type.Point({}) })
  hopperLight = engine.addEntity()
  Transform.create(hopperLight, { parent: ROOT, position: Vector3.add(hopperTop, Vector3.create(0, 1.5, 0)) })
  LightSource.create(hopperLight, { active: true, color: Color3.create(0.4, 1, 0.55), intensity: 300, range: 10, shadow: false, type: LightSource.Type.Point({}) })
  // a low warm light so the deck, stripes and cannon read against the dark floor
  const deckLight = engine.addEntity()
  Transform.create(deckLight, { parent: ROOT, position: Vector3.subtract(Vector3.create(LAUNCHER.x, PAD_DECK + 3, LAUNCHER.z), Vector3.scale(out, 5)) })
  LightSource.create(deckLight, { active: true, color: Color3.create(1, 0.85, 0.7), intensity: 700, range: 16, shadow: false, type: LightSource.Type.Point({}) })

  // Giant pink 3D "DROP COWS / HERE" over the cannon (models/text-drop.glb from tools/build-text.mjs,
  // origin on the bottom line's baseline, reads from -Z, so it billboards like the other signs).
  const SIGN_SCALE = 2.4
  const title = engine.addEntity()
  Transform.create(title, { parent: ROOT, position: Vector3.create(LAUNCHER.x, PAD_DECK + 9.2, LAUNCHER.z), scale: Vector3.create(SIGN_SCALE, SIGN_SCALE, SIGN_SCALE) })
  GltfContainer.create(title, { src: 'models/text-drop.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  Billboard.create(title, { billboardMode: BillboardMode.BM_Y })
  const titleLight = engine.addEntity()
  Transform.create(titleLight, { parent: ROOT, position: Vector3.create(LAUNCHER.x, PAD_DECK + 12, LAUNCHER.z) })
  LightSource.create(titleLight, { active: true, color: PINK, intensity: 250, range: 16, shadow: false, type: LightSource.Type.Point({}) })
  let titleClock = 0
  engine.addSystem((dt) => {
    titleClock += dt
    const k = SIGN_SCALE * (1 + (0.5 + Math.sin(titleClock * 3) * 0.5) * 0.04)
    const t = Transform.getMutable(title)
    t.scale = Vector3.create(k, k, k)
    t.position.y = PAD_DECK + 9.2 + Math.sin(titleClock * 1.3) * 0.25
  })

  launcherLabel = engine.addEntity()
  Transform.create(launcherLabel, { parent: ROOT, position: Vector3.create(LAUNCHER.x, PAD_DECK + 7.1, LAUNCHER.z) })
  Billboard.create(launcherLabel, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(launcherLabel, { text: '', fontSize: 2.4, font: Font.F_SANS_SERIF, textColor: Color4.White(), outlineColor: Color4.Black(), outlineWidth: 0.1, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })

  // Small kudos note under the status line: off for now.
  const SHOW_SIGN = false
  const sign = engine.addEntity()
  Transform.create(sign, { parent: ROOT, position: Vector3.create(LAUNCHER.x, PAD_DECK + 6.2, LAUNCHER.z), scale: SHOW_SIGN ? Vector3.One() : Vector3.Zero() })
  Billboard.create(sign, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(sign, {
    text: t('{0} KUDOS per cow the black hole swallows\nKUDOS buy Alien Costumes from Nov 7', KUDOS.perCow),
    fontSize: 1.8,
    font: Font.F_SANS_SERIF,
    textColor: Color4.create(0.75, 0.85, 1, 1),
    outlineColor: Color4.Black(),
    outlineWidth: 0.1,
    textAlign: TextAlignMode.TAM_MIDDLE_CENTER
  })

  for (const target of [hopper]) {
    pointerEventsSystem.onPointerDown({ entity: target, opts: { button: InputAction.IA_PRIMARY, hoverText: t('Load cow'), maxDistance: 12 } }, onLaunchClick)
  }
  createLaunchPortal()
  engine.addSystem(launchSequenceSystem)
}

// ---- load, charge, fire ---------------------------------------------------------------------
//
// Only the player who clicks sees the loading: their carried cow hops into the hopper, the barrel
// lifts and shakes while it charges, then the shot is sent to the server; everyone sees the
// flight (cowLaunched) leave the muzzle.

const LOAD_T = 0.9
const CHARGE_T = 1.5
const RECOIL_T = 1.3
const SEQ_T = LOAD_T + CHARGE_T + RECOIL_T

/** remote: another player's shot, replayed here for show; it never sends cowLaunch */
let seq: { t: number; cow: Entity | null; from: Vector3; fired: boolean; remote: boolean } | null = null

function beginSequence(from: Vector3, remote: boolean, rare: boolean) {
  if (seq?.cow) engine.removeEntity(seq.cow)
  const cow = engine.addEntity()
  Transform.create(cow, { parent: ROOT, position: from, scale: Vector3.create(CARRY_SCALE, CARRY_SCALE, CARRY_SCALE) })
  cowModel(cow, false, rare)
  moo(hopperTop, 0.8)
  seq = { t: 0, cow, from, fired: false, remote }
}

/** With a cow in hand, E fires it from this close to the basket (metres on the deck), with no aiming: the same as picking one up. */
const LOAD_REACH = 6
/** seconds after a cow is loaded during which E picks nothing up, so the press that fired one cow does not also grab the next */
let loadGuard = 0

function onLaunchClick() {
  if (hubUi.on) return
  // one at a time; a remote replay yields to the local shooter. First, so a press that reaches here twice (E beside the
  // launcher while also aiming at the basket) loads once and says nothing the second time.
  if (seq && !seq.remote) return
  if (!state.carrying) {
    toast(state.cargo > 0 ? t('Bring a cow from the CARGO BAY first.') : t('No cows to launch. Play the cow game to catch more: the saucer waits on the launch pad.'), 5)
    playGlobal(SFX.uiClick, 0.6)
    return
  }
  loadGuard = 0.3
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  const player = p ? toScene(p) : hopperTop
  const rare = state.carryingRare
  dropCarried()
  const from = Vector3.add(player, Vector3.create(0, 1.0, 0))
  beginSequence(from, false, rare)
  room.send('cowLoading', { from: '', x: from.x, y: from.y, z: from.z })
  refreshPen()
  pushHud()
}

/** Someone else dropped a cow in the launcher: play the loading, charge and recoil for them too. */
function onCowLoading(data: { from: string; x: number; y: number; z: number }) {
  if (data.from === (getPlayer()?.userId || '').toLowerCase()) return
  if (seq) return // the cannon is already busy here; their flight will still show
  beginSequence(Vector3.create(data.x, data.y, data.z), true, rareCarrierList.includes(data.from.toLowerCase()))
}

const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2)

function launchSequenceSystem(dt: number) {
  idleClock += dt
  if (pickupPending > 0) pickupPending -= dt
  if (loadGuard > 0) loadGuard -= dt
  if (!seq) {
    if (!barrelRoot) return
    aimBarrel(dirAtTilt(REST_TILT + idleTilt(), idleYaw()))
    LightSource.getMutable(cannonLight).intensity = 900 + Math.sin(idleClock * 1.7) * 250
    LightSource.getMutable(hopperLight).intensity = 300 + Math.sin(idleClock * 2.3 + 2) * 120
    if (Math.random() < dt * 0.35) puffTrail(hopperTop, Color3.create(0.5, 1, 0.6), 0.5)
    return
  }
  seq.t += dt
  const t = seq.t
  const light = LightSource.getMutable(cannonLight)
  const hl = LightSource.getMutable(hopperLight)

  if (t < LOAD_T) {
    // the cow hops in an arc from your hands into the hopper and shrinks away into it
    const u = t / LOAD_T
    const p = lerp(seq.from, hopperTop, u)
    p.y += Math.sin(u * Math.PI) * 2.5
    const tr = Transform.getMutable(seq.cow!)
    tr.position = p
    tr.rotation = Quaternion.fromEulerDegrees(u * 360, 0, u * 180)
    const k = CARRY_SCALE * (u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2)
    tr.scale = Vector3.create(k, k, k)
    hl.intensity = 300 + u * 900
    return
  }
  if (seq.cow) {
    engine.removeEntity(seq.cow)
    seq.cow = null
    puffTrail(hopperTop, Color3.create(0.5, 1, 0.6), 1.2)
    playAt(SFX.beamCharge, pivot, 0.9)
    // the portal tears open in front of the barrel while it charges; the shot flies through it
    const fire = dirAtTilt(FIRE_TILT)
    openPortal(portalPoint(fire), fire, CHARGE_T + 1.3)
  }
  const c = t - LOAD_T
  if (c < CHARGE_T) {
    // barrel lifts to firing angle and shakes harder as it charges
    const u = easeInOut(Math.min(1, c / CHARGE_T))
    const dir = dirAtTilt(REST_TILT + idleTilt() * (1 - u) + (FIRE_TILT - REST_TILT) * u, idleYaw() * (1 - u))
    aimBarrel(dir)
    const jitter = 0.08 * u
    const bt = Transform.getMutable(barrelRoot)
    bt.position = Vector3.add(bt.position, Vector3.create(rand(-jitter, jitter), rand(-jitter, jitter), rand(-jitter, jitter)))
    light.intensity = 900 + 2600 * u
    hl.intensity = 1200 - 900 * u
    if (Math.random() < 0.3) puffTrail(Vector3.add(muzzle, Vector3.create(rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5))), Color3.create(1, 0.5, 0.85), 0.5)
    return
  }
  if (!seq.fired) {
    seq.fired = true
    aimBarrel(dirAtTilt(FIRE_TILT))
    if (!seq.remote) room.send('cowLaunch', { v: 1 })
    playAt(SFX.launch, muzzle, 1)
    burstExplosion(muzzle, 1.6, PALETTES.cow)
  }
  const r = c - CHARGE_T
  if (r < RECOIL_T) {
    // kick back along the barrel, settle, and ease back down to the rest angle
    const u = r / RECOIL_T
    const recoil = 1.1 * Math.exp(-u * 6) * Math.max(0, 1 - u * 2.5)
    const settle = easeInOut(Math.min(1, Math.max(0, (u - 0.25) / 0.75)))
    aimBarrel(dirAtTilt(FIRE_TILT + (REST_TILT - FIRE_TILT) * settle), recoil)
    light.intensity = 3500 - 2600 * u
    hl.intensity = 300
    return
  }
  aimBarrel(dirAtTilt(REST_TILT))
  light.intensity = 900
  seq = null
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`
}

// ---- flights and floating cows ----------------------------------------------------------

interface FloatingCow {
  id: number
  owner: string
  rare: boolean
  entity: Entity
  rho: number
  phi: number
  y: number
  spin: Vector3
  bob: number
}
interface Flight {
  cow: FloatingCow
  t: number
  from: Vector3
  dir: Vector3 // barrel direction at the shot; the path leaves straight along it
}
const floating = new Map<number, FloatingCow>()
/** Tells the HUD how many cows are outside, and how many golden ones among them are this player's (the tracker waits on those). */
function countFloating() {
  kudosHud.floating = floating.size
  const me = (getPlayer()?.userId || '').toLowerCase()
  let gold = 0
  if (me) for (const cow of floating.values()) if (cow.rare && cow.owner.toLowerCase() === me) gold++
  kudosHud.goldOutside = gold
}
const flights: Flight[] = []
const sucking: { cow: FloatingCow; t: number; start: Vector3; angle: number }[] = []

function makeFloating(data: { id: number; owner: string; rare: boolean; rho: number; phi: number; y: number }): FloatingCow {
  const entity = engine.addEntity()
  Transform.create(entity, { parent: ROOT, position: polar(data.rho, data.phi, data.y), scale: Vector3.create(FLOAT_SCALE, FLOAT_SCALE, FLOAT_SCALE) })
  cowModel(entity, false, data.rare)
  const cow: FloatingCow = { id: data.id, owner: data.owner, rare: data.rare, rho: data.rho, phi: data.phi, y: data.y, entity, spin: Vector3.create(rand(-25, 25), rand(-25, 25), rand(-25, 25)), bob: rand(0, TAU) }
  floating.set(data.id, cow)
  countFloating()
  return cow
}

function onCowLaunched(data: { tutorial: boolean; kudos: number; classification: number; id: number; owner: string; rare: boolean; rho: number; phi: number; y: number }) {
  if (floating.has(data.id)) return
  if (!portalOpen()) openPortal(portalPoint(launchDir), launchDir, 1.4) // someone else fired: show their portal too
  if (data.tutorial) {
    firstLaunch(Vector3.clone(muzzle), polar(data.rho, data.phi, data.y), data.owner.toLowerCase() === (getPlayer()?.userId || '').toLowerCase(), data.kudos)
    return
  }
  const cow = makeFloating(data)
  Transform.getMutable(cow.entity).position = Vector3.clone(muzzle)
  flights.push({ cow, t: 0, from: Vector3.clone(muzzle), dir: Vector3.clone(launchDir) })
  if (data.classification >= 0) startClassification(cow.entity, data.classification)
}

// ---- black hole --------------------------------------------------------------------------

interface Hole {
  root: Entity
  /** the ball, its halo and its disc (blackHole.ts) */
  look: HoleLook
  light: Entity
  phi0: number
  seconds: number
  t: number
  queue: { id: number; at: number }[]
  setHum: (v: number) => void
}
let hole: Hole | null = null
let holeSpare: Hole | null = null
let holeSize = 1
/** The shared cosmos grows the hole: a multiplier on its size and glow. */
export function setHoleSize(k: number) {
  holeSize = k
}
/** against the star wall; the hole stands in from here by standOff(size), more as it grows (blackHoleShape.ts) */
const HOLE_RHO = R + 23
const HOLE_Y = 14
/** longest the feeding shot may hold the camera (seconds); E ends it sooner */
const FEEDING_SHOT_MAX = 20

function createHoleEntities(): Hole {
  const root = engine.addEntity()
  Transform.create(root, { parent: ROOT, position: polar(HOLE_RHO, 0, HOLE_Y), scale: Vector3.Zero() })
  const look = createHoleLook(root)
  const light = engine.addEntity()
  Transform.create(light, { parent: root })
  LightSource.create(light, { active: false, color: PURPLE, intensity: 3000, range: 80, shadow: false, type: LightSource.Type.Point({}) })
  const setHum = attachLoop(root, SFX.blackHole, 0)
  return { root, look, light, phi0: 0, seconds: 1, t: 0, queue: [], setHum }
}

function onBlackHole(data: { phi: number; seconds: number; ids: number[]; caller: string }) {
  if (!hole) hole = createHoleEntities()
  hole.phi0 = data.phi
  hole.seconds = Math.max(6, data.seconds)
  hole.t = 0
  const ids = data.ids.filter((id) => floating.has(id) && !doomed.has(id))
  const first = 3
  const last = hole.seconds - 4
  hole.queue = ids.map((id, i) => ({ id, at: first + ((last - first) * (i + 0.5)) / Math.max(1, ids.length) }))
  LightSource.getMutable(hole.light).active = true
  hole.setHum(0.9)
  {
    const pass = hole
    // The feeding shot is this player's payoff, so it only takes the camera when the hole is
    // eating cows they launched, and never from someone who is carrying a cow, loading the
    // cannon, listening to a tape or still being walked through their first loop.
    // feedingCinematic.ts adds its own guards (in a round, another camera already running)
    // and E skips it.
    const me = (getPlayer()?.userId || '').toLowerCase()
    const mine = ids.filter((id) => floating.get(id)?.owner.toLowerCase() === me).length
    const guided = onboarding.stage !== 'start' && onboarding.stage !== 'done'
    if (mine > 0 && !state.carrying && !guided && !(seq && !seq.remote) && !isRadioPlaying()) {
      // a short moment, not the whole pass: it ends two seconds after the last cow has gone in
      let emptyAt = -1
      startFeedingCinematic(Math.min(pass.seconds, FEEDING_SHOT_MAX), () => {
        if (hole !== pass) return []
        if (pass.queue.length + sucking.length > 0) emptyAt = -1
        else if (emptyAt < 0) emptyAt = pass.t
        else if (pass.t - emptyAt > 2) return []
        const points = [holePosition(pass)]
        for (const q of pass.queue) {
          const cow = floating.get(q.id)
          if (cow) points.push(Transform.get(cow.entity).position)
        }
        for (const s of sucking) points.push(Transform.get(s.cow.entity).position)
        return points
      }, ids.length, lookSize(holeSize))
    }
  }
  state.nextHoleIn = KUDOS.holePeriodSeconds
  kudosHud.holeCalled = false
  if (!ids.length) return
  if (data.caller) toast(ids.length === 1 ? t('{0} called the black hole. It is taking 1 cow at double pay.', data.caller) : t('{0} called the black hole. It is taking {1} cows at double pay.', data.caller, ids.length), 6)
  else toast(ids.length === 1 ? t('A black hole is passing the windows. It is taking 1 cow.') : t('A black hole is passing the windows. It is taking {0} cows.', ids.length), 6)
}

/** Someone paid to bring the hole early: the clock everyone is watching jumps to the new arrival. */
function onHoleCalled(data: { name: string; seconds: number }) {
  state.nextHoleIn = data.seconds
  kudosHud.nextHoleIn = data.seconds
  kudosHud.holeCalled = true
  const player = Transform.getOrNull(engine.PlayerEntity)
  // heard and announced in the dome only: nobody mid-round is interrupted by it
  if (hud.mode !== 'hidden' || zoomUi.active || (player && toScene(player.position).y > DOME_CEILING)) return
  playGlobal(SFX.holeCall, 0.7)
  toast(t('{0} called the black hole. It arrives in {1} seconds and pays double.', data.name, data.seconds), 6)
}

/**
 * Where a cow is on its way into the hole (`ease` 0..1). It travels along the ring, the short
 * way round, so it stays among the stars: a straight line or a wide orbit from the far side
 * would take it through the ship or out through the star wall. On top of that it corkscrews,
 * flat against the windows, starting and ending at nothing so there is no jump at either end.
 */
function suckPath(start: Vector3, centre: Vector3, ease: number, angle: number) {
  const from = { rho: Math.hypot(start.x - CENTER.x, start.z - CENTER.z), phi: Math.atan2(start.x - CENTER.x, start.z - CENTER.z) }
  const to = { rho: Math.hypot(centre.x - CENTER.x, centre.z - CENTER.z), phi: Math.atan2(centre.x - CENTER.x, centre.z - CENTER.z) }
  let turn = (to.phi - from.phi) % TAU
  if (turn > Math.PI) turn -= TAU
  if (turn < -Math.PI) turn += TAU
  const phi = from.phi + turn * ease
  const along = polar(from.rho + (to.rho - from.rho) * ease, phi, start.y + (centre.y - start.y) * ease)
  const radius = Math.sin(Math.PI * ease) * Math.min(5, Vector3.distance(start, centre) * 0.25)
  const a = angle + ease * TAU * 1.5
  return Vector3.create(along.x + Math.cos(phi) * Math.cos(a) * radius, along.y + Math.sin(a) * radius, along.z - Math.sin(phi) * Math.cos(a) * radius)
}

function holePosition(h: Hole) {
  // Sweeps a third of the ring over the pass, facing the dome.
  const phi = h.phi0 + (TAU / 3) * (h.t / h.seconds)
  return polar(HOLE_RHO - standOff(holeSize), phi, HOLE_Y + Math.sin(h.t * 0.7) * 1.5)
}

// ---- systems ------------------------------------------------------------------------------

let clock = 0
function system(dt: number) {
  clock += dt

  if (state.synced && state.nextHoleIn > 0) {
    state.nextHoleIn -= dt
    kudosHud.nextHoleIn = state.nextHoleIn
  }
  if (plasmaBars.length && clock % 0.1 < dt) setPlasma(0.5 + 0.5 * Math.sin(clock * 2.6))
  if (launcherLabel && (clock % 0.5) < dt) {
    TextShape.getMutable(launcherLabel).text = state.synced ? t('black hole in {0}  ·  {1} of yours floating', formatTime(state.nextHoleIn), state.launched) : ''
  }

  for (const cow of pen) {
    if (!cow.shown) continue
    cow.timer -= dt
    if (cow.timer > 0) continue
    cow.timer = rand(3, 8)
    cow.heading = rand(0, 360)
    Transform.getMutable(cow.entity).rotation = Quaternion.fromEulerDegrees(0, cow.heading, 0)
    if (Math.random() < 0.15) moo(Vector3.create(cow.home.x, 1, cow.home.z), 0.4)
  }

  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i]
    f.t += dt / FLIGHT_SECONDS
    const target = polar(f.cow.rho, f.cow.phi, f.cow.y)
    const t = Math.min(1, f.t)
    // cubic bezier: straight out of the muzzle for most of the way, then bending to its ring slot
    const dist = Vector3.distance(f.from, target)
    const p1 = Vector3.add(f.from, Vector3.scale(f.dir, dist * 0.55))
    const p2 = lerp(target, p1, 0.3)
    const ab = lerp(f.from, p1, t)
    const bc = lerp(p1, p2, t)
    const cd = lerp(p2, target, t)
    const tr = Transform.getMutable(f.cow.entity)
    tr.position = lerp(lerp(ab, bc, t), lerp(bc, cd, t), t)
    tr.rotation = Quaternion.fromEulerDegrees(clock * 300, clock * 120, 0)
    if (t >= 1) flights.splice(i, 1)
  }

  const inFlight = new Set(flights.map((f) => f.cow.id))
  const beingSucked = new Set(sucking.map((s) => s.cow.id))
  for (const cow of floating.values()) {
    if (inFlight.has(cow.id) || beingSucked.has(cow.id)) continue
    cow.phi += (FLOAT_SPEED * dt) / cow.rho
    const tr = Transform.getMutable(cow.entity)
    tr.position = polar(cow.rho, cow.phi, cow.y + Math.sin(clock * 0.4 + cow.bob) * 0.5)
    tr.rotation = Quaternion.fromEulerDegrees(clock * cow.spin.x, clock * cow.spin.y, clock * cow.spin.z)
  }

  if (hole) {
    const h = hole
    h.t += dt
    const pos = holePosition(h)
    const grow = Math.min(1, h.t / 3, Math.max(0, (h.seconds - h.t) / 3))
    const root = Transform.getMutable(h.root)
    root.position = pos
    const size = grow * lookSize(holeSize)
    root.scale = Vector3.create(size, size, size)
    // faces whoever is watching, disc turning
    updateHoleLook(h.look, dt, pos)
    LightSource.getMutable(h.light).intensity = (2200 + Math.sin(clock * 5) * 800) * holeSize
    h.setHum(grow * 0.9)

    while (h.queue.length && h.queue[0].at <= h.t) {
      const { id } = h.queue.shift()!
      const cow = floating.get(id)
      if (cow) {
        const flight = flights.findIndex((f) => f.cow.id === id)
        if (flight >= 0) flights.splice(flight, 1)
        sucking.push({ cow, t: 0, start: Vector3.clone(Transform.get(cow.entity).position), angle: rand(0, TAU) })
        moo(Transform.get(cow.entity).position, 0.9)
      }
    }
    if (h.t >= h.seconds) {
      for (const { id } of h.queue) removeFloating(id)
      h.queue = []
      LightSource.getMutable(h.light).active = false
      h.setHum(0)
      root.scale = Vector3.Zero()
      hole = null
      holeSpare = h
    }
  }

  for (let i = sucking.length - 1; i >= 0; i--) {
    const s = sucking[i]
    s.t += dt / 1.8
    const t = Math.min(1, s.t)
    const centre = hole ? holePosition(hole) : s.start
    const ease = t * t
    const tr = Transform.getMutable(s.cow.entity)
    tr.position = suckPath(s.start, centre, ease, s.angle)
    const sc = FLOAT_SCALE * (1 - ease)
    tr.scale = Vector3.create(sc, sc, sc)
    tr.rotation = Quaternion.fromEulerDegrees(clock * 400, clock * 500, 0)
    if (t >= 1) {
      if (hole) playAt(SFX.catch, centre, 0.6, 0.7)
      removeFloating(s.cow.id)
      sucking.splice(i, 1)
    }
  }
}

function removeFloating(id: number) {
  const cow = floating.get(id)
  if (!cow) return
  engine.removeEntity(cow.entity)
  floating.delete(id)
  doomed.delete(id)
  countFloating()
}

/** Floating cows a raider has picked: the black hole leaves them alone, battles.ts finishes them. */
const doomed = new Set<number>()

export interface CowTarget {
  id: number
  position: () => Vector3
  /** Blow it up: removes the cow entity. */
  destroy: () => void
}

/** Hand a floating cow over to the raiders. Null when this client never saw it. */
export function claimFloatingCow(id: number): CowTarget | null {
  const cow = floating.get(id)
  if (!cow || doomed.has(id)) return null
  doomed.add(id)
  return {
    id,
    position: () => (floating.has(id) ? Vector3.clone(Transform.get(cow.entity).position) : polar(cow.rho, cow.phi, cow.y)),
    destroy: () => {
      removeFloating(id)
      for (const f of vaporisedListeners) f()
    }
  }
}

const vaporisedListeners: (() => void)[] = []
/** Called on this client at the moment a raider blows up a floating cow. */
export function onCowVaporised(f: () => void) {
  vaporisedListeners.push(f)
}

// ---- wiring --------------------------------------------------------------------------------

export function refreshCargo() {
  room.send('cargoGet', { v: 1 })
}

function createNearbyPickup() {
  engine.addSystem(() => {
    pickupHud.text = ''
    pickupHud.load = false
    if (hubUi.on) return
    if (!state.synced || hud.mode !== 'hidden' || zoomUi.active || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return
    const player = Transform.getOrNull(engine.PlayerEntity)
    if (!player) return
    const position = toScene(player.position)
    // only on the deck: the pasture is straight above it, so a player up there can be standing over the launcher
    if (position.y > DOME_CEILING) return
    if (state.carrying) {
      // A cow in hand: E beside the launcher fires it. Aiming at the basket and pressing E still works from further off.
      if ((seq && !seq.remote) || flatDistance(position, hopperTop) > LOAD_REACH) return
      pickupHud.rare = state.carryingRare
      pickupHud.load = true
      pickupHud.text = t('E · FIRE COW')
      if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) onLaunchClick()
      return
    }
    let nearest: PenCow | undefined
    let distance = 9 * 9 // Preserve the original pickup reach; aiming is no longer required.
    for (const cow of pen) {
      if (!cow.shown) continue
      const target = Transform.get(cow.entity).position
      const d = Vector3.distanceSquared(target, position)
      if (d <= distance) { distance = d; nearest = cow }
    }
    if (!nearest) return
    pickupHud.rare = nearest.rare
    pickupHud.text = pickupPending > 0 ? t('Picking up...') : t('E · PICK UP COW')
    if (pickupPending <= 0 && loadGuard <= 0 && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) pickUp(nearest)
  })
}

export function createCargoLoop() {
  // Visual replay only in local preview. Never sends reward or tutorial messages.
  let preview = false
  void getRealm({}).then((r) => { preview = r.realmInfo?.isPreview === true }).catch(() => {})
  engine.addSystem(() => {
    if (!preview || zoomUi.active || hud.mode !== 'hidden' || MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return
    const player = Transform.getOrNull(engine.PlayerEntity)
    if (!player || Vector3.distance(toScene(player.position), Vector3.create(LAUNCHER.x, 1, LAUNCHER.z)) > 7) return
    if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) {
      // out past the launcher, where a real first cow is sent (kudosServer.ts launch)
      firstLaunch(Vector3.clone(muzzle), polar(R + 10, Math.atan2(LAUNCHER.x - CENTER.x, LAUNCHER.z - CENTER.z), 12), true, 0, true)
    }
  })
  createCargoBay()
  createLauncher()
  createNearbyPickup()
  engine.addSystem(system)
  engine.addSystem(carriedVisibilitySystem)
  kudosHud.onCallHole = () => {
    playGlobal(SFX.uiClick, 0.7)
    room.send('holeCall', { v: 1 })
  }
  // ship upgrades (src/shared/ship.ts): the server takes the kudos and answers with the wallet
  kudosHud.onFit = (id: string) => {
    playGlobal(SFX.uiClick, 0.7)
    room.send('shipBuy', { id })
  }

  room.onMessage('cargoState', (data) => {
    syncTutorial(data.tutorialComplete, data.tutorialCowGranted)
    if (!(seq && !seq.remote)) tutorialCarrying(state.carrying)
    // a promotion is worth a sound: the server's line already names the new rank
    if (state.synced && rankFor(data.earned) > rankFor(state.earned)) playGlobal(SFX.rankUp, 0.7)
    state.cargo = data.cargo
    state.kudos = data.kudos
    state.earned = data.earned
    state.today = data.today
    state.launched = data.launched
    state.nextHoleIn = data.nextHoleIn
    if (data.ship) {
      // a part was fitted: the server's line says which, and it is worth a sound
      if (state.synced && data.ship.some((level, i) => level > (kudosHud.ship[i] ?? 0))) playGlobal(SFX.ringChime, 0.8)
      kudosHud.ship = [...data.ship]
    }
    state.synced = true
    syncStory(data.chapter, data.storyAt)
    refreshPen()
    pushHud()
    if (data.text) toast(t(hubUi.on ? tvLine(data.text) : data.text), 7)
  })
  room.onMessage('cowsFloating', (data) => {
    for (const c of data.cows) if (!floating.has(c.id)) makeFloating(c)
  })
  room.onMessage('penState', (data) => {
    onPenState({ cows: data.cows, rare: data.rare, carriers: [...data.carriers], rareCarriers: [...data.rareCarriers] })
  })
  room.onMessage('holeCalled', (data) => onHoleCalled(data))
  room.onMessage('cowLoading', (data) => onCowLoading(data))
  room.onMessage('cowLaunched', (data) => {
    if (!data.tutorial && data.owner.toLowerCase() === (getPlayer()?.userId || '').toLowerCase()) completeOnboarding()
    onCowLaunched(data)
  })
  // built before the first pass, so its pictures are already loaded when it arrives
  holeSpare = createHoleEntities()
  room.onMessage('blackHole', (data) => {
    if (hole) {
      // a second pass while one is running (overflow): just take the cows
      for (const id of data.ids) if (!doomed.has(id)) removeFloating(id)
      return
    }
    if (holeSpare) {
      hole = holeSpare
      holeSpare = null
    }
    onBlackHole(data)
  })

  // Ask once the room is up and keep asking every few seconds until the server answers;
  // after that the server pushes after every round, launch and black hole.
  let nextAsk = 2
  engine.addSystem((dt) => {
    if (state.synced && !onboarding.pendingCow) return
    nextAsk -= dt
    if (nextAsk > 0) return
    nextAsk = 5
    if (onboarding.pendingCow) room.send('tutorialCatch', { v: 1 })
    refreshCargo()
  })
}

/**
 * Where a cow fired for show starts and ends: the launcher's muzzle, and a spot out past it among
 * the stars where a hole can open for it (the first delivery and the volley, client/volley.ts).
 */
export function launcherShot() {
  return { from: Vector3.clone(muzzle), end: polar(R + 10, Math.atan2(LAUNCHER.x - CENTER.x, LAUNCHER.z - CENTER.z), 12) }
}
