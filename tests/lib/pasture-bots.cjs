// Players for the cow game's rules (src/shared/pasture.ts): whole rounds, played by a few kinds
// of pilot, on a seeded field. tests/pasture.cjs asks them what the rules are worth.
const { sandbox } = require('./load.cjs')

/** A seeded random number generator, so a round can be played again exactly. */
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function rules() {
  const pure = sandbox()
  const modules = { './crew': 'src/shared/crew.ts', './gameConfig': 'src/shared/gameConfig.ts' }
  return { P: pure.load('src/shared/pasture.ts', modules), C: pure.load('src/shared/gameConfig.ts', modules), crew: pure.load('src/shared/crew.ts', modules), S: pure.load('src/shared/ship.ts', modules) }
}

const d2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2
const standing = (cow) => cow.on && cow.state !== 'gone' && cow.state !== 'lifting'

/**
 * The pilots. `think` is the seconds between the beam coming ready and the press (finding a
 * target and swinging round to it), `miss` how far off the mark they land (metres, one sigma).
 *   tap:   the narrow beam on the nearest cow, every time
 *   wide:  the wide beam on the thickest bunch of cows, every time
 *   smart: whichever width pays best for the time it takes: a tap for one cow, half the width
 *          for a pair standing close, all of it for a bunch
 */
const PILOTS = {
  novice: { plan: 'tap', think: 0.9, miss: 0.9 },
  tap: { plan: 'tap', think: 0.4, miss: 0.5 },
  wide: { plan: 'wide', think: 0.4, miss: 0.5 },
  smart: { plan: 'smart', think: 0.4, miss: 0.5 },
  perfect: { plan: 'smart', think: 0, miss: 0 }
}

/** Play one scored round. Returns the run, what each drop took, and the frames' findings. */
function play(R, seed, pilot, options = {}) {
  const { P, C } = R
  const GAME = C.GAME
  const random = seeded(seed)
  const noise = seeded(seed ^ 0x9e3779b9)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - noise())) * Math.cos(2 * Math.PI * noise())
  const p = options.tune ? P.createPasture(random, options.tune) : P.createPasture(random)
  const tune = p.tune
  P.resetField(p, 0, 0, GAME.cowCount)
  P.startRun(p)
  const dt = options.dt ?? 1 / 30
  const sure = (wide) => P.radiusFor(wide, tune) - GAME.fleeSpeed * GAME.beamDrag * Math.max(0, P.chargeFor(wide) + P.exposureFor(wide, tune) - GAME.startleDelay) - 0.15
  const drops = []
  const log = { outside: 0, crowded: 0, frames: 0, stampedeCows: 0, goldenSeen: 0, events: [] }
  let wait = pilot.think, aim = { x: 0, z: 0 }, hold = 0, last = { x: 0, z: 0 }, down = false
  const pick = () => {
    const cows = p.cows.filter(standing)
    if (!cows.length) return null
    let single = cows[0]
    for (const cow of cows) {
      // a golden cow is worth the trip; otherwise the nearest to where the beam last was
      const worth = (c) => d2(c.x, c.z, last.x, last.z) - (c.golden > 0 ? 1e6 : 0)
      if (worth(cow) < worth(single)) single = cow
    }
    if (pilot.plan === 'tap') return { x: single.x, z: single.z, hold: 0 }
    const spots = cows.map((c) => ({ x: c.x, z: c.z }))
    for (let i = 0; i < cows.length; i++) for (let j = i + 1; j < cows.length; j++) spots.push({ x: (cows[i].x + cows[j].x) / 2, z: (cows[i].z + cows[j].z) / 2 })
    // the thickest bunch a beam of this width is sure of, and what it pays for the time the drop takes
    const best = (wide) => {
      let bunch = { x: single.x, z: single.z, n: 1 }
      const reach = sure(wide) ** 2
      for (const spot of spots) {
        const n = cows.filter((c) => d2(c.x, c.z, spot.x, spot.z) <= reach).length
        if (n > bunch.n) bunch = { ...spot, n }
      }
      const held = wide > 0 ? GAME.tapSeconds + GAME.widenSeconds * wide + dt : 0
      const seconds = pilot.think + held + P.chargeFor(wide) + P.activeFor(wide) + P.cooldownFor(wide, tune)
      return { x: bunch.x, z: bunch.z, hold: held, rate: P.haulPoints(Math.min(bunch.n, GAME.maxPerDrop)) / seconds }
    }
    if (pilot.plan === 'wide') return best(1)
    const tap = { x: single.x, z: single.z, hold: 0, rate: P.haulPoints(1) / (pilot.think + P.chargeFor(0) + P.activeFor(0) + P.cooldownFor(0, tune)) }
    // a golden cow is taken while it is there, whatever else is on offer
    if (single.golden > 0) return tap
    return [tap, best(0.5), best(1)].sort((a, b) => b.rate - a.rate)[0]
  }
  for (let t = 0; p.run.left > 0; t += dt) {
    if (p.beam.state === 'ready' && !down) {
      wait -= dt
      if (wait <= 0) {
        const target = pick()
        if (target) {
          aim = { x: target.x + gauss() * pilot.miss, z: target.z + gauss() * pilot.miss }
          hold = target.hold
          down = true
        }
      }
    } else if (down) {
      hold -= dt
      if (hold <= 0) {
        down = false
        wait = pilot.think
        last = aim
      }
    }
    const events = P.step(p, dt, { x: aim.x, z: aim.z, px: 0, pz: 0, down, scoring: true, open: true })
    for (const event of events) {
      if (event.type === 'haul') drops.push({ cows: event.cows, points: event.points, wide: p.beam.wide, stampede: p.stampede })
      if (event.type === 'miss') drops.push({ cows: 0, points: 0, wide: p.beam.wide, stampede: p.stampede })
      if (event.type === 'lift' && p.stampede) log.stampedeCows++
      if (event.type === 'golden') log.goldenSeen++
      if (options.events) log.events.push({ t, ...event })
    }
    log.frames++
    const up = p.cows.filter(standing)
    for (const cow of up) if (!P.inField(cow.x, cow.z, 0.99)) log.outside++
    if (options.watch) options.watch(p, t)
  }
  P.endRun(p)
  // cows already locked finish their lift after the clock stops
  for (let i = 0; i < 60; i++) P.step(p, dt, { x: aim.x, z: aim.z, px: 0, pz: 0, down: false, scoring: true, open: false })
  return { run: p.run, drops, log, p }
}

/** Averages over several fields for one kind of pilot. */
function season(R, pilot, seeds, options = {}) {
  const rounds = seeds.map((seed) => play(R, seed, pilot, options))
  const mean = (f) => rounds.reduce((sum, r) => sum + f(r), 0) / rounds.length
  const drops = rounds.flatMap((r) => r.drops)
  const wide = drops.filter((d) => d.wide > 0.5), narrow = drops.filter((d) => d.wide <= 0.5)
  const per = (list) => (list.length ? list.reduce((sum, d) => sum + d.cows, 0) / list.length : 0)
  return {
    cows: mean((r) => r.run.cows),
    score: mean((r) => r.run.score),
    drops: mean((r) => r.run.attempts),
    hit: drops.filter((d) => d.cows > 0).length / Math.max(1, drops.length),
    perWide: per(wide.filter((d) => !d.stampede)),
    perNarrow: per(narrow.filter((d) => !d.stampede)),
    perStampede: per(drops.filter((d) => d.stampede)),
    stampedeCows: mean((r) => r.log.stampedeCows),
    most: Math.max(0, ...drops.map((d) => d.cows)),
    maxCows: Math.max(...rounds.map((r) => r.run.cows)),
    maxScore: Math.max(...rounds.map((r) => r.run.score)),
    rounds
  }
}

module.exports = { seeded, rules, play, season, PILOTS, standing }
