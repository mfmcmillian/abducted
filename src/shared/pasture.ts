import { GOLDEN } from './crew'
import { GAME, STOCK, type Tune } from './gameConfig'

/**
 * The rules of the cow game (ruleset 2), with nothing of the engine in them: the client
 * (src/client/game.ts) steps this every frame and draws what it finds, and the tests play whole
 * rounds of it (tests/pasture.cjs).
 *
 * The cows keep together in herds that wander the field. The beam is a committed drop: press and
 * the ring on the grass starts to grow, let go and it drops where you are looking. A tap is the
 * narrow beam, quick to charge and quick to cool. Held, it is up to twice as wide, and every cow
 * that stays inside it goes up at once, but it charges slower, grips looser (cows near its edge
 * get away) and takes twice as long to cool. The second cow in a drop is worth double, the third
 * triple. A herd that loses a cow moves off, and the cows that went up come back in at the fence.
 * For the last part of a round every herd runs as one: the stampede.
 *
 * How wide the beam is, how soon it locks and cools and how long a round lasts are the ship's
 * (the field's `tune`): a new ship flies by GAME's numbers, a fitted one by src/shared/ship.ts.
 *
 * All positions are metres from the middle of the field.
 */

export type BeamState = 'ready' | 'widening' | 'charging' | 'active' | 'cooldown'
export type CowState = 'graze' | 'wander' | 'startled' | 'lifting' | 'gone'

export interface Cow {
  /** in play this round (practice uses one cow) */
  on: boolean
  state: CowState
  x: number
  z: number
  heading: number
  /** wander target */
  tx: number
  tz: number
  /** its place in the herd, from the herd's middle: in the stampede the target keeps up with the herd */
  ox: number
  oz: number
  speed: number
  /** state timer (graze left, wander budget, flee left, respawn wait) */
  timer: number
  /** startled reaction delay left */
  delay: number
  /** continuous seconds inside the live footprint */
  exposure: number
  /** seconds a locked cow waits before it starts up the beam (the cows of one drop go up one after another) */
  wait: number
  /** lift progress 0..1 */
  lift: number
  /** seconds since it was put on the grass */
  age: number
  bob: number
  /** seconds this cow stays golden; 0 for an ordinary cow */
  golden: number
  herd: number
}

export interface Herd {
  x: number
  z: number
  tx: number
  tz: number
  /** rest left before it moves again */
  timer: number
  speed: number
}

export interface Beam {
  state: BeamState
  time: number
  x: number
  z: number
  radius: number
  /** 0 for a tap, 1 for the full width */
  wide: number
  /** cows this drop has locked */
  took: number
  /** was the button down last frame */
  down: boolean
  /** a press made before the beam was ready is waiting for it */
  queued: boolean
  /** seconds a queued press is remembered once the button is up again */
  buffer: number
  /** the herds this drop has taken from */
  from: number[]
}

export interface Run {
  score: number
  cows: number
  rare: number
  attempts: number
  successes: number
  multiplier: number
  /** most cows in one drop */
  best: number
  left: number
}

export interface Pasture {
  cows: Cow[]
  herds: Herd[]
  beam: Beam
  run: Run
  /** what the ship flying this field is fitted with; set it before a round starts */
  tune: Tune
  stampede: boolean
  /** golden cows this round has put on the field so far (index into GOLDEN.appearAt) */
  goldenShown: number
  random: () => number
}

export type PastureEvent =
  /** the button went down and the ring started to grow */
  | { type: 'hold' }
  /** the beam was dropped */
  | { type: 'drop'; wide: number }
  | { type: 'active' }
  /** a cow was locked: the nth of this drop */
  | { type: 'lift'; cow: number; nth: number; golden: boolean; points: number }
  /** a drop ended with nothing in it */
  | { type: 'miss' }
  /** a drop ended with cows in it */
  | { type: 'haul'; cows: number; points: number }
  | { type: 'golden'; cow: number }
  | { type: 'stampede' }

export interface Input {
  /** where the player is looking on the grass */
  x: number
  z: number
  /** where the saucer's pilot stands */
  px: number
  pz: number
  /** the beam button is down */
  down: boolean
  /** a scored round is running (the clock runs, catches count) */
  scoring: boolean
  /** new drops may be started */
  open: boolean
}

export const HALF = GAME.fieldSize / 2
const TAU = Math.PI * 2

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const dist2 = (ax: number, az: number, bx: number, bz: number) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz)
const clampField = (v: number, margin: number) => Math.max(-HALF + margin, Math.min(HALF - margin, v))
export const inField = (x: number, z: number, margin = 1) => Math.abs(x) <= HALF - margin && Math.abs(z) <= HALF - margin

/** How wide a beam held this long is: 0 for a tap, 1 for the full width. */
export const widthFor = (held: number) => Math.max(0, Math.min(1, (held - GAME.tapSeconds) / GAME.widenSeconds))
export const radiusFor = (wide: number, tune: Tune = STOCK) => mix(tune.beamRadius, tune.beamRadiusWide, wide)
export const chargeFor = (wide: number) => mix(GAME.chargeSeconds, GAME.chargeSecondsWide, wide)
export const activeFor = (wide: number) => mix(GAME.activeSeconds, GAME.activeSecondsWide, wide)
export const exposureFor = (wide: number, tune: Tune = STOCK) => mix(tune.exposureSeconds, tune.exposureSecondsWide, wide)
export const cooldownFor = (wide: number, tune: Tune = STOCK) => mix(tune.cooldownSeconds, tune.cooldownSecondsWide, wide)
/** What n cows in one drop are worth before the combo: 1 + 2 + ... + n times catchPoints. */
export const haulPoints = (cows: number) => (GAME.catchPoints * cows * (cows + 1)) / 2
/** What a drop of this many cows is called; nothing for one. */
export const haulName = (cows: number) => (cows >= 5 ? 'FULL HERD' : cows === 4 ? 'QUAD' : cows === 3 ? 'TRIPLE' : cows === 2 ? 'DOUBLE' : '')

export function createPasture(random: () => number = Math.random, tune: Tune = STOCK): Pasture {
  const cows: Cow[] = []
  for (let i = 0; i < GAME.cowCount; i++) {
    cows.push({ on: false, state: 'gone', x: 0, z: 0, heading: 0, tx: 0, tz: 0, ox: 0, oz: 0, speed: 1.5, timer: 0, delay: 0, exposure: 0, wait: 0, lift: 0, age: 0, bob: random() * 6, golden: 0, herd: i % GAME.herds })
  }
  const herds: Herd[] = []
  for (let i = 0; i < GAME.herds; i++) herds.push({ x: 0, z: 0, tx: 0, tz: 0, timer: 0, speed: GAME.herdSpeed })
  return {
    cows,
    herds,
    beam: { state: 'ready', time: 0, x: 0, z: 0, radius: tune.beamRadius, wide: 0, took: 0, down: false, queued: false, buffer: 0, from: [] },
    run: { score: 0, cows: 0, rare: 0, attempts: 0, successes: 0, multiplier: 1, best: 0, left: 0 },
    tune,
    stampede: false,
    goldenShown: 0,
    random
  }
}

const rand = (p: Pasture, min: number, max: number) => min + p.random() * (max - min)
const live = (beam: Beam) => beam.state === 'charging' || beam.state === 'active'
const standing = (cow: Cow) => cow.on && cow.state !== 'gone' && cow.state !== 'lifting'

function place(p: Pasture, cow: Cow, x: number, z: number) {
  cow.x = x
  cow.z = z
  cow.state = 'graze'
  cow.timer = rand(p, 0.3, GAME.grazeMax)
  cow.heading = p.random() * TAU
  cow.exposure = 0
  cow.lift = 0
  cow.wait = 0
  cow.delay = 0
  cow.age = 0
}

function hide(cow: Cow) {
  cow.state = 'gone'
  cow.exposure = 0
  cow.golden = 0
}

/** Is this spot clear of the saucer, a live beam and the other cows? */
function clear(p: Pasture, x: number, z: number, px: number, pz: number, fromUfo: number, self?: Cow) {
  if (!inField(x, z)) return false
  if (dist2(x, z, px, pz) < fromUfo * fromUfo) return false
  if (live(p.beam) && dist2(x, z, p.beam.x, p.beam.z) < (p.beam.radius + GAME.startleMargin + 0.5) ** 2) return false
  for (const other of p.cows) if (other !== self && standing(other) && dist2(x, z, other.x, other.z) < GAME.cowSpacing ** 2) return false
  return true
}

/** Start a round or the practice: `count` cows on the grass in their herds, the rest away. */
export function resetField(p: Pasture, px: number, pz: number, count: number) {
  p.stampede = false
  p.goldenShown = 0
  const used = Math.max(1, Math.min(GAME.herds, count))
  for (let h = 0; h < GAME.herds; h++) {
    const herd = p.herds[h]
    // herds start apart from each other and away from the saucer, as far as the field allows
    let best = { x: 0, z: 0, score: -1 }
    for (let i = 0; i < 16; i++) {
      const x = rand(p, -1, 1) * (HALF - 6)
      const z = rand(p, -1, 1) * (HALF - 6)
      let nearest = Math.sqrt(dist2(x, z, px, pz))
      for (let o = 0; o < h; o++) nearest = Math.min(nearest, Math.sqrt(dist2(x, z, p.herds[o].x, p.herds[o].z)))
      if (nearest > best.score) best = { x, z, score: nearest }
    }
    herd.x = herd.tx = h < used ? best.x : 0
    herd.z = herd.tz = h < used ? best.z : 0
    herd.timer = rand(p, GAME.herdRestMin, GAME.herdRestMax)
    herd.speed = GAME.herdSpeed
  }
  for (let i = 0; i < p.cows.length; i++) {
    const cow = p.cows[i]
    cow.on = i < count
    hide(cow)
    cow.herd = i % used
    if (!cow.on) continue
    const spot = nearHerd(p, cow, px, pz, 6)
    if (spot) place(p, cow, spot.x, spot.z)
    else cow.timer = 0.5 // comes in at the fence shortly
  }
}

/** The practice: one cow, a short flight from the saucer. */
export function practiceField(p: Pasture, px: number, pz: number) {
  resetField(p, px, pz, 1)
  const a = p.random() * TAU
  const herd = p.herds[0]
  herd.x = herd.tx = clampField(px + Math.sin(a) * 9, 4)
  herd.z = herd.tz = clampField(pz + Math.cos(a) * 9, 4)
  place(p, p.cows[0], herd.x, herd.z)
  resetBeam(p)
}

/** A clear spot within reach of the cow's herd, or null. */
function nearHerd(p: Pasture, cow: Cow, px: number, pz: number, fromUfo: number) {
  const herd = p.herds[cow.herd]
  for (let i = 0; i < 24; i++) {
    const a = p.random() * TAU
    const r = GAME.herdReach * Math.sqrt(p.random())
    const x = herd.x + Math.sin(a) * r
    const z = herd.z + Math.cos(a) * r
    if (clear(p, x, z, px, pz, fromUfo, cow)) return { x, z }
  }
  return null
}

/** Where a cow comes back in: at the fence, on the side nearest its herd, or null if nowhere there is clear. */
function atFence(p: Pasture, cow: Cow, px: number, pz: number) {
  const herd = p.herds[cow.herd]
  const edge = HALF - 1.2
  const sides = [
    { x: edge, z: herd.z, along: 'z' },
    { x: -edge, z: herd.z, along: 'z' },
    { x: herd.x, z: edge, along: 'x' },
    { x: herd.x, z: -edge, along: 'x' }
  ].sort((a, b) => dist2(a.x, a.z, herd.x, herd.z) - dist2(b.x, b.z, herd.x, herd.z))
  for (const side of sides) {
    for (let i = 0; i < 4; i++) {
      const slide = rand(p, -5, 5)
      const x = side.along === 'x' ? clampField(side.x + slide, 1.2) : side.x
      const z = side.along === 'z' ? clampField(side.z + slide, 1.2) : side.z
      if (clear(p, x, z, px, pz, GAME.respawnMinFromUfo, cow)) return { x, z }
    }
  }
  return null
}

/** Send a cow walking to a spot near the middle of its herd. */
function head(p: Pasture, cow: Cow) {
  const herd = p.herds[cow.herd]
  const reach = p.stampede ? GAME.stampedeReach : GAME.herdReach
  for (let i = 0; i < 6; i++) {
    const a = p.random() * TAU
    const r = reach * Math.sqrt(p.random())
    const tx = herd.x + Math.sin(a) * r
    const tz = herd.z + Math.cos(a) * r
    if (!inField(tx, tz) && !p.stampede) continue
    cow.ox = tx - herd.x
    cow.oz = tz - herd.z
    cow.tx = clampField(tx, 1)
    cow.tz = clampField(tz, 1)
    const far = dist2(cow.x, cow.z, herd.x, herd.z) > (reach * 1.4) ** 2
    // in the stampede a cow is quicker than the herd, so the ones that fall behind catch up
    cow.speed = p.stampede ? GAME.stampedeSpeed * rand(p, 1.35, 1.6) : far ? GAME.regroupSpeed : rand(p, GAME.wanderSpeedMin, GAME.wanderSpeedMax)
    cow.state = 'wander'
    cow.timer = far || p.stampede ? GAME.stuckSeconds * 3 : GAME.stuckSeconds
    return
  }
  cow.timer = 1
}

function move(p: Pasture, cow: Cow, step: number) {
  // a live beam has hold of whatever is in it
  if (p.beam.state === 'active' && dist2(cow.x, cow.z, p.beam.x, p.beam.z) <= p.beam.radius ** 2) step *= GAME.beamDrag
  let nx = cow.x + Math.sin(cow.heading) * step
  let nz = cow.z + Math.cos(cow.heading) * step
  if (!inField(nx, nz)) {
    // slide along the fence
    nx = clampField(nx, 1)
    nz = clampField(nz, 1)
    if (cow.state === 'wander') cow.timer = Math.min(cow.timer, 0.5)
  }
  cow.x = nx
  cow.z = nz
}

function updateCow(p: Pasture, cow: Cow, dt: number, px: number, pz: number) {
  if (!cow.on) return
  cow.age += dt
  switch (cow.state) {
    case 'gone': {
      cow.timer -= dt
      if (cow.timer <= 0) {
        const spot = atFence(p, cow, px, pz)
        if (spot) {
          place(p, cow, spot.x, spot.z)
          head(p, cow)
        } else cow.timer = 0.4 // defer, try again shortly
      }
      return
    }
    case 'lifting': {
      if (cow.wait > 0) {
        cow.wait -= dt
        return
      }
      cow.lift = Math.min(1, cow.lift + dt / GAME.liftSeconds)
      if (cow.lift >= 1) {
        hide(cow)
        cow.timer = p.stampede ? GAME.stampedeRespawnSeconds : GAME.respawnSeconds
      }
      return
    }
    case 'graze': {
      cow.timer -= dt
      if (cow.timer <= 0) head(p, cow)
      break
    }
    case 'wander': {
      cow.timer -= dt
      if (p.stampede) {
        // running with the herd: its place moves, and it never gets there to graze
        const herd = p.herds[cow.herd]
        cow.tx = clampField(herd.x + cow.ox, 1)
        cow.tz = clampField(herd.z + cow.oz, 1)
        cow.timer = GAME.stuckSeconds
      }
      const dx = cow.tx - cow.x
      const dz = cow.tz - cow.z
      const d = Math.sqrt(dx * dx + dz * dz)
      if (p.stampede && d < 0.3) break
      if (d < 0.3 || cow.timer <= 0) {
        // arrived, or stuck for too long: graze (recovery never awards anything)
        cow.state = 'graze'
        cow.timer = p.stampede ? rand(p, 0.1, 0.5) : rand(p, GAME.grazeMin, GAME.grazeMax)
        break
      }
      cow.heading = Math.atan2(dx, dz)
      move(p, cow, Math.min(d, cow.speed * dt))
      break
    }
    case 'startled': {
      if (cow.delay > 0) {
        cow.delay -= dt
        break
      }
      cow.timer -= dt
      if (cow.timer <= 0) {
        cow.state = 'graze'
        cow.timer = p.stampede ? 0.2 : rand(p, 0.4, 1.2)
        break
      }
      // away from the beam footprint
      const dx = cow.x - p.beam.x
      const dz = cow.z - p.beam.z
      if (dx * dx + dz * dz > 0.01) cow.heading = Math.atan2(dx, dz)
      move(p, cow, GAME.fleeSpeed * dt)
      break
    }
  }
  cow.bob += dt * (cow.state === 'startled' ? 16 : moving(cow) ? 9 : 2)
}

/** Is the cow on the move (for the client's trot)? */
export const moving = (cow: Cow) => cow.state === 'wander' || (cow.state === 'startled' && cow.delay <= 0)

/** Two cows do not stand in the same place: grazing and walking cows ease apart. */
function spread(p: Pasture, dt: number) {
  const min = GAME.cowSpacing
  for (let i = 0; i < p.cows.length; i++) {
    const a = p.cows[i]
    if (!standing(a) || a.state === 'startled') continue
    for (let j = i + 1; j < p.cows.length; j++) {
      const b = p.cows[j]
      if (!standing(b) || b.state === 'startled') continue
      const d2 = dist2(a.x, a.z, b.x, b.z)
      if (d2 >= min * min) continue
      const d = Math.sqrt(d2)
      const nx = d > 0.001 ? (a.x - b.x) / d : Math.sin(i)
      const nz = d > 0.001 ? (a.z - b.z) / d : Math.cos(i)
      const push = Math.min(min - d, 1.5 * dt) / 2
      a.x = clampField(a.x + nx * push, 1)
      a.z = clampField(a.z + nz * push, 1)
      b.x = clampField(b.x - nx * push, 1)
      b.z = clampField(b.z - nz * push, 1)
    }
  }
}

/** A point at least `from` away from (x, z), as far from it as a few tries find. */
function away(p: Pasture, x: number, z: number, from: number) {
  let best = { x: 0, z: 0, d: -1 }
  for (let i = 0; i < 12; i++) {
    const cx = rand(p, -1, 1) * (HALF - 6)
    const cz = rand(p, -1, 1) * (HALF - 6)
    const d = dist2(cx, cz, x, z)
    if (d > best.d) best = { x: cx, z: cz, d }
    if (d >= from * from && i >= 2) break
  }
  return best
}

function updateHerds(p: Pasture, dt: number) {
  for (let h = 0; h < p.herds.length; h++) {
    const herd = p.herds[h]
    if (p.stampede && h > 0) {
      // one herd now: the rest keep to the leader
      herd.x = p.herds[0].x
      herd.z = p.herds[0].z
      continue
    }
    const dx = herd.tx - herd.x
    const dz = herd.tz - herd.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > 0.4) {
      const step = Math.min(d, herd.speed * dt)
      herd.x += (dx / d) * step
      herd.z += (dz / d) * step
      continue
    }
    // arrived: a spooked herd settles; a stampede never rests
    herd.speed = p.stampede ? GAME.stampedeSpeed : GAME.herdSpeed
    herd.timer -= dt
    if (herd.timer > 0 && !p.stampede) continue
    const next = p.stampede ? away(p, herd.x, herd.z, 18) : { x: clampField(herd.x + rand(p, -9, 9), 6), z: clampField(herd.z + rand(p, -9, 9), 6) }
    herd.tx = next.x
    herd.tz = next.z
    herd.timer = rand(p, GAME.herdRestMin, GAME.herdRestMax)
  }
}

/** The herds this drop took from move off, away from where the beam came down. */
function spook(p: Pasture, herds: number[]) {
  if (p.stampede) {
    const next = away(p, p.beam.x, p.beam.z, GAME.spookDistance)
    p.herds[0].tx = next.x
    p.herds[0].tz = next.z
    return
  }
  for (const h of herds) {
    const herd = p.herds[h]
    const next = away(p, p.beam.x, p.beam.z, GAME.spookDistance)
    herd.tx = next.x
    herd.tz = next.z
    herd.speed = GAME.spookSpeed
  }
}

function drop(p: Pasture, input: Input, wide: number, events: PastureEvent[]) {
  const beam = p.beam
  beam.state = 'charging'
  beam.time = 0
  beam.took = 0
  beam.buffer = 0
  beam.queued = false
  beam.from = []
  beam.wide = wide
  beam.radius = radiusFor(wide, p.tune)
  beam.x = clampField(input.x, 0)
  beam.z = clampField(input.z, 0)
  if (input.scoring) p.run.attempts++
  const reach = (beam.radius + GAME.startleMargin) ** 2
  for (const cow of p.cows) {
    cow.exposure = 0
    if (!standing(cow)) continue
    if (dist2(cow.x, cow.z, beam.x, beam.z) <= reach) {
      cow.state = 'startled'
      cow.delay = GAME.startleDelay
      cow.timer = GAME.fleeSeconds
    }
  }
  events.push({ type: 'drop', wide })
}

function updateBeam(p: Pasture, dt: number, input: Input, events: PastureEvent[]) {
  const beam = p.beam
  const pressed = input.down && !beam.down
  beam.down = input.down
  // a press while the beam is busy waits for it: for as long as the button stays down, and a moment after a tap
  if (pressed && beam.state !== 'ready' && beam.state !== 'widening') {
    beam.queued = true
    beam.buffer = GAME.bufferSeconds
  } else beam.buffer = Math.max(0, beam.buffer - dt)
  if (!input.down && beam.buffer <= 0) beam.queued = false

  if (beam.state === 'ready') {
    if (!input.open) return
    if (pressed || (beam.queued && input.down)) {
      beam.state = 'widening'
      beam.time = 0
      beam.wide = 0
      beam.radius = p.tune.beamRadius
      beam.queued = false
      events.push({ type: 'hold' })
    } else if (beam.queued) drop(p, input, 0, events) // a tap made just before the beam was ready
    return
  }
  beam.time += dt
  if (beam.state === 'widening') {
    beam.wide = widthFor(beam.time)
    beam.radius = radiusFor(beam.wide, p.tune)
    beam.x = input.x
    beam.z = input.z
    if (!input.open) {
      // the round ended with the button down: nothing drops
      beam.state = 'ready'
      beam.time = 0
      beam.wide = 0
      beam.radius = p.tune.beamRadius
    } else if (!input.down) drop(p, input, beam.wide, events)
  } else if (beam.state === 'charging') {
    if (beam.time >= chargeFor(beam.wide)) {
      beam.state = 'active'
      beam.time = 0
      for (const cow of p.cows) cow.exposure = 0
      events.push({ type: 'active' })
    }
  } else if (beam.state === 'active') {
    // exposure: uninterrupted time with the cow's ground position inside the footprint
    const r2 = beam.radius ** 2
    const need = exposureFor(beam.wide, p.tune)
    const ready: { cow: Cow; index: number; d: number }[] = []
    for (let i = 0; i < p.cows.length; i++) {
      const cow = p.cows[i]
      if (!standing(cow)) continue
      const d = dist2(cow.x, cow.z, beam.x, beam.z)
      if (d <= r2) {
        cow.exposure += dt
        if (cow.exposure >= need) ready.push({ cow, index: i, d })
      } else cow.exposure = 0
    }
    // the middle of the beam first, up to what one drop can lift; after the deadline nothing new is locked
    if (ready.length && (!input.scoring || p.run.left > 0)) {
      ready.sort((a, b) => a.d - b.d)
      for (const { cow, index } of ready) {
        if (beam.took >= GAME.maxPerDrop) break
        beam.took++
        if (!beam.from.includes(cow.herd)) beam.from.push(cow.herd)
        cow.state = 'lifting'
        cow.lift = 0
        cow.exposure = 0
        cow.wait = (beam.took - 1) * GAME.liftStagger
        let points = 0
        const golden = cow.golden > 0
        if (input.scoring) {
          points = Math.floor(GAME.catchPoints * beam.took * p.run.multiplier)
          p.run.score += points
          p.run.cows++
          // same points as any cow; the gold is counted for the cargo bay
          if (golden && p.run.rare < GOLDEN.perRound) p.run.rare++
        }
        events.push({ type: 'lift', cow: index, nth: beam.took, golden, points })
      }
    }
    if (beam.time >= activeFor(beam.wide)) {
      if (beam.took === 0) {
        if (input.scoring) p.run.multiplier = 1
        events.push({ type: 'miss' })
      } else {
        let points = 0
        if (input.scoring) {
          points = Math.floor(haulPoints(beam.took) * p.run.multiplier)
          p.run.successes++
          p.run.best = Math.max(p.run.best, beam.took)
          p.run.multiplier = Math.min(GAME.comboCap, p.run.multiplier + GAME.comboStep)
        }
        spook(p, beam.from)
        events.push({ type: 'haul', cows: beam.took, points })
      }
      beam.state = 'cooldown'
      beam.time = 0
      for (const cow of p.cows) cow.exposure = 0
    }
  } else if (beam.state === 'cooldown' && beam.time >= cooldownFor(beam.wide, p.tune)) {
    beam.state = 'ready'
    beam.time = 0
    beam.wide = 0
    beam.radius = p.tune.beamRadius
  }
}

/** Brings golden cows on at their times and lets them fade. Returns the seconds the one on the field has left. */
function updateGolden(p: Pasture, dt: number, events: PastureEvent[]) {
  for (const cow of p.cows) {
    // one that is already in the beam stays golden all the way up
    if (cow.golden > 0 && cow.state !== 'lifting') cow.golden = Math.max(0, cow.golden - dt)
  }
  if (p.goldenShown < GOLDEN.appearAt.length && p.run.left <= GOLDEN.appearAt[p.goldenShown] && p.run.left > 5) {
    const pool: number[] = []
    for (let i = 0; i < p.cows.length; i++) {
      const cow = p.cows[i]
      if (cow.on && cow.golden <= 0 && (cow.state === 'graze' || cow.state === 'wander')) pool.push(i)
    }
    if (pool.length) {
      p.goldenShown++
      const index = pool[Math.floor(p.random() * pool.length)]
      p.cows[index].golden = GOLDEN.seconds
      events.push({ type: 'golden', cow: index })
    }
  }
}

/** Seconds the golden cow on the grass has left; 0 when there is none. */
export function goldenLeft(p: Pasture) {
  let left = 0
  for (const cow of p.cows) if (cow.golden > 0 && cow.state !== 'lifting' && cow.state !== 'gone') left = Math.max(left, cow.golden)
  return left
}

/** Start the clock on a scored round (after resetField). */
export function startRun(p: Pasture) {
  Object.assign(p.run, { score: 0, cows: 0, rare: 0, attempts: 0, successes: 0, multiplier: 1, best: 0, left: p.tune.roundSeconds })
  resetBeam(p)
}

export function resetBeam(p: Pasture) {
  const beam = p.beam
  beam.state = 'ready'
  beam.time = 0
  beam.wide = 0
  beam.radius = p.tune.beamRadius
  beam.took = 0
  beam.buffer = 0
  beam.queued = false
  beam.from = []
  beam.down = true // a button still down from before does not start a drop: it has to be pressed again
  for (const cow of p.cows) cow.exposure = 0
}

/** Time is up: a drop still on its way down is called off (cows already locked finish their lift) and what is golden is a cow again. */
export function endRun(p: Pasture) {
  p.run.left = 0
  const beam = p.beam
  if (beam.state === 'charging' || beam.state === 'active' || beam.state === 'widening') {
    beam.state = 'cooldown'
    beam.time = 0
    beam.queued = false
    for (const cow of p.cows) cow.exposure = 0
  }
  for (const cow of p.cows) if (cow.state !== 'lifting') cow.golden = 0
}

/** One frame. Returns what happened in it, for the client to show and sound. */
export function step(p: Pasture, dt: number, input: Input): PastureEvent[] {
  const events: PastureEvent[] = []
  if (input.scoring && p.run.left > 0) {
    p.run.left -= dt
    if (!p.stampede && p.run.left <= GAME.stampedeSeconds) {
      p.stampede = true
      const lead = p.herds[0]
      const next = away(p, lead.x, lead.z, 18)
      lead.tx = next.x
      lead.tz = next.z
      lead.speed = GAME.stampedeSpeed
      // every cow drops what it was doing and runs for the lead
      for (const cow of p.cows) if (cow.on && (cow.state === 'graze' || cow.state === 'wander')) head(p, cow)
      events.push({ type: 'stampede' })
    }
    updateGolden(p, dt, events)
  }
  updateBeam(p, dt, input, events)
  updateHerds(p, dt)
  for (const cow of p.cows) updateCow(p, cow, dt, input.px, input.pz)
  spread(p, dt)
  return events
}
