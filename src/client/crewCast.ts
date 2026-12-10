import { AvatarShape, ColliderLayer, EasingFunction, engine, Entity, InputAction, MeshCollider, pointerEventsSystem, Transform, Tween } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER, GREETER } from '../layout'
import { beatPose, CAST, CastId, CastMember, castOf, lineFor, readSeconds, WALK_SPEED } from '../shared/crewCast'
import { t } from './i18n'
import { ROOT, toScene } from './root'
import { playGlobal, SFX } from './sfx'
import { tourRunning } from './tour'
import { hud, startUi, storyHud, subtitle, upgradeHud, zoomUi } from './ui'

/**
 * The crew in the suits, on the deck (who they are and what they say: src/shared/crewCast.ts).
 * The blue one and the short red one walk a beat each; the green one is the crew guide at his
 * post (client/dome.ts createGreeter), dressed here. A click on any of them and they say their
 * line for the chapter the player is on, at the foot of the screen under what they are called.
 * A walker stops and turns when a player comes up to it, so nobody has to click a moving target.
 *
 * What they wear is the three crew suits. Which wearables those are is not in the repository:
 * the server says (the `claims` message, src/server/claimServer.ts `crewSuits`), and until it
 * has, or if it never does, the walkers are not there and the guide keeps the suit he had.
 *
 * They have no physics collider, so they never stand in the way of somebody carrying a cow.
 */

const BASE = 'urn:decentraland:off-chain:base-avatars'
/** What shows if a suit does not load: skin in the suit's colour, so nobody is ever a bare person. */
const TINT = [{ r: 0.3, g: 0.5, b: 1 }, { r: 0.45, g: 0.85, b: 0.5 }, { r: 0.95, g: 0.3, b: 0.3 }]
/** A walker stops for a player this close (metres), and is ready to stop again once they are this far off. */
const NOTICE = 3
const FORGET = 5.5
/** Seconds a walker waits on a player who has come up and said nothing. */
const PATIENCE = 10
/** A line is cut short when the player is this far from whoever is saying it. */
const EARSHOT = 10

interface Walker {
  member: CastMember
  e: Entity
  /** seconds along the beat (shared/crewCast.ts beatPose); it stands still while the walker is held */
  clock: number
  /** the leg a Tween is carrying it along, -1 standing at a stop, -2 not placed yet */
  leg: number
  /** seconds it is stopped for a player */
  held: number
  /** it has not yet stopped for the player who is near */
  armed: boolean
}

const walkers: Walker[] = []
let guide: Entity | null = null
let speaking: { id: CastId; left: number } | null = null

const spot = (x: number, z: number) => Vector3.create(CENTER.x + x, 0, CENTER.z + z)
const facing = (from: Vector3, to: Vector3) => {
  const dx = to.x - from.x, dz = to.z - from.z
  const d = Math.hypot(dx, dz)
  return d > 0.01 ? Quaternion.lookRotation(Vector3.create(dx / d, 0, dz / d), Vector3.Up()) : null
}
/** Where the player is on the deck (scene space), or null when they are not on it or something else has the screen. */
function playerOnDeck(): Vector3 | null {
  if (hud.mode !== 'hidden' || zoomUi.active || startUi.open || startUi.arriving || upgradeHud.cinematic || tourRunning()) return null
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!player) return null
  const at = toScene(player.position)
  return at.y <= 30 ? at : null
}
/** Where a walker is, by its own clock: a Tween moves the avatar, and the Transform is not asked. */
const standing = (w: Walker) => { const pose = beatPose(w.member.beat, WALK_SPEED, w.clock); return spot(pose.x, pose.z) }
const whereIs = (id: CastId): Vector3 | null => {
  if (id === 'green') return GREETER
  const w = walkers.find((x) => x.member.id === id)
  return w ? standing(w) : null
}

/** Stop a walker where its beat has it, turned to `look`. */
function halt(w: Walker, look: Vector3 | null) {
  const pose = beatPose(w.member.beat, WALK_SPEED, w.clock)
  if (Tween.has(w.e)) Tween.deleteFrom(w.e)
  const tr = Transform.getMutable(w.e)
  tr.position = spot(pose.x, pose.z)
  const turn = look && facing(tr.position, look)
  if (turn) tr.rotation = turn
  w.leg = -2
}

function createWalker(member: CastMember, urn: string): Walker {
  const e = engine.addEntity()
  const first = member.beat[0]
  Transform.create(e, { parent: ROOT, position: spot(first.x, first.z), scale: Vector3.create(member.scale, member.scale, member.scale) })
  AvatarShape.create(e, {
    id: 'crew-' + member.id,
    name: '',
    bodyShape: `${BASE}:BaseMale`,
    wearables: [urn],
    emotes: [],
    skinColor: TINT[member.suit],
    hairColor: { r: 0.1, g: 0.1, b: 0.12 },
    eyeColor: { r: 0.1, g: 0.1, b: 0.1 }
  })
  // An avatar has no collider of its own: a pillar that goes where it goes takes the click, and nothing else.
  const hit = engine.addEntity()
  Transform.create(hit, { parent: e, position: Vector3.create(0, 1.05, 0), scale: Vector3.create(1, 2.1, 1) })
  MeshCollider.setBox(hit, ColliderLayer.CL_POINTER)
  pointerEventsSystem.onPointerDown({ entity: hit, opts: { button: InputAction.IA_POINTER, hoverText: t('Talk'), maxDistance: 8 } }, () => { crewSays(member.id) })
  // each sets out from a different point of its round, so they are not in step
  return { member, e, clock: member.suit * 11, leg: -2, held: 0, armed: true }
}

/**
 * `id` says their line for where the player's story stands. False, and nothing is said, when they
 * have none (the guide, before the first cow) or something else has the screen.
 */
export function crewSays(id: CastId): boolean {
  const player = playerOnDeck()
  if (!player) return false
  if (id === 'green' && !storyHud.synced) return false
  const line = lineFor(id, storyHud.synced ? storyHud.chapter : 0)
  if (!line) return false
  const seconds = readSeconds(line)
  playGlobal(SFX.uiClick, 0.7)
  subtitle(t(line), seconds, t(castOf(id).label))
  speaking = { id, left: seconds }
  const w = walkers.find((x) => x.member.id === id)
  if (w) {
    halt(w, player)
    w.held = seconds + 1.5
    w.armed = false
  }
  return true
}

/**
 * Dress the crew: `urns` are the blue, green and red suits ('' for one the server has not been
 * told). The walkers appear the first time theirs is known; the guide changes into his.
 */
export function dressCrew(urns: string[]) {
  for (const member of CAST) {
    const urn = urns[member.suit]
    if (!urn) continue
    if (member.beat.length === 0) {
      if (guide) AvatarShape.getMutable(guide).wearables = [urn]
      continue
    }
    const w = walkers.find((x) => x.member.id === member.id)
    if (w) AvatarShape.getMutable(w.e).wearables = [urn]
    else walkers.push(createWalker(member, urn))
  }
}

function system(dt: number) {
  const player = playerOnDeck()
  if (speaking) {
    speaking.left -= dt
    const from = whereIs(speaking.id)
    // walked off, or gone up in the pod: the line goes with them
    if (speaking.left > 0 && (!player || !from || Math.hypot(player.x - from.x, player.z - from.z) > EARSHOT)) {
      subtitle('')
      speaking = null
    } else if (speaking.left <= 0) speaking = null
  }
  for (const w of walkers) {
    const at = standing(w)
    const near = player ? Math.hypot(player.x - at.x, player.z - at.z) : Infinity
    if (near > FORGET) {
      w.armed = true
      // nobody to wait for
      if (w.held > 1 && speaking?.id !== w.member.id) w.held = 1
    }
    if (w.held > 0) {
      w.held -= dt
      continue
    }
    if (w.armed && near < NOTICE) {
      halt(w, player)
      w.held = PATIENCE
      w.armed = false
      continue
    }
    w.clock += dt
    const pose = beatPose(w.member.beat, WALK_SPEED, w.clock)
    if (pose.walking) {
      if (w.leg === pose.leg) continue
      // one Tween a leg: the renderer carries the avatar along it, which is what makes it walk (see client/zoomActor.ts)
      const from = spot(pose.x, pose.z), to = spot(pose.toX, pose.toZ)
      const tr = Transform.getMutable(w.e)
      tr.position = from
      const turn = facing(from, to)
      if (turn) tr.rotation = turn
      Tween.createOrReplace(w.e, { mode: Tween.Mode.Move({ start: from, end: to }), duration: Math.max(0.05, pose.left) * 1000, easingFunction: EasingFunction.EF_LINEAR })
      w.leg = pose.leg
    } else if (w.leg !== -1) {
      // at a stop: look back across the deck
      if (Tween.has(w.e)) Tween.deleteFrom(w.e)
      const tr = Transform.getMutable(w.e)
      tr.position = spot(pose.x, pose.z)
      const turn = facing(tr.position, CENTER)
      if (turn) tr.rotation = turn
      w.leg = -1
    }
  }
}

/** `guideEntity` is the crew guide's avatar (client/dome.ts createGreeter). */
export function createCrewCast(guideEntity: Entity) {
  guide = guideEntity
  engine.addSystem(system)
}
