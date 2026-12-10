/**
 * Cow game tuning. Ruleset 1 was TheCowCatchingGame PRD v1.0 (one cow a drop, cows on their
 * own). Ruleset 2 is the herd game: cows keep together, the beam takes every cow that stays in
 * it, and holding the button widens it. The rules themselves are src/shared/pasture.ts.
 * Any meaningful change to movement, duration, scoring or cow behaviour is a new
 * RULESET: bump it so old leaderboard rounds are not compared with new ones.
 * Ruleset 2 has ship upgrades from its first day (src/shared/ship.ts): GAME is the ship every
 * pilot starts with, and the few numbers an upgrade changes are a ship's Tune, below.
 */
export const RULESET = 2

export const GAME = {
  roundSeconds: 180,
  countdownSeconds: 3,
  /** playable field, world units, centred on the pasture */
  fieldSize: 44,
  cowCount: 16,
  /** the cows keep together in this many herds */
  herds: 4,

  // tractor beam: Ready -> Widening (while the button is held) -> Charging -> Active -> Cooldown -> Ready.
  // A tap drops the narrow beam. Held, the ring grows to the wide one, which takes longer to
  // charge, grips more loosely and needs longer to cool: every pair below is [tap, held all the way].
  beamRadius: 2.0,
  beamRadiusWide: 4.0,
  /** a press shorter than this is a tap: the ring has not started to grow */
  tapSeconds: 0.16,
  /** holding this long past a tap gives the full width */
  widenSeconds: 0.8,
  chargeSeconds: 0.35,
  chargeSecondsWide: 0.6,
  activeSeconds: 0.85,
  activeSecondsWide: 1.2,
  cooldownSeconds: 1.0,
  cooldownSecondsWide: 2.2,
  /** continuous exposure inside the footprint needed to lock a cow */
  exposureSeconds: 0.65,
  exposureSecondsWide: 0.95,
  /** a cow inside a live beam moves at this fraction of its speed */
  beamDrag: 0.5,
  /** most cows one drop can lift */
  maxPerDrop: 8,
  /** each cow after the first in a drop starts its lift this much later */
  liftStagger: 0.09,
  /** a press this soon before the beam is ready is not lost: it drops as soon as it can */
  bufferSeconds: 0.25,
  /** how far from the saucer the beam can be dropped */
  maxRange: 26,

  // scoring: the nth cow in one drop is worth n times catchPoints, times the combo
  catchPoints: 100,
  comboStep: 0.25,
  comboCap: 2.0,

  // cows
  grazeMin: 1.5,
  grazeMax: 4,
  wanderSpeedMin: 1.2,
  wanderSpeedMax: 2.0,
  /** how far from the middle of its herd a cow grazes */
  herdReach: 3.4,
  /** two cows keep at least this far apart */
  cowSpacing: 1.7,
  /** a cow further than herdReach from its herd trots back at this speed */
  regroupSpeed: 2.6,
  /** a herd wanders the field at this speed, and stops this long between moves */
  herdSpeed: 0.7,
  herdRestMin: 5,
  herdRestMax: 11,
  /** a herd that lost a cow to the beam moves off at this speed, at least this far */
  spookSpeed: 2.4,
  spookDistance: 14,
  /** cows this far outside the ring are startled by a drop too */
  startleMargin: 1,
  startleDelay: 0.6,
  fleeSpeed: 2.8,
  fleeSeconds: 1.0,
  liftSeconds: 0.6,
  respawnSeconds: 2,
  respawnMinFromUfo: 4,
  stuckSeconds: 5,

  // the stampede: for the last part of the round every herd runs as one
  stampedeSeconds: 25,
  stampedeSpeed: 3.0,
  stampedeReach: 3.2,
  stampedeRespawnSeconds: 1
}

/**
 * What a ship is fitted with: the numbers of GAME that ship upgrades change (src/shared/ship.ts
 * `tuneFor`). The rules read these from the field (src/shared/pasture.ts), the server checks a
 * round against the tune of the wallet that flew it.
 */
export interface Tune {
  roundSeconds: number
  beamRadius: number
  beamRadiusWide: number
  cooldownSeconds: number
  cooldownSecondsWide: number
  exposureSeconds: number
  exposureSecondsWide: number
}

/** The ship every pilot starts with. */
export const STOCK: Tune = {
  roundSeconds: GAME.roundSeconds,
  beamRadius: GAME.beamRadius,
  beamRadiusWide: GAME.beamRadiusWide,
  cooldownSeconds: GAME.cooldownSeconds,
  cooldownSecondsWide: GAME.cooldownSecondsWide,
  exposureSeconds: GAME.exposureSeconds,
  exposureSecondsWide: GAME.exposureSecondsWide
}

/** The quickest one drop can follow another on this ship: a tap's charge, its time on the grass and its cooldown. */
export const dropSeconds = (tune: Tune = STOCK) => GAME.chargeSeconds + GAME.activeSeconds + tune.cooldownSeconds
/** Most drops a round on this ship can hold. */
export const maxActivations = (tune: Tune = STOCK) => Math.floor(tune.roundSeconds / dropSeconds(tune))
/** Ceiling the server accepts for a stock ship: one activation every 2.2 s (a tap is the quickest drop there is). */
export const MAX_ACTIVATIONS = maxActivations()
/** More cows than a round on a stock ship can hold: nothing that plays by the rules gets near it (tests/pasture.cjs). */
export const MAX_COWS = 240
/** The same ceiling for a fitted ship: it grows with the drops the ship has time for. */
export const maxCowsFor = (tune: Tune = STOCK) => Math.round((MAX_COWS * maxActivations(tune)) / MAX_ACTIVATIONS)
/** No n cows can score more than this: every one of them in a full drop at the top combo. */
export const maxScoreFor = (cows: number) => Math.floor((cows * GAME.catchPoints * GAME.comboCap * (GAME.maxPerDrop + 1)) / 2)
export const MAX_SCORE = maxScoreFor(MAX_COWS)

/**
 * Could a round with these three numbers have been played? The round is simulated on the
 * client, so this is all the server can ask of it (src/server/leaderboardServer.ts).
 */
export function plausibleRound(score: number, cows: number, attempts: number, tune: Tune = STOCK) {
  if (![score, cows, attempts].every((n) => Number.isInteger(n) && n >= 0)) return false
  if (attempts > maxActivations(tune) || cows > attempts * GAME.maxPerDrop || cows > maxCowsFor(tune)) return false
  // every cow is worth at least catchPoints, and no more than a full drop at the top combo allows
  return score >= cows * GAME.catchPoints && score <= maxScoreFor(cows)
}

/** The kudos loop: every cow abducted in a round pays perCatch when the round is handed in. From the
 * results screen the round's cows are fed to the black hole in one go, which pays perFed each. A cow
 * left in the cargo bay can still be carried to the launcher by hand: it floats in the star ring until
 * the black hole that passes every holePeriodSeconds swallows it, which pays perCow. */
export const KUDOS = {
  /** kudos for each cow carried to the launcher by hand, when the black hole (or a raider) takes it */
  perCow: 10,
  /** kudos for each cow of a round fed to the black hole from the results screen: no carrying, so a tenth of the pay */
  perFed: 1,
  /** kudos for each cow abducted in a round, paid as the round ends: flying is what pays for the ship */
  perCatch: 1,
  /** cows a second the fastest fitted ship stays well under: a round is paid for no more than this for the time it took */
  catchRate: 2,
  holePeriodSeconds: 120,
  holePassSeconds: 26,
  /** floating cows the ring will hold; beyond this the oldest are swallowed early */
  maxFloating: 60,
  /** cows shown in the shared cargo bay pen at once (the rest are 'more in the hold') */
  penCapacity: 10,
  /** a picked-up cow that is not launched within this long wanders back to the pen */
  carrySeconds: 180,
  /** a raider saucer shoots one floating cow about this often (seconds, jittered); owner still gets perCow */
  raidPeriodSeconds: 70,
  /** an empty cargo bay gets this many free cows, at most once per freeCowsEverySeconds per player */
  freeCows: 2,
  freeCowsEverySeconds: 600
}

/**
 * Kudos a round of `cows` pays. `seconds` is how long the server knows the round can have taken
 * (since this wallet's last round ended); left out when it has nothing to measure against.
 */
export function roundPay(cows: number, seconds?: number) {
  const counted = seconds === undefined ? cows : Math.min(cows, Math.floor(Math.max(0, seconds) * KUDOS.catchRate))
  return Math.max(0, Math.floor(counted)) * KUDOS.perCatch
}
