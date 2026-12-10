// E beside the launcher fires the cow in hand, the same way E beside a cow picks it up: no aiming at the
// basket (src/client/cargo.ts `createNearbyPickup` and `onLaunchClick`). Runs those two pieces of the real
// file against stubs. What it cannot check is how the reach feels on the deck: that takes playing it.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), ts = require('typescript')

const source = fs.readFileSync('src/client/cargo.ts', 'utf8').replace(/\r/g, '')
const slice = (from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a)
  assert.ok(a >= 0 && b > a, `cargo.ts still has ${from} .. ${to}`)
  return source.slice(a, b)
}
const js = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText

function deck() {
  const systems = [], sent = [], toasts = [], picked = []
  const v = (x, y, z) => ({ x, y, z })
  const box = {
    state: { synced: true, carrying: false, carryingRare: false, cargo: 3 },
    seq: null, pickupPending: 0, pen: [], hopperTop: v(0, 2.2, 0), player: v(3, 0, 0), pressed: false, camera: null,
    pickupHud: { text: '', rare: false, load: false }, hud: { mode: 'hidden' }, zoomUi: { active: false }, hubUi: { on: false },
    engine: { addSystem: (f) => systems.push(f), PlayerEntity: 'player', CameraEntity: 'camera' },
    MainCamera: { getOrNull: () => box.camera },
    Transform: { getOrNull: () => (box.player ? { position: box.player } : null), get: (entity) => ({ position: entity.at }) },
    toScene: (p) => p, DOME_CEILING: 30,
    Vector3: { create: v, add: (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z), distanceSquared: (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 },
    flatDistance: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    inputSystem: { isTriggered: () => box.pressed }, InputAction: { IA_PRIMARY: 'E' }, PointerEventType: { PET_DOWN: 'down' },
    t: (text) => text, toast: (text) => toasts.push(text), playGlobal() {}, SFX: {},
    pickUp: (cow) => picked.push(cow.id),
    dropCarried: () => { box.state.carrying = false; box.state.carryingRare = false },
    // the real one starts the loading sequence; the sequence itself is not what is being tested
    beginSequence: (from, remote, rare) => { box.seq = { t: 0, cow: null, from, fired: false, remote, rare } },
    room: { send: (name) => sent.push(name) }, refreshPen() {}, pushHud() {}
  }
  vm.createContext(box)
  // `let`s the two pieces share with the rest of the file live on the context so the test can read them
  vm.runInContext(js(slice('/** With a cow in hand, E fires it', '/** Someone else dropped')).replace('let loadGuard = 0', 'loadGuard = 0'), box)
  vm.runInContext(js(slice('function createNearbyPickup()', 'export function createCargoLoop')), box)
  box.createNearbyPickup()
  const frame = (pressed = false) => { box.pressed = pressed; systems.forEach((f) => f()); box.pressed = false }
  return { box, frame, sent, toasts, picked }
}

// Standing beside the launcher with a cow: the prompt says so, and E fires it
{
  const { box, frame, sent, toasts } = deck()
  box.state.carrying = true
  frame()
  assert.equal([box.pickupHud.text, box.pickupHud.load, box.pickupHud.rare].join(), 'E · FIRE COW,true,false', 'beside the launcher the prompt offers to fire')
  assert.equal(sent.length, 0, 'nothing happens until E is pressed')
  frame(true)
  assert.equal(sent.join(), 'cowLoading', 'E fires it, with no aiming')
  assert.ok(box.seq && !box.seq.remote && !box.state.carrying, 'the cow leaves the hands and the launcher starts')
  assert.equal(toasts.length, 0)
  // the same press arriving twice (beside the launcher and aimed at the basket) loads once and says nothing
  box.onLaunchClick()
  assert.equal([sent.length, toasts.length].join(), '1,0', 'a second click while it loads is ignored')
  frame()
  assert.equal(box.pickupHud.text, '', 'and there is no prompt while it loads')
}
// a golden cow says so
{
  const { box, frame } = deck()
  Object.assign(box.state, { carrying: true, carryingRare: true })
  frame()
  assert.equal([box.pickupHud.load, box.pickupHud.rare].join(), 'true,true')
  frame(true)
  assert.equal(box.seq.rare, true, 'and is fired as one')
}
// Out of reach it is not offered, and E does nothing: the reach is the deck around the basket
{
  const { box, frame, sent } = deck()
  box.state.carrying = true
  const reach = vm.runInContext('LOAD_REACH', box)
  assert.ok(reach >= 4 && reach <= 8, `the reach (${reach} m) is the deck around the basket, not the cargo bay`)
  box.player = { x: reach + 0.5, y: 0, z: 0 }
  frame(true)
  assert.equal([box.pickupHud.text, sent.length, box.state.carrying].join(), ',0,true', 'too far: nothing is offered and the cow stays in hand')
  box.player = { x: reach - 0.5, y: 0, z: 0 }
  frame(true)
  assert.equal(sent.join(), 'cowLoading')
}
// Not during a round, a cinematic, or before the server has spoken
for (const [what, set] of [['a round', (b) => { b.hud.mode = 'playing' }], ['a cinematic', (b) => { b.zoomUi.active = true }], ['a scripted camera', (b) => { b.camera = { virtualCameraEntity: 7 } }], ['an unsynced wallet', (b) => { b.state.synced = false }]]) {
  const { box, frame, sent } = deck()
  box.state.carrying = true
  set(box)
  frame(true)
  assert.equal([box.pickupHud.text, sent.length].join(), ',0', `not during ${what}`)
}
// With the TV as the game's menu (ui.tsx hubUi) nobody is on the deck: nothing is offered, picked up or fired by hand
{
  const { box, frame, sent, picked, toasts } = deck()
  box.hubUi.on = true
  box.pen = [{ id: 1, shown: true, rare: false, entity: { at: { x: 5, y: 0, z: 0 } } }]
  frame(true)
  assert.equal([box.pickupHud.text, picked.length].join(), ',0', 'no cow is offered or picked up')
  box.state.carrying = true
  frame(true)
  box.onLaunchClick()
  assert.equal([box.pickupHud.text, sent.length, toasts.length].join(), ',0,0', 'and none is fired, or talked about')
}
// The pasture is straight above the deck: flying over the launcher up there is not standing beside it
{
  const { box, frame, sent, picked } = deck()
  box.state.carrying = true
  box.player = { x: 3, y: 99, z: 0 }
  frame(true)
  assert.equal([box.pickupHud.text, sent.length, box.state.carrying].join(), ',0,true', 'a cow carried up to the pasture cannot be fired from there')
  box.state.carrying = false
  box.pen = [{ id: 1, shown: true, rare: false, entity: { at: { x: 3, y: 96, z: 0 } } }]
  frame(true)
  assert.equal([box.pickupHud.text, picked.length].join(), ',0', 'and nothing is picked up from there')
}
// With empty hands nothing changed: E picks up the nearest cow, and the press that fired one does not also grab the next
{
  const { box, frame, sent, picked, toasts } = deck()
  box.pen = [{ id: 1, shown: true, rare: false, entity: { at: { x: 5, y: 0, z: 0 } } }]
  frame()
  assert.equal([box.pickupHud.text, box.pickupHud.load].join(), 'E · PICK UP COW,false')
  frame(true)
  assert.equal(picked.join(), '1', 'E still picks up')
  box.state.carrying = true
  frame(true)
  assert.equal([sent.join(), picked.join()].join(' | '), 'cowLoading | 1', 'firing beside the cargo bay does not pick up the next cow in the same press')
  // the aimed click fires from further off, and its press is not a pick up either
  box.seq = null
  Object.assign(box.state, { carrying: true })
  box.player = { x: 9, y: 0, z: 0 }
  box.pen[0].entity.at = { x: 10, y: 0, z: 0 }
  box.onLaunchClick()
  frame(true)
  assert.equal([sent.length, picked.join()].join(' | '), '2 | 1', 'nor does an aimed click from across the deck')
  assert.ok(box.loadGuard > 0)
  // empty hands and an aimed click: the hint is still given
  box.seq = null; box.state.carrying = false
  box.onLaunchClick()
  assert.equal(toasts.join(), 'Bring a cow from the CARGO BAY first.')
}
// the guard runs down with the launcher's own clock, and the words say E, not aim
assert.ok(/if \(loadGuard > 0\) loadGuard -= dt/.test(source), 'the guard is counted down')
const ui = fs.readFileSync('src/client/ui.tsx', 'utf8')
assert.ok(/pickupHud\.load \? \(pickupHud\.rare \? 'Fire GOLDEN cow' : 'Fire cow'\)/.test(ui), 'the prompt reads Fire cow')
for (const file of ['src/client/ui.tsx', 'src/client/cargo.ts', 'src/client/onboarding.ts', 'src/shared/howToPlay.ts', 'src/shared/objective.ts']) {
  assert.ok(!/Aim at the (basket|launcher)|press E on the (loading )?basket/i.test(fs.readFileSync(file, 'utf8')), `${file} no longer tells anyone to aim at the basket`)
}
console.log('PASS: E beside the launcher fires the cow in hand without aiming, once, only on the deck, and picking up is unchanged')
