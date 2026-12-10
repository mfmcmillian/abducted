import { Vector3 } from '@dcl/sdk/math'
import { CENTER, LAUNCH_PAD } from '../layout'

/**
 * What the pilot is shown in the two places their own eyes show them the wrong thing. Numbers only
 * (tests/pilot-view.cjs): pod.ts and game.ts do the drawing.
 *
 *  - Boarding. The pod's doorway faces the dome centre, so a player standing in it has a wall of
 *    hull between their camera and everything the pod does. The seal, the count and the charge are
 *    filmed from the deck instead, looking in through the doorway at the pilot.
 *  - Flying. The saucer hangs over the spot the pilot is aiming at, a little below their eye. Aimed
 *    far away it is a saucer over the pasture. Aimed under themselves it is a hull across the whole
 *    picture, so it is drawn smaller the nearer it comes and not at all underneath.
 */

const clamp = (k: number) => Math.max(0, Math.min(1, k))
const ease = (k: number) => k * k * (3 - 2 * k)

/**
 * The boarding shot: `k` runs from 0 as the pod seals to 1 as it fires. The camera starts back on
 * the deck with the whole doorway in the picture and pushes in on the pilot. ROOT-local metres.
 */
export function boardingShot(k: number): { camera: Vector3; look: Vector3 } {
  const e = ease(clamp(k))
  const dx = CENTER.x - LAUNCH_PAD.x, dz = CENTER.z - LAUNCH_PAD.z
  const len = Math.sqrt(dx * dx + dz * dz)
  const ux = dx / len, uz = dz / len // out of the doorway
  const out = 12 - 5.8 * e // from the middle of the pod
  const side = 2.6 - 1.8 * e // a little off the doorway's axis, straightening up as it closes in
  return {
    camera: Vector3.create(LAUNCH_PAD.x + ux * out - uz * side, 3.4 - 1.3 * e, LAUNCH_PAD.z + uz * out + ux * side),
    look: Vector3.create(LAUNCH_PAD.x, 3.2 - 1.6 * e, LAUNCH_PAD.z)
  }
}

/** Nearer the pilot than this along the ground, the saucer is not drawn */
export const SAUCER_CLEAR = 4
/** and from this far it is drawn whole */
export const SAUCER_WHOLE = 8

/** How much of the saucer is drawn (0 none, 1 whole) when it is `distance` metres along the ground from the pilot. */
export function saucerShown(distance: number) {
  return ease(clamp((distance - SAUCER_CLEAR) / (SAUCER_WHOLE - SAUCER_CLEAR)))
}
