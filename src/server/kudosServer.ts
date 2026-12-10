import { createClassificationPicker } from '../shared/classification'
const pickClassification = createClassificationPicker()
import { engine } from '@dcl/sdk/ecs'
import { Storage } from '@dcl/sdk/server'
import { GAME, KUDOS } from '../shared/gameConfig'
import { room } from '../shared/messages'
import { CREW_RANKS, DAILY, dayBoard, DayRecord, feedDay, freshDay, GOLDEN, HOLE_CALL, liveStreak, rankFor, rollDay, utcDay } from '../shared/crew'
import { partCost, roman, SHIP, SHIP_PARTS, shipLevels, ShipRecord } from '../shared/ship'
import { storyOf, storyStep, StoryEvent, StoryState } from '../shared/story'
import { nameOf } from './names'

/**
 * The kudos loop, server side.
 *
 *   pasture round (validated by the leaderboard server) -> KUDOS for every cow abducted, and the cows join the SHARED HERD in the cargo bay
 *   cowsFeed, from the round's results screen           -> that round's cows leave the herd for the black hole at once: perFed KUDOS each
 *   or, by hand, for a cow left in the cargo bay:
 *   cowPickup                                           -> one herd cow is carried by that player (everyone sees it)
 *   cowLaunch                                           -> the carried cow becomes a FLOATING cow owned by the launcher
 *   black hole every holePeriodSeconds                   -> every floating cow is swallowed, owner gets perCow KUDOS
 *
 * On top of that (src/shared/crew.ts): golden cows pay more, lifetime kudos earned set a crew
 * rank, the whole crew shares one daily target that resets at 00:00 UTC, and anyone can spend
 * kudos to call the black hole early for a double-pay pass, or on parts for their ship
 * (src/shared/ship.ts), which change the rounds they fly from then on. Each wallet also has its own place
 * in the story (src/shared/story.ts), moved on here by the same events.
 *
 * Per-wallet numbers live in player storage, the herd and the floating list in scene storage,
 * so all survive a server restart. Kudos can only be minted by the black hole and by a plausible
 * round, cows can only enter the herd from a plausible round, a launch is refused unless you
 * are carrying one, and only the cows of a wallet's own last round can be fed from the screen.
 */
const PLAYER_KEY = 'kudos'
const FLOATING_KEY = 'floatingCows'
const COSMOS_KEY = 'cosmos'
const HERD_KEY = 'herd'
const DAY_KEY = 'shipDay'
const TAU = Math.PI * 2
const RING_INNER = 43 // layout.ts SPACE_RADIUS; keep in sync
const LAUNCHER_AZ = Math.atan2(13, -18) // layout.ts LAUNCHER relative to CENTER; cows fly roughly that way

export interface Wallet {
  tutorialComplete?: boolean
  tutorialCowGranted?: boolean
  kudos: number
  cargo: number
  launched: number
  lifetime: number
  /** when the free cows were last beamed in (ms epoch) */
  freeAt?: number
  /** lifetime kudos earned; spending never lowers it. Wallets from before ranks start at their balance. */
  earned?: number
  /** UTC day of `dayFed` */
  day?: number
  /** cows this wallet fed the hole on `day` */
  dayFed?: number
  /** ids of the kudos claims this wallet has been sent (src/server/claimServer.ts) */
  claimed?: string[]
  /** a claim that was paid for and whose delivery is not confirmed yet */
  claimPending?: { id: string; cost: number; at: number }
  /** story mode: chapters filed and the count towards the open one (src/shared/story.ts) */
  story?: StoryState
  /** ship upgrades: level by part id (src/shared/ship.ts); a wallet without it flies the stock ship */
  ship?: ShipRecord
}

interface Floating {
  id: number
  owner: string
  rare: boolean
  rho: number
  phi: number
  y: number
}

const wallets = new Map<string, Wallet>()
let floating: Floating[] = []
let nextId = 1
let holeIn = KUDOS.holePeriodSeconds
let loaded = false

/** The shared herd: cows waiting in the cargo bay (pen + hold), and who is carrying one. */
let herd = 0
/** how many of the herd are golden */
let rareHerd = 0
let herdFreeAt = 0
const carriers = new Map<string, number>() // address -> ms epoch when picked up
const rareCarriers = new Set<string>() // carriers whose cow is golden

async function loadHerd() {
  try {
    const saved = await Storage.get<string>(HERD_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as { herd?: number; rare?: number }
      herd = Math.max(0, parsed.herd ?? 0)
      rareHerd = Math.max(0, Math.min(herd, parsed.rare ?? 0))
    }
  } catch (error) {
    console.log(`[Kudos] herd load failed: ${String(error)}`)
  }
  console.log(`[Kudos] herd ${herd} (${rareHerd} golden)`)
}

async function saveHerd() {
  try {
    await Storage.set(HERD_KEY, JSON.stringify({ herd, rare: rareHerd }))
  } catch (error) {
    console.log(`[Kudos] herd save failed: ${String(error)}`)
  }
}

function sendPen(to?: string) {
  const data = { cows: herd, rare: Math.max(0, Math.min(herd, rareHerd)), carriers: [...carriers.keys()], rareCarriers: [...rareCarriers] }
  if (to) room.send('penState', data, { to: [to] })
  else room.send('penState', data)
}

/** The ship's day: one target the whole crew feeds, reset at 00:00 UTC. */
let shipDay: DayRecord = freshDay(utcDay(Date.now()))

async function loadDay() {
  try {
    const saved = await Storage.get<string>(DAY_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<DayRecord>
      if (Number.isFinite(parsed.day)) shipDay = { ...freshDay(parsed.day as number), ...parsed, crew: parsed.crew ?? {} } as DayRecord
    }
  } catch (error) {
    console.log(`[Kudos] ship day load failed: ${String(error)}`)
  }
  shipDay = rollDay(shipDay, utcDay(Date.now()))
  console.log(`[Kudos] ship day ${shipDay.day}: ${shipDay.fed}/${DAILY.target} fed, streak ${liveStreak(shipDay)}`)
}

async function saveDay() {
  try {
    await Storage.set(DAY_KEY, JSON.stringify(shipDay))
  } catch (error) {
    console.log(`[Kudos] ship day save failed: ${String(error)}`)
  }
}

function sendDay(to?: string) {
  const data = {
    day: shipDay.day,
    target: DAILY.target,
    fed: shipDay.fed,
    done: shipDay.fed >= DAILY.target,
    streak: liveStreak(shipDay),
    bonus: DAILY.bonus,
    crew: dayBoard(shipDay).map((c) => ({ name: c.name || nameOf(c.address), cows: c.cows, rank: c.rank }))
  }
  if (to) room.send('shipDay', data, { to: [to] })
  else room.send('shipDay', data)
}

/** Midnight UTC: yesterday's count is put away and everyone is told the new day has started. */
function turnDay() {
  const today = utcDay(Date.now())
  if (shipDay.day === today) return
  shipDay = rollDay(shipDay, today)
  void saveDay()
  sendDay()
}

/**
 * The target is reached: everyone who fed the hole today is paid the bonus, once each. The
 * paid marks are stored before any kudos move, so a restart half way through can leave someone
 * unpaid but can never pay anyone twice.
 */
async function payDayBonus(record: DayRecord) {
  const due = Object.keys(record.crew).filter((address) => !record.crew[address].paid)
  if (!due.length) return
  for (const address of due) record.crew[address].paid = true
  await saveDay()
  for (const address of due) {
    const entry = record.crew[address]
    const w = await wallet(address)
    w.kudos += DAILY.bonus
    w.earned = (w.earned ?? 0) + DAILY.bonus
    entry.rank = rankFor(w.earned)
    tellStory(w, { kudos: DAILY.bonus })
    await saveWallet(address, w)
    console.log(`[Kudos] ${address} +${DAILY.bonus} (daily target)`)
    sendState(address, w, `Daily target reached: the crew fed ${DAILY.target} cows. +${DAILY.bonus} KUDOS for feeding the hole today.`)
  }
}

/** An empty bay (nobody carrying either) gets a couple of free cows, at most once per freeCowsEverySeconds. */
async function topUpFreeCows(): Promise<boolean> {
  // cows held for trainees do not count: nobody else can take them
  if (cowsFor('') > 0 || carriers.size > 0) return false
  const now = Date.now()
  if (now - herdFreeAt < KUDOS.freeCowsEverySeconds * 1000) return false
  herd += KUDOS.freeCows
  herdFreeAt = now
  await saveHerd()
  sendPen()
  return true
}

async function pickUp(address: string, wantRare: boolean) {
  if (carriers.has(address)) return sendPen(address)
  if (cowsFor(address) <= 0) {
    const w = await wallet(address)
    return sendState(address, w, herd > 0 ? 'These cows are held for new crew in training. Play the cow game to catch your own.' : 'The cargo bay is empty. Play the cow game to catch more cows.')
  }
  // a golden cow when one was asked for, or when golden ones are all that is left
  const rare = rareHerd > 0 && (wantRare || herd - rareHerd <= 0)
  herd -= 1
  if (rare) {
    rareHerd -= 1
    rareCarriers.add(address)
  }
  trainingHolds.delete(address)
  carryPaused.delete(address)
  carriers.set(address, Date.now())
  void saveHerd()
  sendPen()
}

/**
 * A carrier the ship takes off the deck (a round in the pasture, the Earth zoom) keeps their cow:
 * its carry clock stops while they are away and starts again from nothing when they are back.
 * A round is as long as the clock (GAME.roundSeconds, KUDOS.carrySeconds), so without this a cow
 * carried into the pod always wandered back to the pen in the last seconds of the round, said so
 * in the middle of it, and a golden one was then anyone's to take.
 * A pause ends by itself, for a client that leaves and never says it is back: a round and a minute
 * for its results, after which the clock runs as if the carrier had just landed.
 */
const CARRY_PAUSE_MS = (GAME.roundSeconds + 60) * 1000
const carryPaused = new Map<string, number>() // address -> ms epoch when the pause lapses
function pauseCarry(address: string, on: boolean) {
  if (!carriers.has(address)) return
  if (on) carryPaused.set(address, Date.now() + CARRY_PAUSE_MS)
  else if (carryPaused.delete(address)) carriers.set(address, Date.now())
}

/** Carried too long: the cow wanders back to the pen. */
function expireCarriers() {
  const now = Date.now()
  let changed = false
  for (const [address, at] of carriers) {
    const pausedUntil = carryPaused.get(address)
    if (pausedUntil !== undefined) {
      if (now < pausedUntil) continue
      carryPaused.delete(address)
      carriers.set(address, now)
      continue
    }
    if (now - at < KUDOS.carrySeconds * 1000) continue
    carriers.delete(address)
    herd += 1
    if (rareCarriers.delete(address)) rareHerd += 1
    changed = true
    void wallet(address).then((w) => {
      // a trainee who put their cow down still has one waiting for them
      if (w.tutorialCowGranted && !w.tutorialComplete && w.lifetime <= 0) holdTrainingCow(address)
      sendState(address, w, 'Your cow wandered back to the pen.')
    })
  }
  if (changed) {
    void saveHerd()
    sendPen()
  }
}

/** The shared cosmos (src/shared/cosmos.ts): every cow anyone has ever fed to the hole. */
let mass = 0

async function loadCosmos() {
  try {
    const saved = await Storage.get<string>(COSMOS_KEY)
    if (saved) mass = (JSON.parse(saved) as { mass?: number }).mass ?? 0
  } catch (error) {
    console.log(`[Kudos] cosmos load failed: ${String(error)}`)
  }
  console.log(`[Kudos] cosmos mass ${mass}`)
}

async function feedCosmos(cows: number) {
  if (cows <= 0) return
  mass += cows
  room.send('cosmos', { mass })
  try {
    await Storage.set(COSMOS_KEY, JSON.stringify({ mass }))
  } catch (error) {
    console.log(`[Kudos] cosmos save failed: ${String(error)}`)
  }
}

async function loadFloating() {
  try {
    const saved = await Storage.get<string>(FLOATING_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as { floating: Floating[]; nextId: number }
      // cows launched before golden cows existed have no `rare`
      floating = (parsed.floating ?? []).map((c) => ({ ...c, rare: !!c.rare }))
      nextId = parsed.nextId ?? floating.length + 1
    }
  } catch (error) {
    console.log(`[Kudos] floating load failed: ${String(error)}`)
  }
  console.log(`[Kudos] loaded, ${floating.length} cows floating`)
}

async function saveFloating() {
  try {
    await Storage.set(FLOATING_KEY, JSON.stringify({ floating, nextId }))
  } catch (error) {
    console.log(`[Kudos] floating save failed: ${String(error)}`)
  }
}

const walletLoads = new Map<string, Promise<Wallet>>()
function wallet(address: string): Promise<Wallet> {
  const cached = wallets.get(address)
  if (cached) return Promise.resolve(cached)
  const pending = walletLoads.get(address)
  if (pending) return pending
  const loading = loadWallet(address).finally(() => walletLoads.delete(address))
  walletLoads.set(address, loading)
  return loading
}
async function loadWallet(address: string): Promise<Wallet> {
  const cached = wallets.get(address)
  if (cached) return cached
  let w: Wallet = { kudos: 0, cargo: 0, launched: 0, lifetime: 0 }
  try {
    const saved = await Storage.player.get<string>(address, PLAYER_KEY)
    if (saved) w = { ...w, ...(JSON.parse(saved) as Partial<Wallet>) }
  } catch (error) {
    console.log(`[Kudos] wallet load failed for ${address}: ${String(error)}`)
  }
  // Wallets from before crew ranks: everything they hold was earned.
  if (w.earned === undefined) w.earned = w.kudos
  wallets.set(address, w)
  // cows saved under the old per-player cargo join the shared herd once
  if (w.cargo > 0) {
    herd += w.cargo
    w.cargo = 0
    await saveWallet(address, w)
    void saveHerd()
    sendPen()
  }
  return w
}

async function saveWallet(address: string, w: Wallet) {
  try {
    await Storage.player.set(address, PLAYER_KEY, JSON.stringify(w))
  } catch (error) {
    console.log(`[Kudos] wallet save failed for ${address}: ${String(error)}`)
  }
}

/**
 * Story mode: something this wallet did, counted towards its open chapter. Call it before the
 * wallet is saved, so the story is stored in the same write as whatever moved it. True when
 * the story changed.
 */
function tellStory(w: Wallet, event: StoryEvent) {
  const before = storyOf(w.story)
  // the chapter that asks for a ship part is met by one already fitted, whenever that was
  const told = shipLevels(w.ship).some((level) => level > 0) ? { ...event, fitted: Math.max(1, event.fitted ?? 0) } : event
  const { state, filed } = storyStep(before, told)
  if (state === before) return false
  w.story = state
  if (filed) console.log(`[Kudos] story: chapter ${state.chapter} filed (${filed.title})`)
  return true
}

function sendState(address: string, w: Wallet, text = '') {
  const story = storyOf(w.story)
  room.send(
    'cargoState',
    {
      tutorialComplete: !!w.tutorialComplete || w.lifetime > 0,
      tutorialCowGranted: !!w.tutorialCowGranted,
      cargo: herd,
      kudos: w.kudos,
      earned: w.earned ?? w.kudos,
      today: w.day === shipDay.day ? w.dayFed ?? 0 : 0,
      launched: w.launched,
      nextHoleIn: Math.ceil(holeIn),
      chapter: story.chapter,
      storyAt: story.n,
      ship: shipLevels(w.ship),
      text
    },
    { to: [address] }
  )
}

/**
 * Called by the leaderboard server for every plausible round; `rare` of the cows are golden and
 * `pay` is the kudos the round has earned (gameConfig.ts roundPay). Returns the kudos paid.
 */
export async function addCargo(address: string, cows: number, rare = 0, pay = 0) {
  if (cows <= 0) return 0
  const golden = Math.max(0, Math.min(cows, GOLDEN.perRound, Math.floor(rare)))
  const paid = Math.max(0, Math.floor(pay) || 0)
  const w = await wallet(address)
  const before = rankFor(w.earned ?? 0)
  w.lifetime += cows
  w.kudos += paid
  w.earned = (w.earned ?? 0) + paid
  herd += cows
  rareHerd += golden
  // the same cows can be fed to the black hole from the results screen (feedVolley)
  volleys.set(address, { cows, rare: golden, until: Date.now() + VOLLEY_MS })
  tellStory(w, paid > 0 ? { caught: cows, kudos: paid } : { caught: cows })
  await saveWallet(address, w)
  void saveHerd()
  sendPen()
  if (paid > 0) console.log(`[Kudos] ${address} +${paid} (round of ${cows} cows)`)
  const paidText = paid > 0 ? ` +${paid} KUDOS for the haul.` : ''
  const goldenText = golden ? ` ${golden} of them golden, worth ${GOLDEN.multiplier}x.` : ''
  const rank = rankFor(w.earned)
  const promoted = rank > before ? ` You are now ${CREW_RANKS[rank].name}.` : ''
  sendState(address, w, `${cows} cow${cows === 1 ? '' : 's'} beamed into the cargo bay.${paidText}${goldenText} Feed them to the black hole.${promoted}`)
  return paid
}

/** Wallets with a part being fitted: a second click while the first is being saved buys nothing. */
const fitting = new Set<string>()

/**
 * Ship upgrades: the next level of one part, for kudos. The kudos and the part are stored in one
 * write; if that write fails both are put back, so nobody pays for a part they do not have.
 */
async function fitPart(address: string, id: string) {
  const w = await wallet(address)
  const index = SHIP_PARTS.findIndex((part) => part.id === id)
  if (index < 0) return sendState(address, w)
  const part = SHIP_PARTS[index]
  const level = shipLevels(w.ship)[index]
  if (level >= SHIP.levels) return sendState(address, w, `${part.name} is fitted as far as it goes.`)
  const cost = partCost(level)
  const name = `${part.name} ${roman(level + 1)}`
  if (w.kudos < cost) return sendState(address, w, `${name} costs ${cost} KUDOS. You have ${w.kudos}.`)
  if (fitting.has(address)) return
  fitting.add(address)
  const storyBefore = w.story
  w.kudos -= cost
  w.ship = { ...(w.ship ?? {}), [part.id]: level + 1 }
  tellStory(w, { fitted: 1 })
  const stored = await persistWallet(address, w)
  fitting.delete(address)
  if (!stored) {
    w.kudos += cost
    w.ship[part.id] = level
    w.story = storyBefore
    return sendState(address, w, `${name} could not be fitted. No kudos spent. Try again.`)
  }
  console.log(`[Kudos] ${address} fitted ${part.id} ${level + 1} (-${cost})`)
  sendState(address, w, `${name} fitted. ${part.effect(level + 1)}, from your next round. -${cost} KUDOS`)
}

async function launch(address: string) {
  const w = await wallet(address)
  if (!carriers.has(address)) return sendState(address, w, 'You are not carrying a cow. Pick one up in the CARGO BAY first.')
  const firstLaunch = !w.tutorialComplete && w.lifetime <= 0
  carriers.delete(address)
  const rare = rareCarriers.delete(address)
  w.launched += 1
  w.tutorialComplete = true
  const cow: Floating = {
    id: nextId++,
    owner: address,
    rare,
    rho: RING_INNER + 6 + Math.random() * 10,
    phi: LAUNCHER_AZ + (Math.random() - 0.5) * 1.6,
    y: 4 + Math.random() * 11
  }
  if (firstLaunch) {
    // This cow is consumed by its own tutorial hole, never by the shared herd sweep.
    const pay = KUDOS.perCow * (rare ? GOLDEN.multiplier : 1)
    const storyBefore = w.story
    w.launched -= 1
    w.kudos += pay
    w.earned = (w.earned ?? 0) + pay
    tellStory(w, { launched: 1, fed: 1, golden: rare ? 1 : 0, kudos: pay })
    try {
      if (!await Storage.player.set(address, PLAYER_KEY, JSON.stringify(w))) throw new Error('Tutorial reward save failed')
    } catch {
      w.kudos -= pay
      w.earned = (w.earned ?? pay) - pay
      w.story = storyBefore
      w.tutorialComplete = false
      carriers.set(address, Date.now())
      if (rare) rareCarriers.add(address)
      sendPen()
      sendState(address, w, 'Launch could not be saved. Your cow is still carried. Please try again.')
      return
    }
    void feedCosmos(1)
    room.send('cowLaunched', { ...cow, tutorial: true, kudos: pay, classification: -1 })
    sendPen()
    sendState(address, w)
    return
  }
  floating.push(cow)
  // Too many out there: the oldest get swallowed by "a passing anomaly" right away.
  const overflow = floating.length - KUDOS.maxFloating
  if (overflow > 0) {
    const early = floating.splice(0, overflow)
    room.send('blackHole', { phi: early[0].phi, seconds: 8, ids: early.map((c) => c.id), caller: '' })
    await credit(early, 'A passing anomaly took your oldest cows.')
  }
  tellStory(w, { launched: 1 })
  await saveWallet(address, w)
  void saveFloating()
  room.send('cowLaunched', { ...cow, tutorial: false, kudos: 0, classification: pickClassification(Date.now()) })
  sendPen()
  const gifted = await topUpFreeCows()
  sendState(address, w, gifted ? `Last one! ${KUDOS.freeCows} more free cows beamed into the CARGO BAY.` : '')
}

/**
 * Cows taken by the hole (or a raider): owners are paid, golden cows at GOLDEN.multiplier and
 * the whole pass at `multiplier`; the cows count towards each owner's day and the ship's day.
 * `volley`: these were never floating outside, they are a round's cows fed from the results screen
 * (feedVolley), which pays perFed a cow and is the firing of them as well as the feeding.
 */
async function credit(cows: Floating[], reason: string, multiplier = 1, volley = false) {
  void feedCosmos(cows.length)
  const perOwner = new Map<string, { cows: number; rare: number }>()
  for (const c of cows) {
    const tally = perOwner.get(c.owner) ?? { cows: 0, rare: 0 }
    tally.cows += 1
    if (c.rare) tally.rare += 1
    perOwner.set(c.owner, tally)
  }
  const today = rollDay(shipDay, utcDay(Date.now()))
  shipDay = today
  for (const [owner, tally] of perOwner) {
    const w = await wallet(owner)
    const before = rankFor(w.earned ?? 0)
    const gained = (tally.cows - tally.rare + tally.rare * GOLDEN.multiplier) * (volley ? KUDOS.perFed : KUDOS.perCow) * multiplier
    w.kudos += gained
    w.earned = (w.earned ?? 0) + gained
    if (!volley) w.launched = Math.max(0, w.launched - tally.cows)
    if (w.day !== today.day) {
      w.day = today.day
      w.dayFed = 0
    }
    w.dayFed = (w.dayFed ?? 0) + tally.cows
    tellStory(w, { launched: volley ? tally.cows : 0, fed: tally.cows, golden: tally.rare, kudos: gained })
    await saveWallet(owner, w)
    feedDay(today, owner, nameOf(owner), tally.cows)
    const rank = rankFor(w.earned)
    if (today.crew[owner]) today.crew[owner].rank = rank
    console.log(`[Kudos] ${owner} +${gained} (${tally.cows} cows, ${tally.rare} golden, x${multiplier})`)
    const golden = tally.rare ? ` (${tally.rare} golden)` : ''
    const promoted = rank > before ? ` You are now ${CREW_RANKS[rank].name}.` : ''
    // a volley is told on the results screen it was fed from: only a promotion is worth a line of its own
    sendState(owner, w, volley ? promoted.trim() : `${reason} ${tally.cows} cow${tally.cows === 1 ? '' : 's'}${golden} -> +${gained} KUDOS.${promoted}`)
  }
  // feedDay marks the day paid the moment the target is reached; later feeders are paid on arrival
  if (today.paid) await payDayBonus(today)
  void saveDay()
  sendDay()
}

/**
 * A round's cows wait on the wallet that caught them: for VOLLEY_MS after the round is handed in it
 * can feed them to the black hole from the results screen, all at once, without carrying one. They
 * are in the herd meanwhile, so a cow somebody else has carried off by then is not fed. Kept in
 * memory: after a restart, or once the time is up, they are ordinary herd cows.
 */
const VOLLEY_MS = 5 * 60 * 1000
const volleys = new Map<string, { cows: number; rare: number; until: number }>()
/** Wallets with a volley on its way: a second press while the first is being paid feeds nothing. */
const feeding = new Set<string>()

async function feedVolley(address: string) {
  if (feeding.has(address)) return
  const waiting = volleys.get(address)
  volleys.delete(address)
  const cows = waiting && waiting.until > Date.now() ? Math.max(0, Math.min(waiting.cows, cowsFor(address))) : 0
  if (cows <= 0) {
    room.send('cowsFed', { cows: 0, golden: 0, kudos: 0 }, { to: [address] })
    return sendState(address, await wallet(address), waiting ? 'Those cows are in the cargo bay now. Carry one to the launcher, or catch more.' : '')
  }
  const rare = Math.max(0, Math.min(waiting!.rare, rareHerd, cows))
  const kudos = await feedFromBay(address, cows, rare)
  console.log(`[Kudos] ${address} fed the hole ${cows} cows from the results (${rare} golden) +${kudos}`)
  room.send('cowsFed', { cows, golden: rare, kudos }, { to: [address] })
}

/** Take `cows` (`rare` of them golden) out of the cargo bay for `address`, feed them to the hole and pay for them. The kudos paid. */
async function feedFromBay(address: string, cows: number, rare: number) {
  feeding.add(address)
  herd -= cows
  rareHerd -= rare
  void saveHerd()
  sendPen()
  const fed: Floating[] = []
  for (let i = 0; i < cows; i++) fed.push({ id: 0, owner: address, rare: i < rare, rho: 0, phi: 0, y: 0 })
  try {
    await credit(fed, '', 1, true)
  } finally {
    feeding.delete(address)
  }
  return (cows - rare + rare * GOLDEN.multiplier) * KUDOS.perFed
}

/** Cows in the cargo bay that other wallets' rounds are still waiting to feed from their results screens. */
function heldForRounds(address: string) {
  const now = Date.now()
  let cows = 0
  let rare = 0
  volleys.forEach((v, owner) => {
    if (v.until <= now) volleys.delete(owner)
    else if (owner !== address) {
      cows += v.cows
      rare += v.rare
    }
  })
  return { cows, rare }
}

/**
 * LAUNCH ALL COWS on the dock: every cow in the cargo bay this wallet may take is fed to the black
 * hole at once and paid as a round's cows are (KUDOS.perFed each, golden ones GOLDEN.multiplier
 * times). Cows another pilot's round is still waiting to feed, and cows held for trainees, stay.
 */
async function feedBay(address: string) {
  if (feeding.has(address)) return
  const held = heldForRounds(address)
  const mine = cowsFor(address)
  const cows = Math.max(0, mine - held.cows)
  if (cows <= 0) {
    room.send('cargoFed', { cows: 0, golden: 0, kudos: 0 }, { to: [address] })
    return sendState(address, await wallet(address), mine > 0 ? 'Those cows are from a round another pilot is about to feed. Play a round to catch your own.' : 'The cargo bay is empty. Play a round to catch cows.')
  }
  const rare = Math.max(0, Math.min(rareHerd - held.rare, cows))
  volleys.delete(address)
  const kudos = await feedFromBay(address, cows, rare)
  console.log(`[Kudos] ${address} fed the hole ${cows} cows from the cargo bay (${rare} golden) +${kudos}`)
  room.send('cargoFed', { cows, golden: rare, kudos }, { to: [address] })
}

/** Who paid to bring the hole early ('' when it is on schedule). That pass pays HOLE_CALL.multiplier. */
let calledBy = ''

async function blackHole() {
  const swallowed = floating
  floating = []
  const caller = calledBy
  calledBy = ''
  const phi = Math.random() * TAU
  room.send('blackHole', { phi, seconds: KUDOS.holePassSeconds, ids: swallowed.map((c) => c.id), caller })
  console.log(`[Kudos] black hole: ${swallowed.length} cows${caller ? `, called by ${caller}` : ''}`)
  void saveFloating()
  if (!swallowed.length) return
  if (caller) await credit(swallowed, `${caller} called the black hole. Double pay:`, HOLE_CALL.multiplier)
  else await credit(swallowed, 'The black hole swallowed')
}

/** Ship boost: spend kudos to bring the hole now. Everyone with cows outside is paid double. */
async function callHole(address: string) {
  const w = await wallet(address)
  if (calledBy) return sendState(address, w, 'The black hole is already on its way.')
  if (holeIn <= HOLE_CALL.minLeft) return sendState(address, w, 'The black hole is nearly here already.')
  if (floating.length < HOLE_CALL.minFloating) return sendState(address, w, `Not yet: ${HOLE_CALL.minFloating} cows must be floating outside before the hole is worth calling.`)
  if (w.kudos < HOLE_CALL.cost) return sendState(address, w, `Calling the black hole costs ${HOLE_CALL.cost} KUDOS.`)
  w.kudos -= HOLE_CALL.cost
  calledBy = nameOf(address)
  holeIn = HOLE_CALL.seconds
  await saveWallet(address, w)
  console.log(`[Kudos] ${address} called the black hole (-${HOLE_CALL.cost})`)
  room.send('holeCalled', { name: calledBy, seconds: HOLE_CALL.seconds })
  sendState(address, w, `You called the black hole. Every cow outside pays double. -${HOLE_CALL.cost} KUDOS`)
}

// ---- for the other servers --------------------------------------------------------------------

/** Crew rank of a wallet (loads it if needed). */
export async function crewRank(address: string) {
  return rankFor((await wallet(address.toLowerCase())).earned ?? 0)
}

/** The level of each part of a wallet's ship (loads it if needed): what the leaderboard server checks a round against. */
export async function shipOf(address: string) {
  return shipLevels((await wallet(address.toLowerCase())).ship)
}

/** The wallet record, for the claim server. Change it only together with persistWallet. */
export function walletOf(address: string) {
  return wallet(address.toLowerCase())
}

/** Strict save: false when the write did not happen, so a caller can undo what it changed. */
export async function persistWallet(address: string, w: Wallet) {
  try {
    return !!(await Storage.player.set(address.toLowerCase(), PLAYER_KEY, JSON.stringify(w)))
  } catch (error) {
    console.log(`[Kudos] wallet save failed for ${address}: ${String(error)}`)
    return false
  }
}

/** Push the wallet's numbers (and an optional toast line) to its owner. */
export async function tellWallet(address: string, text = '') {
  sendState(address.toLowerCase(), await wallet(address.toLowerCase()), text)
}

/** A raider saucer picks off one floating cow. The owner is paid as if the hole had taken it. */
async function raid() {
  if (!floating.length) return
  const i = Math.floor(Math.random() * floating.length)
  const [cow] = floating.splice(i, 1)
  room.send('cowShot', { id: cow.id, owner: cow.owner })
  console.log(`[Kudos] raid: cow ${cow.id} of ${cow.owner}`)
  void saveFloating()
  await credit([cow], 'A raider saucer vaporised your cow. Hazard pay:')
}

// One training cow per wallet, separate from scored rounds and leaderboards.
const tutorialPending = new Set<string>()
/**
 * A training cow is held for the wallet that earned it. The herd is shared, so without the hold
 * anyone standing in the bay could carry it off before the trainee walked back from the pod.
 * Holds live in memory: a server restart releases them and the cow becomes an ordinary herd cow.
 */
const TRAINING_HOLD_MS = 10 * 60 * 1000
const trainingHolds = new Map<string, number>() // address -> ms epoch when the hold lapses
function holdTrainingCow(address: string) {
  trainingHolds.set(address, Date.now() + TRAINING_HOLD_MS)
}
/** Herd cows this wallet may take: the herd less the cows held for other trainees. */
function cowsFor(address: string) {
  const now = Date.now()
  let held = 0
  trainingHolds.forEach((until, owner) => {
    if (until <= now) trainingHolds.delete(owner)
    else if (owner !== address) held++
  })
  return herd - held
}
async function grantTutorialCow(address: string) {
  if (tutorialPending.has(address)) return
  tutorialPending.add(address)
  try {
    const w = await wallet(address)
    if (w.tutorialCowGranted || w.tutorialComplete || w.lifetime > 0) { sendState(address, w); return }
    w.tutorialCowGranted = true
    herd += 1
    holdTrainingCow(address)
    await saveWallet(address, w)
    await saveHerd()
    sendPen()
    sendState(address, w, 'Training cow arrived in the cargo bay. Get close and press E.')
  } finally { tutorialPending.delete(address) }
}
let raidIn = KUDOS.raidPeriodSeconds
/** Fastest the server lets one wallet launch (ms): pick up, walk and load take longer for a real player. */
const LAUNCH_GAP_MS = 3000
const lastLaunch = new Map<string, number>()

export function initKudosServer() {
  void Promise.all([loadFloating(), loadCosmos(), loadHerd(), loadDay()]).then(() => { loaded = true })

  room.onMessage('cargoGet', (_data, context) => {
    if (!context || !loaded) return
    const address = context.from.toLowerCase()
    room.send('cowsFloating', { cows: floating }, { to: [context.from] })
    room.send('cosmos', { mass }, { to: [context.from] })
    sendPen(context.from)
    sendDay(context.from)
    void wallet(address).then(async (w) => {
      const gifted = await topUpFreeCows()
      // A wallet still in training is being walked to the pod: the gift arrives without a second instruction.
      const trained = !!w.tutorialComplete || w.lifetime > 0
      sendState(address, w, gifted && trained ? `${KUDOS.freeCows} free cows are waiting in the CARGO BAY. Carry one to the launcher.` : '')
    })
  })

  room.onMessage('tutorialCatch', (_data, context) => {
    if (!context || !loaded) return
    void grantTutorialCow(context.from.toLowerCase())
  })

  room.onMessage('cowPickup', (data, context) => {
    if (!context || !loaded) return
    void pickUp(context.from.toLowerCase(), data.rare === true)
  })

  room.onMessage('carryPause', (data, context) => {
    if (!context || !loaded) return
    pauseCarry(context.from.toLowerCase(), data.on === true)
  })

  room.onMessage('holeCall', (_data, context) => {
    if (!context || !loaded) return
    void callHole(context.from.toLowerCase())
  })

  room.onMessage('cowsFeed', (_data, context) => {
    if (!context || !loaded) return
    void feedVolley(context.from.toLowerCase())
  })

  room.onMessage('cargoFeed', (_data, context) => {
    if (!context || !loaded) return
    void feedBay(context.from.toLowerCase())
  })

  room.onMessage('shipBuy', (data, context) => {
    if (!context || !loaded) return
    void fitPart(context.from.toLowerCase(), String(data.id))
  })

  room.onMessage('cowLoading', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    // only someone the server knows is carrying a cow can play the loading shot for everyone
    if (!carriers.has(address) || ![data.x, data.y, data.z].every((n) => Number.isFinite(n))) return
    room.send('cowLoading', { from: address, x: data.x, y: data.y, z: data.z })
  })

  room.onMessage('cowLaunch', (_data, context) => {
    if (!context || !loaded) return
    const address = context.from.toLowerCase()
    // The loading shot alone runs longer than this, so a real launcher never sends two this close.
    const now = Date.now()
    if (now - (lastLaunch.get(address) ?? 0) < LAUNCH_GAP_MS) return sendPen(address)
    lastLaunch.set(address, now)
    void launch(address)
  })

  let dayCheck = 0
  engine.addSystem((dt) => {
    if (!loaded) return
    expireCarriers()
    dayCheck += dt
    if (dayCheck >= 5) {
      dayCheck = 0
      turnDay()
    }
    raidIn -= dt
    if (raidIn <= 0) {
      raidIn = KUDOS.raidPeriodSeconds * (0.7 + Math.random() * 0.6)
      // not in the last stretch before the hole: the client needs ~8 s to play the attack
      if (holeIn > 12) void raid()
    }
    holeIn -= dt
    if (holeIn > 0) return
    holeIn = KUDOS.holePeriodSeconds
    void blackHole()
  })
}
