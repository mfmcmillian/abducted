// The crew in the suits, on the deck (src/shared/crewCast.ts, src/client/crewCast.ts): what they say for
// each chapter of the player's story, where they walk, and the client's side of it run against stubs
// (walking a leg at a time, stopping for a player, saying a line, being dressed by the server).
//
// What it cannot show: whether the client draws the suits on an NPC, and whether it walks as it moves.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')

const Vector3 = { create: (x, y, z) => ({ x, y, z }), Up: () => ({ x: 0, y: 1, z: 0 }), clone: (v) => ({ ...v }) }
const cast = sandbox().load('src/shared/crewCast.ts')
const layout = sandbox().load('src/layout.ts', { '@dcl/sdk/math': { Vector3 } })
const { CHAPTERS } = sandbox().load('src/shared/story.ts')
const script = JSON.parse(fs.readFileSync('tools/radio-script.json', 'utf8'))
const plain = (v) => JSON.parse(JSON.stringify(v))

// ---- what they say -------------------------------------------------------------------------------------
{
  assert.deepEqual(plain(cast.CAST.map((m) => m.id)), ['blue', 'green', 'red'])
  assert.deepEqual(plain(cast.CAST.map((m) => m.suit)), [0, 1, 2], 'each in their own suit, in the order the server names them')
  let lines = 0
  for (const m of cast.CAST) {
    assert.equal(m.lines.length, CHAPTERS.length + 1, `${m.id} has a line for every point of the story, before the first chapter to after the last`)
    for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
      const line = cast.lineFor(m.id, chapter)
      // the guide reads the card to a player who has not fired a cow: HOW TO PLAY, not a line
      if (m.id === 'green' && chapter === 0) { assert.equal(line, ''); continue }
      const what = `${m.id}, ${chapter} chapters filed`
      assert.ok(line.length >= 40 && line.length <= 150, `${what}: ${line.length} characters`)
      assert.ok(!/[\u2014\u2013]/.test(line), `${what}: no dashes`)
      // nobody is named and nobody says what the last tape says
      assert.ok(!/Dale|Tammy|Pruitt/.test(line), `${what}: names nobody`)
      assert.ok(!/\b(costumes?|actors?|pretend\w*|con|scam|no aliens|not aliens?|we are (people|human)|i am (a )?(human|person))\b/i.test(line), `${what}: does not say it ("${line}")`)
      // three lines at most where the toasts are drawn, on a desk screen (680 px at 22) and on a phone on its side (619 px at 18)
      for (const [wide, size] of [[680 - 48, 22], [667 - 48 - 48, 18]]) assert.ok(Math.ceil(line.length / (wide / (size * 0.55))) <= 3, `${what}: fits three lines at ${size} px`)
      const seconds = cast.readSeconds(line)
      assert.ok(seconds >= 4 && seconds <= 11 && seconds >= line.length / 20, `${what}: up for ${seconds.toFixed(1)} s, time to read it`)
      lines++
    }
    assert.ok(m.label === m.label.toUpperCase() && m.label.length <= 16 && !/Dale|Tammy/i.test(m.label))
  }
  assert.equal(cast.lineFor('blue', -3), cast.lineFor('blue', 0))
  assert.equal(cast.lineFor('blue', 99), cast.lineFor('blue', CHAPTERS.length))
  assert.equal(cast.lineFor('red', NaN), cast.lineFor('red', 0))

  // the slips are the tapes' own: each of these is in a crew line and on a tape (tools/radio-script.json)
  const tape = (id) => script.episodes.find((e) => e.id === id).lines.map((l) => l[1]).join(' ')
  const TIES = [
    ['blue', 1, 'thirty-one', 'ep2'], ['blue', 2, 'torn ear', 'ep3'], ['blue', 3, 'sneeze', 'ep4'], ['blue', 4, 'tape measure', 'ep5'], ['blue', 4, 'feed store', 'ep5'],
    ['blue', 5, 'collar', 'ep5'], ['blue', 6, 'card', 'ep6'], ['blue', 6, 'fence', 'ep6'],
    ['green', 3, 'Fifty kudos', 'ep4'], ['green', 4, 'tractor', 'ep6'], ['green', 5, 'twice', 'ep5'], ['green', 6, 'That is not a cow', 'ep6'],
    ['red', 0, 'bend in', 'ep2'], ['red', 1, 'Excuse me', 'ep4'], ['red', 2, 'zipper', 'ep4'], ['red', 3, 'oven mitts', 'ep4'], ['red', 4, 'Oh, shoot', 'ep4']
  ]
  for (const [id, chapter, words, ep] of TIES) {
    assert.ok(cast.lineFor(id, chapter).toLowerCase().includes(words.toLowerCase()), `${id} at ${chapter} says "${words}"`)
    assert.ok(tape(ep).toLowerCase().includes(words.toLowerCase()), `and ${ep} has "${words}" on it`)
  }
  // and what the lines say about the game is so
  assert.ok(cast.lineFor('blue', 4).includes(`${sandbox().load('src/shared/story.ts').PART_PRICE} kudos`), 'a part costs what a part costs')
  assert.ok(cast.lineFor('green', 5).includes('Three hundred kudos') && cast.lineFor('red', 5).includes('Three hundred kudos') && CHAPTERS[5].need === 300, 'the last chapter asks for 300')
  console.log(`PASS: ${lines} lines, one for each of the crew at each point of the story: short enough to read, nobody named, nothing given away, ${TIES.length} of their slips on the tapes too`)
}

// ---- where they walk -----------------------------------------------------------------------------------
{
  const C = layout.CENTER
  const rel = (v) => ({ x: v.x - C.x, z: v.z - C.z })
  const bench = /const SPOT = Vector3\.create\(SPAWN\.x - (\d+), 0, SPAWN\.z \+ (\d+)\)/.exec(fs.readFileSync('src/client/radio.ts', 'utf8'))
  assert.ok(bench, 'the tape bench is where src/client/radio.ts puts it')
  /** What stands on the deck, and how far a walker keeps from the middle of it. */
  const KEEP = [
    ['the arrival pad', { x: layout.SPAWN.x - C.x, z: layout.SPAWN.z - C.z }, 3.2 + 2],
    ['the guide', rel(layout.GREETER), 3],
    ['the tape bench', { x: layout.SPAWN.x - C.x - Number(bench[1]), z: layout.SPAWN.z - C.z + Number(bench[2]) }, 3.5],
    ['the pod', rel(layout.LAUNCH_PAD), 5.5],
    ['where the pod sets a pilot down', rel(layout.LANDING), 3],
    ['the cargo bay', rel(layout.CARGO_BAY), layout.CARGO_BAY_RADIUS + 2.5],
    ['the launcher', rel(layout.LAUNCHER), 4.5]
  ]
  // the walk barrier is 4 m inside the glass (src/client/plaza.ts createBarrier)
  const RING = layout.DOME_RADIUS - 4 - 2
  const toSegment = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k)
  }
  const walkers = cast.CAST.filter((m) => m.beat.length)
  assert.deepEqual(plain(walkers.map((m) => m.id)), ['blue', 'red'], 'two walk; the guide keeps his post')
  let legs = 0
  for (const m of walkers) {
    assert.ok(m.beat.length >= 3, `${m.id} walks a round, not back and forth`)
    for (let i = 0; i < m.beat.length; i++) {
      const a = m.beat[i], b = m.beat[(i + 1) % m.beat.length]
      assert.ok(Math.hypot(a.x, a.z) <= RING, `${m.id} stop ${i} is inside the walk barrier`)
      assert.ok(a.wait >= 4 && a.wait <= 12, `${m.id} stop ${i}: a pause, not a post`)
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 6, `${m.id} leg ${i} is a walk`)
      for (const [name, at, keep] of KEEP) assert.ok(toSegment(at, a, b) >= keep, `${m.id} leg ${i} passes ${toSegment(at, a, b).toFixed(1)} m from ${name}, and should keep ${keep}`)
      legs++
    }
    // the round, sampled: it is one unbroken walk at a stroll, it stands still at its stops, and it comes back to where it began
    const round = cast.beatSeconds(m.beat, cast.WALK_SPEED)
    assert.ok(round > 30 && round < 120, `${m.id}'s round takes ${round.toFixed(0)} s`)
    let before = cast.beatPose(m.beat, cast.WALK_SPEED, 0), stood = 0
    assert.deepEqual([before.x, before.z, before.walking], [m.beat[0].x, m.beat[0].z, false])
    for (let t = 0.1; t <= round * 2 + 0.05; t += 0.1) {
      const now = cast.beatPose(m.beat, cast.WALK_SPEED, t)
      const moved = Math.hypot(now.x - before.x, now.z - before.z)
      assert.ok(moved <= cast.WALK_SPEED * 0.1 + 1e-6, `${m.id} at ${t.toFixed(1)} s moved ${moved.toFixed(3)} m in a tenth of a second`)
      if (!now.walking) { stood += 0.1; assert.ok(m.beat.some((s) => s.x === now.x && s.z === now.z), `${m.id} stands only at its stops`) }
      else assert.ok(Math.abs(Math.hypot(now.toX - now.x, now.toZ - now.z) - now.left * cast.WALK_SPEED) < 1e-6, `${m.id}: what is left of a leg is the walk to its end`)
      before = now
    }
    assert.ok(Math.abs(stood - 2 * m.beat.reduce((n, s) => n + s.wait, 0)) < 1, `${m.id} waits as long as its stops say`)
    const again = cast.beatPose(m.beat, cast.WALK_SPEED, round * 3)
    assert.ok(Math.hypot(again.x - m.beat[0].x, again.z - m.beat[0].z) < 1e-6, 'and the round closes')
  }
  // each keeps to their own side of the deck
  assert.ok(cast.castOf('blue').beat.every((s) => s.x < -5) && cast.castOf('red').beat.every((s) => s.x > 3), 'blue walks the west, red the east')
  console.log(`PASS: ${legs} legs of two beats stay inside the walk barrier and clear of the arrival pad, the guide, the tape bench, the pod, the cargo bay and the launcher; each round is one unbroken stroll`)
}

// ---- on the deck ---------------------------------------------------------------------------------------
function deck({ chapter = 2, synced = true } = {}) {
  const parts = new Map(), systems = [], clicks = new Map(), said = [], sounds = [], tweens = []
  const part = (e) => { if (!parts.has(e)) parts.set(e, {}); return parts.get(e) }
  let entities = 0
  const player = { position: { x: layout.CENTER.x, y: 10, z: layout.CENTER.z - 12 } }
  const ui = { hud: { mode: 'hidden' }, zoomUi: { active: false }, startUi: { open: false, arriving: false }, upgradeHud: { cinematic: false }, storyHud: { synced, chapter }, subtitle: (text, seconds = 0, who = '') => said.push({ text, seconds, who }) }
  const world = { tour: false }
  const modules = {
    '@dcl/sdk/ecs': {
      engine: { PlayerEntity: 'player', addEntity: () => 'e' + ++entities, addSystem: (f) => systems.push(f) },
      Transform: { create: (e, v) => { part(e).transform = { ...v } }, getMutable: (e) => part(e).transform, get: (e) => part(e).transform, getOrNull: (e) => (e === 'player' ? player : parts.get(e)?.transform || null) },
      AvatarShape: { create: (e, v) => { part(e).avatar = { ...v } }, getMutable: (e) => part(e).avatar },
      Tween: {
        Mode: { Move: (v) => ({ move: v }) }, has: (e) => !!part(e).tween, deleteFrom: (e) => { delete part(e).tween },
        createOrReplace: (e, v) => { part(e).tween = v; tweens.push({ e, ...v }) }
      },
      EasingFunction: { EF_LINEAR: 'linear' },
      MeshCollider: { setBox: (e, layers) => { part(e).collider = layers } },
      ColliderLayer: { CL_POINTER: 1, CL_PHYSICS: 2 },
      InputAction: { IA_POINTER: 'click' },
      pointerEventsSystem: { onPointerDown: (o, f) => { clicks.set(o.entity, { ...o.opts, f }) } }
    },
    '@dcl/sdk/math': { Vector3, Quaternion: { lookRotation: (d) => ({ toward: { x: +d.x.toFixed(3), z: +d.z.toFixed(3) } }) } },
    '../layout': layout,
    '../shared/crewCast': cast,
    './i18n': { t: (text) => text },
    './root': { ROOT: 'root', toScene: (v) => ({ x: v.x, y: v.y - 10, z: v.z }) },
    './sfx': { playGlobal: (src) => sounds.push(src), SFX: { uiClick: 'click' } },
    './tour': { tourRunning: () => world.tour },
    './ui': ui
  }
  const crew = sandbox().load('src/client/crewCast.ts', modules)
  const guide = 'guide'
  part(guide).avatar = { wearables: ['the costume he had'] }
  crew.createCrewCast(guide)
  const tick = (seconds, step = 0.1) => { for (let t = 0; t < seconds - 1e-9; t += step) systems.forEach((f) => f(step)) }
  const avatars = () => [...parts.entries()].filter(([e, p]) => p.avatar && e !== guide)
  const walker = (id) => avatars().find(([, p]) => p.avatar.id === 'crew-' + id)
  const at = (id) => { const tr = walker(id)[1].transform.position; return { x: tr.x - layout.CENTER.x, z: tr.z - layout.CENTER.z } }
  const hit = (id) => [...parts.entries()].find(([, p]) => p.transform?.parent === walker(id)[0])[0]
  const stand = (x, z, y = 10) => { player.position = { x: layout.CENTER.x + x, y, z: layout.CENTER.z + z } }
  return { crew, ui, world, parts, part, said, sounds, tweens, clicks, guide, tick, avatars, walker, at, hit, stand, click: (id) => clicks.get(hit(id)).f() }
}
const SUITS = ['urn:blue', 'urn:green', 'urn:red']
{
  // nobody walks the deck until the server has said what they wear
  const d = deck()
  d.tick(5)
  assert.equal(d.avatars().length, 0)
  d.crew.dressCrew(['', '', ''])
  assert.equal(d.avatars().length, 0, 'a server with no suits to name: no walkers')
  assert.deepEqual(d.part(d.guide).avatar.wearables, ['the costume he had'], 'and the guide keeps what he had on')
  d.crew.dressCrew(SUITS)
  assert.deepEqual(d.avatars().map(([, p]) => [p.avatar.id, p.avatar.wearables.join(), p.avatar.name]), [['crew-blue', 'urn:blue', ''], ['crew-red', 'urn:red', '']], 'two walkers, each in their own suit, with no name over their head')
  assert.deepEqual(plain(d.part(d.guide).avatar.wearables), ['urn:green'], 'and the guide changes into the green one')
  assert.equal(d.walker('red')[1].transform.scale.y, cast.castOf('red').scale, 'the short one is short')
  for (const id of ['blue', 'red']) {
    assert.equal(d.part(d.hit(id)).collider, 1, `${id} can be clicked and cannot be walked into`)
    assert.equal(d.clicks.get(d.hit(id)).hoverText, 'Talk')
  }
  d.crew.dressCrew(SUITS)
  assert.equal(d.avatars().length, 2, 'told twice, they are not there twice')
  // one of them alone
  const one = deck()
  one.crew.dressCrew(['', '', 'urn:red'])
  assert.deepEqual(one.avatars().map(([, p]) => p.avatar.id), ['crew-red'])

  // they walk a leg at a time: one Tween from a stop to the next, at a stroll, and none while they stand
  d.stand(0, -24)
  const blue = cast.castOf('blue')
  const round = cast.beatSeconds(blue.beat, cast.WALK_SPEED)
  d.tweens.length = 0
  d.tick(round)
  const mine = d.tweens.filter((t) => t.e === d.walker('blue')[0])
  assert.equal(mine.length, blue.beat.length, `a round is ${blue.beat.length} legs, and ${mine.length} Tweens`)
  for (const t of mine) {
    const from = { x: t.mode.move.start.x - layout.CENTER.x, z: t.mode.move.start.z - layout.CENTER.z }, to = { x: t.mode.move.end.x - layout.CENTER.x, z: t.mode.move.end.z - layout.CENTER.z }
    const i = blue.beat.findIndex((s) => Math.hypot(s.x - from.x, s.z - from.z) < 0.2)
    assert.ok(i >= 0, 'a leg starts at a stop')
    const next = blue.beat[(i + 1) % blue.beat.length]
    assert.ok(Math.hypot(next.x - to.x, next.z - to.z) < 1e-6, 'and ends at the next')
    assert.ok(Math.abs(t.duration / 1000 - Math.hypot(to.x - from.x, to.z - from.z) / cast.WALK_SPEED) < 0.2, 'at walking pace')
    assert.equal(t.easingFunction, 'linear')
  }
}
console.log('PASS: the walkers appear when the server names their suits, in them and with no name tag, the guide changes into his, and each leg of a beat is one Tween at a stroll')
{
  // a player comes up to one: it stops, turns to them and waits; then it walks on to where it was going
  const d = deck({ chapter: 2 })
  d.crew.dressCrew(SUITS)
  d.stand(0, -24)
  const blue = cast.castOf('blue')
  d.tick(blue.beat[0].wait + 3) // three seconds into its first leg
  const [e, p] = d.walker('blue')
  assert.ok(p.tween, 'walking')
  const pose = cast.beatPose(blue.beat, cast.WALK_SPEED, 0 * 11 + blue.beat[0].wait + 3)
  d.stand(pose.x + 1.5, pose.z + 1.5)
  d.tick(0.2)
  assert.ok(!p.tween, 'it stops for a player who has come up to it')
  assert.ok(Math.hypot(d.at('blue').x - pose.x, d.at('blue').z - pose.z) < 0.4, 'where it was')
  assert.deepEqual(plain(p.transform.rotation), { toward: { x: 0.707, z: 0.707 } }, 'turned to them')
  assert.equal(d.said.length, 0, 'and says nothing until it is asked')
  d.tick(9)
  assert.ok(!p.tween, 'it waits')
  d.tick(2)
  assert.ok(p.tween, 'not for ever')
  const to = p.tween.mode.move.end
  assert.ok(Math.hypot(to.x - layout.CENTER.x - blue.beat[1].x, to.z - layout.CENTER.z - blue.beat[1].z) < 1e-6, 'and walks on to the stop it was going to')
  const start = p.tween.mode.move.start
  assert.ok(Math.hypot(start.x - layout.CENTER.x - pose.x, start.z - layout.CENTER.z - pose.z) < 0.4, 'from where it stood')
  // it does not stop again for the same player standing in the same place
  d.tweens.length = 0
  d.tick(1)
  assert.ok(p.tween && d.tweens.filter((t) => t.e === e).length === 0, 'a player it has waited for once is walked past')

  // a click: the line for the player's chapter, under what they are called, for long enough to read
  const line = cast.lineFor('blue', 2)
  d.stand(d.at('blue').x + 2, d.at('blue').z)
  d.click('blue')
  assert.deepEqual(d.said.at(-1), { text: line, seconds: cast.readSeconds(line), who: 'THE BLUE ONE' })
  assert.equal(d.sounds.length, 1)
  assert.ok(!p.tween, 'it stands still to say it')
  d.tick(cast.readSeconds(line) + 1)
  assert.ok(!p.tween, 'and a moment longer')
  d.tick(1)
  assert.ok(p.tween, 'then walks on')
  assert.equal(d.said.length, 1, 'a line that ran its course is not cleared by hand')
  // the story moves on, and so does what they say
  d.ui.storyHud.chapter = 5
  d.click('red')
  assert.deepEqual([d.said.at(-1).text, d.said.at(-1).who], [cast.lineFor('red', 5), 'THE SHORT ONE'])
  // a player who walks off mid-line takes it with them
  d.stand(0, 24)
  d.tick(0.2)
  assert.deepEqual(d.said.at(-1), { text: '', seconds: 0, who: '' }, 'out of earshot, the line goes')
  // before the server has said where the story stands, the walkers greet a newcomer
  d.ui.storyHud.synced = false
  d.stand(d.at('red').x + 2, d.at('red').z)
  d.click('red')
  assert.equal(d.said.at(-1).text, cast.lineFor('red', 0))
}
{
  // the guide: HOW TO PLAY until the player has fired a cow, then his own line
  const d = deck({ chapter: 0 })
  d.crew.dressCrew(SUITS)
  d.stand(3, 3)
  assert.equal(d.crew.crewSays('green'), false, 'nothing of his own for a player who has not fired a cow: the card instead')
  d.ui.storyHud.chapter = 1
  d.ui.storyHud.synced = false
  assert.equal(d.crew.crewSays('green'), false, 'nor before the server has said where the story stands')
  d.ui.storyHud.synced = true
  assert.equal(d.crew.crewSays('green'), true)
  assert.deepEqual([d.said.at(-1).text, d.said.at(-1).who], [cast.lineFor('green', 1), 'THE GUIDE'])
  // nobody talks over anything that has the screen
  const before = d.said.length
  for (const [name, set, unset] of [
    ['a round', () => { d.ui.hud.mode = 'playing' }, () => { d.ui.hud.mode = 'hidden' }],
    ['the Earth trip', () => { d.ui.zoomUi.active = true }, () => { d.ui.zoomUi.active = false }],
    ['the paper', () => { d.ui.startUi.open = true }, () => { d.ui.startUi.open = false }],
    ['the opening', () => { d.ui.startUi.arriving = true }, () => { d.ui.startUi.arriving = false }],
    ['the draw ceremony', () => { d.ui.upgradeHud.cinematic = true }, () => { d.ui.upgradeHud.cinematic = false }],
    ['the tour', () => { d.world.tour = true }, () => { d.world.tour = false }],
    ['the pasture', () => d.stand(3, 3, 100), () => d.stand(3, 3)]
  ]) {
    set()
    assert.equal(d.crew.crewSays('green') || d.crew.crewSays('blue'), false, `nothing is said during ${name}`)
    unset()
  }
  // a line still up when the player goes up in the pod is taken down
  d.crew.crewSays('green')
  d.ui.hud.mode = 'playing'
  d.tick(0.2)
  assert.deepEqual(d.said.at(-1), { text: '', seconds: 0, who: '' })
  assert.equal(d.said.length, before + 2)
}
console.log('PASS: a walker stops and turns for a player, waits ten seconds and walks on; a click gets the line for the chapter under what they are called; the guide has his from the first cow on; nothing is said over a round, a cinematic or the paper')

// ---- wiring ---------------------------------------------------------------------------------------------
{
  const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
  assert.match(read('src/index.ts'), /createCrewCast\(createGreeter\(\)\)/, 'the crew are in the scene, and are given the guide')
  assert.match(read('src/client/crew.ts'), /room\.onMessage\('claims', \(data\) => \{[\s\S]*?dressCrew\(data\.suits\)/, 'what the server says they wear is what they are dressed in')
  assert.match(read('src/client/dome.ts'), /hoverText: 'Talk'[\s\S]*?if \(crewSays\('green'\)\) return\s*playGlobal\(SFX\.uiClick, 0\.7\)[\s\S]*?startUi\.onGuide\(\)\s*startOnboarding\(\)/, 'a click on the guide: his line, or failing that HOW TO PLAY')
  const ui = read('src/client/ui.tsx')
  assert.match(ui, /export function subtitle\(text: string, seconds = 0, who = ''\) \{\s*toastText = text\s*toastUntil = now \+ seconds\s*toastWho = text \? who : ''/, 'a spoken line can have a speaker')
  assert.match(ui, /toastText = text\s*toastUntil = now \+ seconds\s*toastWho = ''\s*\}/, 'and an ordinary toast never keeps the last one')
  assert.match(ui, /\{toastWho && !completion \? <Label value=\{toastWho\}/, 'who is drawn over the line')
  // nothing floats over them in the world
  const client = read('src/client/crewCast.ts')
  assert.ok(!/TextShape|Billboard/.test(client), 'no letters in the air')
  assert.ok(!/urn:decentraland:matic/.test(client + read('src/shared/crewCast.ts')), 'and which wearables the suits are is not in the repository')
}
console.log('PASS: the crew are created with the guide, dressed by the claims message and heard through the subtitle slot (wiring only)')
