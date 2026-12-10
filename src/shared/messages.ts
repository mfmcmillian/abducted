import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

/**
 * Client <-> server messages. The server handles the Antrom Guildstone Ring claim
 * (so the Rewards key never leaves it) and keeps the cow game leaderboard, the shared herd,
 * the launcher, the black hole, the ship's day and the kudos claims. The server owns every
 * number; clients ask and are told.
 */
export const Messages = {
  /** client -> server: "tell me whether this wallet already claimed its ring" */
  ringHello: Schemas.Map({ v: Schemas.Int }),
  /** client -> server: claim the ring */
  ringClaim: Schemas.Map({ v: Schemas.Int }),
  /** server -> one client: current state and an optional line for the toast */
  ringStatus: Schemas.Map({
    claimed: Schemas.Boolean,
    ok: Schemas.Boolean,
    text: Schemas.String
  }),

  /** client -> server: a finished cow round; `rare` is how many of the cows were golden */
  scoreSubmit: Schemas.Map({ score: Schemas.Int, cows: Schemas.Int, rare: Schemas.Int, attempts: Schemas.Int, ruleset: Schemas.Int, name: Schemas.String }),
  /** client -> server: send me the board */
  leaderboardGet: Schemas.Map({ v: Schemas.Int }),
  /** server -> clients: this week's top scores, best first, and last week's champion ('' if none) */
  leaderboard: Schemas.Map({
    entries: Schemas.Array(Schemas.Map({ name: Schemas.String, score: Schemas.Int, cows: Schemas.Int, rank: Schemas.Int })),
    champion: Schemas.String,
    championScore: Schemas.Int
  }),
  /**
   * server -> one client: the answer to a round handed in, or to a request for the board. Where this
   * wallet stands on this week's board (place 1 is first, 0 means no round on the board yet; `ahead` is
   * the pilot one place above, '' for the leader), and the kudos the round was paid (0 when it answers
   * a request, or a round that was not taken). Read by the results screen (src/shared/standing.ts).
   */
  standing: Schemas.Map({ place: Schemas.Int, pilots: Schemas.Int, best: Schemas.Int, ahead: Schemas.String, aheadScore: Schemas.Int, paid: Schemas.Int }),

  // ---- kudos loop: cargo bay -> launcher -> black hole -> kudos ----
  /** client -> server: send me my cargo / kudos state (and the cows floating outside) */
  cargoGet: Schemas.Map({ v: Schemas.Int }),
  /** client -> server: I dropped a cow in the launcher */
  cowLaunch: Schemas.Map({ v: Schemas.Int }),
  /** client -> server, from the results screen: fire the cows of the round I just handed in at the black hole, all of them */
  cowsFeed: Schemas.Map({ v: Schemas.Int }),
  /** server -> one client: the answer. How many of them the black hole took (0: there were none to feed), how many were golden, and the kudos it paid */
  cowsFed: Schemas.Map({ cows: Schemas.Int, golden: Schemas.Int, kudos: Schemas.Int }),
  /** client -> server, from the dock on the ship: fire every cow in the cargo bay at the black hole (LAUNCH ALL COWS) */
  cargoFeed: Schemas.Map({ v: Schemas.Int }),
  /** server -> one client: the answer, as for cowsFed */
  cargoFed: Schemas.Map({ cows: Schemas.Int, golden: Schemas.Int, kudos: Schemas.Int }),
  /** server -> one client: wallet state; text is an optional toast line */
  cargoState: Schemas.Map({
    tutorialComplete: Schemas.Boolean,
    tutorialCowGranted: Schemas.Boolean,
    cargo: Schemas.Int,
    kudos: Schemas.Int,
    /** lifetime kudos earned: sets the crew rank, never goes down */
    earned: Schemas.Int,
    /** cows this wallet has fed the hole today (UTC) */
    today: Schemas.Int,
    launched: Schemas.Int,
    nextHoleIn: Schemas.Int,
    /** story mode (src/shared/story.ts): chapters this wallet has filed, and its count towards the open one */
    chapter: Schemas.Int,
    storyAt: Schemas.Int,
    /** ship upgrades: the level of each part, in SHIP_PARTS order (src/shared/ship.ts) */
    ship: Schemas.Array(Schemas.Int),
    text: Schemas.String
  }),
  /** client -> server: fit the next level of this part of my ship, for kudos */
  shipBuy: Schemas.Map({ id: Schemas.String }),
  tutorialCatch: Schemas.Map({ v: Schemas.Int }),
  /** client -> server: let me carry a cow from the shared pen; `rare` asks for a golden one */
  cowPickup: Schemas.Map({ v: Schemas.Int, rare: Schemas.Boolean }),
  /** client -> server: the ship has taken me off the deck with a cow in hand (a round, the Earth zoom), or brought me back: stop or restart its carry clock */
  carryPause: Schemas.Map({ on: Schemas.Boolean }),
  /** server -> all clients: the shared herd (cows in pen + hold, how many of them golden) and who is carrying what */
  penState: Schemas.Map({ cows: Schemas.Int, rare: Schemas.Int, carriers: Schemas.Array(Schemas.String), rareCarriers: Schemas.Array(Schemas.String) }),
  /** client -> server -> all clients: someone put a cow in the launcher at (x, y, z); play the loading show */
  cowLoading: Schemas.Map({ from: Schemas.String, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  /** server -> all clients: a cow left the launcher, fly it to (rho, phi, y) in the star ring */
  cowLaunched: Schemas.Map({ tutorial: Schemas.Boolean, kudos: Schemas.Int, classification: Schemas.Int, id: Schemas.Int, owner: Schemas.String, rare: Schemas.Boolean, rho: Schemas.Float, phi: Schemas.Float, y: Schemas.Float }),
  /** server -> one client: everything currently floating (on join) */
  cowsFloating: Schemas.Map({
    cows: Schemas.Array(Schemas.Map({ id: Schemas.Int, owner: Schemas.String, rare: Schemas.Boolean, rho: Schemas.Float, phi: Schemas.Float, y: Schemas.Float }))
  }),
  /** server -> all clients: the black hole is passing; it swallows these cows. `caller` is who called it early ('' on schedule) */
  blackHole: Schemas.Map({ phi: Schemas.Float, seconds: Schemas.Int, ids: Schemas.Array(Schemas.Int), caller: Schemas.String }),
  /** server -> all clients: a raider saucer is coming for this floating cow (owner already paid) */
  cowShot: Schemas.Map({ id: Schemas.Int, owner: Schemas.String }),
  /** client -> server: spend kudos to bring the black hole now */
  holeCall: Schemas.Map({ v: Schemas.Int }),
  /** server -> all clients: `name` paid for the hole; it arrives in `seconds` and pays double */
  holeCalled: Schemas.Map({ name: Schemas.String, seconds: Schemas.Int }),

  /** server -> clients: the shared cosmos; mass = cows everyone has ever fed to the hole */
  cosmos: Schemas.Map({ mass: Schemas.Int }),
  /** server -> clients: the ship's day (UTC): shared target, who fed it, the running streak */
  shipDay: Schemas.Map({
    day: Schemas.Int,
    target: Schemas.Int,
    fed: Schemas.Int,
    done: Schemas.Boolean,
    streak: Schemas.Int,
    bonus: Schemas.Int,
    crew: Schemas.Array(Schemas.Map({ name: Schemas.String, cows: Schemas.Int, rank: Schemas.Int }))
  }),

  // ---- kudos claims: wearables bought with kudos ----
  /** client -> server: what can I claim */
  claimGet: Schemas.Map({ v: Schemas.Int }),
  /** client -> server: claim this item */
  claimBuy: Schemas.Map({ id: Schemas.String }),
  /**
   * server -> one client: the claim shelf. state: open | claimed | pending | owned. `suits` is which
   * wearables the three crew suits are (blue, green, red; '' for one the server has not been told),
   * for dressing the crew on the deck (src/client/crewCast.ts): they are not in the repository.
   */
  claims: Schemas.Map({
    items: Schemas.Array(Schemas.Map({ id: Schemas.String, name: Schemas.String, cost: Schemas.Int, state: Schemas.String, needs: Schemas.String })),
    text: Schemas.String,
    suits: Schemas.Array(Schemas.String)
  })
}

export const room = registerMessages(Messages)
