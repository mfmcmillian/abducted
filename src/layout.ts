import { Vector3 } from '@dcl/sdk/math'

/**
 * 12 x 12 parcels: 192 m square, closed dome in the middle. The extra ring outside the dome
 * exists so the observation-window pods (30 m deep on the diagonals) stay inside the scene
 * bounds. Keep in sync with tools/build-*.mjs.
 */
export const PLOT = 192
export const CENTER = Vector3.create(96, 0, 96)
export const DOME_RADIUS = 30 // the glass; keep in sync with tools/build-dome.mjs RADIUS
/** The universe outside is measured from here (planets, ring, battles): it stays put when the room shrinks. */
export const SPACE_RADIUS = 43
/**
 * The star set itself (models/dome.glb, tools/build-dome-pods.mjs POD_DEPTH and POD_TOP): one
 * cylinder wall this far from the centre and this tall. It has no roof, so anything that looks
 * over its rim, or stands beyond it, sees the world outside the scene.
 */
export const STAR_WALL_RADIUS = DOME_RADIUS + 39
export const STAR_WALL_TOP = 70
export const DOME_WALL = 11 // keep in sync with tools/build-dome.mjs WALL_HEIGHT
export const DOME_CAP = DOME_RADIUS * 0.45 // cap height; keep in sync with CAP_RATIO
/** Where players arrive: in the middle of the dome, directly under the diorama's ship. */
export const SPAWN = Vector3.create(96, 0, 96)
/** The crew guide (dome.ts createGreeter) stands here, a few steps from where players arrive, under the yellow exclamation mark. */
export const GREETER = Vector3.create(SPAWN.x + 5, 0, SPAWN.z + 3)

/** Height of the dome ceiling above a point at horizontal distance r from the centre. */
export function ceilingAt(r: number) {
  const c = Math.min(r, DOME_RADIUS - 0.5)
  return DOME_WALL + DOME_CAP * Math.sqrt(1 - (c * c) / (DOME_RADIUS * DOME_RADIUS))
}

/** Crop-circle formation centres in scene space (plaza.glb is centred on CENTER). All inside the dome. */
export const FORMATION = {
  NW: Vector3.create(CENTER.x - 19.5, 0, CENTER.z + 18),
  NE: Vector3.create(CENTER.x + 19.5, 0, CENTER.z + 18),
  SW: Vector3.create(CENTER.x - 22.5, 0, CENTER.z - 10.5),
  SE: Vector3.create(CENTER.x + 22.5, 0, CENTER.z - 10.5)
}

/** The launch pad: stand here 3 s and the saucer takes you to the cow game. */
export const LAUNCH_PAD = Vector3.create(CENTER.x - 9, 0, CENTER.z - 18)
/** Where the saucer drops you back after a round. */
export const LANDING = Vector3.create(CENTER.x - 4, 0, CENTER.z - 19.5)
/** Cargo bay: cows beamed up in the pasture wait here to be carried to the launcher. */
export const CARGO_BAY = Vector3.create(CENTER.x + 4.5, 0, CENTER.z - 20)
export const CARGO_BAY_RADIUS = 5
/** The cow launcher, aimed out through the observation deck. */
export const LAUNCHER = Vector3.create(CENTER.x + 13, 0, CENTER.z - 18)
/**
 * The pasture leaderboard: three window panes wide, on the wall past the pod (src/client/game.ts
 * `createLeaderboard`). This is the middle of it, a pane further from the pod than the one-pane
 * board it replaced, so that from the middle of the deck the pod stands in front of its title
 * column and not its scores. The gap in the walk barrier, the tour's stop and the window the Grey
 * keeps clear of all follow this point.
 */
export const LEADERBOARD = Vector3.create(CENTER.x - 17, 0, CENTER.z - 17)
/**
 * The classified crate (bat signal: Roswell 1947) stands inside the pen, against the back of
 * the fence opposite the gate, so it never sits on the walk from the pod to the pen or from
 * the pen to the launcher. 4 m from the bay centre, directly away from the dome centre.
 */
export const ARCHIVE_CRATE = (() => {
  const d = Math.hypot(CARGO_BAY.x - CENTER.x, CARGO_BAY.z - CENTER.z)
  return Vector3.create(CARGO_BAY.x + ((CARGO_BAY.x - CENTER.x) / d) * 4, 0, CARGO_BAY.z + ((CARGO_BAY.z - CENTER.z) / d) * 4)
})()
/**
 * Which window pane carries the disclosure board (bat signal: Disclosure in two weeks). The
 * universe pictures outside sit on the cardinal and diagonal directions, 45 degrees each, so
 * a pane at 67.5 degrees west of north straddles the seam between two of them and covers the
 * least. It is also the wall the radio corner looks at.
 */
export const DISCLOSURE_PANE = Vector3.create(CENTER.x - 27.7, 0, CENTER.z + 11.5)
/**
 * Which window pane carries the crew board (the ship's day: shared target, streak, who fed the
 * hole today). The pane at 157.5 degrees, between the cargo bay and the launcher, so it is in
 * view on the walk the board is about, and between two of the universe pictures outside.
 */
export const CREW_PANE = Vector3.create(CENTER.x + 10.6, 0, CENTER.z - 25.6)

/** The sky pasture where the cow game is played: a 100 m square floating above the dome. */
export const ARENA_Y = 88 // well above the dome apex (63)
export const ARENA_SIZE = 100
export const ARENA_FLY_HEIGHT = 11 // player (as the saucer) hovers this far above the pasture
export const ROUND_SECONDS = 180

// Alien Attack final video, 720p30, bundled with the scene.
export const VIDEO_URL = 'videos/alien-attack-final-720p.mp4'
// 28 s portrait (9x16) explainer for the Antrom Guildstone Ring, shown on the poster by the altar.
export const RING_VIDEO_URL = 'https://storage.googleapis.com/koa-db-media/alien-dome/ring-explainer-720.mp4'

// Abducted! emote collection (Red / Purple / Green / Cyan) and the alien costume wearables.
export const EMOTE_COLLECTION = '0x95e2e9e7e8796e79fd7ebeff5b7ddc9879fbbc88'
export const COSTUME_COLLECTION = '0x36a8a03f5c048953b0ceda9e05755df3f1004ae8'
export const EMOTE_URL = `https://decentraland.org/marketplace/contracts/${EMOTE_COLLECTION}/items/2`
export const COSTUME_URL = `https://decentraland.org/marketplace/contracts/${COSTUME_COLLECTION}/items/0`
export const EMOTE_COLLECTION_URL = `https://decentraland.org/marketplace/collections/${EMOTE_COLLECTION}`
export const COSTUME_COLLECTION_URL = `https://decentraland.org/marketplace/collections/${COSTUME_COLLECTION}`
export const EMOTE_URNS = [0, 1, 2, 3].map((i) => `urn:decentraland:matic:collections-v2:${EMOTE_COLLECTION}:${i}`)
export const ABDUCTED_EMOTE_URN = EMOTE_URNS[2]
export const COSTUME_URNS = [0, 1, 2, 3].map((i) => `urn:decentraland:matic:collections-v2:${COSTUME_COLLECTION}:${i}`)

export const WORLD_DUNGEONS = 'dungeons.dcl.eth'

/** Horizontal distance between two points. */
export function flatDistance(a: Vector3, b: Vector3) {
  const dx = a.x - b.x
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}
