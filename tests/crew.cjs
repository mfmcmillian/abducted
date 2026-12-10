// What kudos are for and the ship's day (src/shared/crew.ts): calendar, ranks, draw odds, daily target.
const assert = require('node:assert/strict')
const { sandbox } = require('./lib/load.cjs')
const c = sandbox().load('src/shared/crew.ts')

// ---- UTC calendar: days turn at 00:00 UTC, weeks on Monday 00:00 UTC ----
const monday = Date.UTC(2026, 11, 7) // Monday 7 December 2026
assert.equal(new Date(monday).getUTCDay(), 1)
assert.equal(c.utcDay(monday), c.utcDay(monday + c.DAY_MS - 1), 'one day until the last millisecond')
assert.equal(c.utcDay(monday + c.DAY_MS), c.utcDay(monday) + 1)
assert.equal(c.utcWeek(monday - 1) + 1, c.utcWeek(monday), 'a new week starts on Monday 00:00 UTC')
for (let d = 0; d < 7; d++) assert.equal(c.utcWeek(monday + d * c.DAY_MS + 12 * 3600000), c.utcWeek(monday), 'Monday to Sunday is one week')
assert.equal(c.utcWeek(monday + 7 * c.DAY_MS), c.utcWeek(monday) + 1)
assert.equal(c.secondsToNextDay(monday), 86400)
assert.equal(c.secondsToNextDay(monday + c.DAY_MS - 1000), 1)
assert.equal(c.secondsToNextWeek(monday), 7 * 86400)
assert.equal(c.secondsToNextWeek(monday + 7 * c.DAY_MS - 1000), 1)
assert.equal(c.formatLong(59), '59s')
assert.equal(c.formatLong(3725), '1h 02m')
assert.equal(c.formatLong(90000), '1d 1h')
assert.equal(c.formatLong(600), '10m')
assert.equal(c.formatLong(-5), '0s')
console.log('PASS: the ship keeps UTC days and Monday weeks')

// ---- ranks: lifetime kudos earned, never lowered by spending ----
assert.equal(c.CREW_RANKS[0].at, 0)
for (let i = 1; i < c.CREW_RANKS.length; i++) assert.ok(c.CREW_RANKS[i].at > c.CREW_RANKS[i - 1].at, 'ranks climb')
assert.equal(c.rankFor(0), 0)
assert.equal(c.rankFor(99), 0)
assert.equal(c.rankFor(100), 1)
assert.equal(c.rankFor(1e9), c.CREW_RANKS.length - 1)
assert.equal(c.toNextRank(0), 100)
assert.equal(c.toNextRank(60), 40)
assert.equal(c.toNextRank(1e9), 0, 'nothing left to earn at the top')
// the first promotion comes inside a first session: ten ordinary cows, or two golden ones
assert.ok(c.CREW_RANKS[1].at <= 100)

// ---- draw odds: one ticket for turning up, one more per rank ----
assert.equal(c.drawTickets(0), 1)
assert.equal(c.drawTickets(3), 4)
assert.equal(c.drawTickets(99), c.CREW_RANKS.length, 'a made-up rank buys nothing extra')
assert.equal(c.drawTickets(-4), 1)
assert.equal(c.pickWeighted([], 0.5), -1)
assert.equal(c.pickWeighted([0, 0], 0.5), -1)
assert.equal(c.pickWeighted([1, 3], 0), 0)
assert.equal(c.pickWeighted([1, 3], 0.2499), 0)
assert.equal(c.pickWeighted([1, 3], 0.25), 1)
assert.equal(c.pickWeighted([1, 3], 1), 1, 'a roll of exactly 1 still lands on someone')
const wins = [0, 0]
for (let i = 0; i < 4000; i++) wins[c.pickWeighted([1, 3], (i + 0.5) / 4000)]++
assert.equal(wins[0], 1000)
assert.equal(wins[1], 3000, 'three tickets win three times as often as one')
console.log('PASS: ranks come from lifetime kudos and weight the draw')

// ---- golden cows and the hole call are worth it but bounded ----
assert.ok(c.GOLDEN.multiplier > 1 && c.GOLDEN.perRound >= 1 && c.GOLDEN.appearAt.length === c.GOLDEN.perRound)
for (const at of c.GOLDEN.appearAt) assert.ok(at < 180 && at - c.GOLDEN.seconds > 5, 'a golden cow turns up inside the round and can be caught before it ends')
assert.ok(c.HOLE_CALL.multiplier > 1 && c.HOLE_CALL.cost > 0)
// At the fewest cows a call is allowed for, the extra pay only just covers the cost even if every
// cow out there is the caller's own. It starts to pay when more of the crew has cows floating.
assert.ok(c.HOLE_CALL.minFloating * 10 * (c.HOLE_CALL.multiplier - 1) <= c.HOLE_CALL.cost, 'a call at the minimum is no profit for one player alone')

// ---- the ship's day ----
const D = c.DAILY
const day = 20000
let record = c.freshDay(day)
assert.equal(c.feedDay(record, 'a', 'Ann', 0), false, 'nothing fed, nothing counted')
assert.equal(record.fed, 0)
assert.equal(c.feedDay(record, 'a', 'Ann', D.target - 5), false)
assert.equal(c.feedDay(record, 'b', 'Bob', 4), false)
assert.equal(record.paid, false)
assert.equal(c.liveStreak(record), 0)
assert.equal(c.feedDay(record, 'b', 'Bob', 3), true, 'the feeding that crosses the target says so')
assert.equal(record.paid, true)
assert.equal(record.streak, 1)
assert.equal(record.lastDone, day)
assert.equal(c.feedDay(record, 'c', 'Cy', D.target), false, 'and it is reached only once a day')
assert.equal(record.fed, D.target + 2 + D.target)
let board = c.dayBoard(record)
assert.equal(board.length, 3)
assert.equal(board[0].name, 'Cy')
assert.equal(board[1].name, 'Ann')
assert.equal(board[2].cows, 7, 'each crew member is listed with what they fed')
assert.equal(c.dayBoard(record, 2).length, 2)
assert.equal(c.rollDay(record, day), record, 'the same day keeps its record')

// next day: counts start again, yesterday's streak is still alive
record = c.rollDay(record, day + 1)
assert.equal(record.fed, 0)
assert.equal(record.paid, false)
assert.equal(Object.keys(record.crew).length, 0)
assert.equal(c.liveStreak(record), 1)
assert.equal(c.feedDay(record, 'a', 'Ann', D.target), true)
assert.equal(record.streak, 2, 'two days running')
// a day is missed: the streak is over, and the next target starts a new one
record = c.rollDay(record, day + 3)
assert.equal(c.liveStreak(record), 0)
assert.equal(record.streak, 0)
assert.equal(c.feedDay(record, 'a', 'Ann', D.target + 9), true)
assert.equal(record.streak, 1)
// a crowd cannot grow the record without limit
record = c.freshDay(day + 4)
for (let i = 0; i < D.maxCrew + 50; i++) c.feedDay(record, 'w' + i, 'W', 1)
assert.equal(Object.keys(record.crew).length, D.maxCrew)
assert.equal(record.fed, D.maxCrew + 50, 'every cow still counts towards the target')
console.log('PASS: the daily target counts the whole crew, pays once, resets, and keeps a streak')
