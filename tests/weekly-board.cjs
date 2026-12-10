// The weekly leaderboard (src/server/leaderboardServer.ts): a new board every Monday 00:00 UTC,
// last week's best kept as champion, crew ranks beside names, golden cows clamped. Every round handed
// in is answered with where that pilot stands this week and what the round paid, and is checked
// against the ship that wallet has fitted.
const assert = require('node:assert/strict')
const { sandbox, flush } = require('./lib/load.cjs')
const { RULESET, KUDOS, MAX_ACTIVATIONS } = sandbox().load('src/shared/gameConfig.ts')

const DAY = 86400000
const wednesday = Date.UTC(2026, 11, 9, 12) // week of Monday 7 December 2026
const nextMonday = Date.UTC(2026, 11, 14)
const wallet = (n) => '0x' + String(n).repeat(40)

;(async () => {
  let now = wednesday
  const saved = new Map()
  // what is already in storage: rounds saved before the board was weekly (no `week` field)
  saved.set('cowLeaderboard', JSON.stringify([
    { address: wallet(7), name: 'Old Timer', score: 5000, cows: 30, ruleset: RULESET, at: wednesday - 21 * DAY },
    { address: wallet(8), name: 'Last Week', score: 900, cows: 8, ruleset: RULESET, at: wednesday - 7 * DAY },
    { address: wallet(8), name: 'Last Week', score: 700, cows: 7, ruleset: RULESET, at: wednesday - 6 * DAY },
    { address: wallet(9), name: 'This Week', score: 400, cows: 4, ruleset: RULESET, at: wednesday - DAY },
    { address: wallet(6), name: 'Other Rules', score: 9000, cows: 50, ruleset: RULESET - 1, at: wednesday - DAY }
  ]))
  const handlers = {}
  const sent = []
  const cargo = []
  const pay = []
  const ranks = { [wallet(1)]: 3 }
  // wallet 5 has every part fitted; everyone else flies the stock ship
  const ships = { [wallet(5)]: [3, 3, 3, 3] }
  let system
  const { load } = sandbox({ Date: class extends Date { static now() { return now } } })
  load('src/server/leaderboardServer.ts', {
    '@dcl/sdk/ecs': { engine: { addSystem: (f) => (system = f) } },
    '@dcl/sdk/server': { Storage: { get: async (k) => saved.get(k), set: async (k, v) => { saved.set(k, v); return true } } },
    '../shared/crew': 'src/shared/crew.ts',
    '../shared/gameConfig': 'src/shared/gameConfig.ts',
    '../shared/ship': 'src/shared/ship.ts',
    './gameConfig': 'src/shared/gameConfig.ts',
    '../shared/messages': { room: { onMessage: (name, f) => (handlers[name] = f), send: (name, data, to) => sent.push({ name, data, to }) } },
    './kudosServer': { addCargo: async (address, cows, rare, kudos) => { cargo.push({ address, cows, rare }); pay.push(kudos); return kudos }, crewRank: async (address) => ranks[address] ?? 0, shipOf: async (address) => ships[address] ?? [0, 0, 0, 0] },
    './names': { rememberName() {} }
  }).initLeaderboardServer()
  await flush()
  const board = () => sent.filter((m) => m.name === 'leaderboard').at(-1).data
  const names = () => board().entries.map((e) => e.name).join(',')
  /** the last answer to this wallet about its place, and nobody else's */
  const standing = (who) => sent.filter((m) => m.name === 'standing' && m.to && m.to.to[0] === who).at(-1)?.data

  // ---- only this week is on the board; last week's best is the champion ----
  handlers.leaderboardGet({ v: 1 }, { from: wallet(1) })
  await flush()
  assert.equal(names(), 'This Week', 'rounds from earlier weeks and other rulesets are off the board')
  assert.equal(board().champion, 'Last Week')
  assert.equal(board().championScore, 900, "the champion is last week's best round, not a round from weeks ago")
  assert.equal(JSON.stringify(standing(wallet(1))), JSON.stringify({ place: 0, pilots: 1, best: 0, ahead: '', aheadScore: 0, paid: 0 }), 'asking for the board says where you stand: not on it yet')

  // ---- a round this week: on the board with the pilot's crew rank, cows into the cargo bay ----
  now += 200000
  handlers.scoreSubmit({ score: 1300, cows: 10, rare: 9, attempts: 20, ruleset: RULESET, name: 'Ace' }, { from: wallet(1) })
  await flush()
  assert.equal(names(), 'Ace,This Week')
  assert.equal(board().entries[0].rank, 3, 'the crew rank rides along with the name')
  assert.equal(board().entries[1].rank, 0)
  assert.equal(JSON.stringify(cargo.at(-1)), JSON.stringify({ address: wallet(1), cows: 10, rare: 2 }), 'no round brings home more golden cows than a round can hold')
  assert.equal(pay.at(-1), 10 * KUDOS.perCatch, 'and the round is paid for every cow in it')
  assert.equal(JSON.stringify(standing(wallet(1))), JSON.stringify({ place: 1, pilots: 2, best: 1300, ahead: '', aheadScore: 0, paid: 10 * KUDOS.perCatch }), 'the answer to the round: first of two, and what it paid')
  now += 200000
  handlers.scoreSubmit({ score: 300, cows: 3, rare: 3, attempts: 5, ruleset: RULESET, name: 'Ace' }, { from: wallet(1) })
  await flush()
  assert.equal(cargo.at(-1).rare, 2)
  assert.equal(cargo.at(-1).cows, 3, 'a worse round still fills the cargo bay')
  assert.equal(board().entries[0].score, 1300, 'but only the best round of the week is shown')
  assert.equal(standing(wallet(1)).best, 1300, 'the standing keeps the best round')
  assert.equal(standing(wallet(1)).paid, 3 * KUDOS.perCatch, 'and a worse round is still paid')
  now += 200000
  handlers.scoreSubmit({ score: 100, cows: 1, rare: 5, attempts: 2, ruleset: RULESET, name: 'Ace' }, { from: wallet(1) })
  await flush()
  assert.equal(cargo.at(-1).rare, 1, 'golden cows are cows: never more golden than caught')
  now += 200000
  const before = cargo.length
  handlers.scoreSubmit({ score: 99999, cows: 3, rare: 0, attempts: 5, ruleset: RULESET, name: 'Cheat' }, { from: wallet(2) })
  await flush()
  assert.equal(cargo.length, before, 'an impossible round is ignored')
  assert.equal(JSON.stringify(standing(wallet(2))), JSON.stringify({ place: 0, pilots: 2, best: 0, ahead: '', aheadScore: 0, paid: 0 }), 'and answered: not on the board, nothing paid')
  const stored = JSON.parse(saved.get('cowLeaderboard'))
  assert.ok(!stored.some((e) => e.name === 'Old Timer'), 'rounds older than last week are dropped from storage')
  assert.ok(stored.every((e) => Number.isFinite(e.week)), 'every stored round knows its week')

  // ---- Monday 00:00 UTC: a new board, without anyone asking ----
  now = nextMonday - 5000
  system(11)
  await flush()
  assert.equal(names(), 'Ace,This Week', 'still Sunday night')
  const count = sent.length
  now = nextMonday + 1000
  system(11)
  await flush()
  assert.ok(sent.length > count, 'the new week is broadcast to everyone')
  assert.equal(sent.at(-1).to, undefined)
  assert.equal(board().entries.length, 0, 'the board starts again')
  assert.equal(board().champion, 'Ace')
  assert.equal(board().championScore, 1300, "and last week's winner is the reigning champion")

  // ---- the same pilot starts from nothing in the new week ----
  now += 200000
  handlers.scoreSubmit({ score: 200, cows: 2, rare: 0, attempts: 3, ruleset: RULESET, name: 'Ace' }, { from: wallet(1) })
  await flush()
  assert.equal(names(), 'Ace')
  assert.equal(board().entries[0].score, 200, "last week's score does not carry over")
  assert.equal(board().championScore, 1300)
  console.log('PASS: the leaderboard resets on Monday 00:00 UTC, keeps a champion, shows crew ranks and clamps golden cows')

  // ---- where a pilot stands: the place, how many are flying, and who is one place up ----
  now += 200000
  handlers.scoreSubmit({ score: 500, cows: 5, rare: 0, attempts: 5, ruleset: RULESET, name: 'Bess' }, { from: wallet(3) })
  await flush()
  assert.equal(names(), 'Bess,Ace')
  assert.equal(JSON.stringify(standing(wallet(3))), JSON.stringify({ place: 1, pilots: 2, best: 500, ahead: '', aheadScore: 0, paid: 5 * KUDOS.perCatch }))
  assert.equal(standing(wallet(1)).place, 1, 'nobody is told about a round that was not theirs')
  now += 200000
  handlers.scoreSubmit({ score: 100, cows: 1, rare: 0, attempts: 1, ruleset: RULESET, name: 'Ace' }, { from: wallet(1) })
  await flush()
  assert.equal(JSON.stringify(standing(wallet(1))), JSON.stringify({ place: 2, pilots: 2, best: 200, ahead: 'Bess', aheadScore: 500, paid: KUDOS.perCatch }), 'second of two, 300 behind Bess, on the best round of the week')
  handlers.leaderboardGet({ v: 1 }, { from: wallet(1) })
  await flush()
  assert.equal(JSON.stringify(standing(wallet(1))), JSON.stringify({ place: 2, pilots: 2, best: 200, ahead: 'Bess', aheadScore: 500, paid: 0 }), 'asking again says the same and pays nothing')
  assert.ok(sent.filter((m) => m.name === 'standing').every((m) => m.to && m.to.to.length === 1), 'a standing is sent to one pilot, never to everyone')
  console.log('PASS: every round and every request for the board is answered, to that pilot only, with their place, the pilot one place up and what the round paid')

  // ---- the pay is for no more cows than the time allows ----
  handlers.leaderboardGet({ v: 1 }, { from: wallet(4) })
  await flush()
  now += 10000
  handlers.scoreSubmit({ score: 6000, cows: 30, rare: 0, attempts: 4, ruleset: RULESET, name: 'Hasty' }, { from: wallet(4) })
  await flush()
  assert.equal(cargo.at(-1).cows, 30, 'thirty cows ten seconds after arriving are taken')
  assert.equal(pay.at(-1), 10 * KUDOS.catchRate * KUDOS.perCatch, 'and paid as the twenty that ten seconds can hold')
  handlers.scoreSubmit({ score: 6000, cows: 30, rare: 0, attempts: 4, ruleset: RULESET, name: 'Stranger' }, { from: wallet(6) })
  await flush()
  assert.equal(pay.at(-1), 30 * KUDOS.perCatch, 'a wallet the server has no clock on (it restarted mid-visit) is paid in full')

  // ---- a fitted ship: its rounds are checked against its own limits ----
  const drops = MAX_ACTIVATIONS + 19
  const fitted = { score: 150 * 100, cows: 150, rare: 0, attempts: drops, ruleset: RULESET }
  handlers.leaderboardGet({ v: 1 }, { from: wallet(5) })
  handlers.leaderboardGet({ v: 1 }, { from: wallet(2) })
  await flush()
  now += 200000
  const taken = cargo.length
  handlers.scoreSubmit({ ...fitted, name: 'Stock' }, { from: wallet(2) })
  await flush()
  assert.equal(cargo.length, taken, `${drops} drops are more than a stock ship has time for: ignored`)
  handlers.scoreSubmit({ ...fitted, name: 'Fitted' }, { from: wallet(5) })
  await flush()
  assert.equal(cargo.at(-1).address, wallet(5), 'the same round from the wallet that has paid for the parts is taken')
  assert.equal(names().split(',')[0], 'Fitted')
  assert.equal(standing(wallet(5)).paid, 150 * KUDOS.perCatch)
  console.log('PASS: a round is paid a kudos a cow, for no more cows than its time could hold, and judged by the ship its wallet has fitted')
})().catch((error) => { console.error(error); process.exitCode = 1 })
