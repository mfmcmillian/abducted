// The pasture's fence (models/pasture-detail.glb) and the beam's ring (models/beam-ring.glb).
//
//   node tools/build-pasture.mjs        (npm run build:models runs it)
//
// The fence stands on the edge of the field (src/client/pastureLayout.ts: PASTURE.field, FENCE and
// PASTURE.gate, read through tools/pasture-layout.cjs): a post every bay, three rails, a five-bar
// gate in the south side where the track from the road comes in, and one wire along the top that
// glows a little, which is how the pilot sees where the field ends. Nothing stands inside it.
// The wood is textured by the scene (client/pastureVisuals.ts, node `Fence`).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { MeshBuf, buildGlb, emissiveMaterial } from './glb.mjs'

const layout = JSON.parse(execFileSync(process.execPath, ['tools/pasture-layout.cjs'], { encoding: 'utf8' }))
const HALF = layout.pasture.field / 2
const { bay, post, rails } = layout.fence
// The client turns a model's x over when it loads it (glTF is right handed, the scene is not): what
// is to stand east of the middle is built west of it. Only the gate is not the same both ways.
const gate = { x: -layout.pasture.gate.x, width: layout.pasture.gate.width }
const fence = new MeshBuf('Fence', 0)
const wire = new MeshBuf('Wire', 1)

let seed = 4271
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** A bar of wood from `a` to `b`: `wide` across (level), `tall` the other way. Six faces, each facing out. */
function bar(mesh, a, b, wide, tall) {
  const along = unit(sub(b, a))
  const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
  const up = cross(side, along)
  const corner = (end, s, u) => [0, 1, 2].map((k) => end[k] + side[k] * s * wide / 2 + up[k] * u * tall / 2)
  const middle = [0, 1, 2].map((k) => (a[k] + b[k]) / 2)
  const face = (p0, p1, p2, p3) => {
    let normal = unit(cross(sub(p1, p0), sub(p3, p0)))
    const out = sub([0, 1, 2].map((k) => (p0[k] + p1[k] + p2[k] + p3[k]) / 4), middle)
    if (dot(normal, out) < 0) {
      normal = normal.map((v) => -v)
      mesh.quad(p0, p3, p2, p1, normal)
    } else mesh.quad(p0, p1, p2, p3, normal)
  }
  const A = [corner(a, -1, -1), corner(a, 1, -1), corner(a, 1, 1), corner(a, -1, 1)]
  const B = [corner(b, -1, -1), corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1)]
  for (let i = 0; i < 4; i++) face(A[i], B[i], B[(i + 1) % 4], A[(i + 1) % 4])
  face(A[0], A[1], A[2], A[3])
  face(B[0], B[1], B[2], B[3])
}

/** A post, a little off true and no two the same height. */
function stake(x, z, height = post, thick = 0.16) {
  const lean = () => (rand() - 0.5) * 0.05
  bar(fence, [x, -0.05, z], [x + lean(), height + (rand() - 0.5) * 0.08, z + lean()], thick, thick)
}

/** Where the posts of one side stand, as distances along it from -HALF to HALF: every bay, but for the gate's two. */
function posts(gap) {
  const at = []
  for (let d = -HALF; d <= HALF + 1e-6; d += bay) at.push(d)
  if (!gap) return at
  const from = gap.x - gap.width / 2, to = gap.x + gap.width / 2
  return at.filter((d) => d < from - 1 || d > to + 1).concat([from, to]).sort((p, q) => p - q)
}

// the four sides: south (the gate's), north, west, east
const sides = [
  { point: (d) => [d, -HALF], gap: gate },
  { point: (d) => [d, HALF] },
  { point: (d) => [-HALF, d] },
  { point: (d) => [HALF, d] }
]
for (const [index, side] of sides.entries()) {
  const at = posts(side.gap)
  const from = side.gap ? side.gap.x - side.gap.width / 2 : NaN, to = side.gap ? side.gap.x + side.gap.width / 2 : NaN
  for (const [i, d] of at.entries()) {
    const [x, z] = side.point(d)
    const hung = d === from || d === to
    // a corner post belongs to the sides that run east and west
    if (index < 2 || (i > 0 && i < at.length - 1)) stake(x, z, hung ? post + 0.3 : post, hung ? 0.22 : 0.16)
    if (i === at.length - 1) continue
    const next = at[i + 1]
    const [nx, nz] = side.point(next)
    if (d === from && next === to) {
      // the gate: five bars, two stiles and a brace, hung a hand's width off the ground
      const low = 0.22, high = post - 0.05
      for (let k = 0; k < 5; k++) {
        const y = low + ((high - low) * k) / 4
        bar(fence, [x + 0.14, y, z], [nx - 0.14, y, nz], 0.045, 0.085)
      }
      for (const px of [x + 0.16, (x + nx) / 2, nx - 0.16]) bar(fence, [px, low - 0.04, z], [px, high + 0.04, z], 0.06, 0.085)
      bar(fence, [x + 0.16, low, z + 0.03], [(x + nx) / 2, high, z + 0.03], 0.03, 0.075)
      bar(fence, [nx - 0.16, low, z + 0.03], [(x + nx) / 2, high, z + 0.03], 0.03, 0.075)
      continue
    }
    for (const y of rails) {
      const sag = () => (rand() - 0.5) * 0.05
      bar(fence, [x, y + sag(), z], [nx, y + sag(), nz], 0.05, 0.1)
    }
  }
  // the wire, corner to corner over the posts and the gate
  const [ax, az] = side.point(-HALF), [bx, bz] = side.point(HALF)
  bar(wire, [ax, post + 0.07, az], [bx, post + 0.07, bz], 0.08, 0.03)
}

const materials = [
  { name: 'Fence', pbrMetallicRoughness: { baseColorFactor: [0.36, 0.3, 0.23, 1], metallicFactor: 0, roughnessFactor: 1 } },
  emissiveMaterial('Wire', [0.3, 0.9, 0.6], 1.3)
]
writeFileSync('models/pasture-detail.glb', buildGlb([fence, wire], materials))

const ring = new MeshBuf('Ring', 0)
ring.annulus(0, 0, 0.94, 1, 0, 64)
writeFileSync('models/beam-ring.glb', buildGlb([ring], [emissiveMaterial('Beam', [0.3, 0.9, 1], 2)]))
console.log('Pasture fence:', fence.triCount + wire.triCount, 'triangles,', gate.width, 'm gate', -gate.x, 'm east of the middle')
