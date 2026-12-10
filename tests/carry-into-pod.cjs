// A player picks a cow up in the cargo bay and is then taken off the deck with it: into the pod
// for a round in the pasture, or on the Earth zoom (which sends a double to the pod).
// The server's side runs on the real src/server/kudosServer.ts; the client's side runs the real
// pieces of src/client/cargo.ts against stubs. What it cannot show is how it looks: that takes playing it.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), ts = require('typescript')
const { sandbox, flush } = require('./lib/load.cjs')

const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40)
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')

async function boot(clock) {
  const handlers = {}, sent = [], store = new Map(), players = new Map()
  let system
  const { load } = sandbox({ Date: class extends Date { static now() { return clock.now } }, Math: Object.assign(Object.create(Math), { random: () => 0.5 }) })
  const kudos = load('src/server/kudosServer.ts', {
    '../shared/classification': 'src/shared/classification.ts',
    '@dcl/sdk/ecs': { engine: { addSystem: (f) => (system = f) } },
    '@dcl/sdk/server': { Storage: { get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); return true }, player: { get: async (a, k) => players.get(a + k), set: async (a, k, v) => { players.set(a + k, v); return true } } } },
    '../shared/gameConfig': 'src/shared/gameConfig.ts',
    '../shared/ship': 'src/shared/ship.ts',
    './gameConfig': 'src/shared/gameConfig.ts',
    '../shared/messages': { room: { onMessage: (name, f) => (handlers[name] = f), send: (name, data, opts) => sent.push({ name, data, to: opts && opts.to && opts.to[0] }) } },
    '../shared/crew': 'src/shared/crew.ts',
    '../shared/story': 'src/shared/story.ts',
    './names': { nameOf: (address) => 'Pilot ' + address[2].toUpperCase() }
  })
  kudos.initKudosServer()
  await flush()
  const say = async (name, data, who) => { handlers[name](data, { from: who }); await flush() }
  return {
    kudos,
    pen: () => sent.filter((m) => m.name === 'penState').at(-1).data,
    said: (who) => sent.filter((m) => m.name === 'cargoState' && m.to === who && m.data.text).map((m) => m.data.text),
    /** let `seconds` go by, a second at a time, as the server's clock does */
    pass: async (seconds) => { for (let i = 0; i < seconds; i++) { clock.now += 1000; system(0); } await flush() },
    pickup: (who, rare = false) => say('cowPickup', { v: 1, rare }, who),
    pause: (who, on) => say('carryPause', { on }, who),
    launch: (who) => say('cowLaunch', { v: 1 }, who)
  }
}

;(async () => {
  const { GAME, KUDOS } = sandbox().load('src/shared/gameConfig.ts')
  const WANDERED = 'Your cow wandered back to the pen.'
  const carrying = (s, who) => s.pen().carriers.includes(who)

  // ---- what used to happen: a round is as long as the carry clock ----
  {
    assert.ok(GAME.countdownSeconds + GAME.roundSeconds > KUDOS.carrySeconds, 'a round, with its countdown, outlasts the carry clock: nobody can carry a cow through one on the clock alone')
    const s = await boot({ now: Date.UTC(2026, 11, 9, 9) })
    await s.kudos.addCargo(A, 4, 1)
    await s.pickup(A, true)
    assert.ok(carrying(s, A) && s.pen().rareCarriers.includes(A) && s.pen().cows === 3)
    await s.pass(GAME.countdownSeconds + GAME.roundSeconds) // straight into the pod and through a round, saying nothing
    assert.ok(!carrying(s, A), 'the cow is gone from their hand before the round is over')
    assert.equal(s.said(A).at(-1), WANDERED, 'and they were told so in the middle of it')
    assert.equal([s.pen().cows, s.pen().rare].join(), '4,1', 'a golden one back in the shared pen, for anyone to take')
    await s.pickup(B, true)
    assert.ok(s.pen().rareCarriers.includes(B), 'such as the next player through the bay')
    console.log('PASS: without help from the client, a cow carried into the pod is lost in the last seconds of the round')
  }

  // ---- now: the clock stops while the ship has the carrier, and starts again when they land ----
  {
    const s = await boot({ now: Date.UTC(2026, 11, 9, 9) })
    await s.kudos.addCargo(A, 4, 1)
    await s.pickup(A, true)
    await s.pass(20) // the walk to the pod
    await s.pause(A, true) // game.ts beginCountdown
    await s.pass(GAME.countdownSeconds + GAME.roundSeconds + 10)
    assert.ok(carrying(s, A) && s.pen().rareCarriers.includes(A), 'the cow is still theirs at the end of the round')
    assert.ok(!s.said(A).includes(WANDERED), 'and nothing was said during it')
    assert.equal(s.pen().cows, 3, 'it never went back to the pen')
    // play again from the results screen: the pause is renewed
    await s.pause(A, true)
    await s.pass(GAME.countdownSeconds + GAME.roundSeconds + 10)
    assert.ok(carrying(s, A), 'nor after a second round')
    // back on the deck: a whole carry clock to reach the launcher, not what was left of the old one
    await s.pause(A, false) // game.ts returnToDome
    await s.pass(KUDOS.carrySeconds - 2)
    assert.ok(carrying(s, A), 'on landing the clock starts from nothing')
    await s.launch(A)
    assert.ok(!carrying(s, A) && !s.said(A).includes(WANDERED), 'and the cow is fired like any other')
    console.log('PASS: a cow carried into the pod is still in hand after the round, golden or not, with a fresh clock on landing')
  }

  // ---- it cannot be used to keep a cow for ever ----
  {
    const s = await boot({ now: Date.UTC(2026, 11, 9, 9) })
    await s.kudos.addCargo(A, 6, 0)
    // a client that leaves mid-round never says it is back: the pause ends by itself
    await s.pickup(A)
    await s.pause(A, true)
    await s.pass(GAME.roundSeconds + 60 + KUDOS.carrySeconds - 2)
    assert.ok(carrying(s, A))
    await s.pass(4)
    assert.ok(!carrying(s, A), 'a pause lapses after a round and a minute, and the clock then runs out as usual')
    assert.equal(s.said(A).at(-1), WANDERED)
    assert.equal(s.pen().cows, 6)
    // landing without having been away does not restart the clock
    await s.pickup(A)
    await s.pass(100)
    await s.pause(A, false)
    await s.pass(KUDOS.carrySeconds - 100 + 1)
    assert.ok(!carrying(s, A), '"I am back" from someone who never left gives no extra time')
    // a pause belongs to the cow it was asked for
    await s.pickup(A)
    await s.pause(A, true)
    await s.launch(A)
    await s.pass(4)
    await s.pickup(A)
    await s.pass(KUDOS.carrySeconds + 1)
    assert.ok(!carrying(s, A), 'the next cow picked up is on the ordinary clock')
    // and someone with empty hands cannot ask for one in advance
    await s.pause(B, true)
    await s.pickup(B)
    await s.pass(KUDOS.carrySeconds + 1)
    assert.ok(!carrying(s, B), 'a pause asked for with empty hands does nothing')
    console.log('PASS: the pause lapses by itself, is per cow, and gives nothing to a carrier who stayed on the deck')
  }

  // ---- the client says when it leaves the deck and when it is back ----
  {
    const game = read('src/client/game.ts'), zoom = read('src/client/earthZoom.ts'), server = read('src/server/kudosServer.ts')
    assert.match(game, /function beginCountdown\([^)]*\) \{\n  finishTutorialHandoff\(\)\n[^\n]*\n  room\.send\('carryPause', \{ on: true \}\)/, 'every round, replays included, stops the clock')
    assert.match(game, /function beginPractice\([^)]*\) \{\n  tutorialPractice\(\)\n  room\.send\('carryPause', \{ on: true \}\)/, 'and so does the practice flight')
    assert.match(game, /function returnToDome\([^)]*\) \{\n  tutorialAborted\(\)\n  room\.send\('carryPause', \{ on: false \}\)/, 'every way back to the dome restarts it')
    assert.match(game, /function recoverStranded\([^]*?room\.send\('carryPause', \{ on: false \}\)[^]*?\n}\n/, 'including being fetched down after a scene reload')
    assert.match(zoom, /function startZoom\(\)[^]*?room\.send\('carryPause', \{ on: true \}\)[^]*?\n}\n/, 'the Earth zoom stops it')
    assert.match(zoom, /function finishZoom\(\)[^]*?room\.send\('carryPause', \{ on: false \}\)[^]*?\n}\n/, 'and restarts it')
    assert.match(server, /room\.onMessage\('carryPause', \(data, context\) => \{\n    if \(!context \|\| !loaded\) return\n    pauseCarry\(context\.from\.toLowerCase\(\), data\.on === true\)/)
    assert.match(read('src/shared/messages.ts'), /carryPause: Schemas\.Map\(\{ on: Schemas\.Boolean \}\)/)
    console.log('PASS: rounds, practice, the Earth zoom and every way back to the dome tell the server')
  }

  // ---- what the carrier and everyone else see ----
  {
    const cargo = read('src/client/cargo.ts')
    const from = cargo.indexOf('function setHandHidden('), to = cargo.indexOf('function pickUp(')
    assert.ok(from > 0 && to > from)
    const scales = new Map()
    const cow = (name) => ({ anchor: name + '-anchor', cow: name, rare: false, hidden: false })
    const box = vm.createContext({
      CARRY_SCALE: 1.3, held: cow('mine'), remoteCarriers: new Map([[B, cow('theirs')]]),
      hud: { mode: 'hidden' }, zoomUi: { active: false }, me: { x: 96, y: 10.9, z: 80 }, them: { x: 100, y: 10.9, z: 80 },
      engine: { PlayerEntity: 'player' }, toScene: (p) => ({ x: p.x, y: p.y - 10, z: p.z }),
      Vector3: { create: (x, y, z) => ({ x, y, z }) }
    })
    box.Transform = { getOrNull: () => ({ position: box.me }), getMutable: (e) => ({ set scale(v) { scales.set(e, v.x) } }) }
    box.getPlayer = () => ({ position: box.them })
    vm.runInContext(ts.transpileModule(cargo.slice(from, to), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, box)
    const frame = () => { box.carriedVisibilitySystem(0.6); return [scales.get('mine') ?? 1.3, scales.get('theirs') ?? 1.3].join() }
    assert.equal(frame(), '1.3,1.3', 'on the deck a carried cow is in the hand, ours and theirs')
    box.me = { x: 96, y: 10 + 99, z: 96 }
    assert.equal(frame(), '0,1.3', 'up at the pasture ours is out of sight: in first person it would fill the view')
    box.hud.mode = 'playing'
    box.me = { x: 96, y: 10.9, z: 80 }
    assert.equal(frame(), '0,1.3', 'and for as long as a round is on')
    box.hud.mode = 'hidden'
    assert.equal(frame(), '1.3,1.3', 'it is back in the hand on landing')
    box.zoomUi.active = true
    assert.equal(frame(), '0,1.3', 'the Earth zoom hides the avatar and sends a double to the pod: the cow does not hang where they stood')
    box.zoomUi.active = false
    box.them = { x: 96, y: 10 + 99, z: 96 }
    assert.equal(frame(), '1.3,0', "another carrier's cow does not hang in mid air over the pasture")
    console.log('PASS: a carried cow is hidden in a round, above the dome and during the Earth zoom, and back in the hand afterwards')
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
