// The kudos economy on the real server (src/server/kudosServer.ts with src/shared/crew.ts):
// golden cows, crew ranks, calling the black hole, a round fed from its results screen, the daily target
// and its bonus, the day turning over.
const assert = require('node:assert/strict')
const { sandbox, flush } = require('./lib/load.cjs')

const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), C = '0x' + 'c'.repeat(40)
const DAY = 86400000

/** A server over `store` (scene storage) and `players` (player storage): pass the same maps again to restart it. */
async function boot(store, players, clock) {
  const handlers = {}
  const sent = []
  let system
  // no dice: a raider's timing and aim are fixed, so every run pays the same cows in the same order
  const math = Object.assign(Object.create(Math), { random: () => 0.5 })
  const { load } = sandbox({ Date: class extends Date { static now() { return clock.now } }, Math: math })
  const kudos = load('src/server/kudosServer.ts', {
    '../shared/classification': 'src/shared/classification.ts',
    '@dcl/sdk/ecs': { engine: { addSystem: (f) => (system = f) } },
    '@dcl/sdk/server': {
      Storage: {
        get: async (k) => store.get(k),
        set: async (k, v) => { store.set(k, v); return true },
        player: { get: async (a, k) => players.get(a + k), set: async (a, k, v) => { players.set(a + k, v); return true } }
      }
    },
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
  const last = (name, to) => sent.filter((m) => m.name === name && (to === undefined || m.to === to)).at(-1)?.data
  const said = (to) => sent.filter((m) => m.name === 'cargoState' && m.to === to && m.data.text).map((m) => m.data.text)
  return {
    kudos, sent, last, said,
    wallet: (who) => last('cargoState', who),
    tick: async (seconds) => { system(seconds); await flush() },
    /** pick a cow up and fire it: what a player does between the cargo bay and the launcher */
    launch: async (who, n = 1, rare = false) => {
      for (let i = 0; i < n; i++) {
        clock.now += 3100
        handlers.cowPickup({ v: 1, rare }, { from: who })
        await flush()
        handlers.cowLaunch({ v: 1 }, { from: who })
        await flush()
      }
    },
    pickup: async (who, rare = false) => { handlers.cowPickup({ v: 1, rare }, { from: who }); await flush() },
    call: async (who) => { handlers.holeCall({ v: 1 }, { from: who }); await flush() },
    /** FEED THE BLACK HOLE on the results screen, pressed `presses` times before the server has answered the first */
    feed: async (who, presses = 1) => { for (let i = 0; i < presses; i++) handlers.cowsFeed({ v: 1 }, { from: who }); await flush() },
    /** LAUNCH ALL COWS on the dock, pressed `presses` times before the server has answered the first */
    launchAll: async (who, presses = 1) => { for (let i = 0; i < presses; i++) handlers.cargoFeed({ v: 1 }, { from: who }); await flush() },
    hello: async (who) => { handlers.cargoGet({ v: 1 }, { from: who }); await flush() }
  }
}

;(async () => {
  const crew = sandbox().load('src/shared/crew.ts')
  const { GOLDEN, HOLE_CALL, DAILY } = crew
  const { KUDOS } = sandbox().load('src/shared/gameConfig.ts')
  const store = new Map(), players = new Map()
  const clock = { now: Date.UTC(2026, 11, 9, 9) }
  let s = await boot(store, players, clock)

  // ---- golden cows: in the pen, in the hand, out of the launcher, and worth five ----
  await s.kudos.addCargo(A, 10, 5)
  assert.equal(s.last('penState').cows, 10)
  assert.equal(s.last('penState').rare, GOLDEN.perRound, 'a round cannot bring home more golden cows than it can hold')
  await s.kudos.addCargo(B, 6, 0)
  await s.pickup(B, false)
  assert.equal(s.last('penState').rareCarriers.length, 0, 'an ordinary cow is taken while ordinary cows are left')
  assert.equal(s.last('penState').rare, 2)
  // B walks off and forgets: the cow goes back, and so would a golden one
  await s.pickup(A, true)
  assert.equal(s.last('penState').rare, 1)
  assert.equal(s.last('penState').rareCarriers[0], A)
  clock.now += 181000
  await s.tick(0.1)
  assert.equal(s.last('penState').cows, 16, 'cows carried too long wander back')
  assert.equal(s.last('penState').rare, 2, 'and a golden one is still golden')
  await s.launch(A, 1, true)
  assert.equal(s.last('cowLaunched').rare, true)
  await s.launch(B, 1, false)
  assert.equal(s.last('cowLaunched').rare, false)
  await s.tick(121) // the black hole (and a raider) take both
  assert.equal(s.wallet(A).kudos, 10 * GOLDEN.multiplier, 'a golden cow pays five times')
  assert.equal(s.wallet(B).kudos, 10)
  assert.equal(s.wallet(A).earned, 50)
  assert.equal(s.wallet(A).today, 1, 'each wallet sees what it fed today')
  assert.equal(s.last('shipDay').fed, 2)
  assert.equal(s.last('shipDay').crew.map((c) => c.name + ':' + c.cows).join(), 'Pilot A:1,Pilot B:1', 'individual contributions are on the crew board')
  console.log('PASS: golden cows are scarce, carried, launched and paid at five times')

  // ---- calling the black hole: costs the caller, pays everyone double ----
  await s.call(A)
  assert.equal(s.wallet(A).kudos, 50, 'not worth calling with nothing out there: refused, nothing spent')
  assert.match(s.said(A).at(-1), /5 cows must be floating/)
  await s.launch(B, 5)
  await s.call(B)
  assert.equal(s.wallet(B).kudos, 10, 'cannot be called without the kudos')
  await s.call(A)
  assert.equal(s.wallet(A).kudos, 50 - HOLE_CALL.cost)
  assert.equal(s.wallet(A).earned, 50, 'spending never lowers what was earned, so never the rank')
  assert.equal(s.last('holeCalled').name, 'Pilot A')
  assert.equal(s.last('holeCalled').seconds, HOLE_CALL.seconds)
  await s.call(A)
  assert.match(s.said(A).at(-1), /already on its way/)
  assert.equal(s.wallet(A).kudos, 0, 'and is paid for once')
  await s.tick(HOLE_CALL.seconds + 0.5)
  assert.equal(s.last('blackHole').caller, 'Pilot A')
  assert.equal(s.last('blackHole').ids.length, 5)
  assert.equal(s.wallet(B).kudos, 10 + 5 * 10 * HOLE_CALL.multiplier, 'the called pass pays the crew double')
  assert.match(s.said(B).at(-1), /Pilot A called the black hole\. Double pay: 5 cows -> \+100 KUDOS\. You are now Wrangler\./, 'the crew is told who to thank, and a promotion is announced')
  assert.equal(crew.rankFor(s.wallet(B).earned), 1)
  await s.tick(1)
  await s.call(A)
  assert.match(s.said(A).at(-1), /5 cows must be floating|costs 50 KUDOS/, 'the next pass is back on schedule')
  console.log('PASS: the black hole can be called for kudos, once, and that pass pays everyone double')

  // ---- the daily target: the whole crew feeds it, everyone who fed is paid once ----
  assert.equal(s.last('shipDay').fed, 7)
  assert.equal(s.last('shipDay').done, false)
  // most of a day's cows come from rounds fed on the results screen: they count like any other
  await s.kudos.addCargo(B, DAILY.target - 8, 0)
  await s.feed(B)
  assert.equal(s.last('shipDay').fed, DAILY.target - 1)
  const bBefore = s.wallet(B).kudos
  assert.equal(bBefore, 110 + (DAILY.target - 8) * KUDOS.perFed, 'no bonus before the target')
  await s.launch(A, 1)
  await s.tick(121)
  assert.equal(s.last('shipDay').fed, DAILY.target)
  assert.equal(s.last('shipDay').done, true)
  assert.equal(s.last('shipDay').streak, 1)
  assert.equal(s.wallet(A).kudos, 10 + DAILY.bonus, 'the one who fed the last cow gets the bonus')
  assert.equal(s.wallet(B).kudos, bBefore + DAILY.bonus, 'and so does everyone else who fed the hole today')
  assert.match(s.said(B).at(-1), /Daily target reached/)
  // a late arrival still gets today's bonus with their first cow, and nobody gets it twice
  await s.kudos.addCargo(C, 2, 0)
  await s.launch(C, 1)
  await s.launch(B, 1)
  await s.tick(121)
  assert.equal(s.wallet(C).kudos, 10 + DAILY.bonus, 'feeding after the target still earns the day bonus, once')
  assert.equal(s.wallet(B).kudos, bBefore + DAILY.bonus + 10, 'no second bonus for more cows')
  await s.launch(C, 1)
  await s.tick(121)
  assert.equal(s.wallet(C).kudos, 20 + DAILY.bonus)
  assert.equal(s.wallet(A).kudos, 10 + DAILY.bonus)
  const board = s.last('shipDay').crew
  assert.equal(board[0].name, 'Pilot B')
  assert.equal(board[0].rank, crew.rankFor(s.wallet(B).earned), 'the crew board carries each rank')
  console.log('PASS: the daily target is shared, pays every feeder once, and keeps paying late arrivals once')

  // ---- a restart loses nothing ----
  const before = { a: s.wallet(A), day: s.last('shipDay') }
  s = await boot(store, players, clock)
  await s.hello(A)
  assert.equal(s.wallet(A).kudos, before.a.kudos)
  assert.equal(s.wallet(A).earned, before.a.earned)
  assert.equal(s.wallet(A).today, before.a.today)
  assert.equal(s.last('shipDay', A).fed, before.day.fed)
  assert.equal(s.last('shipDay', A).done, true)
  await s.kudos.addCargo(A, 1, 0)
  await s.launch(A, 1)
  await s.tick(121)
  assert.equal(s.wallet(A).kudos, before.a.kudos + 10, 'and the bonus is not paid again after a restart')

  // ---- 00:00 UTC: a new day, the streak still alive, then lost when a day is missed ----
  clock.now = (crew.utcDay(clock.now) + 1) * DAY + 1000
  await s.tick(6)
  assert.equal(s.last('shipDay').fed, 0, 'the count starts again at midnight UTC')
  assert.equal(s.last('shipDay').done, false)
  assert.equal(s.last('shipDay').crew.length, 0)
  assert.equal(s.last('shipDay').streak, 1, "yesterday's streak holds until today is missed")
  await s.hello(A)
  assert.equal(s.wallet(A).today, 0)
  clock.now += 2 * DAY
  await s.tick(6)
  assert.equal(s.last('shipDay').streak, 0, 'a missed day ends the streak')

  // ---- wallets from before ranks existed start with what they hold ----
  players.set(C.replace(/c/g, 'd') + 'kudos', JSON.stringify({ kudos: 450, cargo: 0, launched: 0, lifetime: 40 }))
  assert.equal(await s.kudos.crewRank(C.replace(/c/g, 'd')), crew.rankFor(450))
  console.log('PASS: wallets, the day and its paid marks survive a restart; the day resets at 00:00 UTC')

  // ---- FEED THE BLACK HOLE: a round's cows fed from its results screen, by the wallet that caught them, once ----
  {
    const X = '0x' + '1'.repeat(40), Y = '0x' + '2'.repeat(40), Z = '0x' + '3'.repeat(40)
    const now = { now: Date.UTC(2026, 11, 14, 9) }
    const v = await boot(new Map(), new Map(), now)
    const fed = (who) => JSON.stringify(v.sent.filter((m) => m.name === 'cowsFed' && m.to === who).map((m) => m.data))
    const answer = (cows, golden, kudos) => JSON.stringify({ cows, golden, kudos })
    await v.feed(Z)
    assert.equal(fed(Z), `[${answer(0, 0, 0)}]`, 'a wallet with no round to feed is told so, and paid nothing')
    assert.equal(await v.kudos.addCargo(X, 40, 2, 40), 40)
    assert.match(v.said(X).at(-1), /^40 cows beamed into the cargo bay\. \+40 KUDOS for the haul\. 2 of them golden, worth 5x\. Feed them to the black hole\./)
    assert.equal(v.last('penState').cows, 40, 'until they are fed they are in the cargo bay like any others')
    await v.feed(X)
    const pay = (38 + 2 * GOLDEN.multiplier) * KUDOS.perFed
    assert.equal(fed(X), `[${answer(40, 2, pay)}]`, 'the round is fed whole, and a golden cow pays five times')
    assert.equal(v.wallet(X).kudos, 40 * KUDOS.perCatch + pay)
    assert.equal(v.wallet(X).earned, 40 * KUDOS.perCatch + pay, 'earned like any other kudos')
    assert.equal(v.wallet(X).today, 40, 'the cows count towards the wallet\'s day')
    assert.equal(v.last('shipDay').fed, 40, 'and the crew\'s')
    assert.equal(v.last('shipDay').crew.map((c) => c.name + ':' + c.cows).join(), 'Pilot 1:40')
    assert.equal(v.wallet(X).launched, 0, 'none of them is left floating outside')
    assert.equal([v.last('penState').cows, v.last('penState').rare].join(), '0,0', 'and the cargo bay is empty of them, golden ones too')
    assert.equal(v.sent.filter((m) => m.name === 'blackHole' || m.name === 'cowLaunched' || m.name === 'cowsFloating').length, 0, 'nothing is put outside the windows for it: the shot is the client\'s own (client/volley.ts)')
    assert.ok(!v.said(X).some((line) => /-> \+/.test(line)), 'and it is told on the results screen, not in a line over it')
    // once
    await v.feed(X)
    assert.equal(fed(X), `[${answer(40, 2, pay)},${answer(0, 0, 0)}]`, 'a second press feeds nothing')
    assert.equal(v.wallet(X).kudos, 40 + pay)
    // and two presses before the first is answered pay once
    await v.kudos.addCargo(X, 10, 0, 10)
    await v.feed(X, 2)
    assert.equal(v.wallet(X).kudos, 40 + pay + 10 + 10 * KUDOS.perFed, 'a double press is one feeding')
    assert.equal(v.last('shipDay').fed, 50)
    // a promotion earned by it is still said
    assert.equal(crew.rankFor(v.wallet(X).earned), 1)
    assert.ok(v.said(X).some((line) => /^You are now Wrangler\.$/.test(line)) || v.said(X).some((line) => /You are now Wrangler/.test(line)), 'a new rank is announced')

    // too late: after five minutes the round's cows are ordinary cargo, still there to be carried
    await v.kudos.addCargo(Y, 6, 0, 6)
    now.now += 5 * 60 * 1000 + 1
    await v.feed(Y)
    assert.equal(fed(Y), `[${answer(0, 0, 0)}]`)
    assert.match(v.said(Y).at(-1), /^Those cows are in the cargo bay now\./)
    assert.equal(v.last('penState').cows, 6, 'nothing is taken')
    assert.equal(v.wallet(Y).kudos, 6)
    // it never feeds more than the cargo bay holds: cows somebody carried off meanwhile are not fed
    await v.kudos.addCargo(Z, 3, 0, 3)
    await v.launch(Y, 7)
    assert.equal(v.last('penState').cows, 2)
    await v.feed(Z)
    assert.equal(fed(Z), `[${answer(0, 0, 0)},${answer(2, 0, 2 * KUDOS.perFed)}]`, 'two were left of the three')
    assert.equal(v.wallet(Z).kudos, 3 + 2 * KUDOS.perFed)
    // and a cow carried to the launcher by hand still pays what it always did, when the hole comes round
    await v.tick(121)
    assert.equal(v.wallet(Y).kudos, 6 + 7 * KUDOS.perCow, 'ten kudos a cow, as the tapes say')
    assert.ok(KUDOS.perCow > KUDOS.perCatch + KUDOS.perFed, 'which is more than the screen pays: the walk is worth something')
    // a restart forgets a round nobody fed: its cows stay in the cargo bay
    const store2 = new Map(), players2 = new Map()
    let r = await boot(store2, players2, now)
    await r.kudos.addCargo(X, 5, 1, 5)
    r = await boot(store2, players2, now)
    await r.feed(X)
    assert.equal(JSON.stringify(r.last('cowsFed', X)), answer(0, 0, 0))
    await r.hello(X)
    assert.equal([r.last('penState').cows, r.last('penState').rare].join(), '5,1', 'not lost, not paid')
  }
  console.log('PASS: FEED THE BLACK HOLE feeds a wallet\'s last round whole, once, within five minutes, never more than the cargo bay holds, counts towards the day, and leaves hand-carried cows at ten kudos')

  // ---- LAUNCH ALL COWS: the cargo bay fed from the dock on the ship, by whoever presses the button ----
  {
    const X = '0x' + '4'.repeat(40), Y = '0x' + '5'.repeat(40), Z = '0x' + '6'.repeat(40)
    const now = { now: Date.UTC(2026, 11, 15, 9) }
    const v = await boot(new Map(), new Map(), now)
    const fed = (who) => JSON.stringify(v.sent.filter((m) => m.name === 'cargoFed' && m.to === who).map((m) => m.data))
    const answer = (cows, golden, kudos) => JSON.stringify({ cows, golden, kudos })
    const late = 5 * 60 * 1000 + 1
    await v.launchAll(Y)
    assert.equal(fed(Y), `[${answer(0, 0, 0)}]`, 'an empty cargo bay launches nothing')
    assert.equal(v.said(Y).at(-1), 'The cargo bay is empty. Play a round to catch cows.')
    // a round nobody fed: after its five minutes its cows are anybody's, and one press launches them all
    await v.kudos.addCargo(X, 30, 2, 30)
    now.now += late
    await v.launchAll(Y)
    const pay = (28 + 2 * GOLDEN.multiplier) * KUDOS.perFed
    assert.equal(fed(Y), `[${answer(0, 0, 0)},${answer(30, 2, pay)}]`, 'every cow in the bay, paid as a round fed from its results is: one kudos a cow, a golden one five')
    assert.equal([v.wallet(Y).kudos, v.wallet(Y).earned, v.wallet(Y).today, v.wallet(Y).launched].join(), [pay, pay, 30, 0].join(), 'paid, counted for the day, and none left floating')
    assert.equal(v.last('shipDay').fed, 30, 'and for the crew')
    assert.equal([v.last('penState').cows, v.last('penState').rare].join(), '0,0', 'the cargo bay is empty')
    assert.equal(v.wallet(Y).chapter, 1, 'it is a first cow fired for the story')
    assert.equal(v.sent.filter((m) => m.name === 'blackHole' || m.name === 'cowLaunched' || m.name === 'cowsFloating').length, 0, 'nothing is put outside the windows: the shot is the client\'s own')
    assert.equal(v.wallet(X).kudos, 30, 'the pilot who caught them keeps what the round paid, and no more')
    await v.launchAll(Y)
    assert.equal(fed(Y), `[${answer(0, 0, 0)},${answer(30, 2, pay)},${answer(0, 0, 0)}]`, 'a second press launches nothing')
    assert.equal(v.wallet(Y).kudos, pay)
    // two presses before the first is answered pay once
    await v.kudos.addCargo(X, 10, 0, 10)
    now.now += late
    await v.launchAll(Y, 2)
    assert.equal(v.wallet(Y).kudos, pay + 10 * KUDOS.perFed, 'a double press is one launch')
    // cows a pilot's results screen is still waiting to feed are theirs: the dock leaves them
    await v.kudos.addCargo(X, 12, 1, 12)
    await v.kudos.addCargo(Z, 4, 0, 4)
    await v.launchAll(Y)
    assert.equal(v.said(Y).at(-1), 'Those cows are from a round another pilot is about to feed. Play a round to catch your own.')
    assert.equal(v.last('penState').cows, 16, 'nothing is taken')
    assert.equal(v.wallet(Y).kudos, pay + 10 * KUDOS.perFed)
    // the pilot who caught them can launch their own from the dock instead (they went back to the ship without feeding)
    await v.launchAll(X)
    assert.equal(fed(X), `[${answer(12, 1, 11 + GOLDEN.multiplier)}]`, 'their own round, golden cow and all, and not the other pilot\'s')
    assert.equal([v.last('penState').cows, v.last('penState').rare].join(), '4,0')
    await v.feed(X)
    assert.equal(JSON.stringify(v.last('cowsFed', X)), answer(0, 0, 0), 'which leaves their results screen nothing to feed: no cow is paid twice')
    await v.feed(Z)
    assert.equal(JSON.stringify(v.last('cowsFed', Z)), answer(4, 0, 4 * KUDOS.perFed), 'and the other pilot\'s round is fed whole')
    // a cow carried by hand is out of the bay: it is not launched from the dock, and still pays ten
    await v.kudos.addCargo(Z, 3, 0, 3)
    now.now += late
    await v.pickup(Z)
    await v.launchAll(Y)
    assert.equal(JSON.stringify(v.last('cargoFed', Y)), answer(2, 0, 2 * KUDOS.perFed), 'two of the three: the third is in somebody\'s hands')
  }
  console.log('PASS: LAUNCH ALL COWS feeds the cargo bay in one press, pays one kudos a cow, once, counts for the day and the story, and leaves alone the cows another pilot\'s results screen is waiting to feed')
})().catch((error) => { console.error(error); process.exitCode = 1 })
