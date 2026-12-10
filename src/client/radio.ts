import { AudioSource, ColliderLayer, engine, Entity, GltfContainer, InputAction, InputModifier, inputSystem, LightSource, MeshCollider, PointerEvents, PointerEventType, Transform } from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER, SPAWN } from '../layout'
import { shelf, step, Tape, upNext } from '../shared/tapes'
import { cosmosMass, cosmosTier, onCosmosTier } from './cosmos'
import { onLanguage, t } from './i18n'
import { MISSING_TIME, MISSING_TIME_JUMP } from './missingTime'
import { duckMusic } from './music'
import { RADIO_EPISODES } from './radioScript'
import { ROOT } from './root'
import { playGlobal, SFX } from './sfx'
import { tapeLift, tapeUi } from './tapeDeck'
import { tourRunning } from './tour'
import { guideHud, hubUi, hud, speechUi, startUi, storyHud, tapesHud, upgradeHud, zoomUi } from './ui'

/**
 * The tapes by the door. On a farm workbench that has no business on this ship stands a
 * cassette recorder, and beside it the cassettes somebody left: the recordings of Dale and
 * Tammy Pruitt, the couple the ship took before the player (tools/radio-script.json). They are
 * the player's own story a step ahead of them, and the last one is what it was all for. It is
 * the other side of the story the paper tells from the valley (src/shared/gazette.ts).
 *
 * Nothing is written in the air. The bench says what it is by being looked at (one word, on the
 * pointer), and a click on it, or TAPES on the dock from anywhere on the ship, lays the tapes out
 * over the whole screen (client/tapeDeck.tsx):
 * the ones the player has, the ones still to come and how to get them. On that screen 1 and 2
 * choose, E plays (or stops the one playing) and F closes; a cassette can be clicked as well.
 * Playing a tape closes the screen: the player walks off and gets on with it while it runs,
 * with a card at the foot of the screen for who is speaking and what they are saying. 1 stops
 * it. A tape that turns up while the player is at work (a chapter of their story filed, or the
 * World feeding the hole that far) is offered there and then, 1 to play it, and a new player
 * is offered the one left in the recorder once they have been walked through their first cow.
 * The lamp over the bench beats faster while there is a tape they have not played.
 *
 * Which tapes are on the bench is src/shared/tapes.ts. Sound is local to whoever plays it, at
 * full volume wherever they stand; a round, a cinematic, the paper or the tour stops the tape,
 * and one that was cut off that way is still new.
 *
 * With the TV as the game's menu (ui.tsx hubUi) nobody stands at the bench: TAPES on the menu
 * lays them out, a tape plays for as long as the TV has the screen (going outside stops it),
 * and the player stays held and the screen stays the TV's when the bench is put away.
 */
const TAPES: Tape[] = [...RADIO_EPISODES, MISSING_TIME]

const SPOT = Vector3.create(SPAWN.x - 6, 0, SPAWN.z + 4)
/** the bench's top, and where things stand on it (metres from its middle, +x to the right of someone facing it) */
const TOP = 1.106
const RECORDER = { x: -0.25, z: 0 }
/**
 * Where each cassette lies: x, z of its middle, the way it is turned, and how many it is lying
 * on. The six of the story are in a loose pile to the right of the recorder; the blank one is
 * off by itself on the left.
 */
const LAID: [number, number, number, number][] = [
  [0.42, 0.26, 6, 0],
  [0.72, 0.2, -14, 0],
  [0.44, -0.02, -5, 0],
  [0.74, -0.08, 17, 0],
  [0.5, -0.28, 3, 0],
  [0.57, 0.1, -22, 1],
  [-0.79, 0.18, 80, 0]
]
/** a cassette is this high standing up and this thick (models/tapes/cassette.glb) */
const CASSETTE = { high: 0.221, thick: 0.043 }
const AMBER = Color3.create(1, 0.7, 0.25)
/** the room's music while a tape plays */
const DUCKED_VOLUME = 0.025
/** the play key goes down, then the tape starts; and the recorder runs on a moment after the last word */
const LEAD_IN = 0.55
const TAIL = 0.6
const OFFER_SECONDS = 20
const BENCH_IN = 0.18

let bench: Entity
let speaker: Entity
let light: Entity
const cassettes: Entity[] = []

let playing: { index: number; started: boolean } | null = null
/** the last tape put in the recorder this visit */
let last = -1
/** tapes that have turned up since the player arrived and have not been played through */
const fresh = new Set<number>()
/** tapes played to the end this visit */
const heard = new Set<number>()
/** chapters of the story filed when last looked at; -1 until the server has said */
let seenChapter = -1
/** highest tier the World's feeding has been seen to reach */
let announcedTier = -1
/** there is a new tape to offer as soon as the player is free */
let offerDue = false
/** the first tape, for somebody who has never been here */
let leftForThem = false
let guard = 0
let release = -1
let clock = 0
let laidFor = -1
let wait = 0

export const isRadioPlaying = () => playing !== null

/**
 * How far up the tapes this player has got: as far as the World has fed the hole, or as far as
 * their own story has, whichever is further. Filing chapter n puts the tape of tier n on the bench.
 */
const reach = () => Math.max(cosmosTier(), storyHud.synced ? storyHud.chapter : 0)
const has = (index: number) => !!TAPES[index] && TAPES[index].tier <= reach()

/** Nothing else has the screen or the player's controls. */
const free = () => (hubUi.on ? hubUi.atMenu() : !zoomUi.active && hud.mode === 'hidden' && !upgradeHud.cinematic && !startUi.open && !startUi.arriving && !tourRunning() && !InputModifier.has(engine.PlayerEntity))
/** A tape can go on playing: the bench may be up over it, nothing else. */
const mayRun = () => (hubUi.on ? hubUi.home() : hud.mode === 'hidden' && !upgradeHud.cinematic && !startUi.open && !startUi.arriving && !tourRunning() && (!zoomUi.active || tapeUi.open || release >= 0))

function refresh() {
  tapeUi.slots = shelf(TAPES, { reach: reach(), chapter: storyHud.synced ? storyHud.chapter : 0, fresh: Array.from(fresh), playing: playing ? playing.index : -1 })
  tapeUi.mass = cosmosMass()
}

/** The cassettes on the bench are the ones the player has. */
function lay() {
  cassettes.forEach((e, i) => {
    Transform.getMutable(e).scale = has(i) ? Vector3.One() : Vector3.Zero()
  })
}

/** Stop the tape. `done`: it ran to its end. `click`: the key is heard coming up. */
function halt(done: boolean, click = true) {
  if (!playing) return
  const { index } = playing
  playing = null
  tapeUi.playing = -1
  tapeUi.t = 0
  if (AudioSource.has(speaker)) AudioSource.getMutable(speaker).playing = false
  duckMusic(null)
  if (click) playGlobal(SFX.tapeStop, 0.7)
  if (done) {
    fresh.delete(index)
    heard.add(index)
    // one tape over and another new one waiting: it is offered next
    if (fresh.size) offerDue = true
  }
  refresh()
}

function play(index: number) {
  if (!has(index)) return
  if (playing) halt(false, false)
  playing = { index, started: false }
  last = index
  tapeUi.playing = index
  tapeUi.t = -LEAD_IN
  tapeUi.offer = -1
  offerDue = false
  duckMusic(DUCKED_VOLUME)
  playGlobal(SFX.tapePlay, 0.9)
  refresh()
}

function openBench() {
  if (tapeUi.open || !free()) return
  tapeUi.open = true
  // the bench has the screen, as the paper does: the HUD stands down and the player stays put
  zoomUi.active = true
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  release = -1
  guard = 0.25
  tapeUi.offer = -1
  refresh()
  tapeUi.pick = upNext(tapeUi.slots, last)
  playGlobal(SFX.tapeShelf, 0.6)
}

function closeBench() {
  if (!tapeUi.open) return
  tapeUi.open = false
  // at the TV the player stays held: the menu is still up behind it
  if (!hubUi.on && InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
  // the key that closed it is not also the key that picks up a cow
  release = 0.15
}

/** E on the bench, a click on a cassette, the offer taken: play it, or stop it if it is the one playing. */
function use(index: number) {
  const slot = tapeUi.slots.find((s) => s.tape === index)
  if (!slot) return
  tapeUi.pick = index
  if (slot.state === 'missing') return
  if (slot.state === 'playing') return halt(false)
  play(index)
  closeBench()
}

/** A tape has turned up: it is new until it has been played through. */
function turnsUp(index: number) {
  if (!TAPES[index] || heard.has(index) || fresh.has(index)) return
  fresh.add(index)
  offerDue = true
}

/** Where the player's story stands, looked at every frame: the first word from the server, then each chapter filed. */
function notice() {
  if (!storyHud.synced) return
  const chapter = storyHud.chapter
  if (seenChapter < 0) {
    seenChapter = chapter
    // somebody who has filed nothing has never been here: the tape in the recorder is news to them
    if (chapter === 0) {
      leftForThem = true
      turnsUp(0)
    }
    refresh()
    return
  }
  if (chapter <= seenChapter) return
  // the story's tapes are the first in the list, one a tier
  for (let tier = seenChapter + 1; tier <= chapter; tier++) if (tier < RADIO_EPISODES.length) turnsUp(tier)
  seenChapter = chapter
  refresh()
}

const pressed = (key: InputAction, on?: Entity) => inputSystem.isTriggered(key, PointerEventType.PET_DOWN, on)

function system(dt: number) {
  clock += dt
  const glow = playing ? 0.75 + Math.sin(clock * 6) * 0.25 : fresh.size ? 0.6 + Math.sin(clock * 4.5) * 0.4 : 0.45 + Math.sin(clock * 1.4) * 0.15
  LightSource.getMutable(light).intensity = 60 + glow * 160

  notice()
  if (reach() !== laidFor) {
    laidFor = reach()
    lay()
    refresh()
  }

  tapeUi.shown = tapeUi.open ? Math.min(1, tapeUi.shown + dt / BENCH_IN) : Math.max(0, tapeUi.shown - dt / BENCH_IN)
  if (release >= 0) {
    release -= dt
    if (release < 0 && !hubUi.on) zoomUi.active = false
  }
  guard = Math.max(0, guard - dt)

  const one = pressed(InputAction.IA_ACTION_3)
  if (tapeUi.open) {
    // the count a missing tape is waiting on moves with every cow the hole takes
    wait -= dt
    if (wait <= 0) {
      wait = 1
      refresh()
    }
    if (guard <= 0) {
      if (pressed(InputAction.IA_PRIMARY)) use(tapeUi.pick)
      else if (pressed(InputAction.IA_SECONDARY)) closeBench()
      else if (one) tapeUi.pick = step(tapeUi.slots, tapeUi.pick, -1)
      else if (pressed(InputAction.IA_ACTION_4)) tapeUi.pick = step(tapeUi.slots, tapeUi.pick, 1)
    }
  } else if (pressed(InputAction.IA_POINTER, bench)) openBench()
  else if (one) {
    if (playing) halt(false)
    else if (tapeUi.offer >= 0) use(tapeUi.offer)
  }

  if (playing) {
    if (!mayRun()) {
      // cut off by a round, a cinematic, the paper or the tour: it is offered again when that is over
      const { index } = playing
      halt(false, false)
      if (fresh.has(index)) offerDue = true
    } else {
      tapeUi.t += dt
      const tape = TAPES[playing.index]
      if (!playing.started && tapeUi.t >= 0) {
        playing.started = true
        // global: full volume for the listener wherever they stand; the tape is local to whoever played it
        AudioSource.createOrReplace(speaker, { audioClipUrl: tape.src, playing: true, loop: false, volume: 1, global: true })
      }
      if (tapeUi.t >= tape.seconds + TAIL) halt(true)
    }
  }

  // the offer waits for a free player who is not being walked through their first cow
  const can = !hubUi.on && free() && guideHud.step === 0 && !playing
  if (tapeUi.offer >= 0) {
    if (!can || !fresh.has(tapeUi.offer)) {
      if (fresh.has(tapeUi.offer)) offerDue = true
      tapeUi.offer = -1
    } else {
      tapeUi.offerLeft -= dt
      if (tapeUi.offerLeft <= 0) tapeUi.offer = -1
    }
  } else if (offerDue && can) {
    offerDue = false
    const next = Array.from(fresh).filter(has).sort((a, b) => a - b)[0]
    if (next !== undefined) {
      tapeUi.offer = next
      tapeUi.offerLeft = OFFER_SECONDS
      tapeUi.first = leftForThem && next === 0
    }
  }
  // the card of a tape that is playing is taller than the room under the pick up prompt: the prompt and the toasts move up
  speechUi.lift = tapeLift()
  // the dock's TAPES button is gold while there is a tape that has not been played
  tapesHud.fresh = fresh.size > 0
}

export function createRadio() {
  const yaw = (Math.atan2(CENTER.x - SPOT.x, CENTER.z - SPOT.z) * 180) / Math.PI // the models face +Z
  const deck = engine.addEntity()
  Transform.create(deck, { parent: ROOT, position: SPOT, rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })

  const table = engine.addEntity()
  Transform.create(table, { parent: deck })
  GltfContainer.create(table, { src: 'models/tapes/tape-bench.glb' })

  const recorder = engine.addEntity()
  Transform.create(recorder, { parent: deck, position: Vector3.create(RECORDER.x, TOP, RECORDER.z) })
  GltfContainer.create(recorder, { src: 'models/tapes/tape-recorder.glb' })

  // A cassette is modelled standing up, facing +Z: it is laid on its back, turned, and put where its middle belongs.
  const flat = Quaternion.fromEulerDegrees(-90, 0, 0)
  for (const [x, z, turn, under] of LAID) {
    const e = engine.addEntity()
    const a = (turn * Math.PI) / 180
    Transform.create(e, {
      parent: deck,
      position: Vector3.create(x + (Math.sin(a) * CASSETTE.high) / 2, TOP + CASSETTE.thick / 2 + under * CASSETTE.thick, z + (Math.cos(a) * CASSETTE.high) / 2),
      rotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, turn, 0), flat),
      scale: Vector3.Zero()
    })
    GltfContainer.create(e, { src: 'models/tapes/cassette.glb' })
    cassettes.push(e)
  }

  // One box nobody sees, for standing against and for the pointer: the bench, the recorder and the tapes are one thing to click.
  bench = engine.addEntity()
  Transform.create(bench, { parent: deck, position: Vector3.create(0, 0.72, 0), scale: Vector3.create(1.95, 1.44, 0.95) })
  MeshCollider.setBox(bench, ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER)
  const prompt = () =>
    PointerEvents.createOrReplace(bench, { pointerEvents: [{ eventType: PointerEventType.PET_DOWN, eventInfo: { button: InputAction.IA_POINTER, hoverText: t('Tapes'), maxDistance: 8, showFeedback: true } }] })
  prompt()
  onLanguage(prompt)

  speaker = engine.addEntity()
  Transform.create(speaker, { parent: deck, position: Vector3.create(RECORDER.x, TOP + 0.2, RECORDER.z) })

  light = engine.addEntity()
  Transform.create(light, { parent: deck, position: Vector3.create(RECORDER.x, TOP + 0.95, 0.45) })
  LightSource.create(light, { active: true, color: AMBER, intensity: 120, range: 7, shadow: false, type: LightSource.Type.Point({}) })

  tapeUi.tapes = TAPES
  tapeUi.jumpAt = MISSING_TIME_JUMP
  tapeUi.onPick = (tape) => {
    if (tapeUi.open) tapeUi.pick = tape
  }
  tapeUi.onUse = use
  tapeUi.onStep = (by) => {
    tapeUi.pick = step(tapeUi.slots, tapeUi.pick, by)
  }
  tapeUi.onClose = closeBench
  tapeUi.onStop = () => halt(false)
  tapesHud.onOpen = openBench
  refresh()

  engine.addSystem(system)
  onCosmosTier((tier, first) => {
    const from = announcedTier
    announcedTier = Math.max(announcedTier, tier)
    refresh()
    if (first) return
    // tapes this player's own story has already brought are not news
    for (let i = 0; i < RADIO_EPISODES.length; i++) {
      const at = TAPES[i].tier
      if (at > Math.max(from, storyHud.synced ? storyHud.chapter : 0) && at <= tier) turnsUp(i)
    }
  })
}
