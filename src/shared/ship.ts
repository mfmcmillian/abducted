import { STOCK, type Tune } from './gameConfig'

/**
 * Ship upgrades: four parts of the saucer, three levels each, bought with kudos and kept for
 * good. They change the round and nothing else: a wider beam, a beam that is ready sooner, a
 * beam that locks on sooner, a longer round. No SDK imports: the server (which keeps the
 * levels and checks every round against them, src/server/kudosServer.ts and
 * leaderboardServer.ts), the client (which flies with them, src/client/game.ts) and the tests
 * all load this file.
 */
export const SHIP = {
  /** levels of each part; a new ship has none */
  levels: 3,
  /** kudos for level 1, 2 and 3 of any part */
  costs: [100, 250, 600],
  /** each level of the lens: this much wider, tapped or held */
  lens: 0.08,
  /** each level of the capacitors: this much off the cooldown */
  coils: 0.15,
  /** each level of the grip: this much off the time a cow must stay in the beam */
  grip: 0.1,
  /** each level of the fuel cells: this many more seconds in a round */
  cells: 10
}

const percent = (n: number) => Math.round(n * 100)

export interface ShipPart {
  id: string
  name: string
  /** what the part is for, in a line */
  what: string
  /** what `level` levels of it do, for the shelf: 'Beam 24% wider' */
  effect: (level: number) => string
}

/** In the order they are shown, sent (`cargoState.ship`) and bought with the keys 1 to 4. */
export const SHIP_PARTS: ShipPart[] = [
  { id: 'lens', name: 'Beam Lens', what: 'A wider beam, tapped or held.', effect: (n) => `Beam ${percent(SHIP.lens * n)}% wider` },
  { id: 'coils', name: 'Capacitors', what: 'The beam is ready again sooner.', effect: (n) => `Cooldown ${percent(SHIP.coils * n)}% shorter` },
  { id: 'grip', name: 'Tractor Grip', what: 'The beam locks on to a cow sooner.', effect: (n) => `Locks on ${percent(SHIP.grip * n)}% sooner` },
  { id: 'cells', name: 'Fuel Cells', what: 'A longer round.', effect: (n) => `+${SHIP.cells * n} seconds a round` }
]

/** How a wallet's parts are stored: level by part id. A part that is not there is level 0. */
export type ShipRecord = Record<string, number>

const level = (value: unknown) => {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) ? Math.max(0, Math.min(SHIP.levels, n)) : 0
}

/** The level of each part, in SHIP_PARTS order, from a stored record or a list off the wire. */
export function shipLevels(from?: ShipRecord | readonly number[] | null): number[] {
  if (!from) return SHIP_PARTS.map(() => 0)
  if (Array.isArray(from)) return SHIP_PARTS.map((_part, i) => level(from[i]))
  return SHIP_PARTS.map((part) => level((from as ShipRecord)[part.id]))
}

/** Kudos for the next level of a part that is at `at`; 0 when there is no next level. */
export const partCost = (at: number) => (at >= 0 && at < SHIP.levels ? SHIP.costs[at] : 0)

/** What every level of every part costs together. */
export const SHIP_TOTAL = SHIP_PARTS.length * SHIP.costs.reduce((sum, cost) => sum + cost, 0)

export const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? `${n}`

/** The rules a ship with these parts flies by (src/shared/pasture.ts reads them from the field's `tune`). */
export function tuneFor(levels?: readonly number[] | null): Tune {
  const [lens, coils, grip, cells] = shipLevels(levels)
  const wider = 1 + SHIP.lens * lens
  const cooler = 1 - SHIP.coils * coils
  const quicker = 1 - SHIP.grip * grip
  return {
    roundSeconds: STOCK.roundSeconds + SHIP.cells * cells,
    beamRadius: STOCK.beamRadius * wider,
    beamRadiusWide: STOCK.beamRadiusWide * wider,
    cooldownSeconds: STOCK.cooldownSeconds * cooler,
    cooldownSecondsWide: STOCK.cooldownSecondsWide * cooler,
    exposureSeconds: STOCK.exposureSeconds * quicker,
    exposureSecondsWide: STOCK.exposureSecondsWide * quicker
  }
}

/** A ship with everything fitted: the most the server will ever have to believe. */
export const TOP_TUNE = tuneFor(SHIP_PARTS.map(() => SHIP.levels))

export interface ShelfPart {
  id: string
  name: string
  what: string
  level: number
  /** nothing further to fit */
  full: boolean
  /** kudos for the next level; 0 when full */
  cost: number
  /** the next level can be paid for now */
  can: boolean
  /** what is fitted does: '' for a part that is not fitted */
  now: string
  /** what the next level would do; '' when full */
  next: string
}

/** The shelf as a pilot with these parts and this many kudos sees it. */
export function shipShelf(levels: readonly number[] | null | undefined, kudos: number): ShelfPart[] {
  const at = shipLevels(levels)
  return SHIP_PARTS.map((part, i) => {
    const full = at[i] >= SHIP.levels
    const cost = partCost(at[i])
    return { id: part.id, name: part.name, what: part.what, level: at[i], full, cost, can: !full && kudos >= cost, now: at[i] > 0 ? part.effect(at[i]) : '', next: full ? '' : part.effect(at[i] + 1) }
  })
}
