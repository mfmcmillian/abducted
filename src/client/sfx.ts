import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { ROOT } from './root'

/**
 * Sound effects. Clips live in sounds/ (generated with ElevenLabs sound generation, trimmed
 * and loudness-normalised with ffmpeg). One-shots are played from a small pool of emitter
 * entities so overlapping plays don't cut each other off; loops get their own entity.
 */
export const SFX = {
  moo: ['sounds/moo-1.mp3', 'sounds/moo-2.mp3', 'sounds/moo-3.mp3'],
  beamHum: 'sounds/beam-hum.mp3',
  beamCharge: 'sounds/beam-charge.mp3',
  // The herd game (tools/pasture-audio.json, built by tools/build-pasture-sounds.mjs)
  beamWiden: 'sounds/pasture/widen.mp3', // the ring growing while the button is held             1.5 s
  stampede: 'sounds/pasture/stampede.mp3', // every herd runs as one                                3 s
  // The herd game's announcer: a drop of two cows or more, called by the name the HUD gives it
  // (haulName in shared/pasture.ts). tools/announcer-audio.json, built by tools/build-announcer.mjs
  announcer: {
    DOUBLE: 'sounds/announcer/double.mp3', //                                                      1.5 s
    TRIPLE: 'sounds/announcer/triple.mp3', //                                                      1.4 s
    QUAD: 'sounds/announcer/quad.mp3', //                                                          0.9 s
    'FULL HERD': 'sounds/announcer/full-herd.mp3' // five cows or more                             1.1 s
  },
  catch: 'sounds/catch.mp3',
  miss: 'sounds/miss.mp3',
  lift: 'sounds/lift.mp3',
  doorOpen: 'sounds/door-open.mp3',
  doorClose: 'sounds/door-close.mp3',
  ufoArrive: 'sounds/ufo-arrive.mp3',
  ringChime: 'sounds/ring-chime.mp3',
  uiClick: 'sounds/ui-click.mp3',
  roundStart: 'sounds/round-start.mp3',
  roundEnd: 'sounds/round-end.mp3',
  launch: 'sounds/launch.mp3',
  blackHole: 'sounds/black-hole.mp3',
  laser: 'sounds/laser.mp3',
  explosion: 'sounds/explosion.mp3',
  ufoPass: 'sounds/ufo-pass.mp3',
  zoom: 'sounds/zoom.mp3',
  // The abduction pod's voice (ElevenLabs TTS, tools/elevenlabs.mjs) and its seal effect.
  podWelcome: 'sounds/pod-welcome.mp3', // "Step into the pod. The pasture is waiting."  2.3 s
  podSecured: 'sounds/pod-secured.mp3', // "Specimen secured. Hold still."                1.7 s
  podCount: 'sounds/pod-count.mp3', // "Transfer in three... two... one."                2.0 s
  podLaunch: 'sounds/pod-launch.mp3', // "Enjoy the harvest."                            1.2 s
  podReturn: 'sounds/pod-return.mp3', // "Specimen returned. They appear to be enjoying it."
  // The tape recorder by the door (tools/tape-audio.json, built by tools/build-tape-sounds.mjs)
  tapePlay: 'sounds/tapes/play.mp3', // the play key going down                                    0.3 s
  tapeStop: 'sounds/tapes/stop.mp3', // the play key springing back up                             0.6 s
  tapeShelf: 'sounds/tapes/shelf.mp3', // cassettes gone through on the bench                      0.9 s
  portalOpen: 'sounds/portal-open.mp3', // launch portal tearing open                              3 s
  podSeal: 'sounds/pod-seal.mp3', // hydraulic hiss + force field powering up             2.5 s
  // The opening (tools/opener-audio.json, built by tools/build-opener.mjs). Its narrator's lines are in src/shared/opener.ts.
  openerSlide: 'sounds/opener/slide.mp3', // the reel moves on to the next exhibit              0.4 s
  openerStamp: 'sounds/opener/stamp.mp3', // the county office's stamp comes down               0.5 s
  openerPaper: 'sounds/opener/paper.mp3', // the paper lands on the kitchen table               1.1 s
  openerMorning: 'sounds/opener/morning.mp3', // birdsong on the street as the player walks home  12 s
  // Crew loop (tools/signal-audio.json, ElevenLabs sound generation)
  golden: 'sounds/signals/golden.mp3', // a golden cow turns up or is picked up                  1.5 s
  dayDone: 'sounds/signals/day-done.mp3', // the crew reached the daily target                   3 s
  rankUp: 'sounds/signals/rank-up.mp3', // crew rank promotion                                   2 s
  holeCall: 'sounds/signals/hole-call.mp3', // someone paid to call the black hole               3 s
  // Bat signals (design/gdd.md section 10)
  greyGiggle: 'sounds/signals/grey-giggle.mp3', // the Grey at the window                        1.5 s
  flirBed: 'sounds/signals/flir-bed.mp3', // tracker beeps and static under the FLIR overlay     8 s
  flirWhat: 'sounds/signals/flir-what.mp3', // "What am I seeing?"
  flirLost: 'sounds/signals/flir-lost.mp3', // "Lock lost. Logging it as nothing."
  disclosurePostponed: 'sounds/signals/disclosure-postponed.mp3', // the briefing slips again
  archive: [
    'sounds/signals/archive-1.mp3',
    'sounds/signals/archive-2.mp3',
    'sounds/signals/archive-3.mp3',
    'sounds/signals/archive-4.mp3',
    'sounds/signals/archive-5.mp3'
  ],
  archiveSealed: 'sounds/signals/archive-sealed.mp3'
} as const

const POOL = 12
const pool: Entity[] = []
let next = 0

function emitter(): Entity {
  if (pool.length < POOL) {
    const e = engine.addEntity()
    Transform.create(e, { parent: ROOT, position: Vector3.Zero() })
    pool.push(e)
    return e
  }
  const e = pool[next]
  next = (next + 1) % POOL
  return e
}

/** Play a one-shot at a world position (spatial). */
export function playAt(src: string, position: Vector3, volume = 1, pitch = 1) {
  const e = emitter()
  Transform.getMutable(e).position = Vector3.clone(position)
  AudioSource.createOrReplace(e, { audioClipUrl: src, playing: true, loop: false, volume, pitch, global: false })
}

/** Play a one-shot that follows the player (non-spatial). */
export function playGlobal(src: string, volume = 1, pitch = 1) {
  const e = emitter()
  AudioSource.createOrReplace(e, { audioClipUrl: src, playing: true, loop: false, volume, pitch, global: true })
}

let narrator: Entity | null = null
/**
 * A spoken line that can be cut off (the opening's narrator, and the street's birdsong before it): one at a time, on its own
 * emitter, non-spatial. `null` stops whatever is being said.
 */
export function narrate(src: string | null, volume = 1) {
  if (!narrator) {
    narrator = engine.addEntity()
    Transform.create(narrator, { parent: ROOT, position: Vector3.Zero() })
  }
  if (src) AudioSource.createOrReplace(narrator, { audioClipUrl: src, playing: true, loop: false, volume, global: true })
  else if (AudioSource.has(narrator)) AudioSource.deleteFrom(narrator)
}

let announcer: Entity | null = null
/**
 * The announcer calls a drop by its name ('DOUBLE', 'TRIPLE', 'QUAD', 'FULL HERD'; any other name is
 * not called). One voice on its own emitter, non-spatial: a new call cuts the last one off, so two
 * quick drops are never said over each other.
 */
export function announce(name: string, volume = 0.85) {
  const src = (SFX.announcer as Record<string, string>)[name]
  if (!src) return
  if (!announcer) {
    announcer = engine.addEntity()
    Transform.create(announcer, { parent: ROOT, position: Vector3.Zero() })
  }
  AudioSource.createOrReplace(announcer, { audioClipUrl: src, playing: true, loop: false, volume, global: true })
}

/** Random moo with a little pitch variety so a herd never sounds like one cow. */
export function moo(position: Vector3, volume = 1) {
  const clip = SFX.moo[Math.floor(Math.random() * SFX.moo.length)]
  playAt(clip, position, volume, 0.9 + Math.random() * 0.25)
}

/** Attach a looping sound to an entity; returns a setter for its volume (0 pauses it). */
export function attachLoop(parent: Entity, src: string, volume: number, global = false) {
  const e = engine.addEntity()
  Transform.create(e, { parent })
  AudioSource.create(e, { audioClipUrl: src, playing: volume > 0, loop: true, volume, global })
  let current = volume
  return (v: number) => {
    if (Math.abs(v - current) < 0.01) return
    current = v
    const a = AudioSource.getMutable(e)
    a.volume = v
    a.playing = v > 0
  }
}
