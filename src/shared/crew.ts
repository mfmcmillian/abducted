/**
 * What kudos are for, and the ship's day. No SDK imports: the server, the client and the tests
 * all load this file.
 *
 * Kudos are earned twice: 1 for every cow a round abducts (KUDOS.perCatch in gameConfig.ts),
 * and the larger part when the black hole (or a raider) takes a cow you launched. They buy ship
 * upgrades (ship.ts) and do four more things:
 *   1. crew rank    lifetime kudos earned (spending never lowers it) set your rank, shown on
 *                   the leaderboard, the crew board and the dock
 *   2. draw odds    a higher rank is more tickets in the five-minute wearable draw
 *   3. ship boost   spend kudos to call the black hole now; that pass pays everyone double
 *   4. wearables    two wearables can be claimed for kudos (configured on the server)
 */

// ---- UTC calendar ---------------------------------------------------------------------------

export const DAY_MS = 86400000
/** Whole days since the epoch, UTC. The ship's day turns over at 00:00 UTC. */
export const utcDay = (ms: number) => Math.floor(ms / DAY_MS)
/** Weeks start Monday 00:00 UTC (1 January 1970 was a Thursday, so week w starts on day 7w - 3). */
export const utcWeek = (ms: number) => Math.floor((utcDay(ms) + 3) / 7)
export const secondsToNextDay = (ms: number) => Math.max(0, Math.ceil(((utcDay(ms) + 1) * DAY_MS - ms) / 1000))
export const secondsToNextWeek = (ms: number) => Math.max(0, Math.ceil((((utcWeek(ms) + 1) * 7 - 3) * DAY_MS - ms) / 1000))

/** 3725 -> '1h 02m', 59 -> '59s', 90000 -> '1d 1h' */
export function formatLong(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60) < 10 ? '0' : ''}${Math.floor((s % 3600) / 60)}m`
  if (s >= 60) return `${Math.floor(s / 60)}m`
  return `${s}s`
}

// ---- crew ranks -----------------------------------------------------------------------------

export const CREW_RANKS: { name: string; at: number }[] = [
  { name: 'Deckhand', at: 0 },
  { name: 'Wrangler', at: 100 },
  { name: 'Rustler', at: 400 },
  { name: 'Abductor', at: 1200 },
  { name: 'Harvester', at: 3000 },
  { name: 'Event Horizon', at: 8000 }
]

/** Rank index for lifetime kudos earned. */
export function rankFor(earned: number) {
  let rank = 0
  for (let i = 0; i < CREW_RANKS.length; i++) if (earned >= CREW_RANKS[i].at) rank = i
  return rank
}

/** Kudos still to earn before the next rank, or 0 at the top. */
export function toNextRank(earned: number) {
  const rank = rankFor(earned)
  return rank + 1 < CREW_RANKS.length ? CREW_RANKS[rank + 1].at - earned : 0
}

/** Tickets in the wearable draw: one for turning up, one more per rank. */
export const drawTickets = (rank: number) => 1 + Math.max(0, Math.min(CREW_RANKS.length - 1, Math.floor(rank)))

/**
 * Pick one of `tickets.length` candidates, each holding tickets[i] tickets. `roll` is 0..1.
 * Returns the index, or -1 when nobody holds a ticket.
 */
export function pickWeighted(tickets: number[], roll: number) {
  let total = 0
  for (const n of tickets) total += Math.max(0, n)
  if (total <= 0) return -1
  let at = Math.min(0.999999, Math.max(0, roll)) * total
  for (let i = 0; i < tickets.length; i++) {
    at -= Math.max(0, tickets[i])
    if (at < 0) return i
  }
  return tickets.length - 1
}

// ---- golden cows ------------------------------------------------------------------------------

export const GOLDEN = {
  /** a golden cow pays this many times the kudos of an ordinary one */
  multiplier: 5,
  /** most a single pasture round can bring home; the server enforces it */
  perRound: 2,
  /** seconds left on the round clock when one turns up */
  appearAt: [125, 50],
  /** how long it stays golden before it is an ordinary cow again */
  seconds: 25
}

// ---- ship boost: call the black hole ------------------------------------------------------------

export const HOLE_CALL = {
  cost: 50,
  /** the hole arrives this many seconds after the call */
  seconds: 10,
  /** cows that must be floating for a call to be worth anything */
  minFloating: 5,
  /** no calls when the hole is this close anyway */
  minLeft: 25,
  /** a called pass pays every owner this many times the usual kudos */
  multiplier: 2
}

// ---- the ship's day: one shared target, reset at 00:00 UTC -----------------------------------------

export const DAILY = {
  /** cows the whole crew feeds the hole in one UTC day: about four rounds' worth, now that a round is fed in one go */
  target: 300,
  /** kudos to every wallet that fed at least one cow that day, paid when the target is reached */
  bonus: 100,
  /** names shown on the crew board */
  boardRows: 8,
  /** contributors remembered per day */
  maxCrew: 200
}

export interface DayRecord {
  day: number
  fed: number
  /** the bonus for this day has been paid */
  paid: boolean
  /** days in a row the target was reached, up to and including lastDone */
  streak: number
  lastDone: number
  /** everyone who fed the hole today; `paid` once they have had the day's bonus */
  crew: Record<string, { name: string; cows: number; rank?: number; paid?: boolean }>
}

export function freshDay(day: number, previous?: DayRecord): DayRecord {
  const kept = previous && previous.lastDone >= day - 1
  return { day, fed: 0, paid: false, streak: kept ? previous.streak : 0, lastDone: kept ? previous.lastDone : -1, crew: {} }
}

/** The record for `day`: the same one if it is still that day, a fresh one otherwise. */
export function rollDay(record: DayRecord | undefined, day: number): DayRecord {
  if (record && record.day === day) return record
  return freshDay(day, record)
}

/** The streak a visitor sees today: yesterday's run still counts until today is missed. */
export const liveStreak = (record: DayRecord) => (record.lastDone >= record.day - 1 ? record.streak : 0)

/**
 * `cows` fed by `owner`. Returns true when this is the feeding that reached the target. From
 * then on `record.paid` is set and everyone in `record.crew` is owed the bonus once, including
 * crew who feed their first cow of the day after the target was reached.
 */
export function feedDay(record: DayRecord, owner: string, name: string, cows: number): boolean {
  if (cows <= 0) return false
  const before = record.fed
  record.fed += cows
  const entry = record.crew[owner]
  if (entry) {
    entry.cows += cows
    if (name) entry.name = name
  } else if (Object.keys(record.crew).length < DAILY.maxCrew) record.crew[owner] = { name, cows }
  if (before >= DAILY.target || record.fed < DAILY.target || record.paid) return false
  record.paid = true
  record.streak = (record.lastDone === record.day - 1 ? record.streak : 0) + 1
  record.lastDone = record.day
  return true
}

/** Today's contributors, most cows first. */
export function dayBoard(record: DayRecord, rows = DAILY.boardRows) {
  return Object.keys(record.crew)
    .map((address) => ({ address, name: record.crew[address].name, cows: record.crew[address].cows, rank: record.crew[address].rank ?? 0 }))
    .sort((a, b) => b.cows - a.cows || (a.name < b.name ? -1 : 1))
    .slice(0, rows)
}
