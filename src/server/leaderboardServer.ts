import { engine } from '@dcl/sdk/ecs'
import { Storage } from '@dcl/sdk/server'
import { GOLDEN, utcWeek } from '../shared/crew'
import { dropSeconds, plausibleRound, roundPay, RULESET, type Tune } from '../shared/gameConfig'
import { room } from '../shared/messages'
import { tuneFor } from '../shared/ship'
import { addCargo, crewRank, shipOf } from './kudosServer'
import { rememberName } from './names'

/**
 * Cow game leaderboard: best round per wallet this week for the current ruleset, top ten,
 * kept in scene storage so it survives server restarts. The board starts again every Monday
 * at 00:00 UTC; last week's best round stays on show as the reigning champion. The round is
 * simulated on the client, so this is a community board, not verified competition: the server
 * only rejects rounds that are impossible under the ruleset for the ship that wallet has paid
 * for (too many drops, more cows than the drops could lift, points that do not match cows:
 * plausibleRound in src/shared/gameConfig.ts, with the tune from src/shared/ship.ts).
 *
 * Every round that is taken is also paid: kudos for each cow abducted (roundPay), whether or
 * not it is the pilot's best of the week.
 */
const STORAGE_KEY = 'cowLeaderboard'
const KEEP = 10
/** rounds kept per week; only the top KEEP are shown */
const KEEP_PER_WEEK = 100

interface Entry {
  address: string
  name: string
  score: number
  cows: number
  ruleset: number
  at: number
  /** utcWeek of the round; rounds saved before the weekly board take the week of `at` */
  week: number
  /** crew rank when the round was scored (src/shared/crew.ts) */
  rank?: number
}

let entries: Entry[] = []
let loaded = false

async function load() {
  try {
    const saved = await Storage.get<string>(STORAGE_KEY)
    if (saved) {
      entries = (JSON.parse(saved) as Partial<Entry>[]).map((e) => {
        const entry = { cows: 0, ruleset: 0, at: 0, ...e } as Entry
        if (!Number.isFinite(entry.week)) entry.week = utcWeek(entry.at)
        return entry
      })
    }
  } catch (error) {
    console.log(`[Cows] leaderboard load failed: ${String(error)}`)
  }
  loaded = true
  console.log(`[Cows] leaderboard loaded, ${entries.length} entries`)
}

async function save() {
  try {
    await Storage.set(STORAGE_KEY, JSON.stringify(entries))
  } catch (error) {
    console.log(`[Cows] leaderboard save failed: ${String(error)}`)
  }
}

function sortEntries() {
  entries.sort((a, b) => b.score - a.score || b.cows - a.cows || a.at - b.at)
}

/** This week's top rounds and last week's best. `entries` is kept sorted best first. */
function publicBoard(now = Date.now()) {
  const week = utcWeek(now)
  const champion = entries.find((e) => e.ruleset === RULESET && e.week === week - 1)
  return {
    entries: entries
      .filter((e) => e.ruleset === RULESET && e.week === week)
      .slice(0, KEEP)
      .map((e) => ({ name: e.name, score: e.score, cows: e.cows, rank: e.rank ?? 0 })),
    champion: champion ? champion.name : '',
    championScore: champion ? champion.score : 0
  }
}

/** Where one wallet stands this week: its place (1 is first, 0 when it has no round on the board), and who is one place above. */
function standing(address: string, now = Date.now()) {
  const week = utcWeek(now)
  const board = entries.filter((e) => e.ruleset === RULESET && e.week === week)
  const at = board.findIndex((e) => e.address === address)
  const ahead = at > 0 ? board[at - 1] : undefined
  return { place: at + 1, pilots: board.length, best: at >= 0 ? board[at].score : 0, ahead: ahead ? ahead.name : '', aheadScore: ahead ? ahead.score : 0 }
}

/** Rounds older than last week are no longer shown anywhere; each week keeps its best KEEP_PER_WEEK. */
function prune(now = Date.now()) {
  const week = utcWeek(now)
  const kept: Record<number, number> = {}
  entries = entries.filter((e) => {
    if (e.week < week - 1) return false
    kept[e.week] = (kept[e.week] ?? 0) + 1
    return kept[e.week] <= KEEP_PER_WEEK
  })
}

function cleanName(name: string) {
  const trimmed = name.replace(/[^\x20-\x7e]/g, '').trim().slice(0, 20)
  return trimmed || 'Visitor'
}

/**
 * When each wallet was last heard from at a round boundary: its first board request after
 * arriving, then every accepted round. A round cannot hold more drops than fit in the time since.
 */
const roundStart = new Map<string, number>()
/** Shortest time one drop takes on this ship (a tap: charge, active, cooldown), with a little slack for message jitter. */
const dropMs = (tune: Tune) => dropSeconds(tune) * 1000 * 0.9

/** False when `attempts` drops could not have been made since this wallet's last round boundary. */
function inTime(since: number | undefined, attempts: number, at: number, tune: Tune) {
  // Never seen (the server restarted mid-visit): nothing to measure against, so the round stands.
  if (since === undefined) return true
  return at - since >= (attempts - 1) * dropMs(tune)
}

/** A round handed in. Every outcome is answered with where the pilot stands and what the round paid. */
async function submit(data: { score: number; cows: number; rare: number; attempts: number; ruleset: number; name: string }, from: string) {
  const address = from.toLowerCase()
  const tell = (paid = 0) => room.send('standing', { ...standing(address), paid }, { to: [from] })
  const score = Math.floor(Number(data.score))
  const cows = Math.floor(Number(data.cows))
  const attempts = Math.floor(Number(data.attempts))
  // checked against the ship this wallet has paid for, not one the client says it flew
  const tune = tuneFor(await shipOf(address))
  if (data.ruleset !== RULESET || !plausibleRound(score, cows, attempts, tune)) {
    console.log(`[Cows] ignored round from ${address}: score ${String(data.score)} cows ${String(data.cows)} attempts ${String(data.attempts)} ruleset ${String(data.ruleset)}`)
    return tell()
  }
  const at = Date.now()
  const since = roundStart.get(address)
  if (!inTime(since, attempts, at, tune)) {
    console.log(`[Cows] ignored round from ${address}: ${attempts} drops in ${Math.round((at - (since ?? at)) / 1000)} s`)
    return tell()
  }
  roundStart.set(address, at)
  // Golden cows change what a cow is worth in kudos, never the score, so a wrong count only
  // ever costs the sender: it is clamped to what one round can hold.
  const rare = Math.max(0, Math.min(cows, GOLDEN.perRound, Math.floor(Number(data.rare)) || 0))
  // Every plausible round is paid and feeds the cargo bay, best round or not. The pay is for
  // no more cows than the time since the last round could hold.
  const paid = await addCargo(address, cows, rare, roundPay(cows, since === undefined ? undefined : (at - since) / 1000))
  const name = cleanName(data.name)
  rememberName(address, name)
  const week = utcWeek(at)
  let entry = entries.find((e) => e.address === address && e.ruleset === RULESET && e.week === week)
  if (entry) {
    entry.name = name
    if (score < entry.score || (score === entry.score && cows <= entry.cows)) {
      room.send('leaderboard', publicBoard(), { to: [from] })
      return tell(paid)
    }
    entry.score = score
    entry.cows = cows
    entry.at = at
  } else {
    entry = { address, name, score, cows, ruleset: RULESET, at, week }
    entries.push(entry)
  }
  sortEntries()
  prune(at)
  console.log(`[Cows] ${name} (${address}) scored ${score} with ${cows} cows (${rare} golden) in ${attempts} drops`)
  void save()
  room.send('leaderboard', publicBoard())
  tell(paid)
  // the crew rank shown beside the name; the wallet may still be loading
  const scored = entry
  void crewRank(address).then((rank) => {
    if (scored.rank === rank) return
    scored.rank = rank
    void save()
    room.send('leaderboard', publicBoard())
  })
}

export function initLeaderboardServer() {
  void load()

  room.onMessage('leaderboardGet', (_data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    if (!roundStart.has(address)) roundStart.set(address, Date.now())
    // Not loaded yet: say nothing, so the client asks again instead of showing an empty board.
    if (!loaded) return
    room.send('leaderboard', publicBoard(), { to: [context.from] })
    room.send('standing', { ...standing(address), paid: 0 }, { to: [context.from] })
  })

  room.onMessage('scoreSubmit', (data, context) => {
    if (!context || !loaded) return
    void submit(data, context.from)
  })

  // Monday 00:00 UTC: everyone looking at the board sees it start again without having to ask.
  let shownWeek = utcWeek(Date.now())
  let sinceCheck = 0
  engine.addSystem((dt) => {
    sinceCheck += dt
    if (sinceCheck < 10) return
    sinceCheck = 0
    const week = utcWeek(Date.now())
    if (!loaded || week === shownWeek) return
    shownWeek = week
    prune()
    void save()
    room.send('leaderboard', publicBoard())
  })
}
