// The cow game (ruleset 2): the rules in src/shared/pasture.ts, played here without the engine.
//
// The beam takes every cow that stays in it, the ring widens while the button is held, and the cows
// keep in herds. This checks the rules one at a time on fields set up by hand, then has pilots of
// different skill play whole seeded rounds (tests/lib/pasture-bots.cjs) to see that the wide beam is
// worth learning, that a beginner still catches cows, that no round the rules can produce is refused
// by the server and that impossible ones are, and that the client steps these rules and nothing else.
// What it cannot check is how the round feels in the saucer: that takes someone flying it.
const assert = require('node:assert/strict'), fs = require('fs')
const { rules, play, season, seeded, PILOTS, standing } = require('./lib/pasture-bots.cjs')
const { scene, labels } = require('./lib/gazette-scene.cjs')

const R = rules()
const { P, C, crew } = R
const { GAME, RULESET, MAX_ACTIVATIONS, MAX_COWS, MAX_SCORE, maxScoreFor, plausibleRound } = C
const DT = 1 / 30

/** A field with nothing on it but the cows put there by hand, all of one herd that stays where it is. */
function bare(spots, { scoring = true, left = 100 } = {}) {
  const p = P.createPasture(seeded(11))
  P.resetField(p, -20, -20, 0)
  P.startRun(p)
  p.run.left = left
  for (const herd of p.herds) Object.assign(herd, { x: 0, z: 0, tx: 0, tz: 0, timer: 999 })
  spots.forEach(([x, z], i) => Object.assign(p.cows[i], { on: true, state: 'graze', x, z, timer: 999, herd: 0, exposure: 0, lift: 0, wait: 0, delay: 0, golden: 0 }))
  const input = { x: 0, z: 0, px: -20, pz: -20, down: false, scoring, open: true }
  const events = []
  const run = (seconds, down = false) => {
    input.down = down
    for (let t = 0; t < seconds - 1e-9; t += DT) events.push(...P.step(p, DT, input))
  }
  // the button has to be seen up before a press counts
  run(DT)
  events.length = 0
  return { p, input, events, run, of: (type) => events.filter((e) => e.type === type) }
}
const tap = (f) => { f.run(DT, true); f.run(DT) }
const FULL = GAME.tapSeconds + GAME.widenSeconds + 0.1

// ---- the numbers ------------------------------------------------------------------------------
assert.equal(RULESET, 2, 'new rules, new ruleset: the weekly board starts again')
assert.equal(GAME.cowCount % GAME.herds, 0, 'the herds are the same size')
assert.equal(P.widthFor(GAME.tapSeconds), 0, 'a tap is the narrow beam')
assert.equal(P.widthFor(GAME.tapSeconds + GAME.widenSeconds), 1)
assert.equal(P.widthFor(99), 1, 'and the ring stops growing at its full width')
assert.equal(P.radiusFor(0), GAME.beamRadius)
assert.equal(P.radiusFor(1), GAME.beamRadiusWide)
assert.ok(GAME.beamRadiusWide >= GAME.beamRadius * 2, 'held, the beam is at least twice as wide')
for (const cost of ['chargeFor', 'activeFor', 'exposureFor', 'cooldownFor']) assert.ok(P[cost](1) > P[cost](0.5) && P[cost](0.5) > P[cost](0), `the wider the beam, the more it costs (${cost})`)
assert.equal([1, 2, 3, 4, 8].map(P.haulPoints).join(), '100,300,600,1000,3600', 'the nth cow of a drop is worth n times a cow')
assert.equal([1, 2, 3, 4, 5, 8].map(P.haulName).join(), ',DOUBLE,TRIPLE,QUAD,FULL HERD,FULL HERD')
console.log('PASS: a tap is the narrow beam, a hold up to twice as wide and dearer in every way; the nth cow of a drop pays n times')

// ---- one drop at a time -----------------------------------------------------------------------
{
  // a tap on one cow
  const f = bare([[0, 0], [9, 0]])
  tap(f)
  assert.equal(f.of('drop').length, 1)
  assert.equal(f.of('drop')[0].wide, 0)
  assert.equal(f.p.beam.radius, GAME.beamRadius)
  f.run(3)
  assert.equal(f.of('lift').length, 1, 'the cow under the beam goes up, the one across the field does not')
  assert.equal(JSON.stringify(f.of('haul')), JSON.stringify([{ type: 'haul', cows: 1, points: 100 }]))
  assert.equal(JSON.stringify([f.p.run.score, f.p.run.cows, f.p.run.attempts, f.p.run.successes, f.p.run.multiplier, f.p.run.best]), '[100,1,1,1,1.25,1]')
  assert.equal(f.p.cows[1].state, 'graze', 'a cow well outside the ring is not even startled')
}
{
  // held: three at once, each worth more than the last
  const f = bare([[0, 0], [2.4, 0], [-1.2, 2.2], [9, 9]])
  f.run(FULL, true)
  assert.equal(f.of('hold').length, 1)
  assert.equal(f.p.beam.state, 'widening')
  assert.equal(f.p.beam.radius, GAME.beamRadiusWide, 'the ring has grown to its full width')
  assert.equal(f.of('drop').length, 0, 'and nothing drops until the button is let go')
  f.run(4)
  assert.equal(f.of('drop')[0].wide, 1)
  assert.equal(f.of('lift').map((e) => `${e.nth}:${e.points}`).join(), '1:100,2:200,3:300', 'three cows in one drop: 100, 200, 300')
  assert.equal(f.of('lift')[0].cow, 0, 'the middle of the beam goes first')
  assert.equal(JSON.stringify(f.of('haul')), JSON.stringify([{ type: 'haul', cows: 3, points: 600 }]))
  assert.equal(JSON.stringify([f.p.run.score, f.p.run.cows, f.p.run.attempts, f.p.run.best]), '[600,3,1,3]', 'one drop, three cows')
  assert.equal(f.p.run.multiplier, 1 + GAME.comboStep, 'the combo counts drops, not cows')
  // the next drop is worth more, and a miss loses it
  f.run(3)
  Object.assign(f.p.cows[3], { x: 0, z: 0, state: 'graze', timer: 999 })
  f.events.length = 0
  tap(f); f.run(3)
  assert.equal(f.of('lift')[0].points, 125, 'the combo carries to the next drop')
  for (const cow of f.p.cows) cow.on = false
  f.events.length = 0
  tap(f); f.run(3)
  assert.equal(f.of('miss').length, 1)
  assert.equal(f.p.run.multiplier, 1, 'an empty drop loses the combo')
  assert.equal(f.p.run.attempts, 3)
  assert.equal(f.p.run.successes, 2)
}
{
  // the wide beam grips looser: a cow the same distance in from the edge gets out of it, and not out of the narrow one
  const edge = bare([[GAME.beamRadiusWide - 0.8, 0]])
  edge.run(FULL, true); edge.run(4)
  assert.equal(edge.of('lift').length, 0, 'a cow 0.8 m inside the wide beam walks out before it is locked')
  assert.equal(edge.of('miss').length, 1)
  const near = bare([[GAME.beamRadius - 0.8, 0]])
  tap(near); near.run(3)
  assert.equal(near.of('lift').length, 1, 'a cow 0.8 m inside the narrow beam does not')
}
{
  // no drop lifts more than the beam can carry
  const ring = []
  for (let i = 0; i < 12; i++) ring.push([Math.sin(i * 2.4) * (0.4 + i * 0.16), Math.cos(i * 2.4) * (0.4 + i * 0.16)])
  const f = bare(ring)
  f.run(FULL, true); f.run(5)
  assert.equal(f.of('lift').length, GAME.maxPerDrop, `twelve cows under the beam, ${GAME.maxPerDrop} go up`)
  assert.equal(f.of('haul')[0].points, P.haulPoints(GAME.maxPerDrop))
  assert.equal(f.p.run.best, GAME.maxPerDrop)
  const waits = f.p.cows.filter((c) => c.on).map((c) => c.wait)
  assert.ok(f.of('lift').every((e, i) => e.nth === i + 1), 'counted off in order')
  assert.ok(waits.length === 12)
}
{
  // a press made while the beam is busy
  const f = bare([[0, 0]])
  tap(f); f.run(GAME.chargeSeconds + GAME.activeSeconds + 0.1)
  assert.equal(f.p.beam.state, 'cooldown')
  f.events.length = 0
  tap(f) // far too early
  f.run(GAME.cooldownSeconds + 0.5)
  assert.equal(f.of('drop').length, 0, 'a tap long before the beam is ready is forgotten')
  // a tap just before it is ready is kept
  tap(f); f.run(GAME.chargeSeconds + GAME.activeSeconds + 0.1)
  f.events.length = 0
  f.run(GAME.cooldownSeconds - GAME.bufferSeconds + 0.1)
  assert.equal(f.p.beam.state, 'cooldown')
  tap(f); f.run(0.4)
  assert.equal(f.of('drop').length, 1, 'a tap in the last moment of the cooldown drops as soon as it can')
  assert.equal(f.of('drop')[0].wide, 0)
  // and a button held through the cooldown starts widening the moment the beam is back
  f.run(GAME.chargeSeconds + GAME.activeSeconds)
  f.events.length = 0
  f.run(GAME.cooldownSeconds + 0.3, true)
  assert.equal(f.of('hold').length, 1, 'held through the cooldown, the ring starts to grow when the beam is ready')
  assert.equal(f.p.beam.state, 'widening')
}
{
  // a button already down when the round starts is not a press
  const f = bare([[0, 0]])
  f.input.down = true
  P.resetBeam(f.p)
  f.run(1, true)
  assert.equal(f.events.length, 0, 'a button held from before the round does nothing until it is pressed again')
  f.run(DT); tap(f)
  assert.equal(f.of('drop').length, 1)
}
{
  // time runs out with a drop on its way down
  const f = bare([[0, 0]])
  tap(f); f.run(GAME.chargeSeconds + 0.2)
  assert.equal(f.p.beam.state, 'active')
  P.endRun(f.p)
  f.input.open = false
  f.run(3)
  assert.equal(f.of('lift').length, 0, 'nothing is locked after the clock stops')
  assert.equal(f.p.run.score, 0)
  f.events.length = 0
  tap(f); f.run(1)
  assert.equal(f.of('drop').length, 0, 'and no new drop starts')
}
{
  // the practice: the same beam, nothing scored
  const p = P.createPasture(seeded(3))
  P.practiceField(p, 5, -4)
  const on = p.cows.filter((c) => c.on)
  assert.equal(on.length, 1, 'practice is one cow')
  const far = Math.hypot(on[0].x - 5, on[0].z + 4)
  assert.ok(far > 4 && far < 10 && P.inField(on[0].x, on[0].z), `a short flight away (${far.toFixed(1)} m)`)
  const input = { x: on[0].x, z: on[0].z, px: 5, pz: -4, down: false, scoring: false, open: true }
  const events = []
  P.step(p, DT, input)
  input.down = true; events.push(...P.step(p, DT, input)); input.down = false
  for (let t = 0; t < 3; t += DT) events.push(...P.step(p, DT, input))
  assert.equal(events.filter((e) => e.type === 'lift').length, 1, 'the practice cow lifts')
  assert.equal(JSON.stringify([p.run.score, p.run.cows, p.run.attempts]), '[0,0,0]', 'and nothing is scored')
}
console.log('PASS: a tap takes one cow, a held beam takes every cow that stays in it (never more than it can carry), the combo counts drops, presses are buffered and nothing is locked after time')

// ---- whole rounds -----------------------------------------------------------------------------
const SEEDS = [1, 2, 3, 4, 5, 6]
const again = [play(R, 42, PILOTS.smart), play(R, 42, PILOTS.smart)].map((r) => JSON.stringify(r.run))
assert.equal(again[0], again[1], 'the same field and the same pilot play the same round')
const table = {}
for (const name of Object.keys(PILOTS)) table[name] = season(R, PILOTS[name], SEEDS)
const rounds = Object.values(table).flatMap((s) => s.rounds)
for (const name of Object.keys(table)) {
  const s = table[name]
  console.log(`       ${name.padEnd(8)} ${s.cows.toFixed(1).padStart(6)} cows ${Math.round(s.score).toString().padStart(6)} points ${s.drops.toFixed(0).padStart(4)} drops  ${(s.hit * 100).toFixed(0)}% hit  most in one drop ${s.most}`)
}
for (const round of rounds) {
  const { run, log, drops } = round
  assert.equal(log.outside, 0, 'no cow ever stands outside the fence')
  assert.ok(drops.every((d) => d.cows <= GAME.maxPerDrop), 'no drop lifts more than the beam can carry')
  assert.equal(drops.reduce((sum, d) => sum + d.cows, 0), run.cows, 'every cow counted went up in a drop')
  assert.equal(drops.reduce((sum, d) => sum + d.points, 0), run.score, 'and the score is the sum of the drops')
  assert.equal(run.best, Math.max(0, ...drops.map((d) => d.cows)))
  assert.ok(run.rare <= crew.GOLDEN.perRound && log.goldenSeen <= crew.GOLDEN.perRound, 'a round has its two golden cows and no more')
  assert.ok(run.attempts <= MAX_ACTIVATIONS, `${run.attempts} drops fit in a round`)
  assert.ok(run.cows <= MAX_COWS && run.score <= MAX_SCORE, 'inside what the server allows')
  assert.ok(plausibleRound(run.score, run.cows, run.attempts), `the server takes the round (${run.score} points, ${run.cows} cows, ${run.attempts} drops)`)
  assert.ok(run.multiplier <= GAME.comboCap)
}
assert.ok(table.novice.cows >= 25, `a beginner who only taps, slowly and badly, still fills the hold (${table.novice.cows.toFixed(1)} cows)`)
assert.ok(table.tap.perNarrow >= 0.95 && table.tap.perNarrow < 1.5, `a tap is about a cow (${table.tap.perNarrow.toFixed(2)})`)
assert.ok(table.wide.perWide >= 2.2, `the wide beam takes several (${table.wide.perWide.toFixed(2)} a drop)`)
assert.ok(table.wide.most >= 5, `and now and then most of a herd (${table.wide.most})`)
assert.ok(table.wide.cows > table.tap.cows * 1.15, 'holding catches more cows than tapping')
assert.ok(table.wide.score > table.tap.score * 1.8, 'and scores far more: multi-cow drops are where the points are')
assert.ok(table.smart.score > table.tap.score * 1.8 && table.smart.cows > table.tap.cows * 1.15, 'so does choosing the width for what is under the ring')
assert.ok(table.perfect.score > table.smart.score && table.perfect.cows > table.smart.cows, 'and aim and speed still count: the same plan flown perfectly does better')
assert.ok(table.perfect.maxCows < MAX_COWS * 0.75, `the best the rules allow leaves the server's ceiling well clear (${table.perfect.maxCows} of ${MAX_COWS})`)
assert.ok(table.smart.rounds.some((r) => r.run.rare > 0), 'a pilot who goes for the golden cow gets it')
console.log(`PASS: ${rounds.length} whole rounds: cows stay in the field, the wide beam takes ${table.wide.perWide.toFixed(1)} cows a drop and outscores tapping ${(table.wide.score / table.tap.score).toFixed(1)} to 1, a beginner still catches ${Math.round(table.novice.cows)}`)

// ---- the stampede -----------------------------------------------------------------------------
{
  let spreadBefore = 0, spreadDuring = 0, before = 0, during = 0
  const width = (p) => {
    const cows = p.cows.filter(standing)
    const cx = cows.reduce((s, c) => s + c.x, 0) / cows.length, cz = cows.reduce((s, c) => s + c.z, 0) / cows.length
    return cows.reduce((s, c) => s + Math.hypot(c.x - cx, c.z - cz), 0) / cows.length
  }
  // nobody at the beam: just the cows
  const idle = { plan: 'tap', think: 1e9, miss: 0 }
  const round = play(R, 9, idle, {
    events: true,
    watch: (p, t) => {
      if (p.cows.filter(standing).length < 8) return
      if (!p.stampede) { spreadBefore += width(p); before++ } else if (p.run.left < GAME.stampedeSeconds - 6) { spreadDuring += width(p); during++ }
    }
  })
  const calls = round.log.events.filter((e) => e.type === 'stampede')
  assert.equal(calls.length, 1, 'the stampede is called once')
  assert.ok(Math.abs(calls[0].t - (GAME.roundSeconds - GAME.stampedeSeconds)) < 0.1, `with ${GAME.stampedeSeconds} seconds left`)
  assert.ok(during > 0 && spreadDuring / during < (spreadBefore / before) * 0.5, `every herd runs as one (cows ${(spreadBefore / before).toFixed(1)} m apart before, ${(spreadDuring / during).toFixed(1)} m in it)`)
  assert.equal(round.log.outside, 0)
  assert.ok(table.wide.perStampede > table.wide.perWide, `and the wide beam is at its best in it (${table.wide.perStampede.toFixed(2)} a drop against ${table.wide.perWide.toFixed(2)})`)
  console.log(`PASS: the stampede starts once, with ${GAME.stampedeSeconds} s left, and packs the herds into one (${(spreadDuring / during).toFixed(1)} m across from ${(spreadBefore / before).toFixed(1)})`)
}

// ---- what the server will and will not take ---------------------------------------------------
assert.equal(maxScoreFor(8), P.haulPoints(8) * GAME.comboCap, 'the ceiling is every cow in a full drop at the full combo')
assert.ok(plausibleRound(0, 0, 0) && plausibleRound(0, 0, 12), 'a round of nothing is a round')
assert.ok(plausibleRound(100, 1, 1) && plausibleRound(P.haulPoints(8) * 2, 8, 1))
for (const [score, cows, attempts, why] of [
  [P.haulPoints(8) * 2 + 1, 8, 1, 'more points than the cows could be worth'],
  [700, 8, 1, 'fewer points than the cows are worth'],
  [900, 9, 1, 'more cows than one drop lifts'],
  [100, 1, 0, 'cows without a drop'],
  [100, 1, MAX_ACTIVATIONS + 1, 'more drops than fit in a round'],
  [(MAX_COWS + 1) * 100, MAX_COWS + 1, 80, 'more cows than a round can hold'],
  [150.5, 1, 1, 'half a point'],
  [-100, 1, 1, 'a negative score'],
  [NaN, 1, 1, 'not a number']
]) assert.ok(!plausibleRound(score, cows, attempts), `refused: ${why}`)
const server = fs.readFileSync('src/server/leaderboardServer.ts', 'utf8')
assert.ok(/plausibleRound\(score, cows, attempts, tune\)/.test(server) && /RULESET/.test(server), 'the server checks each round with the same rule and the ruleset')
assert.ok(/const tune = tuneFor\(await shipOf\(address\)\)/.test(server), 'against the ship that wallet has paid for (tests/ship.cjs)')
console.log('PASS: the server takes every round the rules can produce and refuses impossible ones')

// ---- the client plays these rules -------------------------------------------------------------
const game = fs.readFileSync('src/client/game.ts', 'utf8').replace(/\r/g, '')
const visuals = fs.readFileSync('src/client/pastureVisuals.ts', 'utf8')
assert.ok(/from '\.\.\/shared\/pasture'/.test(game) && (game.match(/events = step\(field, dt, input\)/g) || []).length >= 3, 'the client steps the shared rules in practice, countdown and the round')
assert.ok(/down: inputSystem\.isPressed\(InputAction\.IA_POINTER\) \|\| inputSystem\.isPressed\(InputAction\.IA_PRIMARY\)/.test(game), 'and gives them the button as held, so the ring can grow')
assert.ok(!/function (updateCow|activateBeam|updateBeam|placeCow)\b/.test(game), 'with no second copy of the rules in the client')
assert.ok(!/TextShape|Billboard/.test(visuals), 'nothing is written in the air over the pasture')
const arena = game.slice(game.indexOf('// Cows: where the rules say they are'), game.indexOf('// Round flow'))
assert.ok(arena.length > 500 && !/TextShape|Billboard/.test(arena), 'not over the cows or the beam either: the golden cow is a ring and a light')
for (const [name, file] of [['beamWiden', 'sounds/pasture/widen.mp3'], ['stampede', 'sounds/pasture/stampede.mp3']]) {
  assert.ok(new RegExp(`${name}: '${file}'`).test(fs.readFileSync('src/client/sfx.ts', 'utf8')) && new RegExp(`SFX\\.${name}\\b`).test(game), `${name} is played`)
  assert.ok(fs.statSync(file).size < 64 * 1024, `${file} ships and is small`)
}
// the announcer says a drop of two or more by the name the HUD gives it, and says nothing for one cow
{
  const sfxSource = fs.readFileSync('src/client/sfx.ts', 'utf8').replace(/\r/g, '')
  const table = sfxSource.slice(sfxSource.indexOf('  announcer: {'), sfxSource.indexOf('  catch:'))
  const voiced = {}
  for (const m of table.matchAll(/^\s+'?([A-Z ]+)'?: '(sounds\/announcer\/[a-z-]+\.mp3)'/gm)) voiced[m[1]] = m[2]
  const names = [...new Set([2, 3, 4, 5, 6, 7, 8].map(P.haulName))]
  assert.equal(names.join(), 'DOUBLE,TRIPLE,QUAD,FULL HERD')
  assert.equal(Object.keys(voiced).join(), names.join(), 'a recording for each name a drop can have, and no others')
  assert.equal(P.haulName(1), '', 'one cow has no name, so it is not called')
  for (const name of names) {
    const size = fs.statSync(voiced[name]).size
    assert.ok(size > 4 * 1024 && size < 40 * 1024, `${voiced[name]} ships and is small (${size})`)
  }
  assert.match(sfxSource, /export function announce\(name: string, volume = [\d.]+\) \{\s*const src = \(SFX\.announcer as Record<string, string>\)\[name\]\s*if \(!src\) return/, 'a name without a recording is not called')
  assert.match(sfxSource, /AudioSource\.createOrReplace\(announcer, \{[^}]*global: true \}\)/, 'one voice, so calls never overlap')
  assert.match(game, /if \(scoring\) announce\(haulName\(cows\)\)/, 'called as the drop is named on the HUD, in a round only')
  const told = JSON.parse(fs.readFileSync('tools/announcer-audio.json', 'utf8')).filter((line) => line.name.startsWith('a-'))
  assert.equal(told.map((line) => line.text.replace(/^\[[^\]]*\]\s*/, '').replace(/!$/, '')).join(), names.join(), 'and what was recorded is those words')
}

// ---- and says what happened on the HUD --------------------------------------------------------
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(1, 0); s.arrive(); s.tick(12)
  const hud = s.ui.hud
  Object.assign(hud, { mode: 'playing', score: 2400, cows: 9, combo: 1.5, secondsLeft: 60, beam: 'ready', beamBar: 0 })
  const said = () => labels(s.everything())
  assert.ok(!said().some((l) => /TRIPLE|STAMPEDE|COMBO LOST/.test(l)), 'nothing is called out when nothing has happened')
  Object.assign(hud.callout, { title: 'TRIPLE', points: 900, gold: false, lost: false, left: 1.5 })
  assert.ok(said().includes('TRIPLE') && said().includes('+900'), 'a multi-cow drop is named, with what it paid')
  Object.assign(hud.callout, { title: '', points: 150, left: 1 })
  assert.ok(said().includes('+150') && !said().includes('TRIPLE'), 'one cow is just its points')
  Object.assign(hud.callout, { title: 'COMBO LOST', points: 0, lost: true, left: 1 })
  assert.ok(said().includes('COMBO LOST'))
  hud.callout.left = 0
  assert.ok(!said().includes('COMBO LOST'), 'and it goes when its time is up')
  hud.stampede = 18.2
  assert.ok(said().some((l) => /^STAMPEDE .* 19s$/.test(l)), 'the stampede is on the HUD with its seconds')
  Object.assign(hud, { beam: 'widening', beamBar: 0.4 })
  assert.ok(said().includes('WIDENING...'))
  hud.beamBar = 1
  assert.ok(said().includes('LET GO TO DROP'), 'at full width the beam says to let go')
  Object.assign(hud, { mode: 'countdown', countdown: '3', stampede: 0, beam: 'ready' })
  assert.ok(said().includes('Tap for one cow. Hold to widen the beam for a herd.'), 'the countdown says how the beam works')
  Object.assign(hud, { mode: 'results', countdown: '', results: { score: 5200, cows: 31, golden: 1, attempts: 20, successes: 16, bestDrop: 5, best: 5200, isBest: true, saved: '' } })
  const at = said().indexOf('BEST DROP')
  assert.ok(at >= 0 && said().includes('5'), 'the results give the best drop')
}
console.log('PASS: the client steps the shared rules with a held button, writes nothing in the air over the pasture, and the HUD names multi-cow drops, the stampede and the widening beam, and the announcer calls DOUBLE, TRIPLE, QUAD and FULL HERD')
