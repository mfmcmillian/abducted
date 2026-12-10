/**
 * The pasture as a place, as numbers. No engine imports, so tests/pasture-map.cjs can run it and
 * tools/pasture-art.py can read it (through tools/pasture-layout.cjs) and paint the ground to match.
 *
 * It is the south field of the valley's paper, at night, seen from the saucer 11 m up:
 *
 *   the field     44 m square, fenced, grazed, and empty of everything but cows: nothing stands
 *                 in it, so nothing is ever between the pilot and a cow
 *   south         the farm road, the truck from the 1947 front page left on its verge with its
 *                 headlights on the fence, and the poles along the road
 *   north         the yard: the farmhouse with its lamps lit, the barn and silo, the tractor
 *   east          the wind pump and the trough, the hay meadow and its bales
 *   west          the old oak, the wheat with the scarecrow in it and the formation pressed into it
 *   all round     a windbreak of poplars, and past it hills painted on a ring of panels, so the land
 *                 ends in a horizon and not in an edge
 *
 * One landmark a side, each a different shape against the sky, so a pilot who has turned round
 * knows which way they are facing.
 *
 * Everything is in metres from the middle of the field: +x is east, +z is north, y is up from the
 * grass. `yaw` is degrees about y; a model's front (glTF +Z) faces north at yaw 0.
 */
export const PASTURE = {
  /** the fenced field the round is played in: GAME.fieldSize */
  field: 44,
  /** the square of farmland it stands in, painted as one picture (images/pasture/land.jpg) */
  land: 144,
  /** nothing stands inside the fence, or nearer its outside than this */
  clear: 1.8,
  /** the hills: `panels` flat pictures on a circle of this radius, each `height` tall and sunk `sink` into the ground; the strip is painted `repeat` times round */
  horizon: { radius: 70, panels: 16, height: 24, sink: 1.5, repeat: 2 },
  /** the farm road, running east and west past the south fence */
  road: { z: -34, width: 5.5 },
  /** the lane from the road up the east side to the yard */
  lane: { x: 44, width: 3.6 },
  /** the gate in the south fence, and the track from it to the road */
  gate: { x: 8, width: 4.4 },
  /** the yard the house and barn stand in */
  yard: { x: 0, z: 37, halfX: 30, halfZ: 10.5 },
  /** the formation pressed into the wheat: the big ring, the ring inside it, and the three small ones round it */
  formation: { x: -44, z: 20, radius: 9, inner: 4.2, moons: 2.4, reach: 13 },
  /** the wheat lies between these lines: the oak stands on its east edge, the poplars along its west */
  wheat: { east: -27.5, west: -54 },
  /** the hay meadow is everything east of this line, as far as the lane */
  meadow: { west: 26 },
  /** where the herd has worn the grass to earth: the gate, and the fence by the trough */
  worn: [
    { x: 8, z: -21, radius: 5.5 },
    { x: 21, z: 4, radius: 4.5 }
  ]
} as const

export interface Landmark {
  name: string
  /** models/pasture/<model>.glb, built by tools/signal-models.py with its origin on the ground under its middle */
  model: string
  x: number
  z: number
  yaw: number
  /** drawn this many times the size it was built at */
  scale: number
  /** how wide and how deep it is on the ground before it is turned, how far it reaches from its origin, and how tall it stands, at that scale */
  wide: number
  deep: number
  reach: number
  height: number
}

/**
 * The models as tools/signal-models.py builds them (its JOBS; tests/pasture-map.cjs measures the
 * files): how wide (x) and deep (z) each is on the ground, and how tall. Each has its origin on
 * the ground under its middle, but for the pole, whose origin is under the pole itself: its lamp
 * hangs `POLE_LAMP.out` in front of it, `POLE_LAMP.up` off the ground.
 */
export const BUILT = {
  farmhouse: { wide: 5.4, deep: 9.3, height: 9.5 },
  barn: { wide: 11.7, deep: 10, height: 11.5 },
  truck: { wide: 2.9, deep: 5.3, height: 2.3 },
  tractor: { wide: 2.2, deep: 3.8, height: 2.4 },
  windmill: { wide: 5.4, deep: 3.2, height: 13 },
  trough: { wide: 3.5, deep: 1.1, height: 2 },
  oak: { wide: 13.5, deep: 8.8, height: 13 },
  poplar: { wide: 2.5, deep: 2.2, height: 14 },
  scarecrow: { wide: 2.8, deep: 0.9, height: 3.4 },
  'hay-bale': { wide: 1.7, deep: 1.5, height: 1.7 },
  'power-pole': { wide: 2.4, deep: 4.4, height: 8 }
} as const
export type PastureModel = keyof typeof BUILT
export const POLE_LAMP = { out: 1.8, up: 5.2 }

const one = (model: PastureModel, x: number, z: number, yaw: number, scale = 1, name: string = model): Landmark => {
  const b = BUILT[model]
  return { name, model, x, z, yaw, scale, wide: b.wide * scale, deep: b.deep * scale, reach: (Math.hypot(b.wide, b.deep) / 2) * scale, height: b.height * scale }
}

/** The poplars: a row behind the yard and a row down the west side, no two the same height, and all of them this side of the hills. */
const windbreak: Landmark[] = []
for (let i = 0; i < 9; i++) windbreak.push(one('poplar', -40 + i * 10, 53.5 + (i % 2) * 1.6, (i * 67) % 360, 0.86 + ((i * 5) % 7) * 0.045, `poplar-n${i + 1}`))
for (let i = 0; i < 6; i++) windbreak.push(one('poplar', -57 + (i % 2) * 1.4, -34 + i * 13.5, (i * 131) % 360, 0.9 + ((i * 3) % 5) * 0.05, `poplar-w${i + 1}`))

/** The poles along the far side of the road. The lamp of each hangs towards the road (north). */
export const POLES = [-50, -23, 4, 31, 52]

export const LANDMARKS: Landmark[] = [
  // north: the yard
  one('farmhouse', -15, 39, 180),
  one('barn', 14, 40.5, 180),
  one('tractor', 2.5, 31.5, 118),
  one('power-pole', -3.5, 30.5, 180, 1, 'yard-pole'),
  one('hay-bale', 25.5, 33, 20, 1, 'bale-yard-1'),
  one('hay-bale', 27.6, 33.6, 95, 1, 'bale-yard-2'),
  one('hay-bale', 26.4, 35.6, 60, 1, 'bale-yard-3'),
  // south: the road
  one('truck', -6, -29.6, 12),
  ...POLES.map((x, i) => one('power-pole', x, -38.6, 0, 1, `pole-${i + 1}`)),
  // east: the wind pump, the trough at the fence, the meadow's bales
  one('windmill', 33, 9, 250),
  one('trough', 25.4, 4, 90),
  one('hay-bale', 29, -9.5, 15, 1, 'bale-1'),
  one('hay-bale', 32.5, -13, 80, 1.08, 'bale-2'),
  one('hay-bale', 28.2, -17, 140, 0.95, 'bale-3'),
  one('hay-bale', 35.5, -8, 40, 1, 'bale-4'),
  one('hay-bale', 31, -22.5, 100, 1.05, 'bale-5'),
  one('hay-bale', 36.5, -18.5, 165, 0.92, 'bale-6'),
  // west: the oak on the edge of the wheat, the scarecrow in it
  one('oak', -34, -9, 40),
  one('scarecrow', -31.5, 14, 90),
  ...windbreak
]

export interface PastureLight {
  name: string
  x: number
  y: number
  z: number
  /** red, green, blue, 0 to 1 */
  colour: [number, number, number]
  /** candela */
  intensity: number
  range: number
  /** a spot: which way it points (degrees about y, 0 is north), how far below level, and its cone */
  spot?: { yaw: number; pitch: number; inner: number; outer: number }
}

const WARM: [number, number, number] = [1, 0.72, 0.38]
const named = (name: string) => LANDMARKS.find((l) => l.name === name)!
const truck = named('truck')
const facing = (yaw: number) => ({ x: Math.sin((yaw * Math.PI) / 180), z: Math.cos((yaw * Math.PI) / 180) })
/** Where a pole's lamp hangs, and a light just under its shade. */
const lamp = (name: string, light: string): PastureLight => {
  const pole = named(name)
  const to = facing(pole.yaw)
  return { name: light, x: pole.x + to.x * POLE_LAMP.out, y: POLE_LAMP.up - 0.4, z: pole.z + to.z * POLE_LAMP.out, colour: WARM, intensity: 600, range: 18 }
}

/**
 * The lamps: the moon over everything, and five warm ones where the valley has left a light on.
 * The client keeps one light a parcel at most and drops the far ones on a slow machine, so the
 * ground is painted with each lamp's pool as well (tools/pasture-art.py): the place reads the
 * same with every lamp culled.
 */
export const LIGHTS: PastureLight[] = [
  { name: 'moon', x: 0, y: 30, z: 0, colour: [0.6, 0.7, 1], intensity: 3000, range: 110 },
  { name: 'porch', x: -15, y: 3.2, z: 32.6, colour: WARM, intensity: 700, range: 18 },
  { name: 'barn', x: 13, y: 5, z: 33.6, colour: WARM, intensity: 800, range: 20 },
  lamp('yard-pole', 'yard'),
  lamp('pole-3', 'road'),
  // the truck's headlights, left on: they reach the fence and a little way into the field
  { name: 'headlights', x: truck.x + facing(truck.yaw).x * 2.7, y: 1.1, z: truck.z + facing(truck.yaw).z * 2.7, colour: [1, 0.9, 0.7], intensity: 2200, range: 30, spot: { yaw: truck.yaw, pitch: 4, inner: 18, outer: 38 } }
]

/** Where the lamps' pools are painted on the ground: every lamp but the moon, and the pole lamps the scene does not light. */
export const POOLS = [
  ...LIGHTS.filter((l) => l.name !== 'moon' && !l.spot).map((l) => ({ x: l.x, z: l.z, radius: 9 })),
  ...LANDMARKS.filter((l) => /^pole-/.test(l.name) && l.name !== 'pole-3').map((l) => ({ x: l.x + facing(l.yaw).x * POLE_LAMP.out, z: l.z + facing(l.yaw).z * POLE_LAMP.out, radius: 7 }))
]

/** One panel of the hills: where its middle stands, which way it faces (towards the field), how wide it is, and which part of the strip it shows. */
export function horizonPanel(i: number) {
  const h = PASTURE.horizon
  const angle = ((i + 0.5) / h.panels) * Math.PI * 2
  const width = 2 * h.radius * Math.tan(Math.PI / h.panels)
  const share = h.repeat / h.panels
  const from = (i * share) % 1
  return {
    x: Math.sin(angle) * h.radius,
    y: h.height / 2 - h.sink,
    z: Math.cos(angle) * h.radius,
    /** degrees about y that turn a plane's +Z face towards the middle of the field */
    yaw: (angle * 180) / Math.PI + 180,
    width,
    height: h.height,
    /** the strip from `u0` to `u1`, left to right as seen from the field */
    u0: from,
    u1: from + share
  }
}

/**
 * Texture coordinates for a plane showing the strip from u0 to u1, in the order the client's plane
 * takes them (blackHoleShape.ts PLANE_CORNERS): lower left, upper left, upper right, lower right,
 * for each face as it is seen from its own side.
 */
export function stripUvs(u0: number, u1: number): number[] {
  const face = [u0, 0, u0, 1, u1, 1, u1, 0]
  return face.concat(face)
}

/** The fence (tools/build-pasture.mjs): a post every `bay` round the field, this tall, three rails, and the gate in the south side. */
export const FENCE = { bay: 2.75, post: 1.25, rails: [0.38, 0.72, 1.06] }

/**
 * The dark under a cow (images/pasture/shadow.png): this wide and this long under a full-grown cow
 * (models/cow.glb is 0.98 by 1.3 m, drawn 1.6 times that), this far off the grass, and `lifted`
 * of that size by the time the cow is at the top of the beam.
 */
export const COW_SHADOW = { wide: 2.3, long: 3, y: 0.05, lifted: 0.3 }

/** How much of its size a cow's shadow keeps when the cow is `lift` (0 to 1) of the way up the beam. */
export function cowShadow(lift: number) {
  return 1 - (1 - COW_SHADOW.lifted) * Math.min(1, Math.max(0, lift))
}

/**
 * What the beam does to the grass (images/pasture/pool.png): a pool of its light with the blades
 * laid round, drawn so the picture's bright rim (`edge` of the way out) lies on the beam's edge.
 */
export const BEAM_POOL = { edge: 0.8, y: 0.06 }

/** How wide the pool is drawn for a beam of this radius. */
export function beamPool(radius: number) {
  return (2 * radius) / BEAM_POOL.edge
}
