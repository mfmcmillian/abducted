import { onboarding, tutorialPractice, tutorialAborted, finishTutorialHandoff } from './onboarding'
import { createPastureVisuals, captureVisual, hidePastureBeam, drawPastureBeam } from './pastureVisuals'
import { createPasturePlace, drawCowShadow } from './pasturePlace'
import {
  AudioSource,
  AvatarModifierArea,
  Billboard,
  BillboardMode,
  AvatarModifierType,
  CameraModeArea,
  CameraType,
  ColliderLayer,
  engine,
  Entity,
  Font,
  GltfContainer,
  GltfNodeModifiers,
  InputAction,
  InputModifier,
  inputSystem,
  LightSource,
  Material,
  MaterialTransparencyMode,
  MeshCollider,
  MeshRenderer,
  PointerEventType,
  TextAlignMode,
  TextShape,
  TextureFilterMode,
  TextureWrapMode,
  Transform,
  TriggerArea,
  triggerAreaEventsSystem,
  VisibilityComponent
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import { announce, moo, playGlobal, SFX } from './sfx'
import { movePlayerTo } from '~system/RestrictedActions'
import { ARENA_FLY_HEIGHT, ARENA_SIZE, ARENA_Y, CENTER, LANDING, LAUNCH_PAD, LEADERBOARD } from '../layout'
import { GAME, RULESET } from '../shared/gameConfig'
import { chargeFor, cooldownFor, createPasture, endRun, goldenLeft, haulName, moving, practiceField, resetBeam, resetField, startRun, step, type Input, type PastureEvent } from '../shared/pasture'
import { CREW_RANKS, formatLong, GOLDEN, secondsToNextWeek } from '../shared/crew'
import { room } from '../shared/messages'
import { SHIP_PARTS, tuneFor } from '../shared/ship'
import { hubUi, hud, kudosHud, startUi, storyHud, toast, zoomUi, type BeamState, type FeedState } from './ui'
import { FLOOR_Y, ROOT, sceneToWorld } from './root'
import { t } from './i18n'
import { PANE_BOTTOM, PANE_H, paneMount, paneWidth } from './pane'
import { SCORE_BOARD, scoreBoardLayout } from './scoreboardLayout'
import { saucerShown } from './pilotView'
import { createPod, launchPod, podBusy, POD_CHARGE_SECONDS, releasePod, sealPod } from './pod'
import { startVolley, volleyBusy } from './volley'

/**
 * The cow game (TheCowCatchingGame PRD v1.0, P0).
 *
 * The dome is the lobby: step into the abduction pod (pod.ts). It seals behind you, the
 * ship counts you down and transfers you to the sky pasture above the dome. Up there you ARE
 * the saucer (first person, saucer under your feet). First visit gets a practice cow with
 * no clock; then 3-2-1-GO and a 180 second round. On the results the round's cows are fed to the
 * black hole with one button (FEED THE BLACK HOLE, client/volley.ts shows it), then play again or
 * back down to the dome. A player who has never played is put in the pod by the ship as soon as
 * the opening lets go of them (startUi.onFly), so the first thing anybody does is fly.
 *
 * The rules are src/shared/pasture.ts (ruleset 2, the herd game): cows in herds, a beam that
 * takes every cow that stays in it and grows wider while the button is held, the second cow in a
 * drop worth double and the third triple, a combo that a miss resets, and a stampede to end on.
 * This file steps those rules every frame and draws, sounds and reports what they did.
 *
 * With the TV as the game's menu (ui.tsx hubUi, how the scene runs) nobody walks the dome. GO
 * OUTSIDE on the TV puts the player in the pod (hud.onPlay); leaving a round, however it is
 * left, puts them back in front of the TV with the line that would have been a toast
 * (hubUi.toMenu). LAUNCH ALL COWS is pressed there too: the TV lets go of the screen for the
 * shot (hubUi.leave) and has it back when the shot is over. The ship is only ever seen in those
 * shots, and nobody else's avatar is in them.
 */

type Phase = 'idle' | 'pickup' | 'arriving' | 'practice' | 'countdown' | 'playing' | 'finalizing' | 'results' | 'feeding'

const HALF = GAME.fieldSize / 2
const ARENA_CENTER = Vector3.create(CENTER.x, ARENA_Y, CENTER.z)
const FLY_Y = ARENA_Y + ARENA_FLY_HEIGHT
const BEAM_TOP = FLY_Y - 1.5
const SAUCER_SCALE = 1.6
const BEAM_H = BEAM_TOP - ARENA_Y
const COW_SCALE = 1.6
/** Seconds the results screen ignores E and F, so a press meant for the beam is not read as a choice. */
const RESULTS_GUARD = 1.5
/** Thickness of the invisible walls round the field (their inner faces stand at the fence). */
const WALL_DEPTH = 8
/** A saucer this far outside the fence got through a wall: it is put back on the field. */
const OUTSIDE_SLACK = 1.5
/** Anything above this (scene metres) is the pasture or the way up to it, not the dome. */
const ABOVE_DOME = ARENA_Y - 20

let phase: Phase = 'idle'
let phaseTime = 0
let practiced = false
let sessionBest = 0
let inputLocked = false

/** The scored run. A replay makes a new one. */
let runId = 0
/** The cows, the herds, the beam and the score (src/shared/pasture.ts). Everything below draws them. */
const field = createPasture()
const run = field.run
/** One model for each cow of the rules, which of them is showing, and which is showing the golden model. */
const cowEntities: Entity[] = []
const cowShown: boolean[] = []
const cowGold: boolean[] = []
/** Seconds since the scene started, for what has to happen a beat later. */
let clock = 0
/** A golden cow went up in the drop that is on its way: its callout is gold. */
let haulGold = false
/** Sounds that follow a drop a beat apart: one for each cow going up. */
const later: { at: number; play: () => void }[] = []

let playerUfo: Entity
let playerBeam: Entity
let playerLight: Entity
let aimMarker: Entity
/** What marks out the golden cow: a gold ring on the grass round it and a gold light over it. */
let goldRing: Entity
let goldLight: Entity
/** The hum of the ring growing while the beam button is held: on its own emitter, so letting go cuts it. */
let widenSound: Entity

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

// ---------------------------------------------------------------------------
// Launch pad in the dome (the lobby's Play interaction)

/** Middle of the pod, facing out of the doorway: where the boarding shot (pod.ts) expects the pilot. */
function standInPod() {
  const out = sceneToWorld(Vector3.create(CENTER.x, 1.6, CENTER.z))
  void movePlayerTo({ newRelativePosition: sceneToWorld(Vector3.create(LAUNCH_PAD.x, 0.3, LAUNCH_PAD.z)), cameraTarget: out, avatarTarget: out })
}

function createLaunchPad() {
  createPod(() => {
    if (phase !== 'idle' || volleyBusy()) return
    phase = 'pickup'
    phaseTime = 0
    setInputLocked(true)
    standInPod()
    sealPod()
  })
  // nobody is on the deck to read a sign: the pod is only seen in its own shot
  if (hubUi.on) return

  // Giant pink 3D "PLAY ME! / STAND HERE" above the pod (models/text-play.glb, tools/build-text.mjs).
  const PLAY_SCALE = 2.6
  const sign = engine.addEntity()
  Transform.create(sign, { parent: ROOT,
    position: Vector3.create(LAUNCH_PAD.x, 13.5, LAUNCH_PAD.z),
    scale: Vector3.create(PLAY_SCALE, PLAY_SCALE, PLAY_SCALE)
  })
  GltfContainer.create(sign, { src: 'models/text-play.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  Billboard.create(sign, { billboardMode: BillboardMode.BM_Y })
  const signLight = engine.addEntity()
  Transform.create(signLight, { parent: ROOT, position: Vector3.create(LAUNCH_PAD.x, 7.5, LAUNCH_PAD.z) })
  LightSource.create(signLight, { active: true, color: Color3.create(1, 0.35, 0.8), intensity: 200, range: 14, shadow: false, type: LightSource.Type.Point({}) })
  let signClock = 0
  engine.addSystem((dt) => {
    signClock += dt
    const glow = 0.5 + Math.sin(signClock * 3) * 0.5
    const s = PLAY_SCALE * (1 + glow * 0.04)
    const t = Transform.getMutable(sign)
    t.scale = Vector3.create(s, s, s)
    t.position.y = 13.5 + Math.sin(signClock * 0.9) * 0.25
    LightSource.getMutable(signLight).intensity = 130 + glow * 140
  })
}

// ---------------------------------------------------------------------------
// Sky pasture

function createArena() {
  createPastureVisuals()
  // The place: the farmland and the field painted on the ground, the hills, the farm, the lamps
  // and the cows' shadows (pasturePlace.ts). The fence stands on the field's edge (pastureVisuals.ts);
  // behind it are invisible walls, so the saucer slides along the edge instead of leaving.
  createPasturePlace(GAME.cowCount)
  for (let i = 0; i < 4; i++) {
    const along = i < 2
    const sign = i % 2 === 0 ? -1 : 1
    // Thick, so a fast or low-frame-rate client (phones) cannot step through it in one frame:
    // the inner face still stands at the fence line, the rest is depth behind it.
    const wall = engine.addEntity()
    Transform.create(wall, { parent: ROOT,
      position: Vector3.create(ARENA_CENTER.x + (along ? 0 : sign * (HALF + WALL_DEPTH / 2)), FLY_Y + 4, ARENA_CENTER.z + (along ? sign * (HALF + WALL_DEPTH / 2) : 0)),
      scale: along ? Vector3.create(GAME.fieldSize + 2 * WALL_DEPTH, 12, WALL_DEPTH) : Vector3.create(WALL_DEPTH, 12, GAME.fieldSize + 2 * WALL_DEPTH)
    })
    MeshCollider.setBox(wall, ColliderLayer.CL_PHYSICS)
  }
  // Invisible deck the player (saucer) hovers on.
  const deck = engine.addEntity()
  Transform.create(deck, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, FLY_Y - 0.1, ARENA_CENTER.z), scale: Vector3.create(ARENA_SIZE, 0.2, ARENA_SIZE) })
  MeshCollider.setBox(deck, ColliderLayer.CL_PHYSICS)

  // Up here you are a saucer: first person so nothing blocks the view of the field.
  // Covers the whole pasture volume, from below the grass to well above flying height, so
  // other players are hidden whether they are flying, landing or standing on the field.
  const PASTURE_VOLUME = Vector3.create(190, 60, 190)
  const volumeAt = sceneToWorld(Vector3.create(ARENA_CENTER.x, ARENA_Y + 14, ARENA_CENTER.z))
  // Two entities, one for each kind of area. The Explorer gives an entity one trigger volume, and
  // whichever area claims it first is the only one that works: with both on one entity the camera
  // area won, its volume answers to the local player alone, and no other pilot was ever hidden.
  const hideArea = engine.addEntity()
  Transform.create(hideArea, { position: volumeAt })
  AvatarModifierArea.create(hideArea, {
    area: PASTURE_VOLUME,
    modifiers: [AvatarModifierType.AMT_HIDE_AVATARS, AvatarModifierType.AMT_HIDE_NAMETAGS, AvatarModifierType.AMT_DISABLE_PASSPORTS],
    excludeIds: []
  })
  const cameraArea = engine.addEntity()
  Transform.create(cameraArea, { position: volumeAt })
  CameraModeArea.create(cameraArea, { area: PASTURE_VOLUME, mode: CameraType.CT_FIRST_PERSON })
  // With the TV as the menu the game is played alone, and everybody stands in the same few places on the ship: nobody
  // else's avatar is in the pod's shot. The player's own is left in (it is who the pod takes), which needs their id,
  // and that is known a moment after the scene starts. Its own entity, as above.
  if (hubUi.on) {
    const solo = (dt: number) => {
      const me = (getPlayer()?.userId || '').toLowerCase()
      if (!me) return
      engine.removeSystem(solo)
      const soloArea = engine.addEntity()
      Transform.create(soloArea, { position: sceneToWorld(Vector3.create(CENTER.x, 26, CENTER.z)) })
      AvatarModifierArea.create(soloArea, {
        area: Vector3.create(190, 60, 190),
        modifiers: [AvatarModifierType.AMT_HIDE_AVATARS, AvatarModifierType.AMT_HIDE_NAMETAGS, AvatarModifierType.AMT_DISABLE_PASSPORTS],
        excludeIds: [me]
      })
    }
    engine.addSystem(solo)
  }

  playerUfo = engine.addEntity()
  Transform.create(playerUfo, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, BEAM_TOP, ARENA_CENTER.z), scale: Vector3.Zero() })
  GltfContainer.create(playerUfo, { src: 'models/ufo.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  VisibilityComponent.create(playerUfo, { visible: false })
  const collector = engine.addEntity()
  Transform.create(collector, { parent: playerUfo, position: Vector3.create(0,0.015,0), scale: Vector3.create(0.7,1,0.7) })
  GltfContainer.create(collector, { src: 'models/beam-ring.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  GltfNodeModifiers.create(collector, { modifiers: [{ path: 'Ring', material: { material: { $case: 'pbr', pbr: {
    texture: Material.Texture.Common({ src: 'images/pasture-metal.png', wrapMode: TextureWrapMode.TWM_REPEAT }),
    albedoColor: Color4.White(), metallic:0.75, roughness:0.4
  } } } }] })

  playerBeam = engine.addEntity()
  Transform.create(playerBeam, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, ARENA_Y + BEAM_H / 2, ARENA_CENTER.z), scale: Vector3.Zero() })
  // (radiusBottom, radiusTop): wide where it meets the grass, narrow up at the saucer
  MeshRenderer.setCylinder(playerBeam, GAME.beamRadius, 0.6)
  Material.setPbrMaterial(playerBeam, {
    texture: Material.Texture.Common({ src: 'images/pasture-energy.png', wrapMode: TextureWrapMode.TWM_REPEAT }),
    albedoColor: Color4.create(0.3, 0.85, 1, 0.14),
    emissiveColor: Color3.create(0.4, 1, 0.7),
    emissiveIntensity: 1.5,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false
  })
  playerLight = engine.addEntity()
  Transform.create(playerLight, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, FLY_Y - 1, ARENA_CENTER.z), rotation: Quaternion.fromEulerDegrees(90, 0, 0) })
  LightSource.create(playerLight, {
    active: false,
    color: Color3.create(0.4, 1, 0.6),
    intensity: 1500,
    range: 24,
    shadow: false,
    type: LightSource.Type.Spot({ innerAngle: 25, outerAngle: 50 })
  })

  // Target ring on the grass (unit radius GLB: ring, ticks, centre dot), coloured by beam state.
  aimMarker = engine.addEntity()
  Transform.create(aimMarker, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, ARENA_Y + 0.08, ARENA_CENTER.z), scale: Vector3.create(GAME.beamRadius, 1, GAME.beamRadius) })
  GltfContainer.create(aimMarker, { src: 'models/marker.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  VisibilityComponent.create(aimMarker, { visible: false })
  tintMarker('ready')

  // The golden cow is marked on the grass and lit from above. Nothing is written in the air up here:
  // what a cow is and what a drop was worth are on the HUD.
  goldRing = engine.addEntity()
  Transform.create(goldRing, { parent: ROOT, position: Vector3.clone(ARENA_CENTER), scale: Vector3.Zero() })
  GltfContainer.create(goldRing, { src: 'models/beam-ring.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  GltfNodeModifiers.create(goldRing, { modifiers: [{ path: 'Ring', castShadows: false, material: { material: { $case: 'pbr', pbr: {
    albedoColor: Color4.create(1, 0.8, 0.2, 1), emissiveColor: Color3.create(1, 0.75, 0.15), emissiveIntensity: 4, castShadows: false
  } } } }] })
  goldLight = engine.addEntity()
  Transform.create(goldLight, { parent: ROOT, position: Vector3.clone(ARENA_CENTER) })
  LightSource.create(goldLight, { active: false, color: Color3.create(1, 0.8, 0.3), intensity: 2500, range: 12, shadow: false, type: LightSource.Type.Point({}) })
  widenSound = engine.addEntity()
  Transform.create(widenSound, { parent: ROOT, position: Vector3.Zero() })

  for (let i = 0; i < field.cows.length; i++) {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: ROOT, position: Vector3.clone(ARENA_CENTER), scale: Vector3.create(COW_SCALE, COW_SCALE, COW_SCALE) })
    GltfContainer.create(entity, { src: 'models/cow.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
    VisibilityComponent.create(entity, { visible: false })
    cowEntities.push(entity)
    cowShown.push(false)
    cowGold.push(false)
  }
  // The golden model is loaded once up front, out of sight, so a cow turning golden mid-round
  // swaps to it without a gap.
  const preload = engine.addEntity()
  Transform.create(preload, { parent: ROOT, position: Vector3.create(ARENA_CENTER.x, ARENA_Y - 6, ARENA_CENTER.z), scale: Vector3.create(0.01, 0.01, 0.01) })
  GltfContainer.create(preload, { src: 'models/cow-gold.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
}

// ---------------------------------------------------------------------------
// Cows: where the rules say they are

function drawCows() {
  for (let i = 0; i < field.cows.length; i++) {
    const cow = field.cows[i]
    const entity = cowEntities[i]
    const gold = cow.golden > 0
    if (gold !== cowGold[i]) {
      cowGold[i] = gold
      GltfContainer.getMutable(entity).src = gold ? 'models/cow-gold.glb' : 'models/cow.glb'
    }
    const shown = cow.on && cow.state !== 'gone'
    if (shown !== cowShown[i]) {
      cowShown[i] = shown
      VisibilityComponent.createOrReplace(entity, { visible: shown })
    }
    if (!shown) {
      drawCowShadow(i, 0, 0, 0, 0)
      continue
    }
    const t = Transform.getMutable(entity)
    const x = ARENA_CENTER.x + cow.x
    const z = ARENA_CENTER.z + cow.z
    const yaw = (cow.heading * 180) / Math.PI
    if (cow.state === 'lifting') {
      // locked: it comes off the grass at once, and goes up the beam when its turn comes
      const k = easeInOut(cow.lift)
      // its shadow stays on the grass, and draws in as the cow leaves it
      drawCowShadow(i, x, z, yaw, 1, k)
      t.position = Vector3.create(x, ARENA_Y + 0.25 + k * (BEAM_H - 0.75), z)
      t.rotation = Quaternion.fromEulerDegrees(k * 40, cow.bob * 90 + k * 540, k * 200)
      const s = COW_SCALE * (1 - k * 0.85)
      t.scale = Vector3.create(s, s, s)
      continue
    }
    const trot = moving(cow)
    // a cow coming back in at the fence grows into place
    const s = COW_SCALE * (0.25 + 0.75 * Math.min(1, cow.age / 0.35))
    t.position = Vector3.create(x, ARENA_Y + (trot ? Math.abs(Math.sin(cow.bob)) * 0.06 : 0), z)
    t.rotation = Quaternion.fromEulerDegrees(0, yaw, trot ? Math.sin(cow.bob) * 2 : 0)
    t.scale = Vector3.create(s, s, s)
    drawCowShadow(i, x, z, yaw, s / COW_SCALE)
  }
}

/** The gold ring and light follow the golden cow while it is on the grass in a round. */
function drawGolden() {
  const cow = phase === 'playing' ? field.cows.find((c) => c.golden > 0 && c.state !== 'lifting' && c.state !== 'gone') : undefined
  const light = LightSource.get(goldLight).active
  if (!cow) {
    if (light) {
      LightSource.getMutable(goldLight).active = false
      Transform.getMutable(goldRing).scale = Vector3.Zero()
    }
    return
  }
  const x = ARENA_CENTER.x + cow.x
  const z = ARENA_CENTER.z + cow.z
  const r = 1.9 + Math.sin(clock * 5) * 0.2
  const ring = Transform.getMutable(goldRing)
  ring.position = Vector3.create(x, ARENA_Y + 0.12, z)
  ring.scale = Vector3.create(r, 1, r)
  Transform.getMutable(goldLight).position = Vector3.create(x, ARENA_Y + 3.5, z)
  if (!light) LightSource.getMutable(goldLight).active = true
}

// ---------------------------------------------------------------------------
// Beam

/**
 * Where the beam will land: the point on the pasture you are looking at, within range.
 * Looking level or up falls back to straight below the saucer.
 */
function aimPoint(px: number, pz: number) {
  const cam = Transform.getOrNull(engine.CameraEntity)
  let x = px
  let z = pz
  if (cam) {
    const fwd = Vector3.rotate(Vector3.Forward(), cam.rotation)
    if (fwd.y < -0.05) {
      const t = (ARENA_Y - (cam.position.y - FLOOR_Y)) / fwd.y
      x = cam.position.x + fwd.x * t
      z = cam.position.z + fwd.z * t
    }
  }
  const dx = x - px
  const dz = z - pz
  const d = Math.sqrt(dx * dx + dz * dz)
  if (d > GAME.maxRange) {
    x = px + (dx / d) * GAME.maxRange
    z = pz + (dz / d) * GAME.maxRange
  }
  x = Math.max(ARENA_CENTER.x - HALF, Math.min(ARENA_CENTER.x + HALF, x))
  z = Math.max(ARENA_CENTER.z - HALF, Math.min(ARENA_CENTER.z + HALF, z))
  return { x, z }
}

/** The beam put away: between rounds, and before each one. */
function clearBeam() {
  resetBeam(field)
  hud.beam = 'ready'
  hud.beamBar = 0
  hud.callout.left = 0
  hud.stampede = 0
  later.length = 0
  if (AudioSource.has(widenSound)) AudioSource.getMutable(widenSound).playing = false
  Transform.getMutable(playerBeam).scale = Vector3.Zero()
}

/** What the last frame of the rules did: sounded, shown on the grass and called out on the HUD. */
function show(events: PastureEvent[], scoring: boolean) {
  const beam = field.beam
  for (const event of events) {
    switch (event.type) {
      case 'hold':
        AudioSource.createOrReplace(widenSound, { audioClipUrl: SFX.beamWiden, playing: true, loop: false, volume: 0.5, global: true })
        break
      case 'drop':
        if (AudioSource.has(widenSound)) AudioSource.getMutable(widenSound).playing = false
        playGlobal(SFX.beamCharge, 0.8, 1 - event.wide * 0.2)
        break
      case 'lift': {
        // the cows of one drop go up a beat apart, each a note higher
        const cow = field.cows[event.cow]
        const at = Vector3.create(ARENA_CENTER.x + cow.x, ARENA_Y + 1, ARENA_CENTER.z + cow.z)
        const nth = event.nth
        const golden = event.golden && scoring
        later.push({
          at: clock + (nth - 1) * GAME.liftStagger,
          play: () => {
            playGlobal(SFX.catch, 1, 1 + (nth - 1) * 0.09)
            if (nth <= 3) moo(at, 1)
            if (golden) playGlobal(SFX.golden, 0.9)
          }
        })
        if (golden) haulGold = true
        break
      }
      case 'miss':
        playGlobal(SFX.miss, 0.7)
        haulGold = false
        if (scoring && hud.combo > 1) Object.assign(hud.callout, { title: 'COMBO LOST', points: 0, gold: false, lost: true, left: 1.2 })
        break
      case 'haul': {
        captureVisual(ARENA_CENTER.x + beam.x, ARENA_CENTER.z + beam.z, beam.radius)
        const cows = event.cows
        if (cows >= 2) later.push({ at: clock + cows * GAME.liftStagger, play: () => playGlobal(SFX.ringChime, 0.8, 0.9 + Math.min(6, cows) * 0.08) })
        if (scoring) Object.assign(hud.callout, { title: haulName(cows), points: event.points, gold: haulGold, lost: false, left: cows >= 2 ? 1.8 : 1.1 })
        // and said out loud, as the HUD names it: DOUBLE, TRIPLE, QUAD, FULL HERD
        if (scoring) announce(haulName(cows))
        haulGold = false
        break
      }
      case 'golden':
        playGlobal(SFX.golden, 0.8)
        break
      case 'stampede':
        playGlobal(SFX.stampede, 0.9)
        for (let i = 0; i < 3; i++) later.push({ at: clock + 0.3 + i * 0.35, play: () => moo(Vector3.create(ARENA_CENTER.x + field.herds[0].x, ARENA_Y + 1, ARENA_CENTER.z + field.herds[0].z), 1) })
        break
    }
  }
  for (let i = later.length - 1; i >= 0; i--) {
    if (later[i].at > clock) continue
    later[i].play()
    later.splice(i, 1)
  }
}

/** The HUD's copy of the beam and, in a round, of the score. */
function report(dt: number) {
  const beam = field.beam
  hud.beam = beam.state
  hud.beamBar =
    beam.state === 'widening' ? beam.wide : beam.state === 'charging' ? beam.time / chargeFor(beam.wide) : beam.state === 'active' ? 1 : beam.state === 'cooldown' ? Math.max(0, 1 - beam.time / cooldownFor(beam.wide, field.tune)) : 0
  if (hud.callout.left > 0) {
    hud.callout.left = Math.max(0, hud.callout.left - dt)
  }
  if (phase !== 'playing' && phase !== 'finalizing') return
  hud.score = run.score
  hud.cows = run.cows
  hud.golden = run.rare
  hud.combo = run.multiplier
  hud.secondsLeft = Math.max(0, run.left)
  hud.goldenLeft = phase === 'playing' ? goldenLeft(field) : 0
  hud.stampede = field.stampede && phase === 'playing' ? Math.max(0, run.left) : 0
}

/** Beam column, marker and spot light for the current beam state. */
function drawBeam(aim: { x: number; z: number }, px: number, pz: number) {
  const beam = field.beam
  const frozen = beam.state === 'charging' || beam.state === 'active'
  const bx = ARENA_CENTER.x + beam.x
  const bz = ARENA_CENTER.z + beam.z
  const x = frozen ? bx : aim.x
  const z = frozen ? bz : aim.z
  // the ring on the grass is as wide as the beam would be if it dropped now
  const radius = beam.state === 'ready' || beam.state === 'cooldown' ? field.tune.beamRadius : beam.radius
  // The saucer origin is the hull bottom, aligned exactly to the top of the beam.
  const ship = Transform.getMutable(playerUfo)
  ship.position = Vector3.create(x, BEAM_TOP, z)
  // The pilot looks down past it. Aimed under themselves the hull would be the whole picture, so it is
  // drawn smaller the nearer it comes and not at all underneath (pilotView.ts): the ring and the beam stay.
  const hull = SAUCER_SCALE * saucerShown(Math.sqrt((x - px) ** 2 + (z - pz) ** 2))
  ship.scale = Vector3.create(hull, hull, hull)
  ship.rotation = Quaternion.fromEulerDegrees(0, phaseTime * 25, 0)
  drawPastureBeam(x, z, phaseTime, beam.state, radius)
  const bt = Transform.getMutable(playerBeam)
  bt.position = Vector3.create(bx, ARENA_Y + BEAM_H / 2, bz)
  bt.rotation = Quaternion.fromEulerDegrees(0, phaseTime * 24, 0)
  // the column's mesh is as wide as a tap: a wider drop scales it out
  const w = radius / GAME.beamRadius
  if (beam.state === 'charging') {
    const k = beam.time / chargeFor(beam.wide)
    bt.scale = Vector3.create((0.15 + k * 0.5) * w, BEAM_H, (0.15 + k * 0.5) * w)
  } else if (beam.state === 'active') {
    bt.scale = Vector3.create(w, BEAM_H, w)
  } else bt.scale = Vector3.Zero()

  const mt = Transform.getMutable(aimMarker)
  mt.position = Vector3.create(x, ARENA_Y + 0.08, z)
  mt.rotation = Quaternion.fromEulerDegrees(0, phaseTime * 90, 0)
  const pulse = beam.state === 'charging' ? 1 + Math.sin(beam.time * 40) * 0.08 : 1
  mt.scale = Vector3.create(radius * pulse, 1, radius * pulse)
  if (beam.state !== tintedState) tintMarker(beam.state)
  const lt = Transform.getMutable(playerLight)
  lt.position = Vector3.create(x, FLY_Y - 1, z)
}

const MARKER_COLOUR: Record<BeamState, Color3> = {
  ready: Color3.create(0.4, 1, 0.7),
  widening: Color3.create(1, 0.8, 0.35),
  charging: Color3.create(1, 0.9, 0.4),
  active: Color3.create(0.5, 0.95, 1),
  cooldown: Color3.create(0.5, 0.5, 0.55)
}
let tintedState: BeamState | '' = ''

/** Recolour the marker GLB for the beam state (label in the HUD says the same thing). */
function tintMarker(state: BeamState) {
  tintedState = state
  const c = MARKER_COLOUR[state]
  const material = {
    material: {
      $case: 'pbr' as const,
      pbr: {
        albedoColor: Color4.create(c.r, c.g, c.b, state === 'cooldown' ? 0.5 : 0.85),
        emissiveColor: c,
        emissiveIntensity: state === 'cooldown' ? 1 : 3,
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
        castShadows: false
      }
    }
  }
  GltfNodeModifiers.createOrReplace(aimMarker, {
    modifiers: [
      { path: 'Ring', material, castShadows: false },
      { path: 'Dot', material, castShadows: false }
    ]
  })
}

// ---------------------------------------------------------------------------
// Round flow

function setInputLocked(locked: boolean) {
  if (locked === inputLocked) return
  inputLocked = locked
  if (locked) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  else if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
}

function showArenaProps(visible: boolean) {
  if (!visible) hidePastureBeam()
  VisibilityComponent.createOrReplace(playerUfo, { visible })
  VisibilityComponent.createOrReplace(aimMarker, { visible })
  LightSource.getMutable(playerLight).active = visible
}

function beginPractice(px: number, pz: number) {
  tutorialPractice()
  room.send('carryPause', { on: true })
  phase = 'practice'
  phaseTime = 0
  hud.mode = 'practice'
  hud.practiceDone = false
  hud.score = 0
  hud.cows = 0
  hud.combo = 1
  hud.countdown = ''
  showArenaProps(true)
  setInputLocked(false)
  // one tutorial cow, a short flight away
  field.tune = tuneFor(kudosHud.ship)
  practiceField(field, px - ARENA_CENTER.x, pz - ARENA_CENTER.z)
  clearBeam()
}

function beginCountdown(px: number, pz: number) {
  finishTutorialHandoff()
  // a cow carried into the pod comes along, out of sight: its carry clock stops for the round (kudosServer.ts pauseCarry)
  room.send('carryPause', { on: true })
  runId++
  console.log(`[Cows] run ${runId} starting (ruleset ${RULESET})`)
  // the round is flown with the parts this wallet has fitted; the server checks it against the same
  field.tune = tuneFor(kudosHud.ship)
  resetField(field, px - ARENA_CENTER.x, pz - ARENA_CENTER.z, GAME.cowCount)
  startRun(field)
  hud.golden = 0
  hud.goldenLeft = 0
  banked = false
  phase = 'countdown'
  phaseTime = 0
  practiced = true
  hud.mode = 'countdown'
  hud.score = 0
  hud.cows = 0
  hud.combo = 1
  hud.secondsLeft = run.left
  hud.countdown = `${GAME.countdownSeconds}`
  clearBeam()
  showArenaProps(true)
  setInputLocked(true)
}

function finalizeRound() {
  phase = 'finalizing'
  phaseTime = 0
  // the round is over: no new locks after the deadline (a drop on its way down is called off, cows
  // already locked finish their lift), and a golden cow still on the grass is an ordinary cow again
  endRun(field)
  hud.secondsLeft = 0
  hud.goldenLeft = 0
  hud.stampede = 0
  if (AudioSource.has(widenSound)) AudioSource.getMutable(widenSound).playing = false
  hud.mode = 'finalizing'
  setInputLocked(true)
  playGlobal(SFX.roundEnd, 0.9)
}

function showResults() {
  phase = 'results'
  phaseTime = 0
  const isBest = run.score > sessionBest
  if (isBest) sessionBest = run.score
  hud.results = {
    score: run.score,
    cows: run.cows,
    golden: run.rare,
    attempts: run.attempts,
    successes: run.successes,
    bestDrop: run.best,
    best: sessionBest,
    isBest,
    paid: 0,
    saved: ''
  }
  // the cows wait for FEED THE BLACK HOLE; a chapter this round files is said on this screen
  Object.assign(hud.feed, { cows: 0, golden: 0, kudos: 0 })
  feedMissed = 0
  setFeed(run.cows > 0 ? 'wait' : 'none')
  hud.storyFrom = storyHud.synced ? storyHud.chapter : -1
  hidePastureBeam()
  VisibilityComponent.createOrReplace(playerUfo, { visible: false })
  hud.mode = 'results'
  hud.countdown = ''
  Transform.getMutable(playerBeam).scale = Vector3.Zero()
  VisibilityComponent.createOrReplace(aimMarker, { visible: false })
  // where that leaves this pilot on the week's board: the server answers the round, or, when there
  // is no round to hand in, the question
  hud.week.known = false
  hud.week.waiting = true
  if (run.cows > 0 && !banked) bankCows()
  else room.send('leaderboardGet', { v: 1 })
}

/** Seconds FEED THE BLACK HOLE has been waiting for the server's answer. */
let feedWait = 0
/** How many times it has gone unanswered this round: after the second the cows are left in the cargo bay and the next round is offered. */
let feedMissed = 0

/**
 * Where the round's cows stand on the results screen (ui.tsx `Results` draws the button for it),
 * and the line under the numbers that says so. `note` is said instead of that line.
 */
function setFeed(state: FeedState, note = '') {
  const f = hud.feed
  f.state = state
  const gold = run.rare > 0 ? '\n' + t('{0} golden: each pays {1}x kudos.', run.rare, GOLDEN.multiplier) : ''
  hud.results.saved =
    note ||
    (state === 'none'
      ? t('no cows caught: nothing to feed the black hole this time')
      : state === 'sending'
        ? t('Firing them at the black hole...')
        : state === 'done'
          ? f.cows > 0
            ? f.cows === 1 ? t('The black hole ate your cow.') : t('The black hole ate {0} cows.', f.cows)
            : hubUi.on
              ? t('Those cows are in the cargo bay now. LAUNCH ALL COWS on the TV feeds them.')
              : t('Those cows are in the cargo bay now. Catch more, or carry one to the launcher.')
          : (run.cows === 1 ? t('1 cow aboard. Feed it to the black hole for more kudos.') : t('{0} cows aboard. Feed them to the black hole for more kudos.', run.cows)) + gold)
}

/** The server's answer to FEED THE BLACK HOLE (kudosServer.ts feedVolley): how many of the round's cows the hole took, and what it paid. */
function onFed(data: { cows: number; golden: number; kudos: number }) {
  const state = hud.feed.state
  if (phase !== 'results' || state === 'none' || state === 'done') {
    // answered after the pilot left the results: it is still said
    if (data.cows > 0) toast(t('The black hole ate {0} cows. +{1} KUDOS', data.cows, data.kudos), 6)
    return
  }
  Object.assign(hud.feed, { cows: data.cows, golden: data.golden, kudos: data.kudos })
  if (data.cows <= 0) return setFeed('done')
  // the cows are fed and paid for: the shot of it takes the screen, and gives it back to the results
  phase = 'feeding'
  phaseTime = 0
  hud.mode = 'feeding'
  if (!startVolley(data.cows, data.golden, data.kudos, fedShown)) fedShown()
}

/** The shot is over, or was cut short: back to the results, which now offer the next round. */
function fedShown() {
  if (phase !== 'feeding') return
  phase = 'results'
  // from nought again: the press that cut the shot short is not a press for PLAY AGAIN
  phaseTime = 0
  hud.mode = 'results'
  setFeed('done')
  playGlobal(SFX.ringChime, 0.7)
}

/** LAUNCH ALL COWS on the dock: seconds it has been waiting for the server's answer, or -1 when nothing has been asked. */
let bayWait = -1

/**
 * The server's answer to LAUNCH ALL COWS (kudosServer.ts feedBay): the cargo bay's cows are fed and
 * paid for, and the same shot a round's cows get shows them going. The player stays where they
 * stand on the deck, held still while the camera is away. Pressed on the TV (hubUi), the TV gives
 * the screen to the shot and has it back afterwards, with what was paid as the line under the anchor.
 */
function onBayFed(data: { cows: number; golden: number; kudos: number }) {
  bayWait = -1
  kudosHud.launching = false
  if (data.cows <= 0) return
  const line = data.cows === 1 ? t('The black hole ate 1 cow. +{0} KUDOS', data.kudos) : t('The black hole ate {0} cows. +{1} KUDOS', data.cows, data.kudos)
  const said = () => {
    toast(line, 6)
    playGlobal(SFX.ringChime, 0.7)
  }
  // answered after the player went up in the pod: it is still said
  if (phase !== 'idle') return said()
  if (hubUi.on) {
    // the TV cannot let go just now (the tapes are out over it): it is only said
    if (!hubUi.leave()) return said()
    const home = () => {
      hubUi.toMenu(line)
      playGlobal(SFX.ringChime, 0.7)
    }
    if (!startVolley(data.cows, data.golden, data.kudos, home, () => phase === 'idle')) home()
    return
  }
  setInputLocked(true)
  const shown = () => {
    if (phase === 'idle') setInputLocked(false)
    said()
  }
  if (!startVolley(data.cows, data.golden, data.kudos, shown, () => phase === 'idle' && hud.mode === 'hidden')) shown()
}

/** The keys 1 to 4: on the results screen each fits the next level of one part of the ship (ui.tsx `ShipStrip`). */
const FIT_KEYS = [InputAction.IA_ACTION_3, InputAction.IA_ACTION_4, InputAction.IA_ACTION_5, InputAction.IA_ACTION_6]

let banked = false
/** Send the round to the server once: every caught cow lands in the cargo bay, even if we leave early. */
function bankCows() {
  if (banked || run.cows <= 0) return
  banked = true
  room.send('scoreSubmit', { score: run.score, cows: run.cows, rare: Math.min(run.rare, run.cows, GOLDEN.perRound), attempts: run.attempts, ruleset: RULESET, name: getPlayer()?.name || 'Visitor' })
}

/** The line for leaving mid-round: what made it to the cargo bay. */
function leaveMessage(fallback: string) {
  if (run.cows <= 0 || banked) return fallback
  if (hubUi.on) return run.cows === 1 ? t('Your cow is in the cargo bay. LAUNCH ALL COWS feeds it to the black hole.') : t('Your {0} cows are in the cargo bay. LAUNCH ALL COWS feeds them to the black hole.', run.cows)
  return run.cows === 1
    ? t('Your cow is in the cargo bay. Finish a round to feed the black hole from the screen.')
    : t('Your {0} cows are in the cargo bay. Finish a round to feed the black hole from the screen.', run.cows)
}

function scoreMessage() {
  const scored = run.cows === 1 ? t('You scored {0} with 1 cow. It appears to be enjoying it.', run.score) : t('You scored {0} with {1} cows. They appear to be enjoying it.', run.score, run.cows)
  // left without feeding them: they are in the cargo bay, for anyone who likes to carry one to the launcher
  const unfed = hud.feed.state === 'wait' || hud.feed.state === 'ready' || hud.feed.state === 'sending'
  return unfed ? scored + ' ' + t('Your cows are in the cargo bay.') : scored
}

function returnToDome(message: string) {
  tutorialAborted()
  room.send('carryPause', { on: false })
  hud.mode = 'hidden'
  hud.countdown = ''
  hud.edge = false
  showArenaProps(false)
  resetField(field, 0, 0, 0)
  drawCows()
  clearBeam()
  setInputLocked(false)
  releasePod()
  void movePlayerTo({ newRelativePosition: sceneToWorld(Vector3.create(LANDING.x, 0.2, LANDING.z)), cameraTarget: sceneToWorld(Vector3.create(CENTER.x, 3, CENTER.z)) })
  // in front of the TV again, where the line is said under the anchor
  if (hubUi.on) hubUi.toMenu(message)
  else if (message) toast(message, 8)
  phase = 'idle'
  phaseTime = 0
  strandedFor = -5 // the trip down is already under way: give it time before calling it stranded
  drawGolden()
}

// ---------------------------------------------------------------------------

let clampWait = 0
let strandedFor = 0

/**
 * No round is running, yet the player is up at the pasture. That is what a scene reload leaves
 * behind: the code starts again from idle while the avatar is still standing on the flying
 * deck, with no HUD, no saucer and no way down. After a short grace (the trip down from a
 * finished round takes a moment to apply) they are put back in the dome and told why.
 */
function recoverStranded(dt: number) {
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!player || player.position.y - FLOOR_Y < ABOVE_DOME) {
    strandedFor = 0
    return
  }
  strandedFor += dt
  if (strandedFor < 3) return
  strandedFor = 0
  // (at the TV the player stays held, and the opening is on its screen: nothing needs saying)
  if (!hubUi.on && InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
  inputLocked = false
  hud.mode = 'hidden'
  hud.countdown = ''
  room.send('carryPause', { on: false })
  releasePod()
  void movePlayerTo({ newRelativePosition: sceneToWorld(Vector3.create(LANDING.x, 0.2, LANDING.z)), cameraTarget: sceneToWorld(Vector3.create(CENTER.x, 3, CENTER.z)) })
  if (!hubUi.on) toast(t('The scene restarted while you were flying. You are back in the dome: step into the pod to fly again.'), 8)
}

function gameSystem(dt: number) {
  phaseTime += dt
  // LAUNCH ALL COWS went unanswered: the button comes back
  if (bayWait >= 0) {
    bayWait += dt
    if (bayWait > 6) {
      bayWait = -1
      kudosHud.launching = false
      toast(t('No answer from the ship. Try again.'), 5)
    }
  }

  // --- sealed in the pod, charging, then transferred --------------------------
  if (phase === 'pickup' && phaseTime >= POD_CHARGE_SECONDS) {
    phase = 'arriving'
    phaseTime = 0
    launchPod()
    setInputLocked(false)
    void movePlayerTo({
      newRelativePosition: sceneToWorld(Vector3.create(ARENA_CENTER.x, FLY_Y + 0.5, ARENA_CENTER.z)),
      cameraTarget: sceneToWorld(Vector3.create(ARENA_CENTER.x + 10, ARENA_Y, ARENA_CENTER.z + 10))
    })
  }

  // --- up on the pasture ------------------------------------------------------
  if (phase === 'idle') {
    recoverStranded(dt)
    return
  }
  if (phase === 'pickup') return
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!player) return
  let px = player.position.x
  let pz = player.position.z

  // Through a wall (it happens on phones, where one frame can be a long step): back onto the
  // field at the nearest point inside the fence, still looking the same way.
  if (phase !== 'arriving' && player.position.y - FLOOR_Y > ARENA_Y - 2) {
    const limit = HALF + OUTSIDE_SLACK
    clampWait -= dt
    if ((Math.abs(px - ARENA_CENTER.x) > limit || Math.abs(pz - ARENA_CENTER.z) > limit) && clampWait <= 0) {
      clampWait = 1
      px = Math.max(ARENA_CENTER.x - HALF + 1.5, Math.min(ARENA_CENTER.x + HALF - 1.5, px))
      pz = Math.max(ARENA_CENTER.z - HALF + 1.5, Math.min(ARENA_CENTER.z + HALF - 1.5, pz))
      void movePlayerTo({ newRelativePosition: sceneToWorld(Vector3.create(px, FLY_Y + 0.5, pz)) })
    }
  }

  if (phase === 'arriving') {
    // The explorer takes a moment to apply movePlayerTo; nothing starts until we are up there.
    if (player.position.y - FLOOR_Y > ARENA_Y + 2) {
      if ((practiced || onboarding.completed || onboarding.stage === 'cargo' || onboarding.stage === 'launch') && onboarding.stage !== 'pod') beginCountdown(px, pz)
      else beginPractice(px, pz)
    } else if (phaseTime > 8) {
      returnToDome(hubUi.on ? t('The transfer failed. Press PLAY again.') : t('The transfer failed. Step into the pod again.'))
    }
    return
  }

  // Left the pasture (fell, teleported, walked out): the run is abandoned, nothing is submitted.
  if (player.position.y - FLOOR_Y < ARENA_Y - 2) {
    const msg = leaveMessage(t('You slipped out of the saucer. The round does not count.'))
    bankCows()
    returnToDome(msg)
    return
  }

  hud.edge = Math.abs(px - ARENA_CENTER.x) > HALF - 3 || Math.abs(pz - ARENA_CENTER.z) > HALF - 3

  clock += dt
  const aim = aimPoint(px, pz)
  // held, not just pressed: the ring grows for as long as the button is down
  const input: Input = {
    x: aim.x - ARENA_CENTER.x,
    z: aim.z - ARENA_CENTER.z,
    px: px - ARENA_CENTER.x,
    pz: pz - ARENA_CENTER.z,
    down: inputSystem.isPressed(InputAction.IA_POINTER) || inputSystem.isPressed(InputAction.IA_PRIMARY),
    scoring: false,
    open: false
  }
  let events: PastureEvent[] = []

  if (phase === 'practice') {
    const cow = field.cows[0]
    const onTarget = cow.state !== 'gone' && cow.state !== 'lifting' && (cow.x - input.x) ** 2 + (cow.z - input.z) ** 2 <= field.tune.beamRadius ** 2
    const beam = field.beam.state
    hud.practiceHint = hud.practiceDone ? 'Good catch. Your first round starts now.' : beam === 'charging' || beam === 'active' ? 'Keep the cow inside the beam until it lifts.' : beam === 'widening' ? 'Let go to drop the beam.' : onTarget ? 'Cow in the target. Click or press E to drop the beam.' : 'Move with WASD. Look down and aim the ring at the cow.'
    if (!hud.practiceDone && inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) {
      hud.onSkip()
      return
    }
    input.open = !hud.practiceDone
    events = step(field, dt, input)
    if (!hud.practiceDone && events.some((event) => event.type === 'lift')) {
      hud.practiceDone = true
      phaseTime = 0
    }
    if (hud.practiceDone && phaseTime > GAME.liftSeconds + 0.5) {
      // the practice cow leads straight into the first round: nobody is sent back to the ship to carry it
      practiced = true
      onboarding.stage = 'done'
      beginCountdown(px, pz)
      return
    }
  } else if (phase === 'countdown') {
    events = step(field, dt, input)
    const left = GAME.countdownSeconds - phaseTime
    if (left > 0) hud.countdown = `${Math.ceil(left)}`
    else {
      phase = 'playing'
      phaseTime = 0
      hud.mode = 'playing'
      hud.countdown = 'GO!'
      playGlobal(SFX.roundStart, 0.9)
      setInputLocked(false)
    }
  } else if (phase === 'playing') {
    if (phaseTime > 0.8) hud.countdown = ''
    input.scoring = true
    input.open = true
    events = step(field, dt, input)
    if (run.left <= 0) finalizeRound()
  } else if (phase === 'finalizing') {
    input.scoring = true
    events = step(field, dt, input)
    if (phaseTime > 1.2) showResults()
  } else if (phase === 'results') {
    events = step(field, dt, input)
    // no answer about the week by now: stop saying one is on its way
    if (phaseTime > 4) hud.week.waiting = false
    const feed = hud.feed.state
    // the cows can be fed once the server has taken the round (its answer is where the pilot stands), or has had the time to
    if (feed === 'wait' && (hud.week.known || phaseTime > 4)) setFeed('ready')
    if (feed === 'sending') {
      feedWait += dt
      if (feedWait > 6) {
        feedMissed++
        if (feedMissed >= 2) setFeed('done', t('No answer from the ship. Your cows are in the cargo bay.'))
        else setFeed('ready', t('No answer from the ship. Press E to try again.'))
      }
    }
    // keyboard versions of the two buttons, for when the cursor is locked in first person.
    // Held off long enough that a beam press made as the round ended does not start a new one.
    // E is the lit button: FEED THE BLACK HOLE while there are cows to feed, PLAY AGAIN after.
    const armed = phaseTime > RESULTS_GUARD
    if (armed && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) {
      if (feed === 'ready') hud.onFeed()
      else if (feed === 'none' || feed === 'done') hud.onReplay()
    } else if (armed && inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) hud.onExit()
    else if (phaseTime > 60 && feed !== 'sending') returnToDome(scoreMessage())
    // and the ship's parts on the keys 1 to 4, for the same reason
    else if (armed) FIT_KEYS.forEach((key, i) => { if (inputSystem.isTriggered(key, PointerEventType.PET_DOWN)) kudosHud.onFit(SHIP_PARTS[i].id) })
  } else if (phase === 'feeding') {
    // the shot of the cows going to the black hole has the screen (client/volley.ts) and hands it back (fedShown)
    events = step(field, dt, input)
  }

  show(events, input.scoring)
  report(dt)
  drawBeam(aim, px, pz)
  drawCows()
  drawGolden()
}

// ---------------------------------------------------------------------------
// Leaderboard panel in the dome

function createLeaderboard() {
  // Three window panes wide, sill to head: the picture (tools/scoreboard-art.cjs) carries the frame,
  // the title column and the strips behind the rows, and the words are set on it in real metres from
  // the same layout (scoreboardLayout.ts). Read from the deck, not only from the bay in front of it.
  const B = SCORE_BOARD
  const L = scoreBoardLayout(paneWidth(B.panes), PANE_H)
  const mount = paneMount(LEADERBOARD, B.panes)
  const root = engine.addEntity()
  Transform.create(root, { parent: ROOT, position: Vector3.create(mount.position.x, PANE_BOTTOM + 0.05, mount.position.z), rotation: mount.rotation })

  const panel = engine.addEntity()
  Transform.create(panel, { parent: root, position: Vector3.create(0, L.h / 2, 0), scale: Vector3.create(L.w, L.h, 0.2) })
  MeshRenderer.setPlane(panel)
  MeshCollider.setBox(panel, ColliderLayer.CL_PHYSICS)
  Material.setBasicMaterial(panel, {
    texture: Material.Texture.Common({
      src: 'images/cow-catchers-board.jpg',
      wrapMode: TextureWrapMode.TWM_CLAMP,
      filterMode: TextureFilterMode.TFM_BILINEAR
    }),
    diffuseColor: Color4.White(),
    castShadows: false
  })

  const makeText = (x: number, y: number, text: string, align: TextAlignMode, size: number, color: Color4, font = Font.F_MONOSPACE) => {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: root, position: Vector3.create(x, y, -0.1) })
    TextShape.create(entity, {
      text,
      fontSize: size,
      font,
      textColor: color,
      outlineColor: Color4.Black(),
      outlineWidth: 0.13,
      textAlign: align
    })
    return entity
  }
  const say = (entity: Entity, text: string) => {
    if (TextShape.get(entity).text !== text) TextShape.getMutable(entity).text = text
  }

  const headerColor = Color4.create(0.4, 0.95, 1, 1)
  makeText(L.rank, L.headY, t('RANK'), TextAlignMode.TAM_MIDDLE_LEFT, B.type.head, headerColor)
  makeText(L.name, L.headY, t('PILOT'), TextAlignMode.TAM_MIDDLE_LEFT, B.type.head, headerColor)
  makeText(L.score, L.headY, t('SCORE'), TextAlignMode.TAM_MIDDLE_RIGHT, B.type.head, headerColor)
  makeText(L.cows, L.headY, t('COWS'), TextAlignMode.TAM_MIDDLE_RIGHT, B.type.head, headerColor)

  const rankColors = [
    Color4.create(1, 0.82, 0.25, 1),
    Color4.create(0.82, 0.9, 1, 1),
    Color4.create(0.9, 0.56, 0.28, 1)
  ]
  const crewColor = Color4.create(0.53, 1, 0.82, 1)
  const rows: Array<{ rank: Entity; name: Entity; crew: Entity; score: Entity; cows: Entity }> = []
  for (let i = 0; i < B.rows; i++) {
    const y = L.rowY(i)
    const rowColor = rankColors[i] ?? Color4.White()
    rows.push({
      rank: makeText(L.rank, y, '', TextAlignMode.TAM_MIDDLE_LEFT, B.type.row, rowColor),
      name: makeText(L.name, y, '', TextAlignMode.TAM_MIDDLE_LEFT, B.type.row, rowColor),
      // crew rank (what kudos earn, src/shared/crew.ts), between the name and the score
      crew: makeText(L.crew, y, '', TextAlignMode.TAM_MIDDLE_LEFT, B.type.crew, crewColor, Font.F_SANS_SERIF),
      score: makeText(L.score, y, '', TextAlignMode.TAM_MIDDLE_RIGHT, B.type.row, rowColor),
      cows: makeText(L.cows, y, '', TextAlignMode.TAM_MIDDLE_RIGHT, B.type.row, rowColor)
    })
  }
  // what an empty board says, across the first row
  const empty = makeText(L.rowsMiddle, L.rowY(0), '', TextAlignMode.TAM_MIDDLE_CENTER, B.type.empty, Color4.White())

  // In the title column, under the saucer: who won last week, and when this week's board ends.
  const gold = Color4.create(1, 0.82, 0.25, 1)
  const championLabel = makeText(L.titleX, L.championLabelY, '', TextAlignMode.TAM_MIDDLE_CENTER, B.type.championLabel, Color4.create(0.65, 0.9, 1, 1), Font.F_SANS_SERIF)
  const champion = makeText(L.titleX, L.championY, '', TextAlignMode.TAM_MIDDLE_CENTER, B.type.champion, gold)
  const championScore = makeText(L.titleX, L.championScoreY, '', TextAlignMode.TAM_MIDDLE_CENTER, B.type.champion, gold)
  const noteColor = Color4.create(0.65, 0.9, 1, 1)
  makeText(L.titleX, L.noteY[0], t('BEST ROUND PER PILOT THIS WEEK'), TextAlignMode.TAM_MIDDLE_CENTER, B.type.note, noteColor, Font.F_SANS_SERIF)
  const note = makeText(L.titleX, L.noteY[1], '', TextAlignMode.TAM_MIDDLE_CENTER, B.type.note, noteColor, Font.F_SANS_SERIF)
  const drawNote = () => say(note, t('NEW BOARD IN {0}', formatLong(secondsToNextWeek(Date.now()))).toUpperCase())
  drawNote()
  let noteWait = 0
  engine.addSystem((dt) => {
    noteWait += dt
    if (noteWait < 20) return
    noteWait = 0
    drawNote()
  })

  let received = false
  room.onMessage('leaderboard', (data) => {
    received = true
    // the results screen shows the same ten (ui.tsx `WeekBoard`)
    hud.week.entries = data.entries.map((e) => ({ name: e.name, score: e.score, cows: e.cows, rank: e.rank }))
    hud.week.champion = data.champion
    hud.week.championScore = data.championScore
    for (let i = 0; i < rows.length; i++) {
      const entry = data.entries[i]
      say(rows[i].rank, entry ? (i < 3 ? ['1ST', '2ND', '3RD'][i] : `${i + 1}TH`) : '')
      // twelve letters leave room for the crew rank beside the name
      say(rows[i].name, entry ? entry.name.toUpperCase().slice(0, B.nameLetters) : '')
      say(rows[i].crew, entry ? t(CREW_RANKS[Math.max(0, Math.min(CREW_RANKS.length - 1, entry.rank))].name).toUpperCase() : '')
      say(rows[i].score, entry ? entry.score.toLocaleString() : '')
      say(rows[i].cows, entry ? `${entry.cows}` : '')
    }
    say(empty, data.entries.length ? '' : t('NO SCORES THIS WEEK. STEP INTO THE POD.'))
    say(championLabel, data.champion ? t("LAST WEEK'S CHAMPION") : '')
    say(champion, data.champion ? data.champion.toUpperCase().slice(0, B.championLetters) : '')
    say(championScore, data.champion ? data.championScore.toLocaleString() : '')
    drawNote()
  })
  // where this pilot stands this week: the server's answer to a round handed in, or to a request for the board
  room.onMessage('standing', (data) => {
    Object.assign(hud.week, { place: data.place, pilots: data.pilots, best: data.best, ahead: data.ahead, aheadScore: data.aheadScore, known: true, waiting: false })
    // what the round just handed in was paid, for the results screen
    if (data.paid > 0) hud.results.paid = data.paid
  })
  // BOARD on the dock: the ten arrive whenever they change, but where this pilot stands among the rest
  // is only said when asked, so opening the tab asks (at most every five seconds)
  let asked = 0
  hud.onBoard = () => {
    if (Date.now() - asked < 5000) return
    asked = Date.now()
    room.send('leaderboardGet', { v: 1 })
  }
  // The first request can go out before the room is connected or before the server has loaded
  // the board, and neither case answers: keep asking until one board has arrived.
  room.send('leaderboardGet', { v: 1 })
  let wait = 0
  const retry = (dt: number) => {
    if (received) return engine.removeSystem(retry)
    wait += dt
    if (wait < 5) return
    wait = 0
    room.send('leaderboardGet', { v: 1 })
  }
  engine.addSystem(retry)
}

export function createCowGame() {
  hud.onSkip = () => {
    if (phase !== 'practice') return
    onboarding.stage = 'done'
    const player = Transform.getOrNull(engine.PlayerEntity)
    beginCountdown(player?.position.x ?? ARENA_CENTER.x, player?.position.z ?? ARENA_CENTER.z)
  }
  hud.onReplay = () => {
    if (phase !== 'results') return
    playGlobal(SFX.uiClick, 0.8)
    const player = Transform.getOrNull(engine.PlayerEntity)
    beginCountdown(player?.position.x ?? ARENA_CENTER.x, player?.position.z ?? ARENA_CENTER.z)
  }
  hud.onExit = () => {
    if (phase !== 'results') return
    returnToDome(scoreMessage())
  }
  hud.onFeed = () => {
    if (phase !== 'results' || hud.feed.state !== 'ready') return
    playGlobal(SFX.uiClick, 0.8)
    feedWait = 0
    setFeed('sending')
    room.send('cowsFeed', { v: 1 })
  }
  room.onMessage('cowsFed', onFed)
  hud.onLeave = () => {
    // in a round it ends the round early: the results come up, with the cows caught so far to feed
    if (phase === 'playing') {
      playGlobal(SFX.uiClick, 0.8)
      return finalizeRound()
    }
    if (phase !== 'practice' && phase !== 'countdown') return
    playGlobal(SFX.uiClick, 0.8)
    const msg = leaveMessage(t('Back on the ground. The cows will be waiting.'))
    bankCows()
    returnToDome(msg)
  }
  // A player who has never played: the ship puts them in the pod itself, the moment the opening lets go of
  // them, and the pod takes them up to their practice cow and first round. The ship is where they come back to.
  /** The ship puts the player in the pod, which seals and takes them up. False when it cannot just now. */
  const board = () => {
    if (phase !== 'idle' || podBusy() || volleyBusy() || zoomUi.active || startUi.open) return false
    phase = 'pickup'
    phaseTime = 0
    setInputLocked(true)
    standInPod()
    sealPod()
    return true
  }
  startUi.onFly = () => {
    if (onboarding.completed || !board()) return
    toast(t('First trip. The pod is taking you up to the pasture.'), 5)
  }
  // PLAY on the dock: the same trip, for anyone, from anywhere on the ship
  hud.onPlay = () => {
    playGlobal(SFX.uiClick, 0.8)
    if (board()) return true
    if (phase === 'idle') toast(t('The pod is busy. Try again in a moment.'), 4)
    return false
  }
  // LAUNCH ALL COWS on the dock: the server feeds the cargo bay to the black hole, and the shot of it follows (onBayFed)
  kudosHud.onLaunch = () => {
    // (on the TV's menu the screen is the TV's, and that is where it is pressed)
    if (phase !== 'idle' || kudosHud.launching || kudosHud.cargo <= 0 || volleyBusy() || (hubUi.on ? !hubUi.atMenu() : zoomUi.active)) return
    playGlobal(SFX.uiClick, 0.8)
    kudosHud.launching = true
    bayWait = 0
    room.send('cargoFeed', { v: 1 })
  }
  room.onMessage('cargoFed', onBayFed)
  createLaunchPad()
  createArena()
  createLeaderboard()
  engine.addSystem(gameSystem)
}
