/**
 * The shape of the black hole, as numbers. No engine imports, so tests/black-hole.cjs can run it.
 *
 * The scene has no shaders, so the hole is a black ball and three pictures (tools/black-hole-art.py
 * paints them and keeps the same numbers):
 *
 *   halo   a square through the middle of the ball, facing the viewer: the photon ring hugging the
 *          shadow and the far side of the disc bent up over the top, which is what gravity does to
 *          the light and what makes it read as a black hole rather than a planet with rings
 *   disc   the accretion disc, seen nearly edge on, turning
 *   rim    its hottest inner band on a second layer, turning faster
 *
 * A real disc seen edge on is as deep as it is wide, and the hole sits three metres in front of the
 * star wall. So each disc layer is two planes hinged on the line across the middle. The near half
 * is the real thing, tilted `tilt` degrees off the line of sight and coming at the viewer, which is
 * the half that crosses in front of the ball. The far half leans back only `far` metres per metre:
 * from the front it covers the same part of the picture, and it never reaches the wall.
 *
 * Everything is in metres at size 1, in the look's own frame: +Z points at the viewer, +Y is up.
 */
export const HOLE_SHAPE = {
  /** radius of the black ball */
  horizon: 3.5,
  /** outer radius of the disc (both layers are cut to this) */
  disc: 10.5,
  /** half the width of the halo picture */
  halo: 9.45,
  /** the disc pictures keep inside this radius of their texture (0.5 is the edge), so the square a plane cuts out of one can turn through any angle without leaving the picture */
  art: 0.35,
  /** degrees between the disc and the line of sight */
  tilt: 18,
  /** how far back the far half leans, per metre out from the middle */
  far: 0.12,
  /** where the disc starts: the dark gap between it and the photon ring */
  inner: 4.2,
  /** the rim layer floats this far in front of the disc layer, so it is always drawn over it */
  lift: 0.06,
  /** the largest it is ever drawn. Past this it no longer fits between the ship's glass and the star wall. */
  biggest: 2.12
}

/** The size the hole is drawn at, for the size the cosmos says it is (1 = as new). */
export const lookSize = (size: number) => Math.max(1, Math.min(size, HOLE_SHAPE.biggest))

/**
 * How far in from its old place against the star wall the hole stands, in metres. The look turns to
 * face each viewer, so seen from one side of the deck its far edge swings back towards the wall,
 * and the bigger the hole the further that edge reaches. This keeps every painted part of it in
 * front of the wall for anyone on the deck (tests/black-hole.cjs walks the deck to check).
 */
export const standOff = (size: number) => 2.8 + 7.2 * (lookSize(size) - 1)

/**
 * Texture coordinates for one half of a disc layer turned `angle` radians, for both faces of the
 * plane, in the order the client's plane takes them. Turning the picture inside a plane that stays
 * still is what lets a disc be cut in two.
 *
 * That order is PLANE_CORNERS below, and it is not the one the SDK's documentation gives (lower
 * left, lower right, upper right, upper left). Given in the documented order each half came out
 * turned over on its diagonal: a slice across the whole disc stood at one end of the plane, and the
 * hole was drawn as two straight bands with a square end each.
 */
export function halfUvs(angle: number, near: boolean): number[] {
  const co = Math.cos(angle) * HOLE_SHAPE.art
  const si = Math.sin(angle) * HOLE_SHAPE.art
  // (across, towards the viewer), each -1..1 over the disc
  const at = (a: number, b: number) => [0.5 + a * co - b * si, 0.5 + a * si + b * co]
  // the near half hangs from the hinge: its lower edge is the rim nearest the viewer.
  // the far half stands on the hinge: its upper edge is the rim furthest away.
  const lower = near ? 1 : 0
  const upper = near ? 0 : -1
  // lower left, upper left, upper right, lower right: PLANE_CORNERS, as each face is seen from its own side
  const corners = [at(-1, lower), at(-1, upper), at(1, upper), at(1, lower)]
  const face: number[] = []
  for (const c of corners) face.push(c[0], c[1])
  return face.concat(face)
}

/**
 * The client's plane, as it is built (unity-explorer, Utility/Primitives/PlaneFactory.cs): two
 * faces of four corners, as (x, y) on a plane one metre square, in the order their texture
 * coordinates are taken. The first face is the one seen from -Z and the second the one seen from
 * +Z, and seen from its own side each runs lower left, upper left, upper right, lower right. Kept
 * here so tests/black-hole.cjs can draw a half the way the client does.
 */
export const PLANE_CORNERS: [number, number][] = [
  [-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5],
  [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]
]

/** Where one half goes: its centre, its size, and how far it is pitched about the hinge (degrees about X). */
export function halfPlacement(near: boolean, lift = 0) {
  const tilt = (HOLE_SHAPE.tilt * Math.PI) / 180
  // from the hinge out to this half's rim
  const out = near ? { y: -Math.sin(tilt), z: Math.cos(tilt) } : { y: Math.sin(tilt), z: -HOLE_SHAPE.far }
  const length = Math.hypot(out.y, out.z)
  // the plane's own "up" runs from its lower edge to its upper edge
  const up = near ? { y: -out.y / length, z: -out.z / length } : { y: out.y / length, z: out.z / length }
  return {
    position: { x: 0, y: (out.y * HOLE_SHAPE.disc) / 2, z: (out.z * HOLE_SHAPE.disc) / 2 + lift },
    scale: { x: HOLE_SHAPE.disc * 2, y: HOLE_SHAPE.disc * length, z: 1 },
    pitch: (Math.atan2(up.z, up.y) * 180) / Math.PI
  }
}
