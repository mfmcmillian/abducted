// Ship upgrades (src/shared/ship.ts): four parts, three levels, bought with kudos, and what they do
// to a round. The rules flown by whole rounds, the real server selling the parts and paying rounds
// (src/server/kudosServer.ts), and the shelf in the dock and under the results (src/client/ui.tsx).
// How the leaderboard server judges a fitted ship's round is tests/weekly-board.cjs and tests/round-timing.cjs.
const assert = require('node:assert/strict')
const fs = require('fs')
const { sandbox, flush } = require('./lib/load.cjs')
const { rules, season, PILOTS } = require('./lib/pasture-bots.cjs')
const { scene, busy, week, labels, find, button, SCREENS } = require('./lib/gazette-scene.cjs')

/** equal by value: what the scene code hands back was made in its own sandbox */
const same = (a, b, why) => assert.equal(JSON.stringify(a), JSON.stringify(b), why)

const R = rules()
const { S, C } = R
const { SHIP, SHIP_PARTS, SHIP_TOTAL, TOP_TUNE, shipLevels, tuneFor, partCost, shipShelf, roman } = S
const { STOCK, KUDOS, GAME, roundPay, plausibleRound, maxActivations, maxCowsFor, MAX_ACTIVATIONS, MAX_COWS } = C
const NONE = SHIP_PARTS.map(() => 0), ALL = SHIP_PARTS.map(() => SHIP.levels)
const only = (i, level = SHIP.levels) => SHIP_PARTS.map((_p, j) => (j === i ? level : 0))

// ---- the parts ----------------------------------------------------------------------------------------
assert.equal(SHIP_PARTS.length, 4, 'four parts: one for each of the keys 1 to 4')
assert.equal(new Set(SHIP_PARTS.map((p) => p.id)).size, 4)
assert.equal(SHIP.costs.length, SHIP.levels)
assert.ok(SHIP.costs.every((cost, i) => Number.isInteger(cost) && cost > (SHIP.costs[i - 1] ?? 0)), 'each level costs more than the last')
assert.equal(SHIP_TOTAL, 4 * SHIP.costs.reduce((a, b) => a + b, 0))
assert.equal([0, 1, 2, 3].map(partCost).join(), [...SHIP.costs, 0].join(), 'a part that is full has no price')
assert.equal([1, 2, 3].map(roman).join(), 'I,II,III')
for (const part of SHIP_PARTS) {
  assert.ok(part.name.length <= 12, `${part.name} fits its tile`)
  for (const text of [part.name, part.what, part.effect(1), part.effect(SHIP.levels)]) assert.ok(!/[\u2014\u2013]/.test(text), 'no dashes')
  assert.ok(part.effect(SHIP.levels).length <= 22, `"${part.effect(SHIP.levels)}" fits under its name`)
  assert.notEqual(part.effect(1), part.effect(2), 'each level says what it does')
}
// what is stored and what is sent
same(shipLevels(), NONE, 'a wallet from before ship upgrades flies the stock ship')
same(shipLevels({ lens: 2, cells: 1 }), [2, 0, 0, 1])
same(shipLevels([1, 2, 3, 0]), [1, 2, 3, 0])
same(shipLevels({ lens: 99, coils: -4, grip: 'x', cells: 2.9, warp: 3 }), [SHIP.levels, 0, 0, 2], 'whatever is stored, a level is a whole number from none to all')
same(shipLevels([7]), [SHIP.levels, 0, 0, 0])

// what they do to the rules
same(tuneFor(NONE), STOCK, 'no parts: the ship every pilot starts with')
same(tuneFor(), STOCK)
const changed = (levels) => Object.keys(STOCK).filter((key) => tuneFor(levels)[key] !== STOCK[key]).join()
assert.equal(changed(only(0)), 'beamRadius,beamRadiusWide', 'the lens widens the beam, tapped or held')
assert.equal(changed(only(1)), 'cooldownSeconds,cooldownSecondsWide', 'the capacitors shorten the cooldown')
assert.equal(changed(only(2)), 'exposureSeconds,exposureSecondsWide', 'the grip locks on sooner')
assert.equal(changed(only(3)), 'roundSeconds', 'the fuel cells lengthen the round')
for (let level = 1; level <= SHIP.levels; level++) {
  const now = tuneFor(SHIP_PARTS.map(() => level)), before = tuneFor(SHIP_PARTS.map(() => level - 1))
  assert.ok(now.beamRadius > before.beamRadius && now.cooldownSeconds < before.cooldownSeconds && now.exposureSeconds < before.exposureSeconds && now.roundSeconds > before.roundSeconds, `level ${level} is better than level ${level - 1}`)
}
assert.ok(TOP_TUNE.beamRadiusWide / TOP_TUNE.beamRadius === STOCK.beamRadiusWide / STOCK.beamRadius, 'held is still as much wider than tapped')
assert.ok(TOP_TUNE.cooldownSeconds > 0.4 && TOP_TUNE.exposureSeconds > 0.3, 'a full ship still has a cooldown, and a cow still has to stay in the beam')
// the shelf
{
  const shelf = shipShelf([1, 3, 0, 2], SHIP.costs[1])
  assert.equal(shelf.map((p) => p.cost).join(), [SHIP.costs[1], 0, SHIP.costs[0], SHIP.costs[2]].join())
  assert.equal(shelf.map((p) => p.can).join(), 'true,false,true,false', 'what the kudos in hand will buy')
  assert.equal(shelf[1].full && !shelf[0].full, true)
  assert.equal(shelf[0].now, SHIP_PARTS[0].effect(1))
  assert.equal(shelf[0].next, SHIP_PARTS[0].effect(2))
  assert.equal(shelf[2].now, '', 'a part that is not fitted does nothing yet')
  assert.equal(shelf[1].next, '')
}
console.log(`PASS: four parts, ${SHIP.levels} levels each at ${SHIP.costs.join(', ')} kudos (${SHIP_TOTAL} for the lot), each changing its own numbers of the round and nothing else`)

// ---- flown ------------------------------------------------------------------------------------------------
const seeds = [1, 2, 3, 4]
const flown = (levels, pilot = 'smart') => season(R, PILOTS[pilot], seeds, { tune: tuneFor(levels) })
const stock = flown(NONE)
const table = [`       stock        ${stock.cows.toFixed(0)} cows  ${Math.round(stock.score)} points`]
for (let i = 0; i < SHIP_PARTS.length; i++) {
  const one = flown(only(i, 1)), full = flown(only(i))
  table.push(`       ${SHIP_PARTS[i].name.padEnd(12)} ${one.cows.toFixed(0)} cows at I, ${full.cows.toFixed(0)} at ${roman(SHIP.levels)}  ${Math.round(full.score)} points`)
  assert.ok(full.cows > stock.cows * 1.08, `${SHIP_PARTS[i].name}, fully fitted, is worth the kudos: ${full.cows.toFixed(0)} cows a round against ${stock.cows.toFixed(0)}`)
}
const top = flown(ALL), best = flown(ALL, 'perfect'), beginner = flown(ALL, 'novice')
table.push(`       everything   ${top.cows.toFixed(0)} cows  ${Math.round(top.score)} points   (a perfect pilot: ${best.cows.toFixed(0)} cows, ${Math.round(best.score)})`)
console.log(table.join('\n'))
assert.ok(top.score > stock.score * 1.8 && top.score < stock.score * 3.5, `a full ship scores ${(top.score / stock.score).toFixed(1)} times a new one: worth having, not another game`)
assert.ok(beginner.cows > flown(NONE, 'novice').cows * 1.5, 'and it helps a beginner as much as anyone')
for (const round of [...top.rounds, ...best.rounds]) {
  const run = round.run
  assert.ok(plausibleRound(run.score, run.cows, run.attempts, TOP_TUNE), `the server takes a full ship's round (${run.score} points, ${run.cows} cows, ${run.attempts} drops)`)
  assert.ok(run.attempts <= maxActivations(TOP_TUNE))
}
assert.ok(best.rounds.some((r) => !plausibleRound(r.run.score, r.run.cows, r.run.attempts)), 'and would not take it from a wallet flying the stock ship')
assert.ok(best.maxCows < maxCowsFor(TOP_TUNE) * 0.9, `the best a full ship can do leaves the server's ceiling clear (${best.maxCows} of ${maxCowsFor(TOP_TUNE)})`)
assert.ok(maxActivations(TOP_TUNE) > MAX_ACTIVATIONS && maxCowsFor(TOP_TUNE) > MAX_COWS && maxCowsFor(STOCK) === MAX_COWS)
assert.ok(best.maxCows / TOP_TUNE.roundSeconds < KUDOS.catchRate * 0.75, 'no honest round is ever paid for fewer cows than it caught')
console.log(`PASS: every part is worth fitting, a full ship scores ${(top.score / stock.score).toFixed(1)} times a new one, and its rounds pass the server's check for that ship only`)

// ---- what a round pays ---------------------------------------------------------------------------------------
assert.equal(roundPay(0), 0)
assert.equal(roundPay(58), 58 * KUDOS.perCatch, 'a kudos a cow')
assert.equal(roundPay(58, 183), 58 * KUDOS.perCatch, 'a real round is paid in full')
assert.equal(roundPay(200, 10), 10 * KUDOS.catchRate * KUDOS.perCatch, 'cows that the time could not hold are not paid')
assert.equal(roundPay(200, -5), 0)
assert.equal(roundPay(-3), 0)
assert.ok(KUDOS.perCatch < KUDOS.perCow, 'the black hole still pays more for a cow than the round does')
assert.ok(roundPay(Math.round(stock.cows)) >= SHIP.costs[0], `a decent round on a new ship pays for a first part (${Math.round(stock.cows)} kudos, ${SHIP.costs[0]} for level I)`)
assert.ok(roundPay(Math.round(flown(NONE, 'novice').cows)) * 2 >= SHIP.costs[0], 'and a beginner has one after two')

// ---- the real server: paid rounds, and the parts sold ------------------------------------------------------------
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40)
async function boot(store, players, flaky = { fail: false }) {
  const handlers = {}, sent = []
  const { load } = sandbox()
  const kudos = load('src/server/kudosServer.ts', {
    '../shared/classification': 'src/shared/classification.ts',
    '@dcl/sdk/ecs': { engine: { addSystem() {} } },
    '@dcl/sdk/server': { Storage: { get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); return true }, player: { get: async (a, k) => players.get(a + k), set: async (a, k, v) => { if (flaky.fail) return false; players.set(a + k, v); return true } } } },
    '../shared/gameConfig': 'src/shared/gameConfig.ts',
    './gameConfig': 'src/shared/gameConfig.ts',
    '../shared/ship': 'src/shared/ship.ts', '../shared/suits': 'src/shared/suits.ts',
    '../shared/messages': { room: { onMessage: (name, f) => (handlers[name] = f), send: (name, data, opts) => sent.push({ name, data, to: opts && opts.to && opts.to[0] }) } },
    '../shared/crew': 'src/shared/crew.ts',
    '../shared/story': 'src/shared/story.ts',
    './names': { nameOf: () => 'Pilot' }
  })
  kudos.initKudosServer()
  await flush()
  const wallet = (who) => sent.filter((m) => m.name === 'cargoState' && m.to === who).at(-1)?.data
  return { kudos, sent, wallet, buy: async (who, id) => { handlers.shipBuy({ id }, { from: who }); await flush() }, hello: async (who) => { handlers.cargoGet({ v: 1 }, { from: who }); await flush() }, handlers }
}

;(async () => {
  const store = new Map(), players = new Map(), flaky = { fail: false }
  let s = await boot(store, players, flaky)
  await s.hello(A)
  same([...s.wallet(A).ship], NONE, 'a new wallet is told it has no parts')
  await s.buy(A, 'lens')
  assert.equal(s.wallet(A).text, `Beam Lens I costs ${SHIP.costs[0]} KUDOS. You have 0.`)
  same([...s.wallet(A).ship], NONE)

  // a round pays, and counts towards the rank
  assert.equal(await s.kudos.addCargo(A, 120, 1, 120), 120)
  assert.equal(s.wallet(A).kudos, 120)
  assert.equal(s.wallet(A).earned, 120, 'kudos from a round are earned like any other')
  assert.equal(s.wallet(A).text, '120 cows beamed into the cargo bay. +120 KUDOS for the haul. 1 of them golden, worth 5x. Feed them to the black hole. You are now Wrangler.')
  assert.equal(await s.kudos.addCargo(B, 4, 0), 0, 'a round that is not paid still fills the cargo bay')
  assert.equal(s.wallet(B).text, '4 cows beamed into the cargo bay. Feed them to the black hole.')
  assert.equal(s.wallet(B).kudos, 0)

  // the first part
  await s.buy(A, 'lens')
  same([...s.wallet(A).ship], [1, 0, 0, 0])
  assert.equal(s.wallet(A).kudos, 120 - SHIP.costs[0])
  assert.equal(s.wallet(A).earned, 120, 'spending never lowers what was earned')
  assert.equal(s.wallet(A).text, `Beam Lens I fitted. ${SHIP_PARTS[0].effect(1)}, from your next round. -${SHIP.costs[0]} KUDOS`)
  same(await s.kudos.shipOf(A), [1, 0, 0, 0], 'what the leaderboard server judges this wallet by')
  same(await s.kudos.shipOf(B), NONE)
  await s.buy(A, 'lens')
  assert.equal(s.wallet(A).text, `Beam Lens II costs ${SHIP.costs[1]} KUDOS. You have ${120 - SHIP.costs[0]}.`)
  await s.buy(A, 'warp')
  same([...s.wallet(A).ship], [1, 0, 0, 0], 'a part that does not exist is not sold')
  assert.equal(s.wallet(A).kudos, 120 - SHIP.costs[0])

  // two clicks while the first is being saved buy one level
  await s.kudos.addCargo(A, 1, 0, SHIP_TOTAL)
  const rich = s.wallet(A).kudos
  s.handlers.shipBuy({ id: 'coils' }, { from: A })
  s.handlers.shipBuy({ id: 'coils' }, { from: A })
  await flush()
  same([...s.wallet(A).ship], [1, 1, 0, 0])
  assert.equal(s.wallet(A).kudos, rich - SHIP.costs[0], 'and are paid for once')

  // storage down: nothing is taken and nothing is fitted
  flaky.fail = true
  await s.buy(A, 'grip')
  same([...s.wallet(A).ship], [1, 1, 0, 0])
  assert.equal(s.wallet(A).kudos, rich - SHIP.costs[0])
  assert.equal(s.wallet(A).text, 'Tractor Grip I could not be fitted. No kudos spent. Try again.')
  flaky.fail = false

  // all the way up, and no further
  for (const cost of SHIP.costs) await s.buy(A, 'cells')
  same([...s.wallet(A).ship], [1, 1, 0, SHIP.levels])
  assert.equal(s.wallet(A).kudos, rich - SHIP.costs[0] - SHIP.costs.reduce((a, b) => a + b, 0))
  const before = s.wallet(A).kudos
  await s.buy(A, 'cells')
  assert.equal(s.wallet(A).text, 'Fuel Cells is fitted as far as it goes.')
  assert.equal(s.wallet(A).kudos, before)

  // the parts are the wallet's: they are there after a restart
  s = await boot(store, players)
  await s.hello(A)
  same([...s.wallet(A).ship], [1, 1, 0, SHIP.levels])
  assert.equal(s.wallet(A).kudos, before)
  same(await s.kudos.shipOf(A), [1, 1, 0, SHIP.levels])
  console.log('PASS: the server pays a round in kudos, sells each level once for its price, takes nothing when it cannot store the part, and keeps the parts with the wallet')

  // ---- the shelf in the dock -----------------------------------------------------------------------------------
  {
    const s = scene({ w: 1920, h: 1080 })
    s.story(1, 0); s.arrive(); s.tick(12)
    busy(s) // 1240 kudos
    s.ui.kudosHud.ship = [1, 3, 0, 2]
    const fitted = []
    s.ui.kudosHud.onFit = (id) => fitted.push(id)
    button(s.everything(), 'SHIP').props.onMouseDown()
    const [dock] = find(s.everything(), (n) => n.props.key === 'dock')
    const said = labels(dock)
    for (const part of SHIP_PARTS) assert.ok(said.includes(part.name.toUpperCase()), `${part.name} is on the shelf`)
    for (const line of ['1,240 KUDOS TO SPEND', `Next: ${SHIP_PARTS[0].effect(2)}`, SHIP_PARTS[1].effect(3), 'FITTED', `${SHIP.costs[1]} KUDOS`, `${SHIP.costs[0]} KUDOS`, `${SHIP.costs[2]} KUDOS`]) assert.ok(said.includes(line), `the shelf says "${line}" (${said.join(' / ')})`)
    const tile = (part) => find(s.everything(), (n) => n.props.key === 'part-' + part)[0]
    assert.equal(find(tile('lens'), (n) => n.props.uiBackground?.color?.hex === '#f1cb82ff').length, 1, 'one light lit for the level fitted')
    assert.equal(find(tile('coils'), (n) => n.props.uiBackground?.color?.hex === '#f1cb82ff').length, SHIP.levels, 'all of them for a full part')
    button(tile('lens'), `${SHIP.costs[1]} KUDOS`).props.onMouseDown()
    button(tile('grip'), `${SHIP.costs[0]} KUDOS`).props.onMouseDown()
    assert.equal(button(tile('cells'), `${SHIP.costs[2]} KUDOS`).props.uiBackground.texture.src, 'images/ui/button.png', 'what the kudos will buy is lit')
    assert.equal(button(tile('coils'), 'FITTED'), undefined, 'a full part has no button')
    s.ui.kudosHud.kudos = SHIP.costs[0]
    assert.equal(button(tile('lens'), `${SHIP.costs[1]} KUDOS`).props.uiBackground.texture.src, 'images/ui/tile.png', 'what they will not is not')
    button(tile('lens'), `${SHIP.costs[1]} KUDOS`).props.onMouseDown()
    same(fitted, ['lens', 'grip'], 'a click fits the part; a part that cannot be paid for is a dead button')
    for (const tabName of ['CARGO', 'SHIP', 'CREW', 'SUITS']) assert.ok(button(s.everything(), tabName), `the dock has a ${tabName} tab`)
    assert.ok(labels(find(s.everything(), (n) => n.props.key === 'dock')[0]).length > 0)
    button(s.everything(), 'CARGO').props.onMouseDown()
    assert.ok(labels(s.everything()).includes(`+${KUDOS.perFed} KUDOS A COW  /  GOLDEN x5`), 'the cargo tab says what its button pays')
  }
  // every part's row fits the dock, on every screen
  for (const screen of SCREENS) {
    const s = scene(screen)
    s.story(1, 0); s.arrive(); s.tick(12)
    busy(s)
    s.ui.kudosHud.ship = [1, 3, 0, 2]
    button(s.everything(), 'SHIP').props.onMouseDown()
    const [dock] = find(s.everything(), (n) => n.props.key === 'dock')
    const room = dock.props.uiTransform.width - 2 * dock.props.uiTransform.padding
    for (const row of find(dock, (n) => String(n.props.key).startsWith('part-'))) {
      const pad = row.props.uiTransform.padding
      const [left, right] = row.children
      const leftNeed = Math.max(...left.children.map((line) => (line.type === 'Label' ? line.props.uiTransform.width : line.children.reduce((sum, c) => sum + (c.type === 'Label' ? c.props.uiTransform.width : c.children.length * c.children[0].props.uiTransform.width * 1.4), 0))))
      assert.ok(leftNeed + right.props.uiTransform.width + 2 * pad <= room + 0.5, `${row.props.key} at ${screen.w}x${screen.h}: needs ${(leftNeed + right.props.uiTransform.width + 2 * pad).toFixed(0)} of ${room.toFixed(0)}`)
      for (const label of find(row, (n) => n.type === 'Label' && typeof n.props.uiTransform.width === 'number')) {
        const text = String(label.props.value), em = text === text.toUpperCase() ? 0.68 : 0.5
        assert.ok(text.length * label.props.fontSize * em <= label.props.uiTransform.width + 0.5, `"${text}" fits its ${label.props.uiTransform.width.toFixed(0)} px at ${screen.w}x${screen.h}`)
      }
    }
  }

  // ---- the shelf under a finished round ---------------------------------------------------------------------------
  const finished = (screen, kudos, ship) => {
    const s = scene(screen)
    s.story(1, 0); s.arrive(); s.tick(12)
    busy(s); week(s, 4)
    Object.assign(s.ui.kudosHud, { kudos, ship })
    Object.assign(s.ui.hud, { mode: 'results', results: { score: 9800, cows: 61, golden: 0, attempts: 44, successes: 39, bestDrop: 4, best: 9800, isBest: true, paid: 61, saved: '61 cows aboard. Feed them to the black hole for more kudos.' } })
    return s
  }
  {
    const s = finished({ w: 1920, h: 1080 }, SHIP.costs[1], [1, 3, 0, 2])
    const fitted = []
    s.ui.kudosHud.onFit = (id) => fitted.push(id)
    const said = labels(s.everything())
    assert.ok(said.includes('+61 KUDOS FOR THE HAUL'), 'the results say what the round paid')
    assert.ok(said.includes(`SHIP UPGRADES  ·  ${SHIP.costs[1]} KUDOS TO SPEND  ·  KEYS 1 TO 4`))
    const tiles = find(s.everything(), (n) => String(n.props.key).startsWith('strip-'))
    assert.equal(tiles.map((n) => labels(n)[0]).join(' / '), SHIP_PARTS.map((p, i) => `${i + 1}  ${p.name.toUpperCase()}`).join(' / '), 'the four parts, under the keys that fit them')
    assert.equal(tiles.map((n) => n.props.uiBackground.texture.src.replace('images/ui/', '')).join(), 'button-gold.png,tile.png,button-gold.png,tile.png', 'the ones the kudos will buy are lit')
    same(labels(tiles[1]).slice(1), ['FITTED', SHIP_PARTS[1].effect(3)])
    same(labels(tiles[3]).slice(1), [`${SHIP.costs[2]} KUDOS`, SHIP_PARTS[3].effect(3)])
    for (const tile of tiles) tile.props.onMouseDown()
    same(fitted, ['lens', 'grip', 'cells'], 'a click asks the server for the part; a full one asks for nothing')
    for (const tile of tiles) for (const label of find(tile, (n) => n.type === 'Label')) {
      const text = String(label.props.value), em = text === text.toUpperCase() ? 0.68 : 0.5
      assert.ok(text.length * label.props.fontSize * em <= label.props.uiTransform.width + 0.5, `"${text}" fits its tile`)
    }
    // before the round is answered there is nothing to say about pay
    s.ui.hud.results.paid = 0
    assert.ok(!labels(s.everything()).some((line) => line.includes('FOR THE HAUL')))
  }
  {
    // a small laptop: no room for the tiles, one line instead
    const s = finished({ w: 1024, h: 600 }, SHIP.costs[0], [1, 3, 0, 2])
    const said = labels(s.everything())
    assert.equal(find(s.everything(), (n) => String(n.props.key).startsWith('strip-')).length, 0)
    assert.ok(said.includes(`Ship upgrade ready: press 3 to fit Tractor Grip I for ${SHIP.costs[0]} KUDOS.`), said.join(' / '))
    s.ui.kudosHud.kudos = 5
    assert.ok(!labels(s.everything()).some((line) => line.startsWith('Ship upgrade ready')), 'and nothing when the kudos buy nothing')
    // a phone on its side: the dock has the shelf
    const phone = labels(finished({ w: 844, h: 390 }, 5000, NONE).everything())
    assert.ok(!phone.some((line) => line.startsWith('Ship upgrade') || line.startsWith('SHIP UPGRADES')))
    assert.ok(phone.includes('+61 KUDOS FOR THE HAUL'))
  }
  console.log(`PASS: the dock's SHIP tab and the strip under a finished round show the four parts, light what the kudos will buy and ask the server for it; the rows fit ${SCREENS.length} screens`)

  // ---- wiring ---------------------------------------------------------------------------------------------------------
  const game = fs.readFileSync('src/client/game.ts', 'utf8'), cargo = fs.readFileSync('src/client/cargo.ts', 'utf8'), board = fs.readFileSync('src/server/leaderboardServer.ts', 'utf8'), messages = fs.readFileSync('src/shared/messages.ts', 'utf8')
  assert.equal(game.match(/field\.tune = tuneFor\(kudosHud\.ship\)/g).length, 2, 'the practice and every round are flown with the parts the wallet has')
  assert.match(game, /const FIT_KEYS = \[InputAction\.IA_ACTION_3, InputAction\.IA_ACTION_4, InputAction\.IA_ACTION_5, InputAction\.IA_ACTION_6\]/, 'the keys 1 to 4')
  assert.match(game, /FIT_KEYS\.forEach\(\(key, i\) => \{ if \(inputSystem\.isTriggered\(key, PointerEventType\.PET_DOWN\)\) kudosHud\.onFit\(SHIP_PARTS\[i\]\.id\) \}\)/, 'fit a part from the results')
  assert.match(game, /if \(data\.paid > 0\) hud\.results\.paid = data\.paid/)
  assert.match(game, /left: p\.tune\.roundSeconds|startRun\(field\)/)
  assert.match(cargo, /kudosHud\.onFit = \(id: string\) => \{\s*playGlobal\(SFX\.uiClick, 0\.7\)\s*room\.send\('shipBuy', \{ id \}\)/)
  assert.match(cargo, /kudosHud\.ship = \[\.\.\.data\.ship\]/, 'the parts arrive with the wallet')
  assert.match(board, /const tune = tuneFor\(await shipOf\(address\)\)/)
  assert.match(board, /await addCargo\(address, cows, rare, roundPay\(cows, since === undefined \? undefined : \(at - since\) \/ 1000\)\)/, 'the round is paid as it is taken')
  assert.match(messages, /shipBuy: Schemas\.Map\(\{ id: Schemas\.String \}\)/)
  assert.match(messages, /ship: Schemas\.Array\(Schemas\.Int\)/)
  assert.equal(GAME.roundSeconds, STOCK.roundSeconds)
  console.log('PASS: the client flies the wallet\'s parts, buys from the results and the dock, and the server pays and judges each round by them (wiring only)')
})().catch((error) => { console.error(error); process.exitCode = 1 })
